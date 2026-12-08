#!/usr/bin/env bash
# Credential-free checks for require-vars.sh, deploy.sh, and run-deployed-e2e.sh. Stub gcloud and
# pnpm executables record their calls; nothing contacts Google Cloud or the deployed API.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AR=us-central1-docker.pkg.dev/chidock-ops-1a2b/chidock
API_IMAGE="$AR/api@sha256:$(printf 'a%.0s' {1..64})"
REFRESH_IMAGE="$AR/refresh-job@sha256:$(printf 'b%.0s' {1..64})"
SCOPE='--region=us-central1 --project=chidock-dev-1a2b'
CANDIDATE_URL=https://candidate---chidock-api-abc123-uc.a.run.app

source "$SCRIPT_DIR/lib/testing.sh"
init_work deploy
STUBS="$WORK/bin"
mkdir -p "$STUBS"

# Records each call. A call whose arguments contain the text in fail-on exits 1.
cat >"$STUBS/gcloud" <<'STUB'
#!/usr/bin/env bash
set -eu
printf '%s\n' "$*" >>"$STUB_DIR/gcloud-calls"
fail_on="$(cat "$STUB_DIR/fail-on")"
if [ -n "$fail_on" ] && [[ "$*" == *"$fail_on"* ]]; then
  echo 'ERROR: (gcloud) PERMISSION_DENIED' >&2
  exit 1
fi
case "$1 $2 $3" in
  'run services describe') cat "$STUB_DIR/service.json" ;;
  'run jobs describe') cat "$STUB_DIR/job-image" ;;
  *) echo "Deploying... Done." ;;
esac
STUB

# Prints the lines in pnpm-output and exits with pnpm-status, like the e2e suite would.
cat >"$STUBS/pnpm" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >"$STUB_DIR/pnpm-args"
cat "$STUB_DIR/pnpm-output"
exit "$(cat "$STUB_DIR/pnpm-status")"
STUB
chmod +x "$STUBS/gcloud" "$STUBS/pnpm"

reset_stubs() {
  STUB_DIR="$(mktemp -d "$WORK/stub.XXXXXX")"
  export STUB_DIR
  : >"$STUB_DIR/gcloud-calls"
  : >"$STUB_DIR/fail-on"
  write_service '[
    {"revisionName": "chidock-api-00007-abc", "percent": 100, "latestRevision": true},
    {"revisionName": "chidock-api-00008-def", "tag": "candidate", "url": "'"$CANDIDATE_URL"'"}
  ]'
  echo "$AR/refresh-job@sha256:$(printf 'c%.0s' {1..64})" >"$STUB_DIR/job-image"
}

write_service() { printf '{"status": {"traffic": %s}}\n' "$1" >"$STUB_DIR/service.json"; }

run_deploy() {
  run_capture "$STUB_DIR" env GCLOUD_BIN="$STUBS/gcloud" GCP_REGION=us-central1 \
    GCP_PROJECT_ID=chidock-dev-1a2b AR_REPO="$AR" bash "$SCRIPT_DIR/deploy.sh" "$@"
}

calls_are() { [ "$(cat "$STUB_DIR/gcloud-calls")" = "$1" ]; }
no_calls() { [ ! -s "$STUB_DIR/gcloud-calls" ]; }
not_called() { ! grep -qF -- "$1" "$STUB_DIR/gcloud-calls"; }

echo '# require-vars'
run_capture "$WORK" env PRESENT=value bash "$SCRIPT_DIR/require-vars.sh" PRESENT
check 'accepts set variables' succeeded
run_capture "$WORK" env PRESENT=value EMPTY= bash "$SCRIPT_DIR/require-vars.sh" PRESENT EMPTY UNSET
check 'rejects empty and unset variables' rejects 'EMPTY UNSET'
check 'does not list set variables' stderr_lacks 'PRESENT'

