# FE-02: Backend directions endpoint and step positions

- **Depends on:** EP-14 (backend review complete, so no other backend plan is in flight)
- **Branch:** `codex/fe-02-directions-and-step-positions`
- **Owns:** `services/api/src/routes/v1/directions.ts`, `services/api/src/services/directionsService.ts`, `services/api/test/directions/**`; this plan and its row in `docs/exec-plans/frontend/README.md`
- **May also edit:** `services/api/src/routes/v1/index.ts` (register the route); `services/api/src/schemas.ts` (step `pathIndex`, directions query and response); `services/api/src/maps/types.ts` (`RouteStep.pathIndex`); `services/api/src/maps/apple/client.ts` and `services/api/src/maps/fake.ts` (fill `pathIndex`); `services/api/src/trip/planTrip.ts` (export `fetchLeg`); the tests that construct or assert steps: `services/api/test/maps/appleClient.test.ts`, `services/api/test/maps/fake.test.ts`, `services/api/test/trip/routes.test.ts`; `docs/api/openapi.json` (regenerated with `pnpm openapi`); the endpoint table in `docs/ARCHITECTURE.md`
- **Human steps:** No. The change ships through the normal release: merging to `main` deploys and verifies dev, and the owner's next version tag promotes it to prod before FE-07's TestFlight build.

## Purpose / Big Picture

The iOS design needs two things the API does not provide yet:

1. **Directions for one leg.** When a rider's dropoff fills up mid-ride (`docs/design/screens/05-dropoff-rerouted.png`), the app picks a new dropoff and must redraw the ride from where the rider is now, plus the walk from the new dropoff to the destination. `GET /v1/trip` always picks a pickup near its origin, so it cannot do this. After this plan, `GET /v1/directions?from=<lat,lng>&to=<lat,lng>&mode=walk|ride` returns one `TripLeg`.
2. **Where each step starts.** Trip mode shows the current maneuver ("60 m · Turn right onto Monroe St", `docs/design/screens/04-trip-walk-to-pickup.png`) and strikes through finished steps. Steps today carry only an instruction and a distance. After this plan, every step in every leg (from `/v1/trip` and `/v1/directions`) has `pathIndex`: the index in the leg's `polyline` where that step begins, so the app can tell which step the rider is on.

To see it working: with the local API running, `curl -s -H 'X-Firebase-AppCheck: x' 'http://localhost:8080/v1/directions?from=41.8781,-87.6298&to=41.8916,-87.6094&mode=ride'` (App Check off locally) returns `{ "leg": { "kind": "ride", ..., "steps": [{ "instruction": "Ride to destination", "distanceMeters": ..., "pathIndex": 0 }] } }`.

## Progress

- [x] (2026-11-27 22:40Z) Confirmed EP-14 is `done`; created `codex/fe-02-directions-and-step-positions` from an up-to-date `main`; `pnpm test` passes (baseline: api 261, shared 156, e2e 81, refresh-job 64, mobile 127).
- [x] (2026-11-27 22:45Z) `pathIndex` in the Apple client: new `appleClient.test.ts` cases red (no `pathIndex` property), then green.
- [x] (2026-11-27 22:48Z) `pathIndex` in the fake provider and the step schema: `fake.test.ts` and `trip/routes.test.ts` expectations updated, red, then green.
- [x] (2026-11-27 22:52Z) Directions service and route: `test/directions/routes.test.ts` red (404 for the unregistered route), then green.
- [x] (2026-11-27 22:55Z) Regenerated `docs/api/openapi.json` (and `apps/mobile/src/api/schema.d.ts`, see Decision Log); `openapi.test.ts` green.
- [x] (2026-11-27 23:01Z) Updated the `docs/ARCHITECTURE.md` endpoint table.
- [x] (2026-11-27 23:01Z) Ran every local check in Validation and Acceptance, recorded evidence, and updated the index.
- [x] (2026-11-27 23:10Z) Opened the pull request: https://github.com/jacob-rubin/chidock/pull/33.
- [ ] After merge: Cloud Deploy dev rollout verification (refresh, smoke, e2e) passes unchanged (acceptance 5).

## Surprises & Discoveries

