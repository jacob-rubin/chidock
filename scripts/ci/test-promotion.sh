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

source "$SCRIPT_DIR/lib/testing.sh"
init_work promotion
STUBS="$WORK/bin"
mkdir -p "$STUBS"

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
  *"/jobs"*) cat "$STUB_DIR/jobs.json" ;;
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
  write_jobs success
  echo "$API_DIGEST" >"$STUB_DIR/digest-api"
  echo "$REFRESH_DIGEST" >"$STUB_DIR/digest-refresh-job"
  write_manifest "$SHA" "$API_REF" "$REFRESH_REF"
}

write_manifest() {
  printf '{"commitSha": "%s", "apiImage": "%s", "refreshImage": "%s"}\n' "$1" "$2" "$3" \
    >"$STUB_DIR/dev-images.json"
}

# The deploy job in the development environment ends with conclusion $1 (or is absent for "none").
write_jobs() {
  if [ "$1" = none ]; then
    echo '{"total_count": 1, "jobs": [{"name": "checks / node-checks", "conclusion": "success"}]}'
  else
    printf '{"total_count": 2, "jobs": [{"name": "checks / node-checks", "conclusion": "success"}, {"name": "deploy-dev", "conclusion": "%s"}]}\n' "$1"
  fi >"$STUB_DIR/jobs.json"
}

run_promotion() {
  run_capture "$STUB_DIR" env GH_BIN="$STUBS/gh" GCLOUD_BIN="$STUBS/gcloud" bash "$PROMOTION" "$@"
}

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
check 'checks the deploy job of that run' gh_called_with "repos/$REPO/actions/runs/200/jobs"
check 'reads only the latest attempt of each job' gh_called_with 'filter=latest'

# A skipped deploy job still leaves the run successful, so the job itself must have succeeded.
for conclusion in skipped failure cancelled none; do
  reset_stubs
  write_jobs "$conclusion"
  run_promotion latest-dev-run "$REPO" "$SHA"
  check "deploy job '$conclusion' fails" rejects 'no successful deploy-dev job'
  check "deploy job '$conclusion' prints no run" stdout_empty
done

reset_stubs
echo '{"total_count": 0, "workflow_runs": []}' >"$STUB_DIR/runs.json"
run_promotion latest-dev-run "$REPO" "$SHA"
check 'no successful dev run fails' rejects 'No successful deploy-dev run on main'
check 'no successful dev run prints no run' stdout_empty

reset_stubs
jq '.workflow_runs |= map(.event = "pull_request")' "$STUB_DIR/runs.json" >"$STUB_DIR/runs.tmp"
mv "$STUB_DIR/runs.tmp" "$STUB_DIR/runs.json"
run_promotion latest-dev-run "$REPO" "$SHA"
check 'ignores runs that were not pushes to main' rejects 'No successful deploy-dev run on main'

reset_stubs
echo fail >"$STUB_DIR/gh-mode"
run_promotion latest-dev-run "$REPO" "$SHA"
check 'GitHub API error fails' rejects 'could not query GitHub Actions'

reset_stubs
echo "{\"artifacts\": [{\"id\": 1, \"name\": \"dev-images-$SHA\", \"expired\": true}]}" \
  >"$STUB_DIR/artifacts.json"
run_promotion latest-dev-run "$REPO" "$SHA"
check 'expired manifest fails' rejects 'Re-run deploy-dev'

reset_stubs
echo '{"artifacts": []}' >"$STUB_DIR/artifacts.json"
run_promotion latest-dev-run "$REPO" "$SHA"
check 'missing manifest artifact fails' rejects 'Re-run deploy-dev'

reset_stubs
run_promotion latest-dev-run "$REPO" "${SHA:0:12}"
check 'latest-dev-run rejects a short SHA' rejects 'commit SHA'

echo '# read-manifest'
reset_stubs
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'valid manifest exits 0' succeeded
check 'valid manifest prints both digest references' images_output

reset_stubs
run_promotion read-manifest "$STUB_DIR/absent.json" "$SHA" "$AR"
check 'absent manifest file fails' rejects 'Re-run deploy-dev'

reset_stubs
write_manifest "$OTHER_SHA" "$API_REF" "$REFRESH_REF"
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'manifest for another commit fails' rejects 'manifest commit'

reset_stubs
write_manifest "$SHA" "$AR/api@sha256:abc" "$REFRESH_REF"
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'malformed manifest digest fails' rejects 'apiImage'

reset_stubs
write_manifest "$SHA" "$AR/api:$SHA" "$REFRESH_REF"
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'manifest tag reference instead of digest fails' rejects 'apiImage'

reset_stubs
write_manifest "$SHA" "other.example/chidock/api@$API_DIGEST" "$REFRESH_REF"
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'manifest from another registry fails' rejects 'apiImage'

reset_stubs
write_manifest "$SHA" "$REFRESH_REF" "$API_REF"
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'manifest with swapped images fails' rejects 'apiImage'

reset_stubs
echo 'not json' >"$STUB_DIR/dev-images.json"
run_promotion read-manifest "$STUB_DIR/dev-images.json" "$SHA" "$AR"
check 'invalid manifest JSON fails' rejects 'not valid JSON'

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
check 'empty AR_REPO fails' rejects 'AR_REPO'

echo '# verify-images'
reset_stubs
run_promotion verify-images "$AR" "$SHA" "$API_REF" "$REFRESH_REF"
check 'matching digests exit 0' succeeded
check 'matching digests print the references' images_output

reset_stubs
echo "$OTHER_DIGEST" >"$STUB_DIR/digest-api"
run_promotion verify-images "$AR" "$SHA" "$API_REF" "$REFRESH_REF"
check 'api digest mismatch fails' rejects 'deploy-dev'
check 'digest mismatch prints no references' stdout_empty

reset_stubs
echo "$OTHER_DIGEST" >"$STUB_DIR/digest-refresh-job"
run_promotion verify-images "$AR" "$SHA" "$API_REF" "$REFRESH_REF"
check 'refresh-job digest mismatch fails' rejects 'deploy-dev'

reset_stubs
echo NOT_FOUND >"$STUB_DIR/digest-api"
run_promotion verify-images "$AR" "$SHA" "$API_REF" "$REFRESH_REF"
check 'missing image during verification fails' rejects "$NOT_FOUND_TEXT"

reset_stubs
echo DENIED >"$STUB_DIR/digest-api"
run_promotion verify-images "$AR" "$SHA" "$API_REF" "$REFRESH_REF"
check 'registry error during verification fails' rejects 'authorization or registry error'

reset_stubs
run_promotion verify-images "$AR" "$SHA" "$AR/api:$SHA" "$REFRESH_REF"
check 'malformed expected reference fails' rejects 'expected'

echo '# usage'
reset_stubs
run_promotion deploy "$AR" "$SHA"
check 'unknown subcommand fails' rejects 'usage'
run_promotion
check 'missing subcommand fails' rejects 'usage'
check 'never calls anything but image describe' no_deploy_calls

finish promotion
