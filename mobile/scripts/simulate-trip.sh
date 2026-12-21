#!/usr/bin/env bash
# Moves the booted simulator along "lat,lng" waypoints for trip mode walkthroughs.
# Usage: bash mobile/scripts/simulate-trip.sh <lat,lng> <lat,lng> [<lat,lng> ...]
# SIMULATE_SPEED sets metres per second (default 6, about cycling speed).
# Stop with: xcrun simctl location booted clear
# Prints nothing but errors, and never echoes or saves the waypoints.
set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo 'usage: simulate-trip.sh <lat,lng> <lat,lng> [<lat,lng> ...]' >&2
  exit 64
fi

speed="${SIMULATE_SPEED:-6}"
if ! [[ "$speed" =~ ^[0-9]+([.][0-9]+)?$ ]]; then
  echo 'SIMULATE_SPEED must be a number of metres per second, such as 6' >&2
  exit 64
fi

for waypoint in "$@"; do
  if ! [[ "$waypoint" =~ ^-?[0-9]+([.][0-9]+)?,-?[0-9]+([.][0-9]+)?$ ]]; then
    echo 'each waypoint must be "lat,lng", such as 41.8781,-87.6298' >&2
    exit 64
  fi
done

exec xcrun simctl location booted start --speed="$speed" "$@"
