# Shared harness for scripts/ci/test-*.sh. Source it, call init_work, then check and finish.

failures=0

init_work() {
  WORK="$(mktemp -d "${TMPDIR:-/tmp}/chidock-test-$1.XXXXXX")"
  WORK="$(cd "$WORK" && pwd -P)"
  trap 'rm -rf "$WORK"' EXIT
}

check() {
  local name=$1
  shift
  if "$@" >/dev/null 2>&1; then
    printf 'ok - %s\n' "$name"
  else
    printf 'not ok - %s\n' "$name"
    failures=$((failures + 1))
  fi
}

# Runs a command in $1 (a state directory) and sets RUN_STATUS, RUN_OUT, and RUN_ERR.
run_capture() {
  local dir=$1
  shift
  RUN_OUT="$dir/stdout"
  RUN_ERR="$dir/stderr"
  set +e
  "$@" >"$RUN_OUT" 2>"$RUN_ERR"
  RUN_STATUS=$?
  set -e
}

succeeded() { [ "$RUN_STATUS" -eq 0 ]; }
failed() { [ "$RUN_STATUS" -ne 0 ]; }
stdout_is() { [ "$(cat "$RUN_OUT")" = "$1" ]; }
stdout_empty() { [ ! -s "$RUN_OUT" ]; }
stderr_has() { grep -qF -- "$1" "$RUN_ERR"; }
stderr_lacks() { ! grep -qF -- "$1" "$RUN_ERR"; }
# Fails with a nonzero status and mentions $1 on stderr.
rejects() { failed && stderr_has "$1"; }

finish() {
  if [ "$failures" -ne 0 ]; then
    printf '%d check(s) failed\n' "$failures"
    exit 1
  fi
  printf 'all %s checks passed\n' "$1"
}
