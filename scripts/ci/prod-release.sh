#!/usr/bin/env bash
# Records and restores the versions serving production, and checks the new refresh service's data.
set -euo pipefail

FRESH_DATA_TIMEOUT_SECONDS=300
# Refresh requests can run for 50 seconds, so older data may come from the previous version.
OLD_REQUEST_SECONDS=60
RETRY_SECONDS=15

usage() {
  printf 'usage: %s <record <service>|wait-for-fresh-data|restore>\n' "${0##*/}" >&2
  exit 2
}

record() {
  local service="$1" traffic
  # Reads status.traffic because the newest ready revision can be a failed candidate.
  traffic="$(gcloud run services describe "$service" --format=json |
    jq -er '[.status.traffic[] | select((.percent // 0) > 0) | "\(.revisionName)=\(.percent)"]
      | select(length > 0) | join(",")')"
  mkdir -p "$state_dir"
  printf '%s\n' "$traffic" >"$state_dir/$service"
  printf '%s is serving %s\n' "$service" "$traffic"
}

wait_for_fresh_data() {
  local cutover elapsed
  cutover="$(date +%s)"
  sleep "$((OLD_REQUEST_SECONDS + RETRY_SECONDS))"
  while true; do
    elapsed="$(($(date +%s) - cutover))"
    if SMOKE_MAX_SNAPSHOT_AGE_SECONDS="$((elapsed - OLD_REQUEST_SECONDS))" pnpm --filter @chidock/api smoke; then
      printf 'The new refresh service saved fresh station data.\n'
      return
    fi
    elapsed="$(($(date +%s) - cutover))"
    if [ "$((elapsed + RETRY_SECONDS))" -gt "$FRESH_DATA_TIMEOUT_SECONDS" ]; then
      printf '::error::No fresh station data from the new refresh service within %s seconds.\n' "$FRESH_DATA_TIMEOUT_SECONDS" >&2
      return 1
    fi
    printf 'Waiting for fresh station data (%ss elapsed).\n' "$elapsed"
    sleep "$RETRY_SECONDS"
  done
}

update_traffic() {
  local attempt
  for attempt in 1 2 3; do
    if gcloud run services update-traffic "$@" --quiet; then return; fi
    if [ "$attempt" -lt 3 ]; then sleep 5; fi
  done
  return 1
}

restore() {
  local service traffic status=0
  for service in chidock-refresh chidock-api; do
    if [ ! -s "$state_dir/$service" ]; then
      printf '%s was not changed.\n' "$service"
      continue
    fi
    traffic="$(cat "$state_dir/$service")"
    if update_traffic "$service" --to-revisions="$traffic"; then
      printf '::notice::Restored %s to %s.\n' "$service" "$traffic"
    else
      printf '::error::Could not restore %s to %s. Restore it by hand; see Rollback in terraform/README.md.\n' "$service" "$traffic" >&2
      status=1
    fi
  done
  if [ -s "$state_dir/chidock-api" ]; then
    update_traffic chidock-api --remove-tags=candidate || status=1
  fi
  return "$status"
}

case "${1:-}" in
  record) [ "$#" -eq 2 ] || usage ;;
  wait-for-fresh-data | restore) [ "$#" -eq 1 ] || usage ;;
  *) usage ;;
esac

state_dir="${RUNNER_TEMP:?}/serving-traffic"

case "$1" in
  record) record "$2" ;;
  wait-for-fresh-data) wait_for_fresh_data ;;
  restore) restore ;;
esac
