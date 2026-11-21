#!/usr/bin/env bash
# Credential-free checks for deploy/scripts/release.sh and promote.sh. A stub gcloud replays
# Artifact Registry and Cloud Deploy responses from a state directory; nothing contacts Google Cloud.
set -euo pipefail

SCRIPT_DIR="${BASH_SOURCE[0]%/*}"
SCRIPT_DIR="$(cd "$SCRIPT_DIR" && pwd)"
DEPLOY_SCRIPTS="$(cd "$SCRIPT_DIR/../../deploy/scripts" && pwd)"
# release.sh uploads the checked-in release configuration next to the scripts.
RELEASE_SOURCE="$(cd "$DEPLOY_SCRIPTS/.." && pwd)/release"
SHA=0123456789abcdef0123456789abcdef01234567
UPPER_SHA=0123456789ABCDEF0123456789ABCDEF01234567
BUILD=f00dfeed-1234-5678-9abc-def012345678
OTHER_BUILD=cafe0123-1234-5678-9abc-def012345678
REGISTRY=us-central1-docker.pkg.dev/chidock-ops-1a2b/chidock
API_DIGEST=sha256:$(printf 'a%.0s' {1..64})
REFRESH_DIGEST=sha256:$(printf 'b%.0s' {1..64})
API_REF="$REGISTRY/api@$API_DIGEST"
REFRESH_REF="$REGISTRY/refresh-job@$REFRESH_DIGEST"
RELEASE="chidock-$SHA"
DEV_ROLLOUT="dev-${SHA:0:12}-${BUILD:0:8}"
PROD_ROLLOUT="prod-${SHA:0:12}-${BUILD:0:8}"

source "$SCRIPT_DIR/lib/testing.sh"
init_work cloud-release
STUBS="$WORK/bin"
mkdir -p "$STUBS"

cat >"$STUBS/gcloud" <<'STUB'
#!/usr/bin/env bash
set -eu
printf '%s\n' "$*" >>"$STATE/calls"
arg_value() {
  local name=$1 arg
  shift
  for arg in "$@"; do
    case "$arg" in "--$name="*) printf '%s\n' "${arg#*=}" ;; esac
  done
}
mode() { cat "$STATE/$1" 2>/dev/null || printf '%s\n' "$2"; }
case "$1 $2 $3" in
  'auth configure-docker '*) ;;
  'deploy releases describe')
    case "$(mode release missing)" in
      present) echo "$4" ;;
      denied) echo 'ERROR: (gcloud.deploy.releases.describe) PERMISSION_DENIED: caller lacks access' >&2; exit 1 ;;
      *) echo 'ERROR: (gcloud.deploy.releases.describe) NOT_FOUND: Resource not found' >&2; exit 1 ;;
    esac ;;
  'artifacts docker images')
    name="${5##*/}"
    name="${name%%:*}"
    case "$(mode "image-$name" missing)" in
      missing) echo 'ERROR: (gcloud.artifacts.docker.images.describe) NOT_FOUND: Requested entity was not found.' >&2; exit 1 ;;
      denied) echo 'ERROR: (gcloud.artifacts.docker.images.describe) PERMISSION_DENIED: denied' >&2; exit 1 ;;
      *) mode "image-$name" missing ;;
    esac ;;
  'deploy releases create')
    [ "$(mode create ok)" = ok ] || { echo 'ERROR: ALREADY_EXISTS' >&2; exit 1; }
    # Like Cloud Deploy, reject an automatic first rollout whose generated ID exceeds 63 characters.
    case " $* " in
      *' --disable-initial-rollout '*) ;;
      *)
        auto="$4-to-chidock-dev-0001"
        [ "${#auto}" -le 63 ] || { echo "ERROR: INVALID_ARGUMENT: \"$auto\" is not a valid resource ID" >&2; exit 1; } ;;
    esac ;;
  'deploy releases list')
    mode releases chidock-older ;;
  'deploy releases promote')
    [ "$(mode promote ok)" = ok ] || { echo 'ERROR: FAILED_PRECONDITION' >&2; exit 1; } ;;
  'deploy rollouts list')
    format="$(arg_value format "$@")"
    target="$(arg_value filter "$@")"
    target="${target#targetId=}"
    [ "$(mode rollouts-list ok)" = ok ] || { echo 'ERROR: PERMISSION_DENIED' >&2; exit 1; }
    if [ -n "$(arg_value limit "$@")" ]; then
      mode "newest-$target" ''
    else
      busy="$(mode "busy-$target" 0)"
      if [ "$busy" -gt 0 ]; then
        echo $((busy - 1)) >"$STATE/busy-$target"
        echo IN_PROGRESS
      else
        echo SUCCEEDED
      fi
    fi ;;
  'deploy rollouts describe')
    states="$STATE/states"
    [ -s "$states" ] || echo SUCCEEDED >"$states"
    head -n 1 "$states"
    if [ "$(wc -l <"$states")" -gt 1 ]; then tail -n +2 "$states" >"$states.next" && mv "$states.next" "$states"; fi ;;
  *) echo "unexpected gcloud call: $*" >&2; exit 64 ;;
