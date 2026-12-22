#!/usr/bin/env bash
# Credential-free checks: every external command verify-env.sh calls is a fixture stub.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ci/lib/testing.sh
source "$SCRIPT_DIR/../../scripts/ci/lib/testing.sh"
init_work verify-env

FIXTURE="$WORK/repo with spaces"
mkdir -p "$FIXTURE/terraform/scripts" "$WORK/bin"
cp "$SCRIPT_DIR/verify-env.sh" "$FIXTURE/terraform/scripts/verify-env.sh"

NOW=1793977445
DEV_PROJECT=chidock-dev-ef32
PROD_PROJECT=chidock-prod-ef32
DEV_SIGNER=appcheck-smoke@chidock-dev-ef32.iam.gserviceaccount.com
PROD_SIGNER=appcheck-smoke@chidock-prod-ef32.iam.gserviceaccount.com

cat >"$WORK/bin/terraform" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
printf 'terraform %s\n' "$*" >>"$STUB_DIR/calls"
root="${1#-chdir=}"
case "$root" in
  "$EXPECTED_REPO/terraform/dev" | "$EXPECTED_REPO/terraform/prod")
    [ "$#" -eq 3 ] && [ "$2 $3" = 'output -json' ] || exit 92
    file="$STUB_DIR/env-${root##*/}.json"
    [ -f "$file" ] || exit 1
    jq 'map_values({sensitive: false, value: .})' "$file"
    ;;
  *) exit 91 ;;
esac
STUB

cat >"$WORK/bin/gcloud" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
printf 'gcloud %s\n' "$*" >>"$STUB_DIR/calls"
case "$1 $2" in
  'run services') cat "$STUB_DIR/api.json" ;;
  'sql instances')
    [ "$3" = describe ] || exit 94
    cat "$STUB_DIR/database.json"
    ;;
  'scheduler jobs') cat "$STUB_DIR/scheduler.json" ;;
  'logging read') cat "$STUB_DIR/logs.json" ;;
  *) exit 93 ;;
esac
STUB

cat >"$WORK/bin/pnpm" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
printf 'pnpm %s\n' "$*" >>"$STUB_DIR/calls"
for name in API_URL GCP_PROJECT_ID FIREBASE_IOS_APP_ID SMOKE_SERVICE_ACCOUNT SMOKE_EXPECT_APP_CHECK; do
  printf '%s=%s\n' "$name" "$(printenv "$name" || true)"
done >"$STUB_DIR/pnpm-env"
printf 'PASS health\n'
exit "$(cat "$STUB_DIR/pnpm-status")"
STUB

cat >"$WORK/bin/date" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
[ "$*" = '-u +%s' ] || exit 94
cat "$STUB_DIR/now"
STUB
chmod +x "$WORK/bin/"*

iso_ago() { jq -nr --argjson t "$((NOW - $1))" '$t | todate'; }
fractional() { printf '%s' "${1%Z}.123456Z"; }

# Arguments: seconds since the snapshot_written log. A negative age is in the future.
log_entry() {
  jq -nc --arg t "$(iso_ago "$1")" '{timestamp: $t, jsonPayload: {event: "snapshot_written"}}'
}
set_logs() {
  if [ "$#" -eq 0 ]; then
    printf '[]\n' >"$WORK/logs.json"
  else
    printf '%s\n' "$@" | jq -s . >"$WORK/logs.json"
  fi
}

set_scheduler() { jq -n --arg s "$1" --arg c "$2" '{name: "job", state: $s, schedule: $c}' >"$WORK/scheduler.json"; }

# Arguments: environment, refresh interval, stale threshold (raw JSON values).
set_env_outputs() {
  local project=$DEV_PROJECT signer=$DEV_SIGNER
  if [ "$1" != dev ]; then
    project=$PROD_PROJECT
    signer=$PROD_SIGNER
  fi
  jq -n --arg p "$project" --arg e "$1" --arg a "$signer" --argjson i "$2" --argjson s "$3" \
    '{project_id: $p, api_url: "https://chidock-api-\($e).a.run.app", firebase_ios_app_id: "1:123:ios:\($e)",
      scheduler_job_name: "station-refresh-every-minute", region: "us-central1", refresh_interval_minutes: $i,
      snapshot_stale_after_seconds: $s, appcheck_smoke_service_account: $a}' >"$WORK/env-$1.json"
}

tcp_probe='{"tcpSocket":{"port":8080},"timeoutSeconds":240,"periodSeconds":240,"failureThreshold":1}'

set_api() {
  jq -n --arg min "$1" --argjson probe "$2" '
    {spec:{template:{
      metadata:{annotations:{"autoscaling.knative.dev/minScale":$min}},
      spec:{containers:[{startupProbe:$probe}]}
    }}}' >"$WORK/api.json"
}

