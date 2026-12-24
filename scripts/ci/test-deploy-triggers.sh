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

const ci = fs.readFileSync(".github/workflows/ci.yml", "utf8");
const jobName = (workflow, id) => job(workflow, id).match(/^    name: (.*)$/m)?.[1];
assert.equal(jobName(deployDev, "checks"), "Checks");
assert.equal(jobName(ci, "node-checks"), "Node");
assert.equal(jobName(ci, "terraform-checks"), "Terraform");
assert.equal(jobName(deployDev, "deploy"), "Deploy Dev");
assert.equal(jobName(deployDev, "deploy-prod"), "Deploy Prod");

const prodJob = job(deployDev, "deploy-prod");
// GitHub shows a called workflow as "caller / job", so prod must be a direct job.
assert.doesNotMatch(prodJob, /^    uses:/m, "prod must be a direct job");
assert.match(prodJob, /^    needs: deploy$/m, "prod must wait for dev to pass");
assert.match(prodJob, /^    environment: production$/m);
assert.match(prodJob, /^      id-token: write$/m);
assert.doesNotMatch(deployDev, /:verified/);
assert.ok(group(prodJob), "prod must set a concurrency group");
assert.notEqual(group(prodJob), group(job(deployDev, "deploy")), "a waiting prod job must not cancel a dev deployment");

const prodSteps = prodJob.split(/^      - /m).slice(1).flatMap((step) => {
  const name = step.match(/^name: (.*)/)?.[1];
  return name ? [[name, step]] : [];
});
assert.deepEqual(prodSteps.map(([name]) => name), [
  "Deploy the new API without traffic",
  "Test the new API",
  "Save the current refresh version",
  "Deploy the new refresh service",
  "Test the new refresh service",
  "Send traffic to the new API",
  "Put the old refresh service back",
]);
const [deployApi, testApi, saveRefresh, deployRefresh, testRefresh, sendTraffic, undoRefresh] = prodSteps.map(([, step]) => step);
const has = (step, ...lines) => lines.forEach((line) => assert.ok(step.includes(line + "\n"), `the prod job must have: ${line}`));

has(deployApi, "service: chidock-api", "/api:${{ github.sha }}", "tag: candidate", "no_traffic: true", "skip_default_labels: true");
has(deployRefresh, "service: chidock-refresh", "/refresh-job:${{ github.sha }}", "revision_traffic: LATEST=100", "skip_default_labels: true");
for (const step of [testApi, testRefresh]) {
  has(step, "API_URL: ${{ steps.api.outputs.url }}", "run: pnpm --filter @chidock/api smoke");
}
has(testRefresh, "SMOKE_WAIT_FOR_NEW_DATA_SECONDS: 300");
has(saveRefresh, "echo \"version=$version\" >>\"$GITHUB_OUTPUT\"");
has(sendTraffic, "run: gcloud run services update-traffic chidock-api --to-latest --remove-tags=candidate --quiet");
has(
  undoRefresh,
  "if: (failure() || cancelled()) && steps.refresh.outcome != \x27skipped\x27",
  "OLD_VERSION: ${{ steps.old_refresh.outputs.version }}",
  "run: gcloud run services update-traffic chidock-refresh --to-revisions=\"$OLD_VERSION=100\" --quiet",
);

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
for (const p of ["**/*.md", "mobile/test/**", "mobile/e2e/**", "mobile/.maestro/**"]) {
  assert.ok(cmExcludes.includes(p), `codemagic.yaml changeset.excludes must include ${p}`);
}

// The end-to-end build has stubbed responses, so it must never be able to sign or upload.
const e2eWorkflow = codemagic.split(/^  ios-e2e:\s*$/m)[1] ?? "";
assert.match(e2eWorkflow, /pnpm e2e:ios --headless/, "codemagic.yaml must define a headless ios-e2e after ios-testflight");
for (const secret of ["integrations:", "ios_signing:", "groups:", "publishing:", "APP_ENV: production"]) {
  assert.ok(!e2eWorkflow.includes(secret), `ios-e2e must not use ${secret}`);
}
assert.match(
  e2eWorkflow,
  /events:\n\s+- push\n\s+branch_patterns:\n\s+- pattern: main\n\s+include: true\n\s+source: true\n\s+cancel_previous_builds: true/,
  "ios-e2e must run only on pushes to main",
);
for (const p of ["mobile/**", "packages/shared/**", "codemagic.yaml", "**/*.md"]) {
  assert.ok(e2eWorkflow.includes(`- \x27${p}\x27`), `ios-e2e changeset must list ${p}`);
}

const projectToml = fs.readFileSync("project.toml", "utf8");
assert.match(projectToml, /"\/codemagic\.yaml"/);

console.log("PASS deploy-triggers");
'