esac
STUB
chmod +x "$STUBS/gcloud"

# Records one argument per line so multi-word values such as entrypoints stay intact.
cat >"$STUBS/pack" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$@" >"$STATE/pack-args"
STUB
chmod +x "$STUBS/pack"

# Serves the pack release tarball fixture for any -o destination.
cat >"$STUBS/curl" <<'STUB'
#!/usr/bin/env bash
printf 'curl %s\n' "$*" >>"$STATE/calls"
while [ $# -gt 0 ]; do
  case "$1" in -o) cp "$PACK_TARBALL" "$2"; shift ;; esac
  shift
done
STUB
chmod +x "$STUBS/curl"

PACK_TARBALL="$WORK/pack-fixture/pack.tgz"
mkdir -p "$WORK/pack-fixture/bin"
printf '#!/usr/bin/env bash\necho "pack 0.40.10"\n' >"$WORK/pack-fixture/bin/pack"
chmod +x "$WORK/pack-fixture/bin/pack"
tar -czf "$PACK_TARBALL" -C "$WORK/pack-fixture/bin" pack
PACK_TARBALL_SHA="$(sha256sum "$PACK_TARBALL" | cut -d' ' -f1)"

# Fresh state per scenario: $1 names it; later args are "key=value" stub modes.
new_state() {
  STATE="$WORK/state-$1"
  rm -rf "$STATE"
  mkdir -p "$STATE/workspace"
  touch "$STATE/calls"
  shift
  local pair
  for pair in "$@"; do printf '%s\n' "${pair#*=}" >"$STATE/${pair%%=*}"; done
}

base_env() {
  BASE_ENV=(PATH="$PATH" STATE="$STATE" GCLOUD_BIN="$STUBS/gcloud" DEPLOY_POLL_SECONDS=0
    DEPLOY_MAX_POLLS=3 PROJECT_ID=chidock-ops-1a2b REGION=us-central1 PIPELINE=chidock
    REGISTRY="$REGISTRY" RELEASE_ENV="$STATE/workspace/release.env" COMMIT_SHA="$SHA" BUILD_ID="$BUILD")
}

run_release() {
  local step=$1
  shift
  base_env
  run_capture "$STATE" env -i "${BASE_ENV[@]}" SOURCE_BUCKET=chidock-deploy-source-ops SKAFFOLD_VERSION=2.16.1 "$@" \
    bash "$DEPLOY_SCRIPTS/release.sh" "$step"
}

run_promote() {
  base_env
  run_capture "$STATE" env -i "${BASE_ENV[@]}" TAG_NAME=v1.2.3 "$@" bash "$DEPLOY_SCRIPTS/promote.sh"
}