# Healthy data: dev six minutes old on a five-minute cadence, prod two minutes old on one minute.
healthy() {
  local min=0 age=360 cron='*/5 * * * *'
  set_env_outputs dev 5 900
  set_env_outputs prod 1 300
  if [ "$1" = prod ]; then
    min=1
    age=120
    cron='*/1 * * * *'
  fi
  set_api "$min" "$tcp_probe"
  set_scheduler ENABLED "$cron"
  printf '{"state":"RUNNABLE"}\n' >"$WORK/database.json"
  set_logs "$(log_entry "$age")"
  printf '%s\n' "$NOW" >"$WORK/now"
  printf '0\n' >"$WORK/pnpm-status"
}

run_verify() {
  : >"$WORK/calls"
  : >"$WORK/pnpm-env"
  run_capture "$WORK" env PATH="$WORK/bin:$PATH" STUB_DIR="$WORK" EXPECTED_REPO="$FIXTURE" \
    SMOKE_EXPECT_APP_CHECK=false \
    bash "$FIXTURE/terraform/scripts/verify-env.sh" "$@"
}

stdout_has() { grep -qF -- "$1" "$RUN_OUT"; }
stdout_lacks() { ! grep -qF -- "$1" "$RUN_OUT"; }
output_lacks() { stdout_lacks "$1" && stderr_lacks "$1"; }
no_calls() { [ ! -s "$WORK/calls" ]; }
no_gcloud_calls() { ! grep -q '^gcloud' "$WORK/calls"; }
called_with() { grep -qF -- "$1" "$WORK/calls"; }
not_called_with() { ! called_with "$1"; }
smoke_env_has() { grep -qxF -- "$1" "$WORK/pnpm-env"; }
passed_all() { succeeded && stdout_has 'all 5 checks passed'; }
# Fails overall, names the failing check, and still runs the others.
fails_only() {
  failed && stdout_has "FAIL $1" && grep -q '^pnpm' "$WORK/calls" \
    && [ "$(grep -c '^FAIL ' "$RUN_OUT")" -eq 1 ]
}

cd "$WORK"

for invalid in '' staging ../dev; do
  healthy dev
  run_verify "$invalid"
  check "rejects unsupported environment [$invalid]" rejects 'usage:'
  check "unsupported environment [$invalid] calls nothing" no_calls
done
run_verify
check 'rejects a missing environment' rejects 'usage:'
run_verify dev prod
check 'rejects extra arguments' rejects 'usage:'
check 'extra arguments call nothing' no_calls

healthy dev
run_verify dev
check 'healthy dev data six minutes old passes' passed_all
for name in scheduler refresh database api-startup smoke; do
  check "healthy dev reports PASS $name" stdout_has "PASS $name"
done
check 'dev reads the scheduler named by the output' called_with 'scheduler jobs describe station-refresh-every-minute'
check 'dev scopes scheduler to region and project' called_with "--location=us-central1 --project=$DEV_PROJECT"
check 'dev reads chidock-refresh snapshot_written logs' called_with "logging read resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"chidock-refresh\" AND jsonPayload.event=\"snapshot_written\" --project=$DEV_PROJECT --freshness=1h --limit=1 --format=json"
check 'dev describes the correct Cloud SQL instance' called_with "sql instances describe chidock-dev --project=$DEV_PROJECT"
check 'API URL never appears in output' output_lacks 'a.run.app'
check 'smoke signs as the dev App Check signer' smoke_env_has "SMOKE_SERVICE_ACCOUNT=$DEV_SIGNER"
check 'smoke result names the dev signer' stdout_has "PASS smoke (authenticated endpoint checks as $DEV_SIGNER)"
check 'dev never reads ops outputs' not_called_with 'terraform/ops'
check 'smoke uses the dev Firebase app' smoke_env_has 'FIREBASE_IOS_APP_ID=1:123:ios:dev'
check 'smoke uses the dev project' smoke_env_has "GCP_PROJECT_ID=$DEV_PROJECT"
check 'smoke uses the dev API' smoke_env_has 'API_URL=https://chidock-api-dev.a.run.app'
check 'smoke always expects App Check' smoke_env_has 'SMOKE_EXPECT_APP_CHECK=true'

healthy dev
set_logs "$(log_entry 360 | jq -c --arg t "$(fractional "$(iso_ago 360)")" '.timestamp = $t')"
run_verify dev
check 'fractional-second timestamps parse' passed_all

healthy prod
run_verify prod
check 'healthy prod data two minutes old passes' passed_all
check 'prod reads chidock-refresh snapshot_written logs' called_with "logging read resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"chidock-refresh\" AND jsonPayload.event=\"snapshot_written\" --project=$PROD_PROJECT --freshness=1h --limit=1 --format=json"
check 'prod describes the correct Cloud SQL instance' called_with "sql instances describe chidock-prod --project=$PROD_PROJECT"
check 'smoke signs as the prod App Check signer' smoke_env_has "SMOKE_SERVICE_ACCOUNT=$PROD_SIGNER"