- The route test stayed red after the fake provider added `pathIndex` and before `LegSchema` had the field: the Zod response serializer drops unknown keys. Evidence: `expected { kind: 'walk', …(6) } to match object …` with `- "pathIndex": 0` missing from the received step. So `routes.test.ts` itself was the red check for the schema change, and the `openapi.test.ts` fallback in increment 2 was not needed.
- `test/openapi.test.ts` asserts the exact list of documented paths, so it fails on any new route (`expected [ '/health', '/v1/directions', …(4) ] to deeply equal [ Array(5) ]`), not only on a stale `docs/api/openapi.json`.
- `apps/mobile/test/api/schema.test.ts` (FE-01) fails whenever `docs/api/openapi.json` changes until `apps/mobile/src/api/schema.d.ts` is regenerated (`src/api/schema.d.ts is out of date: run pnpm --filter @chidock/mobile run api:types`), so `pnpm test` cannot pass after regenerating the OpenAPI document unless the app's types are regenerated too.

## Decision Log

- Decision: A new endpoint `GET /v1/directions` returning `{ leg: TripLeg }`, rather than extending `/v1/trip` with pinned station IDs. Rationale: a mid-ride reroute needs legs that start at the rider's current position, which is not a station; one generic leg endpoint also serves pickup reroutes. Date: 2026-11-26.
- Decision: The endpoint rejects points more than 25 km apart (straight line) with 400 `VALIDATION_ERROR` "Points are too far apart". Rationale: the Divvy service area is about 25 km across; the limit stops the endpoint from being used as a general directions proxy against the shared Apple Maps quota. Date: 2026-11-26.
- Decision: `pathIndex` is the index of the step's first point in the leg's polyline after duplicate joins are removed; a step with an empty path gets the index of the polyline's current last point (0 when the polyline is empty). Rationale: it lets the app map a position on the polyline to a step without a second geometry array, and it is always a valid index when the polyline is non-empty. Date: 2026-11-26.
- Decision: `walk_instead` trips keep null stations. Rationale: EP-12's e2e suite asserts null stations for that outcome; FE-05 words the "Just walk" screen without the station name instead. Date: 2026-11-26.
- Decision: Edited `services/api/test/openapi.test.ts`, which is not listed under Owns or May also edit: added `/v1/directions` to the exact path list and its 200/400/401/429/502 statuses, plus a case that checks the `from`, `to`, and `mode` parameters and `pathIndex` in the `TripLeg` step. Rationale: the plan requires `openapi.test.ts` to pass, and its exact path list cannot pass with a new route; this is the smallest change that keeps the plan's intent (PLANS.md "Decisions are already made"). Date: 2026-11-27.
- Decision: Regenerated `apps/mobile/src/api/schema.d.ts` (owned by FE-01) with `pnpm --filter @chidock/mobile run api:types`, with no hand edits. Rationale: FE-01's `schema.test.ts` fails whenever `docs/api/openapi.json` changes, and Validation requires `pnpm test` to pass. The change only adds types (the `/v1/directions` operation and `pathIndex`); FE-06 still adds `ApiClient.directions`. Date: 2026-11-27.
- Decision: `test/directions/routes.test.ts` also checks that 24 km apart is accepted, that the 30 km case never calls the maps provider, that `from` out of range and a missing `to` give 400, and that a 502 logs no coordinates. Rationale: these pin down the 25 km limit and the privacy rule at low cost. Date: 2026-11-27.
- Decision: The Postman collection, smoke checks, and e2e suite are unchanged. Rationale: the e2e shape checks do not inspect step fields, and the new endpoint is covered by route tests with the fake provider; adding it to the deployed suites can be an EP-14-style follow-up if the owner wants it. Date: 2026-11-26.

## Outcomes & Retrospective

Code complete locally (2026-11-27). `GET /v1/directions` returns one `TripLeg` for `walk` or `ride`, rejects points more than 25 km apart with 400 `VALIDATION_ERROR`, and turns maps failures into 502 `MAPS_UPSTREAM_ERROR`. Every step from `/v1/trip` and `/v1/directions` carries `pathIndex`. `docs/api/openapi.json`, the app's generated `schema.d.ts`, and the `docs/ARCHITECTURE.md` endpoint table match. Lint, typecheck, `pnpm test`, and `scripts/ci/check.sh` pass. Pull request: https://github.com/jacob-rubin/chidock/pull/33. What remains: the post-merge dev rollout verification (acceptance 5), after which the index row can move to `done`.

