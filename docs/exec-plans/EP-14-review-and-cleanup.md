# EP-14: Backend review, cleanup, and final acceptance

- **Depends on:** EP-05, EP-06, EP-07, EP-08, EP-11, EP-12, and EP-13 (all `done`). EP-09 may still be `blocked` on Apple Maps credentials.
- **Branch:** `codex/ep-14-review-and-cleanup`
- **Owns:** `docs/exec-plans/EP-14-review-and-cleanup.md` and this plan's row in `docs/exec-plans/README.md`. Milestone 1 writes only these. Later milestones edit other files only to carry out findings the owner accepted (see **May also edit**).
- **May also edit:** any tracked file under `packages/`, `services/`, `e2e/`, `scripts/`, `.github/workflows/`, `terraform/`, and `docs/`, plus `AGENTS.md` and the root config files, but only to carry out a finding marked **Accept** in the Findings table, and only within the files that finding names. Also: root `package.json` (`@vitest/coverage-v8` matching the installed Vitest major as a dev dependency, and one `test:coverage` script). Never: Terraform state, real `*.tfvars`, `.env` files, `docs/runbooks/apple-maps.md` (EP-09).
- **Human steps:** Yes. The owner triages the findings, then merges, verifies dev, promotes a release to prod, and verifies prod.

## Purpose / Big Picture

The earlier plans built the backend one piece at a time, and each one fixed only what it owned. This plan looks at the whole backend once, as a reviewer who has not seen it before. It finds code, tests, infrastructure, and documents that drifted apart or were duplicated, fixes the ones the owner accepts, and proves the finished backend meets the product spec.

After this plan:

- The **Findings table** below lists every issue the review found. Each one is fixed, deferred with a reason, or rejected by the owner.
- The **Backend requirement matrix** maps every backend requirement in `docs/PRODUCT_SPEC.md` to the test or recorded evidence that proves it.
- All repository checks, including the end-to-end suite from EP-12, pass. The API contract (`docs/api/openapi.json`) is unchanged unless the owner accepted a contract change.
- Dev and prod run a release built after the cleanup, with `verify-env.sh` passing in both and `terraform plan` reporting `No changes.`
- Every plan in `docs/exec-plans/README.md` is `done`, except EP-09 if it is still waiting for Apple credentials. That is the definition of "backend MVP complete".

The plan works in three phases with a hard stop between the first two. **Review** (Milestone 1) changes nothing outside this file. **Triage** is the owner's decision on each finding. **Fix and accept** (Milestones 2 and 3) carries out only accepted findings and runs the final checks.

## Progress

- [ ] Confirm the dependencies are `done` in the index; create `codex/ep-14-review-and-cleanup` from an up-to-date `main`; confirm `bash scripts/ci/check.sh` and EP-12's helper unit tests pass on the unchanged branch without running `test:deployed` (baseline).
- [ ] Milestone 1, review: R1 spec conformance and the Backend requirement matrix.
- [ ] R2 technical decisions.
- [ ] R3 guardrails audit.
- [ ] R4 dead code and unused dependencies.
- [ ] R5 duplication.
- [ ] R6 test quality and coverage.
- [ ] R7 error handling and resilience.
- [ ] R8 infrastructure.
- [ ] R9 CI/CD and dependency currency.
- [ ] R10 documentation.
- [ ] Findings table complete; set the index status to `in progress (awaiting findings triage)` and stop.
- [ ] (Human) Owner marks each finding Accept, Defer, or Reject.
- [ ] Milestone 2, fixes: one Progress line per accepted finding, in the order Bug, Test gap, Drift, Duplication, Dead code, Hardening, Docs (add the lines after triage).
- [ ] Milestone 3, acceptance: run every check in Validation and Acceptance; record evidence; with the owner's approval, commit, push, and open the pull request.
- [ ] (Human) Merge; confirm the main Cloud Build and dev verification pass; run `pnpm postman dev` and `terraform/scripts/verify-env.sh dev`; run `terraform plan` for dev.
- [ ] (Human) Tag the next patch release on the verified commit; confirm the prod-tag Cloud Build and prod verification pass without e2e; run `verify-env.sh prod` and `terraform plan` for prod.
- [ ] Record the evidence, set this plan to `done`, and update the index.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: Review first, then stop for the owner's triage before changing anything. Rationale: a cleanup with no fixed list has no end and cannot be reviewed; the Findings table turns it into concrete, approved work. Date: 2026-11-07.
- Decision: The API contract is frozen. `pnpm openapi` must leave `docs/api/openapi.json` unchanged, unless a finding marked Accept says it changes the contract. Rationale: the iOS app will be built against this contract, and a cleanup should not move it. Date: 2026-11-07.
- Decision: Terraform findings that would replace or destroy a deployed resource default to Defer, and the plan records the predicted `terraform plan` output for any Terraform finding the owner accepts. Rationale: agents cannot run `plan` against the real backends (`docs/agents/GUARDRAILS.md`), and replacing Firestore, Artifact Registry, or Workload Identity resources would lose data or break deploys. Date: 2026-11-07.
- Decision: A finding that would touch more than 10 files, or that changes runtime behavior across both services, becomes its own ExecPlan (EP-15 onward) and is marked Defer here with a link. Rationale: keeps this pull request reviewable. Date: 2026-11-07.
- Decision: Add `@vitest/coverage-v8` and a root `test:coverage` script for R6, with no coverage threshold in CI. Rationale: coverage points the review at untested branches; a threshold gate would reward tests that mirror the implementation, which `docs/agents/TESTING.md` discourages. Date: 2026-11-07.
- Decision: The scheduler job name `station-refresh-every-minute` is out of scope even though dev runs every five minutes. Rationale: `terraform/README.md` records it as a deliberate compatibility name, and renaming it would replace the scheduler in both environments. Date: 2026-11-07.