echo '# previous'
reset_stubs
run_deploy previous
check 'previous exits 0' succeeded
check 'previous prints the serving revision and refresh image' stdout_is "$(printf \
  'previous_api_revision=chidock-api-00007-abc\nprevious_refresh_image=%s' "$(cat "$STUB_DIR/job-image")")"
check 'previous only reads' calls_are "$(printf '%s\n' \
  "run services describe chidock-api $SCOPE --format=json" \
  "run jobs describe station-refresh $SCOPE --format=value(spec.template.spec.template.spec.containers[0].image)")"

reset_stubs
write_service '[
  {"revisionName": "chidock-api-00006-xyz", "percent": 90},
  {"revisionName": "chidock-api-00007-abc", "percent": 10}
]'
run_deploy previous
check 'previous records a traffic split as revision=percent pairs' stdout_is "$(printf \
  'previous_api_revision=chidock-api-00006-xyz=90,chidock-api-00007-abc=10\nprevious_refresh_image=%s' \
  "$(cat "$STUB_DIR/job-image")")"

reset_stubs
echo 'run services describe' >"$STUB_DIR/fail-on"
run_deploy previous
check 'previous fails when the service cannot be read' rejects 'chidock-api'
check 'previous prints nothing after a read failure' stdout_empty

echo '# candidate'
reset_stubs
run_deploy candidate "$API_IMAGE"
check 'candidate exits 0' succeeded
check 'candidate deploys a no-traffic tagged revision, then reads its URL' calls_are "$(printf '%s\n' \
  "run deploy chidock-api --image=$API_IMAGE --no-traffic --tag=candidate $SCOPE --quiet" \
  "run services describe chidock-api $SCOPE --format=json")"
check 'candidate prints only the candidate URL' stdout_is "candidate_url=$CANDIDATE_URL"

reset_stubs
echo 'run deploy' >"$STUB_DIR/fail-on"
run_deploy candidate "$API_IMAGE"
check 'a failed candidate deploy fails' failed
check 'a failed candidate deploy prints no URL' stdout_empty
check 'a failed candidate deploy reads nothing more' not_called 'services describe'

reset_stubs
write_service '[{"revisionName": "chidock-api-00007-abc", "percent": 100}]'
run_deploy candidate "$API_IMAGE"
check 'a missing candidate tag fails' rejects 'candidate URL'
check 'a missing candidate tag prints no URL' stdout_empty

echo '# refresh'
reset_stubs
run_deploy refresh "$REFRESH_IMAGE"
check 'refresh exits 0' succeeded
check 'refresh updates the job by digest, then runs it and waits' calls_are "$(printf '%s\n' \
  "run jobs update station-refresh --image=$REFRESH_IMAGE $SCOPE --quiet" \
  "run jobs execute station-refresh $SCOPE --wait --quiet")"
check 'refresh prints nothing on stdout' stdout_empty

reset_stubs
echo 'jobs update' >"$STUB_DIR/fail-on"
run_deploy refresh "$REFRESH_IMAGE"
check 'a failed job update fails' failed
check 'a failed job update never runs the job' not_called 'jobs execute'

reset_stubs
echo 'jobs execute' >"$STUB_DIR/fail-on"
run_deploy refresh "$REFRESH_IMAGE"
check 'a failed refresh execution fails' failed

echo '# promote'
reset_stubs
run_deploy promote
check 'promote exits 0' succeeded
check 'promote moves traffic to the latest revision, then drops the candidate tag' calls_are "$(printf '%s\n' \
  "run services update-traffic chidock-api --to-latest $SCOPE --quiet" \
  "run services update-traffic chidock-api --remove-tags=candidate $SCOPE --quiet")"

reset_stubs
echo 'to-latest' >"$STUB_DIR/fail-on"
run_deploy promote
check 'a failed traffic move fails' failed
check 'a failed traffic move keeps the candidate tag' not_called 'remove-tags'

