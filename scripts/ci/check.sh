#!/usr/bin/env bash
# Credential-free pull-request checks. The pr-checks workflow installs the tools.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

pnpm install --frozen-lockfile
node --test scripts/ci/workflow.test.mjs
pnpm docs:check
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
bash scripts/ci/test-deployed-e2e.sh
bash scripts/ci/test-deploy-dev.sh
bash scripts/ci/test-deploy-triggers.sh
bash terraform/scripts/test-apply.sh
bash terraform/scripts/test-verify-env.sh
