#!/usr/bin/env bash
# Credential-free checks for stage-build-context.sh: the staged tree must be exactly the allowlist,
# with no credential files, symlinks, or developer .npmrc, and must live outside the checkout.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STAGE="$SCRIPT_DIR/stage-build-context.sh"
SENTINEL=chidock-credential-sentinel-5d1e

source "$SCRIPT_DIR/lib/testing.sh"
init_work build-context

write_file() {
  mkdir -p "$(dirname "$1")"
  printf '%s\n' "$2" >"$1"
}

make_fixture() {
  local root=$1 pkg
  mkdir -p "$root"
  cat >"$root/package.json" <<'JSON'
{
  "name": "chidock",
  "private": true,
  "type": "module",
  "engines": {
    "node": ">=24"
  },
  "packageManager": "pnpm@11.25.0",
  "scripts": {
    "build": "pnpm -r run build"
  }
}
JSON
  write_file "$root/pnpm-lock.yaml" "lockfileVersion: '9.0'"
  write_file "$root/pnpm-workspace.yaml" "packages: [packages/*, services/*, e2e]"
  write_file "$root/tsconfig.base.json" '{}'
  write_file "$root/.npmrc" "//registry.npmjs.org/:_authToken=$SENTINEL"
  write_file "$root/.env" "TOKEN=$SENTINEL"
  write_file "$root/gha-creds-root.json" "$SENTINEL"
  write_file "$root/README.md" 'readme'
  write_file "$root/docs/notes.md" 'docs'
  write_file "$root/terraform/main.tf" 'terraform {}'
  write_file "$root/deploy/scripts/release.sh" 'true'
  write_file "$root/scripts/ci/check.sh" 'true'
  write_file "$root/.github/workflows/ci.yml" 'name: ci'
  write_file "$root/.git/config" '[core]'
  write_file "$root/node_modules/left-pad/index.js" 'module.exports = 1;'
  for pkg in packages/shared services/api services/refresh-job; do
    write_file "$root/$pkg/package.json" '{ "name": "pkg" }'
    write_file "$root/$pkg/tsconfig.json" '{}'
    write_file "$root/$pkg/tsconfig.build.json" '{}'
    write_file "$root/$pkg/src/index.ts" 'export const value = 1;'
    write_file "$root/$pkg/src/nested/deep/module.ts" 'export const deep = 1;'
    write_file "$root/$pkg/src/nested/.env.local" "TOKEN=$SENTINEL"
    write_file "$root/$pkg/src/nested/deep/gha-creds-1a2b.json" "$SENTINEL"
    write_file "$root/$pkg/test/index.test.ts" 'test'
    write_file "$root/$pkg/dist/index.js" 'built'
    write_file "$root/$pkg/coverage/index.html" 'coverage'
    write_file "$root/$pkg/node_modules/dep/index.js" 'dep'
    write_file "$root/$pkg/vitest.config.ts" 'config'
    write_file "$root/$pkg/.env" "TOKEN=$SENTINEL"
  done
  write_file "$root/services/api/scripts/verify.ts" 'verify'
  write_file "$root/services/api/scripts/smoke/checks.ts" 'checks'
  write_file "$root/services/api/scripts/smoke/.env" "TOKEN=$SENTINEL"
  write_file "$root/services/api/postman/run.ts" 'postman'
  write_file "$root/e2e/package.json" '{ "name": "@chidock/e2e" }'
  write_file "$root/e2e/tsconfig.json" '{}'
  write_file "$root/e2e/vitest.config.ts" 'unit config'
  write_file "$root/e2e/vitest.deployed.config.ts" 'deployed config'
  write_file "$root/e2e/src/reporter.ts" 'reporter'
  write_file "$root/e2e/src/gha-creds-9z.json" "$SENTINEL"
  write_file "$root/e2e/test/deployed/api.test.ts" 'deployed test'
  write_file "$root/e2e/test/unit/config.test.ts" 'unit test'
  write_file "$root/e2e/node_modules/vitest/vitest.mjs" 'vitest'
}

expected_files() {
  local pkg
  printf '%s\n' .npmrc package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json
  for pkg in packages/shared services/api services/refresh-job; do
    printf '%s\n' "$pkg/package.json" "$pkg/tsconfig.json" "$pkg/tsconfig.build.json" \
      "$pkg/src/index.ts" "$pkg/src/nested/deep/module.ts"
  done
  printf '%s\n' services/api/scripts/verify.ts services/api/scripts/smoke/checks.ts \
    e2e/package.json e2e/tsconfig.json e2e/vitest.deployed.config.ts e2e/src/reporter.ts \
    e2e/test/deployed/api.test.ts
}

tree_hash() {
  (cd "$1" && find . -type f -print | LC_ALL=C sort | while IFS= read -r f; do
    cksum "$f"
  done) | cksum
}

