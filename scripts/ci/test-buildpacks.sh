#!/usr/bin/env bash
# Credential-free checks for build-image.sh. A stub pack records its arguments and copies the
# staged context; no Docker daemon, image build, or cloud credential is used.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BUILD_IMAGE="$SCRIPT_DIR/build-image.sh"
SHA=0123456789abcdef0123456789abcdef01234567
SENTINEL=chidock-credential-sentinel-5d1e

WORK="$(mktemp -d "${TMPDIR:-/tmp}/chidock-test-buildpacks.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
WORK="$(cd "$WORK" && pwd -P)"

failures=0
pass() { printf 'ok - %s\n' "$1"; }
fail() {
  printf 'not ok - %s\n' "$1"
  failures=$((failures + 1))
}
check() {
  local name=$1
  shift
  if "$@" >/dev/null 2>&1; then pass "$name"; else fail "$name"; fi
}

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
  write_file "$root/pnpm-workspace.yaml" "packages: [packages/*, services/*]"
  write_file "$root/tsconfig.base.json" '{}'
  write_file "$root/.npmrc" "//registry.npmjs.org/:_authToken=$SENTINEL"
  write_file "$root/.env" "TOKEN=$SENTINEL"
  write_file "$root/gha-creds-root.json" "$SENTINEL"
  write_file "$root/README.md" 'readme'
  write_file "$root/docs/notes.md" 'docs'
  write_file "$root/infra/main.tf" 'terraform {}'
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
}

expected_files() {
  local pkg
  printf '%s\n' .npmrc package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json
  for pkg in packages/shared services/api services/refresh-job; do
    printf '%s\n' "$pkg/package.json" "$pkg/tsconfig.json" "$pkg/tsconfig.build.json" \
      "$pkg/src/index.ts" "$pkg/src/nested/deep/module.ts"
  done
}

tree_hash() {
  (cd "$1" && find . -type f -print | LC_ALL=C sort | while IFS= read -r f; do
    cksum "$f"
  done) | cksum
}

# build-image.sh clears the environment before calling pack, so the stub's log directory and
# exit status are written into the stub itself.
make_stub_pack() {
  {
    printf '#!/usr/bin/env bash\nset -eu\nlog=%q\nstatus=%q\n' "$2" "$3"
    cat <<'STUB'
printf '%s\n' "$@" >"$log/args"
env >"$log/env"
path=
prev=
for arg in "$@"; do
  if [ "$prev" = --path ]; then path=$arg; fi
  prev=$arg
done
printf '%s\n' "$path" >"$log/path"
if [ -n "$path" ] && [ -d "$path" ]; then cp -R "$path" "$log/context"; fi
exit "$status"
STUB
  } >"$1"
  chmod +x "$1"
}

# Runs build-image.sh inside fixture $1 with a fresh stub log; the remaining args go to the
# script. Sets RUN_STATUS, RUN_LOG, and RUN_TMP (the TMPDIR the script sees).
run_build() {
  local root=$1
  shift
  RUN_LOG="$(mktemp -d "$WORK/log.XXXXXX")"
  RUN_TMP="$(mktemp -d "$WORK/tmp.XXXXXX")"
  make_stub_pack "$RUN_LOG/pack" "$RUN_LOG" "${STUB_PACK_EXIT:-0}"
  set +e
  (cd "$root" && env TMPDIR="$RUN_TMP" PACK_BIN="$RUN_LOG/pack" HOST_SECRET_SENTINEL="$SENTINEL" \
    bash "$BUILD_IMAGE" "$@" >"$RUN_LOG/stdout" 2>"$RUN_LOG/stderr")
  RUN_STATUS=$?
  set -e
}

