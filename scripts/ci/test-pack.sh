#!/usr/bin/env bash
# Credential-free checks for pack.sh. Stub curl and pack executables stand in for the release
# download and the build; nothing contacts GitHub, a registry, or a Docker daemon.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PACK_SCRIPT="$SCRIPT_DIR/pack.sh"
SHA=0123456789abcdef0123456789abcdef01234567
AR=us-central1-docker.pkg.dev/chidock-ops-1a2b/chidock
SENTINEL=chidock-credential-sentinel-5d1e
PINNED_SHA256=687c3616e21824a449b56d4f989613ca68c921c6cce670b4de4459b025233806
PINNED_BUILDER=gcr.io/buildpacks/builder:google-24@sha256:96afc55cce80e7cd6006d19cb7d1a69d9156faf74047a2cd863a992927fbb80d
API_ENTRY="env NODE_ENV=production APP_VERSION=$SHA node services/api/dist/server.js"
REFRESH_ENTRY='env NODE_ENV=production node services/refresh-job/dist/main.js'

source "$SCRIPT_DIR/lib/testing.sh"
init_work pack

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1"; else shasum -a 256 "$1"; fi |
    cut -d ' ' -f 1
}

# A release tarball holding a fake pack binary, and a copy of pack.sh that pins its checksum.
mkdir -p "$WORK/fixture"
printf '#!/usr/bin/env bash\necho 0.40.10\n' >"$WORK/fixture/pack"
chmod +x "$WORK/fixture/pack"
TARBALL="$WORK/pack.tgz"
tar -czf "$TARBALL" -C "$WORK/fixture" pack
printf 'not a release\n' >"$WORK/tampered.tgz"
FIXTURE_PACK_SCRIPT="$WORK/pack-fixture-checksum.sh"
sed "s/$PINNED_SHA256/$(sha256_of "$TARBALL")/" "$PACK_SCRIPT" >"$FIXTURE_PACK_SCRIPT"

STUBS="$WORK/bin"
mkdir -p "$STUBS"
cat >"$STUBS/curl" <<'STUB'
#!/usr/bin/env bash
set -eu
out=
prev=
for arg in "$@"; do
  if [ "$prev" = -o ]; then out=$arg; fi
  prev=$arg
done
printf '%s\n' "${@: -1}" >"$STUB_DIR/curl-url"
[ "$(cat "$STUB_DIR/curl-mode")" != fail ] || exit 22
cp "$(cat "$STUB_DIR/curl-mode")" "$out"
STUB
chmod +x "$STUBS/curl"

# pack.sh clears the environment before calling pack, so the log path and exit status are
# written into each stub.
make_stub_pack() {
  {
    printf '#!/usr/bin/env bash\nlog=%q\nstatus=%q\n' "$1" "$2"
    cat <<'STUB'
printf '%s\n' "$@" >"$log/args"
env >"$log/env"
exit "$status"
STUB
  } >"$1/pack"
  chmod +x "$1/pack"
}

reset_stubs() {
  STUB_DIR="$(mktemp -d "$WORK/stub.XXXXXX")"
  export STUB_DIR
  echo "$TARBALL" >"$STUB_DIR/curl-mode"
  make_stub_pack "$STUB_DIR" "${1:-0}"
  mkdir -p "$STUB_DIR/context" "$STUB_DIR/home"
}

run_install() {
  run_capture "$STUB_DIR" env CURL_BIN="$STUBS/curl" bash "$1" install "$STUB_DIR/tools"
}

run_build() {
  run_capture "$STUB_DIR" env PACK_BIN="$STUB_DIR/pack" HOME="$STUB_DIR/home" \
    HOST_SECRET_SENTINEL="$SENTINEL" GOOGLE_APPLICATION_CREDENTIALS="/tmp/$SENTINEL.json" \
    ACTIONS_ID_TOKEN_REQUEST_TOKEN="$SENTINEL" ${STUB_DOCKER_HOST:+DOCKER_HOST="$STUB_DOCKER_HOST"} \
    bash "$PACK_SCRIPT" build "$@"
}

packed() { [ -s "$STUB_DIR/args" ]; }
pack_not_run() { [ ! -e "$STUB_DIR/args" ]; }
pack_lacks() { packed && ! grep -qxF -- "$1" "$STUB_DIR/args"; }
# Succeeds when flag $1 is directly followed by value $2.
pack_pair() {
  awk -v flag="$1" -v value="$2" 'prev == flag && $0 == value { found = 1 } { prev = $0 } END { exit !found }' \
    "$STUB_DIR/args"
}
env_lacks_sentinel() { [ -f "$STUB_DIR/env" ] && ! grep -qF -- "$SENTINEL" "$STUB_DIR/env"; }
env_only() {
  [ -f "$STUB_DIR/env" ] &&
    [ "$(cut -d = -f 1 "$STUB_DIR/env" | grep -vxE '_|PWD|SHLVL|OLDPWD' | LC_ALL=C sort | tr '\n' ' ')" = "$1" ]
}
home_isolated() {
  local home
  home="$(sed -n 's/^HOME=//p' "$STUB_DIR/env")"
  [ -n "$home" ] && [ "$home" != "$STUB_DIR/home" ] && [ ! -e "$home" ]
}
env_has() { grep -qxF -- "$1" "$STUB_DIR/env"; }
tools_lack_pack() { [ ! -e "$STUB_DIR/tools/pack" ]; }

echo '# pinned values'
check 'pins pack 0.40.10' grep -qxF 'readonly PACK_VERSION=0.40.10' "$PACK_SCRIPT"
check 'pins the pack release checksum' grep -qxF "readonly PACK_SHA256=$PINNED_SHA256" "$PACK_SCRIPT"
check 'pins the builder by digest' grep -qxF "readonly BUILDER=$PINNED_BUILDER" "$PACK_SCRIPT"

