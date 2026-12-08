#!/usr/bin/env bash
# Google Cloud Buildpacks steps for deploy-dev.yml.
#   pack.sh install <dir>                                      downloads the pinned pack into <dir>
#   pack.sh build <api|refresh-job> <image> <sha> <context>    builds one image into the local daemon
set -euo pipefail

readonly PACK_VERSION=0.40.10
readonly PACK_SHA256=687c3616e21824a449b56d4f989613ca68c921c6cce670b4de4459b025233806
readonly BUILDER=gcr.io/buildpacks/builder:google-24@sha256:96afc55cce80e7cd6006d19cb7d1a69d9156faf74047a2cd863a992927fbb80d
CURL_BIN="${CURL_BIN:-curl}"
PACK_BIN="${PACK_BIN:-pack}"

die() {
  printf 'pack: error: %s\n' "$1" >&2
  exit 2
}

usage() {
  die 'usage: pack.sh install <dir> | pack.sh build <api|refresh-job> <image> <commit-sha> <context-dir>'
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1"; else shasum -a 256 "$1"; fi |
    cut -d ' ' -f 1
}

install_pack() {
  local dir=$1
  ARCHIVE="$(mktemp)"
  trap 'rm -f "$ARCHIVE"' EXIT
  "$CURL_BIN" -fsSL --retry 3 -o "$ARCHIVE" \
    "https://github.com/buildpacks/pack/releases/download/v$PACK_VERSION/pack-v$PACK_VERSION-linux.tgz" ||
    die 'could not download pack'
  [ "$(sha256_of "$ARCHIVE")" = "$PACK_SHA256" ] || die 'pack download failed its checksum'
  mkdir -p "$dir"
  tar -xzf "$ARCHIVE" -C "$dir" pack
  "$dir/pack" version
}

build_image() {
  local service=$1 image=$2 sha=$3 context=$4 entrypoint home status=0
  case "$service" in
    api) entrypoint="env NODE_ENV=production APP_VERSION=$sha node services/api/dist/server.js" ;;
    refresh-job) entrypoint='env NODE_ENV=production node services/refresh-job/dist/main.js' ;;
    *) die 'service must be api or refresh-job' ;;
  esac
  [[ $sha =~ ^[0-9a-f]{40}$ ]] || die 'commit SHA must be 40 lowercase hex characters'
  # The commit tag is the only name a pushed image gets, so it must match this build.
  [[ $image =~ ^[a-z0-9][a-z0-9.-]*(/[a-z0-9._-]+)+:[0-9a-f]{40}$ && $image == */"$service:$sha" ]] ||
    die "image must be <registry>/$service:<commit-sha>"
  [ -d "$context" ] || die 'context directory not found'

  # A clean environment and empty HOME keep host variables, ADC files, and OIDC tokens away from
  # pack. DOCKER_HOST is kept only to locate the daemon.
  home="$(mktemp -d)"
  env -i PATH="$PATH" HOME="$home" ${DOCKER_HOST:+DOCKER_HOST="$DOCKER_HOST"} \
    "$PACK_BIN" build "$image" \
    --path "$context" \
    --builder "$BUILDER" \
    --platform linux/amd64 \
    --env GOOGLE_NODEJS_VERSION=24.x.x \
    --env GOOGLE_NODE_RUN_SCRIPTS=build \
    --env CI=true \
    --env "GOOGLE_ENTRYPOINT=$entrypoint" || status=$?
  rm -rf "$home"
  return "$status"
}

command=${1:-}
[ "$#" -gt 0 ] && shift
case "$command:$#" in
  install:1) install_pack "$1" ;;
  build:4) build_image "$1" "$2" "$3" "$4" ;;
  *) usage ;;
esac
