#!/usr/bin/env bash
# Credential-free checks for require-vars.sh and deploy.sh. A stub gcloud records its calls;
# nothing contacts Google Cloud.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SHA=0123456789abcdef0123456789abcdef01234567
API_IMAGE=registry.example/chidock/api@sha256:$(printf 'a%.0s' {1..64})
REFRESH_IMAGE=registry.example/chidock/refresh-job@sha256:$(printf 'b%.0s' {1..64})

source "$SCRIPT_DIR/lib/testing.sh"
init_work deploy
STUBS="$WORK/bin"
mkdir -p "$STUBS"

cat >"$STUBS/gcloud" <<'STUB'
#!/usr/bin/env bash
set -eu
printf '%s\n' "$*" >>"$STUB_DIR/gcloud-calls"
if [ "$1 $2 $3" = 'run services describe' ]; then cat "$STUB_DIR/api-url"; fi
STUB
chmod +x "$STUBS/gcloud"

reset_stubs() {
  STUB_DIR="$(mktemp -d "$WORK/stub.XXXXXX")"
  echo https://api.example.test >"$STUB_DIR/api-url"
  : >"$STUB_DIR/gcloud-calls"
  : >"$STUB_DIR/output"
  : >"$STUB_DIR/summary"
}

run_deploy() {
  run_capture "$STUB_DIR" env STUB_DIR="$STUB_DIR" GCLOUD_BIN="$STUBS/gcloud" \
    GCP_REGION=us-central1 GCP_PROJECT_ID=chidock-dev-1a2b COMMIT_SHA="$SHA" \
    GITHUB_OUTPUT="$STUB_DIR/output" GITHUB_STEP_SUMMARY="$STUB_DIR/summary" \
    bash "$SCRIPT_DIR/deploy.sh" "$@"
}

gcloud_called() { grep -qxF -- "$1" "$STUB_DIR/gcloud-calls"; }
file_has() { grep -qF -- "$2" "$STUB_DIR/$1"; }

echo '# require-vars'
run_capture "$WORK" env PRESENT=value bash "$SCRIPT_DIR/require-vars.sh" PRESENT
check 'accepts set variables' succeeded
run_capture "$WORK" env PRESENT=value EMPTY= bash "$SCRIPT_DIR/require-vars.sh" PRESENT EMPTY UNSET
check 'rejects empty and unset variables' rejects 'EMPTY UNSET'
check 'does not list set variables' stderr_lacks 'PRESENT'

echo '# deploy'
reset_stubs
run_deploy "$API_IMAGE" "$REFRESH_IMAGE"
check 'deploy exits 0' succeeded
check 'deploys the API by digest' gcloud_called \
  "run deploy chidock-api --image=$API_IMAGE --region=us-central1 --project=chidock-dev-1a2b --quiet"
check 'updates the refresh job by digest' gcloud_called \
  "run jobs update station-refresh --image=$REFRESH_IMAGE --region=us-central1 --project=chidock-dev-1a2b --quiet"
check 'runs the refresh job and waits' gcloud_called \
  'run jobs execute station-refresh --region=us-central1 --project=chidock-dev-1a2b --wait --quiet'
check 'writes the API URL output' file_has output 'api_url=https://api.example.test'
check 'summarizes the commit and images' file_has summary "$SHA"
check 'summary lists the API image' file_has summary "$API_IMAGE"
check 'summary lists the refresh image' file_has summary "$REFRESH_IMAGE"

reset_stubs
: >"$STUB_DIR/api-url"
run_deploy "$API_IMAGE" "$REFRESH_IMAGE"
check 'a service without a URL fails' rejects 'no URL'
check 'a service without a URL writes no output' [ ! -s "$STUB_DIR/output" ]

reset_stubs
run_deploy "$API_IMAGE"
check 'missing arguments print usage' rejects 'usage'
check 'missing arguments call nothing' [ ! -s "$STUB_DIR/gcloud-calls" ]

finish deploy
