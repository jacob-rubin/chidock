# EP-12: Dev end-to-end test harness

- **Depends on:** EP-02, EP-03, and EP-04 (done), and EP-11's merged implementation. EP-13 supplies the Cloud Deploy execution environment and performs the live dev acceptance.
- **Branch:** `codex/ep-12-e2e-tests`
- **Owns:** `e2e/**`, this plan, and this plan's row in `docs/exec-plans/README.md`
- **May also edit:** `pnpm-workspace.yaml` (add `e2e`); `docs/agents/TESTING.md` (Test layers); `AGENTS.md` (repo layout only)
- **Human steps:** Yes (the suite runs against dev through EP-13's Cloud Deploy verification)

## Purpose / Big Picture

Add an end-to-end suite that exercises the actual dev deployment: the deployed refresh job writes real station snapshots to dev Firestore, the deployed API reads them, and the test calls the API over HTTPS with a real App Check token. This catches contract drift between the job, Firestore, and API that unit tests with independent fakes cannot catch.

The suite runs only as a required Cloud Deploy verification step for the dev target. It does not run on a developer machine, in pull-request CI, in the main image-build step, or against prod. A failed e2e assertion fails the dev rollout, and EP-13's promotion helper rejects the release while its newest dev rollout is not `SUCCEEDED`. Production therefore cannot be promoted past a failed or missing e2e result.

“End-to-end” here means the deployed job, dev Firestore, and deployed API are real. Divvy remains the live external feed and the API uses its configured maps provider. Tests never write Firestore or change Cloud Run configuration; failure injection that needs controlled feeds or an emulator remains in the unit and integration layers.

## Progress

- [x] (2026-11-07 17:45Z) Revised the unstarted plan from a local emulator suite to a dev-only Cloud Deploy verification suite at the owner's request.
- [x] (2026-11-07 18:25Z) Removed the deployed rate-limit scenarios after PR review: dev runs up to two API instances with per-process counters, so a healthy deployment cannot guarantee a 429. Unit tests keep the exact thresholds.
- [x] (2026-11-07 19:04Z) Applied the snapshot-consistency review fix: D4/D5 compare counts only for matching snapshot timestamps, retry within fixed attempt/time limits, and require focused helper tests. Validated plan structure, shell syntax, and whitespace; the harness remains unimplemented.
- [x] (2026-11-08 01:05Z) Confirmed EP-02, EP-03, and EP-04 are `done` and EP-11 is merged (PR #22, `37394e3`); created `codex/ep-12-e2e-tests` from `main` at `b3bdca3`.
- [x] (2026-11-08 01:05Z) Added the package shell, the `e2e` workspace entry, and production dependencies.
- [x] (2026-11-08 01:06Z) Red: seven unit test files against importable stubs failed on assertions (79 of 81 tests; the two passing tests are positive shape cases whose rejection counterparts failed).
- [x] (2026-11-08 01:08Z) Green: implemented configuration, safe reporter, HTTP, App Check, Firestore, shape, and paired-consistency helpers; 81 of 81 unit tests pass.
- [x] (2026-11-08 01:09Z) Added the deployed config and D1–D8 scenarios; `vitest list` from the repo root collects all nine deployed tests without running them, and a throwaway real-Vitest fixture proved the reporter output (Artifacts).
- [x] (2026-11-08 01:10Z) Ran all credential-free checks; `scripts/ci/check.sh` passed outside the sandbox. Updated `docs/agents/TESTING.md`, `AGENTS.md`, and the index row (`in progress`).
- [x] (2026-11-08 01:16Z) Opened pull request #26 against `main`.
- [x] (2026-11-08 01:20Z) At the owner's request, ran the deployed suite manually against dev; all nine scenarios passed. This is live evidence, not a replacement for EP-13's Cloud Deploy verification and blocked-promotion checks.
- [ ] (Human) Review and merge #26 after owner approval.
- [ ] Through EP-13, grant read-only dev Firestore access, run the suite in Cloud Deploy dev verification, and prove a failure blocks prod promotion.
- [ ] Record the live dev result and set the final status; do not require or claim a local e2e run.

## Surprises & Discoveries

- Both station endpoints read `stations/latest` independently and return `snapshot.fetchedAt`. Dev's scheduler can publish a new snapshot between D4 and D5, so count equality across different timestamps is not a valid invariant.
- The API's `Place` response has no ID field (`name`, `address`, `lat`, `lng` in `services/api/src/schemas.ts`), so the original D7 "nonempty place ID" assertion could never pass.
- EP-09 enabled Apple Maps in dev, so D6 and D7 run against the real provider rather than the fake one this plan's context originally described.
- EP-13 starts Vitest from the image root with `--config e2e/vitest.deployed.config.ts`. Vitest resolves `include` globs against the working directory unless `root` is set, so the deployed config pins `root` to its own folder.
- When a `beforeAll` hook throws, Vitest 5 reports the file's tests as skipped and attaches the hook error to the module. The reporter turns this into `FAIL <scenario>: NOT_RUN` plus `FAIL setup: <code>`, so a setup failure can never look like a pass.
- In the sandbox, `services/api` server and Postman tests fail with `listen EPERM` (as EP-11 recorded); `scripts/ci/check.sh` passes when run outside the sandbox.

## Decision Log

- Decision: run e2e only against deployed dev through Cloud Deploy verification. Rationale: owner requirement; local execution is unnecessary and prod must not receive the extra requests or Firestore reads. Date: 2026-11-07.
- Decision: make the suite read-only except for its API requests. Rationale: only the refresh job writes station data, and tests must not replace live snapshots or pause the dev scheduler. Date: 2026-11-07.
- Decision: use the real dev snapshot and behavior-based assertions instead of fixed station IDs. Rationale: live Divvy availability changes, so fixture-specific IDs and failure injection would be flaky or require unsafe data mutation. Date: 2026-11-07.
- Decision: keep the existing Vitest technology but expose only `test:deployed`, with no root `test:e2e`, CI invocation, emulator configuration, or local API/process harness. Rationale: Cloud Deploy is the sole e2e runner; pure helper unit tests still run through the normal root `pnpm test`. Date: 2026-11-07.
- Decision: run Vitest and Firestore from production dependencies of `@chidock/e2e`. Rationale: Google Buildpacks prunes development dependencies from the API image that EP-13 also uses as its verification image. Date: 2026-11-07.
- Decision: import only the existing App Check token-minting helper from `services/api/scripts/smoke/`; never import API route, snapshot, or selection internals. Rationale: authentication setup is shared, while assertions must independently detect changes to the public API and snapshot contract. Date: 2026-11-07.
- Decision: sanitize all child-process output before Cloud Deploy logs it. Rationale: default test reporters and SDK errors can include request URLs, query values, coordinates, or tokens. Date: 2026-11-07.
- Decision: no local e2e red run is required. Rationale: the owner excluded local execution; helper tests provide red-green evidence, the first dev run provides live evidence, and EP-13's credential-free promotion harness proves failed dev verification blocks promotion. Date: 2026-11-07.
- Decision: leave rate limits out of the deployed suite. Rationale: dev allows two API instances (`api_max_instances = 2`) and `@fastify/rate-limit` counts per process, so 61 nearby or 21 search requests spread across instances can all succeed and fail a healthy promotion gate. `services/api/test/rateLimit.test.ts` and `services/api/test/trip/routes.test.ts` already prove the exact 60 and 20 per-minute limits against a single process. Date: 2026-11-07.
- Decision: compare D4/D5 counts only when both responses have the same `snapshot.fetchedAt`, retrying the nearby/ID pair at most three times within a shared 25-second deadline when timestamps differ. Rationale: live refreshes may legitimately change counts; equal-snapshot count mismatches must still fail immediately, and continuous churn must fail with a safe code instead of skipping assertions. Date: 2026-11-07.
- Decision: D7 asserts at least one place with a nonempty name, a string-or-null address, and in-range coordinates instead of a place ID. Rationale: the public `Place` contract has no ID. Date: 2026-11-08.
- Decision: D6 and D7 assert only behavior that holds for both maps providers, using the query `navy`. Rationale: dev now runs Apple Maps, and the fake fixture also matches `navy`. Date: 2026-11-08.
- Decision: failure lines take the form `FAIL <scenario>: <CODE>`, where `CODE` is a `FailureCode` value carried as the message of an `E2eFailure`; any other error prints plain `FAIL <scenario>`. Skipped tests print `NOT_RUN`, and hook, collection, unhandled, or empty-run errors print `FAIL setup: <code or SETUP_FAILED>`. `SAFE_REPORTER_LINE` is exported for EP-13's adapter filter. Rationale: static codes make failures diagnosable without exposing request or response data. Scenarios therefore use `ensure(condition, code)` instead of `expect`. Date: 2026-11-08.
- Decision: D5's absent-ID check is its own test, `station-not-found`. Rationale: the paired check can use its whole 25-second budget, and the 30-second test timeout must still cover the extra request. Date: 2026-11-08.
- Decision: D1 also reads `snapshots/<fetchedAt without milliseconds>Z` through `getAll` with a field mask of `fetchedAt` and `stationCount`, and requires its count to match `stations/latest`. Rationale: the job writes both documents in one batch, and the history copy survives later refreshes for 24 hours, so this check cannot race the scheduler. A field mask is the Node SDK's equivalent of `select` for a single document. Date: 2026-11-08.
- Decision: `loadDeployedConfig` also returns a top-level `projectId`, used for Firestore, alongside `appCheck.projectId`. Rationale: readability; both come from `GCP_PROJECT_ID`. Date: 2026-11-08.
- Decision: shape validators are handwritten and do not use zod, `@chidock/shared`, or API schemas. Rationale: sharing the producer's schema would hide the contract drift this suite exists to catch. Date: 2026-11-08.
- Decision: ran `test:deployed` manually against dev at the owner's explicit request, using read-only Terraform outputs and existing Google credentials. Rationale: the owner asked for live confirmation before EP-13 exists; the suite only reads Firestore and sends API requests. Cloud Deploy remains the sole automated runner, and this does not change the general local/CI exclusion. Date: 2026-11-08.

## Outcomes & Retrospective

The `@chidock/e2e` package is implemented: 81 helper unit tests run in `pnpm test`, and the D1–D8 deployed suite is ready for EP-13's Cloud Deploy dev verification. A real Vitest run with the safe reporter wrote only scenario names and static codes to stdout, even with URLs, coordinates, search text, and tokens in assertions, errors, test titles, and `console.log`. The deployed suite has not run against dev; that live acceptance and the blocked-promotion check belong to EP-13. Writing scenarios with `ensure` and static codes instead of `expect` keeps failures diagnosable without exposing data.

## Context and Orientation

The refresh job writes `stations/latest` and `snapshots/<id>` in dev Firestore. The API reads only `stations/latest` and exposes `/health` plus nearby-station, station-by-ID, trip, and place-search endpoints. Dev refreshes every five minutes, enforces App Check on every `/v1/*` route, and uses Apple Maps since EP-09; the suite's assertions also hold for the fake provider. Existing authenticated smoke checks live in `services/api/scripts/smoke/`; EP-11's Postman collection supplies examples of safe live API requests and sanitized reporting.

EP-13 builds one API image and gives the release's `verify` alias the same digest. The image contains the full pnpm workspace after production pruning, so `@chidock/e2e` runtime tools must be production dependencies. EP-13's Cloud Deploy adapter executes and waits for `station-refresh`, runs authenticated smoke, and then invokes this package only when `CLOUD_DEPLOY_TARGET=chidock-dev`. It supplies:

- `API_URL` from exactly one `CLOUD_RUN_SERVICE_URLS` value;
- `GCP_PROJECT_ID` and `CLOUD_RUN_LOCATION` from Cloud Deploy;
- `FIREBASE_IOS_APP_ID` and `SMOKE_SERVICE_ACCOUNT` from Terraform deploy parameters;
- `APP_VERSION` as the 40-hex commit suffix of `CLOUD_DEPLOY_RELEASE=chidock-<sha>`.

The dev execution account already impersonates `appcheck-smoke`. EP-13 adds `roles/datastore.viewer` in dev only for snapshot assertions. No e2e identity receives Firestore write, scheduler, or prod data permissions.

The unit and Firestore integration suites continue to cover malformed feeds, failed writes, stale snapshots, and other cases that require controlled data. The deployed suite does not duplicate those destructive scenarios.

## Plan of Work

1. **Package shell.** Create private ESM workspace package `@chidock/e2e` under `e2e/`. Add scripts `typecheck` (`tsc -p tsconfig.json`), `test` (`vitest run --config vitest.config.ts`), and `test:deployed` (`vitest run --config vitest.deployed.config.ts`). Add production dependencies `@google-cloud/firestore@^9`, `vitest@^5`, and `vite@^8`; record exact installed versions. Do not add a root script, a build script, an emulator script, or a `scripts/ci/check.sh` invocation. EP-13's staged build context includes this package's `package.json`, TypeScript configs, `vitest.deployed.config.ts`, `src/**`, and `test/deployed/**`; keep every runtime file under those paths.

2. **Configuration and safe output.** Implement `loadDeployedConfig(env)` to require an HTTPS `API_URL`, nonempty project/app/signer values, a 40-hex `APP_VERSION`, and `CLOUD_RUN_LOCATION=us-central1`. Implement a Vitest reporter that emits only `PASS <scenario>` and `FAIL <scenario>` lines, never assertion diffs, response bodies, errors, URLs, or stack traces. EP-13's adapter additionally discards every child stdout/stderr line that does not match the safe reporter format and emits `FAIL e2e: suite failed` when the process exits nonzero without a safe failure line.

3. **Helpers.** Implement an HTTP helper with a ten-second timeout that returns status, selected headers, and JSON without logging the request. Implement an App Check helper that calls the existing `mintAppCheckToken` and passes the resulting token only in memory. Implement a Firestore helper using `new Firestore({ projectId })` that reads `stations/latest` and lists snapshot IDs/metadata only. Close clients in `afterAll`. Do not export write, delete, age, or clear helpers.

4. **Deployed scenarios.** Put tests in `e2e/test/deployed/*.test.ts`, with `fileParallelism: false`, 30-second test timeout, and 60-second hook timeout. Use fixed public Chicago landmarks only as request inputs; do not log those inputs. Read the first nearby station result to choose the station-by-ID input rather than hardcoding a live station ID.

   Implement the D4/D5 consistency check as one paired operation: issue a nearby request, validate D4, choose its first station, fetch that ID, and compare counts only if both `snapshot.fetchedAt` values match. If the timestamps differ, repeat both requests and select the first station from the new nearby response; never compare against an earlier attempt. Allow at most three pairs within a shared 25-second deadline, capping each HTTP timeout at the smaller of ten seconds and the remaining budget. On exhausted attempts or deadline, fail with the static code `SNAPSHOT_CHANGED`, without timestamps or response data in output. A count mismatch with equal timestamps, an HTTP failure, or an invalid response fails immediately; do not retry those failures. Keep the deliberately absent-ID 404 assertion independent of this retry loop.

5. **Test-layer documentation.** Update `docs/agents/TESTING.md` to distinguish unit, single-service integration, dev-only e2e, authenticated smoke, and manual Postman checks. State explicitly that e2e is invoked only by Cloud Deploy dev verification and must not be added to local or PR check scripts. Add `e2e/` to the `AGENTS.md` layout as “Dev-only end-to-end verification (run by Cloud Deploy)” and do not add a local e2e command.

## Concrete Steps

All agent commands run from the repository root and are credential-free. They never run `test:deployed`.

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-12-e2e-tests
# After creating the package shell:
pnpm install

# Red, then green for pure helpers and the safe reporter:
pnpm --filter @chidock/e2e run test
pnpm --filter @chidock/e2e run typecheck

# Final local validation; none of these commands executes the deployed e2e suite.
pnpm lint
pnpm typecheck
pnpm test
pnpm test:integration
bash scripts/ci/check.sh
git diff --check
```

The live `test:deployed` script is invoked only by EP-13's Cloud Deploy adapter through the image's Vitest entrypoint. Do not run it from a developer shell, PR workflow, or local check script. The human acceptance is EP-13's dev rollout and failed-promotion negative check; it needs no local credentials or emulator.

## Validation and Acceptance

Pure helpers follow red-green-refactor. Configuration tests must reject missing values, non-HTTPS URLs, malformed versions, and a non-dev region. HTTP/App Check tests use fakes to prove timeouts, in-memory token handling, and sanitized errors. Reporter tests include assertion text containing a coordinate, search value, URL, and token sentinel and prove none reaches output. Firestore tests prove the helper exposes reads only. Each test first fails on an assertion against a stub, then passes.

The D4/D5 paired-operation helper has focused tests with fake HTTP responses and a fake clock: equal timestamps and counts pass; different timestamps and changed counts cause a fresh pair and then pass when that pair agrees; equal timestamps with mismatched counts fail without retry; HTTP/shape failures fail without retry; persistent timestamp changes stop after three pairs or the 25-second deadline and emit only `SNAPSHOT_CHANGED`. Assert that retried ID requests use the latest nearby station and that request timeouts respect the remaining deadline. These helper tests do not invoke the deployed suite.

The deployed suite has these scenarios, all against dev. Rate limits are excluded because dev can run two API instances with separate in-memory counters; the API unit tests cover the exact thresholds.

| Scenario                | Expected evidence                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1 refresh and snapshot | After EP-13's refresh execution, `stations/latest` has `stationCount >= 1500`, a recent `fetchedAt`, and the expected station-record shape; at least one history snapshot exists. No test writes data.                                                                                                                                                                             |
| D2 health and version   | `/health` returns 200 with `ok: true` and the release's full 40-hex `APP_VERSION`.                                                                                                                                                                                                                                                                                                 |
| D3 App Check            | `/v1/stations/nearby` without a token returns 401 `APP_CHECK_REQUIRED`; the same request with a freshly minted token succeeds.                                                                                                                                                                                                                                                     |
| D4 nearby stations      | A pickup request with `min=1` returns a nonempty array with required station/count fields, ascending distances, `stale: false`, and snapshot age at most 600 seconds.                                                                                                                                                                                                              |
| D5 station by ID        | The first station from a fresh D4 response can be fetched by ID with matching counts when both `snapshot.fetchedAt` values agree. Different timestamps retry the pair at most three times within 25 seconds; exhaustion fails with `SNAPSHOT_CHANGED`. Equal-timestamp count mismatches fail immediately. Independently, a deliberately absent ID returns 404 `STATION_NOT_FOUND`. |
| D6 trip                 | The public Loop-to-Navy-Pier request returns 200 with outcome `ok` or `walk_instead`; an `ok` result has distinct pickup/dropoff stations, three legs ordered walk/ride/walk, and a fresh snapshot.                                                                                                                                                                                |
| D7 place search         | The configured dev provider returns 200 and at least one result with a nonempty name and in-range coordinates (the `Place` contract has no ID).                                                                                                                                                                                                                                    |
| D8 validation           | An invalid latitude returns 400 `VALIDATION_ERROR`; no response body or request URL appears in test output.                                                                                                                                                                                                                                                                        |
| D9 safe reporting       | Passing and intentionally failing reporter fixtures emit only scenario names and safe failure codes, never URLs, coordinates, search values, tokens, response bodies, or stack traces.                                                                                                                                                                                             |

Local acceptance is complete when `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, and `bash scripts/ci/check.sh` pass without invoking `test:deployed`. Live acceptance requires a successful EP-13 dev rollout with D1–D8 passing and D9 proven by helper tests. A deliberately failing dev rollout must remain non-`SUCCEEDED`, and EP-13's promotion harness must reject it before creating a prod rollout. Never intentionally damage dev data to produce the negative case.

## Idempotence and Recovery

Pure unit tests are repeatable. The deployed suite reads the current snapshot and creates no Firestore documents, jobs, schedules, or configuration changes. If live availability changes a trip outcome, the test accepts the two successful public outcomes and smoke still rejects actual routing failures.

D4/D5 retries only pairs whose snapshot timestamps differ, within the fixed attempt and time limits. Retry exhaustion fails verification; it never reports a pass or skipped count assertion. Do not pause the scheduler or write snapshots to stabilize this check.

If the suite fails, Cloud Deploy marks dev verification and the rollout failed. Fix the code or configuration and rerun the same release to create a fresh dev rollout, or roll back dev with EP-13's runbook. Do not retry by skipping scenarios, weakening privacy checks, running the suite against prod, or promoting with a failed dev rollout.

## Artifacts and Notes

Review-fix validation on 2026-11-07: a Python standard-library check confirmed both revised plans have the twelve required sections in order and balanced code fences. `bash -n` passed for all three shell blocks across EP-12 and EP-13 after placeholder substitution; commands were parsed only. `git diff --check` passed. Documentation-only edits require no failing behavioral test under `docs/agents/TESTING.md`; no application, deployed e2e, or cloud checks were run.

Expected safe output from a passing dev run (file order may vary):

```text
PASS health-and-version
PASS app-check
PASS nearby-stations
PASS station-by-id
PASS station-not-found
PASS trip
PASS place-search
PASS validation
PASS refresh-and-snapshot
```

EP-13 records the Cloud Build build ID, Cloud Deploy dev rollout ID, safe PASS lines, and the negative promotion result. Do not record request URLs, coordinates, search text, tokens, raw SDK errors, or assertion response bodies.

Implementation evidence on 2026-11-08:

- Installed production dependencies: `@google-cloud/firestore@9.3.1`, `vitest@5.0.5`, `vite@8.3.4`.
- Red (`pnpm --filter @chidock/e2e run test` against stubs): `Test Files 7 failed (7)`, `Tests 79 failed | 2 passed (81)`. Every failure was an assertion, for example `expected [] to deeply equal [ 'PASS trip' ]`, `expected { stationId: '', attempts: +0 } to deeply equal ...`, `expected the call to throw`, and `expected "vi.fn()" to be called 1 times, but got 0 times`. No file failed to load.
- Green: `Test Files 7 passed (7)`, `Tests 81 passed (81)`; `pnpm --filter @chidock/e2e run typecheck` passes.
- `node e2e/node_modules/vitest/vitest.mjs list --config e2e/vitest.deployed.config.ts`, run from the repo root with an empty environment, listed eight `api.test.ts` tests and one `snapshot.test.ts` test and exited 0. Listing collects tests without running hooks or requests.
- A throwaway fixture in `/tmp` (deleted afterwards) ran real Vitest with `SafeReporter`. Its tests logged, asserted on, threw, and used as a title a URL, coordinate, search term, and token sentinel; one file's `beforeAll` threw `TOKEN_MINT_FAILED`. Stdout contained exactly the lines below, stderr was empty, and the exit code was 1:

```text
PASS health-and-version
FAIL station-by-id: SNAPSHOT_CHANGED
FAIL trip
FAIL place-search
PASS unnamed
FAIL validation: NOT_RUN
FAIL setup: TOKEN_MINT_FAILED
```

- `bash scripts/ci/check.sh` (outside the sandbox) exited 0: e2e 81, shared 155, refresh-job 64, and API 237 unit tests, both Firestore integration suites, and all CI and Terraform harnesses. Its log contains no `test:deployed` or deployed-config invocation.
- Manual live dev run (2026-11-08 01:20Z), requested by the owner: `pnpm --filter @chidock/e2e run test:deployed` exited 0 with exactly the nine expected PASS lines shown above. No request URLs, coordinates, search text, tokens, or response bodies were emitted.

## Interfaces and Dependencies

- **Package:** `@chidock/e2e` at `e2e/`, with `typecheck`, `test`, and `test:deployed`; no root e2e command and no CI invocation.
- **Runtime inputs:** `API_URL`, `GCP_PROJECT_ID`, `CLOUD_RUN_LOCATION`, `FIREBASE_IOS_APP_ID`, `SMOKE_SERVICE_ACCOUNT`, and `APP_VERSION`. `CLOUD_DEPLOY_TARGET=chidock-dev` is required by EP-13 before invocation.
- **Configuration:** `loadDeployedConfig(env): DeployedConfig` returns `{ apiUrl, projectId, appVersion, appCheck: { appId, projectId, serviceAccount } }` or throws `DeployedConfigError` (an `E2eFailure` with code `CONFIG_INVALID` and `variables` names only). `e2e/vitest.deployed.config.ts` pins `root` to `e2e/` and uses `fileParallelism: false`, 30-second tests, 60-second hooks, no retries, `silent: true`, and only `SafeReporter`.
- **Reporter contract:** `e2e/src/reporter.ts` exports `SafeReporter` and `SAFE_REPORTER_LINE = /^(PASS|FAIL) [a-z0-9-]+(: [A-Z_]+)?$/`. Scenario names are the `Scenario` enum values; codes are the `FailureCode` enum values in `e2e/src/failure.ts`.
- **Helpers:** `createApiClient`, `expectStatus`, `expectError` (`src/http.ts`); `createAppCheckTokenProvider` (`src/appCheck.ts`); `createSnapshotReader` and `historyDocumentId` (`src/firestore.ts`); shape validators (`src/shapes.ts`); `checkStationConsistency` (`src/stationPair.ts`).
- **Permissions:** dev-only `roles/datastore.viewer` for the Cloud Deploy execution account, plus its existing refresh execution and App Check signer impersonation. No write or prod grant.
- **Dependencies:** production `@google-cloud/firestore@^9`, `vitest@^5`, and `vite@^8`; the existing API smoke token-minting helper is the only service import.
- **Execution dependency:** EP-13 invokes `test:deployed` after refresh and authenticated smoke, and only in the dev verification container. Local checks and prod verification do not invoke it.
