# EP-12: End-to-end test harness

- **Depends on:** EP-02, EP-03, EP-04 (all done). Start after EP-11's pull request merges, because both plans edit the root `package.json` scripts and the `AGENTS.md` commands table.
- **Branch:** `codex/ep-12-e2e-tests`
- **Owns:** `e2e/**`, `docs/exec-plans/EP-12-e2e-tests.md`, this plan's row in `docs/exec-plans/README.md`
- **May also edit:** `pnpm-workspace.yaml` (add `e2e` to `packages`); root `package.json` (one `test:e2e` script); `scripts/ci/check.sh` (one `pnpm test:e2e` line); `AGENTS.md` (one commands row and one repo layout line); `docs/agents/TESTING.md` (a new "Test layers" section)
- **Human steps:** No

## Purpose / Big Picture

Today no test runs ChiDock the way it runs in the cloud. Unit tests replace Firestore with in-memory fakes. The two Firestore integration tests each check one side: the refresh job's test checks what it writes, and the API's test reads a document the test wrote itself. The smoke test and the Postman collection call an API that is already deployed or already running. So if the refresh job changed a field name in the snapshot document, every existing test would still pass while dev returned `503 SNAPSHOT_UNAVAILABLE`.

After this plan, `pnpm test:e2e` runs the real pipeline on one machine with no cloud credentials:

1. A small local web server plays the part of Divvy's GBFS feeds (GBFS, the General Bikeshare Feed Specification, is the public JSON format Divvy publishes station data in).
2. The compiled refresh job (`services/refresh-job/dist/main.js`) fetches those feeds and writes the snapshot into the Firestore emulator (a local copy of Firestore that ships with `firebase-tools` and needs Java 21).
3. The compiled API (`services/api/dist/server.js`) runs as its own process, reads that snapshot, and answers real HTTP requests.

The tests then check what a phone would see: nearest stations, trip plans, error codes, rate limits, and App Check rejection. They also check what the operator would see: the job's exit code and log events, the Firestore documents, and logs that never contain coordinates or search text. The same suite runs in CI on every pull request and before every dev deploy, because `scripts/ci/check.sh` gains one line.

