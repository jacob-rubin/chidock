#!/usr/bin/env bash
# Credential-free checks ensuring backend and frontend deploy triggers stay isolated.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

node -e '
const fs = require("node:fs");
const assert = require("node:assert/strict");

const deployDev = fs.readFileSync(".github/workflows/deploy-dev.yml", "utf8");
assert.match(deployDev, /on:\s*\n\s+push:\s*\n\s+branches:\s*\[main\]/);
assert.doesNotMatch(deployDev, /^\s+workflow_dispatch:/m);

const pathsMatch = deployDev.match(/^\s+paths:\n((?:\s+-\s+[^\n]+\n)+)/m);
assert.ok(pathsMatch, "deploy-dev.yml must define on.push.paths");
const devPaths = [...pathsMatch[1].matchAll(/-\s+["\x27]?([^"\x27\n]+)["\x27]?/g)].map((m) => m[1]);

const expectedDevPaths = [
  "services/**",
  "packages/shared/**",
  "db/**",
  "e2e/**",
  "scripts/ci/**",
  "project.toml",
  "package.json",
  "tsconfig.base.json",
  ".github/workflows/deploy-dev.yml",
  ".github/workflows/promote-prod.yml",
  ".github/workflows/ci.yml",
];
for (const p of expectedDevPaths) {
  assert.ok(devPaths.includes(p), `deploy-dev.yml paths must include ${p}`);
}

const forbiddenDevPaths = ["mobile/**", "codemagic.yaml", "docs/**", "terraform/**", "pnpm-lock.yaml"];
for (const p of forbiddenDevPaths) {
  assert.ok(!devPaths.includes(p), `deploy-dev.yml paths must not include ${p}`);
}

const job = (workflow, id) => workflow.match(new RegExp(`^  ${id}:\\n((?:    .*\\n|\\n)+)`, "m"))?.[1] ?? "";
const group = (text) => text.match(/concurrency:\s*\n\s+group:\s*(\S+)/)?.[1];

const linkedProd = job(deployDev, "deploy-prod");
assert.match(linkedProd, /^    needs: deploy$/m, "prod must wait for dev to pass");
assert.match(linkedProd, /^    uses: \.\/\.github\/workflows\/promote-prod\.yml$/m);
assert.match(linkedProd, /^      id-token: write$/m);

const promoteProd = fs.readFileSync(".github/workflows/promote-prod.yml", "utf8");
const prodTriggers = promoteProd.match(/^on:\n((?:  .*\n)+)/m)?.[1];
assert.equal(prodTriggers, "  workflow_call:\n", "promote-prod.yml must run only from deploy-dev.yml");
assert.match(promoteProd, /API_IMAGE: .*\/api:\${{ github\.sha }}$/m);
assert.match(promoteProd, /REFRESH_IMAGE: .*\/refresh-job:\${{ github\.sha }}$/m);
assert.doesNotMatch(deployDev + promoteProd, /:verified/);
assert.ok(group(promoteProd), "promote-prod.yml must set a concurrency group");
assert.notEqual(group(promoteProd), group(job(deployDev, "deploy")), "a waiting prod job must not cancel a dev deployment");

const prodSteps = [
  "prod-release.sh record chidock-api",
  "gcloud run deploy chidock-api",
  "pnpm --filter @chidock/api smoke",
  "prod-release.sh record chidock-refresh",
  "gcloud run deploy chidock-refresh",
  "gcloud run services update-traffic chidock-refresh --to-latest",
  "prod-release.sh wait-for-fresh-data",
  "gcloud run services update-traffic chidock-api --to-latest",
  "prod-release.sh restore",
].map((step) => [step, promoteProd.indexOf(step)]);
for (const [index, [step, position]] of prodSteps.entries()) {
  assert.ok(position > (prodSteps[index - 1]?.[1] ?? -1), `promote-prod.yml must run in order: ${step}`);
}
assert.match(promoteProd, /if: failure\(\) \|\| cancelled\(\)\n\s+run: bash scripts\/ci\/prod-release\.sh restore/);

assert.ok(fs.existsSync("codemagic.yaml"), "codemagic.yaml must exist");
const codemagic = fs.readFileSync("codemagic.yaml", "utf8");
assert.match(codemagic, /^workflows:\s*\n\s+ios-testflight:/m);
assert.match(codemagic, /app_store_connect:\s*chidock_app_store_connect/);
assert.match(codemagic, /distribution_type:\s*app_store/);
assert.match(codemagic, /bundle_identifier:\s*com\.jacobrubin\.chidock/);
assert.match(codemagic, /APP_ENV:\s*production/);
assert.match(codemagic, /testFlightInternalTestingOnly/);
assert.match(codemagic, /submit_to_testflight:\s*false/);
assert.match(codemagic, /submit_to_app_store:\s*false/);

const cmIncludesMatch = codemagic.match(/changeset:\s*\n\s+includes:\n((?:\s+-\s+[^\n]+\n)+)/);
assert.ok(cmIncludesMatch, "codemagic.yaml must define when.changeset.includes");
const cmIncludes = [...cmIncludesMatch[1].matchAll(/-\s+["\x27]?([^"\x27\n]+)["\x27]?/g)].map((m) => m[1]);
for (const p of ["mobile/**", "packages/shared/**", "codemagic.yaml"]) {
  assert.ok(cmIncludes.includes(p), `codemagic.yaml changeset.includes must include ${p}`);
}
for (const p of ["services/**", "terraform/**", "db/**", "e2e/**"]) {
  assert.ok(!cmIncludes.includes(p), `codemagic.yaml changeset.includes must not include ${p}`);
}

const cmExcludesMatch = codemagic.match(/excludes:\n((?:\s+-\s+[^\n]+\n)+)/);
assert.ok(cmExcludesMatch, "codemagic.yaml must define when.changeset.excludes");
const cmExcludes = [...cmExcludesMatch[1].matchAll(/-\s+["\x27]?([^"\x27\n]+)["\x27]?/g)].map((m) => m[1]);
for (const p of ["**/*.md", "mobile/test/**"]) {
  assert.ok(cmExcludes.includes(p), `codemagic.yaml changeset.excludes must include ${p}`);
}

const projectToml = fs.readFileSync("project.toml", "utf8");
assert.match(projectToml, /"\/codemagic\.yaml"/);

console.log("PASS deploy-triggers");
'
