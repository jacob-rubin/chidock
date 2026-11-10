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
TOKEN=stub-secret-token
COORDINATE=41.8781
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
  'auth print-access-token')
    [ ! -f "$STUB_DIR/token.fail" ] || exit 1
    printf '%s\n' "$STUB_TOKEN"
    ;;
  'scheduler jobs') cat "$STUB_DIR/scheduler.json" ;;
  'run jobs') cat "$STUB_DIR/executions.json" ;;
  *) exit 93 ;;
esac
STUB

cat >"$WORK/bin/curl" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
printf 'curl %s\n' "$*" >>"$STUB_DIR/calls"
cat >>"$STUB_DIR/curl-headers"
doc=''
for arg in "$@"; do
  case "$arg" in
    */documents/stations/latest\?*) doc=latest ;;
    */documents/snapshots\?*) doc=snapshots ;;
  esac
done
[ -n "$doc" ] && [ -f "$STUB_DIR/$doc.json" ] || exit 22
cat "$STUB_DIR/$doc.json"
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

# Arguments: Completed condition status, seconds since completion.
execution() {
  jq -nc --arg s "$1" --arg t "$(iso_ago "$2")" \
    '{metadata: {name: "done"}, status: {completionTime: $t, conditions: [{type: "Completed", status: $s}]}}'
}
running_execution() {
  jq -nc '{metadata: {name: "running"}, status: {conditions: [{type: "Completed", status: "Unknown"}]}}'
}
set_executions() { printf '%s\n' "$@" | jq -s . >"$WORK/executions.json"; }

# Arguments: stationCount string, fetchedAt timestamp (empty omits the field).
set_latest() {
  jq -n --arg c "$1" --arg t "$2" --argjson lat "$COORDINATE" \
    '{name: "stations/latest", fields: ({stationCount: {integerValue: $c}, stations: {arrayValue: {values: [{doubleValue: $lat}]}}}
      + (if $t == "" then {} else {fetchedAt: {timestampValue: $t}} end))}' >"$WORK/latest.json"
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

# Healthy data: dev six minutes old on a five-minute cadence, prod two minutes old on one minute.
healthy() {
  local age=360 cron='*/5 * * * *'
  set_env_outputs dev 5 900
  set_env_outputs prod 1 300
  if [ "$1" = prod ]; then
    age=120
    cron='*/1 * * * *'
  fi
  set_scheduler ENABLED "$cron"
  set_executions "$(execution True "$age")"
  set_latest 1712 "$(iso_ago "$age")"
  jq -n --argjson lat "$COORDINATE" '{documents: [{name: "snapshots/x", fields: {stationCount: {integerValue: "1712"}, lat: {doubleValue: $lat}}}]}' >"$WORK/snapshots.json"
  printf '%s\n' "$NOW" >"$WORK/now"
  printf '0\n' >"$WORK/pnpm-status"
  rm -f "$WORK/token.fail"
}

