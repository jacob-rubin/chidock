# FE-05: Results, route, and trip edge cases

- **Depends on:** FE-04
- **Branch:** `codex/fe-05-results-and-route`
- **Owns:** `apps/mobile/app/(map)/results.tsx` (replacing FE-04's placeholder), `apps/mobile/app/(map)/route.tsx`, `apps/mobile/app/save-commute.tsx`, `apps/mobile/src/results/**`, `apps/mobile/src/route/**`, `apps/mobile/src/handoff/**`, and tests under `apps/mobile/test/{results,route,handoff}/`; this plan and its row in `docs/exec-plans/frontend/README.md`
- **May also edit:** `apps/mobile/app/_layout.tsx` (register the `save-commute` sheet); create a placeholder `apps/mobile/app/(map)/trip.tsx` that FE-06 replaces
- **Human steps:** No

## Purpose / Big Picture

After this plan, a trip request from the home screen becomes the design's results and route screens. The app calls `GET /v1/trip` once, then shows:

- **Results** (`02-results.png`): the pickup station with bikes and the dropoff station with open docks, each with walking distance, live counts, and when the station last reported; "See route".
- **Route** (`03-route.png`): the walk, ride, walk legs on the map with per-leg times, total time and arrival, a leg list with clock times, "Start trip", and a star that saves the trip as a commute.
- The edge cases from the product spec: few bikes or docks nearby (`edge-few-bikes.png`), same station so walk instead (`edge-walk-instead.png`), destination or origin outside the service area (`edge-outside-service-area.png`), no usable station, and a saved commute opened far from its start (`02b-commute-away-from-start.png`).

The per-leg Apple Maps handoff (walking and cycling) works from these screens. "Start trip" opens a placeholder until FE-06.

To see it working: in the simulator at the Loop, search for "Navy Pier", and the results panel lists a pickup and a dropoff with counts; "See route" draws the three legs; the star saves "Home → Work", which then appears as a home chip.

## Progress

- [ ] Confirm FE-04 is `done`; create `codex/fe-05-results-and-route` from an up-to-date `main`; `pnpm test` passes (baseline).
- [ ] Apple Maps link builder: red, then green.
- [ ] Trip query and the selected-trip store: red, then green.
- [ ] `resultViewFor` (outcomes, warnings, commute away) and `warningCopy`: red, then green.
- [ ] Card and leg formatting (`stationCardLines`, `legRows`): red, then green.
- [ ] Results screen views (ready, warning, walk instead, outside, no usable station, loading, error): render tests red, then green.
- [ ] Route screen (legs, times, labels, no-location variant, star): red, then green.
- [ ] Save-commute sheet and `SaveCommuteForm`: red, then green.
- [ ] Simulator walkthrough, including Apple Maps handoff checks for walking and cycling.
- [ ] Run every check in Validation and Acceptance, record evidence, update the index, and open the pull request.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: Results and route come from one `/v1/trip` response, cached by origin, destination, and thresholds; the results screen does not refetch on its own while open. Rationale: the API returns stations and all three legs in one call (TD-01, spec "one call returns a full trip"); changing the result while the user reads it would be confusing. "Try again" and reopening refetch. Date: 2026-11-26.
- Decision: Warning copy per API warning, following the design's "Few bikes nearby" pattern (table in Plan of Work). Rationale: the API's `LOW_AVAILABILITY_*` means "best station within 400 m, below the minimum" and `FAR_*` means "nearest station meeting the minimum, beyond 400 m"; the design's single sentence "This is the closest with any" fits neither exactly. Date: 2026-11-26.
- Decision: The "Just walk" body omits the station name: "The best pickup and the best dropoff are the same station, so a bike wouldn't save you any time." Rationale: `walk_instead` trips return null stations, and EP-12's e2e suite asserts that; FE-02 keeps the contract. Date: 2026-11-26.
- Decision: A commute counts as "opened away from its start" when the user is more than 400 m (a 5-minute walk) from the commute's origin. Rationale: within that distance the user can walk to the commute's pickup as planned. Date: 2026-11-26.
- Decision: Apple Maps handoffs use the unified URL `https://maps.apple.com/directions?source=<lat,lng>&destination=<lat,lng>&mode=walking|cycling` (`source` omitted when it is the current location; `mode` omitted for general directions). Rationale: TD-23 sets iOS 18.4 as the minimum, where these URLs open cycling directions without a native module. Date: 2026-11-26.
- Decision: Without location permission, the route screen replaces "Start trip" with the line "Trip mode can't follow you without location." and makes each leg row open Apple Maps for that leg. Rationale: the design's location-off screen promises stations and route without trip mode; per-leg Apple Maps keeps the trip usable. Date: 2026-11-26.
- Decision: The save-commute name field starts empty with the placeholder "Home → Work". Rationale: the app cannot know what the user calls their start; an empty field with the design's example nudges the "A → B" form that names both ends (FE-03). Date: 2026-11-26.

## Outcomes & Retrospective

Not started.

## Context and Orientation

Earlier frontend plans provide, inside `apps/mobile`:

- FE-00: theme and UI (`Panel`, `Card`, `Banner`, `Button` with `icon` and `trailingIcon`, `IconButton`, `AppText`, `Icon`); `src/format` (`formatDistance`, `formatMinutes`, `minutes`, `formatClock`, `formatAge`, `formatCount`); `@chidock/shared/mobile` (`haversineMeters`, `NEAR_RADIUS_METERS`) and `src/geo` (`compassDirection`).
- FE-01: `useApi().trip(...)` returning `Trip` (`outcome`, `pickup`, `dropoff`, `legs` with `kind`, `distanceMeters`, `durationSeconds`, `polyline` as `[lat, lng][]`, `steps`; `totals`; `warnings`; `snapshot`); enums `TripOutcome`, `SelectionWarning`, `LegKind`; `ApiFailure` / `ApiFailureKind`; `ServerErrorCard`.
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

## Idempotence and Recovery

All steps repeat safely. Saved test commutes can be deleted in Settings; deleting the app clears everything.

## Artifacts and Notes

Example link: `appleMapsDirectionsUrl({ destination: { lat: 41.8916, lng: -87.6094 }, mode: TravelMode.Walking })` → `https://maps.apple.com/directions?destination=41.891600%2C-87.609400&mode=walking`.

Record the screenshot comparisons and the Apple Maps handoff results.

## Interfaces and Dependencies

- Routes: `/results`, `/route`, `/save-commute` (form sheet); placeholder `/trip` for FE-06.
- `src/handoff/appleMaps.ts`: `TravelMode`, `appleMapsDirectionsUrl`, `openAppleMaps`.
- `src/results/`: `useTripPlan`, `ResultViewKind`, `resultViewFor`, `warningCopy`, `stationCardLines`.
- `src/route/`: `useSelectedTrip` (`SelectedTrip`), `legRows`, `SaveCommuteForm`.
- No new libraries.
- Consumers: FE-06 starts trip mode from `useSelectedTrip`, reuses `SaveCommuteForm`, `appleMapsDirectionsUrl`, `stationCardLines`, and the map scene.

