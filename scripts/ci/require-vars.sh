#!/usr/bin/env bash
# Fails when any named environment variable is empty or unset.
# Usage: require-vars.sh NAME...
set -euo pipefail

missing=''
for name in "$@"; do
  [ -n "${!name:-}" ] || missing="$missing $name"
done
if [ -n "$missing" ]; then
  echo "::error::Empty configuration; set the matching GitHub Actions repository or environment variables:$missing" >&2
  exit 1
fi
