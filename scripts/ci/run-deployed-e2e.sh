#!/usr/bin/env bash
# Runs EP-12's deployed end-to-end suite from the repository root and forwards only SafeReporter
# lines, because any other line may hold request URLs, coordinates, or tokens. Exits with the
# suite's status, and fails when the suite reports a FAIL line.
set -euo pipefail

PNPM_BIN="${PNPM_BIN:-pnpm}"
# Matches SAFE_REPORTER_LINE in e2e/src/reporter.ts.
readonly SAFE_LINE='^(PASS|FAIL) [a-z0-9-]+(: [A-Z_]+)?$'

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

# Returns 1 when it forwarded a FAIL line.
forward_safe_lines() {
  local line reported=0
  while IFS= read -r line || [ -n "$line" ]; do
    line=${line%$'\r'}
    [[ $line =~ $SAFE_LINE ]] || continue
    printf '%s\n' "$line"
    [[ $line != FAIL\ * ]] || reported=1
  done
  return "$reported"
}

set +e
"$PNPM_BIN" --silent --filter @chidock/e2e run test:deployed 2>&1 | forward_safe_lines
statuses=("${PIPESTATUS[@]}")
set -e
suite=${statuses[0]}
reported=${statuses[1]}

if [ "$suite" -ne 0 ]; then
  [ "$reported" -ne 0 ] || echo 'FAIL e2e: suite failed'
  exit "$suite"
fi
[ "$reported" -eq 0 ] || exit 1
