#!/usr/bin/env bash
# Credential-free checks for promotion.sh. Stub gh and gcloud executables replay canned
# GitHub API and Artifact Registry responses; nothing contacts GitHub or Google Cloud.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROMOTION="$SCRIPT_DIR/promotion.sh"
SHA=0123456789abcdef0123456789abcdef01234567
OTHER_SHA=89abcdef0123456789abcdef0123456789abcdef
REPO=example-owner/chidock
AR=us-central1-docker.pkg.dev/chidock-ops-1a2b/chidock
API_DIGEST=sha256:$(printf 'a%.0s' {1..64})
REFRESH_DIGEST=sha256:$(printf 'b%.0s' {1..64})
OTHER_DIGEST=sha256:$(printf 'c%.0s' {1..64})
API_REF="$AR/api@$API_DIGEST"
REFRESH_REF="$AR/refresh-job@$REFRESH_DIGEST"
NOT_FOUND_TEXT="Images for $SHA not found. Tag a commit successfully deployed to dev from main."

WORK="$(mktemp -d "${TMPDIR:-/tmp}/chidock-test-promotion.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
STUBS="$WORK/bin"
mkdir -p "$STUBS"

failures=0
pass() { printf 'ok - %s\n' "$1"; }
fail() {
  printf 'not ok - %s\n' "$1"
  failures=$((failures + 1))
}
check() {
  local name=$1
  shift
  if "$@" >/dev/null 2>&1; then pass "$name"; else fail "$name"; fi
}

cat >"$STUBS/gh" <<'STUB'
#!/usr/bin/env bash
set -eu
printf '%s\n' "$*" >>"$STUB_DIR/gh-calls"
if [ "$(cat "$STUB_DIR/gh-mode")" = fail ]; then
  echo 'HTTP 403: Resource not accessible by integration' >&2
  exit 1
fi
case "$*" in
  *"/artifacts"*) cat "$STUB_DIR/artifacts.json" ;;
  *"/runs"*) cat "$STUB_DIR/runs.json" ;;
  *) echo "unexpected gh call" >&2; exit 64 ;;
esac
STUB

cat >"$STUBS/gcloud" <<'STUB'
#!/usr/bin/env bash
set -eu
printf '%s\n' "$*" >>"$STUB_DIR/gcloud-calls"
if [ "$1 $2 $3 $4" != 'artifacts docker images describe' ] ||
  [ "$6" != '--format=value(image_summary.digest)' ]; then
  echo 'unexpected gcloud call' >&2
  exit 64
fi
image="${5##*/}"
image="${image%%:*}"
behavior="$(cat "$STUB_DIR/digest-$image")"
case "$behavior" in
  NOT_FOUND)
    echo 'ERROR: (gcloud.artifacts.docker.images.describe) NOT_FOUND: Requested entity was not found.' >&2
    exit 1
    ;;
  DENIED)
    echo "ERROR: (gcloud.artifacts.docker.images.describe) PERMISSION_DENIED: Permission 'artifactregistry.repositories.downloadArtifacts' denied on resource (or it may not exist)." >&2
    exit 1
    ;;
  *) printf '%s\n' "$behavior" ;;
esac
STUB
chmod +x "$STUBS/gh" "$STUBS/gcloud"

# Fresh stub state with a successful dev run, a live manifest artifact, and both images.
reset_stubs() {
  STUB_DIR="$(mktemp -d "$WORK/stub.XXXXXX")"
  export STUB_DIR
  echo ok >"$STUB_DIR/gh-mode"
  cat >"$STUB_DIR/runs.json" <<JSON
{"total_count": 4, "workflow_runs": [
  {"id": 100, "run_number": 5, "head_sha": "$SHA", "head_branch": "main", "event": "push", "conclusion": "success"},
  {"id": 300, "run_number": 9, "head_sha": "$SHA", "head_branch": "main", "event": "push", "conclusion": "failure"},
  {"id": 200, "run_number": 7, "head_sha": "$SHA", "head_branch": "main", "event": "push", "conclusion": "success"},
  {"id": 400, "run_number": 11, "head_sha": "$OTHER_SHA", "head_branch": "main", "event": "push", "conclusion": "success"}
]}
JSON
  echo "{\"artifacts\": [{\"id\": 1, \"name\": \"dev-images-$SHA\", \"expired\": false}]}" \
    >"$STUB_DIR/artifacts.json"
  echo "$API_DIGEST" >"$STUB_DIR/digest-api"
  echo "$REFRESH_DIGEST" >"$STUB_DIR/digest-refresh-job"
  write_manifest "$SHA" "$API_REF" "$REFRESH_REF"
}

write_manifest() {
  printf '{"commitSha": "%s", "apiImage": "%s", "refreshImage": "%s"}\n' "$1" "$2" "$3" \
    >"$STUB_DIR/dev-images.json"
}

# Runs promotion.sh with stubbed tools; sets RUN_STATUS, and RUN_OUT/RUN_ERR files.
run_promotion() {
  RUN_OUT="$STUB_DIR/stdout"
  RUN_ERR="$STUB_DIR/stderr"
  set +e
  GH_BIN="$STUBS/gh" GCLOUD_BIN="$STUBS/gcloud" bash "$PROMOTION" "$@" >"$RUN_OUT" 2>"$RUN_ERR"
  RUN_STATUS=$?
  set -e
}