has_arg() { grep -qxF -- "$1" "$RUN_LOG/args"; }
no_arg() { [ -f "$RUN_LOG/args" ] && ! grep -qxF -- "$1" "$RUN_LOG/args"; }
pack_not_run() { [ ! -e "$RUN_LOG/args" ]; }
tmp_empty() { [ -z "$(ls -A "$RUN_TMP")" ]; }
# A build that reached pack must have staged its context under the script's TMPDIR.
staged_under_tmp() { case "$(cat "$RUN_LOG/path")" in "$RUN_TMP"/*) return 0 ;; esac; return 1; }
context_files_match() {
  diff <(cd "$RUN_LOG/context" && find . \( -type f -o -type l \) | sed 's#^\./##' | LC_ALL=C sort) \
    <(expected_files | LC_ALL=C sort)
}
no_sentinel_in_context() { [ -d "$RUN_LOG/context" ] && ! grep -rqF -- "$SENTINEL" "$RUN_LOG/context"; }
no_sentinel_in_env() { [ -f "$RUN_LOG/env" ] && ! grep -qF -- "$SENTINEL" "$RUN_LOG/env"; }
home_isolated() { [ -f "$RUN_LOG/env" ] && ! grep -qxF -- "HOME=$HOME" "$RUN_LOG/env"; }
stderr_says() { grep -qiF -- "$1" "$RUN_LOG/stderr"; }
json_field() {
  node -e 'const p = require(process.argv[1]);
console.log(process.argv[2].split(".").reduce((o, k) => o?.[k], p) ?? "");' "$1" "$2"
}
staged_engine_node() { [ "$(json_field "$RUN_LOG/context/package.json" engines.node)" = 24.x ]; }
staged_engine_pnpm() { [ "$(json_field "$RUN_LOG/context/package.json" engines.pnpm)" = 11.25.0 ]; }
staged_keeps_fields() {
  [ "$(json_field "$RUN_LOG/context/package.json" packageManager)" = pnpm@11.25.0 ] &&
    [ "$(json_field "$RUN_LOG/context/package.json" scripts.build)" = 'pnpm -r run build' ]
}
staged_npmrc() { [ "$(cat "$RUN_LOG/context/.npmrc")" = engine-strict=true ]; }
context_removed_outside() {
  local path
  path="$(cat "$RUN_LOG/path")"
  case "$path" in "$1"/* | "") return 1 ;; esac
  [ ! -e "$path" ]
}
builder_pinned() { grep -qE '^gcr\.io/buildpacks/builder@sha256:[0-9a-f]{64}$' "$RUN_LOG/args"; }
no_refresh_version() { [ -f "$RUN_LOG/args" ] && ! grep -qF APP_VERSION "$RUN_LOG/args"; }
checkout_unchanged() { [ "$(tree_hash "$REPO")" = "$BEFORE" ]; }
no_sentinel_in_output() { ! cat "$WORK"/log.*/stdout "$WORK"/log.*/stderr | grep -qF -- "$SENTINEL"; }

REPO="$WORK/repo"
make_fixture "$REPO"
BEFORE="$(tree_hash "$REPO")"

echo '# api build'
run_build "$REPO" api "registry.example/chidock/api:$SHA" "$SHA"
check 'api: exits 0' [ "$RUN_STATUS" -eq 0 ]
check 'api: runs pack build' has_arg build
check 'api: image reference passed' has_arg "registry.example/chidock/api:$SHA"
check 'api: builder pinned by digest' builder_pinned
check 'api: no --publish' no_arg --publish
check 'api: amd64 platform' has_arg linux/amd64
check 'api: Node version' has_arg GOOGLE_NODEJS_VERSION=24.x.x
check 'api: build script' has_arg GOOGLE_NODE_RUN_SCRIPTS=build
check 'api: CI=true' has_arg CI=true
check 'api: entrypoint bakes APP_VERSION' \
  has_arg "GOOGLE_ENTRYPOINT=env NODE_ENV=production APP_VERSION=$SHA node services/api/dist/server.js"