echo '# image validation'
for image in "$AR/api:0123456789abcdef0123456789abcdef01234567" "$AR/api@sha256:abc" \
  "other.example/chidock/api@sha256:$(printf 'a%.0s' {1..64})" "$REFRESH_IMAGE" ""; do
  reset_stubs
  run_deploy candidate "$image"
  check "candidate rejects '$image'" rejects 'digest reference'
  check "candidate makes no call for '$image'" no_calls
done
for image in "$API_IMAGE" "$AR/refresh-job:latest"; do
  reset_stubs
  run_deploy refresh "$image"
  check "refresh rejects '$image'" rejects 'digest reference'
  check "refresh makes no call for '$image'" no_calls
done

echo '# configuration and usage'
for name in GCP_PROJECT_ID GCP_REGION AR_REPO; do
  reset_stubs
  run_capture "$STUB_DIR" env GCLOUD_BIN="$STUBS/gcloud" GCP_REGION=us-central1 \
    GCP_PROJECT_ID=chidock-dev-1a2b AR_REPO="$AR" "$name=" bash "$SCRIPT_DIR/deploy.sh" promote
  check "requires $name" rejects "$name"
  check "makes no call without $name" no_calls
done
reset_stubs
run_deploy candidate
check 'missing image prints usage' rejects 'usage'
run_deploy rollback
check 'unknown subcommand prints usage' rejects 'usage'
check 'usage errors make no call' no_calls

echo '# run-deployed-e2e'
SAFE_LINES='PASS health-and-version
PASS nearby-stations
FAIL trip: STATUS_MISMATCH'
UNSAFE_LINES="GET $CANDIDATE_URL/v1/stations/nearby?lat=41.8781&lng=-87.6298
Authorization: Bearer eyJhbGciOiJSUzI1NiJ9.secret
  41.8781,-87.6298
PASS trip with detail
pass places-search
FAIL trip: bad status"

run_e2e() {
  printf '%s\n' "$1" >"$STUB_DIR/pnpm-output"
  echo "$2" >"$STUB_DIR/pnpm-status"
  run_capture "$STUB_DIR" env PNPM_BIN="$STUBS/pnpm" bash "$SCRIPT_DIR/run-deployed-e2e.sh"
}
all_out() { cat "$RUN_OUT" "$RUN_ERR"; }
leaks_nothing() { ! all_out | grep -qE 'http|Bearer|eyJ|41\.87|87\.62|detail|bad status|^pass'; }

reset_stubs
run_e2e "$(printf '%s\n%s' "PASS health-and-version
PASS nearby-stations" "$UNSAFE_LINES" | grep -v '^FAIL')" 0
check 'e2e: a passing suite exits 0' succeeded
check 'e2e: runs the deployed suite through pnpm' \
  grep -qxF -- '--silent --filter @chidock/e2e run test:deployed' "$STUB_DIR/pnpm-args"
check 'e2e: forwards only safe reporter lines' stdout_is "$(printf 'PASS health-and-version\nPASS nearby-stations')"
check 'e2e: drops URLs, tokens, coordinates, and other unsafe lines' leaks_nothing

reset_stubs
run_e2e "$(printf '%s\n%s' "$SAFE_LINES" "$UNSAFE_LINES")" 3
check 'e2e: keeps the suite exit code' [ "$RUN_STATUS" -eq 3 ]
check 'e2e: forwards safe PASS and FAIL lines' stdout_is "$SAFE_LINES"
check 'e2e: drops unsafe lines from a failing run' leaks_nothing

reset_stubs
run_e2e "$UNSAFE_LINES" 1
check 'e2e: a failure without a FAIL line fails' failed
check 'e2e: a failure without a FAIL line is reported safely' stdout_is 'FAIL e2e: suite failed'
check 'e2e: drops unsafe lines from an unreported failure' leaks_nothing

reset_stubs
run_e2e "$SAFE_LINES" 0
check 'e2e: a FAIL line fails even when the suite exits 0' failed
check 'e2e: a reported failure is not reported twice' stdout_is "$SAFE_LINES"

finish deploy
