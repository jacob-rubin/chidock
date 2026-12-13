#!/usr/bin/env bash
# Credential-free checks for refresh-gate.sh. A stub gcloud lists executions; the job is never started.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DIGEST=sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
REFRESH_IMAGE=us-central1-docker.pkg.dev/p/chidock/refresh-job:abc123
OLD_IMAGE=us-central1-docker.pkg.dev/p/chidock/refresh-job:previous
NEW_IMAGE=us-central1-docker.pkg.dev/p/chidock/refresh-job@$DIGEST
SINCE=2026-12-13T12:00:00Z

source "$SCRIPT_DIR/lib/testing.sh"
init_work refresh-gate
STUBS="$WORK/bin"
mkdir -p "$STUBS"

cat >"$STUBS/gcloud" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$STUB_DIR/gcloud-calls"
if [[ $* == *'jobs execute'* || $* == *'jobs run'* ]]; then
  echo 'refusing to start a job' >&2
  exit 99
fi
if [[ $* == *'artifacts docker images describe'* ]]; then
  printf '%s\n' "$DIGEST"
  exit 0
fi
if [[ $* == *'executions list'* ]]; then
  cat "$STUB_DIR/executions.json"
  exit 0
fi
echo "unexpected gcloud: $*" >&2
exit 1
STUB
chmod +x "$STUBS/gcloud"

run_gate() {
  STUB_DIR="$(mktemp -d "$WORK/stub.XXXXXX")"
  export STUB_DIR
  printf '%s\n' "$1" >"$STUB_DIR/executions.json"
  run_capture "$STUB_DIR" env \
    PATH="$STUBS:$PATH" \
    DIGEST="$DIGEST" \
    REFRESH_IMAGE="$REFRESH_IMAGE" \
    REFRESH_UPDATED_AT="$SINCE" \
    CHIDOCK_GATE_INTERVAL_SECONDS=0 \
    CHIDOCK_GATE_ATTEMPTS=1 \
    bash "$SCRIPT_DIR/refresh-gate.sh"
}
no_execute() { ! grep -qE 'execute|jobs run' "$STUB_DIR/gcloud-calls"; }

OLD_FRESH='{"startTime":"2026-12-13T11:58:00Z","succeededCount":1,"failedCount":0,"template":{"containers":[{"image":"'"$OLD_IMAGE"'"}]}}'
NEW_FAILED='{"startTime":"2026-12-13T12:01:00Z","succeededCount":0,"failedCount":1,"template":{"containers":[{"image":"'"$NEW_IMAGE"'"}]}}'
run_gate "[$OLD_FRESH,$NEW_FAILED]"
check 'a fresh old snapshot and a failed new job are not ready' failed
check 'that failure names the missing execution' stderr_has 'no successful scheduled execution'
check 'that failure prints no fetch time' stdout_empty
check 'the gate does not start the job' no_execute

STARTED=2026-12-13T12:02:00.123456Z
NEW_OK='{"startTime":"'"$STARTED"'","succeededCount":1,"failedCount":0,"template":{"containers":[{"image":"'"$NEW_IMAGE"'"}]}}'
run_gate "[$NEW_OK]"
check 'a successful new execution is ready' succeeded
check 'the fetch floor is that execution start' stdout_is "$STARTED"
check 'a successful check does not start the job' no_execute

TAG_OK='{"startTime":"2026-12-13T12:03:00Z","succeededCount":1,"failedCount":0,"template":{"containers":[{"image":"'"$REFRESH_IMAGE"'"}]}}'
run_gate "[$TAG_OK]"
check 'an execution of the tagged image is ready' stdout_is '2026-12-13T12:03:00Z'

NESTED='{"status":{"startTime":"2026-12-13T12:04:00Z","succeededCount":1,"failedCount":0},"spec":{"template":{"spec":{"containers":[{"image":"'"$NEW_IMAGE"'"}]}}}}'
run_gate "[$NESTED]"
check 'a nested execution shape is ready' stdout_is '2026-12-13T12:04:00Z'

BEFORE='{"startTime":"2026-12-13T11:59:00Z","succeededCount":1,"failedCount":0,"template":{"containers":[{"image":"'"$NEW_IMAGE"'"}]}}'
run_gate "[$BEFORE]"
check 'a new image that started before the update is not this deploy' failed
check 'an early execution prints no fetch time' stdout_empty

finish refresh-gate
