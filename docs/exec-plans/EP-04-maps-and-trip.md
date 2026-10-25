# EP-04: Maps providers, place search, and trip

- **Depends on:** EP-03
- **Branch:** `codex/ep-04-maps-and-trip`
- **Owns:** `services/api/src/maps/**`, `services/api/src/trip/**`, `services/api/src/services/tripService.ts`, `services/api/src/routes/v1/places.ts`, `services/api/src/routes/v1/trip.ts`, `services/api/test/maps/**`, `services/api/test/trip/**`, `services/api/test/services/tripService.test.ts`
- **May also edit:** `services/api/src/app.ts` (add `maps` to `AppDeps`), `services/api/src/server.ts` (construct the maps provider), `services/api/src/routes/v1/index.ts` (register the two new routes), `services/api/src/schemas.ts` (add trip and place schemas), `services/api/test/helpers.ts` (default fake maps provider), `services/api/package.json` (dependencies), `docs/api/openapi.json` (regenerate)
- **Human steps:** No

## Purpose / Big Picture

This plan delivers ChiDock's core feature. One call to `GET /v1/trip` returns:

- a pickup station with bikes near the user
- a dropoff station with open docks near the destination
- a three-leg route (walk, ride, walk) with distances, durations, and an estimated total time

It also adds `GET /v1/places/search` for destination search.

Routing and search go through a `MapsProvider` interface with two implementations:

- **Fake:** used now, in tests and in both cloud environments, because Apple Maps credentials do not exist yet.
- **Apple:** a real Apple Maps Server API client, fully unit-tested with mocked HTTP, switched on later (EP-09) by setting `MAPS_PROVIDER=apple`.

After this plan:

- `APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api` followed by `curl 'localhost:8080/v1/trip?from=41.8781,-87.6298&to=41.8917,-87.6086'` returns a complete trip from the Loop to Navy Pier (fake routes, real stations).
- `curl 'localhost:8080/v1/places/search?q=navy'` returns Navy Pier.

## Progress

- [ ] Create the branch; confirm EP-03 is `done`.
- [ ] Dependencies (`jose`, `lru-cache`, `@google-cloud/secret-manager`).
- [ ] `MapsProvider` types and `MapsUpstreamError`.
- [ ] Fake provider and places fixture.
- [ ] Search cache wrapper.
- [ ] Apple token manager, secret loader, and Apple provider.
- [ ] `createMapsProvider(config)` factory.
- [ ] Trip planning (`src/trip/planTrip.ts`) and the trip service (`src/services/tripService.ts`).
- [ ] Routes `places.ts` and `trip.ts`; wire into the app, server, and v1 plugin.
- [ ] Tests; regenerate OpenAPI; validation; index; pull request.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: the destination's service area is checked before the origin's. Rationale: an unreachable destination is the more common and more useful message. Date: 2026-10-13.
- Decision: `walk_instead` responses have `pickup: null`, `dropoff: null`, and a single walking leg from origin to destination. Rationale: the app shows a "walk instead" suggestion, not station cards. Date: 2026-10-13.
- Decision: maps errors never include request URLs or coordinates in their messages. Rationale: Apple Maps URLs contain coordinates and queries, and errors get logged (TD-19). Date: 2026-10-13.
- Decision: each maps call logs `{ event: 'maps_request', provider, operation, outcome, latencyMs }`. Rationale: the spec asks to track Apple Maps usage against its quota; EP-07 can count these. Date: 2026-10-13.
- Decision: route handlers only take validated input, call one service method, and return its result; snapshot reads, selection, presenters, and `ApiError`s live in services. `trip.ts` calls `createTripService`; `places.ts` calls the `MapsProvider` directly because it is already the service. Rationale: EP-03 split `src/routes/v1/stations.ts` the same way (`src/services/stationService.ts`), and this keeps the routes consistent. Date: 2026-10-25.

## Outcomes & Retrospective

Not started.

## Context and Orientation

Read `docs/ARCHITECTURE.md` section 3 (the `/v1/trip` sequence) and the "Edge cases" and "Features" sections of `docs/PRODUCT_SPEC.md`.

Terms:

- **Apple Maps Server API:** Apple's HTTP API for search, geocoding, and directions, called only from the backend. Authentication has two steps:
  1. Sign a short-lived JWT (JSON Web Token) with an Apple-issued private key (a `.p8` file, ES256 algorithm), using the Apple Team ID as issuer and the Key ID in the header.
  2. Exchange that JWT at `GET https://maps-api.apple.com/v1/token` (header `Authorization: Bearer <jwt>`) for an access token (`{ accessToken, expiresInSeconds }`). Use the access token as `Authorization: Bearer <accessToken>` on the other endpoints.

  Official docs: https://developer.apple.com/documentation/applemapsserverapi. Directions support `transportType` values including `Walking` and `Cycling`.