set_api 0 "$tcp_probe"
run_verify prod
check 'prod cannot scale down to zero' fails_only api-startup

healthy dev
set_api 0 '{"httpGet":{"path":"/healthz","port":8080},"periodSeconds":10}'
run_verify dev
check 'a ten second startup probe delays the first request' fails_only api-startup

set_api 0 '{"httpGet":{"path":"/healthz","port":8080},"periodSeconds":1}'
run_verify dev
check 'a one-second HTTP probe still fails the TCP check' fails_only api-startup

set_api 0 "$(jq '.tcpSocket.port = 9090' <<<"$tcp_probe")"
run_verify dev
check 'the TCP probe must target the API port' fails_only api-startup

set_api 0 "$(jq '.periodSeconds = 10' <<<"$tcp_probe")"
run_verify dev
check 'the TCP probe must match the default timing' fails_only api-startup

# A snapshot must be strictly younger than the refresh interval plus 120 seconds.
# Dev: six minutes passes and eight fails. Prod: two minutes passes and four fails.
for spec in dev:360:480 prod:120:240 dev:419:420 prod:179:180; do
  IFS=: read -r target age_ok age_bad <<<"$spec"
  healthy "$target"
  set_logs "$(log_entry "$age_ok")"
  run_verify "$target"
  check "$target refresh ${age_ok}s old passes" passed_all
  set_logs "$(log_entry "$age_bad")"
  run_verify "$target"
  check "$target refresh ${age_bad}s old fails" fails_only refresh
done

healthy dev
set_logs "$(log_entry -60)"
run_verify dev
check 'future refresh timestamp fails' fails_only refresh

healthy dev
set_logs
run_verify dev
check 'no snapshot_written logs fails' fails_only refresh

healthy dev
set_scheduler ENABLED '*/1 * * * *'
run_verify dev
check 'mismatched dev cron fails' fails_only scheduler
healthy prod
set_scheduler ENABLED '*/5 * * * *'
run_verify prod
check 'mismatched prod cron fails' fails_only scheduler
healthy dev
set_scheduler PAUSED '*/5 * * * *'
run_verify dev
check 'paused scheduler fails' fails_only scheduler

healthy dev
printf '{"state":"FAILED"}\n' >"$WORK/database.json"
run_verify dev
check 'non-runnable database fails' fails_only database
printf '{}\n' >"$WORK/database.json"
run_verify dev
check 'missing database state fails' fails_only database
printf 'malformed\n' >"$WORK/database.json"
run_verify dev
check 'malformed database output fails' fails_only database
rm "$WORK/database.json"
run_verify dev
check 'unreadable Cloud SQL instance fails' fails_only database

healthy dev
printf '1\n' >"$WORK/pnpm-status"
run_verify dev
check 'failed smoke fails' fails_only smoke

for interval in 0 '"five"' 2.5 61 null; do
  healthy dev
  set_env_outputs dev "$interval" 900
  run_verify dev
  check "invalid interval [$interval] fails" failed
  check "invalid interval [$interval] is explained" stdout_has 'refresh_interval_minutes'
  check "invalid interval [$interval] calls no gcloud" no_gcloud_calls
done
for stale in 0 300 '"900"' null; do
  healthy dev
  set_env_outputs dev 5 "$stale"
  run_verify dev
  check "invalid stale threshold [$stale] fails" failed
  check "invalid stale threshold [$stale] is explained" stdout_has 'snapshot_stale_after_seconds'
  check "invalid stale threshold [$stale] calls no gcloud" no_gcloud_calls
done
healthy dev
jq 'del(.firebase_ios_app_id)' "$WORK/env-dev.json" >"$WORK/env.tmp" && mv "$WORK/env.tmp" "$WORK/env-dev.json"
run_verify dev
check 'missing Firebase app ID fails before gcloud' failed
check 'missing Firebase app ID calls no gcloud' no_gcloud_calls
healthy dev
jq 'del(.appcheck_smoke_service_account)' "$WORK/env-dev.json" >"$WORK/env.tmp" && mv "$WORK/env.tmp" "$WORK/env-dev.json"
run_verify dev
check 'missing App Check signer fails before gcloud' failed
check 'missing App Check signer calls no gcloud' no_gcloud_calls
check 'missing App Check signer is explained' stdout_has 'appcheck_smoke_service_account'
healthy dev
jq 'del(.region)' "$WORK/env-dev.json" >"$WORK/env.tmp" && mv "$WORK/env.tmp" "$WORK/env-dev.json"
run_verify dev
check 'missing region fails before gcloud' failed
check 'missing region calls no gcloud' no_gcloud_calls
check 'missing region is explained' stdout_has 'region'

finish verify-env