succeeded() { [ "$RUN_STATUS" -eq 0 ]; }
failed() { [ "$RUN_STATUS" -ne 0 ]; }
stdout_is() { [ "$(cat "$RUN_OUT")" = "$1" ]; }
stdout_empty() { [ ! -s "$RUN_OUT" ]; }
stderr_has() { grep -qF -- "$1" "$RUN_ERR"; }
stderr_lacks() { ! grep -qF -- "$1" "$RUN_ERR"; }
gh_called_with() { grep -qF -- "$1" "$STUB_DIR/gh-calls"; }
images_output() { stdout_is "$(printf 'api_image=%s\nrefresh_image=%s' "$API_REF" "$REFRESH_REF")"; }
no_deploy_calls() {
  ! cat "$WORK"/stub.*/gcloud-calls 2>/dev/null | grep -qvE '^artifacts docker images describe '
}

echo '# validate-tag'
reset_stubs
for tag in v1.2.3 v0.0.1 v10.20.30; do
  run_promotion validate-tag "$tag"
  check "accepts $tag" succeeded
done
for tag in v1.2 v1.2.3-rc1 1.2.3 v1.2.3.4 V1.2.3 v1.2.x refs/tags/v1.2.3 ""; do
  run_promotion validate-tag "$tag"
  check "rejects tag '$tag'" failed
  check "explains tag '$tag'" stderr_has 'vX.Y.Z'
done

echo '# latest-dev-run'
reset_stubs
run_promotion latest-dev-run "$REPO" "$SHA"
check 'finds the latest successful dev run' stdout_is 200
check 'latest-dev-run exits 0' succeeded
check 'queries deploy-dev.yml runs' gh_called_with "repos/$REPO/actions/workflows/deploy-dev.yml/runs"
check 'filters runs by commit' gh_called_with "head_sha=$SHA"
check 'checks the manifest artifact of that run' gh_called_with "repos/$REPO/actions/runs/200/artifacts"

reset_stubs
echo '{"total_count": 0, "workflow_runs": []}' >"$STUB_DIR/runs.json"
run_promotion latest-dev-run "$REPO" "$SHA"
check 'no successful dev run fails' failed
check 'no successful dev run explains' stderr_has 'No successful deploy-dev run on main'
check 'no successful dev run prints no run' stdout_empty

reset_stubs
jq '.workflow_runs |= map(.event = "pull_request")' "$STUB_DIR/runs.json" >"$STUB_DIR/runs.tmp"
mv "$STUB_DIR/runs.tmp" "$STUB_DIR/runs.json"
run_promotion latest-dev-run "$REPO" "$SHA"
check 'ignores runs that were not pushes to main' failed
check 'non-push runs explain' stderr_has 'No successful deploy-dev run on main'

reset_stubs
echo fail >"$STUB_DIR/gh-mode"
run_promotion latest-dev-run "$REPO" "$SHA"
check 'GitHub API error fails' failed
check 'GitHub API error explains' stderr_has 'could not query GitHub Actions'

reset_stubs
echo "{\"artifacts\": [{\"id\": 1, \"name\": \"dev-images-$SHA\", \"expired\": true}]}" \
  >"$STUB_DIR/artifacts.json"
run_promotion latest-dev-run "$REPO" "$SHA"
check 'expired manifest fails' failed
check 'expired manifest says to rerun dev' stderr_has 'Re-run deploy-dev'

reset_stubs
echo '{"artifacts": []}' >"$STUB_DIR/artifacts.json"
run_promotion latest-dev-run "$REPO" "$SHA"
check 'missing manifest artifact fails' failed
check 'missing manifest artifact says to rerun dev' stderr_has 'Re-run deploy-dev'

reset_stubs
run_promotion latest-dev-run "$REPO" "${SHA:0:12}"
check 'latest-dev-run rejects a short SHA' failed
check 'short SHA explains' stderr_has 'commit SHA'

echo '# read-manifest'
reset_stubs
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'valid manifest exits 0' succeeded
check 'valid manifest prints both digest references' images_output

reset_stubs
run_promotion read-manifest "$STUB_DIR/absent.json" "$SHA" "$AR"
check 'absent manifest file fails' failed
check 'absent manifest file says to rerun dev' stderr_has 'Re-run deploy-dev'

reset_stubs
write_manifest "$OTHER_SHA" "$API_REF" "$REFRESH_REF"
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'manifest for another commit fails' failed
check 'manifest for another commit explains' stderr_has 'manifest commit'

reset_stubs
write_manifest "$SHA" "$AR/api@sha256:abc" "$REFRESH_REF"
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'malformed manifest digest fails' failed
check 'malformed manifest digest explains' stderr_has 'apiImage'

reset_stubs
write_manifest "$SHA" "$AR/api:$SHA" "$REFRESH_REF"
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'manifest tag reference instead of digest fails' failed
check 'manifest tag reference explains' stderr_has 'apiImage'

