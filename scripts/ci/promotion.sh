#!/usr/bin/env bash
# Promotion checks shared by deploy-dev.yml and promote-prod.yml. This helper only reads the
# GitHub Actions API and Artifact Registry; it never deploys anything.
set -euo pipefail

GH_BIN="${GH_BIN:-gh}"
GCLOUD_BIN="${GCLOUD_BIN:-gcloud}"
readonly DEV_WORKFLOW=deploy-dev.yml
# The deploy-dev.yml job that runs in the development environment.
readonly DEV_JOB=deploy-dev

die() {
  printf 'promotion: error: %s\n' "$1" >&2
  exit 1
}

usage() {
  cat >&2 <<'USAGE'
usage:
  promotion.sh validate-tag <tag>
  promotion.sh latest-dev-run <owner/repo> <commit-sha>       prints the run ID
  promotion.sh read-manifest <dev-images.json> <commit-sha> <ar-repo>
  promotion.sh image-status <image:tag>                       prints present or missing
  promotion.sh resolve-images <ar-repo> <commit-sha>
  promotion.sh verify-images <ar-repo> <commit-sha> <expected-api> <expected-refresh>

read-manifest, resolve-images, and verify-images print api_image=<ref> and refresh_image=<ref>
lines that the workflows append to $GITHUB_OUTPUT or $GITHUB_ENV.
USAGE
  exit 2
}

require_sha() {
  [[ $1 =~ ^[0-9a-f]{40}$ ]] || die 'commit SHA must be 40 lowercase hex characters'
}

require_ar_repo() {
  [[ $1 =~ ^[a-z0-9][a-z0-9.-]*(/[a-z0-9._-]+)+$ ]] ||
    die 'AR_REPO must look like <region>-docker.pkg.dev/<project>/<repository>'
}

