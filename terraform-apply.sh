#!/usr/bin/env bash
# Run manually after preparing the environment's terraform.tfvars.
set -euo pipefail

usage() {
  printf 'usage: %s [dev|prod]\n' "${0##*/}" >&2
  exit 2
}

[ "$#" -le 1 ] || usage
environments=(dev prod)
if [ "$#" -eq 1 ]; then
  case "$1" in
    dev|prod) environments=("$1") ;;
    *) usage ;;
  esac
fi

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
for target_env in "${environments[@]}"; do
  environment_root="$repo_root/terraform/envs/$target_env"
  if [ ! -f "$environment_root/terraform.tfvars" ]; then
    printf 'Missing %s/terraform.tfvars; copy and edit terraform.tfvars.example first.\n' "$environment_root" >&2
    exit 1
  fi
done

for target_env in "${environments[@]}"; do
  environment_root="$repo_root/terraform/envs/$target_env"
  printf 'Applying %s\n' "$target_env"
  terraform -chdir="$environment_root" init
  terraform -chdir="$environment_root" apply -auto-approve
done
