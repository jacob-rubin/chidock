#!/usr/bin/env bash
# Credential-free pull-request checks. The pr-checks workflow installs the tools.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

if [[ ${1:-} != --local ]]; then
  pnpm install --frozen-lockfile
fi
node --test scripts/ci/tools.test.mjs
node --test scripts/ci/workflow.test.mjs
node --test .codex/hooks/run-notes.test.mjs
node --test scripts/ci/sim.test.mjs
pnpm docs:check
pnpm lint
pnpm typecheck
pnpm test
if [[ ${1:-} == --local ]]; then
  pnpm db:test
else
  pnpm test:integration
fi
bash scripts/ci/test-deployed-e2e.sh
bash scripts/ci/test-deploy-dev.sh
bash scripts/ci/test-deploy-triggers.sh
bash scripts/ci/test-ios-app-cache.sh
bash terraform/scripts/test-apply.sh
bash terraform/scripts/test-verify-env.sh
