#!/usr/bin/env bash
# Credential-free checks for deploy/scripts/release.sh and promote.sh. A stub gcloud replays
# Artifact Registry and Cloud Deploy responses from a state directory; nothing contacts Google Cloud.
set -euo pipefail

SCRIPT_DIR="${BASH_SOURCE[0]%/*}"
SCRIPT_DIR="$(cd "$SCRIPT_DIR" && pwd)"
DEPLOY_SCRIPTS="$(cd "$SCRIPT_DIR/../../deploy/scripts" && pwd)"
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
  'storage cp '*)
    [ "$(mode storage ok)" = ok ] || { echo 'ERROR: 403 denied' >&2; exit 1; }
    dest="${!#}"
    for arg in "$@"; do
      case "$arg" in gs://*) echo "config from $arg" >"$dest/${arg##*/}" ;; esac
    done ;;
  'deploy releases create')
    [ "$(mode create ok)" = ok ] || { echo 'ERROR: ALREADY_EXISTS' >&2; exit 1; } ;;
  'deploy releases list')
    mode releases chidock-older ;;
  'deploy releases promote')
    [ "$(mode promote ok)" = ok ] || { echo 'ERROR: FAILED_PRECONDITION' >&2; exit 1; } ;;
  'deploy rollouts list')
    format="$(arg_value format "$@")"
    target="$(arg_value filter "$@")"
    target="${target#targetId=}"
    [ "$(mode rollouts-list ok)" = ok ] || { echo 'ERROR: PERMISSION_DENIED' >&2; exit 1; }
    if [ "$format" = 'value(name)' ]; then
      mode created-rollout "projects/p/locations/us-central1/deliveryPipelines/chidock/releases/r/rollouts/initial-rollout"
    elif [ -n "$(arg_value limit "$@")" ]; then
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

# Fresh state per scenario: $1 names it; later args are "key=value" stub modes.
new_state() {
  STATE="$WORK/state-$1"
  rm -rf "$STATE"
  mkdir -p "$STATE/workspace/deploy"
  touch "$STATE/calls"
  shift
  local pair
  for pair in "$@"; do printf '%s\n' "${pair#*=}" >"$STATE/${pair%%=*}"; done
}

base_env() {
  BASE_ENV=(PATH="$PATH" STATE="$STATE" GCLOUD_BIN="$STUBS/gcloud" DEPLOY_POLL_SECONDS=0
    DEPLOY_MAX_POLLS=3 PROJECT_ID=chidock-ops-1a2b REGION=us-central1 PIPELINE=chidock
    REGISTRY="$REGISTRY" RELEASE_ENV="$STATE/workspace/release.env"
    DEPLOY_DIR="$STATE/workspace/deploy" COMMIT_SHA="$SHA" BUILD_ID="$BUILD")
}

run_release() {
  local step=$1
  shift
  base_env
  run_capture "$STATE" env -i "${BASE_ENV[@]}" CONFIG_BUCKET=chidock-deploy-config-ops \
    SOURCE_BUCKET=chidock-deploy-source-ops SKAFFOLD_VERSION=2.16.1 "$@" \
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
config_downloaded() {
  [ -f "$STATE/workspace/deploy/skaffold.yaml" ] && [ -f "$STATE/workspace/deploy/api-service.yaml" ]
}
no_config() { [ -z "$(ls -A "$STATE/workspace/deploy")" ]; }
create_has() { grep -F 'deploy releases create' "$STATE/calls" | tr ' ' '\n' | grep -qxF -- "$1"; }
promote_has() { grep -F 'deploy releases promote' "$STATE/calls" | tr ' ' '\n' | grep -qxF -- "$1"; }
promote_lacks() {
  grep -qF 'deploy releases promote' "$STATE/calls" &&
    ! grep -F 'deploy releases promote' "$STATE/calls" | grep -qF -- "$1"
}
mutation_free() { not_called 'releases create' && not_called 'releases promote'; }
quiescence_lines() { grep -nF -- '--filter=targetId=' "$STATE/calls" | grep -vF -- '--limit' || true; }
# The last quiescence check must precede the mutation it guards.
waited_before() {
  local last_list mutation
  last_list="$(quiescence_lines | tail -n 1 | cut -d: -f1)"
  mutation="$(grep -nF -- "$1" "$STATE/calls" | head -n 1 | cut -d: -f1)"
  [ -n "$last_list" ] && [ -n "$mutation" ] && [ "$last_list" -lt "$mutation" ]
}
quiescence_count_at_least() { [ "$(quiescence_lines | wc -l)" -ge "$1" ]; }
stdout_has() { grep -qF -- "$1" "$RUN_OUT"; }
release_env_for() {
  printf 'RELEASE=%s\nRELEASE_EXISTS=%s\nBUILD_API=false\nBUILD_REFRESH_JOB=false\n' "$RELEASE" "$1" \
    >"$STATE/workspace/release.env"
}

echo '# plan: new release'
new_state plan-new releases=chidock-older
run_release plan
check 'plan new: exits 0' succeeded
check 'plan new: release name' env_is "RELEASE=$RELEASE"
check 'plan new: release does not exist' env_is RELEASE_EXISTS=false
check 'plan new: builds missing api' env_is BUILD_API=true
check 'plan new: builds missing refresh job' env_is BUILD_REFRESH_JOB=true
check 'plan new: checks the commit-tagged api image' called "artifacts docker images describe $REGISTRY/api:$SHA"
check 'plan new: downloads the release configuration' config_downloaded
check 'plan new: reads only the config bucket' called 'gs://chidock-deploy-config-ops/skaffold.yaml'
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
check 'plan existing: downloads no configuration' no_config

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
new_state plan-no-config
run_release plan CONFIG_BUCKET=
check 'plan rejects a missing config bucket' rejects 'CONFIG_BUCKET'
check 'plan makes no gcloud call without a config bucket' no_gcloud_calls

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
check 'finish new: uploads only the downloaded config' create_has "--source=$STATE/workspace/deploy"
check 'finish new: uses the downloaded skaffold file' \
  create_has "--skaffold-file=$STATE/workspace/deploy/skaffold.yaml"
check 'finish new: pins the skaffold version' create_has '--skaffold-version=2.16.1'
check 'finish new: targets the pipeline' create_has '--delivery-pipeline=chidock'
check 'finish new: waits for dev before creating' waited_before 'releases create'
check 'finish new: waits for the rollout' called 'deploy rollouts describe initial-rollout'
check 'finish new: reports both digests' stdout_has "$REFRESH_REF"
check 'finish new: no promote call' not_called 'releases promote'

finish_new_state finish-no-source
run_release finish SOURCE_BUCKET=
check 'finish rejects a missing source bucket' rejects 'SOURCE_BUCKET'
check 'finish creates nothing without a source bucket' mutation_free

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
check 'finish busy: still creates after waiting' waited_before 'releases create'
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

finish cloud-release
