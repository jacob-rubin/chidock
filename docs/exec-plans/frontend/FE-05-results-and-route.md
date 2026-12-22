# FE-05: Results, route, and trip edge cases

- **Depends on:** FE-04
- **Branch:** `codex/fe-05-results-and-route`
- **Owns:** `mobile/src/app/(map)/{results,route}.tsx`, `mobile/src/app/save-commute.tsx`, `mobile/src/screens/{results,route}/**`, `mobile/src/services/appleMapsService.ts`, and their tests; this plan and its row in `docs/exec-plans/frontend/README.md`
- **May also edit:** `mobile/src/app/_layout.tsx`; `mobile/src/app/(map)/trip.tsx`
- **Human steps:** No

## Purpose / Big Picture

After this plan, a trip request from the home screen becomes the design's results and route screens. The app calls `GET /v1/trip` once, then shows:

- **Results** (`02-results.png`): the pickup station with bikes and the dropoff station with open docks, each with walking distance, live counts, and when the station last reported; "See route".
- **Route** (`03-route.png`): the walk, ride, walk legs on the map with per-leg times, total time and arrival, a leg list with clock times, "Start trip", and a star that saves the trip as a commute.
- The edge cases from the product spec: few bikes or docks nearby (`edge-few-bikes.png`), same station so walk instead (`edge-walk-instead.png`), destination or origin outside the service area (`edge-outside-service-area.png`), no usable station, and a saved commute opened far from its start (`02b-commute-away-from-start.png`).

The per-leg Apple Maps handoff (walking and cycling) works from these screens. "Start trip" opens a placeholder until FE-06.

To see it working: in the simulator at the Loop, search for "Navy Pier", and the results panel lists a pickup and a dropoff with counts; "See route" draws the three legs; the star saves "Home → Work", which then appears as a home chip.

## Progress