- **Secret Manager:** Google's secret store. The `.p8` key lives in the secret `apple-maps-private-key` (created empty by EP-07; filled in EP-09). `APPLE_MAPS_KEY_SECRET` holds the full version name, e.g. `projects/<id>/secrets/apple-maps-private-key/versions/latest`.
- **Service area:** a point is inside it when some Divvy station is within 1,500 m (`checkServiceArea` in `@chidock/shared`).

What exists after EP-03:

- `buildApp(deps)` in `services/api/src/app.ts` and the v1 plugin in `services/api/src/routes/v1/index.ts`, which handles App Check, rate limiting (60 per minute per IP), and station routes.
- `ApiError` with codes `ErrorCode.MapsUpstreamError` (502, `MAPS_UPSTREAM_ERROR`) and `ErrorCode.NoUsableStation` (503, `NO_USABLE_STATION`) already defined.
- `requireSnapshot`, `toStationDto`, `toSnapshotMeta`, and the `StationDto` and `SnapshotMeta` schemas in `src/schemas.ts`.
- The route/service pattern: `src/routes/v1/stations.ts` holds Zod schemas and one-line handlers that call `createStationService({ snapshotStore, now })` from `src/services/stationService.ts`. Every route service goes in `src/services/` (tests in `test/services/`). Services take the per-request logger (`request.log`) as an argument and never see requests or replies.
- `ApiConfig` with `MAPS_PROVIDER` (a `MapsProviderKind` enum from `src/config.ts`: `Fake = 'fake'`, `Apple = 'apple'`), `APPLE_MAPS_TEAM_ID`, `APPLE_MAPS_KEY_ID`, and `APPLE_MAPS_KEY_SECRET` (validated: all three required when the provider is `apple`).
- Test helpers in `services/api/test/helpers.ts`.

From `@chidock/shared`: `selectStation`, `checkServiceArea`, `haversineMeters`, `LatLng`, constants, and fixtures (`LOOP`, `offsetMeters`, `makeStation`, `makeSnapshot`, `FIXTURE_NOW`).

## Plan of Work

1. **Types (`src/maps/types.ts`).**

   ```ts
   export type TransportType = 'Walking' | 'Cycling';
   export interface Place { name: string; address: string | null; lat: number; lng: number }
   export interface RouteStep { instruction: string; distanceMeters: number }
   export interface Directions {
     distanceMeters: number;
     durationSeconds: number;
     polyline: Array<[number, number]>; // [lat, lng]
     steps: RouteStep[];
   }
   export interface MapsProvider {
     readonly name: MapsProviderKind;
     search(q: string, near: LatLng): Promise<Place[]>;
     directions(from: LatLng, to: LatLng, transport: TransportType): Promise<Directions>;
   }
   export class MapsUpstreamError extends Error {} // message never contains URLs or coordinates
   ```

2. **Fake provider (`src/maps/fake.ts` and `src/maps/places.fixture.ts`).**

   Directions:
   - `distanceMeters = round(haversine × 1.3)`.
   - `durationSeconds = round(distance / speed)`, with Walking at 1.4 m/s and Cycling at 4.5 m/s.
   - `polyline = [[from.lat, from.lng], [to.lat, to.lng]]`.
   - One step: `{ instruction: 'Walk to destination' | 'Ride to destination', distanceMeters }`.

   Search: case-insensitive substring match of `q` against fixture names, sorted by distance from `near`, at most 8 results.

   Fixture places (`name`, `lat`, `lng`; `address` may be null):

   | Name | Lat | Lng |
   | --- | --- | --- |
   | Willis Tower | 41.8789 | -87.6359 |
   | Chicago Union Station | 41.8786 | -87.6403 |
   | Ogilvie Transportation Center | 41.8832 | -87.6406 |
   | Navy Pier | 41.8917 | -87.6086 |
   | Millennium Park | 41.8826 | -87.6226 |
   | Field Museum | 41.8663 | -87.6170 |
   | Wrigley Field | 41.9484 | -87.6553 |
   | Lincoln Park Zoo | 41.9211 | -87.6340 |
   | UIC Quad | 41.8708 | -87.6505 |
   | Logan Square | 41.9294 | -87.7076 |
   | Wicker Park | 41.9088 | -87.6776 |
   | University of Chicago | 41.7886 | -87.5987 |
   | Garfield Park Conservatory | 41.8863 | -87.7173 |
   | Chinatown Gate | 41.8526 | -87.6322 |
   | O'Hare International Airport | 41.9742 | -87.9073 |

