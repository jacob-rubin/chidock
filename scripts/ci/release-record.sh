#!/usr/bin/env bash
# Publishes or reads one release record holding both images as immutable digests.
# A failure while resolving either image leaves any previous record in place.
set -euo pipefail

usage() {
  echo 'usage: release-record.sh publish <file> | release-record.sh export <file>' >&2
  exit 2
}

# repo/name:tag -> repo/name@sha256:... ; a digest reference is returned unchanged.
digest_ref() {
  local image=$1
  if [[ $image == *@sha256:* ]]; then
    printf '%s\n' "$image"
    return
  fi
  local digest
  digest=$(gcloud artifacts docker images describe "$image" --format='value(image_summary.digest)')
  if [[ ! $digest =~ ^sha256:[0-9a-f]{64}$ ]]; then
    echo 'release record: image digest is missing' >&2
    exit 1
  fi
  printf '%s@%s\n' "${image%:*}" "$digest"
}

publish() {
  local dest=$1
  : "${API_IMAGE:?}"
  : "${REFRESH_IMAGE:?}"
  local api refresh dir tmp
  api=$(digest_ref "$API_IMAGE")
  if [[ ${CHIDOCK_FAIL_AFTER:-} == api ]]; then
    echo 'release record: stopped after the API digest' >&2
    exit 1
  fi
  refresh=$(digest_ref "$REFRESH_IMAGE")
  dir=$(dirname "$dest")
  tmp=$(mktemp "$dir/release.json.XXXXXX")
  trap 'rm -f "$tmp"' RETURN
  jq -n --arg api "$api" --arg refresh "$refresh" '{apiImage:$api, refreshImage:$refresh}' >"$tmp"
  mv "$tmp" "$dest"
}

export_record() {
  local file=$1 api refresh
  api=$(jq -er '.apiImage' "$file")
  refresh=$(jq -er '.refreshImage' "$file")
  if [[ $api != *@sha256:* || $refresh != *@sha256:* ]]; then
    echo 'release record: both images must be digest references' >&2
    exit 1
  fi
  if [[ -n ${GITHUB_ENV:-} ]]; then
    printf 'API_IMAGE=%s\nREFRESH_IMAGE=%s\n' "$api" "$refresh" >>"$GITHUB_ENV"
  fi
  printf 'API_IMAGE=%s\nREFRESH_IMAGE=%s\n' "$api" "$refresh"
}

case ${1:-} in
  publish) publish "${2:?}" ;;
  export) export_record "${2:?}" ;;
  *) usage ;;
esac
