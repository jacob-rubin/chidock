# EP-03: API core and station endpoints

- **Depends on:** EP-01
- **Branch:** `codex/ep-03-api-core`
- **Owns:** `services/api/**` except `services/api/src/maps/**`, `services/api/src/trip/**`, `services/api/src/services/tripService.ts`, `services/api/src/routes/v1/places.ts`, `services/api/src/routes/v1/trip.ts`, `services/api/test/maps/**`, `services/api/test/trip/**`, `services/api/test/services/tripService.test.ts` (EP-04) and `services/api/scripts/**`, `services/api/test/smoke/**` (EP-05); also `docs/api/**`
- **May also edit:** nothing else
- **Human steps:** No

## Purpose / Big Picture

The API service is the only backend the ChiDock app talks to. This plan builds its foundation and the two station endpoints:

- a Fastify server with validated configuration
- Firebase App Check enforcement on every `/v1/*` request
- per-IP rate limiting
- privacy-safe request logging
- a consistent error format
- snapshot reading from Firestore (or a local file)
- `GET /v1/stations/nearby` and `GET /v1/stations/:id`
- a generated OpenAPI contract in `docs/api/openapi.json`

After this plan, a developer can run the refresh job to a file (`SNAPSHOT_WRITER=file pnpm job:run`, from EP-02) and then run `APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api`. `curl 'http://localhost:8080/v1/stations/nearby?lat=41.8781&lng=-87.6298&mode=pickup'` then returns live Divvy stations near the Loop with a snapshot age. EP-04 adds place search and trips on top.

## Progress

