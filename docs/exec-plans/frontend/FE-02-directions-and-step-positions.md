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

- [ ] Confirm EP-14 is `done`; create `codex/fe-02-directions-and-step-positions` from an up-to-date `main`; `pnpm test` passes (baseline).
- [ ] `pathIndex` in the Apple client: new `appleClient.test.ts` cases red (no `pathIndex` property), then green.
- [ ] `pathIndex` in the fake provider and the step schema: `fake.test.ts` and `trip/routes.test.ts` expectations updated, red, then green.
- [ ] Directions service and route: `test/directions/routes.test.ts` red (404 `NOT_FOUND` for the unregistered route), then green.
- [ ] Regenerate `docs/api/openapi.json`; `openapi.test.ts` green.
- [ ] Update the `docs/ARCHITECTURE.md` endpoint table.
- [ ] Run every check in Validation and Acceptance, record evidence, update the index, and open the pull request.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: A new endpoint `GET /v1/directions` returning `{ leg: TripLeg }`, rather than extending `/v1/trip` with pinned station IDs. Rationale: a mid-ride reroute needs legs that start at the rider's current position, which is not a station; one generic leg endpoint also serves pickup reroutes. Date: 2026-11-26.
- Decision: The endpoint rejects points more than 25 km apart (straight line) with 400 `VALIDATION_ERROR` "Points are too far apart". Rationale: the Divvy service area is about 25 km across; the limit stops the endpoint from being used as a general directions proxy against the shared Apple Maps quota. Date: 2026-11-26.
- Decision: `pathIndex` is the index of the step's first point in the leg's polyline after duplicate joins are removed; a step with an empty path gets the index of the polyline's current last point (0 when the polyline is empty). Rationale: it lets the app map a position on the polyline to a step without a second geometry array, and it is always a valid index when the polyline is non-empty. Date: 2026-11-26.
- Decision: `walk_instead` trips keep null stations. Rationale: EP-12's e2e suite asserts null stations for that outcome; FE-05 words the "Just walk" screen without the station name instead. Date: 2026-11-26.
- Decision: The Postman collection, smoke checks, and e2e suite are unchanged. Rationale: the e2e shape checks do not inspect step fields, and the new endpoint is covered by route tests with the fake provider; adding it to the deployed suites can be an EP-14-style follow-up if the owner wants it. Date: 2026-11-26.

## Outcomes & Retrospective

Not started.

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

## Interfaces and Dependencies

- `GET /v1/directions`: query `from`, `to` (`"lat,lng"`), `mode` (`walk` | `ride`); 200 `{ leg: TripLeg }`; errors 400 `VALIDATION_ERROR`, 401, 429, 502 `MAPS_UPSTREAM_ERROR`.
- `TripLeg.steps[].pathIndex: integer >= 0`, in both `/v1/trip` and `/v1/directions`.
- `services/api/src/maps/types.ts`: `RouteStep { instruction: string; distanceMeters: number; pathIndex: number }`.
- `services/api/src/services/directionsService.ts`: `createDirectionsService`, `MAX_DIRECTIONS_METERS = 25_000`.
- `services/api/src/routes/v1/directions.ts`: `directionsRoutes`.
- `services/api/src/trip/planTrip.ts`: `fetchLeg` exported.
- No new libraries. Consumers: FE-06 regenerates the app's API types and adds `ApiClient.directions`.