3. **Search cache (`src/maps/searchCache.ts`).** `withSearchCache(provider, { max: 5000, ttlMs: 24 * 3600 * 1000 })` returns a `MapsProvider` that caches `search` results in `lru-cache`.
   - Key: `normalize(q) + '|' + near.lat.toFixed(3) + ',' + near.lng.toFixed(3)`, where `normalize` trims, lowercases, and collapses whitespace.
   - Only successful results are cached; `directions` is not cached.

4. **Apple provider (`src/maps/apple/`).**
   - **`secret.ts`:** `loadSecretText(name: string): Promise<string>` using `SecretManagerServiceClient.accessSecretVersion`. The result is cached after the first success.
   - **`token.ts`:** `AppleTokenManager({ teamId, keyId, loadPrivateKey: () => Promise<string>, fetchImpl, now })`.
     - `getAccessToken()` signs a JWT with `jose`: `importPKCS8(pem, 'ES256')`, protected header `{ alg: 'ES256', kid: keyId, typ: 'JWT' }`, claims `iss = teamId`, `iat = now`, `exp = now + 30 min`.
     - It calls `GET https://maps-api.apple.com/v1/token` and caches `accessToken` until `now + expiresInSeconds - 60` seconds.
     - Concurrent callers share one in-flight request.
     - `invalidate()` clears the cache.
   - **`client.ts`:** `AppleMapsProvider({ tokens, fetchImpl, timeoutMs = 5000 })`.
     - `search`: `GET https://maps-api.apple.com/v1/search?q=<q>&searchLocation=<lat>,<lng>&limitToCountries=US&lang=en-US`. Map `results[]` to `Place`: `name`, `address = formattedAddressLines.join(', ')` or `null`, `lat`/`lng` from `coordinate.latitude`/`coordinate.longitude`. Take the first 8.
     - `directions`: `GET https://maps-api.apple.com/v1/directions?origin=<lat>,<lng>&destination=<lat>,<lng>&transportType=<Walking|Cycling>&lang=en-US`. From `routes[0]`, take `distanceMeters` and `durationSeconds`. Build `steps` from the response's top-level `steps` array, indexed by `routes[0].stepIndexes`, as `{ instruction: instructions ?? '', distanceMeters }`. Build `polyline` by concatenating `stepPaths[step.stepPathIndex]` points (`{ latitude, longitude }`) for those steps, dropping consecutive duplicates.
     - A missing `routes[0]` throws `MapsUpstreamError('No route found')`.
     - Every request uses `AbortSignal.timeout(timeoutMs)`. On HTTP 401, call `tokens.invalidate()` and retry once. Any other non-2xx, network error, or timeout throws `MapsUpstreamError` with the operation and status only.
     - Response parsing uses Zod schemas that are tolerant of extra fields.
     - Before finishing, compare these field names with Apple's current documentation and record any differences in the Decision Log; the unit tests encode whatever shape you confirm.
   - **Usage logging:** both providers log `maps_request` events (see the Decision Log) through a logger passed in at construction.

5. **Factory (`src/maps/index.ts`).** `createMapsProvider(config, logger)` returns `withSearchCache(fake)` or `withSearchCache(apple)` according to `MAPS_PROVIDER`. The Apple provider loads the key lazily on its first call, so startup never needs Secret Manager.

6. **Trip planning (`src/trip/planTrip.ts`).**

   ```ts
   planTrip({ from, to, minBikes, minDocks, snapshot, maps, now }): Promise<TripResult>
   ```

   1. If `!checkServiceArea(to)`, return outcome `destination_outside_service_area`. Otherwise, if `!checkServiceArea(from)`, return `origin_outside_service_area`. Both have `pickup: null`, `dropoff: null`, `legs: []`, `totals: { distanceMeters: 0, durationSeconds: 0 }`, and `warnings: []`.
   2. `pickup = selectStation(StationMode.Pickup, from, minBikes, ...)` and `dropoff = selectStation(StationMode.Dropoff, to, minDocks, ...)`. If either is `null`, throw `ApiError(503, ErrorCode.NoUsableStation)`.
   3. If `pickup.station.id === dropoff.station.id`, return outcome `walk_instead` with one leg `directions(from, to, 'Walking')`.
   4. Otherwise, fetch three legs in parallel with `Promise.all`:
      - walk: `from` → pickup
      - ride: pickup → dropoff (`Cycling`)
      - walk: dropoff → `to`

      Return outcome `ok`.
   5. `MapsUpstreamError` becomes `ApiError(502, ErrorCode.MapsUpstreamError)`.

   Each leg is `{ kind: 'walk' | 'ride', from: LatLng, to: LatLng, distanceMeters, durationSeconds, polyline, steps }`. `totals` sums the legs. `warnings` collects the non-null selection warnings (pickup first). `pickup` and `dropoff` are `toStationDto(station, { distanceMeters, mode, min })`; with a low-availability warning, `meetsThreshold` is false.

   **Trip service (`src/services/tripService.ts`).** `createTripService({ snapshotStore, maps, now }): TripService`, where `TripService` has `planTrip(query: TripQuery, log: FastifyBaseLogger): Promise<TripResult & { snapshot: SnapshotMeta }>` and `TripQuery` is `{ from: LatLng; to: LatLng; minBikes: number; minDocks: number }`. It calls `requireSnapshot(snapshotStore, log)`, then the pure `planTrip` above with `now()`, and adds `snapshot: toSnapshotMeta(snapshot, now)`. It imports only Fastify's logger type.