called() { grep -qF -- "$1" "$STATE/calls"; }
not_called() { ! grep -qF -- "$1" "$STATE/calls"; }
no_gcloud_calls() { [ ! -s "$STATE/calls" ]; }
env_is() { grep -qxF -- "$1" "$STATE/workspace/release.env"; }
no_release_env() { [ ! -e "$STATE/workspace/release.env" ]; }
create_has() { grep -F 'deploy releases create' "$STATE/calls" | tr ' ' '\n' | grep -qxF -- "$1"; }
promote_has() { grep -F 'deploy releases promote' "$STATE/calls" | tr ' ' '\n' | grep -qxF -- "$1"; }
promote_lacks() {
  grep -qF 'deploy releases promote' "$STATE/calls" &&
    ! grep -F 'deploy releases promote' "$STATE/calls" | grep -qF -- "$1"
}
mutation_free() { not_called 'releases create' && not_called 'releases promote'; }
quiescence_lines() { grep -nF -- '--filter=targetId=' "$STATE/calls" | grep -vF -- '--limit' || true; }
# Counts quiescence checks that ran before the first call matching $1.
checks_before() {
  local mutation
  mutation="$(grep -nF -- "$1" "$STATE/calls" | head -n 1 | cut -d: -f1)"
  [ -n "$mutation" ] || { echo 0; return; }
  quiescence_lines | awk -F: -v limit="$mutation" '$1 < limit { n++ } END { print n + 0 }'
}
waited_before() { [ "$(checks_before "$1")" -ge 1 ]; }
polled_before() { [ "$(checks_before "$2")" -ge "$1" ]; }
quiescence_count_at_least() { [ "$(quiescence_lines | wc -l)" -ge "$1" ]; }
stdout_has() { grep -qF -- "$1" "$RUN_OUT"; }
release_env_for() {
  printf 'RELEASE=%s\nRELEASE_EXISTS=%s\nBUILD_API=false\nBUILD_REFRESH_JOB=false\n' "$RELEASE" "$1" \
    >"$STATE/workspace/release.env"
}

echo '# plan: new release'
new_state plan-new releases=chidock-older
run_release plan
check 'plan new: exits 0 without a config bucket' succeeded
check 'plan new: release name' env_is "RELEASE=$RELEASE"
check 'plan new: release does not exist' env_is RELEASE_EXISTS=false
check 'plan new: builds missing api' env_is BUILD_API=true
check 'plan new: builds missing refresh job' env_is BUILD_REFRESH_JOB=true
check 'plan new: checks the commit-tagged api image' called "artifacts docker images describe $REGISTRY/api:$SHA"
check 'plan new: reads no configuration from storage' not_called 'storage'
check 'plan new: no mutation' mutation_free

new_state plan-partial "image-api=$API_DIGEST"
run_release plan
check 'plan rerun: exits 0' succeeded
check 'plan rerun: never overwrites an existing api tag' env_is BUILD_API=false
check 'plan rerun: builds only the missing image' env_is BUILD_REFRESH_JOB=true

echo '# plan: existing release'
new_state plan-existing release=present "image-api=$API_DIGEST" "image-refresh-job=$REFRESH_DIGEST"
run_release plan
check 'plan existing: exits 0' succeeded
check 'plan existing: marks the release as existing' env_is RELEASE_EXISTS=true
check 'plan existing: builds no api image' env_is BUILD_API=false
check 'plan existing: builds no refresh image' env_is BUILD_REFRESH_JOB=false
check 'plan existing: reads no configuration from storage' not_called 'storage'

new_state plan-cleaned release=present "image-api=$API_DIGEST"
run_release plan
check 'plan cleaned: rejects missing images for an existing release' rejects 'new commit'
check 'plan cleaned: writes no plan' no_release_env

echo '# plan: errors before mutation'
new_state plan-denied release=denied
run_release plan
check 'plan denied release: fails on authorization errors' rejects 'could not read release'
check 'plan denied release: writes no plan' no_release_env
new_state plan-image-denied image-api=denied
run_release plan
check 'plan denied image: fails on authorization errors' rejects 'could not read'
check 'plan denied image: writes no plan' no_release_env
for bad_sha in 0123456 "$UPPER_SHA" "${SHA}0"; do
  new_state plan-bad-sha
  run_release plan COMMIT_SHA="$bad_sha"
  check "plan rejects SHA '$bad_sha'" rejects 'commit SHA'
  check "plan makes no gcloud call for SHA '$bad_sha'" no_gcloud_calls
done
new_state plan-no-build
run_release plan BUILD_ID=
check 'plan rejects a missing build ID' rejects 'BUILD_ID'

finish_new_state() {
  new_state "$1" "image-api=$API_DIGEST" "image-refresh-job=$REFRESH_DIGEST" "${@:2}"
  release_env_for false
}

echo '# finish: new release'
finish_new_state finish-new $'states=IN_PROGRESS\nSUCCEEDED'
run_release finish
check 'finish new: exits 0' succeeded
check 'finish new: creates the commit release' create_has "$RELEASE"
check 'finish new: api and verify use the api digest' create_has "--images=api=$API_REF,verify=$API_REF"
check 'finish new: refresh digest is a release parameter' \
  create_has "--deploy-parameters=REFRESH_JOB_IMAGE=$REFRESH_REF"