# Runs the script from fixture $1 with remaining args; sets RUN_STATUS and RUN_DIR (a log dir).
run_stage() {
  local root=$1
  shift
  RUN_DIR="$(mktemp -d "$WORK/run.XXXXXX")"
  run_capture "$RUN_DIR" bash -c 'cd "$1" && shift && exec "$@"' _ "$root" \
    env HOST_SECRET_SENTINEL="$SENTINEL" "$STAGE" "$@"
}

files_match() {
  [ -d "$1" ] && diff <(cd "$1" && find . \( -type f -o -type l \) | sed 's#^\./##' | LC_ALL=C sort) \
    <(expected_files | LC_ALL=C sort)
}
no_sentinel_in() { [ -d "$1" ] && ! grep -rqF -- "$SENTINEL" "$1"; }
json_field() {
  node -e 'const p = require(process.argv[1]);
console.log(process.argv[2].split(".").reduce((o, k) => o?.[k], p) ?? "");' "$1" "$2"
}
staged_engines() {
  [ "$(json_field "$1/package.json" engines.node)" = 24.x ] &&
    [ "$(json_field "$1/package.json" engines.pnpm)" = 11.25.0 ]
}
staged_keeps_fields() {
  [ "$(json_field "$1/package.json" packageManager)" = pnpm@11.25.0 ] &&
    [ "$(json_field "$1/package.json" scripts.build)" = 'pnpm -r run build' ]
}
staged_npmrc() { [ -f "$1/.npmrc" ] && [ "$(cat "$1/.npmrc")" = engine-strict=true ]; }
absent() { [ ! -e "$1" ]; }
checkout_unchanged() { [ "$(tree_hash "$REPO")" = "$BEFORE" ]; }
no_sentinel_in_output() { ! cat "$WORK"/run.*/stdout "$WORK"/run.*/stderr | grep -qF -- "$SENTINEL"; }

REPO="$WORK/repo"
make_fixture "$REPO"
BEFORE="$(tree_hash "$REPO")"
OUT="$WORK/out"
mkdir -p "$OUT"

echo '# staging'
DEST="$OUT/staged"
run_stage "$REPO" "$DEST"
check 'exits 0' succeeded
check 'staged tree is exactly the allowlist' files_match "$DEST"
check 'no credential sentinel in context' no_sentinel_in "$DEST"
check 'staged engines from packageManager' staged_engines "$DEST"
check 'staged manifest keeps other fields' staged_keeps_fields "$DEST"
check 'generated credential-free .npmrc' staged_npmrc "$DEST"

echo '# destination rules'
EMPTY="$OUT/empty"
mkdir -p "$EMPTY"
run_stage "$REPO" "$EMPTY"
check 'stages into an existing empty directory' files_match "$EMPTY"
FULL="$OUT/full"
write_file "$FULL/leftover.txt" 'old'
run_stage "$REPO" "$FULL"
check 'rejects a nonempty destination' rejects 'empty'
check 'leaves a nonempty destination alone' [ "$(ls -A "$FULL")" = leftover.txt ]
run_stage "$REPO" "$REPO/.build-context"
check 'rejects a destination inside the checkout' rejects 'outside the checkout'
check 'creates nothing inside the checkout' absent "$REPO/.build-context"
ln -s "$REPO" "$OUT/repo-link"
run_stage "$REPO" "$OUT/repo-link/inner"
check 'rejects a symlinked path into the checkout' rejects 'outside the checkout'
check 'creates nothing through the symlink' absent "$REPO/inner"
run_stage "$REPO"
check 'rejects missing arguments' rejects 'usage'
run_stage "$WORK" "$OUT/not-root"
check 'rejects running outside a repository root' rejects 'repository root'

echo '# symlinks'
for target in services/api/src/nested/escape.ts services/api/scripts/escape.ts \
  e2e/src/escape.ts e2e/test/deployed/escape.ts; do
  LINKED="$WORK/linked-${target//\//-}"
  make_fixture "$LINKED"
  ln -s "$LINKED/.env" "$LINKED/$target"
  run_stage "$LINKED" "$OUT/linked-${target//\//-}"
  check "rejects a symlink at $target" rejects 'symlink'
  check "stages nothing with a symlink at $target" absent "$OUT/linked-${target//\//-}"
done

echo '# packageManager'
BAD_PM="$WORK/bad-pm"
make_fixture "$BAD_PM"
sed -i.bak 's/pnpm@11.25.0/npm@11.0.0/' "$BAD_PM/package.json"
run_stage "$BAD_PM" "$OUT/bad-pm"
check 'rejects a non-pnpm packageManager' rejects 'packageManager'
check 'stages nothing without a pnpm version' absent "$OUT/bad-pm"

echo '# tracked inputs and output'
check 'fixture checkout unchanged' checkout_unchanged
check 'output never shows sentinel contents' no_sentinel_in_output

finish build-context