echo '# install'
reset_stubs
run_install "$FIXTURE_PACK_SCRIPT"
check 'install exits 0 for a matching download' succeeded
check 'install downloads the pinned Linux release' \
  grep -qxF 'https://github.com/buildpacks/pack/releases/download/v0.40.10/pack-v0.40.10-linux.tgz' \
  "$STUB_DIR/curl-url"
check 'install extracts an executable pack' [ -x "$STUB_DIR/tools/pack" ]
check 'install prints the pack version' grep -qxF 0.40.10 "$RUN_OUT"

reset_stubs
echo "$WORK/tampered.tgz" >"$STUB_DIR/curl-mode"
run_install "$FIXTURE_PACK_SCRIPT"
check 'install rejects a download that fails its checksum' rejects 'checksum'
check 'install extracts nothing after a checksum failure' tools_lack_pack

reset_stubs
run_install "$PACK_SCRIPT"
check 'install rejects a release that does not match the pinned checksum' rejects 'checksum'
check 'install extracts nothing for an unpinned release' tools_lack_pack

reset_stubs
echo fail >"$STUB_DIR/curl-mode"
run_install "$FIXTURE_PACK_SCRIPT"
check 'install fails when the download fails' rejects 'could not download pack'
check 'install extracts nothing after a failed download' tools_lack_pack

reset_stubs
run_capture "$STUB_DIR" env CURL_BIN="$STUBS/curl" bash "$PACK_SCRIPT" install
check 'install requires a directory' rejects 'usage'

echo '# build api'
reset_stubs
run_build api "$AR/api:$SHA" "$SHA" "$STUB_DIR/context"
check 'api: exits 0' succeeded
check 'api: builds the commit tag' pack_pair build "$AR/api:$SHA"
check 'api: builds only the staged context' pack_pair --path "$STUB_DIR/context"
check 'api: uses the pinned builder' pack_pair --builder "$PINNED_BUILDER"
check 'api: builds amd64' pack_pair --platform linux/amd64
check 'api: builds into the local daemon only' pack_lacks --publish
check 'api: pins the Node major' pack_pair --env GOOGLE_NODEJS_VERSION=24.x.x
check 'api: runs the build script' pack_pair --env GOOGLE_NODE_RUN_SCRIPTS=build
check 'api: sets CI=true' pack_pair --env CI=true
check 'api: entrypoint bakes APP_VERSION' pack_pair --env "GOOGLE_ENTRYPOINT=$API_ENTRY"
check 'api: host credentials never reach pack' env_lacks_sentinel
check 'api: pack sees only PATH and HOME' env_only 'HOME PATH '
check 'api: pack gets an empty temporary HOME that is removed' home_isolated

echo '# build refresh-job'
reset_stubs
STUB_DOCKER_HOST=unix:///var/run/docker.sock run_build refresh-job "$AR/refresh-job:$SHA" "$SHA" \
  "$STUB_DIR/context"
check 'refresh-job: exits 0' succeeded
check 'refresh-job: builds its commit tag' pack_pair build "$AR/refresh-job:$SHA"
check 'refresh-job: sets its entrypoint' pack_pair --env "GOOGLE_ENTRYPOINT=$REFRESH_ENTRY"
check 'refresh-job: keeps DOCKER_HOST to find the daemon' env_has DOCKER_HOST=unix:///var/run/docker.sock
check 'refresh-job: pack sees only PATH, HOME, and DOCKER_HOST' env_only 'DOCKER_HOST HOME PATH '

echo '# build failure'
reset_stubs 7
run_build api "$AR/api:$SHA" "$SHA" "$STUB_DIR/context"
check 'propagates the pack exit status' [ "$RUN_STATUS" -eq 7 ]

echo '# build validation'
for bad_sha in "" 0123456 "${SHA:0:39}" "${SHA}0" 0123456789ABCDEF0123456789ABCDEF01234567 \
  0123456789abcdef0123456789abcdef0123456g; do
  reset_stubs
  run_build api "$AR/api:$SHA" "$bad_sha" "$STUB_DIR/context"
  check "rejects commit SHA '$bad_sha'" rejects 'commit SHA'
  check "pack not run for SHA '$bad_sha'" pack_not_run
done
for bad_service in web API "" "api "; do
  reset_stubs
  run_build "$bad_service" "$AR/api:$SHA" "$SHA" "$STUB_DIR/context"
  check "rejects service '$bad_service'" rejects 'service'
  check "pack not run for service '$bad_service'" pack_not_run
done
for bad_image in "" "$AR/refresh-job:$SHA" "$AR/api:${SHA%?}0" "$AR/api" "$AR/api:latest" \
  "$AR/api@sha256:$(printf 'a%.0s' {1..64})" "api:$SHA" "$AR/api:$SHA --publish"; do
  reset_stubs
  run_build api "$bad_image" "$SHA" "$STUB_DIR/context"
  check "rejects image '$bad_image'" rejects 'image'
  check "pack not run for image '$bad_image'" pack_not_run
done
reset_stubs
run_build api "$AR/api:$SHA" "$SHA" "$STUB_DIR/absent"
check 'rejects a missing context directory' rejects 'context'
check 'pack not run without a context' pack_not_run
reset_stubs
run_build api "$AR/api:$SHA" "$SHA"
check 'rejects missing arguments' rejects 'usage'
check 'pack not run for missing arguments' pack_not_run

echo '# usage'
reset_stubs
run_capture "$STUB_DIR" bash "$PACK_SCRIPT" publish
check 'unknown command fails' rejects 'usage'

finish pack
