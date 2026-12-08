#!/usr/bin/env bash
# Cloud Run steps for deploy-dev.yml and promote-prod.yml. Needs GCP_PROJECT_ID, GCP_REGION, and
# AR_REPO. Stdout carries only name=value lines for $GITHUB_OUTPUT; gcloud progress goes to stderr.
#   deploy.sh previous                 prints previous_api_revision= and previous_refresh_image=
#   deploy.sh candidate <api-image>    deploys a no-traffic revision tagged candidate; prints candidate_url=
#   deploy.sh refresh <refresh-image>  points the refresh job at the image and runs it to completion
#   deploy.sh promote                  sends all traffic to the latest revision and drops the tag
set -euo pipefail

GCLOUD_BIN="${GCLOUD_BIN:-gcloud}"
readonly SERVICE=chidock-api
readonly JOB=station-refresh
readonly TAG=candidate

die() {
  printf 'deploy: error: %s\n' "$1" >&2
  exit "${2:-1}"
}

usage() {
  die 'usage: deploy.sh previous | candidate <api-image> | refresh <refresh-image> | promote' 2
}

# Succeeds when $1 is "$AR_REPO/$2@sha256:<64 hex>".
require_digest_ref() {
  local ref=$1 prefix="$AR_REPO/$2"
  [[ $ref == "$prefix@sha256:"* && ${ref#"$prefix@sha256:"} =~ ^[0-9a-f]{64}$ ]] ||
    die "$2 image must be a digest reference in AR_REPO"
}

describe_service() {
  "$GCLOUD_BIN" run services describe "$SERVICE" "${scope[@]}" --format=json ||
    die "could not read $SERVICE"
}

previous() {
  local service revision image
  service="$(describe_service)"
  # One revision normally serves everything; a split left by a manual change is kept whole.
  revision="$(jq -r '[.status.traffic[]? | select((.percent // 0) > 0)]
    | if length == 1 and .[0].percent == 100 then .[0].revisionName
      else map("\(.revisionName)=\(.percent)") | join(",") end' <<<"$service")"
  image="$("$GCLOUD_BIN" run jobs describe "$JOB" "${scope[@]}" \
    '--format=value(spec.template.spec.template.spec.containers[0].image)')" ||
    die "could not read $JOB"
  printf 'previous_api_revision=%s\nprevious_refresh_image=%s\n' "$revision" "$image"
}

candidate() {
  local image=$1 url
  require_digest_ref "$image" api
  "$GCLOUD_BIN" run deploy "$SERVICE" "--image=$image" --no-traffic "--tag=$TAG" "${scope[@]}" \
    --quiet >&2
  url="$(describe_service | jq -r --arg tag "$TAG" '[.status.traffic[]? | select(.tag == $tag) | .url] | .[0] // ""')"
  [[ $url =~ ^https://[^[:space:]]+$ ]] || die "$SERVICE has no $TAG URL"
  printf 'candidate_url=%s\n' "$url"
}

refresh() {
  local image=$1
  require_digest_ref "$image" refresh-job
  "$GCLOUD_BIN" run jobs update "$JOB" "--image=$image" "${scope[@]}" --quiet >&2
  "$GCLOUD_BIN" run jobs execute "$JOB" "${scope[@]}" --wait --quiet >&2
}

promote() {
  # --to-latest also releases a revision pinned by an earlier rollback.
  "$GCLOUD_BIN" run services update-traffic "$SERVICE" --to-latest "${scope[@]}" --quiet >&2
  "$GCLOUD_BIN" run services update-traffic "$SERVICE" "--remove-tags=$TAG" "${scope[@]}" --quiet >&2
}

command=${1:-}
[ "$#" -gt 0 ] && shift
case "$command:$#" in
  previous:0 | candidate:1 | refresh:1 | promote:0) ;;
  *) usage ;;
esac
for name in GCP_PROJECT_ID GCP_REGION AR_REPO; do
  [ -n "${!name:-}" ] || die "$name is required"
done
scope=("--region=$GCP_REGION" "--project=$GCP_PROJECT_ID")
"$command" "$@"