- [x] (2026-11-29 03:56Z) FE-04's code is merged (pull request #35, `main` at `1309fc4`); its index row is `in progress` only for walkthrough part 2, which needs a person (see the Decision Log). Created `codex/fe-05-results-and-route` from the updated `main`. Baseline app suite: 42 suites / 279 tests pass.
- [x] (2026-11-29 03:58Z) Apple Maps link builder: red 4 failed (stub returns an empty string); green 4 passed.
- [x] (2026-11-29 04:00Z) Trip query and the selected-trip store: red 4 failed (no data, no selection); green 4 passed.
- [x] (2026-11-29 04:01Z) `resultViewFor` and `warningCopy`: red 10 failed / 3 passed (a plain `ok` trip, a commute 300 m from its start, and no position all match the stub's "Ready, not away"); green 13 passed.
- [x] (2026-11-29 04:02Z) `stationCardLines` and `legRows`: red 4 failed; green 4 passed (8:32, 8:35, 8:44, arrive 8:46 AM in America/Chicago).
- [x] (2026-11-29 04:05Z) Results screen: red 17 failed / 1 passed (the redirect without a request was already FE-04's placeholder behavior); green 18 passed after one test expectation was corrected to reuse the returned trip object instead of building a second one with new timestamps.
- [x] (2026-11-29 04:06Z) Route screen: red 6 failed / 2 passed (the redirect, and "leaving clears the scene", which a stub that draws nothing also satisfies); green 9 passed with the formatting and legs tests.
- [x] (2026-11-29 04:08Z) Save-commute sheet and `SaveCommuteForm`: red 7 failed (missing elements); green 7 passed after mocking `expo-crypto` (see Surprises). App suite: 50 suites / 337 tests; `pnpm lint` and `pnpm typecheck` pass.
- [x] (2026-11-29 04:12Z) `pnpm --filter @chidock/mobile run ios:check` printed `PASS ios build` (exit 0, no compile errors), run outside the sandbox.
- [ ] Simulator walkthrough, screenshot comparisons, Apple Maps handoffs, and saving "Home → Work" (needs a person): this Xcode install has no Simulator app, so nothing here can tap or type, and every FE-05 screen needs a trip request entered by hand. Opening the Apple Maps links headless with `simctl openurl` was rejected by the agent's automatic approval review because the URLs carry coordinates to an outside service. Steps are under "Remaining for a person" in Validation and Acceptance.
- [x] (2026-11-29 04:15Z) `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass (app 50 suites / 337 tests; shared 156, e2e 81, refresh job 64, API 275; `pnpm test` run outside the sandbox for the API's port binding and the app's Watchman). Recorded evidence, set the index row to `in progress` for the walkthrough, and committed on `codex/fe-05-results-and-route`.
- [x] (2026-11-29 04:30Z) Pushed the branch and opened pull request #36 after the owner approved publishing (the agent's approval review had first rejected `git push` without that go-ahead).
- [x] (2026-12-22 20:10Z) Split the Results pickup count into classic and e-bike icons, shared one pill width with the camera, and opened the pills outward on eastbound trips. Red: 11 failed for the pin, the pill sides, and the Results scene. Green: all passed.
- [ ] In the simulator (needs a person): on an eastbound, a westbound, and a northbound trip, check that both Results pills are fully on screen and clear of the pins, at the default and largest text sizes.

## Surprises & Discoveries

- jest-expo's native mock makes `expo-crypto`'s `randomUUID` return `undefined`, so a saved commute had no `id` and the form test's `onSaved(commute?.id)` assertion passed as `undefined === undefined`. The save tests now mock `randomUUID` with Node's, as FE-03's store tests do, and assert the ID is a string.
- ESLint's `react-hooks/refs` rule rejects reading `ref.current` during render. The results screen keeps its last request with the derived-state pattern (`useState` plus a conditional `setState` during render) instead.
- The git-ignored `.expo/types/router.d.ts` (typed routes) rejected `/route`, `/trip`, and `/save-commute` until regenerated. It can be regenerated without starting Metro: `EXPO_ROUTER_APP_ROOT="$PWD/app" node -e "require('<path to @expo/router-server>/build/typed-routes/index.js').regenerateDeclarations('.expo/types', {})"` from `app` (`@expo/router-server` is not resolvable from the app under pnpm, so use its `node_modules/.pnpm` path). CI has no such file and is unaffected.
- Watchman cannot write its state directory inside the agent sandbox, so `pnpm --filter @chidock/mobile test` stops at a Watchman error there; `pnpm exec jest --watchman=false` from `app` runs the same suite.

## Decision Log

- Decision: On Results, the pickup pin's pill is the home map's icon pill (`StationCountMarker`) instead of the words "5 classic · 3 e-bike". `layout.stationPillWidth` (120 points) sets the pill slot, the marker frame, and the camera padding (150 points on each side). The pills face each other as designed, but open outward when the dropoff is mostly east of the pickup. Low-availability pickup markers show the same split. Rationale: a review measured the worded pill at about 157 points against 134 reserved, so it ran off the screen and could cover the dropoff pin; the owner chose icons. Two-digit counts at the largest text size measure about 116 points in Inter. `StationCard` keeps its wording, including zeros, because it has room for the full split. Date: 2026-12-22.
- Decision: Results and route come from one `/v1/trip` response, cached by origin, destination, and thresholds; the results screen does not refetch on its own while open. Rationale: the API returns stations and all three legs in one call (TD-01, spec "one call returns a full trip"); changing the result while the user reads it would be confusing. "Try again" and reopening refetch. Date: 2026-11-26.
- Decision: Warning copy per API warning, following the design's "Few bikes nearby" pattern (table in Plan of Work). Rationale: the API's `LOW_AVAILABILITY_*` means "best station within 400 m, below the minimum" and `FAR_*` means "nearest station meeting the minimum, beyond 400 m"; the design's single sentence "This is the closest with any" fits neither exactly. Date: 2026-11-26.
- Decision: The "Just walk" body omits the station name: "The best pickup and the best dropoff are the same station, so a bike wouldn't save you any time." Rationale: `walk_instead` trips return null stations, and EP-12's e2e suite asserts that; FE-02 keeps the contract. Date: 2026-11-26.
- Decision: A commute counts as "opened away from its start" when the user is more than 400 m (a 5-minute walk) from the commute's origin. Rationale: within that distance the user can walk to the commute's pickup as planned. Date: 2026-11-26.
- Decision: Apple Maps handoffs use the unified URL `https://maps.apple.com/directions?source=<lat,lng>&destination=<lat,lng>&mode=walking|cycling` (`source` omitted when it is the current location; `mode` omitted for general directions). Rationale: TD-23 sets iOS 18.4 as the minimum, where these URLs open cycling directions without a native module. Date: 2026-11-26.
- Decision: Without location permission, the route screen replaces "Start trip" with the line "Trip mode can't follow you without location." and makes each leg row open Apple Maps for that leg. Rationale: the design's location-off screen promises stations and route without trip mode; per-leg Apple Maps keeps the trip usable. Date: 2026-11-26.
- Decision: The save-commute name field starts empty with the placeholder "Home → Work". Rationale: the app cannot know what the user calls their start; an empty field with the design's example nudges the "A → B" form that names both ends (FE-03). Date: 2026-11-26.
- Decision: Start FE-05 although FE-04's index row is `in progress`. Rationale: all FE-04 code this plan uses (journey store, map scene, location hooks, the `(map)` group) is merged in pull request #35; only FE-04's walkthrough part 2 remains for a person. FE-04 started from the same position with FE-01. Date: 2026-11-29.
- Decision: `useTripPlan` sends the same 5-decimal coordinates it caches by. "Reopening refetches" means opening the results after the 60-second stale time: back from the route within a minute shows the same answer. Rationale: the key and the request then describe one trip; the `(map)` `Slot` unmounts results under the route screen, so a refetch on every mount would change what the rider just read. Date: 2026-11-29.
- Decision: The warned pickup is the scene's `NearbyStation` marker in `MarkerTone.Low` (the filled `warningMarker` pill with the count), as `edge-few-bikes.png` draws it. A warned dropoff keeps its dropoff pin. Rationale: `src/map/**` is FE-04's and has no low-tone pin or dock pill; the low pill already exists and matches the screenshot. Date: 2026-11-29.
- Decision: "You're 3.1 km south" is the commute-origin marker's text label with an arrow glyph pointing toward the rider (`↓`, `↙`, …) instead of a rotated `arrowDown` icon. Rationale: `SceneMarker.label` is text only (FE-04 Decision Log) and `src/map/**` is outside this plan's paths. Date: 2026-11-29.
- Decision: The route screen marks the stations with pickup and dropoff pins without counts instead of the design's 10-point stop rings. Rationale: the scene has no ring marker kind and `src/map/**` is FE-04's. A `MarkerKind` for rings in `src/map` would match `03-route.png`; FE-06's trip map is the natural place to add it. Date: 2026-11-29.
- Decision: The title, close button, and 42-point station icons appear only in the plain ready view; warning and commute-away panels show banners and cards without them, and the commute-away dropoff card shows its name and count only. The warning view shows only the warned stations' cards. Rationale: appearance follows `02-results.png`, `02b-commute-away-from-start.png`, and `edge-few-bikes.png`. Date: 2026-11-29.
- Decision: When a trip has both a warning and a commute-away notice, the button reads "See route anyway". Rationale: the warning is the more important thing to acknowledge; the banner above still says where the pickup is. Date: 2026-11-29.
- Decision: "Pick another destination" and "Search somewhere else" push `/search` (or `/plan` without location, as the home search bar does) instead of replacing. Rationale: results is inside the `(map)` `Slot`; `replace('/search')` would swap out the whole `(map)` route, map included, on the root stack (see FE-04's `navigate` decision). Choosing a place navigates back to `/results` with the new request, and Cancel returns to these results. Date: 2026-11-29.
- Decision: Close calls `router.dismissTo('/')` and then clears the journey; the results screen keeps drawing its last request (derived state) so clearing does not also fire its `<Redirect href="/">`. Rationale: one navigation per tap. Date: 2026-11-29.
- Decision: The route star reads the journey's `commuteId`, which the save sheet sets; the selected trip is not changed. Rationale: the journey is what "this trip is a commute" means elsewhere (FE-06's arrival checks the journey). Date: 2026-11-29.
- Decision: The star is a local `StarButton` in `src/route/` that draws the star with `react-native-svg`. Rationale: FE-00's `IconButton` has no disabled or selected state, and `Icon` draws strokes only, so neither can show a filled star. Date: 2026-11-29.
- Decision: Route row clock times drop AM/PM ("8:35"); the header keeps it ("arrive 8:46 AM"). `legRows` lives in `src/route/legs.ts` and takes optional `FormatClockOptions` for tests. Rationale: matches `03-route.png`; Interfaces and Dependencies place `legRows` in `src/route/`. Date: 2026-11-29.
- Decision: The results screen uses `useSnapshotAge()` for staleness, as home does, and falls back to the trip's own `snapshot.stale`. "Refresh station data" on its banner refetches the trip. Rationale: one rule for stale counts across screens; a user-pressed refresh is not the results changing "on their own". Date: 2026-11-29.
- Decision: A start that is not the rider's location (a commute or a typed-in place) draws the commute-origin marker with its Home, Work, or pin icon on results and route. Rationale: without it the map shows no start at all for those trips. Date: 2026-11-29.
- Decision: The save sheet is a form sheet with `sheetAllowedDetents: 'fitToContents'`; the `/trip` placeholder shows a back button and "Trip mode is coming soon." Rationale: the form is short; the placeholder needs a way back until FE-06. Date: 2026-11-29.

## Outcomes & Retrospective

(2026-11-29) The results screen, route screen, save-commute sheet, per-leg Apple Maps links, and the `/trip` placeholder are built and covered by 58 new tests (app suite 50 suites / 337 tests). Every results state in the plan renders from one `/v1/trip` answer: ready, few bikes or docks (one banner per warning), commute away from its start, walk instead, origin or destination outside the service area, no usable station, other failures, loading, and stale data. `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `ios:check` pass. Three map details differ from the design because `src/map/**` belongs to FE-04 (route stop rings, the rotated arrow in the commute-away pill, and a warning tone for a dropoff pin); they are in the Decision Log. What remains is the device walkthrough, the screenshot comparisons, and the Apple Maps handoff checks, which need a person on this machine. Lesson: plans that touch the shared map should list the `src/map` additions they need under May also edit.

## Context and Orientation

Earlier frontend plans provide, inside `app`:

- FE-00: theme and UI (`Panel`, `Card`, `Banner`, `Button` with `icon` and `trailingIcon`, `IconButton`, `AppText`, `Icon`); `src/format` (`formatDistance`, `formatMinutes`, `minutes`, `formatClock`, `formatAge`, `formatCount`); `@chidock/shared/mobile` (`haversineMeters`, `NEAR_RADIUS_METERS`) and `src/geo` (`compassDirection`).
- FE-01: `api.trip(...)` from `services/api/client.ts` returning `Trip` (`outcome`, `pickup`, `dropoff`, `legs` with `kind`, `distanceMeters`, `durationSeconds`, `polyline` as `[lat, lng][]`, `steps`; `totals`; `warnings`; `snapshot`); enums `TripOutcome`, `SelectionWarning`, `LegKind`; `ApiFailure` / `ApiFailureKind`; `ServerErrorCard`.
- FE-03: `useSettings` (`minBikes`, `minDocks`); `addCommute`, `validateName`, `commuteIcon`; `MAX_COMMUTES`.
- FE-04: `useJourney` (`JourneyRequest` with `origin.kind` `CurrentLocation` / `Place` / `Commute`, `destination`, `commuteId`); `useLocationPermission`, `useCurrentPosition`; `src/map` (`useMapScene`, `StationPinMarker`, `DestinationMarker`, `RouteLine` with `RouteStyle` and `RouteState`, `LegTimeLabel`, camera fit); search rows; the `(map)` group with a placeholder `results.tsx`.

**API outcomes** (`docs/api/openapi.json`): `ok` has pickup, dropoff, and legs walk, ride, walk; `walk_instead` has one walk leg and null stations; `destination_outside_service_area` and `origin_outside_service_area` have no legs or stations (no station within 1.5 km). `warnings` lists at most one pickup warning (first) and one dropoff warning. 503 `NO_USABLE_STATION` means nothing usable anywhere near. Station fields: `bikes` (includes e-bikes), `ebikes`, `docks` (open docks), `capacity`, `lastReportedAt`.

**Design copy** (exact unless the Decision Log says otherwise):

- Top bar: "My location → Work"; for a commute, "Home → Work · saved commute".
- Results: title is the destination label; "14 min by bike · arrive 8:46 AM"; "PICKUP", "3 min walk · 210 m", count with "bikes", "5 classic · 3 e-bike · updated 40 s ago"; "DROPOFF", "2 min walk to Work · 180 m", count with "open docks", "of 19 docks · updated 1 min ago"; "See route".
- Commute away: "**Pickup is near Home,** where this commute starts. You're 3.1 km away." link "Start from my location instead"; "PICKUP NEAR HOME"; "3 min walk from Home · updated 40 s ago"; map pill "You're 3.1 km south"; button "See route from Home".
- Route: "14 min", "arrive 8:46 AM", "2.8 km"; rows "Walk to Clinton St & Monroe St" / "3 min · 210 m · 8 bikes" / "8:32", "Ride to Wells St & Hubbard St" / "9 min · 2.4 km · 6 open docks" / "8:35", "Walk to Work" / "2 min · 180 m" / "8:44"; "Start trip".
- Few bikes: "**Few bikes nearby.** No station within a 5-min walk has 2 or more. This is the closest with any." (adapted below); "See route anyway".
- Walk instead: "Just walk — 4 min", "320 m · arrive 8:36 AM", body (adapted above), "Walk with Apple Maps", "Pick another destination".
- Outside: "No stations out there", "Oakbrook Center · Oak Brook, IL", "This destination is outside the bike-share service area. There's no station within 1.5 km of it, so there's nowhere to dock.", "Search somewhere else", "Get directions in Apple Maps".
- Save sheet: "Save this trip as a commute", "NAME", "Saves your start and destination. Stations are picked fresh from live data each time you tap it.", "Save commute", "Not now".

## Plan of Work

**Apple Maps links** (`src/handoff/appleMaps.ts`). `enum TravelMode { Walking = 'walking', Cycling = 'cycling' }`. `appleMapsDirectionsUrl({ destination: LatLng; source?: LatLng; mode?: TravelMode }): string` builds `https://maps.apple.com/directions?` with `source` (if given), `destination`, and `mode` (if given), coordinates as `lat,lng` with six decimals and the comma URL-encoded as `%2C`. `openAppleMaps(url)` calls `Linking.openURL`. FE-06 adds the Divvy link here.

**Trip query** (`src/results/useTripPlan.ts`). `useTripPlan(request, minBikes, minDocks)`: TanStack query keyed by `['trip', origin, destination, minBikes, minDocks]` with coordinates rounded to 5 decimals; `refetchOnWindowFocus: false`, `staleTime: 60_000`; retry follows FE-01's query client. The route screen and FE-06 read the same cached result through `src/route/selectedTrip.ts`: `useSelectedTrip` with `{ request: JourneyRequest; trip: Trip; minBikes: number; minDocks: number; plannedAt: Date } | null`, set when the user presses "See route" (or "See route anyway" / "See route from …").

**View model** (`src/results/view.ts`). `enum ResultViewKind { Ready = 'ready', Warning = 'warning', WalkInstead = 'walk_instead', DestinationOutside = 'destination_outside', OriginOutside = 'origin_outside' }`. `resultViewFor(trip: Trip, request: JourneyRequest, position: LatLng | null): ResultView` returns the kind (Warning when the outcome is `ok` and `warnings` is non-empty) plus `commuteAway: { distanceMeters: number; direction: CompassDirection } | null` (only for origin kind `Commute` with a known position more than 400 m from the origin; direction from the commute origin to the user). `warningCopy(warning, { minBikes, minDocks, destinationLabel })`:

| Warning | Bold lead | Rest |
| --- | --- | --- |
| `LOW_AVAILABILITY_PICKUP` | Few bikes nearby. | No station within a 5-min walk has <minBikes> or more. This one has the most. |
| `FAR_PICKUP` | No bikes close by. | No station within a 5-min walk has <minBikes> or more. This is the closest that does. |
| `LOW_AVAILABILITY_DROPOFF` | Few open docks near <destination>. | No station within a 5-min walk has <minDocks> or more open. This one has the most. |
| `FAR_DROPOFF` | No open docks close by. | No station within a 5-min walk of <destination> has <minDocks> or more open. This is the closest that does. |

**Formatting helpers** (`src/results/format.ts`). `stationCardLines(station, mode, now)` returns the count, its unit (`formatCount` with "bike"/"bikes" or "open dock"/"open docks", shown as the number plus the unit word), and the detail line: pickup "<bikes − ebikes> classic · <ebikes> e-bike · updated <formatAge>" and dropoff "of <capacity> docks · updated <formatAge>", where the age is `now − lastReportedAt`. `legRows(trip, request, now)` returns the three route rows with titles, subtitles, and start clock times (now, now + leg 1, now + legs 1 and 2) and the arrival time (now + total).

**Results screen** (`app/(map)/results.tsx`, components in `src/results/`). It reads `useJourney`; with no request it returns home. Top: a 50-point back `IconButton` (back to the previous screen) and a 50-high glass bar with the origin and destination labels (or the commute name and " · saved commute"). It sets the map scene for each view and shows a bottom `Panel`:

- **Loading:** "Finding stations…" with a spinner.
- **Ready:** destination label in `SheetTitle` with a close button (clears the journey, goes home); "<formatMinutes(total)> by bike · arrive <clock>"; pickup and dropoff `Card`s as in the design (42-point `accent` bike and `dropoff` dock circles, overlines, names, walk lines from legs 1 and 3, counts in `Count` style in `accentText` / `dropoffText`, detail lines); Primary "See route" with a trailing chevron. Scene: `StationPinMarker`s with "8 bikes" / "6 docks" pills, a `DestinationMarker` (home or work icon by `commuteIcon` of the destination label, otherwise none), a commute-origin marker when the origin is not the current location, and a camera fit to all of them with bottom padding for the panel.
- **Warning:** one warning `Banner` per warning (`Warning` tone, `warning` icon, bold lead and rest), then the card for each warned station with its count in `warning` color, then Primary "See route anyway". The warned pickup marker uses `warningMarker`; the first walking leg is drawn dotted.
- **Commute away:** an `Info` `Banner` above the cards with the copy and the "Start from my location instead" link (replaces the origin with the current location, keeps `commuteId`, refetches); overline "PICKUP NEAR <ORIGIN LABEL>"; walk line "<min> min walk from <origin label>"; a `LegTimeLabel` "You're <distance> <direction>" with an `arrowDown` icon rotated toward the user, anchored at the commute origin; Primary "See route from <origin label>".
- **Walk instead:** a 52-point `fillControl` circle with the walk icon, "Just walk — <min> min", "<distance> · arrive <clock>", the body, Primary "Walk with Apple Maps" (walking directions to the destination), Text "Pick another destination" (replaces with `/search`). Scene: the walking leg dotted and the destination marker.
- **Destination outside / origin outside:** `pinOff` icon; "No stations out there" with "<destination label> · <detail>" and the design body, or "No stations near your start" with the origin label and "Your starting point is outside the bike-share service area. There's no station within 1.5 km of it, so there's nowhere to pick up a bike."; Primary "Search somewhere else" (`search` icon, replaces with `/search`); Text "Get directions in Apple Maps" (no mode). Scene: camera on the origin.
- **No usable station** (`ApiFailureKind.NoUsableStation`): `warning` icon, "No bikes or docks right now", "Every station near this trip is empty, full, or offline. Try again in a few minutes.", Primary "Try again".
- **Other failures:** dimmed map and `ServerErrorCard`.
- **Stale snapshot:** counts in `textTertiary` and the FE-04 stale banner under the top bar.

**Route screen** (`app/(map)/route.tsx`, components in `src/route/`). Reads `useSelectedTrip`; same top bar. Scene: walk legs as dotted `RouteLine`s, the ride as an outlined line, pickup and dropoff stop rings, the destination marker, `LegTimeLabel`s at each leg's polyline midpoint ("3 min", bike icon + "9 min", "2 min"), camera fit to all polylines. Panel: "<minutes(total)> min" in 30 / 700 with "arrive <clock>" and the total distance on the right; a `Card` with the three `legRows` (34-point icon circles: walk on `fillControl`, ride on `accent`; title 16 / 600; subtitle `Secondary`; clock time right); then a row with Primary "Start trip" (`locate` icon; pushes `/trip`) and a 54-point star `IconButton` (opens `/save-commute`; filled and disabled when `request.commuteId` is set). Without location permission, see the Decision Log.

**Save sheet** (`app/save-commute.tsx`, form sheet; the form is `src/route/SaveCommuteForm.tsx` so FE-06's arrival screen reuses it). Props `{ request: JourneyRequest; onSaved(commuteId: string): void; onCancel(): void }`. Star icon and "Save this trip as a commute"; "NAME" field (placeholder "Home → Work"); the helper text; Primary "Save commute" (disabled until `validateName` passes); Text "Not now". Saving calls `addCommute` with the origin's `placeName` (`null` for the current location), details, and coordinates, then sets `commuteId` on the journey so the star fills; the `limit` error shows "You can save up to 10 commutes."

**Red-green increments.** Fixtures in `test/results/fixtures.ts` build `Trip` objects for every outcome with public station names and Loop / Navy Pier coordinates. Tests first, each failing on assertions against stubs: link strings; `resultViewFor` for each outcome, warning combinations, and commute-away distances of 300 m (none) and 3,100 m south (`South`); `warningCopy` rows; `stationCardLines` ("5 classic · 3 e-bike · updated 40 s ago", "of 19 docks · updated 1 min ago"); `legRows` with a fixed clock (8:32, 8:35, 8:44, arrive 8:46 in America/Chicago); each results view renders its copy and buttons; the route screen renders rows, sets three routes in the scene, disables the star for a commute, and shows the no-location variant; the save form validates and calls `addCommute` with the expected arguments.

## Concrete Steps

```sh
git switch main && git pull --ff-only && git switch -c codex/fe-05-results-and-route
pnpm --filter @chidock/mobile test             # red, then green per increment
pnpm lint && pnpm typecheck && pnpm test
pnpm --filter @chidock/mobile run ios:check    # outside the sandbox
xcrun simctl location booted set 41.8781,-87.6298
pnpm ios
```

To reach the edge cases against the local API (fake maps provider, live snapshot): search "Navy Pier" for a normal trip; set both minimums to 20 in Settings for warnings; search "Union Station" from the Loop for a likely walk-instead (record what the live data produced); for the outside case, enter a destination outside Chicago in Plan a ride (Apple Maps search in dev, or a fixture place in the fake provider if one exists; record which).

## Validation and Acceptance

1. `pnpm lint`, `pnpm typecheck`, `pnpm test` pass; red evidence recorded.
2. `ios:check` prints `PASS ios build`.
3. Screenshots compared with `02-results.png`, `02b-commute-away-from-start.png`, `03-route.png`, `edge-few-bikes.png`, `edge-walk-instead.png`, and `edge-outside-service-area.png`, noted in Artifacts and Notes. Any state that live data could not produce is shown with a render test instead and noted.
4. On an iOS 18.4+ simulator, "Walk with Apple Maps" opens Apple Maps with walking directions, and a ride row in the no-location route opens cycling directions. If either opens in the wrong mode, record it in Surprises & Discoveries with the URL form that worked.
5. Saving "Home → Work" from the route star fills the star, and the home screen shows a "Home → Work" chip with the home icon.

**Remaining for a person** (2026-11-29). Items 1 and 2 pass. Items 3 to 5 need someone at the simulator: this Xcode install has no Simulator app for taps or typing, and the agent's approval review rejected opening Apple Maps links headless. Run from `app` outside the sandbox, with the local API (`pnpm dev:api`) or dev:

```sh
xcrun simctl location booted set 41.8781,-87.6298
pnpm ios
```

- Search "Navy Pier": results match `02-results.png` (pickup and dropoff cards, counts, ages, "See route"). "See route" matches `03-route.png` (three legs with leg times, clock times, "Start trip", star). "Start trip" opens the placeholder.
- Star → "Home → Work" → "Save commute": the star fills, and back on home a "Home → Work" chip with the home icon appears.
- Settings: set both minimums to 20, search "Navy Pier" again: the warning banners and "See route anyway" (`edge-few-bikes.png`). Set them back to 2.
- Set the location 3 km south (`xcrun simctl location booted set 41.8502,-87.6298`) and tap the "Home → Work" chip: `02b-commute-away-from-start.png`; "Start from my location instead" refetches from there.
- Search "Union Station" from the Loop; if live data gives a walk instead, compare with `edge-walk-instead.png` and tap "Walk with Apple Maps": Apple Maps opens walking directions.
- Deny location (`xcrun simctl privacy booted revoke location com.jacobrubin.chidock`), plan a ride by hand to a place outside Chicago (for example "Oakbrook Center"): `edge-outside-service-area.png`. Plan a ride inside Chicago, "See route": the footer says "Trip mode can't follow you without location.", and tapping the ride row opens cycling directions in Apple Maps.
- Record each comparison and the Apple Maps results in Artifacts and Notes; if a link opens in the wrong mode, record the URL form that worked in Surprises & Discoveries. Then set the FE-05 row in `docs/exec-plans/frontend/README.md` to `done`.

## Idempotence and Recovery

All steps repeat safely. Saved test commutes can be deleted in Settings; deleting the app clears everything.

## Artifacts and Notes

Example link: `appleMapsDirectionsUrl({ destination: { lat: 41.8916, lng: -87.6094 }, mode: TravelMode.Walking })` → `https://maps.apple.com/directions?destination=41.891600%2C-87.609400&mode=walking`.

Record the screenshot comparisons and the Apple Maps handoff results.

**Evidence (2026-11-29).**

- Red, then green, per increment (`pnpm exec jest --watchman=false <path>` from `app`): links 4 failed → 4 passed; trip query and store 4 failed → 4 passed; view model 10 failed / 3 passed → 13 passed; formatting 4 failed → 4 passed; results screen 17 failed / 1 passed → 18 passed; route screen 6 failed / 2 passed → 9 passed (with the legs and formatting tests); save form and sheet 7 failed → 7 passed. Every red failure was a missing element, a missing value, or an empty stub result.
- `pnpm lint`: ESLint clean; "All matched files use Prettier code style!". `pnpm typecheck`: every package "Done".
- `pnpm test` (outside the sandbox): shared 156, e2e 81, refresh job 64, API 275, app 50 suites / 337 tests, all passed.
- `pnpm --filter @chidock/mobile run ios:check`: `PASS ios build`, exit 0.
- Results views without live data (warnings, commute away, walk instead, both outside cases, no usable station, server error, stale) are covered by render tests in `test/results/ResultsScreen.test.tsx`; the no-location route by `test/route/RouteScreen.test.tsx`.
- No new libraries.

## Interfaces and Dependencies

- Routes: `/results`, `/route`, `/save-commute` (form sheet); placeholder `/trip` for FE-06.
- `src/handoff/appleMaps.ts`: `TravelMode`, `appleMapsDirectionsUrl`, `openAppleMaps`.
- `src/results/`: `useTripPlan`, `ResultViewKind`, `resultViewFor`, `warningCopy`, `stationCardLines`.
- `src/route/`: `useSelectedTrip` (`SelectedTrip`), `legRows`, `SaveCommuteForm`.
- No new libraries.
- Consumers: FE-06 starts trip mode from `useSelectedTrip`, reuses `SaveCommuteForm`, `appleMapsDirectionsUrl`, `stationCardLines`, and the map scene.