7. **Routes.**
   - Handlers only take validated input, call one service method, and return its result (see `src/routes/v1/stations.ts`). Each route plugin creates its service once from its options.
   - **`src/routes/v1/places.ts`:** `GET /v1/places/search`.
     - Query: `q` (trimmed, 2..100 characters), `near` (optional `"lat,lng"`, default `41.8781,-87.6298`).
     - Response 200: `{ places: Place[] }`.
     - Route-level rate limit: `config: { rateLimit: { max: 20, timeWindow: '1 minute' } }`.
   - **`src/routes/v1/trip.ts`:** `GET /v1/trip`.
     - Query: `from` and `to` as `"lat,lng"` (regex `^-?\d{1,3}(\.\d+)?,-?\d{1,3}(\.\d+)?$`, then range-checked), `minBikes` and `minDocks` (integers 1..20, default 2).
     - Options `{ snapshotStore, maps, now }`; the handler is `trip.planTrip(request.query, request.log)` on `createTripService(options)`.
     - Response 200: `{ outcome, pickup, dropoff, legs, totals, warnings, snapshot }`.
   - Put the shared `"lat,lng"` parser and the Zod schemas (`PlaceSchema`, `LegSchema`, `TripResponseSchema`) in `src/schemas.ts`.

8. **Wiring (integration points).**
   - Add `maps: MapsProvider` to `AppDeps` in `src/app.ts` and pass it to the v1 plugin.
   - Register `places.ts` and `trip.ts` in `src/routes/v1/index.ts`.
   - In `src/server.ts`, build the provider with `createMapsProvider(config, app.log)`; if needed, use a child logger created before `buildApp`.
   - In `test/helpers.ts`, default `maps` to the fake provider.

9. **Tests.**
   - `test/maps/fake.test.ts`
   - `test/maps/searchCache.test.ts`
   - `test/maps/appleToken.test.ts`
   - `test/maps/appleClient.test.ts`
   - `test/trip/planTrip.test.ts`
   - `test/services/tripService.test.ts` (snapshot meta is added; a missing snapshot gives 503 `SNAPSHOT_UNAVAILABLE`)
   - `test/trip/routes.test.ts` (inject tests for `/v1/trip` and `/v1/places/search`)

   For Apple tests, generate a key pair with `jose.generateKeyPair('ES256', { extractable: true })` and export it as PKCS8. Verify the signed JWT with the public key.

10. **Regenerate OpenAPI** with `pnpm openapi` and commit `docs/api/openapi.json`.

## Concrete Steps

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-04-maps-and-trip
pnpm --filter @chidock/api add jose lru-cache @google-cloud/secret-manager
# implement
pnpm --filter @chidock/api test
pnpm openapi
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Manual check (fixture or live snapshot file, fake maps):

```sh
APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file MAPS_PROVIDER=fake pnpm dev:api
curl -s 'localhost:8080/v1/places/search?q=navy'
curl -s 'localhost:8080/v1/trip?from=41.8781,-87.6298&to=41.8917,-87.6086'
```

## Validation and Acceptance