# Succeeds when $1 is "<prefix>@sha256:<64 hex>".
is_digest_ref() {
  local ref=$1 prefix=$2
  [[ $ref == "$prefix@sha256:"* && ${ref#"$prefix@sha256:"} =~ ^[0-9a-f]{64}$ ]]
}

validate_tag() {
  [[ $1 =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] ||
    die "release tags must match vX.Y.Z (for example v1.2.3); got '$1'"
}

# GET $2 from the GitHub API; $1 names the resource in the error message.
gh_json() {
  local what=$1 path=$2
  shift 2
  "$GH_BIN" api --method GET "$path" "$@" ||
    die "could not query GitHub Actions $what (check the actions: read permission)"
}

find_dev_run() {
  local repo=$1 sha=$2 runs run_id
  runs="$(gh_json runs "repos/$repo/actions/workflows/$DEV_WORKFLOW/runs" \
    -f head_sha="$sha" -f branch=main -f event=push -f status=success -f per_page=100)" || exit 1
  run_id="$(jq -r --arg sha "$sha" '
    [.workflow_runs[]?
      | select(.head_sha == $sha and .head_branch == "main" and .event == "push"
          and .conclusion == "success")]
    | (max_by(.run_number) | .id) // empty' <<<"$runs")" ||
    die 'could not query GitHub Actions runs (unexpected response)'
  [ -n "$run_id" ] ||
    die "No successful deploy-dev run on main for $sha. Merge it to main and wait for deploy-dev to succeed before tagging."
  printf '%s\n' "$run_id"
}

require_live_manifest() {
  local repo=$1 run_id=$2 sha=$3 artifacts live
  artifacts="$(gh_json artifacts "repos/$repo/actions/runs/$run_id/artifacts" \
    -f name="dev-images-$sha")" || exit 1
  live="$(jq -r --arg name "dev-images-$sha" \
    '[.artifacts[]? | select(.name == $name and .expired == false)] | length' <<<"$artifacts")" ||
    die 'could not query GitHub Actions artifacts (unexpected response)'
  [ "$live" -gt 0 ] ||
    die "Dev image manifest dev-images-$sha from run $run_id is missing or expired. Re-run deploy-dev for $sha and let it succeed before promoting."
}

# A skipped deploy job still leaves the run successful, so the job itself must have succeeded.
require_deploy_job() {
  local repo=$1 run_id=$2 sha=$3 jobs succeeded
  jobs="$(gh_json jobs "repos/$repo/actions/runs/$run_id/jobs" -f filter=latest -f per_page=100)" ||
    exit 1
  succeeded="$(jq -r --arg name "$DEV_JOB" \
    '[.jobs[]? | select(.name == $name and .conclusion == "success")] | length' <<<"$jobs")" ||
    die 'could not query GitHub Actions jobs (unexpected response)'
  [ "$succeeded" -gt 0 ] ||
    die "deploy-dev run $run_id has no successful $DEV_JOB job. Re-run deploy-dev for $sha and let it succeed before promoting."
}

latest_dev_run() {
  local repo=$1 sha=$2 run_id
  require_sha "$sha"
  run_id="$(find_dev_run "$repo" "$sha")" || exit 1
  require_deploy_job "$repo" "$run_id" "$sha"
  require_live_manifest "$repo" "$run_id" "$sha"
  printf '%s\n' "$run_id"
}

read_manifest() {
  local file=$1 sha=$2 ar_repo=$3 commit api refresh
  require_sha "$sha"
  require_ar_repo "$ar_repo"
  [ -f "$file" ] ||
    die "Dev image manifest for $sha not found. Re-run deploy-dev for $sha and let it succeed before promoting."
  jq -e 'type == "object"' "$file" >/dev/null 2>&1 || die 'dev image manifest is not valid JSON'
  commit="$(jq -r '.commitSha | strings' "$file")"
  api="$(jq -r '.apiImage | strings' "$file")"
  refresh="$(jq -r '.refreshImage | strings' "$file")"
  [ "$commit" = "$sha" ] || die "dev image manifest commit does not match $sha"
  is_digest_ref "$api" "$ar_repo/api" ||
    die 'dev image manifest apiImage is not an api digest reference in AR_REPO'
  is_digest_ref "$refresh" "$ar_repo/refresh-job" ||
    die 'dev image manifest refreshImage is not a refresh-job digest reference in AR_REPO'
  printf 'api_image=%s\nrefresh_image=%s\n' "$api" "$refresh"
}

# Prints the digest of $1, or "missing" when the image does not exist. Any other failure is fatal.
describe_digest() {
  local ref=$1 err digest status=0
  err="$(mktemp)"
  digest="$("$GCLOUD_BIN" artifacts docker images describe "$ref" \
    '--format=value(image_summary.digest)' 2>"$err")" || status=$?
  if [ "$status" -ne 0 ] && ! grep -qiE 'not[ _]found' "$err"; then
    sed 's/^/  gcloud: /' "$err" >&2
    rm -f "$err"
    die "could not read $ref (authorization or registry error)"
  fi
  rm -f "$err"
  if [ "$status" -ne 0 ]; then echo missing; else printf '%s\n' "$digest"; fi
}

image_status() {
  local digest
  [ -n "$1" ] || die 'image reference is required'
  digest="$(describe_digest "$1")" || exit 1
  if [ "$digest" = missing ]; then echo missing; else echo present; fi
}

# Prints the digest reference of one commit-tagged image.
resolve_image() {
  local ar_repo=$1 image=$2 sha=$3 digest
  digest="$(describe_digest "$ar_repo/$image:$sha")" || exit 1
  [ "$digest" != missing ] ||
    die "Images for $sha not found. Tag a commit successfully deployed to dev from main."
  [[ $digest =~ ^sha256:[0-9a-f]{64}$ ]] || die "registry returned a malformed digest for $image:$sha"
  printf '%s@%s\n' "$ar_repo/$image" "$digest"
}

resolve_images() {
  local ar_repo=$1 sha=$2 api refresh
  require_ar_repo "$ar_repo"
  require_sha "$sha"
  api="$(resolve_image "$ar_repo" api "$sha")" || exit 1
  refresh="$(resolve_image "$ar_repo" refresh-job "$sha")" || exit 1
  printf 'api_image=%s\nrefresh_image=%s\n' "$api" "$refresh"
}

verify_images() {
  local ar_repo=$1 sha=$2 expected_api=$3 expected_refresh=$4 resolved expected
  require_ar_repo "$ar_repo"
  require_sha "$sha"
  is_digest_ref "$expected_api" "$ar_repo/api" ||
    die 'expected api image is not a digest reference in AR_REPO'
  is_digest_ref "$expected_refresh" "$ar_repo/refresh-job" ||
    die 'expected refresh-job image is not a digest reference in AR_REPO'
  resolved="$(resolve_images "$ar_repo" "$sha")" || exit 1
  expected="$(printf 'api_image=%s\nrefresh_image=%s' "$expected_api" "$expected_refresh")"
  [ "$resolved" = "$expected" ] ||
    die "Images for $sha differ from the pair verified in dev. Re-run deploy-dev for $sha and let it succeed before promoting."
  printf '%s\n' "$resolved"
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
