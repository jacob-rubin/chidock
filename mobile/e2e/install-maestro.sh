#!/usr/bin/env bash
# Installs the pinned Maestro version for this user when it is missing, and prints its path.
set -euo pipefail

version=2.14.0
checksum=8ec4d45b57d8fe1cabac5063fba93fe8badd1b0768a01918be2c192b28b96500
target="$HOME/.cache/chidock/maestro-$version"

if [[ ! -x $target/bin/maestro ]]; then
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  curl -sSfL -o "$work/maestro.zip" \
    "https://github.com/mobile-dev-inc/Maestro/releases/download/cli-$version/maestro.zip"
  echo "$checksum  $work/maestro.zip" | shasum -a 256 -c - >/dev/null
  unzip -q "$work/maestro.zip" -d "$work"
  mkdir -p "$(dirname "$target")"
  mv "$work/maestro" "$target"
fi
echo "$target/bin/maestro"
