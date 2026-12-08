#!/usr/bin/env bash
# Credential-free pull-request checks. The pr-checks workflow installs the tools.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
bash scripts/ci/test-build-context.sh
bash scripts/ci/test-pack.sh
bash scripts/ci/test-promotion.sh
bash scripts/ci/test-deploy.sh
bash scripts/ci/test-cloud-release.sh
bash scripts/ci/test-terraform-apply.sh
bash terraform/scripts/test-verify-env.sh
