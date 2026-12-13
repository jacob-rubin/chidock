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
JOB_NAME=station-refresh
# Matches the API's ten-minute stale flag.
SMOKE_MAX_AGE_SECONDS=600
CHECK_COUNT=4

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

execution_limit=$((interval * 60 + 120))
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

# Running executions are skipped; the most recently finished one must have succeeded.
check_execution() {
  local json newest finished completed age
  json="$(gcloud run jobs executions list --job="$JOB_NAME" --region="$region" --project="$project_id" \
    --limit=5 --format=json 2>/dev/null)" || {
    fail execution 'cannot list job executions'
    return
  }
  newest="$(jq -c '[.[]? | select(.status.completionTime != null)] | sort_by(.status.completionTime) | last // empty' \
    <<<"$json" 2>/dev/null)" || newest=''
  if [ -z "$newest" ]; then
    fail execution 'no completed executions among the newest 5'
    return
  fi
  completed="$(jq -r '[.status.conditions[]? | select(.type == "Completed") | .status][0] // "missing"' <<<"$newest")"
  if [ "$completed" != True ]; then
    fail execution "newest completed execution did not succeed (Completed=$completed)"
    return
  fi
  finished="$(to_epoch "$(jq -r '.status.completionTime' <<<"$newest")")" || {
    fail execution 'completion time is not a timestamp'
    return
  }
  age=$((now - finished))
  if fresh "$age" "$execution_limit"; then
    pass execution "succeeded ${age}s ago, limit ${execution_limit}s"
  else
    fail execution "newest success finished ${age}s ago, limit ${execution_limit}s"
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
check_execution
check_database
check_smoke

if [ "$failures" -eq 0 ]; then
  printf 'verify-env %s: all %d checks passed\n' "$target_env" "$CHECK_COUNT"
  exit 0
fi
printf 'verify-env %s: %d of %d checks failed\n' "$target_env" "$failures" "$CHECK_COUNT"
exit 1
