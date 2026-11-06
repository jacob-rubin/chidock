#!/usr/bin/env bash
# Promotion checks shared by deploy-dev.yml and promote-prod.yml. This helper only reads the
# GitHub Actions API and Artifact Registry; it never deploys anything.
#
#   promotion.sh validate-tag <tag>
#   promotion.sh latest-dev-run <owner/repo> <commit-sha>       prints the run ID
#   promotion.sh read-manifest <dev-images.json> <commit-sha> <ar-repo>
#   promotion.sh image-status <image:tag>                       prints present or missing
#   promotion.sh resolve-images <ar-repo> <commit-sha>
#   promotion.sh verify-images <ar-repo> <commit-sha> <expected-api> <expected-refresh>
#
# read-manifest, resolve-images, and verify-images print api_image=<ref> and
# refresh_image=<ref> lines for $GITHUB_OUTPUT.
set -euo pipefail

GH_BIN="${GH_BIN:-gh}"
GCLOUD_BIN="${GCLOUD_BIN:-gcloud}"
readonly DEV_WORKFLOW=deploy-dev.yml

die() {
  printf '%s\n' "$1" >&2
  exit 1
}

usage() {
  echo 'usage:' >&2
  sed -n '5,10p' "$0" | sed 's/^# */  /' >&2
  exit 2
}

require_sha() {
  [[ $1 =~ ^[0-9a-f]{40}$ ]] || die 'error: commit SHA must be 40 lowercase hex characters'
}

require_ar_repo() {
  [[ $1 =~ ^[a-z0-9][a-z0-9.-]*(/[a-z0-9._-]+)+$ ]] ||
    die 'error: AR_REPO must look like <region>-docker.pkg.dev/<project>/<repository>'
}

# Succeeds when $1 is "<prefix>@sha256:<64 hex>".
is_digest_ref() {
  local ref=$1 prefix=$2
  [[ $ref == "$prefix@sha256:"* && ${ref#"$prefix@sha256:"} =~ ^[0-9a-f]{64}$ ]]
}

missing_images() {
  die "Images for $1 not found. Tag a commit successfully deployed to dev from main."
}

validate_tag() {
  [[ $1 =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] ||
    die "error: release tags must match vX.Y.Z (for example v1.2.3); got '$1'"
}

latest_dev_run() {
  local repo=$1 sha=$2 runs run_id artifacts live
  require_sha "$sha"
  runs="$("$GH_BIN" api --method GET "repos/$repo/actions/workflows/$DEV_WORKFLOW/runs" \
    -f head_sha="$sha" -f branch=main -f event=push -f status=success -f per_page=100)" ||
    die 'error: could not query GitHub Actions runs (check the actions: read permission)'
  run_id="$(jq -r --arg sha "$sha" '
    [.workflow_runs[]?
      | select(.head_sha == $sha and .head_branch == "main" and .event == "push"
          and .conclusion == "success")]
    | (max_by(.run_number) | .id) // empty' <<<"$runs")" ||
    die 'error: could not query GitHub Actions runs (unexpected response)'
  [ -n "$run_id" ] ||
    die "No successful deploy-dev run on main for $sha. Merge it to main and wait for deploy-dev to succeed before tagging."

  artifacts="$("$GH_BIN" api --method GET "repos/$repo/actions/runs/$run_id/artifacts" \
    -f name="dev-images-$sha")" ||
    die 'error: could not query GitHub Actions artifacts (check the actions: read permission)'
  live="$(jq -r --arg name "dev-images-$sha" \
    '[.artifacts[]? | select(.name == $name and .expired == false)] | length' <<<"$artifacts")" ||
    die 'error: could not query GitHub Actions artifacts (unexpected response)'
  [ "$live" -gt 0 ] ||
    die "Dev image manifest dev-images-$sha from run $run_id is missing or expired. Re-run deploy-dev for $sha and let it succeed before promoting."
  printf '%s\n' "$run_id"
}

read_manifest() {
  local file=$1 sha=$2 ar_repo=$3 commit api refresh
  require_sha "$sha"
  require_ar_repo "$ar_repo"
  [ -f "$file" ] ||
    die "Dev image manifest for $sha not found. Re-run deploy-dev for $sha and let it succeed before promoting."
  jq -e 'type == "object"' "$file" >/dev/null 2>&1 || die 'error: dev image manifest is not valid JSON'
  commit="$(jq -r '.commitSha | strings' "$file")"
  api="$(jq -r '.apiImage | strings' "$file")"
  refresh="$(jq -r '.refreshImage | strings' "$file")"
  [ "$commit" = "$sha" ] || die "error: dev image manifest commit does not match $sha"
  is_digest_ref "$api" "$ar_repo/api" ||
    die 'error: dev image manifest apiImage is not an api digest reference in AR_REPO'
  is_digest_ref "$refresh" "$ar_repo/refresh-job" ||
    die 'error: dev image manifest refreshImage is not a refresh-job digest reference in AR_REPO'
  printf 'api_image=%s\nrefresh_image=%s\n' "$api" "$refresh"
}

# Prints the digest of $1. Returns 3 when the image does not exist and 1 on any other error.
describe_digest() {
  local ref=$1 err status=0 digest
  err="$(mktemp)"
  digest="$("$GCLOUD_BIN" artifacts docker images describe "$ref" \
    '--format=value(image_summary.digest)' 2>"$err")" || status=$?
  if [ "$status" -ne 0 ]; then
    if grep -qiE 'not[ _]found' "$err"; then
      rm -f "$err"
      return 3
    fi
    sed 's/^/  gcloud: /' "$err" >&2
    rm -f "$err"
    echo "error: could not read $ref (authorization or registry error)" >&2
    return 1
  fi
  rm -f "$err"
  printf '%s\n' "$digest"
}

image_status() {
  local status=0
  [ -n "$1" ] || die 'error: image reference is required'
  describe_digest "$1" >/dev/null || status=$?
  case "$status" in
    0) echo present ;;
    3) echo missing ;;
    *) exit 1 ;;
  esac
}

# Prints the digest reference of one commit-tagged image.
resolve_image() {
  local ar_repo=$1 image=$2 sha=$3 digest status=0
  digest="$(describe_digest "$ar_repo/$image:$sha")" || status=$?
  case "$status" in
    0) ;;
    3) missing_images "$sha" ;;
    *) exit 1 ;;
  esac
  [[ $digest =~ ^sha256:[0-9a-f]{64}$ ]] || die "error: registry returned a malformed digest for $image:$sha"
  printf '%s@%s\n' "$ar_repo/$image" "$digest"
}