1. **Trip outcomes** (`planTrip` unit tests and inject tests, using stations placed with `offsetMeters`):
   - `ok` with three legs in order walk, ride, walk. Totals equal the sums. Leg endpoints equal origin → pickup → dropoff → destination.
   - `walk_instead`: one station serves both ends, so one walking leg and null stations.
   - `destination_outside_service_area`: destination 2 km from every station. No maps calls are made (assert with a spy).
   - `origin_outside_service_area`: origin far, destination inside.
   - Warnings `LOW_AVAILABILITY_PICKUP`, `LOW_AVAILABILITY_DROPOFF`, `FAR_PICKUP`, and `FAR_DROPOFF` each appear in the response, and `meetsThreshold` is false for low availability.
   - No usable pickup gives 503 `NO_USABLE_STATION`.
   - A provider throwing `MapsUpstreamError` gives 502 `MAPS_UPSTREAM_ERROR`; the log line has no coordinates.
   - Invalid `from` (`abc`, `91,0`) or `minBikes=0` gives 400 `VALIDATION_ERROR`. A missing token gives 401 (App Check still applies).
   - `snapshot` metadata is present in every trip response.
2. **Search:**
   - `q=navy` returns Navy Pier.
   - `q=a` gives 400.
   - Results are capped at 8.
   - The second identical query (different casing and spacing) hits the cache (the provider spy is called once).
   - The 21st search in a minute from one IP gives 429, while `/v1/stations/nearby` from that IP still works until 60.
3. **Apple provider** (mocked `fetchImpl`):
   - The JWT has `alg ES256`, `kid`, `iss`, and `exp - iat === 1800`.
   - The token endpoint is called once for two sequential calls and once for two concurrent calls; it is called again after the expiry minus 60 s (fake clock).
   - A 401 from `/v1/directions` causes exactly one token refresh and retry.
   - Search mapping (address join, null address, the cap of 8) and directions mapping (distance, duration, steps, polyline concatenation with de-duplication) match the fixtures.
   - A 500 response or a timeout gives `MapsUpstreamError` whose message has no `maps-api.apple.com` URL, `q=`, or digits from the coordinates.
   - The secret loader is called once across many requests.
4. `pnpm openapi` output includes `/v1/trip` and `/v1/places/search` with full response schemas, and is stable across two runs.
5. `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` exit 0; all EP-03 tests still pass.

## Idempotence and Recovery

Pure code; hermetic tests. No real Apple or Google calls are made by tests. If Apple's documented response shape differs from this plan, follow Apple's docs, update the fixtures, and record the change in the Decision Log; the public `MapsProvider` interface must not change.

## Artifacts and Notes

Example `/v1/trip` response (fake maps, abbreviated):

```json
{
  "outcome": "ok",
  "pickup": { "id": "…", "name": "State St & Adams St", "bikes": 6, "docks": 19, "distanceMeters": 228, "meetsThreshold": true, "…": "…" },
  "dropoff": { "id": "…", "name": "Streeter Dr & Grand Ave", "bikes": 3, "docks": 25, "distanceMeters": 140, "meetsThreshold": true, "…": "…" },
  "legs": [
    { "kind": "walk", "from": { "lat": 41.8781, "lng": -87.6298 }, "to": { "lat": 41.8794, "lng": -87.6277 }, "distanceMeters": 296, "durationSeconds": 211, "polyline": [[41.8781, -87.6298], [41.8794, -87.6277]], "steps": [{ "instruction": "Walk to destination", "distanceMeters": 296 }] },
    { "kind": "ride", "…": "…" },
    { "kind": "walk", "…": "…" }
  ],
  "totals": { "distanceMeters": 4120, "durationSeconds": 1290 },
  "warnings": [],
  "snapshot": { "fetchedAt": "2026-10-14T15:02:07.311Z", "ageSeconds": 41, "stale": false }
}
```

Record installed versions here.

## Interfaces and Dependencies

- **Depends on:** EP-03 (app, errors, schemas, helpers) and EP-01 (selection functions, fixtures).
- **Libraries:** `jose`, `lru-cache`, `@google-cloud/secret-manager` (latest).
- **Exports:** `MapsProvider`, `Place`, `Directions`, `TransportType`, `MapsUpstreamError`, `createMapsProvider` (`src/maps/index.ts`), `planTrip` and `TripResult` (`src/trip/planTrip.ts`), and `createTripService`, `TripService`, and `TripQuery` (`src/services/tripService.ts`).
- **HTTP contract added to `docs/api/openapi.json`:** `GET /v1/trip` and `GET /v1/places/search`.
- **Runtime configuration used by EP-07 and EP-09:**
  - `MAPS_PROVIDER` (`fake` or `apple`), `APPLE_MAPS_TEAM_ID`, `APPLE_MAPS_KEY_ID`, `APPLE_MAPS_KEY_SECRET`.
  - The API service account needs `roles/secretmanager.secretAccessor` on `apple-maps-private-key` only.
- **Log event used by EP-07 (optional metric):** `maps_request`.
