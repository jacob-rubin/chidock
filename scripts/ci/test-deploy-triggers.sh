#!/usr/bin/env bash
# Credential-free checks ensuring backend and frontend deploy triggers stay isolated.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/../.."

node -e '
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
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

const promoteProdSteps = promoteProd.split(/^      - /m).slice(1);
const prodStep = (name) => {
  const step = promoteProdSteps.find((text) => text.startsWith(`name: ${name}\n`));
  assert.ok(step, `promote-prod.yml must have the step: ${name}`);
  return step;
};
const prodStepNames = promoteProdSteps.flatMap((text) => text.match(/^name: (.*)/)?.[1] ?? []);
assert.deepEqual(prodStepNames, [
  "Record the versions serving now",
  "Deploy the API candidate without traffic",
  "Stop if the candidate has no address of its own",
  "Smoke test the candidate",
  "Deploy the refresh service",
  "Wait for fresh station data",
  "Move API traffic to the candidate",
  "Restore the refresh service",
  "Restore the API",
]);

const candidate = prodStep("Deploy the API candidate without traffic");
assert.match(candidate, /^ +service: chidock-api$/m);
assert.match(candidate, /^ +image: \${{ env\.API_IMAGE }}$/m);
assert.match(candidate, /^ +tag: candidate$/m);
assert.match(candidate, /^ +no_traffic: true$/m);
const refresh = prodStep("Deploy the refresh service");
assert.match(refresh, /^ +service: chidock-refresh$/m);
assert.match(refresh, /^ +image: \${{ env\.REFRESH_IMAGE }}$/m);
assert.match(refresh, /^ +revision_traffic: LATEST=100$/m);
for (const step of [candidate, refresh]) {
  assert.match(step, /^ +skip_default_labels: true$/m, "the deploy action must not add labels Terraform does not set");
}
assert.match(prodStep("Stop if the candidate has no address of its own"), /!startsWith\(steps\.candidate\.outputs\.url, .https:\/\/candidate---.\)/);
for (const name of ["Smoke test the candidate", "Wait for fresh station data"]) {
  assert.match(prodStep(name), /^ +API_URL: \${{ steps\.candidate\.outputs\.url }}$/m);
  assert.match(prodStep(name), /^ +run: pnpm --filter @chidock\/api smoke$/m);
}
assert.match(prodStep("Wait for fresh station data"), /^ +SMOKE_WAIT_FOR_NEW_DATA_SECONDS: 300$/m);

const restores = [
  ["Restore the refresh service", "refresh", "refresh", "chidock-refresh --to-revisions=\"$PREVIOUS\" --quiet"],
  ["Restore the API", "candidate", "api", "chidock-api --to-revisions=\"$PREVIOUS\" --remove-tags=candidate --quiet"],
];
for (const [name, deployStep, output, command] of restores) {
  const step = prodStep(name);
  assert.ok(step.includes(`if: (failure() || cancelled()) && steps.${deployStep}.outcome != \x27skipped\x27\n`), `${name} must run only after its deployment started`);
  assert.ok(step.includes(`PREVIOUS: \${{ steps.before.outputs.${output} }}\n`));
  assert.ok(step.includes(`run: gcloud run services update-traffic ${command}\n`));
}

const recordScript = prodStep("Record the versions serving now").match(/run: \|\n((?: {10}.*\n)+)/)?.[1];
assert.ok(recordScript, "the record step must have a script");
const record = (apiTraffic) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chidock-record-"));
  try {
    const refreshTraffic = [{ revisionName: "refresh-5", percent: 100, latestRevision: true }];
    for (const [service, traffic] of [["chidock-api", apiTraffic], ["chidock-refresh", refreshTraffic]]) {
      fs.writeFileSync(path.join(dir, service), JSON.stringify({ status: { latestReadyRevisionName: "api-9", traffic } }));
    }
    const stub = "gcloud() { cat \"$FIXTURES/$4\"; }\n";
    const { status } = spawnSync("bash", ["--noprofile", "--norc", "-euo", "pipefail", "-c", stub + recordScript], {
      env: { ...process.env, FIXTURES: dir, GITHUB_OUTPUT: path.join(dir, "output") },
    });
    const output = path.join(dir, "output");
    return { status, output: fs.existsSync(output) ? fs.readFileSync(output, "utf8") : "" };
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
};
const failedCandidate = { revisionName: "api-9", tag: "candidate" };
assert.deepEqual(record([{ revisionName: "api-7", percent: 100 }, failedCandidate]), { status: 0, output: "api=api-7=100\nrefresh=refresh-5=100\n" });
assert.equal(record([{ revisionName: "a", percent: 75 }, { revisionName: "b", percent: 25, tag: "kept" }]).output.split("\n")[0], "api=a=75,b=25");
const nothingServing = record([failedCandidate]);
assert.notEqual(nothingServing.status, 0, "recording must fail when no revision serves traffic");
assert.equal(nothingServing.output, "");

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