## Outcomes & Retrospective

Not started.

## Context and Orientation

ChiDock's backend is built and deployed. The product is described in `docs/PRODUCT_SPEC.md`, the system in `docs/ARCHITECTURE.md`, the accepted decisions (TD-01 onward) in `docs/TECHNICAL_DECISIONS.md`, and the plans and their status in `docs/exec-plans/README.md`. The pieces:

- `packages/shared` (EP-01): GBFS feed parsing, the feed merge, the snapshot format, distances, and station selection.
- `services/refresh-job` (EP-02): a Cloud Run job that fetches the Divvy feeds and writes `stations/latest` and `snapshots/<id>` in Firestore.
- `services/api` (EP-03, EP-04): a Fastify API on Cloud Run that reads `stations/latest` and serves `/health` and four `/v1` endpoints, with App Check, rate limits, and a fake or Apple Maps provider.
- `terraform/ops` delivery resources, `deploy/scripts`, `scripts/ci`, and `.github/workflows` (EP-05 and EP-13): Terraform-defined Cloud Build triggers and Cloud Deploy resources, credential-free `pr-checks`, digest promotion, plus smoke and dev-only e2e verification.
- `terraform/` (EP-06, EP-07, EP-08, EP-13): the bootstrap, ops (including delivery), and dev/prod environment roots, plus `terraform/scripts/verify-env.sh`. Human steps are in `terraform/README.md`.
- `services/api/postman` (EP-11): a Postman collection and runner.
- `e2e/` (EP-12): the deployed end-to-end suite, which Cloud Deploy runs only against dev as a required promotion gate.

The test layers and when to use each are in `docs/agents/TESTING.md` ("Test layers", added by EP-12). Every behavior change follows red-green-refactor from that file. A behavior-preserving refactor starts from a green baseline and adds characterization tests first where coverage is missing.

A **finding** is one concrete problem at a named location, with a proposed change. Each finding has one kind:

- **Bug**: wrong behavior.
- **Test gap**: a requirement or branch with no test that would catch its breakage.
- **Drift**: a document, comment, or config that disagrees with the code or deployed state.
- **Duplication**: the same logic or contract maintained in two places.
- **Dead code**: unused code, exports, dependencies, variables, or outputs.
- **Hardening**: a missing timeout, limit, or failure path.
- **Docs**: missing or unclear documentation.

Each finding also has a risk level. **Low** changes no runtime behavior. **Medium** changes runtime behavior behind existing tests. **High** changes the API contract, deployed infrastructure, or both services' shared data.

These candidates were verified on 2026-11-07 while this plan was written. The review must re-check each one and either keep it in the Findings table or record why it no longer applies:

- `AGENTS.md` still lists a root `Dockerfile` "with targets api and refresh-job" in its repo layout, and calls the block a "target layout once the ExecPlans are implemented". EP-05 replaced the Dockerfile with Google Buildpacks.
- TD-10 in `docs/TECHNICAL_DECISIONS.md` still says "one root `Dockerfile` with a target per service" and is marked Accepted. EP-05's Decision Log records the owner's override, but the decision table was left unchanged on purpose.
- `docs/exec-plans/README.md`, "Prerequisites on the developer machine", still describes tools as missing based on what was installed on 2026-10-13.
- The Firestore document path is a contract shared by both services, yet it is written twice: as `LATEST_DOCUMENT_PATH` in `services/refresh-job/src/writers/firestore.ts` and as the literal `'stations/latest'` in `services/api/src/snapshot/firestoreStore.ts`.
- Both services define their own `Severity` enum for Cloud Logging (`services/api/src/logging.ts`, `services/refresh-job/src/log.ts`).
- `terraform/tests/test_roots.py` fails 4 of 12 checks on a machine whose ignored `terraform.tfvars` enables the refresh schedule, because `terraform test` loads that file (EP-11, Surprises & Discoveries).
- `services/api/test/server.test.ts` and `services/api/test/postman/collectionRun.test.ts` bind network ports inside the unit test layer, so `pnpm test` fails inside the agent sandbox.

The agent sandbox denies binding ports and starting Terraform providers. Run `scripts/ci/check.sh` and `terraform test` outside it; they need no credentials. EP-12's `test:deployed` is intentionally absent from local checks and runs only in Cloud Deploy dev verification. Commands that need network access but no credentials, such as `pnpm outdated`, `pnpm audit`, and `pnpm dlx`, may also need to run outside the sandbox.

## Plan of Work

**Milestone 1: review.** Work through R1–R10 in order. Each area adds rows to the Findings table in Artifacts and Notes and records the commands it ran. Change no file except this plan. A clean area gets one line in Artifacts saying what was checked.

- **R1, spec conformance.** Read `docs/PRODUCT_SPEC.md` (Core user flow, Features, Data and architecture, Constraints and risks) and `docs/ARCHITECTURE.md`. Fill in the Backend requirement matrix: one row per backend requirement, the code that implements it, and the test that proves it (file and test name) or the EP-08 evidence. Mark iOS-only requirements "iOS, out of scope". A requirement with no proof is a Test gap; a requirement implemented differently from the spec is a Bug or a Drift.
- **R2, technical decisions.** For each row in `docs/TECHNICAL_DECISIONS.md`, confirm the code follows it or a plan's Decision Log records an owner override. An overridden row still marked Accepted is a Drift finding.
- **R3, guardrails.** Run the searches in Concrete Steps for log calls, Firestore writes in the API, Divvy URLs in the API, and committed secrets. Read every log call and confirm it cannot carry coordinates, search text, destinations, or full URLs. Any violation is a High-risk Bug.
- **R4, dead code.** Run `knip` once through `pnpm dlx`, without adding it as a dependency, and the strict `tsc` pass in Concrete Steps. Check each reported item by hand before recording it; `knip` reports false positives for entry points and the Vitest configs. Also check Terraform variables and outputs nothing reads.
- **R5, duplication.** Compare the two services' config loaders, loggers, error types, and entry-point code, the shell helpers in `scripts/ci/lib` and `terraform/scripts`, and the test helpers. Duplicated logic or contracts are findings; similar-looking but independent code is not.
- **R6, test quality.** Install `@vitest/coverage-v8` matching the installed Vitest major, add `"test:coverage": "pnpm -r run test --coverage"`, and run it. Then:
  - For each `src/` file under 80% line coverage that holds branching logic, decide whether a missing test is a Test gap.
  - Search for skipped, focused, or empty tests.
  - List the ten slowest unit tests.
  - Flag tests that only restate the implementation (for example, asserting a constant equals itself).
  - Flag tests that sit in the wrong layer by the "Test layers" rules.
- **R7, resilience.** List every outbound call (Firestore reads and writes, the GBFS fetches, Apple Maps HTTP, Secret Manager, Firebase App Check) with its timeout and retry behavior, or "none". Also list every `process.exit` and unhandled-rejection path. A missing timeout on a request path is a Hardening finding.
- **R8, infrastructure.** Run `sh scripts/ci/terraform-check.sh`. List every IAM binding in `terraform/` with the reason it exists, and flag any without one. Flag hardcoded values that differ between environments but are not inputs, `ignore_changes` entries EP-08 did not record, and the `test_roots.py` tfvars candidate.
- **R9, CI/CD.** Run `actionlint`. Check each workflow job for `permissions`, `timeout-minutes`, and `concurrency`. Run `pnpm outdated -r` and `pnpm audit --prod`. Updates within a major version are Low-risk findings. New major versions are recorded as Defer, with their release notes linked. A high or critical advisory in a production dependency is a Bug.
- **R10, docs.** Compare `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/exec-plans/README.md`, `terraform/README.md`, `services/api/postman/README.md`, and every plan's index row with what exists. Check that every relative Markdown link resolves, using a one-off script that is not committed. Run `pnpm openapi`, which must leave `docs/api/openapi.json` unchanged.