"End-to-end" (e2e) in this repo means exactly this: every ChiDock process is real and compiled, and only the outside world is replaced (Divvy by the local feed server, Google Firestore by its emulator, Apple Maps by the API's built-in fake provider). The plan also adds a "Test layers" section to `docs/agents/TESTING.md`, so agents know which layer a new test belongs in.

## Progress

- [ ] Confirm EP-02, EP-03, and EP-04 are `done` and EP-11's pull request is merged; create `codex/ep-12-e2e-tests` from an up-to-date `main`.
- [ ] Package shell: `e2e/package.json`, `e2e/tsconfig.json`, `e2e/vitest.config.ts`, `e2e/vitest.e2e.config.ts`; add `e2e` to `pnpm-workspace.yaml`; run `pnpm install`; add the root `test:e2e` script. `pnpm typecheck` and `pnpm lint` pass.
- [ ] Fixture feeds (`e2e/src/fixtures.ts`): write `e2e/test/unit/fixtures.test.ts`, observe it fail against a stub that returns empty station arrays, implement, observe it pass.
- [ ] Privacy scanner (`e2e/src/privacy.ts`): write `e2e/test/unit/privacy.test.ts`, observe it fail against a stub that returns `[]`, implement, observe it pass.
- [ ] Harness: `e2e/src/gbfsServer.ts`, `e2e/src/processes.ts`, `e2e/src/firestore.ts`, `e2e/src/http.ts`.
- [ ] Pipeline scenarios P1–P9 in `e2e/test/pipeline.e2e.test.ts`, with the red checks described in Validation and Acceptance.
- [ ] Failure scenarios F1–F8 in `e2e/test/failures.e2e.test.ts`.
- [ ] Guard scenarios G1–G4 in `e2e/test/guards.e2e.test.ts`.
- [ ] Smoke scenario S1 in `e2e/test/smoke.e2e.test.ts`.
- [ ] Privacy scenario V1 in `e2e/test/privacy.e2e.test.ts`.
- [ ] Contract-drift red check: temporarily rename a field in the refresh job's Firestore writer, observe the pipeline scenarios fail, revert, observe them pass.
- [ ] Wire into CI: add `pnpm test:e2e` to `scripts/ci/check.sh`; `bash scripts/ci/check.sh` exits 0.
- [ ] Docs: the "Test layers" section in `docs/agents/TESTING.md`; the `AGENTS.md` commands row and repo layout line.
- [ ] Run every check in Validation and Acceptance; record evidence in Artifacts and Notes; set the index status to `done`; with the owner's approval, commit, push, and open the pull request.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: The harness starts the compiled services (`node services/api/dist/server.js`, `node services/refresh-job/dist/main.js`), not the TypeScript sources. Rationale: the container images run compiled output, and compiled `@chidock/shared` resolves through its `default` export condition, which no other test exercises. `pnpm test:e2e` builds first, so it cannot run stale output. Date: 2026-11-07.
- Decision: The suite lives in a new private workspace package `@chidock/e2e` at the top-level `e2e/` folder, separate from both services. Rationale: it treats both services as black boxes and must not import their internals; a package of its own gives it its own Vitest config and dependencies without touching either service. Date: 2026-11-07.
- Decision: Tests import nothing from `services/**`. They assert response codes, error codes, and log events as literal strings. Rationale: `docs/agents/STYLE.md` says tests that check wire output assert literal strings; importing the services' enums would hide a renamed value. Date: 2026-11-07.
- Decision: Use Vitest and the Firestore emulator, which the repo already uses, and no separate e2e framework such as Playwright. Rationale: the backend has no browser UI; the behavior under test is HTTP, processes, and Firestore, which Node's `fetch` and `child_process` cover. Date: 2026-11-07.
- Decision: Child processes get a fresh environment containing only `PATH`, `FIRESTORE_EMULATOR_HOST`, and the variables the scenario sets; the smoke scenario (S1) also passes `HOME`, which `pnpm` needs to find its configuration. Rationale: an inherited `K_SERVICE`, `GOOGLE_APPLICATION_CREDENTIALS`, or `GCP_PROJECT_ID` from the developer's shell could make a run reach real Google services or change the API's behavior. Date: 2026-11-07.
- Decision: The API listens on `PORT=0` (any free port), and the harness reads the actual port from the API's `server_started` log line. Rationale: the Firestore emulator already uses port 8080, the API's default, and fixed ports collide when developers run other services. Date: 2026-11-07.
- Decision: The harness writes to the emulator directly in exactly two places: clearing the `stations` and `snapshots` collections between scenarios, and moving `stations/latest.fetchedAt` back 900 seconds for the stale scenario (F7). Rationale: the processes take the real clock, so a stale snapshot cannot be produced by running the job. The service boundary in `docs/agents/GUARDRAILS.md` applies to the API service; test setup is not the API. Date: 2026-11-07.
- Decision: Test files run one at a time (`fileParallelism: false`). Rationale: every scenario shares the emulator's `stations/latest` document. Date: 2026-11-07.
- Decision: The App Check scenario (G1) checks only the missing-token case. Rationale: rejecting a present but invalid token needs Firebase's public signing keys from the internet, and the suite must run offline. The invalid-token path stays covered by `services/api/test/appCheck.test.ts` and the deployed smoke test. Date: 2026-11-07.
- Decision: S1 runs the existing smoke script (`pnpm --filter @chidock/api run smoke`) against the local stack. The Postman collection is not run here. Rationale: running smoke here proves it passes against a real pipeline, so a dev smoke failure points at the environment and not the script. The Postman local environment targets the fixed port 8080 and checks a file snapshot; EP-11 already covers it in-process. Date: 2026-11-07.
- Decision: The red step for most scenarios temporarily changes the scenario's expected value and observes an assertion failure, then restores it. Four scenarios get a stronger red step that temporarily breaks the system under test (see Validation and Acceptance). Rationale: these scenarios describe behavior that already exists, so writing the test first cannot fail on missing behavior; `docs/agents/TESTING.md` asks for an observed failure caused by the assertion, not by setup. Sabotage edits are never committed. Date: 2026-11-07.

## Outcomes & Retrospective

Not started.

## Context and Orientation

ChiDock has two backend processes that share one Firestore document. The **refresh job** (`services/refresh-job`, EP-02) runs on a schedule, fetches Divvy's two GBFS feeds (`station_information.json` and `station_status.json`), merges them with `mergeFeeds` from `packages/shared/src/merge.ts`, validates the result, and writes it in one batch to `stations/latest` plus a history copy in `snapshots/<id>` (`services/refresh-job/src/writers/firestore.ts`). The document ID is `snapshotDocumentId(fetchedAt)`, the ISO time without milliseconds, and the copy has `expireAt` 24 hours after `fetchedAt`. A failed run writes nothing, so the previous snapshot stays in place (`services/refresh-job/src/run.ts`). The job exits 0 after logging `{"event":"snapshot_written", "stationCount": N, "fetchedAt": "<ISO>", ...}`, or exits 1 after logging `{"event":"refresh_failed","reason":"<REASON>"}`. The reasons are in `services/refresh-job/src/errors.ts`.

The **API** (`services/api`, EP-03 and EP-04) is a Fastify server that only reads `stations/latest` (`services/api/src/snapshot/firestoreStore.ts`) on every request, with no caching. It never writes Firestore and never calls Divvy (`docs/agents/GUARDRAILS.md`). Its endpoints:

- `GET /health` returns `{ok: true, version}`, without App Check.
- `GET /v1/stations/nearby?lat&lng&mode&min&limit` returns `{stations, snapshot}`. A station counts as usable when it is open for the mode (renting for pickup, returning for dropoff), reported within 3600 seconds (`FRESHNESS_SECONDS`), and has at least `min` bikes or docks (default 2). Results are sorted by straight-line distance.
- `GET /v1/stations/:id?mode&min` returns one station; `meetsThreshold` is present only when `mode` is given.
- `GET /v1/trip?from=lat,lng&to=lat,lng&minBikes&minDocks` returns an `outcome` (`ok`, `walk_instead`, `destination_outside_service_area`, `origin_outside_service_area`), `pickup`, `dropoff`, `legs`, `warnings`, and `snapshot`. Selection rules are in `packages/shared/src/selection.ts`: the pickup is the nearest usable station within 400 m that meets the threshold. If none does, it is the station within 400 m with the most bikes, plus a `LOW_AVAILABILITY_*` warning. If none of those exists either, it is the nearest station that meets the threshold, plus a `FAR_*` warning. If no station is usable at all, the API returns `503 NO_USABLE_STATION`. A point with no station of any status within 1500 m is outside the service area.
- `GET /v1/places/search?q` searches the fake provider's 15 fixed Chicago landmarks (`services/api/src/maps/places.fixture.ts`) when `MAPS_PROVIDER=fake`.
- `snapshot` is `{fetchedAt, ageSeconds, stale}`; `stale` is true above 600 seconds. A missing snapshot gives `503 SNAPSHOT_UNAVAILABLE`.
- `/v1/*` is rate limited to 60 requests per minute per client IP, and `/v1/places/search` additionally to 20, both in the process's memory. Over the limit, the API returns `429 RATE_LIMITED`.
- **App Check** is Firebase's check that a request comes from the real iOS app. It is enforced when `APP_CHECK_ENFORCED=true`. A request without the `X-Firebase-AppCheck` header gets `401 APP_CHECK_REQUIRED` before any token check happens. Off Cloud Run (no `K_SERVICE`), `APP_CHECK_ENFORCED=false` is allowed.
- On start, the API logs `{"event":"server_started","port":N,"version":"..."}`. On `SIGTERM` it closes and exits 0. Request log lines contain only method, route pattern, status code, and latency (`services/api/src/logging.ts`).

Configuration is read from environment variables (`services/refresh-job/src/config.ts`, `services/api/src/config.ts`). The refresh job uses `SNAPSHOT_WRITER=firestore`, `GCP_PROJECT_ID`, `GBFS_STATION_INFORMATION_URL`, `GBFS_STATION_STATUS_URL`, and `FETCH_TIMEOUT_MS`. The API uses `PORT`, `SNAPSHOT_STORE=firestore`, `GCP_PROJECT_ID`, `APP_CHECK_ENFORCED`, `MAPS_PROVIDER`, `APP_VERSION`, and `LOG_LEVEL`. Both Firestore clients talk to the emulator when `FIRESTORE_EMULATOR_HOST` is set; `firebase emulators:exec` sets it for the command it wraps. The emulator settings (`127.0.0.1:8080`, single project mode) are in `firebase.json`, and the integration tests use the project ID `demo-chidock`; a `demo-` project never reaches real Google services.

Existing test layers, all run by `scripts/ci/check.sh` in the `pr-checks` and `deploy-dev` workflows (`.github/workflows/ci.yml`, which installs Node 24 and Java 21):

- `pnpm test`: Vitest unit tests in each package.
- `pnpm test:integration`: `*.int.test.ts` against the Firestore emulator, one package at a time.
- `services/api/scripts/smoke.ts` (`pnpm --filter @chidock/api run smoke`): four endpoint checks against a deployed API. It reads `API_URL` and `SMOKE_EXPECT_APP_CHECK` (`services/api/scripts/smoke/config.ts`) and prints `PASS <check>` or `FAIL <check>: <reason>`.
- `pnpm postman` (EP-11): a Postman collection for manual and dev testing.

Workspace packages resolve `@chidock/shared` to TypeScript source in tests through the `@chidock/source` export condition (`packages/shared/package.json`, `services/api/vitest.config.ts`), and to `dist/` in compiled code. Vitest must drop Vite's `module` condition for `@google-cloud/firestore` to load; copy the `nodeConditions` helper from `services/api/vitest.config.ts`.

The agent sandbox denies binding network ports (EP-11, Surprises & Discoveries). The fake feed server, the API process, and the emulator all bind ports, so run `pnpm test:e2e` and `scripts/ci/check.sh` outside the sandbox. They need no credentials.

## Plan of Work

**Package shell.** Create `e2e/package.json` as `@chidock/e2e` (`private`, `"type": "module"`), with:

- the scripts `typecheck` (`tsc -p tsconfig.json`), `test` (`vitest run`, harness unit tests only), and `test:e2e` (`firebase --config ../firebase.json emulators:exec --only firestore --project demo-chidock "vitest run --config vitest.e2e.config.ts"`);
- `@chidock/shared` (`workspace:*`) and `@google-cloud/firestore@^9` as dev dependencies.

Give the package no `build` script, so `pnpm build` skips it. `e2e/tsconfig.json` extends `../tsconfig.base.json`, sets `noEmit`, and includes `src`, `test`, and both Vitest configs. `e2e/vitest.config.ts` includes `test/unit/**/*.test.ts`. `e2e/vitest.e2e.config.ts` reuses its `resolve` and `ssr` settings, includes `test/**/*.e2e.test.ts`, and sets `fileParallelism: false`, `testTimeout: 30000`, and `hookTimeout: 60000`.

Add `- e2e` to `packages` in `pnpm-workspace.yaml`, and add the root script `"test:e2e": "pnpm build && pnpm --filter @chidock/e2e run test:e2e"`. Root `pnpm test` and `pnpm typecheck` pick up the new package automatically.

**Fixture feeds** (`e2e/src/fixtures.ts`). `buildFeeds(nowSeconds, overrides)` returns GBFS 2.3 `station_information` and `station_status` bodies for seven stations. They are placed so each selection rule has exactly one expected answer for the fixed test points:

- `LOOP`: `41.8781,-87.6298`, the same origin the smoke test uses
- `NAVY_PIER`: `41.8917,-87.6086`
- `OHARE`: `41.9742,-87.9073`, with no station within 1500 m

Every `last_reported` is `nowSeconds - 30` except `LoopSilent`, and both feeds set `last_updated` to `nowSeconds - 10` and `ttl` to 60. Records follow the field set of `sampleStationStatusFeed` in `packages/shared/src/testing/feeds.ts`: `num_bikes_available`, `num_ebikes_available`, `num_docks_available`, `is_installed: 1`, `is_renting`, `is_returning`, and `last_reported`. Overrides replace `bikes` or `docks` for named stations. The fixture uses public street corners, and none of its coordinates equals a test input point.

| ID (`FixtureStation`) | Name | lat, lng | Capacity | Bikes (e-bikes) | Docks | Renting / returning | Reported | Distance from LOOP / NAVY_PIER |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `e2e-loop-full-dock` (`LoopFullDock`) | State St & Jackson Blvd | 41.8779, -87.6278 | 5 | 5 (1) | 0 | yes / yes | now − 30 s | 167 m / 2209 m |
| `e2e-loop-low-bikes` (`LoopLowBikes`) | Dearborn St & Adams St | 41.8800, -87.6295 | 12 | 1 (0) | 11 | yes / yes | now − 30 s | 213 m / 2165 m |
| `e2e-loop-closed` (`LoopClosed`) | Clark St & Jackson Blvd | 41.8783, -87.6312 | 15 | 8 (0) | 7 | no / no | now − 30 s | 118 m / 2392 m |
| `e2e-loop-silent` (`LoopSilent`) | Federal St & Jackson Blvd | 41.8786, -87.6292 | 20 | 10 (0) | 10 | yes / yes | now − 7200 s | 75 m / 2243 m |
| `e2e-pier-full-dock` (`PierFullDock`) | Streeter Dr & Grand Ave | 41.8921, -87.6118 | 10 | 10 (0) | 0 | yes / yes | now − 30 s | 2155 m / 269 m |
| `e2e-pier-open` (`PierOpen`) | Lake Shore Dr & Ohio St | 41.8912, -87.6112 | 15 | 4 (0) | 11 | yes / yes | now − 30 s | 2120 m / 222 m |
| `e2e-info-only` (`InfoOnly`) | Columbus Dr & Randolph St | 41.8855, -87.6201 | 10 | — | — | — | absent from `station_status` | — |

Six of seven stations match, above the job's 50% `MIN_MATCHED_RATIO`.

**Privacy scanner** (`e2e/src/privacy.ts`). `findPrivateData(lines, forbidden)` returns one violation per line that contains any forbidden string (case-insensitive), or a query string (the regular expression `/[?&][A-Za-z_]+=/`). A violation reports the line's index and the matched rule name, never the line itself, so failure output does not echo coordinates. `PRIVATE_TEST_INPUTS` exports the forbidden strings used by the scenarios: the six coordinates of `LOOP`, `NAVY_PIER`, and `OHARE` as written in requests (`41.8781`, `-87.6298`, `41.8917`, `-87.6086`, `41.9742`, `-87.9073`), and the search text `navy`.

**Fake feed server** (`e2e/src/gbfsServer.ts`). `startGbfsServer()` listens on `127.0.0.1:0` with `node:http` and serves `/station_information.json` and `/station_status.json`. By default each request returns `200` and `buildFeeds(now, overrides)` computed at request time. `setOverrides` changes the default bodies, `respondWith(path, responder)` replaces one feed's behavior (a status, a raw body, or a delay), and `reset()` restores the defaults and clears the request log. The server records each request's path and `user-agent`.

**Processes** (`e2e/src/processes.ts`). Both helpers fail fast with `FIRESTORE_EMULATOR_HOST is not set; run pnpm test:e2e` when that variable is missing. Both spawn `process.execPath` with the repo root as the working directory and the minimal environment from the Decision Log, and both capture stdout and stderr as lines.

- `runRefreshJob(gbfs, env)` runs `services/refresh-job/dist/main.js` with `SNAPSHOT_WRITER=firestore`, `GCP_PROJECT_ID=demo-chidock`, both feed URLs pointing at the fake server, and `FETCH_TIMEOUT_MS=1000`. It resolves with the exit code and lines, and kills the job after 20 seconds.
- `startApi(options)` runs `services/api/dist/server.js` with `PORT=0`, `SNAPSHOT_STORE=firestore`, `GCP_PROJECT_ID=demo-chidock`, `MAPS_PROVIDER=fake`, `APP_VERSION=e2e`, `LOG_LEVEL=info`, and `APP_CHECK_ENFORCED` (default `false`). It waits up to 15 seconds for the `server_started` line and returns `{baseUrl, lines, stop()}`. `stop()` sends `SIGTERM` and resolves with the exit code; when startup fails, the error includes the captured stderr.

`e2e/src/http.ts` exports `getJson(baseUrl, path, query, headers)`, which returns `{status, body, headers}` with a 10-second timeout.

**Firestore helpers** (`e2e/src/firestore.ts`). `harnessFirestore()` returns `new Firestore({ projectId: 'demo-chidock' })`. The module also exports:

- `clearSnapshots(db)`, which runs `recursiveDelete` on `stations` and `snapshots`;
- `readLatest(db)` and `listHistory(db)`, which return the raw documents;
- `ageLatest(db, seconds)`, which updates only `stations/latest.fetchedAt` to now minus `seconds`.

**Scenarios.** Each test file starts what it needs in `beforeAll`, clears Firestore in `beforeEach` where noted, and stops every process and terminates the Firestore client in `afterAll`. The exact inputs and outputs are in Validation and Acceptance.

**CI and docs.** Add `pnpm test:e2e` to `scripts/ci/check.sh` directly after `pnpm test:integration`; the workflows already install Java 21. Add a "Test layers" section to `docs/agents/TESTING.md` that names the five layers and when to add a test to each:

- unit: logic, with fakes;
- integration: one service against the emulator;
- e2e: behavior that crosses the job, Firestore, and the API, or a process-level behavior such as config, ports, signals, or logs;
- smoke: deployed health, run by `deploy-dev` and `promote-prod`;
- Postman: manual exploration and dev checks.

The section should also say that e2e and other port-binding tests must run outside the agent sandbox. Add a `pnpm test:e2e` row to the `AGENTS.md` commands table ("End-to-end tests: compiled job and API against the Firestore emulator (needs Java 21)") and an `e2e/` line to its repo layout block.

## Concrete Steps

From the repo root:

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-12-e2e-tests
# after creating e2e/package.json and editing pnpm-workspace.yaml
pnpm install
pnpm typecheck && pnpm lint
```

Harness unit tests (no emulator, no ports):

```sh
pnpm --filter @chidock/e2e run test
# red (stubs): fixtures.test.ts and privacy.test.ts fail on assertions
# green: all tests in test/unit pass
```

Full suite, outside the agent sandbox:

```sh
pnpm test:e2e
# expected tail:
#  Test Files  5 passed (5)
#       Tests  N passed (N)
```

Focused run while iterating (build once, then one file):

```sh
pnpm build
pnpm --filter @chidock/e2e exec firebase --config ../firebase.json emulators:exec --only firestore --project demo-chidock "vitest run --config vitest.e2e.config.ts test/pipeline.e2e.test.ts"
```

Final checks:

```sh
bash scripts/ci/check.sh
```

## Validation and Acceptance

**Harness unit tests** (`pnpm --filter @chidock/e2e run test`):

- `e2e/test/unit/fixtures.test.ts`: `buildFeeds(1_800_000_000)` parses with `parseStationInformation` and `parseStationStatus` from `@chidock/shared`. `mergeFeeds` gives `stationCount` 6 and exactly the six matched IDs from the fixture table. `LoopSilent` has `lastReported` 1_799_992_800, every other station 1_799_999_970. An override `{ [LoopLowBikes]: { bikes: 3 } }` changes only that station. Red: a stub that returns feeds with empty `stations` arrays fails on the count.
- `e2e/test/unit/privacy.test.ts`: flags a line containing `41.8781`; flags `"NAVY"` case-insensitively; flags `GET /v1/trip?from=1,2`; returns `[]` for `{"event":"request","method":"GET","route":"/v1/trip","statusCode":200}`; never includes the line text in a violation. Red: a stub returning `[]` fails the first three cases.

**Pipeline** (`e2e/test/pipeline.e2e.test.ts`). `beforeAll` starts the feed server, clears Firestore, runs the job once, and starts the API.

| # | Input | Expected |
| --- | --- | --- |
| P1 | the first job run | exit code 0; the last log line has `event: "snapshot_written"` and `stationCount: 6`; the feed server saw one request to each feed, each with `user-agent: chidock-refresh-job` |
| P2 | read `stations/latest` and `snapshots` | `latest.stationCount` is 6; `snapshots` holds exactly one document, whose ID is `snapshotDocumentId(fetchedAt)` and whose `expireAt` is `fetchedAt` + 86 400 000 ms |
| P3 | `GET /health` | 200 `{"ok":true,"version":"e2e"}` |
| P4 | `GET /v1/stations/nearby?lat=41.8781&lng=-87.6298&mode=pickup` | 200; station IDs `[e2e-loop-full-dock, e2e-pier-open, e2e-pier-full-dock]`; `distanceMeters` ascending; `snapshot.stale` false; `snapshot.ageSeconds` ≤ 60; `snapshot.fetchedAt` equals P1's logged `fetchedAt` |
| P5 | the same with `min=1`, then with `mode=dropoff` | `[e2e-loop-full-dock, e2e-loop-low-bikes, e2e-pier-open, e2e-pier-full-dock]`; then `[e2e-loop-low-bikes, e2e-pier-open]` |
| P6 | `GET /v1/stations/e2e-loop-full-dock` with `mode=dropoff`, `mode=pickup`, no mode; `GET /v1/stations/e2e-info-only` | `meetsThreshold` false, `bikes` 5, `ebikes` 1, `docks` 0; then `meetsThreshold` true; then no `meetsThreshold` key; then 404 `STATION_NOT_FOUND` |
| P7 | `GET /v1/trip?from=41.8781,-87.6298&to=41.8917,-87.6086`; the same with `minBikes=6`; `to=41.9742,-87.9073` | outcome `ok`, pickup `e2e-loop-full-dock`, dropoff `e2e-pier-open`, leg kinds `[walk, ride, walk]`, warnings `[]`; then pickup `e2e-loop-full-dock` with warnings `[LOW_AVAILABILITY_PICKUP]`; then outcome `destination_outside_service_area`, `pickup` null, `legs` `[]` |
| P8 | `GET /v1/places/search?q=navy` | 200; `places[0].name` is `Navy Pier` |
| P9 | wait until the clock's second changes (so the history IDs differ), set override `LoopLowBikes` bikes 3, run the job again, repeat P4 | exit 0; IDs `[e2e-loop-full-dock, e2e-loop-low-bikes, e2e-pier-open, e2e-pier-full-dock]`; `snapshot.fetchedAt` later than in P4; `snapshots` holds two documents. This shows the API reads fresh data on every request |

**Failures** (`e2e/test/failures.e2e.test.ts`). `beforeAll` starts the feed server and one API; `beforeEach` clears Firestore and resets the feed server.

| # | Setup | Expected |
| --- | --- | --- |
| F1 | empty Firestore | `GET /v1/stations/nearby` (LOOP, pickup) and `GET /v1/trip` (LOOP to NAVY_PIER) return 503 `SNAPSHOT_UNAVAILABLE`; `GET /health` returns 200 |
| F2 | a good run, then `station_status` returns 503 | second run exits 1, last line `event: "refresh_failed"`, `reason: "HTTP_STATUS"` |
| F3 | a good run, then `station_information` returns 200 with body `not json` | exit 1, `reason: "INVALID_JSON"` |
| F4 | a good run, then `station_status` returns 200 with `{"data":{}}` | exit 1, `reason: "INVALID_SHAPE"` |
| F5 | a good run, then `station_status` lists only `e2e-loop-full-dock` | exit 1, `reason: "TOO_FEW_MATCHED"` |
| F6 | a good run, then `station_status` waits 3000 ms before answering | exit 1, `reason: "NETWORK"` |
| F7 | a good run, then `ageLatest(db, 900)` | nearby returns 200 with stations, `snapshot.stale` true, `ageSeconds` ≥ 900 |
| F8 | override `PierOpen` docks 0 and `LoopLowBikes` docks 0, then a good run | `GET /v1/trip` LOOP to NAVY_PIER returns 503 `NO_USABLE_STATION` |

For F2–F6, `stations/latest.fetchedAt` and `stationCount` equal their values after the good run, `snapshots` still holds one document, and nearby still returns 200 with that `fetchedAt`. F2–F6 are one table-driven test.

**Guards** (`e2e/test/guards.e2e.test.ts`). Each guard starts its own API, so rate-limit counters start at zero.

- G1: an API with `APP_CHECK_ENFORCED=true`. `GET /v1/stations/nearby` without the header returns 401 `APP_CHECK_REQUIRED`; `GET /health` returns 200.
- G2: 60 `GET /v1/stations/nearby` requests return statuses other than 429; the 61st returns 429 `RATE_LIMITED`.
- G3: 20 `GET /v1/places/search?q=navy` requests return 200; the 21st returns 429 `RATE_LIMITED` with a `retry-after` header.
- G4: `stop()` resolves with exit code 0, and the API's lines include `event: "server_stopping"` with `signal: "SIGTERM"`.

**Smoke** (`e2e/test/smoke.e2e.test.ts`). S1: after a good job run and with an API running, spawn `pnpm --filter @chidock/api run smoke` with `API_URL=<baseUrl>`, `SMOKE_EXPECT_APP_CHECK=false`, `PATH`, and `HOME`. Its `PASS` and `FAIL` lines, in order, are exactly these four, and it exits 0:

- `PASS health`
- `PASS nearby (stations=3, snapshotAge=<n>s)`
- `PASS trip (outcome=ok)`
- `PASS places-search`

**Privacy** (`e2e/test/privacy.e2e.test.ts`). V1: run the job, start the API, and make every P4–P8 request plus one invalid request (`lat=999`, expecting 400 `VALIDATION_ERROR`). `findPrivateData(jobLines + apiLines, PRIVATE_TEST_INPUTS)` returns `[]`. At least one API line has `event: "request"` and `route: "/v1/trip"`, and no API line has a `url` key.

**Stronger red checks.** Run each of these once, record the observed failure in Artifacts and Notes, and revert the edit with `git restore`. None is committed.

1. Contract drift: in `services/refresh-job/src/writers/firestore.ts`, write `stationTotal` instead of `stationCount`, then run `pnpm test:e2e`. Expect P4–P9 to fail with 503 (the API's `parseSnapshot` rejects the document) while every unit and integration test still passes.
2. Retention: in `services/refresh-job/src/run.ts`, move `writer.write` above the matched-ratio check. Expect F5 to fail on the unchanged `fetchedAt`.
3. Privacy: in `services/api/src/logging.ts`, add `url: request.url` to the request log. Expect V1 to fail, reporting the violated rule without printing the line.
4. Shutdown: in `e2e/src/processes.ts`, send `SIGKILL` instead of `SIGTERM`. Expect G4 to fail on the exit code.

Every other scenario gets its red step from a temporarily wrong expected value (for example P3 expecting `version: "dev"`), observed as an assertion failure.

**Repository checks.** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, `pnpm test:e2e`, and `bash scripts/ci/check.sh` all exit 0 outside the sandbox. A second `pnpm test:e2e` run right after the first also passes, which proves scenarios clean up after themselves.

## Idempotence and Recovery

Every step can be repeated. `pnpm test:e2e` rebuilds, starts a fresh emulator with no data, and clears Firestore between scenarios, so a failed run leaves nothing behind. If a run is interrupted and leaves a process on the emulator port, `lsof -i :8080` finds it; stop that process and run again. Spawned API and job processes are killed in `afterAll` and by Vitest's exit. If one survives an interrupted run, it listens on a random port and does no harm; `pkill -f services/api/dist/server.js` removes it.

Sabotage edits for red checks touch tracked files; run `git status` after each, and `git restore <file>` before continuing. To back the plan out, revert the branch: the only edits outside `e2e/` are one line each in `pnpm-workspace.yaml`, the root `package.json`, and `scripts/ci/check.sh`, plus the docs.

## Artifacts and Notes

The expected API start line (the harness parses `port`):

```json
{"severity":"INFO","time":"2026-11-07T18:00:00.000Z","event":"server_started","port":53411,"version":"e2e","message":"Server listening"}
```

The expected job lines:

```json
{"severity":"INFO","message":"snapshot written","event":"snapshot_written","stationCount":6,"bytes":1234,"fetchedAt":"2026-11-07T18:00:00.123Z","durationMs":40,"stats":{}}
{"severity":"ERROR","message":"station_status returned HTTP 503","event":"refresh_failed","reason":"HTTP_STATUS"}
```

Record here during execution: installed versions (`@google-cloud/firestore`), red and green output for each unit test, the four stronger red checks, and the final suite summary with its wall time. Record privacy failures only as counts and rule names.

## Interfaces and Dependencies

Files at completion:

- `e2e/package.json`, `e2e/tsconfig.json`, `e2e/vitest.config.ts`, `e2e/vitest.e2e.config.ts`
- `e2e/src/fixtures.ts`, `e2e/src/privacy.ts`, `e2e/src/gbfsServer.ts`, `e2e/src/processes.ts`, `e2e/src/firestore.ts`, `e2e/src/http.ts`
- `e2e/test/unit/fixtures.test.ts`, `e2e/test/unit/privacy.test.ts`
- `e2e/test/pipeline.e2e.test.ts`, `e2e/test/failures.e2e.test.ts`, `e2e/test/guards.e2e.test.ts`, `e2e/test/smoke.e2e.test.ts`, `e2e/test/privacy.e2e.test.ts`

Interfaces:

```ts
// e2e/src/fixtures.ts
export enum FixtureStation {
  LoopFullDock = 'e2e-loop-full-dock',
  LoopLowBikes = 'e2e-loop-low-bikes',
  LoopClosed = 'e2e-loop-closed',
  LoopSilent = 'e2e-loop-silent',
  PierFullDock = 'e2e-pier-full-dock',
  PierOpen = 'e2e-pier-open',
  InfoOnly = 'e2e-info-only',
}
export interface Point { lat: number; lng: number }
export const LOOP: Point;      // 41.8781, -87.6298
export const NAVY_PIER: Point; // 41.8917, -87.6086
export const OHARE: Point;     // 41.9742, -87.9073
export interface StationOverride { bikes?: number; docks?: number }
export type FeedOverrides = Partial<Record<FixtureStation, StationOverride>>;
export interface FixtureFeeds { stationInformation: unknown; stationStatus: unknown }
export function buildFeeds(nowSeconds: number, overrides?: FeedOverrides): FixtureFeeds;

// e2e/src/privacy.ts
export enum PrivacyRule { ForbiddenText = 'forbidden_text', QueryString = 'query_string' }
export interface PrivacyViolation { lineIndex: number; rule: PrivacyRule }
export const PRIVATE_TEST_INPUTS: readonly string[];
export function findPrivateData(lines: readonly string[], forbidden: readonly string[]): PrivacyViolation[];

// e2e/src/gbfsServer.ts
export enum FeedPath {
  StationInformation = '/station_information.json',
  StationStatus = '/station_status.json',
}
export interface FeedResponse { status: number; body: string; delayMs?: number }
export interface GbfsServer {
  readonly stationInformationUrl: string;
  readonly stationStatusUrl: string;
  readonly requests: ReadonlyArray<{ path: string; userAgent: string | undefined }>;
  setOverrides(overrides: FeedOverrides): void;
  respondWith(path: FeedPath, responder: (nowSeconds: number) => FeedResponse): void;
  reset(): void;
  close(): Promise<void>;
}
export function startGbfsServer(): Promise<GbfsServer>;

// e2e/src/processes.ts
export const E2E_PROJECT_ID = 'demo-chidock';
export const E2E_APP_VERSION = 'e2e';
export interface JobResult { code: number | null; lines: string[] }
export function runRefreshJob(gbfs: GbfsServer, env?: Record<string, string>): Promise<JobResult>;
export interface ApiOptions { appCheckEnforced?: boolean }
export interface ApiProcess { baseUrl: string; lines: string[]; stop(): Promise<number | null> }
export function startApi(options?: ApiOptions): Promise<ApiProcess>;

// e2e/src/http.ts
export interface JsonResponse { status: number; body: unknown; headers: Headers }
export function getJson(
  baseUrl: string,
  path: string,
  query?: Record<string, string>,
  headers?: Record<string, string>,
): Promise<JsonResponse>;

// e2e/src/firestore.ts
export function harnessFirestore(): Firestore;
export function clearSnapshots(db: Firestore): Promise<void>;
export function readLatest(db: Firestore): Promise<DocumentData | undefined>;
export function listHistory(db: Firestore): Promise<Array<{ id: string; data: DocumentData }>>;
export function ageLatest(db: Firestore, seconds: number): Promise<void>;
```

Scripts: root `test:e2e`; `@chidock/e2e` `typecheck`, `test`, `test:e2e`. Environment variables consumed: `FIRESTORE_EMULATOR_HOST` (set by `emulators:exec`) and `PATH`. Libraries: `@google-cloud/firestore@^9` and `@chidock/shared` (`workspace:*`) as dev dependencies; Vitest, Vite, `firebase-tools`, and `tsx` from the root. Java 21 for the emulator.

Consumed interfaces: the compiled entry points `services/refresh-job/dist/main.js` and `services/api/dist/server.js` (EP-02, EP-03); their environment variables and log events listed in Context and Orientation; the HTTP API and error codes (EP-03, EP-04); the smoke script and its `SMOKE_EXPECT_APP_CHECK=false` mode (EP-05); `parseStationInformation`, `parseStationStatus`, `mergeFeeds`, and `snapshotDocumentId` from `@chidock/shared` (EP-01). Cloud resources: none.

