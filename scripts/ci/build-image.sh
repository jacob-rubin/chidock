#!/usr/bin/env bash
# Builds one ChiDock service image with Google Cloud Buildpacks into the local Docker daemon.
# Usage (from the repo root): build-image.sh <api|refresh-job> <image-reference> <commit-sha>
set -euo pipefail

# gcr.io/buildpacks/builder:google-24 (also :latest), universal_builder_20261028_RC00.
readonly BUILDER='gcr.io/buildpacks/builder@sha256:96afc55cce80e7cd6006d19cb7d1a69d9156faf74047a2cd863a992927fbb80d'
readonly PACKAGES='packages/shared services/api services/refresh-job'
readonly ROOT_FILES='pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json'
readonly PACKAGE_FILES='package.json tsconfig.json tsconfig.build.json'
PACK_BIN="${PACK_BIN:-pack}"

die() {
  printf 'build-image: error: %s\n' "$1" >&2
  exit "${2:-1}"
}

[ "$#" -eq 3 ] || die 'usage: build-image.sh <api|refresh-job> <image-reference> <commit-sha>' 2
service=$1
image=$2
commit_sha=$3

[[ $commit_sha =~ ^[0-9a-f]{40}$ ]] || die 'commit SHA must be 40 lowercase hex characters' 2
[[ -n $image && ! $image =~ [[:space:]] ]] || die 'image reference must be nonempty without spaces' 2
case "$service" in
  api) entrypoint="env NODE_ENV=production APP_VERSION=$commit_sha node services/api/dist/server.js" ;;
  refresh-job) entrypoint='env NODE_ENV=production node services/refresh-job/dist/main.js' ;;
  *) die 'service must be api or refresh-job' 2 ;;
esac

root="$(pwd -P)"
[ -f "$root/package.json" ] && [ -f "$root/pnpm-workspace.yaml" ] ||
  die 'run from the repository root'

work="$(mktemp -d "${TMPDIR:-/tmp}/chidock-build.XXXXXX")"
trap 'rm -rf "$work"' EXIT
work="$(cd "$work" && pwd -P)"
case "$work/" in "$root"/*) die 'temporary directory must be outside the checkout' ;; esac
context="$work/context"
mkdir -p "$context" "$work/home"

for file in $ROOT_FILES; do
  cp "$root/$file" "$context/$file"
done
for pkg in $PACKAGES; do
  [ -z "$(find "$root/$pkg/src" -type l -print -quit)" ] ||
    die "symlink found under $pkg/src; refusing to stage it"
  mkdir -p "$context/$pkg"
  for file in $PACKAGE_FILES; do
    cp "$root/$pkg/$file" "$context/$pkg/$file"
  done
  (cd "$root" && find "$pkg/src" -type f ! -name '.env*' ! -name 'gha-creds-*.json' -print) |
    while IFS= read -r file; do
      mkdir -p "$context/$(dirname "$file")"
      cp "$root/$file" "$context/$file"
    done
done

# Developer .npmrc files can hold registry tokens, so the context gets a generated one.
echo 'engine-strict=true' >"$context/.npmrc"
node "$(dirname "$0")/stage-manifest.mjs" "$root/package.json" "$context/package.json"

# A clean environment and empty HOME keep host variables, ADC files, and OIDC tokens away from
# pack. DOCKER_HOST is kept only to locate the daemon.
env -i PATH="$PATH" HOME="$work/home" ${DOCKER_HOST:+DOCKER_HOST="$DOCKER_HOST"} \
  "$PACK_BIN" build "$image" \
  --path "$context" \
  --builder "$BUILDER" \
  --platform linux/amd64 \
  --env GOOGLE_NODEJS_VERSION=24.x.x \
  --env GOOGLE_NODE_RUN_SCRIPTS=build \
  --env CI=true \
  --env "GOOGLE_ENTRYPOINT=$entrypoint"