resolve_images() {
  local ar_repo=$1 sha=$2 api refresh
  require_ar_repo "$ar_repo"
  require_sha "$sha"
  api="$(resolve_image "$ar_repo" api "$sha")"
  refresh="$(resolve_image "$ar_repo" refresh-job "$sha")"
  printf 'api_image=%s\nrefresh_image=%s\n' "$api" "$refresh"
}

verify_images() {
  local ar_repo=$1 sha=$2 expected_api=$3 expected_refresh=$4 api refresh
  require_ar_repo "$ar_repo"
  require_sha "$sha"
  is_digest_ref "$expected_api" "$ar_repo/api" ||
    die 'error: expected api image is not a digest reference in AR_REPO'
  is_digest_ref "$expected_refresh" "$ar_repo/refresh-job" ||
    die 'error: expected refresh-job image is not a digest reference in AR_REPO'
  api="$(resolve_image "$ar_repo" api "$sha")"
  refresh="$(resolve_image "$ar_repo" refresh-job "$sha")"
  if [ "$api" != "$expected_api" ] || [ "$refresh" != "$expected_refresh" ]; then
    die "Images for $sha differ from the pair deployed and smoke-tested in dev. Re-run deploy-dev for $sha and let it succeed before promoting."
  fi
  printf 'api_image=%s\nrefresh_image=%s\n' "$api" "$refresh"
}

command=${1:-}
[ "$#" -gt 0 ] && shift
case "$command:$#" in
  validate-tag:1) validate_tag "$1" ;;
  latest-dev-run:2) latest_dev_run "$1" "$2" ;;
  read-manifest:3) read_manifest "$1" "$2" "$3" ;;
  image-status:1) image_status "$1" ;;
  resolve-images:2) resolve_images "$1" "$2" ;;
  verify-images:4) verify_images "$1" "$2" "$3" "$4" ;;
  *) usage ;;
esac
