# EP-01: Shared domain package

- **Depends on:** EP-00
- **Branch:** `codex/ep-01-shared-domain`
- **Owns:** `packages/shared/**`
- **May also edit:** nothing else
- **Human steps:** No

## Purpose / Big Picture

Both backend services need the same rules for Divvy data. The refresh job parses the Divvy feeds and merges them into a compact snapshot; the API reads that snapshot and picks stations. This plan builds those rules once in `@chidock/shared` as pure, well-tested functions:

- validate the two Divvy GBFS feeds
- merge them into compact station records
- define the snapshot format, including JSON (de)serialization for local files
- compute straight-line distance
- decide which stations are usable, choose pickup and dropoff stations, list nearby stations, and detect when a point is outside the Divvy service area

After this plan, `pnpm --filter @chidock/shared test` proves every Divvy data quirk and every station-selection rule from the product spec with unit tests, using no network or cloud services.

## Progress

- [ ] Create the branch; confirm EP-00 is `done`.
- [ ] Add `zod@^4` as a dependency of `@chidock/shared`.
- [ ] GBFS schemas and parsers (`src/gbfs.ts`).
- [ ] Snapshot types, schema, serialization (`src/snapshot.ts`).
- [ ] Merge (`src/merge.ts`).
- [ ] Geometry (`src/geo.ts`).
- [ ] Selection rules and constants (`src/selection.ts`).
- [ ] Test fixtures and helpers (`src/testing/*`).
- [ ] Unit tests for every module; validation; index update; pull request.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: an individual station record that fails validation is skipped and counted (`invalidCount`) instead of failing the whole feed; a broken envelope (missing or non-array `data.stations`) fails the whole feed. Rationale: one malformed station should not stop refreshes for 2,000 others, and the refresh job separately fails if too few stations survive (EP-02). Date: 2026-10-13.
- Decision: `is_renting` and `is_returning` accept `0`, `1`, `true`, or `false`. Rationale: Divvy's GBFS 1.1 sends integers, but GBFS 2.x and later send booleans; accepting both costs nothing. Date: 2026-10-13.
- Decision: the service-area check counts every station in the snapshot, whatever its status. Rationale: the spec defines the service area by station presence ("no station within about 1.5 km"), not availability. Date: 2026-10-13.
- Decision: ties in distance are broken by station `id` (ascending string order) so results are deterministic. Date: 2026-10-13.

## Outcomes & Retrospective

Not started.

## Context and Orientation

Read `docs/DIVVY_API.md` (feed fields, sample payloads, and the data quirks in its section 5) and the "Station selection" row and "Edge cases" in `docs/PRODUCT_SPEC.md`.

Terms:

- **GBFS** (General Bikeshare Feed Specification): the public JSON format Divvy uses. ChiDock reads two feeds:
  - `station_information` (static: id, name, coordinates, capacity)
  - `station_status` (live: bike and dock counts, renting and returning flags, last report time)

  Both have an envelope `{ last_updated, ttl, version, data: { stations: [...] } }`.
- **Snapshot:** one compact record per station plus the time the refresh job fetched the feeds. The job writes it to Firestore at `stations/latest`; the API reads it on every request.
- **Usable station:** a station that can serve the requested action right now. For pickup it must be renting; for dropoff it must be returning. In both cases its `lastReported` must be within the last 3,600 seconds.
- **Threshold N:** the minimum bikes (pickup) or open docks (dropoff), default 2. Bikes count classic and e-bikes together (`num_bikes_available` already includes e-bikes).

EP-00 created `packages/shared` with `src/index.ts` (a placeholder constant), `src/testing/index.ts` (empty), `test/index.test.ts`, and package exports `.` and `./testing`. Workspace consumers resolve these exports to TypeScript source through the `@chidock/source` condition. Replace the placeholder constant and its test.

Quirks the code and tests must handle (from `docs/DIVVY_API.md` section 5):

1. Join and key on `station_id`, never `legacy_id`. IDs are either 19-digit numeric strings or 36-character UUIDs, and both must work.
2. Lightweight "Public Rack" stations report `last_reported` months old, so the 60-minute rule excludes them. Do not special-case them.
3. Some stations are closed (`is_renting = 0`, `is_returning = 0`) yet fresh, so the renting/returning check is required in addition to freshness.
4. `bikes + docks` can be less than `capacity`. Never derive one count from another.
5. `num_ebikes_available <= num_bikes_available`. The threshold uses `num_bikes_available`.
6. `short_name`, `address`, `region_id`, `rental_methods`, `num_scooters_available`, and `num_scooters_unavailable` may be missing.
7. Freshness is evaluated per station from `last_reported`, not from the feed's `last_updated`.