- [x] (2026-10-18 20:57Z) Created `codex/ep-03-api-core` from `main` at `e98dd90` (equal to `origin/main` after fetch); EP-01 is `done` in the index.
- [x] (2026-10-18 20:59Z) Dependencies installed; denied the `@firebase/util` install script in `pnpm-workspace.yaml` so `pnpm install` exits 0 (see Surprises and Decision Log).
- [x] (2026-10-18 21:00Z) Config with the Cloud Run guard (`src/config.ts`). Red: 8 of 8 config tests failed against a stub. Green: 8 passed.
- [x] (2026-10-18 21:02Z) Errors, error handler, and not-found handler (`src/errors.ts`); logging (`src/logging.ts`); app builder and `/healthz`. Red: 7 of 7 app and logging tests failed against a bare Fastify stub. Green: 7 passed.
- [x] (2026-10-18 21:04Z) Snapshot stores and `requireSnapshot` (`src/snapshot/`). Red: 7 of 8 failed on missing behavior (after fixing a Vitest resolution error that does not count as red). Green: 8 passed.
- [x] (2026-10-18 21:05Z) Presenters and shared schemas (`src/presenters.ts`, `src/schemas.ts`). Red: 6 of 6 failed. Green: 6 passed.
- [x] (2026-10-18 21:06Z) Station routes. Red: 23 of 23 failed (404 before the routes existed). Green: 23 passed. Refactor: replaced the deprecated `disableRequestLogging` option with `LogController`; full suite 53 passed.
- [x] (2026-10-18 21:07Z) App Check verifier and hook (`src/appCheck.ts`). Red: 8 of 15 failed (200 instead of 401, no startup warning, verifier always true). Green: 15 passed.
- [x] (2026-10-18 21:08Z) v1 plugin rate limiting. Red: 3 of 4 failed (200 instead of 429). Green: 4 passed. Mutation check: with the plan's literal `trustProxy: 1`, the per-IP test fails.
- [x] (2026-10-18 21:08Z) Log-privacy and `INTERNAL_ERROR` characterization tests (passed on first run; behavior came from the logging cycle). Mutation check: re-enabling Fastify's request logging makes 2 privacy tests fail.
- [x] (2026-10-18 21:08Z) Server entry point with graceful shutdown; EP-00 placeholder test deleted. Red: 2 of 2 failed against the placeholder (exit 0, no output). Green: 2 passed (startup test run outside the sandbox; see Surprises).
- [x] (2026-10-18 21:09Z) OpenAPI generation (`src/openapi.ts`, `src/cli/openapi.ts`) and `docs/api/openapi.json`. Red: 4 of 4 failed against an empty-document stub. Green: 4 passed after `pnpm openapi`; identical SHA-1 on a second run.
- [x] (2026-10-18 21:10Z) Firestore emulator integration test and `test:integration` script. Passed 2 of 2 on first run (store already unit-tested). Mutation check: removing the Timestamp conversion makes it fail with a `ZodError`.
- [x] (2026-10-18 21:11Z) Validation: lint, typecheck, test, build, built-server guard, and the manual `dev:api` check. The guard check showed a missing-`GCP_PROJECT_ID` message instead of the guard message. Red: a new config test failed with that message. Green: the guard now runs first.
- [x] (2026-10-18 21:12Z) Plan and index updated.
- [x] (2026-10-18 21:16Z) Opened pull request [#7](https://github.com/jacob-rubin/chidock/pull/7) against `main`.
- [x] (2026-10-25 01:40Z) Merged `origin/main` (EP-02, which added the `AGENTS.md` enum rule and made `@chidock/shared`'s `StationMode` an enum). Resolved the `docs/exec-plans/README.md` conflict with EP-02 and EP-03 both `done`. After the merge, `pnpm typecheck` failed in `services/api`: `Argument of type '"pickup" | "dropoff"' is not assignable to parameter of type 'StationMode'` (`stations.ts`, `presenters.test.ts`).
- [x] (2026-10-25 01:49Z) Replaced string-literal sets with string enums, per the `AGENTS.md` rule: `ErrorCode` (replaces `ERROR_CODES`), `SnapshotStoreKind`, `MapsProviderKind`, `LogLevel`, and `Severity`. The `mode` query schema now uses the shared `StationMode`, and `Pick<AppCheck, 'verifyToken'>` became an `AppCheckTokenClient` interface. Red: 3 new enum-value tests failed. Green: all checks pass, and `docs/api/openapi.json` regenerates with no diff.
- [x] (2026-10-25 02:21Z) Moved the station route logic into `src/services/stationService.ts`; `src/routes/v1/stations.ts` keeps the schemas and one-line handlers. Baseline: api 83 of 83 passed. Red: 6 of 6 new service tests failed against a stub that rejects with `not implemented`. Green: 6 passed, `stations.test.ts` unchanged and passing, api 89 passed, and `docs/api/openapi.json` regenerates with no diff. EP-04's plan now follows the same pattern.

## Surprises & Discoveries

- `pnpm install` fails on Node 26 with `[ERR_PNPM_UNSUPPORTED_ENGINE] ... superstatic@10.0.0 ... Expected version: 20 || 22 || 24`, as EP-01 recorded. Installed locally with `--config.engine-strict=false` and no repo change. Root config still needs a fix (or Node 24 per `.nvmrc`).
- Adding `firebase-admin` made pnpm 11 exit 1 with `[ERR_PNPM_IGNORED_BUILDS] Ignored build scripts: @firebase/util@1.15.3`, and it wrote a placeholder `'@firebase/util': set this to true or false` into `pnpm-workspace.yaml`. Its `postinstall.js` only writes web-SDK auto-init config from `FIREBASE_WEBAPP_CONFIG`, which the server never uses. Setting it to `false` makes `pnpm install --frozen-lockfile` exit 0.
- Fastify 5.12 changed numeric `trustProxy`: `lib/request.js` now returns `function () { return false }` for a number ("Hop-count-only trust cannot validate the immediate peer. Fail closed"). Fastify's types also reject a number. With the plan's `trustProxy: 1`, `request.ip` would be the front end's address and every Cloud Run client would share one rate-limit bucket. Evidence: temporarily restoring `trustProxy: 1` made `keys on the last X-Forwarded-For hop` fail with `expected 429 to be 200`.
- Fastify 5.12 prints `[FSTDEP023] FastifyDeprecation: disableRequestLogging option is deprecated` (removed in Fastify 6). Its `LogController` also gates the `Route GET:<url> not found`, default error, serializer, and stream log lines, all of which can include the URL.
- Importing `@google-cloud/firestore` under Vitest failed with `Cannot find module '.../@opentelemetry/api/build/esm/baggage/utils'`. Vite's default conditions include `module`, which `@opentelemetry/api`'s `exports` maps to an ESM build with extensionless imports. Vitest then hands that file to Node, which cannot load it. Node never applies a `module` condition, so production is unaffected.
- `@fastify/rate-limit` attaches its check as a route-level `onRequest` hook in `onRoute`. Route-level hooks run after scope hooks, so a plain registration would have run App Check verification before the rate limit.
- `fastify-type-provider-zod` 7 serializes against the Zod output type. `jsonSchemaTransformObject` emits unused `StationInput`, `SnapshotMetaInput`, and `ErrorResponseInput` component copies with no option to turn them off. They are unreferenced and harmless.
- The Codex sandbox refuses `listen` (`listen EPERM: operation not permitted 0.0.0.0`). `test/server.test.ts`'s startup case and the manual check were run outside the sandbox. GitHub-hosted runners can bind ports.
- Java 21 (`openjdk@21` 21.0.12.1) was already installed by Homebrew but is keg-only, so `java -version` failed until `/opt/homebrew/opt/openjdk@21/bin` was put on `PATH`.
- The validation command `K_SERVICE=x APP_CHECK_ENFORCED=false node services/api/dist/server.js` printed `Invalid or missing configuration: GCP_PROJECT_ID` because schema validation ran before the guard. The guard now runs on the raw environment first.
- After merging EP-02, root `pnpm test:integration` runs the API and refresh-job emulator suites in parallel, and one fails with `Could not start Firestore Emulator, port taken.` Both use port 8080 from `firebase.json`. Run one at a time with `--filter`, each passes (2/2 and 3/3).
- In the Codex app, `pnpm <script>` runs pnpm 11's pre-run dependency check through a bundled pnpm, which fails with `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`. Scripts ran with `pnpm --config.verify-deps-before-run=false <script>` after `CI=true pnpm install --frozen-lockfile --config.engine-strict=false`, with no repo change.

## Decision Log

- Decision: reserve `services/api/test/smoke/**` for EP-05 alongside its smoke scripts. Rationale: the GitHub Actions credential adapter needs tests discovered by the existing Vitest configuration without overlapping API-core ownership. This is a documentation revision; implementation remains not started. Date: 2026-10-16.

- Decision: `trustProxy: 1` (trust exactly one proxy hop) instead of `true`. Rationale: on Cloud Run, Google's front end appends the real client IP as the last `X-Forwarded-For` entry. Trusting one hop makes `request.ip` that entry, while `true` would use the leftmost entry, which clients can spoof to dodge rate limits. Date: 2026-10-13.
- Decision: Fastify's built-in request logging is disabled and replaced by one `onResponse` log line containing only method, route pattern, status code, and latency. Rationale: built-in logs include the full URL with coordinates and queries, which the privacy rule forbids. Date: 2026-10-13.
- Decision: in addition to the codes in the plan index, the error format includes `NOT_FOUND` (404, unknown route) and `INTERNAL_ERROR` (500). Rationale: every response needs a defined code. Date: 2026-10-13.
- Decision: station responses include `capacity`, `renting`, and `returning`. `meetsThreshold` appears only when a `mode` is known. Rationale: trip mode re-checks a dropoff with `/stations/:id` and must know whether the station is still returning bikes. Date: 2026-10-13.
- Decision: the OpenAPI generator lives at `src/cli/openapi.ts`. Rationale: `services/api/scripts/**` belongs to EP-05. Date: 2026-10-13.
- Decision: `trustProxy` is the function `(_address, hop) => hop === 0` instead of `1`. It trusts only the immediate peer, so `request.ip` is the last `X-Forwarded-For` entry: the same behavior the 2026-10-13 decision intended. Rationale: Fastify 5.12 treats a numeric `trustProxy` as "trust nothing" (see Surprises). Date: 2026-10-18.
- Decision: Fastify's built-in logging is disabled with `logController: new LogController({ disableRequestLogging: true })` rather than the deprecated top-level `disableRequestLogging`. Rationale: same effect, it also covers Fastify's not-found and error lines, and the old option is removed in Fastify 6. Date: 2026-10-18.
- Decision: `@fastify/rate-limit` is registered with `global: false`, and the v1 plugin adds `app.rateLimit()` as an `onRequest` hook explicitly before the App Check hook. Requests without a valid token count toward the limit. Rationale: floods of bad tokens are throttled before any call to Firebase (see Surprises). Date: 2026-10-18.
- Decision: `requireSnapshot(store, log)` takes the request logger. Rationale: it must log the error type on a failed read, and it has no other logger. EP-04 passes `request.log`. Date: 2026-10-18.
- Decision: `toStationDto(station, options)` takes `now` alongside `mode` and `min` (`{ distanceMeters? } & ({ mode?: undefined } | { mode, min, now })`). Rationale: `meetsThreshold` uses `isUsable`, which needs the current time; the type makes `mode` without `now` impossible. Date: 2026-10-18.
- Decision: `loadConfig` treats empty-string variables as unset, accepts `PORT=0` (an ephemeral port, used by the server test), limits `LOG_LEVEL` to Pino's levels, and checks the Cloud Run guard before other validation. Rationale: deployment tooling may set empty strings, and the guard is the most important message. Date: 2026-10-18.
- Decision: `'@firebase/util': false` added to `allowBuilds` in `pnpm-workspace.yaml`, a root file owned by EP-00 and outside this plan's paths. Rationale: without it, every `pnpm install` (including CI) exits 1. AGENTS.md says to make such changes on the current branch and record them here. Date: 2026-10-18.
- Decision: `services/api/vitest.config.ts` drops Vite's `module` condition. Rationale: it matches Node's real resolution and fixes loading `@google-cloud/firestore` in tests (see Surprises). This file is under `services/api/**`, which this plan owns. Date: 2026-10-18.
- Decision: the v1 plugin's `onRoute` hook adds `security: [{ AppCheck: [] }]` and the shared `401` and `429` error responses to every `/v1` route; routes declare their own `400`, `404`, and `503` responses. `Station`, `SnapshotMeta`, and `ErrorResponse` are registered with `.meta({ id })` and emitted as `components.schemas` through `jsonSchemaTransformObject`. Rationale: the contract is complete for the app, and EP-04's routes inherit security and shared errors automatically. Date: 2026-10-18.
- Decision: `renderOpenApi()` in `src/openapi.ts` builds the document from a fixed config (`APP_VERSION` `dev`, log level `silent`); `src/cli/openapi.ts` only writes the file. `test/openapi.test.ts` compares the committed `docs/api/openapi.json` with the generated output. Rationale: the output is deterministic regardless of the caller's environment, and forgetting `pnpm openapi` after a schema change fails the tests. Date: 2026-10-18.
- Decision: validation error messages read `Invalid <querystring|params>: <fields>`, built from `instancePath` only. Rationale: Zod messages can echo input values such as coordinates. Date: 2026-10-18.
- Decision: `FirebaseAppCheckVerifier(projectId, client?)` lazily initializes a named Firebase app `chidock-api` on first use and accepts an injected `verifyToken` client for tests. Rationale: startup never touches Firebase, and the named app avoids clashing with a default app (for example, EP-05's smoke script). Date: 2026-10-18.
- Decision: the server logs `server_started` (with `port` and `version`), `server_stopping`, `config_invalid`, and `startup_failed` events, each as one JSON line. Rationale: the startup test reads the bound port, and failures are one ERROR line that Cloud Logging parses. Date: 2026-10-18.
- Decision: fixed string sets in `services/api` are string enums with PascalCase members and unchanged values: `ErrorCode` in `src/errors.ts` (`ERROR_CODES` is removed; the schema uses `z.enum(ErrorCode)`), `SnapshotStoreKind`, `MapsProviderKind`, and `LogLevel` in `src/config.ts` (parsed with `z.enum(...)`), and `Severity` in `src/logging.ts`. The `mode` query uses `z.enum(StationMode)` from `@chidock/shared`. Env var values, error codes, log severities, and the OpenAPI document are unchanged. Rationale: the enum rule in `AGENTS.md`, which reached this branch by merging `origin/main`. Date: 2026-10-25.
- Decision: the provider enum is `MapsProviderKind`, not `MapsProvider`. Rationale: EP-04 defines a `MapsProvider` interface, and `Kind` matches `SnapshotStoreKind` and EP-02's `SnapshotWriterKind`. Date: 2026-10-25.
- Decision: `Pick<AppCheck, 'verifyToken'>` is replaced by an `AppCheckTokenClient` interface with only `verifyToken`, rather than an enum holding one key. Rationale: the rule covers key lists passed to `Pick`, and a one-method interface states the dependency more simply. Firebase's `AppCheck` still satisfies it structurally. Date: 2026-10-25.
- Decision: these strings stay literals: `APP_CHECK_ENFORCED`'s `'true'`/`'false'` (they parse to a boolean, so the type is not a string set), log `event` names and the `'unmatched'` route (log values, as EP-02 kept `UNEXPECTED`), and `['SIGTERM', 'SIGINT']` (Node's `Signals` type). Tests keep raw env strings as `loadConfig` inputs and literal strings where they check wire output. Date: 2026-10-25.
- Decision: EP-04's plan now uses `ErrorCode.NoUsableStation`, `ErrorCode.MapsUpstreamError`, and `MapsProviderKind` for `MapsProvider.name`. That file is outside **Owns**; `AGENTS.md` says to make such changes on the current branch and record them here. Its other string unions (`TransportType`, leg kinds, trip outcomes) are left for EP-04 to convert. Date: 2026-10-25.
- Decision: station endpoint logic lives in `createStationService({ snapshotStore, now })` (`src/services/stationService.ts`) with `findNearby` and `getStation`; route handlers only pass validated input and `request.log` to it. The service imports only Fastify's logger type, so it is unit-tested without HTTP. Schemas stay in the route file because they describe HTTP input and OpenAPI. `routes/v1/index.ts` and `app.ts` are unchanged; they only wire plugins. Rationale: the owner asked to separate route logic into services. Date: 2026-10-25.
- Decision: every route service lives in `src/services/` (tests in `test/services/`), one `<name>Service.ts` per router; pure domain logic such as EP-04's `src/trip/planTrip.ts` stays in its own folder. Rationale: the owner chose one shared services folder over per-domain folders. Date: 2026-10-25.
- Decision: EP-04's plan now has the same rule: handlers call one service method, `src/services/tripService.ts` (`createTripService({ snapshotStore, maps, now })`) wraps `requireSnapshot`, `planTrip`, and `toSnapshotMeta`, and `places.ts` calls the `MapsProvider` directly. EP-04's **Owns** (in its plan and its row in `docs/exec-plans/README.md`) gains `src/services/tripService.ts` and `test/services/tripService.test.ts`, and this plan's **Owns** excludes them. Both files are outside **Owns**; recorded here per `AGENTS.md`. Date: 2026-10-25.
- Decision: EP-05 embeds the full commit SHA as `APP_VERSION` in the Google Buildpacks API launch command, running the compiled service from the workspace root. Rationale: owner's ExecPlan-only build-method revision; the API env contract and completed implementation do not change. Date: 2026-11-01.

## Outcomes & Retrospective

Completed 2026-10-18. The API service builds and serves `/healthz`, `GET /v1/stations/nearby`, and `GET /v1/stations/:id`. It enforces App Check, rate limits per client IP before App Check, logs one privacy-safe line per request in Cloud Logging format, and returns every error as `{ error: { code, message } }`. It reads snapshots from Firestore or a file, and `docs/api/openapi.json` is generated and drift-checked. 79 unit and inject tests and 2 emulator integration tests pass, along with lint, typecheck, and build.

Not done: the Node 26 install failure still needs a root-config fix or Node 24 (unchanged from EP-01). The `*Input` component copies in the OpenAPI document are left as the library emits them.

Lessons: Fastify 5.12 changed two behaviors this plan relied on (numeric `trustProxy` and `disableRequestLogging`). Behavior tests caught the first one, which the type error alone would not have explained. Mutation checks (briefly reverting one line) were a cheap way to prove that first-run-passing guard tests actually detect regressions.

## Context and Orientation

Read `docs/ARCHITECTURE.md` sections 2, 3, and 7, and the "Backend API (v1)" table in `docs/PRODUCT_SPEC.md`. Decisions TD-14, TD-15, TD-18, and TD-19 in `docs/TECHNICAL_DECISIONS.md` apply directly.

Terms:

- **Fastify:** the Node.js HTTP framework. `app.inject()` sends fake requests without opening a port, which is how route tests work.
- **Zod type provider:** `fastify-type-provider-zod` lets routes declare Zod schemas for query, params, and responses. Fastify validates input with them and `@fastify/swagger` turns them into OpenAPI.
- **Firebase App Check:** the iOS app obtains a short-lived token proving it is the genuine app on a real device (App Attest) and sends it in the `X-Firebase-AppCheck` header. The server verifies it with `firebase-admin`'s `getAppCheck().verifyToken(token)`. Debug builds use App Check's debug provider; their tokens verify the same way.
- **Snapshot:** see EP-01. The refresh job (EP-02) writes it to Firestore `stations/latest` with `fetchedAt` as a Firestore Timestamp, or to a local JSON file in `serializeSnapshot` format.
- **Snapshot age:** seconds since `fetchedAt`. Responses mark the snapshot `stale` above 600 s (the app then shows "data may be outdated").

What exists:

- `services/api` from EP-00: placeholder `src/server.ts`, `test/placeholder.test.ts`, scripts `build`, `typecheck`, `test`, `dev`, `start`, `openapi` (placeholder).
- `@chidock/shared` (EP-01): `parseSnapshot`, `snapshotAgeSeconds`, `isSnapshotStale`, `defaultSnapshotFilePath`, `nearbyStations`, `isUsable`, `availableCount`, `haversineMeters`, constants, and test fixtures.

The API must never write to Firestore, never call Divvy, and never read `snapshots/*`. In the cloud its service account only has Firestore read access.

## Plan of Work

1. **Dependencies.** `fastify@^5`, `fastify-type-provider-zod` (latest, Zod 4 compatible), `zod@^4`, `@fastify/rate-limit` (latest for Fastify 5), `@fastify/swagger` (latest for Fastify 5), `firebase-admin` (latest), `@google-cloud/firestore` (latest), `pino` (Fastify's logger; add explicitly only if needed for types).

2. **Config (`src/config.ts`).** `loadConfig(env = process.env): ApiConfig` with Zod:

   | Variable | Default | Notes |
   | --- | --- | --- |
   | `PORT` | 8080 | |
   | `GCP_PROJECT_ID` | — | Required when `SNAPSHOT_STORE=firestore` or App Check is enforced |
   | `APP_CHECK_ENFORCED` | `'true'` | `'true'` or `'false'`, parsed to boolean |
   | `MAPS_PROVIDER` | `'fake'` | `'fake'` or `'apple'` (used by EP-04) |
   | `SNAPSHOT_STORE` | `'firestore'` | `'firestore'` or `'file'` |
   | `SNAPSHOT_FILE` | `defaultSnapshotFilePath()` | |
   | `APPLE_MAPS_TEAM_ID`, `APPLE_MAPS_KEY_ID`, `APPLE_MAPS_KEY_SECRET` | — | All three required when `MAPS_PROVIDER=apple`. `APPLE_MAPS_KEY_SECRET` is a Secret Manager version name such as `projects/<id>/secrets/apple-maps-private-key/versions/latest` |
   | `APP_VERSION` | `'dev'` | Embedded in the Google Buildpacks image launch command by EP-05 |
   | `LOG_LEVEL` | `'info'` | |
   | `K_SERVICE` | — | Set automatically by Cloud Run |

   **Guard:** if `K_SERVICE` is set and `APP_CHECK_ENFORCED` is false, throw `ConfigError('App Check must be enforced on Cloud Run')`. Config errors list the variable names, never their values.

3. **Errors (`src/errors.ts`).** `ApiError(statusCode, code, message)`, the `ErrorCode` string enum (members such as `ErrorCode.ValidationError = 'VALIDATION_ERROR'`), and `registerErrorHandling(app)`, which sets the error handler and the not-found handler. Every error response is `{ "error": { "code": string, "message": string } }`:

   | Status | Code | When |
   | --- | --- | --- |
   | 400 | `VALIDATION_ERROR` | Zod/Fastify validation failure (message lists field names only) |
   | 401 | `APP_CHECK_REQUIRED` | Missing `X-Firebase-AppCheck` header |
   | 401 | `APP_CHECK_INVALID` | Token fails verification |
   | 404 | `STATION_NOT_FOUND` | Unknown station id |
   | 404 | `NOT_FOUND` | Unknown route |
   | 429 | `RATE_LIMITED` | Rate limit exceeded |
   | 502 | `MAPS_UPSTREAM_ERROR` | Reserved for EP-04 |
   | 503 | `SNAPSHOT_UNAVAILABLE` | No snapshot, or the store read failed |
   | 503 | `NO_USABLE_STATION` | Reserved for EP-04 |
   | 500 | `INTERNAL_ERROR` | Anything else (log the error type and message only) |

4. **Logging (`src/logging.ts`).**
   - `loggerOptions(config, stream?)` returns Pino options: level from config, and `messageKey: 'message'` with a `formatters.level` that emits Cloud Logging `severity` (`INFO`, `WARNING`, `ERROR`).
   - Build the app with `disableRequestLogging: true`.
   - An `onResponse` hook logs `{ event: 'request', method, route: request.routeOptions.url ?? 'unmatched', statusCode, latencyMs }`.
   - Never log `request.url`, query, params, headers, body, or IP.

5. **App Check (`src/appCheck.ts`).**
   - Interface `AppCheckVerifier { verify(token: string): Promise<boolean> }`.
   - `FirebaseAppCheckVerifier` initializes `firebase-admin` once with `{ projectId }` and returns `true` when `verifyToken` resolves, `false` when it rejects.
   - `appCheckHook(verifier, enforced)` is an `onRequest` hook. If not enforced, it does nothing (log one WARNING at startup instead). Otherwise: missing or empty header → `APP_CHECK_REQUIRED`; `verify` false → `APP_CHECK_INVALID`.
   - The token is never logged.

6. **Snapshot stores (`src/snapshot/`).**
   - Interface `SnapshotStore { getLatest(): Promise<Snapshot | null> }`.
   - `FirestoreSnapshotStore(firestore)`: `doc('stations/latest').get()` on every call (no caching, per the spec). Missing document → `null`. Convert the `fetchedAt` Timestamp to `Date`, then `parseSnapshot`.
   - `FileSnapshotStore(path)`: reads and parses the file on every call. File missing → `null`.
   - Helper `requireSnapshot(store)`: throws `ApiError(503, 'SNAPSHOT_UNAVAILABLE')` on `null` or on any store error (logging only the error type).

7. **Presenters (`src/presenters.ts`).**
   - `toStationDto(station, { distanceMeters?, mode?, min? })` returns `StationDto`: `id`, `name`, `lat`, `lng`, `capacity`, `bikes`, `ebikes`, `docks`, `renting`, `returning`, `lastReportedAt` (ISO from `lastReported`), optional `distanceMeters` (rounded integer), and optional `meetsThreshold` (present only when `mode` is given: `isUsable && availableCount >= min`).
   - `toSnapshotMeta(snapshot, now)` returns `{ fetchedAt: ISO, ageSeconds, stale }`.

8. **App (`src/app.ts`).**
   - `AppDeps = { config: ApiConfig; snapshotStore: SnapshotStore; appCheck: AppCheckVerifier; now?: () => Date; logStream?: NodeJS.WritableStream }`.
   - `buildApp(deps): Promise<FastifyInstance>`:
     - creates Fastify with `trustProxy: 1`, `disableRequestLogging: true`, the logger options, and the Zod validator and serializer compilers
     - registers `@fastify/swagger` (OpenAPI 3.1, title "ChiDock API", version `config.APP_VERSION`, an `apiKey` security scheme `AppCheck` in header `X-Firebase-AppCheck`, and `jsonSchemaTransform` from the type provider)
     - sets up error handling and the logging hook
     - registers `routes/health.ts` and `routes/v1/index.ts` under the prefix `/v1`
   - **`routes/health.ts`:** `GET /healthz` returns `{ ok: true, version }`. It never touches Firestore and needs no App Check.
   - **`routes/v1/index.ts`:** an encapsulated plugin that:
     - registers `@fastify/rate-limit` (`max: 60`, `timeWindow: '1 minute'`, `keyGenerator: (req) => req.ip`), with an error builder producing `ApiError(429, 'RATE_LIMITED')`
     - adds the App Check `onRequest` hook
     - registers `stations.ts`

     EP-04 adds two `register` lines here.

9. **Station routes (`src/routes/v1/stations.ts`).** Add response schemas so OpenAPI is complete.
   - The route file holds the Zod schemas and one-line handlers; the logic is in `createStationService` (`src/services/stationService.ts`), created once per plugin from `StationRoutesOptions`.
   - `GET /v1/stations/nearby`:
     - Query: `lat` (-90..90), `lng` (-180..180), `mode` (`pickup` or `dropoff`), `min` (integer `MIN_THRESHOLD`..`MAX_THRESHOLD`, default 2), `limit` (integer 1..20, default 5). Numbers are coerced from strings.
     - Response 200: `{ stations: StationDto[], snapshot: SnapshotMeta }`, built with `nearbyStations`, each station with `distanceMeters` and `meetsThreshold: true`. No match → empty array, still 200.
   - `GET /v1/stations/:id`:
     - Query: optional `mode`, `min` (default 2).
     - Response 200: `{ station: StationDto, snapshot: SnapshotMeta }`.
     - Unknown id → `STATION_NOT_FOUND`.

10. **Server (`src/server.ts`).** Replace the placeholder:
    1. `loadConfig()`; on `ConfigError`, print one ERROR line and exit 1.
    2. Build the real dependencies: Firestore or file store, and the Firebase verifier (when enforced) or an allow-all verifier (when not).
    3. `buildApp`, then `listen({ host: '0.0.0.0', port })`.
    4. On `SIGTERM` or `SIGINT`, call `app.close()` and exit.

    Export `buildApp` from `src/app.ts` so tests and EP-05's smoke test can use it without importing `server.ts`.

11. **OpenAPI (`src/cli/openapi.ts`).** Build the app with an empty in-memory store and an allow-all verifier, `await app.ready()`, then write `JSON.stringify(app.swagger(), null, 2)` plus a newline to `<repo root>/docs/api/openapi.json` (resolve the path from `import.meta.url`). Set the package script `openapi: node --conditions=@chidock/source --import tsx src/cli/openapi.ts` and commit the generated file.

12. **Test helpers (`test/helpers.ts`).**
    - `InMemorySnapshotStore`
    - `StaticAppCheckVerifier(validTokens: string[])`
    - `buildTestApp(overrides?)`: config with `APP_CHECK_ENFORCED=true` and `SNAPSHOT_STORE=file`, a snapshot built from `makeStation` around `LOOP`, `now = () => FIXTURE_NOW`, and an in-memory log stream that tests can read

    EP-04 extends this file with a fake maps provider. Delete `test/placeholder.test.ts`.

## Concrete Steps

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-03-api-core
pnpm --filter @chidock/api add fastify@^5 fastify-type-provider-zod zod@^4 @fastify/rate-limit @fastify/swagger firebase-admin @google-cloud/firestore
# implement
pnpm --filter @chidock/api test
pnpm --filter @chidock/api test:integration      # needs Java 21
pnpm openapi && git diff --stat docs/api
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Manual check, using a fixture file (no network needed):

```sh
# write a fixture snapshot with fresh timestamps to $TMPDIR/chidock-snapshot.json
# (or run SNAPSHOT_WRITER=file pnpm job:run if EP-02 is merged and network is available)
APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api
curl -s localhost:8080/healthz
curl -s 'localhost:8080/v1/stations/nearby?lat=41.8781&lng=-87.6298&mode=pickup&limit=2'
```

On this machine (2026-10-18): `pnpm install` needs `--config.engine-strict=false` under Node 26 (see Surprises), and the emulator needs `export PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH` because Homebrew's `openjdk@21` is keg-only.

## Validation and Acceptance

1. Inject tests (`test/*.test.ts`) exist and pass for:
   - `/healthz` returns 200 `{ ok: true, version }` without a token and without a snapshot.
   - Missing token gives 401 `APP_CHECK_REQUIRED`; a wrong token gives 401 `APP_CHECK_INVALID`; a valid token gives 200.
   - With `APP_CHECK_ENFORCED=false`, no token is needed.
   - `loadConfig({ K_SERVICE: 'chidock-api', APP_CHECK_ENFORCED: 'false', ... })` throws, and the error message contains no variable values.
   - `MAPS_PROVIDER=apple` without the three Apple variables throws.
   - **Nearby:**
     - correct ordering and `limit`
     - excludes stale or closed stations and stations below `min`
     - `distanceMeters` is an integer
     - an empty result gives 200 `[]`
     - `mode=dropoff` uses docks
   - **Validation errors:** `lat=200`, a missing `mode`, `min=0`, and `min=21` each give 400 `VALIDATION_ERROR`.
   - **`/stations/:id`:**
     - a known id gives 200; an unknown id gives 404 `STATION_NOT_FOUND`
     - a numeric id and a UUID id both work
     - `meetsThreshold` is present only with `mode`
   - **Snapshot:**
     - a store returning `null` gives 503 `SNAPSHOT_UNAVAILABLE`, and so does a store that throws
     - `snapshot.stale` is false at 600 s of age and true at 601 s
   - An unknown route gives 404 `NOT_FOUND` in the error format.
   - **Rate limit:** the 61st `/v1` request within a minute from one IP gives 429 `RATE_LIMITED`. A different `X-Forwarded-For` last hop is counted separately; changing only the first hop does not reset the count. `/healthz` is not rate limited.
   - **Log privacy:** after requests with coordinates and a token, the captured log contains no `41.87`, `-87.6`, `lat=`, `?`, or the token. Each request produced exactly one `event: request` line with `route` equal to the pattern (e.g. `/v1/stations/:id`).
2. Integration test (`test/integration/firestoreStore.int.test.ts`, with a `test:integration` script and config like EP-02's) seeds `stations/latest` in the emulator (project `demo-chidock`) with a Timestamp `fetchedAt`. It asserts that `FirestoreSnapshotStore.getLatest()` returns an equal `Snapshot`, and that a missing document returns `null`.
3. `pnpm openapi` regenerates `docs/api/openapi.json` with no diff on a second run. The file contains `/healthz`, `/v1/stations/nearby`, and `/v1/stations/{id}` with response schemas and the `AppCheck` security scheme.
4. `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` all exit 0. `node services/api/dist/server.js` with `K_SERVICE=x APP_CHECK_ENFORCED=false` exits 1 with one ERROR line.

## Idempotence and Recovery

Pure application code; all tests are hermetic. Regenerating OpenAPI is deterministic. If a library's Fastify 5 compatibility differs from expectations (for example the rate-limit error builder's shape), adapt and record it in the Decision Log.

## Artifacts and Notes

Example `GET /v1/stations/nearby?lat=41.8781&lng=-87.6298&mode=pickup&limit=1` response:

```json
{
  "stations": [
    {
      "id": "a3a8e1b2-...",
      "name": "State St & Adams St",
      "lat": 41.8794,
      "lng": -87.6277,
      "capacity": 27,
      "bikes": 6,
      "ebikes": 2,
      "docks": 19,
      "renting": true,
      "returning": true,
      "lastReportedAt": "2026-10-14T15:01:44.000Z",
      "distanceMeters": 228,
      "meetsThreshold": true
    }
  ],
  "snapshot": { "fetchedAt": "2026-10-14T15:02:07.311Z", "ageSeconds": 41, "stale": false }
}
```

Example request log line:

```json
{"severity":"INFO","event":"request","method":"GET","route":"/v1/stations/nearby","statusCode":200,"latencyMs":38}
```

**Installed versions:** `fastify` 5.12.7, `fastify-type-provider-zod` 7.0.0, `zod` 4.6.7, `@fastify/rate-limit` 11.2.1, `@fastify/swagger` 9.9.2, `firebase-admin` 14.5.0, `@google-cloud/firestore` 9.3.1. `pino` was not added; Fastify's types were enough. Toolchain: Node 26.11.1, pnpm 11.25.0, Vitest 5.0.5, TypeScript 6.0.3, `firebase-tools` 15.34.0, OpenJDK 21.0.12.1.

**Red-green evidence** (command: `npx vitest run <file>` in `services/api`; the first failure line of each red run is quoted):

| Behavior | Red (before implementation) | Green |
| --- | --- | --- |
| Config (`test/config.test.ts`) | 8 failed: `expected 'not implemented' to contain 'PORT'` | 8 passed |
| Health, 404 format, logging (`app`, `logging`) | 7 failed: `expected 404 to be 200`; `expected [] to have a length of 1` | 7 passed |
| Snapshot stores (`snapshot`) | 7 failed: `Error: not implemented`; `expected Error: not implemented to be an instance of ApiError` | 8 passed |
| Presenters (`presenters`) | 6 failed: `expected {} to deeply equal { id: '42', …(10) }` | 6 passed |
| Station routes (`stations`) | 23 failed: `expected 404 to be 200` | 23 passed |
| App Check (`appCheck`) | 8 failed: `expected 200 to be 401`; `expected true to be false` | 15 passed |
| Rate limit (`rateLimit`) | 3 failed: `expected 200 to be 429` | 4 passed |
| Server entry (`server`) | 2 failed: `expected +0 to be 1`; `server exited:` (placeholder) | 2 passed |
| OpenAPI (`openapi`) | 4 failed: `.toMatch() expects to receive a string, but got undefined`; `ENOENT ... docs/api/openapi.json` | 4 passed |
| Guard precedence (`config`) | 1 failed: `got 'Invalid or missing configuration: GCP…'` | 9 passed |

These passed on the first run as characterization tests, with mutation checks instead of a red run: the log-privacy and `INTERNAL_ERROR` tests (2 privacy tests fail when Fastify's request logging is re-enabled) and the emulator test (fails with a `ZodError` when the Timestamp conversion is removed).

**Final checks (2026-10-18):**

```text
pnpm lint                      -> All matched files use Prettier code style! (exit 0)
pnpm typecheck                 -> exit 0
pnpm test                      -> shared 152 passed; refresh-job 1 passed; api 10 files, 79 passed (exit 0; run outside the sandbox for the port bind)
pnpm build                     -> exit 0
pnpm --filter @chidock/api test:integration
                               -> Test Files 1 passed (1), Tests 2 passed (2); Script exited successfully (code 0)
pnpm openapi (twice)           -> docs/api/openapi.json SHA-1 57ce6497... both runs; 581 lines
K_SERVICE=x APP_CHECK_ENFORCED=false node services/api/dist/server.js
                               -> {"severity":"ERROR","event":"config_invalid","message":"App Check must be enforced on Cloud Run"}  exit=1
```

**Manual check** (fixture snapshot with fresh timestamps written to `$TMPDIR/chidock-snapshot.json`, then `APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api`):

```text
GET /healthz -> {"ok":true,"version":"dev"}
GET /v1/stations/nearby?...&mode=pickup&limit=2 -> 2 stations (distanceMeters 100 and 250, meetsThreshold true),
    "snapshot":{"fetchedAt":"2026-10-18T21:11:04.431Z","ageSeconds":42,"stale":false}
GET /v1/stations/nearby?lat=200&... -> {"error":{"code":"VALIDATION_ERROR","message":"Invalid querystring: lat"}}
```

Server log from that run (no URLs, coordinates, or IPs; `reqId` is Fastify's per-process counter):

```json
{"severity":"WARNING","time":"2026-10-18T21:11:46.547Z","event":"app_check_disabled","message":"App Check enforcement is disabled"}
{"severity":"INFO","time":"2026-10-18T21:11:46.573Z","event":"server_started","port":8080,"version":"dev","message":"Server listening"}
{"severity":"INFO","time":"2026-10-18T21:11:46.801Z","reqId":"req-3","event":"request","method":"GET","route":"/v1/stations/nearby","statusCode":200,"latencyMs":2,"message":"request"}
{"severity":"INFO","time":"2026-10-18T21:11:46.814Z","reqId":"req-5","event":"request","method":"GET","route":"/v1/stations/nearby","statusCode":400,"latencyMs":1,"message":"request"}
{"severity":"INFO","time":"2026-10-18T21:11:46.831Z","event":"server_stopping","signal":"SIGTERM","message":"Shutting down"}
```

**Enum refactor** (2026-10-25, after merging `origin/main`). Red, before the enums existed (`npx vitest run test/errors.test.ts test/config.test.ts test/logging.test.ts test/presenters.test.ts` in `services/api`):

```text
Tests  3 failed | 20 passed (23)
  AssertionError: expected undefined to deeply equal { …(10) }                     (ErrorCode)
  AssertionError: expected undefined to deeply equal { Object (Firestore, File) }  (SnapshotStoreKind, MapsProviderKind, LogLevel)
  AssertionError: expected undefined to deeply equal { Default: 'DEFAULT', …(5) }  (Severity)
```

Green:

```text
pnpm lint && pnpm typecheck && pnpm build -> exit 0
pnpm test                      -> shared 155, refresh-job 64, api 11 files, 83 passed (run outside the sandbox for the port bind)
pnpm --filter @chidock/api test:integration        -> Tests 2 passed (2)
pnpm --filter @chidock/refresh-job test:integration -> Tests 3 passed (3)
pnpm openapi                   -> no diff; docs/api/openapi.json SHA-1 57ce6497..., the same as 2026-10-18
K_SERVICE=x APP_CHECK_ENFORCED=false node services/api/dist/server.js
                               -> {"severity":"ERROR","event":"config_invalid","message":"App Check must be enforced on Cloud Run"}  exit=1
```

**Station service extraction** (2026-10-25). Baseline before any edit: `pnpm --filter @chidock/api test` → 11 files, 83 passed. Red, with `createStationService` stubbed to reject (`vitest run test/stations` in `services/api`):

```text
× returns usable pickup stations at the threshold, nearest first, with snapshot meta   Error: not implemented
× rejects an unknown id with 404 STATION_NOT_FOUND   AssertionError: expected Error: not implemented to be an instance of ApiError
Tests  6 failed (6)
```

Green:

```text
vitest run test/stations test/stations.test.ts -> 2 files, 29 passed
pnpm lint && pnpm typecheck    -> exit 0
pnpm test                      -> refresh-job 64, api 12 files, 89 passed (run outside the sandbox for the port bind)
pnpm openapi                   -> git diff --exit-code docs/api/openapi.json: no diff
```

## Interfaces and Dependencies

- **Depends on:** EP-01 (shared exports and fixtures) and EP-00 (scripts, `firebase.json`).
- **Provides to EP-04:**
  - `ApiConfig` (already includes `MAPS_PROVIDER` and the Apple variables), `loadConfig`.
  - `ApiError` and the `ErrorCode` enum (including `ErrorCode.MapsUpstreamError` and `ErrorCode.NoUsableStation`).
  - `AppDeps` and `buildApp` in `src/app.ts`; the v1 plugin in `src/routes/v1/index.ts`.
  - `requireSnapshot`, `toStationDto`, `toSnapshotMeta`, `StationDto` and `SnapshotMeta` Zod schemas (export them from `src/schemas.ts` for reuse).
  - Test helpers in `test/helpers.ts`.
- **Provides to EP-05 and EP-07:**
  - Container contract: compiled `dist/server.js` in the API package, listening on `PORT` (default 8080) at `0.0.0.0`. EP-05's Google Buildpacks image runs `env NODE_ENV=production APP_VERSION=<full-commit-sha> node services/api/dist/server.js` from the workspace root.
  - Environment variables listed in step 2.
  - Unauthenticated `GET /healthz`.
- **Contract for the app:** `docs/api/openapi.json`.

**As implemented** (details EP-04 needs beyond the list above):

- `requireSnapshot(store: SnapshotStore, log: FastifyBaseLogger): Promise<Snapshot>` in `src/snapshot/store.ts`.
- `toStationDto(station, options?)` in `src/presenters.ts`, where `options` is `{ distanceMeters? }`, optionally with `{ mode, min, now: Date }`. `toSnapshotMeta(snapshot, now)`.
- `src/schemas.ts` exports `StationDtoSchema`, `SnapshotMetaSchema`, `ErrorResponseSchema`, the `StationDto` and `SnapshotMeta` types, and `errorResponses(...statuses)` for route `response` maps.
- `src/errors.ts` exports `ApiError(statusCode, code: ErrorCode, message)`, the `ErrorCode` enum, and `registerErrorHandling`.
- `src/config.ts` exports `loadConfig`, `ApiConfig`, `ConfigError`, and the enums `SnapshotStoreKind` (`firestore`, `file`), `MapsProviderKind` (`fake`, `apple`), and `LogLevel` (Pino's level names). `ApiConfig`'s `SNAPSHOT_STORE`, `MAPS_PROVIDER`, and `LOG_LEVEL` have those types.
- `src/logging.ts` exports `Severity` (Cloud Logging's `DEFAULT`, `DEBUG`, `INFO`, `WARNING`, `ERROR`, `CRITICAL`), `loggerOptions`, and `registerRequestLogging`.
- `src/appCheck.ts` exports `AppCheckVerifier`, `AppCheckTokenClient`, `FirebaseAppCheckVerifier`, `AllowAllAppCheckVerifier`, `appCheckHook`, and `APP_CHECK_HEADER_NAME`.
- `src/routes/v1/index.ts` exports `v1Routes` and `V1Options` (`config`, `snapshotStore`, `appCheck`, `now`). Every route registered inside it gets `security` and `401`/`429` responses automatically.
- `src/services/stationService.ts` exports `createStationService({ snapshotStore, now }): StationService` with `findNearby(query: NearbyStationsQuery, log)` → `{ stations, snapshot }` and `getStation(id, query: StationLookupQuery, log)` → `{ station, snapshot }`, plus those query and result types. It throws `ApiError` 404 `STATION_NOT_FOUND` and, through `requireSnapshot`, 503 `SNAPSHOT_UNAVAILABLE`. Route handlers call one service method and return its result; EP-04 follows the same pattern.
- `test/helpers.ts` exports `buildTestApp(options?)` (returns `{ app, config, logs, appCheck }`), `InMemorySnapshotStore`, `StaticAppCheckVerifier`, `LogCapture`, `captureLogger`, `testStations`, `testSnapshot`, `VALID_TOKEN`, `AUTH`, `UUID_STATION_ID`, and `SNAPSHOT_AGE_SECONDS`.
- `renderOpenApi()` in `src/openapi.ts`; EP-04 must run `pnpm openapi` after adding routes, or `test/openapi.test.ts` fails.