check 'api: no build-time NODE_ENV' no_arg NODE_ENV=production
check 'api: staged tree is exactly the allowlist' context_files_match
check 'api: no credential sentinel in context' no_sentinel_in_context
check 'api: staged engines.node' staged_engine_node
check 'api: staged engines.pnpm from packageManager' staged_engine_pnpm
check 'api: staged manifest keeps other fields' staged_keeps_fields
check 'api: generated credential-free .npmrc' staged_npmrc
check 'api: host environment not forwarded' no_sentinel_in_env
check 'api: HOME isolated from the developer home' home_isolated
check 'api: context outside the checkout and removed' context_removed_outside "$REPO"
check 'api: context staged under TMPDIR' staged_under_tmp
check 'api: temporary directory cleaned up' tmp_empty

echo '# refresh-job build'
run_build "$REPO" refresh-job chidock-refresh-job:local "$SHA"
check 'refresh-job: exits 0' [ "$RUN_STATUS" -eq 0 ]
check 'refresh-job: entrypoint' \
  has_arg 'GOOGLE_ENTRYPOINT=env NODE_ENV=production node services/refresh-job/dist/main.js'
check 'refresh-job: no APP_VERSION' no_refresh_version
check 'refresh-job: staged tree is exactly the allowlist' context_files_match
check 'refresh-job: temporary directory cleaned up' tmp_empty

echo '# input validation'
for bad_sha in "" 0123456 "${SHA:0:39}" "${SHA}0" 0123456789ABCDEF0123456789ABCDEF01234567 \
  0123456789abcdef0123456789abcdef0123456g; do
  run_build "$REPO" api chidock-api:local "$bad_sha"
  check "rejects commit SHA '$bad_sha'" [ "$RUN_STATUS" -ne 0 ]
  check "pack not run for SHA '$bad_sha'" pack_not_run
  check "explains the SHA '$bad_sha' error" stderr_says 'commit SHA'
done
for bad_service in web API "" "api "; do
  run_build "$REPO" "$bad_service" chidock-api:local "$SHA"
  check "rejects service '$bad_service'" [ "$RUN_STATUS" -ne 0 ]
  check "pack not run for service '$bad_service'" pack_not_run
  check "explains the service '$bad_service' error" stderr_says 'service'
done
run_build "$REPO" api "" "$SHA"
check 'rejects an empty image reference' [ "$RUN_STATUS" -ne 0 ]
check 'pack not run for an empty image reference' pack_not_run
check 'explains the image reference error' stderr_says 'image reference'
run_build "$REPO" api chidock-api:local
check 'rejects missing arguments' [ "$RUN_STATUS" -ne 0 ]
check 'pack not run for missing arguments' pack_not_run
check 'prints usage for missing arguments' stderr_says 'usage'

echo '# pack failure'
STUB_PACK_EXIT=7 run_build "$REPO" api chidock-api:local "$SHA"
check 'propagates the pack exit status' [ "$RUN_STATUS" -eq 7 ]
check 'context removed after a failed build' context_removed_outside "$REPO"
check 'failed build staged under TMPDIR' staged_under_tmp
check 'temporary directory cleaned up after a failed build' tmp_empty

echo '# symlinks'
LINKED="$WORK/linked"
make_fixture "$LINKED"
ln -s ../../../.env "$LINKED/services/api/src/nested/escape.ts"
run_build "$LINKED" api chidock-api:local "$SHA"
check 'rejects a symlink under src' [ "$RUN_STATUS" -ne 0 ]
check 'pack not run with a symlink under src' pack_not_run
check 'explains the symlink error' stderr_says 'symlink'
check 'temporary directory cleaned up after rejection' tmp_empty

echo '# tracked inputs and output'
check 'fixture checkout unchanged' checkout_unchanged
check 'output never shows sentinel contents' no_sentinel_in_output

if [ "$failures" -ne 0 ]; then
  printf '%d check(s) failed\n' "$failures"
  exit 1
fi
echo 'all build-image checks passed'



