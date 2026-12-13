#!/bin/sh
# Credential-free Terraform checks: formatting and validation without a backend, state, or plan.
set -eu

cd "$(dirname "$0")/../.."

if [ ! -d terraform ] || [ -z "$(find terraform -name '*.tf' ! -path '*/.terraform/*' -print | head -n 1)" ]; then
  echo 'no terraform roots'
  exit 0
fi

terraform fmt -check -recursive terraform

for root in terraform/bootstrap terraform/ops terraform/dev terraform/prod terraform/github; do
  if [ -d "$root" ] && [ -n "$(find "$root" -maxdepth 1 -name '*.tf' -print | head -n 1)" ]; then
    echo "validating $root"
    terraform -chdir="$root" init -backend=false -input=false
    terraform -chdir="$root" validate
  fi
done

echo 'running terraform root checks'
python3 terraform/tests/test_roots.py
echo 'running terraform state-move checks'
python3 terraform/tests/test_state_moves.py
