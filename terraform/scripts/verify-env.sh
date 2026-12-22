#!/usr/bin/env bash
# Read-only rollout checks for one environment, run with the operator's own Google credentials.
# Prints only check names, counts, and ages: never URLs, tokens, coordinates, or response bodies.
set -euo pipefail

usage() {
  printf 'usage: %s <dev|prod>\n' "${0##*/}" >&2
  exit 1
}

[ "$#" -eq 1 ] || usage
case "$1" in
  dev | prod) target_env=$1 ;;
  *) usage ;;
esac

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
tf_root="$repo_root/terraform"
# Matches the API's ten-minute stale flag.
SMOKE_MAX_AGE_SECONDS=600
CHECK_COUNT=5

failures=0
pass() { printf 'PASS %s (%s)\n' "$1" "$2"; }
fail() {
  printf 'FAIL %s: %s\n' "$1" "$2"
  failures=$((failures + 1))
}
config_error() {
  printf 'FAIL config: %s\n' "$1"
  printf 'verify-env %s: configuration invalid; no checks ran\n' "$target_env"
  exit 1
}

# Prints a non-empty string output value, or fails.
string_output() { jq -er --arg n "$2" '.[$n].value | select(type == "string" and length > 0)' <<<"$1"; }

# Prints whole seconds since the epoch for an RFC 3339 UTC timestamp, or fails.
to_epoch() { jq -enr --arg t "$1" '$t | sub("\\.[0-9]+Z$"; "Z") | fromdateiso8601 | floor'; }

# Succeeds when 0 <= age < limit; a future timestamp is a failure.
fresh() { [ "$1" -ge 0 ] && [ "$1" -lt "$2" ]; }

env_outputs="$(terraform -chdir="$tf_root/$target_env" output -json 2>/dev/null)" ||
  config_error "cannot read terraform/$target_env outputs"
project_id="$(string_output "$env_outputs" project_id)" || config_error 'project_id output missing'
[[ $project_id =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ ]] || config_error 'project_id output is not a project ID'
api_url="$(string_output "$env_outputs" api_url)" || config_error 'api_url output missing'
app_id="$(string_output "$env_outputs" firebase_ios_app_id)" || config_error 'firebase_ios_app_id output missing'
scheduler_job="$(string_output "$env_outputs" scheduler_job_name)" || config_error 'scheduler_job_name output missing'
signer="$(string_output "$env_outputs" appcheck_smoke_service_account)" ||
  config_error 'appcheck_smoke_service_account output missing'
interval="$(jq -er '.refresh_interval_minutes.value
  | select(type == "number" and . == floor and . >= 1 and . <= 60)' <<<"$env_outputs")" ||
  config_error 'refresh_interval_minutes must be a whole number from 1 to 60'
stale_after="$(jq -er '.snapshot_stale_after_seconds.value
  | select(type == "number" and . == floor and . > 0)' <<<"$env_outputs")" ||
  config_error 'snapshot_stale_after_seconds must be a positive whole number'

region="$(string_output "$env_outputs" region)" || config_error 'region output missing'
[[ $region =~ ^[a-z]+-[a-z]+[0-9]+$ ]] || config_error 'region output is not a Google Cloud region'

refresh_limit=$((interval * 60 + 120))
[ "$stale_after" -gt "$((interval * 60))" ] ||
  config_error 'snapshot_stale_after_seconds must exceed the refresh interval'
now="$(date -u +%s)"
[[ $now =~ ^[0-9]+$ ]] || config_error 'cannot read the current time'

check_scheduler() {
  local json state schedule expected="*/$interval * * * *"
  json="$(gcloud scheduler jobs describe "$scheduler_job" --location="$region" --project="$project_id" \
    --format=json 2>/dev/null)" || {
    fail scheduler 'cannot describe the scheduler job'
    return
  }
  state="$(jq -r '.state // "missing"' <<<"$json")"
  schedule="$(jq -r '.schedule // "missing"' <<<"$json")"
  if [ "$state" != ENABLED ]; then
    fail scheduler "state is $state, expected ENABLED"
  elif [ "$schedule" != "$expected" ]; then
    fail scheduler "cron is '$schedule', expected '$expected'"
  else
    pass scheduler "ENABLED, $expected"
  fi
}

# The newest snapshot_written log must be younger than the interval plus two minutes.
check_refresh() {
  local json timestamp finished age
  json="$(gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="chidock-refresh" AND jsonPayload.event="snapshot_written"' \
    --project="$project_id" --freshness=1h --limit=1 --format=json 2>/dev/null)" || {
    fail refresh 'cannot read refresh logs'
    return
  }
  timestamp="$(jq -r '.[0].timestamp // empty' <<<"$json" 2>/dev/null)" || timestamp=''
  if [ -z "$timestamp" ]; then
    fail refresh 'no snapshot_written log in the last hour'
    return
  fi
  finished="$(to_epoch "$timestamp")" || {
    fail refresh 'timestamp is not a timestamp'
    return
  }
  age=$((now - finished))
  if fresh "$age" "$refresh_limit"; then
    pass refresh "snapshot written ${age}s ago, limit ${refresh_limit}s"
  else
    fail refresh "newest snapshot is ${age}s ago, limit ${refresh_limit}s"
  fi
}

check_database() {
  local json
  json="$(gcloud sql instances describe "chidock-$target_env" --project="$project_id" --format=json 2>/dev/null)" || {
    fail database 'cannot describe the Cloud SQL instance'
    return
  }
  if jq -e '.state == "RUNNABLE"' >/dev/null 2>&1 <<<"$json"; then
    pass database 'Cloud SQL instance is RUNNABLE'
  else
    fail database 'Cloud SQL instance is not RUNNABLE'
  fi
}

check_api_startup() {
  local json minimum=0
  if [ "$target_env" = prod ]; then minimum=1; fi
  json="$(gcloud run services describe chidock-api --project="$project_id" --region="$region" \
    --format=json 2>/dev/null)" || {
    fail api-startup 'cannot describe the API service'
    return
  }
  if jq -e --arg min "$minimum" '
    .spec.template |
    (.metadata.annotations["autoscaling.knative.dev/minScale"] // "0") == $min and
    (.spec.containers[0].startupProbe |
      .tcpSocket.port == 8080 and .periodSeconds == 240 and
      .timeoutSeconds == 240 and .failureThreshold == 1)
  ' >/dev/null 2>&1 <<<"$json"; then
    pass api-startup "minimum $minimum, default TCP probe on 8080"
  else
    fail api-startup "expected minimum $minimum and the default TCP startup probe on 8080"
  fi
}

check_smoke() {
  if API_URL="$api_url" GCP_PROJECT_ID="$project_id" FIREBASE_IOS_APP_ID="$app_id" \
    SMOKE_SERVICE_ACCOUNT="$signer" SMOKE_EXPECT_APP_CHECK=true \
    SMOKE_MAX_SNAPSHOT_AGE_SECONDS="$SMOKE_MAX_AGE_SECONDS" \
    pnpm --dir "$repo_root" --silent --filter @chidock/api smoke; then
    pass smoke "authenticated endpoint checks as $signer"
  else
    fail smoke 'see the smoke lines above'
  fi
}

check_scheduler
check_refresh
check_database
check_api_startup
check_smoke

if [ "$failures" -eq 0 ]; then
  printf 'verify-env %s: all %d checks passed\n' "$target_env" "$CHECK_COUNT"
  exit 0
fi
printf 'verify-env %s: %d of %d checks failed\n' "$target_env" "$failures" "$CHECK_COUNT"
exit 1
