# EP-03: API core and station endpoints

- **Depends on:** EP-01
- **Branch:** `codex/ep-03-api-core`
- **Owns:** `services/api/**` except `services/api/src/maps/**`, `services/api/src/trip/**`, `services/api/src/routes/v1/places.ts`, `services/api/src/routes/v1/trip.ts`, `services/api/test/maps/**`, `services/api/test/trip/**` (EP-04) and `services/api/scripts/**`, `services/api/test/smoke/**` (EP-05); also `docs/api/**`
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

- [ ] Create the branch; confirm EP-01 is `done`.
- [ ] Dependencies.
- [ ] Config with the Cloud Run guard (`src/config.ts`).
- [ ] Errors and error handler (`src/errors.ts`).
- [ ] Logging (`src/logging.ts`).
- [ ] App Check verifier and hook (`src/appCheck.ts`).
- [ ] Snapshot stores (`src/snapshot/`).
- [ ] App builder, health route, v1 plugin with rate limiting, station routes.
- [ ] Server entry point with graceful shutdown.
- [ ] OpenAPI generation (`src/cli/openapi.ts`) and `docs/api/openapi.json`.
- [ ] Tests (unit and inject), Firestore emulator integration test.
- [ ] Validation; index; pull request.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: reserve `services/api/test/smoke/**` for EP-05 alongside its smoke scripts. Rationale: the GitHub Actions credential adapter needs tests discovered by the existing Vitest configuration without overlapping API-core ownership. This is a documentation revision; implementation remains not started. Date: 2026-10-16.

- Decision: `trustProxy: 1` (trust exactly one proxy hop) instead of `true`. Rationale: on Cloud Run, Google's front end appends the real client IP as the last `X-Forwarded-For` entry. Trusting one hop makes `request.ip` that entry, while `true` would use the leftmost entry, which clients can spoof to dodge rate limits. Date: 2026-10-13.
- Decision: Fastify's built-in request logging is disabled and replaced by one `onResponse` log line containing only method, route pattern, status code, and latency. Rationale: built-in logs include the full URL with coordinates and queries, which the privacy rule forbids. Date: 2026-10-13.
- Decision: in addition to the codes in the plan index, the error format includes `NOT_FOUND` (404, unknown route) and `INTERNAL_ERROR` (500). Rationale: every response needs a defined code. Date: 2026-10-13.
- Decision: station responses include `capacity`, `renting`, and `returning`. `meetsThreshold` appears only when a `mode` is known. Rationale: trip mode re-checks a dropoff with `/stations/:id` and must know whether the station is still returning bikes. Date: 2026-10-13.
- Decision: the OpenAPI generator lives at `src/cli/openapi.ts`. Rationale: `services/api/scripts/**` belongs to EP-05. Date: 2026-10-13.

## Outcomes & Retrospective

Not started.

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
   | `APP_VERSION` | `'dev'` | Set in the Docker image by EP-05 |
   | `LOG_LEVEL` | `'info'` | |
   | `K_SERVICE` | — | Set automatically by Cloud Run |

   **Guard:** if `K_SERVICE` is set and `APP_CHECK_ENFORCED` is false, throw `ConfigError('App Check must be enforced on Cloud Run')`. Config errors list the variable names, never their values.

3. **Errors (`src/errors.ts`).** `ApiError(statusCode, code, message)`, `ErrorCode` union, and `registerErrorHandling(app)`, which sets the error handler and the not-found handler. Every error response is `{ "error": { "code": string, "message": string } }`:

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

Record installed versions here.

## Interfaces and Dependencies

- **Depends on:** EP-01 (shared exports and fixtures) and EP-00 (scripts, `firebase.json`).
- **Provides to EP-04:**
  - `ApiConfig` (already includes `MAPS_PROVIDER` and the Apple variables), `loadConfig`.
  - `ApiError` and the `ErrorCode` union (including `MAPS_UPSTREAM_ERROR` and `NO_USABLE_STATION`).
  - `AppDeps` and `buildApp` in `src/app.ts`; the v1 plugin in `src/routes/v1/index.ts`.
  - `requireSnapshot`, `toStationDto`, `toSnapshotMeta`, `StationDto` and `SnapshotMeta` Zod schemas (export them from `src/schemas.ts` for reuse).
  - Test helpers in `test/helpers.ts`.
- **Provides to EP-05 and EP-07:**
  - Container contract: `node dist/server.js`, listening on `PORT` (default 8080) at `0.0.0.0`.
  - Environment variables listed in step 2.
  - Unauthenticated `GET /healthz`.
- **Contract for the app:** `docs/api/openapi.json`.