## Plan of Work

1. **`src/gbfs.ts`.** Zod schemas (Zod 4; use `z.looseObject` so unknown fields pass through):
   - `GbfsEnvelopeSchema`: `last_updated` (integer), `ttl` (integer), `version` (string), `data.stations` (array of `unknown`).
   - `StationInformationSchema`: required `station_id` (non-empty string), `name` (string), `lat` (number from -90 to 90), `lon` (number from -180 to 180), `capacity` (non-negative integer); optional and nullable `short_name`, `address`, `region_id`, `rental_methods`.
   - `StationStatusSchema`: required `station_id`; non-negative integers `num_bikes_available`, `num_ebikes_available`, `num_docks_available`, `last_reported`; `is_renting` and `is_returning` as `0 | 1 | boolean`, transformed to `boolean`.

   Export `parseStationInformation(json: unknown)` and `parseStationStatus(json: unknown)`. Each returns `{ lastUpdated: number; stations: T[]; invalidCount: number }`. Each throws `GbfsParseError` (exported, with `reason: 'INVALID_SHAPE'`) when the envelope is invalid.

2. **`src/snapshot.ts`.** Export:
   - `CompactStation`: `id`, `name`, `lat`, `lng`, `capacity`, `bikes`, `ebikes`, `docks`, `renting`, `returning`, `lastReported` (Unix seconds).
   - `Snapshot`: `schemaVersion: 1`, `fetchedAt: Date`, `feedLastUpdated` (Unix seconds from `station_status.last_updated`), `stationCount`, `stations: CompactStation[]`.
   - `SnapshotJsonSchema` (Zod): the JSON form, where `fetchedAt` is an ISO 8601 UTC string.
   - `serializeSnapshot(s: Snapshot): string`: compact `JSON.stringify` with `fetchedAt.toISOString()`.
   - `parseSnapshot(input: string | unknown): Snapshot`: accepts a JSON string or a parsed object and validates it. `fetchedAt` may be an ISO string or a `Date` (Firestore readers convert Timestamps to `Date` before calling). Throws on invalid input.
   - `snapshotAgeSeconds(s: Snapshot, now: Date): number`: whole seconds, floored, never below 0.
   - `isSnapshotStale(s, now)`: true when age exceeds `STALE_SNAPSHOT_SECONDS` (600).
   - `snapshotDocumentId(fetchedAt: Date): string`: ISO with seconds precision, e.g. `2026-10-12T08:14:00Z` (strip milliseconds).
   - `defaultSnapshotFilePath(): string`: `path.join(os.tmpdir(), 'chidock-snapshot.json')`. The job's `file` writer (EP-02) and the API's `file` store (EP-03) both default to it.

3. **`src/merge.ts`.** `mergeFeeds(info, status, fetchedAt: Date): MergeResult`, where `info` and `status` are the parsed results from step 1.
   - Inner join on `station_id`.
   - Map fields as in `docs/DIVVY_API.md` section 4: `lon` becomes `lng`; `num_bikes_available` becomes `bikes`; flags become booleans.
   - Sort stations by `id`.
   - Return `{ snapshot, stats: { infoCount, statusCount, matched, unmatchedInfo, unmatchedStatus, invalidInfo, invalidStatus } }`.
   - `snapshot.feedLastUpdated` is `status.lastUpdated`.

4. **`src/geo.ts`.** `LatLng = { lat: number; lng: number }` and `haversineMeters(a, b)`, using Earth radius 6,371,000 m.

