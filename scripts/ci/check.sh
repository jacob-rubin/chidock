#!/usr/bin/env bash
# Credential-free pull-request checks. The pr-checks workflow installs the tools.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
bash scripts/ci/test-deployed-e2e.sh
bash scripts/ci/test-release-record.sh
bash scripts/ci/test-refresh-gate.sh
bash terraform/scripts/test-apply.sh
bash terraform/scripts/test-verify-env.sh
