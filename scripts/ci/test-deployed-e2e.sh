#!/usr/bin/env bash
# Credential-free checks for run-deployed-e2e.sh. A stub pnpm prints what the suite might print;
# nothing contacts the deployed API.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CANDIDATE_URL=https://candidate---chidock-api-abc123-uc.a.run.app
SAFE_LINES='PASS health-and-version
PASS nearby-stations
FAIL trip: STATUS_MISMATCH'
UNSAFE_LINES="GET $CANDIDATE_URL/v1/stations/nearby?lat=41.8781&lng=-87.6298
Authorization: Bearer eyJhbGciOiJSUzI1NiJ9.secret
  41.8781,-87.6298
PASS trip with detail
pass places-search
FAIL trip: bad status"

source "$SCRIPT_DIR/lib/testing.sh"
init_work deployed-e2e
STUBS="$WORK/bin"
mkdir -p "$STUBS"

# Prints the lines in pnpm-output and exits with pnpm-status, like the e2e suite would.
cat >"$STUBS/pnpm" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >"$STUB_DIR/pnpm-args"
cat "$STUB_DIR/pnpm-output"
exit "$(cat "$STUB_DIR/pnpm-status")"
STUB
chmod +x "$STUBS/pnpm"

run_e2e() {
  STUB_DIR="$(mktemp -d "$WORK/stub.XXXXXX")"
  export STUB_DIR
  printf '%s\n' "$1" >"$STUB_DIR/pnpm-output"
  echo "$2" >"$STUB_DIR/pnpm-status"
  run_capture "$STUB_DIR" env PNPM_BIN="$STUBS/pnpm" bash "$SCRIPT_DIR/run-deployed-e2e.sh"
}
leaks_nothing() { ! cat "$RUN_OUT" "$RUN_ERR" | grep -qE 'http|Bearer|eyJ|41\.87|87\.62|detail|bad status|^pass'; }

run_e2e "$(printf '%s\n%s' "PASS health-and-version
PASS nearby-stations" "$UNSAFE_LINES" | grep -v '^FAIL')" 0
check 'a passing suite exits 0' succeeded
check 'runs the deployed suite through pnpm' \
  grep -qxF -- '--silent --filter @chidock/e2e run test:deployed' "$STUB_DIR/pnpm-args"
check 'forwards only safe reporter lines' stdout_is "$(printf 'PASS health-and-version\nPASS nearby-stations')"
check 'drops URLs, tokens, coordinates, and other unsafe lines' leaks_nothing

run_e2e "$(printf '%s\n%s' "$SAFE_LINES" "$UNSAFE_LINES")" 3
check 'keeps the suite exit code' [ "$RUN_STATUS" -eq 3 ]
check 'forwards safe PASS and FAIL lines' stdout_is "$SAFE_LINES"
check 'drops unsafe lines from a failing run' leaks_nothing

run_e2e "$UNSAFE_LINES" 1
check 'a failure without a FAIL line fails' failed
check 'a failure without a FAIL line is reported safely' stdout_is 'FAIL e2e: suite failed'
check 'drops unsafe lines from an unreported failure' leaks_nothing

run_e2e "$SAFE_LINES" 0
check 'a FAIL line fails even when the suite exits 0' failed
check 'a reported failure is not reported twice' stdout_is "$SAFE_LINES"

finish deployed-e2e