check 'finish new: explicit source staging prefix' \
  create_has "--gcs-source-staging-dir=gs://chidock-deploy-source-ops/$RELEASE/$BUILD/"
check 'finish new: uploads only the checked-in release config' create_has "--source=$RELEASE_SOURCE"
check 'finish new: uses the checked-in skaffold file' create_has "--skaffold-file=$RELEASE_SOURCE/skaffold.yaml"
check 'finish new: pins the skaffold version' create_has '--skaffold-version=2.16.1'
check 'finish new: targets the pipeline' create_has '--delivery-pipeline=chidock'
check 'finish new: waits for dev before creating' waited_before 'releases create'
check 'finish new: creates the release without an automatic rollout' create_has '--disable-initial-rollout'
check 'finish new: then deploys to dev' promote_has '--to-target=chidock-dev'
check 'finish new: with a short unique dev rollout ID' promote_has "--rollout-id=$DEV_ROLLOUT"
check 'finish new: rollout ID fits the 63-character limit' test "${#DEV_ROLLOUT}" -le 63
check 'finish new: waits for dev before deploying' waited_before 'releases promote'
check 'finish new: waits for its rollout' called "deploy rollouts describe $DEV_ROLLOUT"
check 'finish new: reports both digests' stdout_has "$REFRESH_REF"

finish_new_state finish-no-source
run_release finish SOURCE_BUCKET=
check 'finish rejects a missing source bucket' rejects 'SOURCE_BUCKET'
check 'finish creates nothing without a source bucket' mutation_free

# Cloud Deploy uploads the whole source folder, so it may hold only the two release files.
for extra in notes.txt none; do
  finish_new_state "finish-source-$extra"
  mkdir -p "$STATE/source"
  printf 'apiVersion: skaffold/v4beta13\n' >"$STATE/source/skaffold.yaml"
  if [ "$extra" = none ]; then
    check_name='a source folder without api-service.yaml'
  else
    printf 'kind: Service\n' >"$STATE/source/api-service.yaml"
    printf 'stray\n' >"$STATE/source/$extra"
    check_name="a source folder holding $extra"
  fi
  run_release finish DEPLOY_DIR="$STATE/source"
  check "finish rejects $check_name" rejects 'only skaffold.yaml and api-service.yaml'
  check "finish creates nothing from $check_name" mutation_free
done

finish_new_state finish-bad-digest image-api=sha256:abc
run_release finish
check 'finish rejects a malformed digest' rejects 'malformed digest'
check 'finish creates nothing with a malformed digest' mutation_free

finish_new_state finish-missing image-refresh-job=missing
run_release finish
check 'finish rejects a missing image' rejects 'not found'
check 'finish creates nothing with a missing image' mutation_free

finish_new_state finish-race create=fail
run_release finish
check 'finish race: fails with retry instructions' rejects 'retry'

finish_new_state finish-rollout-fails promote=fail
run_release finish
check 'finish new: a failed first rollout asks for a retry' rejects 'retry'

echo '# finish: rollout outcomes'
for state in FAILED CANCELLED HALTED; do
  finish_new_state "finish-$state" "states=$state"
  run_release finish
  check "finish fails when the dev rollout is $state" rejects "$state"
done
finish_new_state finish-timeout $'states=IN_PROGRESS\nIN_PROGRESS\nIN_PROGRESS\nIN_PROGRESS\nIN_PROGRESS'
run_release finish
check 'finish fails when the rollout never finishes' rejects 'timed out'

echo '# finish: active rollouts'
finish_new_state finish-busy releases=chidock-older busy-chidock-dev=2
run_release finish
check 'finish waits for active dev rollouts' succeeded
check 'finish polled until dev was quiet' quiescence_count_at_least 3
check 'finish busy: still creates after waiting' polled_before 3 'releases create'
finish_new_state finish-stuck releases=chidock-older busy-chidock-dev=99
run_release finish
check 'finish stuck: fails while dev stays active' rejects 'still active'
check 'finish stuck: creates nothing' mutation_free
finish_new_state finish-list-denied releases=chidock-older rollouts-list=denied
run_release finish
check 'finish list denied: fails before mutation' failed
check 'finish list denied: creates nothing' mutation_free

