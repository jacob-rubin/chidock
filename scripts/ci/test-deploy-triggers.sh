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

const forbiddenDevPaths = ["apps/mobile/**", "codemagic.yaml", "docs/**", "terraform/**", "pnpm-lock.yaml"];
for (const p of forbiddenDevPaths) {
  assert.ok(!devPaths.includes(p), `deploy-dev.yml paths must not include ${p}`);
}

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
for (const p of ["apps/mobile/**", "packages/shared/**", "codemagic.yaml"]) {
  assert.ok(cmIncludes.includes(p), `codemagic.yaml changeset.includes must include ${p}`);
}
for (const p of ["services/**", "terraform/**", "db/**", "e2e/**"]) {
  assert.ok(!cmIncludes.includes(p), `codemagic.yaml changeset.includes must not include ${p}`);
}

const cmExcludesMatch = codemagic.match(/excludes:\n((?:\s+-\s+[^\n]+\n)+)/);
assert.ok(cmExcludesMatch, "codemagic.yaml must define when.changeset.excludes");
const cmExcludes = [...cmExcludesMatch[1].matchAll(/-\s+["\x27]?([^"\x27\n]+)["\x27]?/g)].map((m) => m[1]);
for (const p of ["**/*.md", "apps/mobile/test/**"]) {
  assert.ok(cmExcludes.includes(p), `codemagic.yaml changeset.excludes must include ${p}`);
}

const projectToml = fs.readFileSync("project.toml", "utf8");
assert.match(projectToml, /"\/codemagic\.yaml"/);

console.log("PASS deploy-triggers");
'