Lesson: any API contract change now also touches the mobile app's generated types, because FE-01's `schema.test.ts` compares them with `docs/api/openapi.json`. Future backend plans that change the contract should list `apps/mobile/src/api/schema.d.ts` under May also edit.

## Context and Orientation

The API is a Fastify 5 service in `services/api` with Zod schemas (`fastify-type-provider-zod`). Relevant files:

- `src/routes/v1/index.ts` registers every `/v1` route plugin after the shared rate limit (60 requests per minute per IP) and App Check hooks; routes there automatically get the `AppCheck` security entry and 401 and 429 error responses in OpenAPI.
- `src/routes/v1/trip.ts` shows the route pattern: a `FastifyPluginAsyncZod` with a `querystring` schema, `response: { 200: ..., ...errorResponses(400, 502, 503) }`, and a service created from options.
- `src/schemas.ts` holds `LatLngParamSchema` (parses `"lat,lng"` into `{ lat, lng }`), `LegSchema` (`TripLeg` in OpenAPI), `errorResponses`, and `ErrorCode` use.
- `src/trip/planTrip.ts` has a private `fetchLeg(maps, kind, from, to)` that calls `maps.directions` with `TransportType.Walking` or `Cycling` and rounds distance and duration, and `translateMapsErrors` (from `src/maps/errors.ts`) turns `MapsUpstreamError` into 502 `MAPS_UPSTREAM_ERROR`.
- `src/maps/types.ts` defines `RouteStep { instruction; distanceMeters }`, `Directions`, and the `MapsProvider` interface with `fake` (`src/maps/fake.ts`: straight line, one step) and `apple` implementations.
- `src/maps/apple/client.ts` `toDirections`: Apple Maps returns all steps and all step paths flattened; the route lists `stepIndexes`, each step has a `stepPathIndex` into `stepPaths`, and the polyline is the concatenation of step paths with consecutive duplicate points dropped.
- Tests use `buildTestApp` and `AUTH` from `test/helpers.ts`; `test/openapi.test.ts` fails when `docs/api/openapi.json` differs from the generated document (regenerate with `pnpm openapi`).
- `@chidock/shared` exports `haversineMeters`.

Privacy (`docs/agents/GUARDRAILS.md`): request logs carry only method, route pattern, status, and latency; maps calls log only operation and outcome through `logMapsRequest`. The new route adds no logging.

## Plan of Work

**Step positions.** Add `pathIndex: number` to `RouteStep` with the comment "Index in the leg polyline where this step starts." In `toDirections`, before appending each step's path, compute its start index: if the path's first point equals the polyline's last point, the index is `polyline.length - 1`; otherwise `polyline.length`; for an empty path, `max(0, polyline.length - 1)`. The fake provider's single step gets `pathIndex: 0`. In `LegSchema`, the step object gains `pathIndex: z.int().min(0).describe('Index in this leg's polyline where the step starts')`. Update every place that builds or asserts a step (`rg -n "instruction" services/api` lists them).

**Directions.** Export `fetchLeg` from `planTrip.ts` unchanged. `src/services/directionsService.ts`: `createDirectionsService({ maps }: { maps: MapsProvider })` returning `{ directions(query: { from: LatLng; to: LatLng; mode: LegKind }): Promise<{ leg: TripLeg }> }`. It throws `ApiError(400, ErrorCode.ValidationError, 'Points are too far apart')` when `haversineMeters(from, to) > MAX_DIRECTIONS_METERS` (`25_000`, exported from the service), and otherwise returns `{ leg: await translateMapsErrors(fetchLeg(maps, mode, from, to)) }`. `src/routes/v1/directions.ts`: `directionsRoutes` plugin with options `{ maps }`, `GET /directions`, `summary: 'Directions for one leg'`, querystring `{ from: LatLngParamSchema, to: LatLngParamSchema, mode: z.enum(LegKind) }` with descriptions, response `{ 200: DirectionsResponseSchema, ...errorResponses(400, 502) }` where `DirectionsResponseSchema = z.object({ leg: LegSchema })` in `schemas.ts`. Register it in `v1Routes` with `{ maps: options.maps }`.

