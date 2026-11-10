#!/usr/bin/env bash
# Run manually after preparing each root's terraform.tfvars. With no argument, applies ops, then dev,
# then prod; environments read ops outputs, so ops goes first.
set -euo pipefail

usage() {
  printf 'usage: %s [ops|dev|prod]\n' "${0##*/}" >&2
  exit 2
}

[ "$#" -le 1 ] || usage
roots=(ops dev prod)
if [ "$#" -eq 1 ]; then
  case "$1" in
    ops|dev|prod) roots=("$1") ;;
    *) usage ;;
  esac
fi

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
for root in "${roots[@]}"; do
  root_dir="$repo_root/terraform/$root"
  if [ ! -f "$root_dir/terraform.tfvars" ]; then
    printf 'Missing %s/terraform.tfvars; copy and edit terraform.tfvars.example first.\n' "$root_dir" >&2
    exit 1
  fi
done

for root in "${roots[@]}"; do
  root_dir="$repo_root/terraform/$root"
  printf 'Applying %s\n' "$root"
  terraform -chdir="$root_dir" init
  terraform -chdir="$root_dir" apply -auto-approve
done
