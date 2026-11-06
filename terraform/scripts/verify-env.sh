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
MIN_STATIONS=1500
# Matches the API's ten-minute stale flag; the snapshot check enforces the cadence limit.
SMOKE_MAX_AGE_SECONDS=600
CHECK_COUNT=5
FIRESTORE_DOCS=https://firestore.googleapis.com/v1/projects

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

env_outputs="$(terraform -chdir="$tf_root/envs/$target_env" output -json 2>/dev/null)" ||
  config_error "cannot read terraform/envs/$target_env outputs"
project_id="$(string_output "$env_outputs" project_id)" || config_error 'project_id output missing'
[[ $project_id =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ ]] || config_error 'project_id output is not a project ID'
api_url="$(string_output "$env_outputs" api_url)" || config_error 'api_url output missing'
app_id="$(string_output "$env_outputs" firebase_ios_app_id)" || config_error 'firebase_ios_app_id output missing'
scheduler_job="$(string_output "$env_outputs" scheduler_job_name)" || config_error 'scheduler_job_name output missing'
interval="$(jq -er '.refresh_interval_minutes.value
  | select(type == "number" and . == floor and . >= 1 and . <= 60)' <<<"$env_outputs")" ||
  config_error 'refresh_interval_minutes must be a whole number from 1 to 60'
stale_after="$(jq -er '.snapshot_stale_after_seconds.value
  | select(type == "number" and . == floor and . > 0)' <<<"$env_outputs")" ||
  config_error 'snapshot_stale_after_seconds must be a positive whole number'

deployers="$(terraform -chdir="$tf_root/ops" output -json deployer_service_accounts 2>/dev/null)" ||
  config_error 'cannot read terraform/ops deployer_service_accounts'
deployer="$(jq -er --arg e "$target_env" '.[$e] | select(type == "string" and length > 0)' <<<"$deployers")" ||
  config_error "deployer_service_accounts has no $target_env entry"
region="$(terraform -chdir="$tf_root/bootstrap" output -raw region 2>/dev/null)" ||
  config_error 'cannot read terraform/bootstrap region'
[[ $region =~ ^[a-z]+-[a-z]+[0-9]+$ ]] || config_error 'region output is not a Google Cloud region'

execution_limit=$((interval * 60 + 120))
snapshot_limit=$((interval * 60 + 240))
[ "$stale_after" -ge "$snapshot_limit" ] ||
  config_error "snapshot_stale_after_seconds ($stale_after) is below the snapshot age limit ($snapshot_limit)"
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

# The token reaches curl through stdin so it never appears in a process argument list.
firestore_get() {
  printf 'Authorization: Bearer %s\nx-goog-user-project: %s\n' "$token" "$project_id" |
    curl -sS --fail --max-time 20 -H @- "$FIRESTORE_DOCS/$project_id/databases/(default)/documents/$1" 2>/dev/null
}

check_snapshot() {
  local json count fetched age
  json="$(firestore_get 'stations/latest?mask.fieldPaths=stationCount&mask.fieldPaths=fetchedAt')" || {
    fail snapshot 'cannot read stations/latest'
    return
  }
  count="$(jq -er '.fields.stationCount.integerValue | select(type == "string" and test("^[0-9]+$"))' \
    <<<"$json" 2>/dev/null)" || {
    fail snapshot 'stationCount missing'
    return
  }
  if ! fetched="$(jq -er '.fields.fetchedAt.timestampValue | select(type == "string")' <<<"$json" 2>/dev/null)" ||
    ! fetched="$(to_epoch "$fetched" 2>/dev/null)"; then
    fail snapshot 'fetchedAt missing or not a timestamp'
    return
  fi
  age=$((now - fetched))
  if [ "$count" -lt "$MIN_STATIONS" ]; then
    fail snapshot "stationCount $count is below $MIN_STATIONS"
  elif ! fresh "$age" "$snapshot_limit"; then
    fail snapshot "fetchedAt is ${age}s old, limit ${snapshot_limit}s"
  else
    pass snapshot "stationCount=$count, age ${age}s, limit ${snapshot_limit}s"
  fi
}

check_history() {
  local json
  json="$(firestore_get 'snapshots?pageSize=1&mask.fieldPaths=stationCount')" || {
    fail history 'cannot list snapshots'
    return
  }
  if [ "$(jq '.documents // [] | length' <<<"$json" 2>/dev/null || echo 0)" -ge 1 ]; then
    pass history 'snapshot documents present'
  else
    fail history 'no snapshot documents'
  fi
}

check_smoke() {
  if API_URL="$api_url" GCP_PROJECT_ID="$project_id" FIREBASE_IOS_APP_ID="$app_id" \
    SMOKE_SERVICE_ACCOUNT="$deployer" SMOKE_EXPECT_APP_CHECK=true \
    SMOKE_MAX_SNAPSHOT_AGE_SECONDS="$SMOKE_MAX_AGE_SECONDS" \
    pnpm --dir "$repo_root" --silent --filter @chidock/api smoke; then
    pass smoke "authenticated endpoint checks as $deployer"
  else
    fail smoke 'see the smoke lines above'
  fi
}

check_scheduler
check_execution
if token="$(gcloud auth print-access-token 2>/dev/null)" && [ -n "$token" ]; then
  check_snapshot
  check_history
else
  fail snapshot 'gcloud auth print-access-token failed; run gcloud auth login'
  fail history 'no access token'
fi
token=''
check_smoke

if [ "$failures" -eq 0 ]; then
  printf 'verify-env %s: all %d checks passed\n' "$target_env" "$CHECK_COUNT"
  exit 0
fi
printf 'verify-env %s: %d of %d checks failed\n' "$target_env" "$failures" "$CHECK_COUNT"
exit 1