**Contract and docs.** Run `pnpm openapi` and commit `docs/api/openapi.json`. Add a row to the "Other v1 endpoints" table in `docs/ARCHITECTURE.md`: "`GET /directions?from=&to=&mode=` | Calls Apple Maps Server API walking or cycling directions for one leg (trip-mode reroutes). Points at most 25 km apart; rate-limited per IP."

**Red-green increments.**

1. `appleClient.test.ts`: extend the existing route fixture assertion so each expected step includes the `pathIndex` that the rule in Plan of Work gives for the fixture's step paths (work the values out by hand from the fixture and write them as literals); add a case with two steps whose paths do not share an endpoint and one with an empty path. Red: `expected { instruction: …, distanceMeters: … } to deeply equal { …, pathIndex: 0 }`.
2. `fake.test.ts` and `trip/routes.test.ts`: expected steps gain `pathIndex: 0`. Red, then green after the fake provider and schema change. If the route test already passes before `LegSchema` gains the field (because the serializer passes unknown keys through), record that, and use increment 4's `openapi.test.ts` failure (the committed document lacks `pathIndex`) as the red check for the schema change.
3. `test/directions/routes.test.ts` with `buildTestApp` and the fake provider: 200 and the leg shape for `mode=walk` and `mode=ride` (ride uses the cycling instruction "Ride to destination"); 400 `VALIDATION_ERROR` for a missing `mode`, `mode=drive`, a malformed `from`, and two points 30 km apart; 502 `MAPS_UPSTREAM_ERROR` when a stub provider throws `MapsUpstreamError`; 401 `APP_CHECK_REQUIRED` without the header when App Check is enforced. Red: every case gets 404 before the route exists.
4. `openapi.test.ts` fails until `docs/api/openapi.json` is regenerated.

## Concrete Steps

```sh
git switch main && git pull --ff-only && git switch -c codex/fe-02-directions-and-step-positions
pnpm --filter @chidock/api exec vitest run test/maps test/trip test/directions   # red, then green per increment
pnpm openapi
pnpm lint && pnpm typecheck && pnpm test
bash scripts/ci/check.sh
```

Manual local check (no credentials):

```sh
SNAPSHOT_WRITER=file pnpm job:run
APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api
curl -s 'http://localhost:8080/v1/directions?from=41.8781,-87.6298&to=41.8916,-87.6094&mode=ride'
curl -s -o /dev/null -w '%{http_code}\n' 'http://localhost:8080/v1/directions?from=41.8781,-87.6298&to=42.1500,-87.6298&mode=walk'   # 400
```

The coordinates are the Loop and Navy Pier, the public landmarks EP-11 already commits.

## Validation and Acceptance