reset_stubs
write_manifest "$SHA" "other.example/chidock/api@$API_DIGEST" "$REFRESH_REF"
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'manifest from another registry fails' failed
check 'manifest from another registry explains' stderr_has 'apiImage'

reset_stubs
write_manifest "$SHA" "$REFRESH_REF" "$API_REF"
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'manifest with swapped images fails' failed
check 'manifest with swapped images explains' stderr_has 'apiImage'

reset_stubs
echo 'not json' >"$STUB_DIR/dev-images.json"
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'invalid manifest JSON fails' failed
check 'invalid manifest JSON explains' stderr_has 'not valid JSON'

echo '# image-status'
reset_stubs
run_promotion image-status "$AR/api:$SHA"
check 'existing tag is present' stdout_is present
check 'image-status exits 0 when present' succeeded
echo NOT_FOUND >"$STUB_DIR/digest-api"
run_promotion image-status "$AR/api:$SHA"
check 'absent tag is missing' stdout_is missing
check 'image-status exits 0 when missing' succeeded
echo DENIED >"$STUB_DIR/digest-api"
run_promotion image-status "$AR/api:$SHA"
check 'authorization error fails instead of reporting missing' failed
check 'authorization error prints no status' stdout_empty
check 'authorization error is explained' stderr_has 'authorization or registry error'

echo '# resolve-images'
reset_stubs
run_promotion resolve-images "$AR" "$SHA"
check 'resolve-images exits 0' succeeded
check 'resolve-images prints digest references' images_output

for image in api refresh-job; do
  reset_stubs
  echo NOT_FOUND >"$STUB_DIR/digest-$image"
  run_promotion resolve-images "$AR" "$SHA"
  check "missing $image image fails" failed
  check "missing $image image uses the documented message" stderr_has "$NOT_FOUND_TEXT"
  check "missing $image image prints no references" stdout_empty
done

reset_stubs
echo DENIED >"$STUB_DIR/digest-refresh-job"
run_promotion resolve-images "$AR" "$SHA"
check 'registry authorization error fails' failed
check 'registry authorization error is not reported as missing' stderr_lacks 'not found. Tag'
check 'registry authorization error is explained' stderr_has 'authorization or registry error'

for digest in sha256:abc "" "sha256:$(printf 'A%.0s' {1..64})" md5:0123; do
  reset_stubs
  echo "$digest" >"$STUB_DIR/digest-api"
  run_promotion resolve-images "$AR" "$SHA"
  check "malformed registry digest '$digest' fails" failed
  check "malformed registry digest '$digest' explains" stderr_has 'malformed digest'
done

reset_stubs
run_promotion resolve-images "" "$SHA"
check 'empty AR_REPO fails' failed
check 'empty AR_REPO explains' stderr_has 'AR_REPO'

echo '# verify-images'
reset_stubs
run_promotion verify-images "$AR" "$SHA" "$API_REF" "$REFRESH_REF"
check 'matching digests exit 0' succeeded
check 'matching digests print the references' images_output

reset_stubs
echo "$OTHER_DIGEST" >"$STUB_DIR/digest-api"
run_promotion verify-images "$AR" "$SHA" "$API_REF" "$REFRESH_REF"
check 'api digest mismatch fails' failed
check 'digest mismatch says to validate through dev' stderr_has 'deploy-dev'
check 'digest mismatch prints no references' stdout_empty

reset_stubs
echo "$OTHER_DIGEST" >"$STUB_DIR/digest-refresh-job"
run_promotion verify-images "$AR" "$SHA" "$API_REF" "$REFRESH_REF"
check 'refresh-job digest mismatch fails' failed
check 'refresh-job digest mismatch explains' stderr_has 'deploy-dev'

reset_stubs
echo NOT_FOUND >"$STUB_DIR/digest-api"
run_promotion verify-images "$AR" "$SHA" "$API_REF" "$REFRESH_REF"
check 'missing image during verification fails' failed
check 'missing image during verification uses the documented message' stderr_has "$NOT_FOUND_TEXT"

reset_stubs
echo DENIED >"$STUB_DIR/digest-api"
run_promotion verify-images "$AR" "$SHA" "$API_REF" "$REFRESH_REF"
check 'registry error during verification fails' failed
check 'registry error during verification explains' stderr_has 'authorization or registry error'

reset_stubs
run_promotion verify-images "$AR" "$SHA" "$AR/api:$SHA" "$REFRESH_REF"
check 'malformed expected reference fails' failed
check 'malformed expected reference explains' stderr_has 'expected'

echo '# usage'
reset_stubs
run_promotion deploy "$AR" "$SHA"
check 'unknown subcommand fails' failed
check 'unknown subcommand prints usage' stderr_has 'usage'
run_promotion
check 'missing subcommand fails' failed
check 'missing subcommand prints usage' stderr_has 'usage'
check 'never calls anything but image describe' no_deploy_calls

if [ "$failures" -ne 0 ]; then
  printf '%d check(s) failed\n' "$failures"
  exit 1
fi
echo 'all promotion checks passed'