5. **`src/selection.ts`.**

   Constants:

   | Constant | Value |
   | --- | --- |
   | `FRESHNESS_SECONDS` | 3600 |
   | `NEAR_RADIUS_METERS` | 400 |
   | `SERVICE_AREA_RADIUS_METERS` | 1500 |
   | `STALE_SNAPSHOT_SECONDS` | 600 (may live in `snapshot.ts`; export it once) |
   | `DEFAULT_THRESHOLD` | 2 |
   | `MIN_THRESHOLD` | 1 |
   | `MAX_THRESHOLD` | 20 |

   Types: `StationMode = 'pickup' | 'dropoff'` and `SelectionWarning = 'LOW_AVAILABILITY_PICKUP' | 'LOW_AVAILABILITY_DROPOFF' | 'FAR_PICKUP' | 'FAR_DROPOFF'`.

   Functions:
   - `availableCount(station, mode)`: `bikes` for pickup, `docks` for dropoff.
   - `isUsable(station, mode, nowSeconds)`: `renting` (pickup) or `returning` (dropoff), and `lastReported >= nowSeconds - FRESHNESS_SECONDS`.
   - `selectStation(mode, point, min, stations, nowSeconds): Selection | null`, where `Selection = { station, distanceMeters, warning: SelectionWarning | null }`:
     1. Let `candidate` be the nearest usable station with `availableCount >= min`.
     2. If `candidate` exists and is within `NEAR_RADIUS_METERS`, return it with no warning.
     3. Otherwise, among usable stations within `NEAR_RADIUS_METERS` with `availableCount >= 1`, pick the highest count (ties broken by distance, then `id`). If one exists, return it with `LOW_AVAILABILITY_PICKUP` or `LOW_AVAILABILITY_DROPOFF`.
     4. Otherwise, if `candidate` exists, return it with `FAR_PICKUP` or `FAR_DROPOFF`.
     5. Otherwise, return `null`.
   - `nearbyStations(mode, point, min, stations, nowSeconds, limit)`: usable stations with `availableCount >= min`, sorted by distance (then `id`), first `limit`, each as `{ station, distanceMeters }`.
   - `checkServiceArea(point, stations)`: true if any station is within `SERVICE_AREA_RADIUS_METERS`.

   Compute distances once per call; 2,000 stations is small, so no spatial index is needed.

6. **`src/index.ts`.** Re-export everything above. Remove `SHARED_PACKAGE_NAME`. EP-00's service placeholder tests import it, but this plan does not own those files. Keep `SHARED_PACKAGE_NAME` exported with a `/** @deprecated placeholder from EP-00 */` comment so they still compile; EP-02 and EP-03 delete their placeholder tests.

7. **`src/testing/`** (exported as `@chidock/shared/testing`; must not import Vitest):
   - `LOOP: LatLng = { lat: 41.8781, lng: -87.6298 }`.
   - `offsetMeters(point, northMeters, eastMeters): LatLng`: equirectangular approximation, accurate enough for tests.
   - `makeStation(overrides?: Partial<CompactStation>): CompactStation`. Defaults: id `'1945195957167804800'`, name `'Test Station'`, at `LOOP`, capacity 15, bikes 5, ebikes 1, docks 8, renting and returning `true`, `lastReported` equal to `FIXTURE_NOW_SECONDS`.
   - `FIXTURE_NOW_SECONDS = 1791851700` and `FIXTURE_NOW = new Date(FIXTURE_NOW_SECONDS * 1000)`.
   - `makeSnapshot(stations, fetchedAt = FIXTURE_NOW): Snapshot`.
   - `sampleStationInformationFeed` and `sampleStationStatusFeed`: raw GBFS JSON objects with at least six stations, covering:
     - the classic and lightweight samples from `docs/DIVVY_API.md`
     - a UUID station ID
     - a closed but fresh station
     - a station missing every optional field
     - a station with bikes + docks less than capacity
     - one status-only ID and one information-only ID (to exercise unmatched counts)
     - one invalid status record (`num_bikes_available: -1`)

8. **Tests** (`packages/shared/test/`): `gbfs.test.ts`, `merge.test.ts`, `snapshot.test.ts`, `geo.test.ts`, `selection.test.ts`, `testing.test.ts`. Required cases are listed under Validation.

## Concrete Steps

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-01-shared-domain
pnpm --filter @chidock/shared add zod@^4
# implement files above
pnpm --filter @chidock/shared test
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

Expected: all shared tests pass, and the service placeholder tests from EP-00 still pass.

## Validation and Acceptance

`pnpm test`, `pnpm typecheck`, `pnpm lint`, and `pnpm build` all exit 0, and these test cases exist and pass:

- **GBFS parsing**
  - Both sample feeds parse; unknown fields are preserved without error.
  - Missing optional fields are accepted.
  - `is_renting: 0/1` and `true/false` both become booleans.
  - The invalid status record is skipped and `invalidCount === 1`.
  - Missing `data.stations`, a non-array `data.stations`, and a non-object body each throw `GbfsParseError` with `reason 'INVALID_SHAPE'`.
