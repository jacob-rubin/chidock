#!/bin/sh
# Credential-free Terraform checks: formatting and validation without a backend, state, or plan.
set -eu

cd "$(dirname "$0")/../.."

if [ ! -d infra ] || [ -z "$(find infra -name '*.tf' ! -path '*/.terraform/*' -print | head -n 1)" ]; then
  echo 'no terraform roots'
  exit 0
fi

terraform fmt -check -recursive infra

for root in infra/bootstrap infra/ops infra/envs/dev infra/envs/prod; do
  if [ -d "$root" ] && [ -n "$(find "$root" -maxdepth 1 -name '*.tf' -print | head -n 1)" ]; then
    echo "validating $root"
    terraform -chdir="$root" init -backend=false -input=false
    terraform -chdir="$root" validate
  fi
done
