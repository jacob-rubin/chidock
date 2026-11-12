# Shared Cloud Deploy control flow for release.sh and promote.sh. Source it; do not run it.
# Cloud Build passes inputs as environment variables from Terraform-managed trigger substitutions.

GCLOUD_BIN="${GCLOUD_BIN:-gcloud}"
POLL_SECONDS="${DEPLOY_POLL_SECONDS:-15}"
# 140 polls of 15 seconds is the 35-minute wait budget; the finish and promote steps time out at 35 minutes.
MAX_POLLS="${DEPLOY_MAX_POLLS:-140}"
readonly DEV_TARGET=chidock-dev
readonly PROD_TARGET=chidock-prod
# Rollouts in these states still hold the target; a new rollout must wait for them.
readonly ACTIVE_STATES=' PENDING IN_PROGRESS CANCELLING HALTED '
readonly WAITING_STATES=' PENDING_RELEASE PENDING IN_PROGRESS '

die() {
  printf '%s: error: %s\n' "${0##*/}" "$1" >&2
  exit 1
}

require() {
  local name
  for name in "$@"; do
    [ -n "${!name:-}" ] || die "$name is required"
  done
}

require_sha() {
  [[ $COMMIT_SHA =~ ^[0-9a-f]{40}$ ]] || die 'commit SHA must be 40 lowercase hex characters'
}

scope() {
  printf '%s\n' "--delivery-pipeline=$PIPELINE" "--region=$REGION" "--project=$PROJECT_ID"
}

# Rollout IDs combine the commit and build so every rerun gets a fresh, valid ID.
rollout_id() {
  printf '%s-%s-%s\n' "$1" "${COMMIT_SHA:0:12}" "${BUILD_ID:0:8}"
}

# Prints "present" or "missing" for one release. Any other failure, such as missing permission,
# stops the build before it can mutate anything.
release_status() {
  local err status=0
  err="$(mktemp)"
  "$GCLOUD_BIN" deploy releases describe "$1" $(scope) '--format=value(name)' >/dev/null 2>"$err" ||
    status=$?
  if [ "$status" -eq 0 ]; then
    echo present
  elif grep -qE 'NOT_FOUND|not found' "$err"; then
    echo missing
  else
    rm -f "$err"
    die "could not read release $1 (authorization or Cloud Deploy error)"
  fi
  rm -f "$err"
}

# Prints the digest of one commit-tagged image, or "missing".
image_digest() {
  local ref="$REGISTRY/$1:$COMMIT_SHA" err digest status=0
  err="$(mktemp)"
  digest="$("$GCLOUD_BIN" artifacts docker images describe "$ref" \
    '--format=value(image_summary.digest)' 2>"$err")" || status=$?
  if [ "$status" -ne 0 ] && ! grep -qE 'NOT_FOUND|not found' "$err"; then
    rm -f "$err"
    die "could not read $1:$COMMIT_SHA (authorization or registry error)"
  fi
  rm -f "$err"
  if [ "$status" -ne 0 ]; then echo missing; else printf '%s\n' "$digest"; fi
}

# Waits until no rollout on the target is active. Recent releases are enough: a rollout can only
# be active for a release created within the build's wait budget.
wait_for_quiet_target() {
  local target=$1 poll releases release states state busy
  for ((poll = 1; poll <= MAX_POLLS; poll++)); do
    busy=false
    releases="$("$GCLOUD_BIN" deploy releases list $(scope) '--sort-by=~createTime' '--limit=10' \
      '--format=value(name.basename())')" || die 'could not list releases'
    for release in $releases; do
      states="$("$GCLOUD_BIN" deploy rollouts list "--release=$release" $(scope) \
        "--filter=targetId=$target" '--format=value(state)')" ||
        die "could not list rollouts for $target"
      for state in $states; do
        case "$ACTIVE_STATES" in *" $state "*) busy=true ;; esac
      done
    done
    [ "$busy" = true ] || return 0
    echo "Waiting for an active rollout on $target to finish"
    sleep "$POLL_SECONDS"
  done
  die "a rollout on $target is still active; retry this build after it finishes"
}

# Waits for one rollout to succeed; any terminal state other than SUCCEEDED fails the build.
wait_for_rollout() {
  local release=$1 rollout=$2 poll state
  for ((poll = 1; poll <= MAX_POLLS; poll++)); do
    state="$("$GCLOUD_BIN" deploy rollouts describe "$rollout" "--release=$release" $(scope) \
      '--format=value(state)')" || die "could not read rollout $rollout"
    if [ "$state" = SUCCEEDED ]; then
      echo "Rollout $rollout succeeded"
      return 0
    fi
    case "$WAITING_STATES" in
      *" $state "*) sleep "$POLL_SECONDS" ;;
      *) die "rollout $rollout ended in state ${state:-UNKNOWN}" ;;
    esac
  done
  die "timed out waiting for rollout $rollout"
}

# Creates a rollout of an existing release; reruns use this instead of a new release.
promote_to() {
  local release=$1 target=$2 rollout=$3
  wait_for_quiet_target "$target"
  "$GCLOUD_BIN" deploy releases promote "--release=$release" $(scope) "--to-target=$target" \
    "--rollout-id=$rollout" --quiet ||
    die "could not create rollout $rollout; retry this build"
  wait_for_rollout "$release" "$rollout"
}
