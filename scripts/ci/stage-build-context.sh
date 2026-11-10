#!/usr/bin/env bash
# Stages the sanitized pnpm workspace that Google Buildpacks builds from. pack reads no
# .dockerignore, so this allowlisted copy is the only build-context boundary.
# Usage (from the repo root): stage-build-context.sh <destination outside the checkout>
set -euo pipefail

readonly PACKAGES='packages/shared services/api services/refresh-job'
readonly ROOT_FILES='pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json'
readonly PACKAGE_FILES='package.json tsconfig.json tsconfig.build.json'
# The API image is also the Cloud Deploy verify image, so it carries the adapter and EP-12's suite.
readonly EXTRA_FILES='e2e/package.json e2e/tsconfig.json e2e/vitest.deployed.config.ts'
readonly EXTRA_TREES='services/api/scripts e2e/src e2e/test/deployed'

die() {
  printf 'stage-build-context: error: %s\n' "$1" >&2
  exit "${2:-1}"
}

[ "$#" -eq 1 ] || die 'usage: stage-build-context.sh <destination>' 2
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
root="$(pwd -P)"
[ -f "$root/package.json" ] && [ -f "$root/pnpm-workspace.yaml" ] ||
  die 'run from the repository root'

parent="$(dirname "$1")"
[ -d "$parent" ] || die 'destination parent directory must exist'
dest="$(cd "$parent" && pwd -P)/$(basename "$1")"
case "$dest/" in "$root"/*) die 'destination must be outside the checkout' ;; esac
if [ -e "$dest" ]; then
  [ -d "$dest" ] && [ -z "$(ls -A "$dest")" ] || die 'destination must be absent or empty'
fi

trees=''
for pkg in $PACKAGES; do trees="$trees $pkg/src"; done
trees="$trees $EXTRA_TREES"
for tree in $trees; do
  [ -z "$(find "$root/$tree" -type l -print -quit)" ] ||
    die "symlink found under $tree; refusing to stage it"
done
node -e 'process.exit(/^pnpm@\d+\.\d+\.\d+(\+.*)?$/.test(require(process.argv[1]).packageManager ?? "") ? 0 : 1)' \
  "$root/package.json" || die 'packageManager must be pnpm@<x.y.z>'

created=false
[ -d "$dest" ] || { mkdir "$dest"; created=true; }
cleanup() {
  if [ "$?" -ne 0 ]; then
    if [ "$created" = true ]; then rm -rf "$dest"; else find "$dest" -mindepth 1 -delete; fi
  fi
}
trap cleanup EXIT

copy() {
  mkdir -p "$dest/$(dirname "$1")"
  cp "$root/$1" "$dest/$1"
}

for file in $ROOT_FILES $EXTRA_FILES; do copy "$file"; done
for pkg in $PACKAGES; do
  for file in $PACKAGE_FILES; do copy "$pkg/$file"; done
done
for tree in $trees; do
  (cd "$root" && find "$tree" -type f ! -name '.env*' ! -name 'gha-creds-*.json' -print) |
    while IFS= read -r file; do copy "$file"; done
done

# Developer .npmrc files can hold registry tokens, so the context gets a generated one.
echo 'engine-strict=true' >"$dest/.npmrc"
node "$script_dir/stage-manifest.mjs" "$root/package.json" "$dest/package.json"
