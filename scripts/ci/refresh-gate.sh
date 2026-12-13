#!/usr/bin/env bash
# Waits for Cloud Scheduler to finish a successful run of REFRESH_IMAGE that started at or
# after REFRESH_UPDATED_AT. Prints that execution's start time. Does not start the job.
set -euo pipefail

: "${REFRESH_IMAGE:?}"
: "${REFRESH_UPDATED_AT:?}"

JOB_NAME=${JOB_NAME:-station-refresh}
INTERVAL=${CHIDOCK_GATE_INTERVAL_SECONDS:-15}
ATTEMPTS=${CHIDOCK_GATE_ATTEMPTS:-48}

if [[ $REFRESH_IMAGE == *@sha256:* ]]; then
  DIGEST=${REFRESH_IMAGE##*@}
else
  DIGEST=$(gcloud artifacts docker images describe "$REFRESH_IMAGE" --format='value(image_summary.digest)')
fi

# Prints the latest matching start time, or nothing. Accepts the Cloud Run v2 shape and the
# nested execution shape. Times compare as instants, so fractional seconds still order.
pick_start() {
  jq -r --arg image "$REFRESH_IMAGE" --arg digest "$DIGEST" --arg since "$REFRESH_UPDATED_AT" '
    def as_number: if type == "number" then . else tonumber end;
    def epoch: if . == null or . == "" then empty else sub("\\.[0-9]+"; "") | fromdateiso8601 end;
    def image_of:
      .template.containers[0].image
      // .spec.template.spec.containers[0].image
      // "";
    def start_of: .startTime // .status.startTime // "";
    def succeeded:
      ((.succeededCount // .status.succeededCount // 0) | as_number) >= 1
      and ((.failedCount // .status.failedCount // 0) | as_number) == 0;
    [ .[]
      | select(succeeded)
      | select(image_of == $image or ($digest != "" and (image_of | endswith("@" + $digest))))
      | select((start_of | epoch) >= ($since | epoch))
      | {start: start_of, at: (start_of | epoch)}
    ]
    | sort_by(.at)
    | last
    | .start // empty
  '
}

attempt=1
while [ "$attempt" -le "$ATTEMPTS" ]; do
  executions=$(gcloud run jobs executions list --job="$JOB_NAME" --format=json)
  start=$(printf '%s' "$executions" | pick_start)
  if [ -n "$start" ]; then
    printf '%s\n' "$start"
    exit 0
  fi
  if [ "$attempt" -lt "$ATTEMPTS" ]; then
    sleep "$INTERVAL"
  fi
  attempt=$((attempt + 1))
done

echo 'refresh gate: no successful scheduled execution of the new image' >&2
exit 1
