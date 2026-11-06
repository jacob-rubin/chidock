#!/usr/bin/env bash
# Deploys one image pair to Cloud Run, runs the station refresh job, and reads the API URL.
# Usage: deploy.sh <api-image> <refresh-image>
# Needs GCP_REGION, GCP_PROJECT_ID, and COMMIT_SHA. Writes api_url to $GITHUB_OUTPUT and an image
# summary to $GITHUB_STEP_SUMMARY.
set -euo pipefail

GCLOUD_BIN="${GCLOUD_BIN:-gcloud}"

[ "$#" -eq 2 ] || { echo 'usage: deploy.sh <api-image> <refresh-image>' >&2; exit 2; }
api_image=$1
refresh_image=$2
scope=(--region="$GCP_REGION" --project="$GCP_PROJECT_ID")

{
  echo '### Images'
  echo
  echo "- Commit: \`$COMMIT_SHA\`"
  echo "- API: \`$api_image\`"
  echo "- Refresh job: \`$refresh_image\`"
} >>"${GITHUB_STEP_SUMMARY:-/dev/null}"

"$GCLOUD_BIN" run deploy chidock-api --image="$api_image" "${scope[@]}" --quiet
"$GCLOUD_BIN" run jobs update station-refresh --image="$refresh_image" "${scope[@]}" --quiet
"$GCLOUD_BIN" run jobs execute station-refresh "${scope[@]}" --wait --quiet

api_url="$("$GCLOUD_BIN" run services describe chidock-api "${scope[@]}" --format='value(status.url)')"
[ -n "$api_url" ] || { echo '::error::chidock-api has no URL' >&2; exit 1; }
echo "api_url=$api_url" >>"${GITHUB_OUTPUT:-/dev/null}"