echo '# finish: existing release'
new_state finish-existing release=present
release_env_for true
run_release finish
check 'finish existing: exits 0' succeeded
check 'finish existing: creates no release' not_called 'releases create'
check 'finish existing: redeploys to dev' promote_has '--to-target=chidock-dev'
check 'finish existing: unique dev rollout ID' promote_has "--rollout-id=$DEV_ROLLOUT"
check 'finish existing: no new parameters' promote_lacks 'deploy-parameters'
check 'finish existing: waits for dev before redeploying' waited_before 'releases promote'
check 'finish existing: waits for its rollout' called "deploy rollouts describe $DEV_ROLLOUT"
new_state finish-existing-2 release=present
release_env_for true
run_release finish BUILD_ID="$OTHER_BUILD"
check 'finish rerun: another build gets another rollout ID' \
  promote_has "--rollout-id=dev-${SHA:0:12}-${OTHER_BUILD:0:8}"

echo '# promote'
new_state promote-ok release=present newest-chidock-dev=SUCCEEDED
run_promote
check 'promote: exits 0' succeeded
check 'promote: promotes to prod' promote_has '--to-target=chidock-prod'
check 'promote: names the commit release' promote_has "--release=$RELEASE"
check 'promote: unique prod rollout ID' promote_has "--rollout-id=$PROD_ROLLOUT"
check 'promote: reads the newest dev rollout' called '--filter=targetId=chidock-dev'
check 'promote: waits for prod before promoting' waited_before 'releases promote'
check 'promote: waits for its rollout' called "deploy rollouts describe $PROD_ROLLOUT"
check 'promote: never creates a release' not_called 'releases create'
check 'promote: never reads or pushes images' not_called 'artifacts'
check 'promote: never reads configuration' not_called 'storage'
check 'promote: no new parameters' promote_lacks 'deploy-parameters'

for state in FAILED IN_PROGRESS CANCELLED; do
  new_state "promote-dev-$state" release=present "newest-chidock-dev=$state"
  run_promote
  check "promote rejects a $state dev rollout" rejects 'dev rollout'
  check "promote creates no prod rollout after a $state dev rollout" mutation_free
done
new_state promote-no-dev release=present
run_promote
check 'promote rejects a release never deployed to dev' rejects 'dev rollout'
check 'promote creates nothing without a dev rollout' mutation_free
new_state promote-missing
run_promote
check 'promote rejects a commit without a release' rejects 'no release'
check 'promote creates nothing without a release' mutation_free
new_state promote-denied release=denied
run_promote
check 'promote fails on authorization errors' rejects 'could not read release'
check 'promote denied: creates nothing' mutation_free
for tag in v1.2 1.2.3 v1.2.3-rc1 'v1.2.3 ' V1.2.3 ''; do
  new_state promote-bad-tag
  run_promote TAG_NAME="$tag"
  check "promote rejects tag '$tag'" rejects 'tag'
  check "promote makes no gcloud call for tag '$tag'" no_gcloud_calls
done
new_state promote-bad-sha
run_promote COMMIT_SHA=0123456
check 'promote rejects a malformed SHA' rejects 'commit SHA'
check 'promote makes no gcloud call for a malformed SHA' no_gcloud_calls
new_state promote-prod-failed release=present newest-chidock-dev=SUCCEEDED states=FAILED
run_promote
check 'promote fails when the prod rollout fails' rejects 'FAILED'

echo '# pack'
BUILDER_IMAGE="gcr.io/buildpacks/builder:google-24@sha256:$(printf 'c%.0s' {1..64})"
API_ENTRY='env NODE_ENV=production APP_VERSION=0123 node services/api/dist/server.js'
REFRESH_ENTRY='env NODE_ENV=production node services/refresh-job/dist/main.js'

# $2 and $3 are the planned BUILD_API and BUILD_REFRESH_JOB flags.
pack_state() {
  new_state "$1"
  mkdir -p "$STATE/build-context/bin"
  cp "$STUBS/pack" "$STATE/build-context/bin/pack"
  printf 'RELEASE=%s\nRELEASE_EXISTS=false\nBUILD_API=%s\nBUILD_REFRESH_JOB=%s\n' "$RELEASE" "$2" "$3" \
    >"$STATE/workspace/release.env"
}