run_verify() {
  : >"$WORK/calls"
  : >"$WORK/curl-headers"
  : >"$WORK/pnpm-env"
  run_capture "$WORK" env PATH="$WORK/bin:$PATH" STUB_DIR="$WORK" EXPECTED_REPO="$FIXTURE" \
    STUB_TOKEN="$TOKEN" SMOKE_EXPECT_APP_CHECK=false \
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
headers_have() { grep -qF -- "$1" "$WORK/curl-headers"; }
token_not_in_argv() { ! grep -qF -- "$TOKEN" "$WORK/calls"; }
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
for name in scheduler execution snapshot history smoke; do
  check "healthy dev reports PASS $name" stdout_has "PASS $name"
done
check 'dev reads the scheduler named by the output' called_with 'scheduler jobs describe station-refresh-every-minute'
check 'dev scopes scheduler to region and project' called_with "--location=us-central1 --project=$DEV_PROJECT"
check 'dev lists station-refresh executions' called_with "run jobs executions list --job=station-refresh --region=us-central1 --project=$DEV_PROJECT"
check 'latest snapshot requests only stationCount and fetchedAt' \
  called_with 'documents/stations/latest?mask.fieldPaths=stationCount&mask.fieldPaths=fetchedAt'
check 'history requests one masked document' called_with 'documents/snapshots?pageSize=1&mask.fieldPaths=stationCount'
check 'Firestore requests carry the token in a header' headers_have "Authorization: Bearer $TOKEN"
check 'Firestore requests bill the environment project' headers_have "x-goog-user-project: $DEV_PROJECT"
check 'token never appears in command arguments' token_not_in_argv
check 'token never appears in output' output_lacks "$TOKEN"
check 'coordinates never appear in output' output_lacks "$COORDINATE"
check 'API URL never appears in output' output_lacks 'a.run.app'
check 'smoke signs as the dev App Check signer' smoke_env_has "SMOKE_SERVICE_ACCOUNT=$DEV_SIGNER"
check 'smoke result names the dev signer' stdout_has "PASS smoke (authenticated endpoint checks as $DEV_SIGNER)"
check 'dev never reads ops outputs' not_called_with 'terraform/ops'
check 'smoke uses the dev Firebase app' smoke_env_has 'FIREBASE_IOS_APP_ID=1:123:ios:dev'
check 'smoke uses the dev project' smoke_env_has "GCP_PROJECT_ID=$DEV_PROJECT"
check 'smoke uses the dev API' smoke_env_has 'API_URL=https://chidock-api-dev.a.run.app'
check 'smoke always expects App Check' smoke_env_has 'SMOKE_EXPECT_APP_CHECK=true'

healthy dev
set_executions "$(execution True 360 | jq -c --arg t "$(fractional "$(iso_ago 360)")" '.status.completionTime = $t')"
set_latest 1712 "$(fractional "$(iso_ago 360)")"
run_verify dev
check 'fractional-second timestamps parse' passed_all

healthy prod
run_verify prod
check 'healthy prod data two minutes old passes' passed_all
check 'prod scopes calls to the prod project' called_with "--project=$PROD_PROJECT"
check 'smoke signs as the prod App Check signer' smoke_env_has "SMOKE_SERVICE_ACCOUNT=$PROD_SIGNER"

# Age limits: execution interval*60+120, snapshot interval*60+240, strictly younger than.
for spec in dev:419:420:539:540 prod:179:180:299:300; do
  IFS=: read -r target exec_ok exec_bad snap_ok snap_bad <<<"$spec"
  healthy "$target"
  set_executions "$(execution True "$exec_ok")"
  run_verify "$target"
  check "$target execution ${exec_ok}s old passes" passed_all
  set_executions "$(execution True "$exec_bad")"
  run_verify "$target"
  check "$target execution ${exec_bad}s old fails" fails_only execution
  healthy "$target"
  set_latest 1712 "$(iso_ago "$snap_ok")"
  run_verify "$target"
  check "$target snapshot ${snap_ok}s old passes" passed_all
  set_latest 1712 "$(iso_ago "$snap_bad")"
  run_verify "$target"
  check "$target snapshot ${snap_bad}s old fails" fails_only snapshot
done

healthy dev
set_executions "$(execution True -60)"
run_verify dev
check 'future execution completion fails' fails_only execution
healthy dev
set_latest 1712 "$(iso_ago -60)"
run_verify dev
check 'future fetchedAt fails' fails_only snapshot

healthy dev
set_executions "$(execution True 360)" "$(execution False 60)"
run_verify dev
check 'newest failed execution fails despite an older success' fails_only execution
healthy dev
set_executions "$(running_execution)" "$(execution True 360)"
run_verify dev
check 'running newest execution is skipped' passed_all
healthy dev
set_executions
run_verify dev
check 'no executions fails' fails_only execution
healthy dev
set_executions "$(running_execution)"
run_verify dev
check 'only a running execution fails' fails_only execution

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
set_latest 1499 "$(iso_ago 360)"
run_verify dev
check 'stationCount below 1500 fails' fails_only snapshot
set_latest 1500 "$(iso_ago 360)"
run_verify dev
check 'stationCount of 1500 passes' passed_all
set_latest 1712 ''
run_verify dev
check 'missing fetchedAt fails' fails_only snapshot
set_latest 1712 yesterday
run_verify dev
check 'malformed fetchedAt fails' fails_only snapshot
set_latest '' "$(iso_ago 360)"
run_verify dev
check 'missing stationCount fails' fails_only snapshot
rm "$WORK/latest.json"
run_verify dev
check 'unreadable latest document fails' fails_only snapshot

healthy dev
printf '{}\n' >"$WORK/snapshots.json"
run_verify dev
check 'empty snapshot history fails' fails_only history

healthy dev
touch "$WORK/token.fail"
run_verify dev
check 'token failure fails both Firestore checks' failed
check 'token failure reports snapshot' stdout_has 'FAIL snapshot'
check 'token failure reports history' stdout_has 'FAIL history'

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
for stale in 539 '"900"' null; do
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
