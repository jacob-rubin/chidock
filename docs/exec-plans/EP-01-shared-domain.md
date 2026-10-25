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

- [x] (2026-10-16 23:57Z) Fetched `origin`: EP-00 merged to `main` (PR #4, `52a8f0b`) and is `done` in the index. Fast-forwarded `main` and created `codex/ep-01-shared-domain`. Green baseline: `pnpm test` (3 files), `pnpm typecheck`, and `pnpm lint` pass.
- [x] (2026-10-16 23:58Z) Added `zod@^4` to `@chidock/shared` (installed 4.6.7).
- [x] (2026-10-16 23:59Z) Geometry (`src/geo.ts`). Red: 3/3 tests fail on the `Not implemented` stub. Green: 3/3 pass.
- [x] (2026-10-17 00:00Z) Raw GBFS sample feeds (`src/testing/feeds.ts`, `time.ts`, `freeze.ts`) as test data for the parser tests.
- [x] (2026-10-17 00:00Z) GBFS schemas and parsers (`src/gbfs.ts`). Red: 41/41 fail. Green: 41/41 pass.
- [x] (2026-10-17 00:01Z) Snapshot types, schema, serialization (`src/snapshot.ts`). Red: 19/20 fail (the 20th, "rejects invalid JSON", passed only because the stub throws). Green: 19/20, then 20/20 after making the size fixture realistic (see Surprises).
- [x] (2026-10-17 00:02Z) Merge (`src/merge.ts`, plus the `src/compare.ts` ID comparator). Red: 10/10 fail. Green: 10/10 pass.
- [x] (2026-10-17 00:03Z) Test helpers (`src/testing/stations.ts`, `src/testing/index.ts`). Red: 9/14 fail (the 5 export-list, no-Vitest, clock, and fixture-coverage checks already held). Green: 14/14 pass.
- [x] (2026-10-17 00:03Z) Selection rules and constants (`src/selection.ts`). Red: 32/33 fail (constants were declared in the stub). Green: 33/33 pass.
- [x] (2026-10-17 00:04Z) Entry point (`src/index.ts`), replacing the placeholder test with an export-surface test. Red: 24/25 fail (only the deprecated placeholder existed). Green: 25/25 pass; whole package 146/146.
- [x] (2026-10-17 00:05Z) Ran Prettier, then `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` (all exit 0). Smoke-tested the built `dist` output under plain Node. Set the index status to `done`.
- [x] (2026-10-17 01:32Z) Opened pull request https://github.com/jacob-rubin/chidock/pull/5.
- [x] (2026-10-17 01:35Z) GBFS 2.3 only (owner request: use only the latest Divvy API). Compared Divvy's live 1.1 and 2.3 feeds; `gbfs_versions` lists only `v1.1` and `v2.3`, and 3.x URLs return 403.
- [x] (2026-10-17 01:37Z) Red: added version-rejection tests (`'1.1'`, `'3.0'`, `'2.3.1'` for both parsers) and `SUPPORTED_GBFS_VERSION` to the export-surface test. 7/7 new tests fail for the intended reason (`expected undefined to be an instance of GbfsParseError`; `expected undefined to be defined`); the other 66 in those files pass.
- [x] (2026-10-17 01:39Z) Green: version check in `src/gbfs.ts`, `SUPPORTED_GBFS_VERSION` exported, `rental_methods` removed from `StationInformationSchema`, sample feeds converted to the 2.3 shape, 1.1-dependent tests updated. Whole package 152/152.
- [x] (2026-10-17 01:45Z) Rewrote `docs/DIVVY_API.md` for 2.3 and switched the URLs in `docs/exec-plans/EP-02-refresh-job.md` and `README.md`; added TD-21 to `docs/TECHNICAL_DECISIONS.md`. Reran `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm --filter @chidock/shared build` (all exit 0).
- [x] (2026-10-17 01:55Z) Added the concise-comments rule to `AGENTS.md` and trimmed `packages/shared` comments to match (comment-only; no behavior change). Green baseline before editing; afterward `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass (152/152 in the package).

## Surprises & Discoveries

- `pnpm install` fails on Node 26 with `[ERR_PNPM_UNSUPPORTED_ENGINE] ... Your Node version is incompatible with "superstatic@10.0.0" ... Expected version: 20 || 22 || 24, Got: v26.11.1`. `superstatic` comes from `firebase-tools`; root `engineStrict: true` (EP-00) turns its engine range into a hard error. The machine now has only Node 26.11.1 (nvm and Homebrew); EP-00 installed under Node 24.19.0. That contradicts the index's note that "Node 26 works for local development". This plan does not own root config, so the install ran locally as `pnpm install --frozen-lockfile --config.engine-strict=false` with no repo change. Fix in a root-config change, or install Node 24 per `.nvmrc`.
- The first 2,100-station size fixture serialized to 527,754 bytes and failed the 500 KB check. It used 65-character names and unrounded coordinates (`41.77114 + i / 10000` produces values like `41.98114000000001`), about 250 bytes per station. Live data averages about 151 bytes per station (313 KB for 2,074 in `docs/DIVVY_API.md`). The fixture now uses 40-character names, 6-decimal coordinates, and a third UUID IDs: 474,543 bytes. The assertion is unchanged; production size is far below this pessimistic case.
- Agent sandbox only, not a repo problem: `.git` is read-only in the sandbox and pnpm needs network and its global store, so `git fetch`/`switch`/`commit` and `pnpm install`/`add` ran with approved escalation.
- Divvy's 2.3 feed still sends `is_renting`, `is_returning`, and `is_installed` as `0`/`1`, although the 2.3 spec says boolean. The existing `0 | 1 | boolean` flag schema already covers this.
- In 2.3, `num_bikes_available` excludes scooters (the spec counts all vehicles) and `num_ebikes_available` is a Lyft extension. `vehicle_types_available` disagreed with `num_ebikes_available` on 9 of 2,074 stations and sometimes omits the scooter entry.
- `https://gbfs.divvybikes.com/gbfs/gbfs.json` (the URL the README linked) still serves the 1.1 discovery file.
- Merging and serializing the live 2.3 feeds with this package gives 436,607 bytes for 2,074 stations (about 210 bytes per station), not the 313 KB recorded earlier in `docs/DIVVY_API.md`. That is still below the 500 KB size-test fixture (474,543 bytes) and the 900 KiB job limit, but the margin is smaller than the earlier note says.

## Decision Log

- Decision: an individual station record that fails validation is skipped and counted (`invalidCount`) instead of failing the whole feed; a broken envelope (missing or non-array `data.stations`) fails the whole feed. Rationale: one malformed station should not stop refreshes for 2,000 others, and the refresh job separately fails if too few stations survive (EP-02). Date: 2026-10-13.
- Decision: `is_renting` and `is_returning` accept `0`, `1`, `true`, or `false`. Rationale: Divvy's GBFS 1.1 sends integers, but GBFS 2.x and later send booleans; accepting both costs nothing. Date: 2026-10-13.
- Decision: the service-area check counts every station in the snapshot, whatever its status. Rationale: the spec defines the service area by station presence ("no station within about 1.5 km"), not availability. Date: 2026-10-13.
- Decision: ties in distance are broken by station `id` (ascending string order) so results are deterministic. Date: 2026-10-13.
- Decision: "ascending string order" compares UTF-16 code units (`<`/`>`, in `src/compare.ts`), not `localeCompare`, for both merge sorting and selection tie-breaks. Rationale: locale-independent and deterministic on every machine. Date: 2026-10-17.
- Decision: "within" a radius is inclusive (`distance <= NEAR_RADIUS_METERS`, `<= SERVICE_AREA_RADIUS_METERS`). Tests probe 399/401 m and 1,499/1,501 m, since exact-boundary floating-point distances are not reliable. Date: 2026-10-17.
- Decision: `MergeStats.infoCount` and `statusCount` count valid parsed records; invalid ones are reported separately as `invalidInfo`/`invalidStatus`. Rationale: matches the parsed inputs `mergeFeeds` receives, and raw totals are the sum. Date: 2026-10-17.
- Decision: `parseSnapshot` (and `SnapshotJsonSchema`) also rejects a `stationCount` that differs from `stations.length`, and strips unknown fields so readers get exactly the `CompactStation` fields. GBFS schemas stay loose, as planned. `fetchedAt` strings must be ISO 8601 with `Z` (Zod's `z.iso.datetime()` default rejects offsets), matching "ISO 8601 UTC". Date: 2026-10-17.
- Decision: `STALE_SNAPSHOT_SECONDS` lives in `src/snapshot.ts`; the other constants live in `src/selection.ts`. Date: 2026-10-17.
- Decision: export a few supporting names in addition to the required interface: `GbfsFeed`, `StationInformation`, `StationStatus`, `GbfsEnvelopeSchema`, `StationInformationSchema`, `StationStatusSchema`, `MergeStats`, `NearbyStation` (the `nearbyStations` item type; `Selection` extends it), `SnapshotJson`, and `EARTH_RADIUS_METERS` (used by `offsetMeters`). `@chidock/shared/testing` exports exactly the eight documented names (a test enforces this). Date: 2026-10-17.
- Decision: the sample feeds are deep-frozen so one test cannot mutate data another test reads; use `structuredClone` to derive variants. Date: 2026-10-17.
- Decision: for each red step, functions were first added as stubs that throw `Not implemented` with the final signatures. Rationale: the failing tests then fail on missing behavior, not on import errors, as `AGENTS.md` requires. Date: 2026-10-17.
- Decision: ChiDock reads Divvy's GBFS 2.3 feeds only. `parseStationInformation` and `parseStationStatus` throw `GbfsParseError` (reason `'INVALID_SHAPE'`, message `<feed> feed has unsupported GBFS version <v>; expected 2.3`) when `version !== SUPPORTED_GBFS_VERSION` (`'2.3'`). The match is exact, so `2.3.1` is also rejected. Rationale: the owner wants only the latest Divvy API, and 2.3 is the newest Divvy publishes. Keeping the reason `INVALID_SHAPE` leaves EP-02's error mapping unchanged. A wrong version fails the refresh run, so the previous snapshot stays in place (TD-21). Date: 2026-10-17.
- Decision: bike and e-bike counts stay on `num_bikes_available` and `num_ebikes_available`, not `vehicle_types_available`. Rationale: both are present on every 2.3 station, already exclude scooters, and need no third feed (`vehicle_types.json`). Date: 2026-10-17.
- Decision: `rental_methods` is removed from `StationInformationSchema`. Rationale: 2.3 does not send it, and ChiDock never used it. Unknown fields still pass through. Date: 2026-10-17.
- Decision: the 2.3 change is folded into this plan's open pull request (#5) at the owner's request, instead of a new ExecPlan. It edits files outside **Owns**: `docs/DIVVY_API.md`, `docs/TECHNICAL_DECISIONS.md` (TD-21), `docs/exec-plans/EP-02-refresh-job.md` (feed URLs and the observed size), and `README.md` (GBFS link). EP-01 stays `done`. Date: 2026-10-17.
- Decision: the `AGENTS.md` comment rule, the matching comment cleanup, and the `AGENTS.md` no-new-branches rule are also folded into pull request #5 at the owner's request. `AGENTS.md` is outside **Owns**. Date: 2026-10-17.

## Outcomes & Retrospective

Completed 2026-10-17. `@chidock/shared` now provides GBFS parsing (per-station skip-and-count, envelope errors as `GbfsParseError`), the feed merge with join statistics, the versioned snapshot format with JSON (de)serialization, haversine distance, and the station-selection rules (usability, threshold, low-availability and far fallbacks, nearby list, service-area check). The package also exports test helpers at `@chidock/shared/testing`. All 146 shared tests pass (7 files), every Validation case is covered, and the EP-00 service placeholder tests still pass through the deprecated `SHARED_PACKAGE_NAME`.

Not done or out of scope: the Node 26 install failure (see Surprises) needs a root-config fix outside this plan. Duplicate `station_id`s within one feed are not deduplicated; Divvy has none, so this plan does not specify a behavior.

Lesson: size-check fixtures should mirror the live data profile (name length, coordinate precision, ID mix). Otherwise they test the fixture, not the code.

Update 2026-10-17: the package now accepts only GBFS 2.3 feeds (TD-21). The sample feeds use the 2.3 shape, and all 152 shared tests pass. Parsing the live 2.3 feeds with the built package gives 2,074 matched stations and no invalid records, and a live 1.1 feed is rejected with `unsupported GBFS version 1.1; expected 2.3`.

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

1. Join and key on `station_id` (2.3 has no `legacy_id`). IDs are either 19-digit numeric strings or 36-character UUIDs, and both must work.
2. Lightweight "Public Rack" stations report `last_reported` months old, so the 60-minute rule excludes them. Do not special-case them.
3. Some stations are closed (`is_renting = 0`, `is_returning = 0`) yet fresh, so the renting/returning check is required in addition to freshness.
4. `bikes + docks` can be less than `capacity`. Never derive one count from another.
5. `num_ebikes_available <= num_bikes_available`. The threshold uses `num_bikes_available`.
6. `short_name`, `address`, `region_id`, `is_charging`, `num_scooters_available`, and `num_scooters_unavailable` may be missing.
7. Freshness is evaluated per station from `last_reported`, not from the feed's `last_updated`.

## Plan of Work

1. **`src/gbfs.ts`.** Zod schemas (Zod 4; use `z.looseObject` so unknown fields pass through):
   - `GbfsEnvelopeSchema`: `last_updated` (integer), `ttl` (integer), `version` (string), `data.stations` (array of `unknown`).
   - `StationInformationSchema`: required `station_id` (non-empty string), `name` (string), `lat` (number from -90 to 90), `lon` (number from -180 to 180), `capacity` (non-negative integer); optional and nullable `short_name`, `address`, `region_id`.
   - `StationStatusSchema`: required `station_id`; non-negative integers `num_bikes_available`, `num_ebikes_available`, `num_docks_available`, `last_reported`; `is_renting` and `is_returning` as `0 | 1 | boolean`, transformed to `boolean`.

   Export `parseStationInformation(json: unknown)` and `parseStationStatus(json: unknown)`. Each returns `{ lastUpdated: number; stations: T[]; invalidCount: number }`. Each throws `GbfsParseError` (exported, with `reason: 'INVALID_SHAPE'`) when the envelope is invalid or its `version` is not exactly `SUPPORTED_GBFS_VERSION` (`'2.3'`, exported).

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

   Types: string enums `StationMode` (`Pickup = 'pickup'`, `Dropoff = 'dropoff'`) and `SelectionWarning` (`LowAvailabilityPickup = 'LOW_AVAILABILITY_PICKUP'`, `LowAvailabilityDropoff = 'LOW_AVAILABILITY_DROPOFF'`, `FarPickup = 'FAR_PICKUP'`, `FarDropoff = 'FAR_DROPOFF'`). They were string unions until the enum rule in `AGENTS.md` (recorded in EP-02's Decision Log, 2026-10-25).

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
  - A `version` of `'1.1'`, `'3.0'`, or `'2.3.1'` throws `GbfsParseError` with `reason 'INVALID_SHAPE'` and a message containing `unsupported GBFS version`.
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

**Installed versions:** `zod` 4.6.7 (specifier `^4.6.7`). The toolchain is unchanged from EP-00: TypeScript 6.0.3, Vitest 5.0.5, ESLint 9.39.5, Prettier 3.9.10. Run with Node 26.11.1 and pnpm 11.25.0.

**Validation evidence** (2026-10-17, repo root):

```text
pnpm lint       -> exit 0 ("All matched files use Prettier code style!")
pnpm typecheck  -> exit 0 (shared, api, refresh-job)
pnpm test       -> exit 0
  packages/shared       Test Files 7 passed (7)  Tests 146 passed (146)
  services/refresh-job  Test Files 1 passed (1)  Tests 1 passed (1)
  services/api          Test Files 1 passed (1)  Tests 1 passed (1)
pnpm build      -> exit 0 (packages/shared/dist includes testing/)
```

Per-file tests: `gbfs` 41, `snapshot` 20, `merge` 10, `geo` 3, `selection` 33, `testing` 14, `index` (export surface) 25.

**Built-output smoke test** (plain Node, no `@chidock/source` condition, importing `@chidock/shared` and `@chidock/shared/testing` from `services/api`): merging the sample feeds gave

```text
{"infoCount":7,"statusCount":7,"matched":6,"unmatchedInfo":1,"unmatchedStatus":1,"invalidInfo":0,"invalidStatus":1}
{"id":"1945195957167804800","name":"Knox Ave & Marquette Ave","lat":41.77114,"lng":-87.73774,"capacity":7,"bikes":2,"ebikes":0,"docks":4,"renting":true,"returning":true,"lastReported":1791851617}
selectStation('pickup', LOOP, 2, ...) -> State St & Randolph St, 743 m, FAR_PICKUP
snapshotDocumentId(2026-10-12T08:14:00.123Z) -> 2026-10-12T08:14:00Z
2,100-station synthetic snapshot -> 474,543 bytes
```

The merged classic station matches the example above exactly.

**GBFS 2.3 update evidence** (2026-10-17, repo root):

```text
Red (packages/shared: vitest run test/gbfs.test.ts test/index.test.ts)
  × throws GbfsParseError INVALID_SHAPE for version 1.1 / 3.0 / 2.3.1   (x2, both parsers)
    AssertionError: expected undefined to be an instance of GbfsParseError
  × exports SUPPORTED_GBFS_VERSION
    AssertionError: expected undefined to be defined
  Tests 7 failed | 66 passed (73)
Green
pnpm lint       -> exit 0
pnpm typecheck  -> exit 0 (shared, api, refresh-job)
pnpm test       -> exit 0
  packages/shared       Test Files 7 passed (7)  Tests 152 passed (152)
  services/refresh-job  Test Files 1 passed (1)  Tests 1 passed (1)
  services/api          Test Files 1 passed (1)  Tests 1 passed (1)
pnpm --filter @chidock/shared build -> exit 0
```

Per-file tests now: `gbfs` 46, `index` 26; the others are unchanged.

Live check with the built package against the 2.3 feeds (captured 2026-10-17 01:35Z): `invalidInfo 0`, `invalidStatus 0`, `matched 2074`, no unmatched stations, and `serializeSnapshot` gives 436,607 bytes. Parsing the live 1.1 `station_status` feed throws `GbfsParseError INVALID_SHAPE station_status feed has unsupported GBFS version 1.1; expected 2.3`.

## Interfaces and Dependencies

- **Depends on:** EP-00 (package shell, export conditions, Vitest config).
- **Library:** `zod@^4` (also used by the API in EP-03; keep a single major version across the workspace).
- **Exports from `@chidock/shared`** (EP-02, EP-03, and EP-04 rely on these exact names):
  - Feeds: `parseStationInformation`, `parseStationStatus`, `GbfsParseError`, `SUPPORTED_GBFS_VERSION` (`'2.3'`).
  - Merge: `mergeFeeds`, `MergeResult`.
  - Snapshot: `CompactStation`, `Snapshot`, `SnapshotJsonSchema`, `serializeSnapshot`, `parseSnapshot`, `snapshotAgeSeconds`, `isSnapshotStale`, `snapshotDocumentId`, `defaultSnapshotFilePath`.
  - Geo: `LatLng`, `haversineMeters`.
  - Selection types: `StationMode`, `SelectionWarning`, `Selection`.
  - Selection functions: `availableCount`, `isUsable`, `selectStation`, `nearbyStations`, `checkServiceArea`.
  - Constants: `FRESHNESS_SECONDS`, `NEAR_RADIUS_METERS`, `SERVICE_AREA_RADIUS_METERS`, `STALE_SNAPSHOT_SECONDS`, `DEFAULT_THRESHOLD`, `MIN_THRESHOLD`, `MAX_THRESHOLD`.
- **Exports from `@chidock/shared/testing`:** `LOOP`, `offsetMeters`, `makeStation`, `makeSnapshot`, `FIXTURE_NOW`, `FIXTURE_NOW_SECONDS`, `sampleStationInformationFeed`, `sampleStationStatusFeed`.