run_pack() {
  base_env
  run_capture "$STATE" env -i "${BASE_ENV[@]}" BUILD_CONTEXT="$STATE/build-context" BUILDER="$BUILDER_IMAGE" \
    CURL_BIN="$STUBS/curl" PACK_TARBALL="$PACK_TARBALL" "$@"
}

packed() { [ -s "$STATE/pack-args" ]; }
not_packed() { [ ! -e "$STATE/pack-args" ]; }
pack_has() { grep -qxF -- "$1" "$STATE/pack-args"; }
# Some occurrence of flag $1 is immediately followed by value $2.
pack_pair() { awk -v flag="$1" -v value="$2" 'prev == flag && $0 == value { found = 1 } { prev = $0 } END { exit !found }' "$STATE/pack-args"; }

pack_state pack-api true false
run_pack bash "$DEPLOY_SCRIPTS/pack.sh" build api "$API_ENTRY"
check 'pack api: exits 0' succeeded
check 'pack api: logs in to the registry first' called 'auth configure-docker us-central1-docker.pkg.dev'
check 'pack api: builds the commit tag' pack_pair build "$REGISTRY/api:$SHA"
check 'pack api: builds only the staged context' pack_pair --path "$STATE/build-context/staged"
check 'pack api: uses the pinned builder' pack_pair --builder "$BUILDER_IMAGE"
check 'pack api: builds amd64' pack_pair --platform linux/amd64
check 'pack api: publishes to the registry' pack_has --publish
check 'pack api: sets the entrypoint' pack_pair --env "GOOGLE_ENTRYPOINT=$API_ENTRY"
check 'pack api: pins the Node major' pack_pair --env GOOGLE_NODEJS_VERSION=24.x.x

pack_state pack-refresh-skip true false
run_pack bash "$DEPLOY_SCRIPTS/pack.sh" build refresh-job "$REFRESH_ENTRY"
check 'pack skip: exits 0' succeeded
check 'pack skip: reads the refresh-job flag' stdout_has 'Reusing the existing refresh-job image'
check 'pack skip: never overwrites an existing tag' not_packed
check 'pack skip: makes no gcloud call' no_gcloud_calls

pack_state pack-refresh true true
run_pack bash "$DEPLOY_SCRIPTS/pack.sh" build refresh-job "$REFRESH_ENTRY"
check 'pack refresh-job: builds its commit tag' pack_pair build "$REGISTRY/refresh-job:$SHA"
check 'pack refresh-job: sets its entrypoint' pack_pair --env "GOOGLE_ENTRYPOINT=$REFRESH_ENTRY"

pack_state pack-no-plan true true
rm "$STATE/workspace/release.env"
run_pack bash "$DEPLOY_SCRIPTS/pack.sh" build api "$API_ENTRY"
check 'pack rejects a build without a plan' rejects 'release.sh plan'
check 'pack builds nothing without a plan' not_packed

pack_state pack-unknown true true
run_pack bash "$DEPLOY_SCRIPTS/pack.sh" build worker "$API_ENTRY"
check 'pack rejects an unknown image' rejects 'image must be api or refresh-job'
check 'pack builds nothing for an unknown image' not_packed

new_state pack-install
run_pack PACK_VERSION=0.40.10 PACK_SHA256="$PACK_TARBALL_SHA" bash "$DEPLOY_SCRIPTS/pack.sh" install
check 'pack install: exits 0' succeeded
check 'pack install: downloads the pinned release' \
  called 'https://github.com/buildpacks/pack/releases/download/v0.40.10/pack-v0.40.10-linux.tgz'
check 'pack install: installs into the build context' test -x "$STATE/build-context/bin/pack"
check 'pack install: runs the installed pack' stdout_has 'pack 0.40.10'

new_state pack-install-bad
run_pack PACK_VERSION=0.40.10 PACK_SHA256="$(printf '0%.0s' {1..64})" bash "$DEPLOY_SCRIPTS/pack.sh" install
check 'pack install rejects a checksum mismatch' rejects 'checksum'
check 'pack install leaves no binary after a mismatch' test ! -e "$STATE/build-context/bin/pack"

new_state pack-install-unpinned
run_pack PACK_VERSION=0.40.10 bash "$DEPLOY_SCRIPTS/pack.sh" install
check 'pack install requires a checksum' rejects 'PACK_SHA256'
check 'pack install downloads nothing without a checksum' no_gcloud_calls

finish cloud-release
