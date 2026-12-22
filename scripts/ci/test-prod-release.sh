#!/usr/bin/env bash
# Credential-free checks for prod-release.sh using stubbed CLIs and a fake clock.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ci/lib/testing.sh
source "$SCRIPT_DIR/lib/testing.sh"
init_work prod-release

RELEASE_SCRIPT="$SCRIPT_DIR/prod-release.sh"
CUTOVER=1000000

mkdir -p "$WORK/bin"

cat >"$WORK/bin/gcloud" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
printf 'gcloud %s\n' "$*" >>"$STUB_DIR/calls"
service="$4"
case "$3" in
  describe)
    cat "$STUB_DIR/$service.json"
    ;;
  update-traffic)
    remaining="$STUB_DIR/$service.failures"
    if [ "$(cat "$remaining" 2>/dev/null || echo 0)" -gt 0 ]; then
      echo $(($(cat "$remaining") - 1)) >"$remaining"
      exit 1
    fi
    ;;
  *)
    printf 'unexpected gcloud call: %s\n' "$*" >&2
    exit 91
    ;;
esac
STUB

cat >"$WORK/bin/date" <<'STUB'
#!/usr/bin/env bash
cat "$STUB_DIR/now"
STUB

cat >"$WORK/bin/sleep" <<'STUB'
#!/usr/bin/env bash
echo $(($(cat "$STUB_DIR/now") + $1)) >"$STUB_DIR/now"
STUB

# Passes when the newest snapshot written by the fake clock's time is young enough.
cat >"$WORK/bin/pnpm" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
printf 'pnpm %s\n' "$*" >>"$STUB_DIR/calls"
now="$(cat "$STUB_DIR/now")"
newest=0
for fetched_at in $SNAPSHOTS; do
  if [ "$fetched_at" -le "$now" ]; then newest="$fetched_at"; fi
done
[ $((now - newest)) -le "$SMOKE_MAX_SNAPSHOT_AGE_SECONDS" ]
STUB
chmod +x "$WORK"/bin/*

reset() {
  rm -rf "$WORK/runner" "$WORK"/*.failures
  mkdir "$WORK/runner"
  : >"$WORK/calls"
  echo "$CUTOVER" >"$WORK/now"
  # The newest revision is a failed candidate, so only status.traffic names the serving one.
  cat >"$WORK/chidock-api.json" <<'JSON'
{"status":{"latestReadyRevisionName":"chidock-api-00009-bad","traffic":[
  {"revisionName":"chidock-api-00007-old","percent":100},
  {"revisionName":"chidock-api-00009-bad","tag":"candidate","url":"https://candidate.example"}]}}
JSON
  cat >"$WORK/chidock-refresh.json" <<'JSON'
{"status":{"latestReadyRevisionName":"chidock-refresh-00005-old","traffic":[
  {"revisionName":"chidock-refresh-00005-old","percent":100,"latestRevision":true}]}}
JSON
}

release() {
  run_capture "$WORK" env PATH="$WORK/bin:$PATH" STUB_DIR="$WORK" RUNNER_TEMP="$WORK/runner" \
    SNAPSHOTS="${SNAPSHOTS:-}" bash "$RELEASE_SCRIPT" "$@"
}

RESTORE_API='gcloud run services update-traffic chidock-api --to-revisions=chidock-api-00007-old=100 --quiet'
RESTORE_REFRESH='gcloud run services update-traffic chidock-refresh --to-revisions=chidock-refresh-00005-old=100 --quiet'
REMOVE_TAG='gcloud run services update-traffic chidock-api --remove-tags=candidate --quiet'

calls_have() { grep -qxF -- "$1" "$WORK/calls"; }
calls_lack() { ! grep -qF -- "$1" "$WORK/calls"; }
calls_empty() { [ ! -s "$WORK/calls" ]; }
call_count_is() { [ "$(grep -cxF -- "$1" "$WORK/calls")" -eq "$2" ]; }
elapsed_at_most() { [ $(($(cat "$WORK/now") - CUTOVER)) -le "$1" ]; }

reset
release
check 'a missing command fails with usage' rejects 'usage:'
release record
check 'record without a service fails with usage' rejects 'usage:'
check 'usage errors call nothing' calls_empty

# Failure before anything was recorded
release restore
check 'restore succeeds when nothing changed' succeeded
check 'restore calls nothing when nothing changed' calls_empty

# Smoke failure: only the API was recorded
release record chidock-api
check 'record succeeds' succeeded
: >"$WORK/calls"
release restore
check 'restore after a smoke failure succeeds' succeeded
check 'restore uses the serving API revision, not the newest' calls_have "$RESTORE_API"
check 'restore removes the candidate tag' calls_have "$REMOVE_TAG"
check 'restore leaves an untouched refresh service alone' calls_lack 'chidock-refresh'

# Stale data, a failed traffic move, or a cancellation: both were recorded
reset
release record chidock-api
release record chidock-refresh
release restore
check 'restore of both services succeeds' succeeded
check 'both: restores refresh' calls_have "$RESTORE_REFRESH"
check 'both: restores the API' calls_have "$RESTORE_API"

# Split traffic
reset
cat >"$WORK/chidock-api.json" <<'JSON'
{"status":{"traffic":[{"revisionName":"a","percent":75},{"revisionName":"b","percent":25,"tag":"kept"}]}}
JSON
release record chidock-api
release restore
check 'restore keeps a traffic split' calls_have 'gcloud run services update-traffic chidock-api --to-revisions=a=75,b=25 --quiet'

# Nothing to roll back to
reset
echo '{"status":{"traffic":[]}}' >"$WORK/chidock-api.json"
release record chidock-api
check 'record fails when no revision serves traffic' failed
: >"$WORK/calls"
release restore
check 'a failed record leaves nothing to restore' calls_empty

# Google Cloud errors during the restore
reset
release record chidock-api
release record chidock-refresh
echo 2 >"$WORK/chidock-refresh.failures"
release restore
check 'restore retries a temporary error' succeeded
check 'restore stops retrying after success' call_count_is "$RESTORE_REFRESH" 3
echo 99 >"$WORK/chidock-refresh.failures"
: >"$WORK/calls"
release restore
check 'restore fails when a service stays broken' rejects 'chidock-refresh'
check 'restore still restores the API' calls_have "$RESTORE_API"

# Fresh data
reset
SNAPSHOTS="$((CUTOVER - 5)) $((CUTOVER + 65))" release wait-for-fresh-data
check 'fresh data passes' succeeded
check 'fresh data runs the API smoke test' calls_have 'pnpm --filter @chidock/api smoke'
check 'fresh data passes within two minutes' elapsed_at_most 120

reset
SNAPSHOTS="$((CUTOVER - 5)) $((CUTOVER + 245))" release wait-for-fresh-data
check 'late data inside five minutes passes' succeeded

reset
SNAPSHOTS="$((CUTOVER - 5))" release wait-for-fresh-data
check 'data from before the switch fails' rejects 'No fresh station data'
check 'the wait ends within five minutes' elapsed_at_most 300

reset
SNAPSHOTS="$((CUTOVER + 50))" release wait-for-fresh-data
check 'data an old request could have written fails' failed

finish prod-release