1. `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `bash scripts/ci/check.sh` pass.
2. The tests in Plan of Work exist, and their red runs failed on assertions (recorded in Artifacts and Notes).
3. `docs/api/openapi.json` contains `/v1/directions` with `from`, `to`, and `mode` parameters, 200 / 400 / 401 / 429 / 502 responses, and `pathIndex` in the `TripLeg` step object; `openapi.test.ts` passes.
4. The local ride request returns one leg with `"kind": "ride"` and a step with `"pathIndex": 0`; the 30 km request returns `400`; `/v1/trip` responses also carry `pathIndex` on every step.
5. After merge, the Cloud Deploy dev rollout's verification (refresh, smoke, e2e) passes unchanged.

## Idempotence and Recovery

Code and regeneration steps repeat safely. If dev verification fails after merge, revert the merge commit on `main` (a new release redeploys the previous behavior); the app does not use the endpoint until FE-06.

## Artifacts and Notes

Example response (fake provider):

```json
{
  "leg": {
    "kind": "ride",
    "from": { "lat": 41.8781, "lng": -87.6298 },
    "to": { "lat": 41.8916, "lng": -87.6094 },
    "distanceMeters": 2846,
    "durationSeconds": 569,
    "polyline": [[41.8781, -87.6298], [41.8916, -87.6094]],
    "steps": [{ "instruction": "Ride to destination", "distanceMeters": 2846, "pathIndex": 0 }]
  }
}
```

The numbers are illustrative; record the actual local output (with the landmark coordinates only) here.

### Evidence (2026-11-27)

Red runs (`pnpm --filter @chidock/api exec vitest run <file>`):

- `test/maps/appleClient.test.ts`: 3 failed. Fixture case `- "pathIndex": 0, - "pathIndex": 0, - "pathIndex": 1` missing from the received steps; the new cases gave `expected [ undefined, undefined, undefined ] to deeply equal [ +0, 1, 2 ]` and `expected [ undefined, undefined ] to deeply equal [ +0, +0 ]`.
- `test/maps/fake.test.ts` and `test/trip/routes.test.ts`: 3 failed (`- "pathIndex": 0`). After the fake provider change, 1 still failed (the route test) until `LegSchema` gained the field.
- `test/directions/routes.test.ts`: 11 failed, all `expected 404 to be 200|400|401|502`.
- `test/openapi.test.ts`: 2 failed after the route existed (path list, committed document); 1 failed (committed document) after the path list was updated, until `pnpm openapi` ran.

Green runs:

```text
pnpm lint            All matched files use Prettier code style!
pnpm typecheck       no errors
pnpm test            shared 156, e2e 81, refresh-job 64, mobile 127 (21 suites), api 275 (29 files): all passed
bash scripts/ci/check.sh   exit 0 ("all verify-env checks passed")
```

`docs/api/openapi.json`: `/v1/directions` has parameters `from`, `to`, `mode` and responses `200, 400, 401, 429, 502`; `TripLeg.steps[].pathIndex` is `{"type":"integer","minimum":0,"maximum":9007199254740991,"description":"Index in this leg's polyline where the step starts"}` (`z.int()` adds the safe-integer maximum).

Local manual check (fake provider, `SNAPSHOT_WRITER=file pnpm job:run` wrote 2084 stations, then `APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api`):

```text
$ curl -s 'http://localhost:8080/v1/directions?from=41.8781,-87.6298&to=41.8916,-87.6094&mode=ride'
{"leg":{"kind":"ride","from":{"lat":41.8781,"lng":-87.6298},"to":{"lat":41.8916,"lng":-87.6094},"distanceMeters":2937,"durationSeconds":653,"polyline":[[41.8781,-87.6298],[41.8916,-87.6094]],"steps":[{"instruction":"Ride to destination","distanceMeters":2937,"pathIndex":0}]}}
$ curl -s -o /dev/null -w '%{http_code}\n' 'http://localhost:8080/v1/directions?from=41.8781,-87.6298&to=42.1500,-87.6298&mode=walk'
400
$ curl -s 'http://localhost:8080/v1/trip?from=41.8781,-87.6298&to=41.8916,-87.6094'   # steps only
ok: Walk to destination (pathIndex 0), Ride to destination (pathIndex 0), Walk to destination (pathIndex 0)
```

The API log from that session contained no coordinates or query strings (`grep -cE "41\.8|87\.6|from=" → 0`). No libraries were added (zod 4.6.7, fastify 5.12.7 unchanged).

## Interfaces and Dependencies

- `GET /v1/directions`: query `from`, `to` (`"lat,lng"`), `mode` (`walk` | `ride`); 200 `{ leg: TripLeg }`; errors 400 `VALIDATION_ERROR`, 401, 429, 502 `MAPS_UPSTREAM_ERROR`.
- `TripLeg.steps[].pathIndex: integer >= 0`, in both `/v1/trip` and `/v1/directions`.
- `services/api/src/maps/types.ts`: `RouteStep { instruction: string; distanceMeters: number; pathIndex: number }`.
- `services/api/src/services/directionsService.ts`: `createDirectionsService`, `MAX_DIRECTIONS_METERS = 25_000`.
- `services/api/src/routes/v1/directions.ts`: `directionsRoutes`.
- `services/api/src/trip/planTrip.ts`: `fetchLeg` exported.
- No new libraries. Consumers: FE-06 regenerates the app's API types and adds `ApiClient.directions`.

