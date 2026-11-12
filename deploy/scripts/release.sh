#!/usr/bin/env bash
# Cloud Build release control flow for one main commit.
#   release.sh plan    checks the release and image tags and writes RELEASE_ENV
#   release.sh finish  resolves digests, then creates the release or redeploys it to dev
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

RELEASE_ENV="${RELEASE_ENV:-/workspace/release.env}"
# The checked-in release configuration; Cloud Deploy uploads this whole folder as release source.
DEPLOY_DIR="${DEPLOY_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/release}"

plan() {
  require_sha
  require BUILD_ID PROJECT_ID REGION PIPELINE REGISTRY
  local release="chidock-$COMMIT_SHA" exists=false build_api=true build_refresh=true status api refresh
  status="$(release_status "$release")" || exit 1
  api="$(image_digest api)" || exit 1
  refresh="$(image_digest refresh-job)" || exit 1
  if [ "$status" = present ]; then
    exists=true
    build_api=false
    build_refresh=false
    # Rebuilding could change the tested digests, so an existing release never rebuilds.
    [ "$api" != missing ] && [ "$refresh" != missing ] ||
      die "images for release $release were cleaned up; push a new commit to build a new release"
  else
    [ "$api" = missing ] || build_api=false
    [ "$refresh" = missing ] || build_refresh=false
  fi
  printf 'RELEASE=%s\nRELEASE_EXISTS=%s\nBUILD_API=%s\nBUILD_REFRESH_JOB=%s\n' \
    "$release" "$exists" "$build_api" "$build_refresh" >"$RELEASE_ENV"
  cat "$RELEASE_ENV"
}

digest_ref() {
  local digest
  digest="$(image_digest "$1")" || exit 1
  [ "$digest" != missing ] || die "image $1:$COMMIT_SHA not found"
  [[ $digest =~ ^sha256:[0-9a-f]{64}$ ]] || die "registry returned a malformed digest for $1"
  printf '%s@%s\n' "$REGISTRY/$1" "$digest"
}

finish() {
  require_sha
  require BUILD_ID PROJECT_ID REGION PIPELINE REGISTRY
  [ -f "$RELEASE_ENV" ] || die 'run release.sh plan first'
  local release exists
  release="$(sed -n 's/^RELEASE=//p' "$RELEASE_ENV")"
  exists="$(sed -n 's/^RELEASE_EXISTS=//p' "$RELEASE_ENV")"
  [ "$release" = "chidock-$COMMIT_SHA" ] || die 'release plan does not match this commit'

  if [ "$exists" = true ]; then
    promote_to "$release" "$DEV_TARGET" "$(rollout_id dev)"
    return
  fi

  require SOURCE_BUCKET SKAFFOLD_VERSION
  [ "$(ls -A "$DEPLOY_DIR" 2>/dev/null | sort | tr '\n' ' ')" = 'api-service.yaml skaffold.yaml ' ] ||
    die "release source $DEPLOY_DIR must hold only skaffold.yaml and api-service.yaml"
  local api refresh rollout
  api="$(digest_ref api)" || exit 1
  refresh="$(digest_ref refresh-job)" || exit 1
  echo "API image: $api"
  echo "Refresh job image: $refresh"
  wait_for_quiet_target "$DEV_TARGET"
  # REFRESH_JOB_IMAGE is release-level only; Cloud Deploy rejects a key set at two levels.
  "$GCLOUD_BIN" deploy releases create "$release" $(scope) \
    "--source=$DEPLOY_DIR" "--skaffold-file=$DEPLOY_DIR/skaffold.yaml" \
    "--skaffold-version=$SKAFFOLD_VERSION" \
    "--gcs-source-staging-dir=gs://$SOURCE_BUCKET/$release/$BUILD_ID/" \
    "--images=api=$api,verify=$api" "--deploy-parameters=REFRESH_JOB_IMAGE=$refresh" --quiet ||
    die "could not create release $release; if another build created it, retry this build"
  rollout="$("$GCLOUD_BIN" deploy rollouts list "--release=$release" $(scope) \
    "--filter=targetId=$DEV_TARGET" '--sort-by=~createTime' '--limit=1' '--format=value(name)')" ||
    die "could not find the dev rollout for $release"
  [ -n "$rollout" ] || die "release $release has no dev rollout"
  wait_for_rollout "$release" "${rollout##*/}"
}

case "${1:-}" in
  plan) plan ;;
  finish) finish ;;
  *) die 'usage: release.sh <plan|finish>' ;;
esac