When R10 is done, sort the Findings table by kind, number the rows F-01 onward, set the index row to `in progress (awaiting findings triage)`, and stop. Report the table to the owner. Do not start Milestone 2 until every row has an owner decision.

**Milestone 2: fixes.** Add one Progress line per accepted finding. Work in this kind order: Bug, Test gap, Drift, Duplication, Dead code, Hardening, Docs. Bugs come first so later refactors cannot hide them, and test gaps second so refactors have a safety net.

- **Bug or Hardening:** write a failing test first, in the layer "Test layers" names, then fix.
- **Duplication or Dead code:** start from a green baseline, add characterization tests where coverage is missing, make the change, and rerun `pnpm test` and EP-12's helper unit tests. For example, moving the Firestore document path into `@chidock/shared` must keep the helper tests green and then pass EP-12's deployed pipeline scenarios during the dev verification acceptance.
- **Drift or Docs:** edit, then run `pnpm lint` and the link check.
- **Terraform:** run `terraform fmt`, `validate`, and `test`, and write the expected `terraform plan` change for the owner into Artifacts.

Record each finding's red and green evidence, or its baseline, against its ID.

**Milestone 3: acceptance.** Run every check in Validation and Acceptance and record the results. With the owner's approval, commit, push, and open the pull request. Its Summary lists the fixed findings by ID; its Testing section gives the red-green evidence. Then hand off the human steps.

## Concrete Steps

