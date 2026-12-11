#!/usr/bin/env bash
# Run manually with your own credentials. With no argument, applies ops, dev, prod, then github:
# dev and prod read ops outputs, and the GitHub settings name resources the other roots create.
set -euo pipefail

usage() {
  printf 'usage: %s [ops|dev|prod|github]\n' "${0##*/}" >&2
  exit 2
}

[ "$#" -le 1 ] || usage
roots=(ops dev prod github)
if [ "$#" -eq 1 ]; then
  case "$1" in
    ops|dev|prod|github) roots=("$1") ;;
    *) usage ;;
  esac
fi

# Check every root's inputs before changing anything.
terraform_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
for root in "${roots[@]}"; do
  if [ "$root" = github ] && [ -z "${GITHUB_TOKEN:-}" ]; then
    if ! GITHUB_TOKEN="$(gh auth token)"; then
      printf 'Could not read a GitHub token with gh auth token. Run gh auth login first.\n' >&2
      exit 1
    fi
    if [ -z "$GITHUB_TOKEN" ]; then
      printf 'gh auth token returned an empty token. Run gh auth login first.\n' >&2
      exit 1
    fi
    export GITHUB_TOKEN
  elif [ "$root" != github ] && [ ! -f "$terraform_dir/$root/terraform.tfvars" ]; then
    printf 'Missing %s/%s/terraform.tfvars; copy and edit terraform.tfvars.example first.\n' "$terraform_dir" "$root" >&2
    exit 1
  fi
done

for root in "${roots[@]}"; do
  printf 'Applying %s\n' "$root"
  terraform -chdir="$terraform_dir/$root" init
  terraform -chdir="$terraform_dir/$root" apply -auto-approve
done
