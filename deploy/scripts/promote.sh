#!/usr/bin/env bash
# Promotes the release a version tag points at from a successful dev rollout to prod. It never
# builds, pushes, or creates a release, so prod runs exactly the digests dev verified.
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[[ ${TAG_NAME:-} =~ ^v[0-9]+[.][0-9]+[.][0-9]+$ ]] || die 'tag must be vX.Y.Z'
require_sha
require BUILD_ID PROJECT_ID REGION PIPELINE

release="chidock-$COMMIT_SHA"
status="$(release_status "$release")" || exit 1
[ "$status" = present ] ||
  die "no release $release; tag a commit that main deployed to dev"
newest="$("$GCLOUD_BIN" deploy rollouts list "--release=$release" $(scope) \
  "--filter=targetId=$DEV_TARGET" '--sort-by=~createTime' '--limit=1' '--format=value(state)')" ||
  die "could not read dev rollouts for $release"
# Dev verification includes the e2e suite, so only a passing newest dev rollout may reach prod.
[ "$newest" = SUCCEEDED ] ||
  die "newest dev rollout for $release is ${newest:-missing}, not SUCCEEDED; fix dev before tagging"
promote_to "$release" "$PROD_TARGET" "$(rollout_id prod)"