Baseline, from the repo root, outside the agent sandbox:

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-14-review-and-cleanup
bash scripts/ci/check.sh
pnpm --filter @chidock/e2e run test   # helper unit tests only
```

R3, guardrails searches (each result is read by hand; the last three are expected to print nothing):

```sh
rg -n "log\.(info|warn|error|debug|fatal)|logError|createLogger|process\.stdout\.write|console\." packages services e2e scripts
rg -n "\.set\(|\.update\(|\.delete\(|\.batch\(|runTransaction|\.add\(" services/api/src
rg -n -i "lyft|divvybikes|gbfs\.json" services/api/src
git ls-files | rg "(^|/)\.env|tfstate|\.tfvars$"
```

R4, dead code:

```sh
pnpm dlx knip@^5 --no-progress
pnpm -r exec tsc -p tsconfig.json --noEmit --noUnusedLocals --noUnusedParameters
```

R6, test quality:

```sh
pnpm add -Dw @vitest/coverage-v8@^<installed vitest major>
pnpm test:coverage
rg -n "\.(skip|only|todo)\(" --glob "*.test.ts" packages services e2e
pnpm -r run test --reporter=verbose
```

R8 and R9:

```sh
sh scripts/ci/terraform-check.sh
actionlint
pnpm outdated -r
pnpm audit --prod
```

R10:

```sh
pnpm openapi && git diff --exit-code docs/api/
```

**Human steps** (the owner runs these after the pull request merges; agents never run them). The commands come from EP-13's cutover and `terraform/README.md` (Verify):

```sh
gcloud builds triggers run chidock-main --branch=main --region=us-central1 --project=OPS_PROJECT_ID
gcloud builds describe DEV_BUILD_ID --region=us-central1 --project=OPS_PROJECT_ID
pnpm postman dev
terraform/scripts/verify-env.sh dev
terraform -chdir=terraform/dev plan        # No changes. (or exactly the change Artifacts predicts)
git tag vX.Y.Z DEV_COMMIT_SHA                   # next patch after the latest release tag
git push origin vX.Y.Z
gcloud builds describe PROD_BUILD_ID --region=us-central1 --project=OPS_PROJECT_ID
terraform/scripts/verify-env.sh prod
terraform -chdir=terraform/prod plan       # No changes. (or exactly the change Artifacts predicts)
```

## Validation and Acceptance

Milestone 1 is complete when:

- R1–R10 each have recorded commands and results.
- The Backend requirement matrix has a row for every backend requirement in `docs/PRODUCT_SPEC.md`.
- Every candidate in Context and Orientation is either a Findings row or has a recorded reason for dropping it.
- No file outside this plan and its index row has changed (`git status` shows only those two).

The plan is complete when all of the following hold:

1. Every Findings row has an owner decision. Every Accept row has evidence: a red-green test, or a green baseline plus a green result after the change. Every Defer row has a reason or a link to the plan that will handle it.
2. Every matrix row names a passing test or recorded evidence, or is marked iOS-only, or links to a deferred Test gap finding.
3. Outside the agent sandbox, `bash scripts/ci/check.sh` exits 0, and EP-12's helper unit tests pass without invoking `test:deployed`.
4. `pnpm openapi && git diff --exit-code docs/api/` exits 0, unless an accepted contract finding says otherwise.
5. `sh scripts/ci/terraform-check.sh` and `actionlint` report nothing.
6. `pnpm audit --prod` reports no high or critical advisories, or each one has a Findings row.
7. The human steps pass: the main Cloud Build and prod-tag promotion succeed on the post-cleanup commit, dev verification includes EP-12's passing e2e suite, prod verification does not invoke e2e, `pnpm postman dev` and `verify-env.sh` pass in both environments, and both `terraform plan` runs report `No changes.` or exactly the predicted change.
8. Every plan in `docs/exec-plans/README.md` is `done`, except EP-09 if it is still `blocked` on Apple credentials.

This plan's own Milestone 1 is a review and needs no failing test. Each fix in Milestone 2 follows the red-green or baseline rule above.

## Idempotence and Recovery

Milestone 1 only reads, so it can be repeated freely; rerunning an area replaces its rows. In Milestone 2, each finding is a separate change. If one breaks a check and the cause is unclear, revert that finding's files with `git restore` (before commit) or `git revert` (after the owner-approved commit), mark it Defer with the reason, and continue.

After merge, if the main Cloud Build or dev verification fails, fix forward on a new branch, or revert the merge commit on `main`, which creates a release for the previous code. Prod is untouched until the release tag is pushed. Never move or delete a pushed release tag. If prod verification fails after promotion, promote the previous Cloud Deploy release by following Rollback in `terraform/README.md`.

## Artifacts and Notes

**Findings table.** Filled in during Milestone 1; the owner fills in the last column.

| ID | Kind | Risk | Location | Problem | Proposed change | Owner decision |
| --- | --- | --- | --- | --- | --- | --- |
| F-01 | Drift | Low | `AGENTS.md` repo layout | Lists a root `Dockerfile`; EP-05 uses Buildpacks | Replace the line with the `scripts/ci/build-image.sh` Buildpacks build and drop "target layout" | (example row; confirm or replace) |

**Backend requirement matrix.** Filled in during R1.

| Spec section | Requirement | Implemented in | Proven by |
| --- | --- | --- | --- |
| Core user flow | Nearest stations with at least N bikes for pickup | `packages/shared/src/selection.ts`, `GET /v1/stations/nearby` | `e2e/test/deployed/api.test.ts` `nearby-stations` (example row) |

Record here during execution: the baseline results, each area's commands and key output, installed versions (`@vitest/coverage-v8`), coverage numbers per package, per-finding evidence, predicted Terraform plan changes, and the human-step results with run links and commit SHAs. Never record coordinates, search text, full request URLs, tokens, or secret values.

## Interfaces and Dependencies

Fixed at completion:

- `docs/api/openapi.json` is unchanged unless an accepted finding says otherwise.
- Every environment variable, log event name, error code, Firestore path, and Terraform output that other plans name keeps its name, unless an accepted finding renames it and updates every user in the same change.
- New: the root `test:coverage` script and the `@vitest/coverage-v8` dev dependency.
- Any shared constant moved into `@chidock/shared` by a finding is exported from `packages/shared/src/index.ts` and covered by an existing or new test.

Depends on: EP-05 to EP-08 (existing runtime and rollout evidence), EP-11 (`pnpm postman dev`), EP-12 (the dev-only e2e package and "Test layers" section), and EP-13 (Cloud Build, Cloud Deploy, and runbooks). Tools: Node 24 or later, pnpm, Java 21, Terraform 1.17.1, and `actionlint`; the owner also needs `gcloud`, `gh`, and ADC for the human steps. Cloud resources: none created; existing dev and prod resources are verified, and changed only by accepted Terraform findings that the owner applies.