- **Merge**
  - Matched stations have exactly the `CompactStation` fields.
  - A UUID ID survives unchanged.
  - Unmatched counts are reported.
  - Output is sorted by `id`.
  - `ebikes <= bikes` is preserved.
  - Bikes + docks < capacity is preserved as-is.
- **Snapshot**
  - `serializeSnapshot` → `parseSnapshot` round-trips (with a `Date` in `fetchedAt`).
  - `parseSnapshot` accepts a `Date` or an ISO string for `fetchedAt` and rejects `schemaVersion: 2`.
  - `snapshotDocumentId(new Date('2026-10-12T08:14:00.123Z')) === '2026-10-12T08:14:00Z'`.
  - Age floors and is never negative.
  - `isSnapshotStale` is false at 600 s and true at 601 s.
  - Serialized size of a 2,100-station synthetic snapshot is under 500 KB (sanity check against the 900 KiB job limit).
- **Geo**
  - `haversineMeters({lat:41,lng:-87},{lat:42,lng:-87})` is within 1 m of 111,195 m.
  - The distance from a point to itself is 0.
- **Selection**
  1. Nearest usable station meeting the threshold within 400 m is chosen with no warning.
  2. A closer station below the threshold is skipped in favor of a farther one (within 400 m) that meets it.
  3. A stale station (`lastReported = now - 3601`) is never chosen; one at exactly `now - 3600` is usable.
  4. A closed but fresh station is skipped (pickup checks `renting`, dropoff checks `returning` independently).
  5. Low availability: no station meets N within 400 m, but stations with 1 and 1 bikes exist at 100 m and 300 m. Choose the 100 m one with the `LOW_AVAILABILITY_*` warning. Counts 1 at 100 m and 2 at 300 m with N = 3: choose the 300 m one.
  6. Far: nothing usable with a count of at least 1 within 400 m, but one meets N at 900 m. Return it with `FAR_*`.
  7. No usable station anywhere returns `null`.
  8. Distance ties are broken by `id`.
  9. Dropoff uses `docks`, pickup uses `bikes`, including e-bikes.
  10. `nearbyStations` respects `min`, `limit`, ordering, and usability.
  11. `checkServiceArea` is true at 1,499 m and false at 1,501 m from the only station, and counts stale or closed stations.

## Idempotence and Recovery

Pure code and tests; re-running is safe. If a Zod 4 API differs from this plan (for example `z.looseObject`), use the equivalent Zod 4 construct and record it in the Decision Log.

## Artifacts and Notes

Example merged station (from the classic sample in `docs/DIVVY_API.md`):

```json
{
  "id": "1945195957167804800",
  "name": "Knox Ave & Marquette Ave",
  "lat": 41.77114,
  "lng": -87.73774,
  "capacity": 7,
  "bikes": 2,
  "ebikes": 0,
  "docks": 4,
  "renting": true,
  "returning": true,
  "lastReported": 1791851617
}
```

Record installed versions (`zod`) here.

## Interfaces and Dependencies

- **Depends on:** EP-00 (package shell, export conditions, Vitest config).
- **Library:** `zod@^4` (also used by the API in EP-03; keep a single major version across the workspace).
- **Exports from `@chidock/shared`** (EP-02, EP-03, and EP-04 rely on these exact names):
  - Feeds: `parseStationInformation`, `parseStationStatus`, `GbfsParseError`.
  - Merge: `mergeFeeds`, `MergeResult`.
  - Snapshot: `CompactStation`, `Snapshot`, `SnapshotJsonSchema`, `serializeSnapshot`, `parseSnapshot`, `snapshotAgeSeconds`, `isSnapshotStale`, `snapshotDocumentId`, `defaultSnapshotFilePath`.
  - Geo: `LatLng`, `haversineMeters`.
  - Selection types: `StationMode`, `SelectionWarning`, `Selection`.
  - Selection functions: `availableCount`, `isUsable`, `selectStation`, `nearbyStations`, `checkServiceArea`.
  - Constants: `FRESHNESS_SECONDS`, `NEAR_RADIUS_METERS`, `SERVICE_AREA_RADIUS_METERS`, `STALE_SNAPSHOT_SECONDS`, `DEFAULT_THRESHOLD`, `MIN_THRESHOLD`, `MAX_THRESHOLD`.
- **Exports from `@chidock/shared/testing`:** `LOOP`, `offsetMeters`, `makeStation`, `makeSnapshot`, `FIXTURE_NOW`, `FIXTURE_NOW_SECONDS`, `sampleStationInformationFeed`, `sampleStationStatusFeed`.
