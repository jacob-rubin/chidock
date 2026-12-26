#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
source mobile/e2e/app-cache.sh

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
logs_folder=$work/logs
mkdir "$logs_folder"
app=$work/ChiDock.app
CHIDOCK_E2E_CACHE=$work/cache
native_version=one
builds=0

native_key() {
  echo "$native_version"
}

build_app() {
  app=$work/ChiDock.app
  builds=$((builds + 1))
  mkdir -p "$app"
  echo "$native_version" > "$app/ChiDock"
  chmod +x "$app/ChiDock"
  echo original > "$app/main.jsbundle"
}

npx() {
  local source_app output
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --source-app) source_app=$2 ;;
      --output) output=$2 ;;
    esac
    shift
  done
  [[ ! -e $source_app/main.jsbundle ]] || return 1
  cp -R "$source_app" "$output"
  echo current > "$output/main.jsbundle"
}

prepare_app
[[ $builds == 1 ]] || exit 1
[[ $(cat "$app/main.jsbundle") == original ]] || exit 1
prepare_app
[[ $builds == 1 ]] || exit 1
[[ $(cat "$app/main.jsbundle") == current ]] || exit 1

native_version=two
prepare_app
[[ $builds == 2 ]] || exit 1
[[ $(cat "$app/ChiDock") == two ]] || exit 1

logs_folder=$(mktemp -d "$work/logs.XXXXXX")
npx() { return 1; }
prepare_app
[[ $builds == 3 ]] || exit 1
[[ $(cat "$app/main.jsbundle") == original ]] || exit 1

native_key() { return 1; }
prepare_app
[[ $builds == 4 ]] || exit 1
echo 'PASS iOS simulator app cache'
