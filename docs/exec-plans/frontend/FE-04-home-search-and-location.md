# FE-04: Home map, location, and search

- **Depends on:** FE-01, FE-03
- **Branch:** `codex/fe-04-home-search-and-location`
- **Owns:** `apps/mobile/app/(map)/_layout.tsx`, `apps/mobile/app/(map)/index.tsx`, `apps/mobile/app/welcome.tsx`, `apps/mobile/app/search.tsx`, `apps/mobile/app/plan.tsx`, `apps/mobile/src/home/**`, `apps/mobile/src/search/**`, `apps/mobile/src/location/**`, `apps/mobile/src/map/**`, `apps/mobile/src/journey/**`, `apps/mobile/test/setup.ts`, and tests under `apps/mobile/test/{home,search,location,map,journey}/`; this plan and its row in `docs/exec-plans/frontend/README.md`
- **May also edit:** `apps/mobile/package.json` (dependencies); `apps/mobile/app.config.ts` (location permission text); `apps/mobile/jest.config.js` (`setupFiles`); `apps/mobile/app/_layout.tsx` (register `welcome`, `search`, `plan`; launch routing); delete `apps/mobile/app/index.tsx` (FE-00's placeholder); create a placeholder `apps/mobile/app/(map)/results.tsx` that FE-05 replaces; `apps/mobile/app/settings.tsx` and `apps/mobile/src/settings/**` (add the "Add commute" row and the "Station data" section)
- **Human steps:** No

## Purpose / Big Picture

After this plan, opening ChiDock shows the home screen from the design: a dark Apple Map centered on the user, live bike counts at nearby stations, a "Where to?" search bar, saved-commute chips, and a summary pill ("6 stations with bikes nearby · Within a 5-min walk · updated 40 s ago"). Picking a destination from search, tapping a commute chip, or entering a start and destination by hand produces a trip request and opens the results screen (a placeholder until FE-05). Settings gains "Add commute" and "Station data".

The edge states around the home screen work too: first launch asks for location (`00-first-launch.png`), a user without location enters a start address (`edge-location-off.png`), data more than 10 minutes old shows the "Data may be outdated" banner with gray counts (`edge-stale-data.png`), and an unreachable API shows "Can't reach ChiDock" (`edge-server-unreachable.png`). Screenshots are in `docs/design/screens/`.

## Progress

- [ ] Confirm FE-01 and FE-03 are `done`; create `codex/fe-04-home-search-and-location` from an up-to-date `main`; `pnpm test` passes (baseline).
- [ ] Install `react-native-maps` and `expo-location`; location permission text; `test/setup.ts` with the maps mock; `ios:check` passes.
- [ ] Location permission and position hooks: red, then green.
- [ ] Journey request store: red, then green.
- [ ] Map primitives (`MapCanvas`, scene store, markers, route lines, labels): render tests red, then green.
- [ ] Home logic (`summaryFor`, `markerTone`, nearby query): red, then green.
- [ ] Home screen: chips, search bar, summary pill, recenter, stale banner, error card: red, then green.
- [ ] Welcome screen and launch routing: red, then green.
- [ ] Search screen (saved and place sections, debounce, states): red, then green.
- [ ] Plan screen (ride and commute purposes): red, then green.
- [ ] Settings "Add commute" row and "Station data" section: red, then green.
- [ ] Simulator walkthrough with screenshots against the six design screens.
- [ ] Run every check in Validation and Acceptance, record evidence, update the index, and open the pull request.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: The `(map)` route group's layout draws one persistent `MapCanvas` and renders the active screen over it with Expo Router's `Slot` (no native stack inside the group); screens describe what the map shows through a scene store. Rationale: home, results, route, and trip all share one map whose camera and overlays change; a native stack would mount a map per screen or block map gestures with opaque screen containers. Date: 2026-11-26.
- Decision: Home map markers come from `/v1/stations/nearby?mode=pickup&min=1&limit=20` around the user (or the Loop), refreshed every 60 seconds while the home screen is visible and whenever the app returns to the foreground. Stations below the user's minimum show in gray; empty stations are not shown. Rationale: the endpoint returns only stations meeting `min` (at least 1), so the design's gray "0" markers cannot be drawn without an API change that v1 does not need. Date: 2026-11-26.
- Decision: The summary pill counts stations within 400 m (`NEAR_RADIUS_METERS`) that meet the user's minimum bikes, and is hidden when the user's position is unknown. Rationale: matches "Within a 5-min walk" and avoids describing "nearby" relative to the Loop. Date: 2026-11-26.
- Decision: Location permission is "When In Use" only. Rationale: trip mode follows the user only while the app is open; handoffs to Apple Maps or Divvy advance the trip when the user returns (`docs/PRODUCT_SPEC.md`, Trip mode), so background location is unnecessary (TD-28). Date: 2026-11-26.
- Decision: When the user has not granted location, the search bar opens the "Plan a ride" screen instead of destination search. Rationale: the API needs an origin; the design's location-off screen collects it. Date: 2026-11-26.
- Decision: Search results show straight-line distance from the user, and place queries are debounced by 300 ms and sent only at 2 or more characters. Rationale: the API requires 2 to 100 characters and is rate-limited at 60 requests per minute per IP. Date: 2026-11-26.

## Outcomes & Retrospective

Not started.

## Context and Orientation

Earlier frontend plans provide, inside `apps/mobile`:

- FE-00: Expo SDK 58 app with Expo Router; `src/theme` (`colors`, `TextVariant`, `layout`); `src/ui` (`AppText`, `Icon`/`IconName`, `GlassSurface`, `Button`, `IconButton`, `Card`, `Panel`, `Banner`/`BannerTone` with `actionIcon`); `@chidock/shared/mobile` (`LatLng`, `haversineMeters`, `NEAR_RADIUS_METERS`) and `src/geo` (`LOOP`); `src/format` (`formatDistance`, `formatAge`, `formatCount`); `ios:check`.
- FE-01: `useApi()` returning `ApiClient` (`nearbyStations`, `searchPlaces`, `trip`, `station`); `ApiFailure` with `kind`; `ServerErrorCard`; `useSnapshotAge()`; enums `StationMode` and types `Station`, `Place`.
- FE-03: `useSettings` (`minBikes`, `minDocks`, `welcomeSeen`, `markWelcomeSeen`); `useCommutes`, `addCommute`; `commuteIcon`, `savedPlaces`, `validateName`, `MAX_COMMUTES`; Settings components `SettingsSection` and `CommuteRow`; routes `/settings` and `/commute/[id]`.

**Terms.** **react-native-maps** renders native Apple Maps on iOS (no API key). Its `MapView` accepts `userInterfaceStyle="dark"`, `showsUserLocation`, custom-view `Marker`s, and `Polyline`s with `lineDashPattern` and `lineCap`. **expo-location** asks for location permission and reports positions. A **journey request** is this app's name for "from here to there": the origin, the destination, and the saved commute it came from, if any.

**Design copy** (exact):

- Search bar placeholder "Where to?"; summary pill "<n> stations with bikes nearby" (1: "1 station with bikes nearby"; 0: "No stations with bikes nearby") and "Within a 5-min walk · updated <age>".
- Stale: banner "Data may be outdated" / "Station counts last updated <age>"; pill "Counts shown in gray" / "Check the dock before you rely on them".
- First launch: "ChiDock"; "Find bikes and open docks across Chicago."; rows "**The nearest station with bikes**, skipping empty or offline ones", "**An open dock** near where you're going", "**One tap** for the commutes you save"; button "Use my location"; link "Enter a starting address instead"; caption "Your location is only used to find stations. It's never stored or logged."
- Search: "Cancel"; sections "SAVED" and "PLACES"; footer "Results near Chicago".
- Plan a ride: title "Plan a ride", "Cancel"; card "**Location is off.** Tell us where you're starting and we'll find bikes near there." with link "Turn on in Settings"; fields "From" ("Starting address") and "To" ("Where to?"); section "START FROM A SAVED PLACE"; footer "Trip mode can't follow you without location. You'll still get the stations and route."
- Settings: row "Add commute" (plus icon, `accentText`); section "STATION DATA" with "Refreshed every minute" and the age on the right.

**Privacy.** Positions, queries, and destinations stay in memory (the journey store is not persisted) and are sent only to the API. Nothing is logged.

## Plan of Work

**Dependencies and config.** `expo install react-native-maps expo-location`. In `app.config.ts` add the `expo-location` plugin with `locationWhenInUsePermission: "ChiDock uses your location to find bikes near you and follow your trip. It's never stored or logged."` and no background modes. `test/setup.ts` (added to `setupFiles`) mocks `react-native-maps` with plain views that keep their props, so tests can assert markers and polylines.

**Location** (`src/location/`). `enum LocationPermission { Undetermined = 'undetermined', Granted = 'granted', Denied = 'denied' }`. `useLocationPermission(): { status; request(): Promise<LocationPermission> }` wraps `getForegroundPermissionsAsync` / `requestForegroundPermissionsAsync` and re-reads on every return to the foreground (the user may change it in iOS Settings). `useCurrentPosition(): LatLng | null` watches with `Accuracy.Balanced` and `distanceInterval: 25` while granted and the app is active; it returns the latest position.

**Journey** (`src/journey/`). `enum OriginKind { CurrentLocation = 'current_location', Place = 'place', Commute = 'commute' }`; `JourneyEndpoint { label: string; detail: string | null; lat: number; lng: number }`; `JourneyRequest { origin: JourneyEndpoint & { kind: OriginKind }; destination: JourneyEndpoint; commuteId: string | null }`; an in-memory Zustand store `useJourney` with `request`, `setRequest(request)`, `clear()`. The current-location origin has `label: 'My location'` and `detail: null`.

**Map primitives** (`src/map/`), styled per the Map styling table in `docs/design/README.md`:

- `useMapScene` store: `{ markers: SceneMarker[]; routes: SceneRoute[]; camera: SceneCamera | null; dimmed: boolean }` with `setScene(partial)` and `resetScene()`. `SceneCamera` is `{ kind: 'center'; at: LatLng; spanMeters: number } | { kind: 'fit'; points: LatLng[]; padding }` written with a string enum `CameraKind`.
- `enum MarkerKind { NearbyStation = 'nearby_station', Pickup = 'pickup', Dropoff = 'dropoff', Destination = 'destination', CommuteOrigin = 'commute_origin' }`; `SceneMarker` carries `kind`, `id`, `at`, and display fields (count, tone, icon, label).
- `enum RouteStyle { Walk = 'walk', Ride = 'ride' }`, `enum RouteState { Active = 'active', Upcoming = 'upcoming', Completed = 'completed' }`; `SceneRoute { id; style; state; points: LatLng[]; label?: string }`.
- `MapCanvas`: `MapView` filling the screen with `userInterfaceStyle="dark"`, `showsUserLocation` when permission is granted, `showsCompass={false}`, `pitchEnabled={false}`, `toolbarEnabled={false}`; it renders scene markers and routes, applies camera changes with `animateCamera` / `fitToCoordinates`, and lays a 40% black overlay on the map when `dimmed`.
- Components: `StationCountMarker` (glass pill, bike icon, count; tone `Normal` = `accentText`, `Muted` = `textTertiary`, `Low` = `warningMarker` fill), `StationPinMarker` (44-point pickup or dropoff circle with an optional count pill "8 bikes" / "6 docks"), `DestinationMarker` (32-point light circle, optional home or work icon), `RouteLine` (walk: `textMuted` dots, width 5, dash `[0, 9]`, round caps; ride: `ink` width 12 under `accentText` width 7; `Completed` in `textTertiary` at 55% opacity; `Upcoming` at 40% opacity), `LegTimeLabel` (glass pill with an optional icon and text, anchored at a point).

**Home logic** (`src/home/logic.ts`):

- `markerTone(station, minBikes, stale): MarkerTone`: stale or `bikes < minBikes` → `Muted`, else `Normal`.
- `summaryFor({ stations, position, minBikes, snapshotAge }): { title: string; subtitle: string; showClock: boolean } | null`: `null` without a position; stale → the stale copy without the clock; otherwise the count of stations with `haversineMeters(position, station) <= 400` and `bikes >= minBikes`, the matching title, and "Within a 5-min walk · updated <formatAge(ageSeconds)>" with the clock.
- `useNearbyStations(center)`: TanStack query keyed by the center rounded to 3 decimals (about 100 m), `refetchInterval: 60_000` while the home screen is focused.

**Home screen** (`app/(map)/index.tsx` with components in `src/home/`). Top area (safe area + 4, 16-point margins): a 54-point glass search bar ("Where to?", `search` icon) that opens `/search` (or `/plan` when permission is not granted), and a 54-point sliders `IconButton` to `/settings`; below it the stale `Banner` when stale (`Warning` tone, `clock` icon, refresh `actionIcon` that refetches); below that the commute chips (40 high, wrapping, `commuteIcon` colors) and a 40-point "+" glass button to `/plan?purpose=commute` (hidden at `MAX_COMMUTES`). Bottom: the summary pill on the left and a 54-point `locate` `IconButton` on the right (recenters; hidden without a position). The screen sets the scene to nearby `StationCountMarker`s and centers the camera on the position (or `LOOP`) with a 1,200 m span on first load. When the nearby query fails, the screen hides the chips, pill, and markers, dims the map, and shows `ServerErrorCard` in the middle; "Try again" refetches. Tapping a commute chip sets the journey (origin kind `Commute` with the commute's origin, destination, and `commuteId`) and pushes `/results`.

**Launch routing and welcome.** In `app/_layout.tsx`, once settings have loaded: if permission is `Undetermined` and `welcomeSeen` is false, open `/welcome`. `app/welcome.tsx` (transparent modal over the map) draws the first-launch card from `00-first-launch.png`: a 72-point rounded `accent` tile with the bike icon, the title and tagline, three feature rows (36-point icon circles: bike on 20% `accent`, dock on 20% `dropoff`, star on `fillControl`), the "Use my location" Primary button (marks the welcome seen, requests permission, closes), the "Enter a starting address instead" Text button (marks seen, replaces with `/plan`), and the caption.

**Search** (`app/search.tsx`, full-screen modal on `mapBase`; logic in `src/search/`). A 54-point glass field with autofocus, a clear button, and "Cancel". `useDebouncedValue(value, 300)`. `usePlaceSearch(query, near)`: enabled when the trimmed query has at least 2 characters; key `['places', query, near rounded to 3 decimals]`; `staleTime` 5 minutes. `matchSavedPlaces(places, query)`: all saved places when the query is empty, else those whose label or detail contains it (case-insensitive). Sections in `fillCard` groups: SAVED rows (36-point icon circle by `commuteIcon` of the label, label in `Headline`, "<detail> · <distance>" in `Secondary`, omitting missing parts) and PLACES rows (36-point `danger` circle with the `pin` icon, name, address when present, distance right-aligned). States in the PLACES group: "Searching…" while loading; "No places found" for an empty result; "Search isn't available right now." with a "Try again" Text button on failure. Footer "Results near Chicago" when places are shown. Choosing a row sets the journey (current-location origin, the chosen destination with `detail` = address or saved detail) and replaces the modal with `/results`.

**Plan screen** (`app/plan.tsx`, full-screen modal; `purpose` param `ride` (default) or `commute`). Title "Plan a ride" or "Add commute" with "Cancel". For `ride` without granted location, the info card from `edge-location-off.png` with the `locationOff` icon; its link reads "Turn on in Settings" (opens iOS Settings with `Linking.openSettings()`) when denied, or "Turn on location" (requests permission) when undetermined. The From / To group: each row has a 12-point marker (`accent` ring for From, `textPrimary` square for To), a label, and a text field; the focused field has a 2-point `accent` underline; typing 2 or more characters lists place suggestions (same rows and query as search, biased to the position or `LOOP`) under the group; choosing one fills the field. The saved-place section ("START FROM A SAVED PLACE" for ride, "SAVED PLACES" for commute) fills the focused field, or From when nothing is focused and From is empty, else To. For `ride`, once both are set, set the journey (origin kind `Place`) and replace with `/results`; the footer copy shows when location is not granted. For `commute`, a "NAME" field (placeholder "Home → Work", validated with `validateName`) and a Primary "Save commute" button, enabled when both places and the name are valid, call `addCommute` and close; a `limit` result shows "You can save up to 10 commutes."

**Settings additions.** Under the commute rows, an "Add commute" row (`plus` icon and text in `accentText`) opens `/plan?purpose=commute`; at `MAX_COMMUTES` it is disabled. A new "STATION DATA" section has one row: `clock` icon, "Refreshed every minute", and the `formatAge` of `useSnapshotAge()` right-aligned (`—` when nothing has loaded yet).

**Results placeholder.** `app/(map)/results.tsx` shows the journey's origin and destination labels with a back button until FE-05 replaces it.

**Red-green increments.** Write each test first against stubs and observe assertion failures: permission status mapping (granted / denied / undetermined from mocked `expo-location`); journey store; `markerTone` and `summaryFor` (every row in Artifacts and Notes); map primitives (a `RouteLine` with `Walk` renders a polyline with `lineDashPattern [0, 9]`; `Ride` renders two polylines of widths 12 and 7; `Completed` uses the muted color); home (chips render from stored commutes and set the journey on press; a rejected nearby query renders "Can't reach ChiDock" and "Try again" refetches; a stale snapshot renders the banner and the gray pill); welcome (each button's effects); search (no request under 2 characters; one request after 300 ms of typing with fake timers; saved matching; the three states; selection sets the journey and navigates); plan (both purposes); settings additions.

## Concrete Steps

```sh
git switch main && git pull --ff-only && git switch -c codex/fe-04-home-search-and-location
cd apps/mobile && pnpm exec expo install react-native-maps expo-location && cd ../..
pnpm --filter @chidock/mobile test             # red, then green per increment
pnpm lint && pnpm typecheck && pnpm test
pnpm --filter @chidock/mobile run ios:check    # outside the sandbox
```

Simulator walkthrough (outside the sandbox; the Loop is the only committed coordinate):

```sh
xcrun simctl privacy booted reset location com.jacobrubin.chidock   # first-launch state
xcrun simctl location booted set 41.8781,-87.6298
pnpm ios
xcrun simctl io booted screenshot /tmp/fe-04-<state>.png
```

For the stale state, run the local API (`SNAPSHOT_WRITER=file pnpm job:run`, then `APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api`), set `fetchedAt` in the temporary snapshot file to 15 minutes ago, and start Metro with `API_BASE_URL=http://localhost:8080`. For the unreachable state, use `API_BASE_URL=http://localhost:9`.

## Validation and Acceptance

1. `pnpm lint`, `pnpm typecheck`, `pnpm test` pass with the tests above; red evidence recorded.
2. `ios:check` prints `PASS ios build`.
3. Simulator screenshots, each compared with its design screen and noted in Artifacts and Notes: first launch (`00-first-launch.png`), home with counts (`01-search.png`), search for "Union" with results (`01b-search-suggestions.png`), Plan a ride with location denied (`edge-location-off.png`), stale (`edge-stale-data.png`), unreachable (`edge-server-unreachable.png`).
4. Behavior: "Use my location" shows the iOS permission prompt; allowing it centers the map on the simulated position. Denying it and tapping "Where to?" opens Plan a ride. Typing one character in search sends no request. Choosing a place, a saved place, a commute chip, or completing Plan a ride opens the results placeholder with the right labels. Adding a commute from Settings creates a chip on the home screen. Station counts refresh within about a minute while the home screen is open.

## Idempotence and Recovery

All steps repeat safely. `xcrun simctl privacy booted reset location com.jacobrubin.chidock` and deleting the app reset the first-launch state. If the map does not receive gestures under the `Slot` overlay, make overlay containers `pointerEvents="box-none"` and record it.

## Artifacts and Notes

`summaryFor` cases (position at the Loop, `minBikes` 2, age 43 s, not stale):

| Stations within 400 m (bikes) | Title | Subtitle |
| --- | --- | --- |
| 2, 5, 3, 8, 11, 14 | 6 stations with bikes nearby | Within a 5-min walk · updated 40 s ago |
| 1, 5 | 1 station with bikes nearby | Within a 5-min walk · updated 40 s ago |
| 1 | No stations with bikes nearby | Within a 5-min walk · updated 40 s ago |
| any, with stale snapshot | Counts shown in gray | Check the dock before you rely on them |
| no position | (hidden) | |

Record installed versions of `react-native-maps` and `expo-location` and the screenshot comparisons.

## Interfaces and Dependencies

- Routes: `/` (home in the `(map)` group), `/welcome`, `/search`, `/plan?purpose=ride|commute`; `/results` placeholder for FE-05.
- `src/location/`: `LocationPermission`, `useLocationPermission`, `useCurrentPosition`.
- `src/journey/`: `OriginKind`, `JourneyEndpoint`, `JourneyRequest`, `useJourney`.
- `src/map/`: `MapCanvas`, `useMapScene`, `MarkerKind`, `MarkerTone`, `RouteStyle`, `RouteState`, `CameraKind`, `StationCountMarker`, `StationPinMarker`, `DestinationMarker`, `RouteLine`, `LegTimeLabel`.
- `src/home/logic.ts`: `markerTone`, `summaryFor`, `useNearbyStations`.
- `src/search/`: `useDebouncedValue`, `usePlaceSearch`, `matchSavedPlaces`, `PlaceRow`, `SavedPlaceRow` (FE-05 reuses the rows for "Pick another destination").
- Libraries: `react-native-maps` and `expo-location` at the Expo-matched versions.
- Consumers: FE-05 reads `useJourney` and draws with `src/map`; FE-06 uses `useCurrentPosition`'s underlying location APIs at navigation accuracy.

