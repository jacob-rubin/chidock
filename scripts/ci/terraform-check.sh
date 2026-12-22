#!/bin/sh
# A previous init can leave a live backend in the checkout even with -backend=false.
set -eu
cd "$(dirname "$0")/../.."
unset TF_DATA_DIR
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
trap 'exit 1' HUP INT TERM
rsync -a --exclude='.terraform' --exclude='*.tfvars*' --exclude='*.tfstate*' \
  --exclude='*override.tf*' terraform "$scratch/"
cd "$scratch"

# Reuse verified provider downloads across the roots in this run.
export TF_PLUGIN_CACHE_DIR="$PWD/providers"
mkdir "$TF_PLUGIN_CACHE_DIR"
terraform fmt -check -recursive terraform
python3 terraform/tests/test_style.py
for root in terraform/bootstrap terraform/ops terraform/dev terraform/prod terraform/github terraform/modules/*; do
  [ -f "$root/main.tf" ] || continue
  echo "Checking $root"
  terraform -chdir="$root" init -backend=false -input=false >/dev/null
  # Root validation supplies the provider aliases required by child modules.
  case "$root" in
    terraform/modules/*) ;;
    *) terraform -chdir="$root" validate ;;
  esac
  terraform -chdir="$root" test
done
python3 terraform/tests/test_roots.py
