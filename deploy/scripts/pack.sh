#!/usr/bin/env bash
# Google Buildpacks steps for the release build.
#   pack.sh install                    downloads the pinned pack release into the build context
#   pack.sh build <image> <entrypoint> builds one image unless release.sh plan found it
set -euo pipefail

source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

BUILD_CONTEXT="${BUILD_CONTEXT:-/build-context}"
RELEASE_ENV="${RELEASE_ENV:-/workspace/release.env}"
CURL_BIN="${CURL_BIN:-curl}"

install() {
  require PACK_VERSION PACK_SHA256
  local archive
  archive="$(mktemp)"
  "$CURL_BIN" -fsSL -o "$archive" \
    "https://github.com/buildpacks/pack/releases/download/v$PACK_VERSION/pack-v$PACK_VERSION-linux.tgz" ||
    die 'could not download pack'
  echo "$PACK_SHA256  $archive" | sha256sum -c - >/dev/null || die 'pack download failed its checksum'
  mkdir -p "$BUILD_CONTEXT/bin"
  tar -xzf "$archive" -C "$BUILD_CONTEXT/bin" pack
  rm -f "$archive"
  "$BUILD_CONTEXT/bin/pack" version
}

build() {
  local image=${1:-} entrypoint=${2:-} flag
  case "$image" in
    api) flag=BUILD_API ;;
    refresh-job) flag=BUILD_REFRESH_JOB ;;
    *) die 'image must be api or refresh-job' ;;
  esac
  [ -n "$entrypoint" ] || die 'entrypoint is required'
  require_sha
  require REGION REGISTRY BUILDER
  [ -f "$RELEASE_ENV" ] || die 'run release.sh plan first'
  # Rebuilding an existing commit tag could change a digest that dev already verified.
  if [ "$(sed -n "s/^$flag=//p" "$RELEASE_ENV")" != true ]; then
    echo "Reusing the existing $image image for this commit"
    return
  fi
  "$GCLOUD_BIN" auth configure-docker "$REGION-docker.pkg.dev" --quiet
  "$BUILD_CONTEXT/bin/pack" build "$REGISTRY/$image:$COMMIT_SHA" \
    --path "$BUILD_CONTEXT/staged" \
    --builder "$BUILDER" \
    --platform linux/amd64 \
    --publish \
    --network cloudbuild \
    --env GOOGLE_NODEJS_VERSION=24.x.x \
    --env GOOGLE_NODE_RUN_SCRIPTS=build \
    --env CI=true \
    --env "GOOGLE_ENTRYPOINT=$entrypoint"
}

case "${1:-}" in
  install) install ;;
  build) build "${@:2}" ;;
  *) die 'usage: pack.sh <install|build <image> <entrypoint>>' ;;
esac
