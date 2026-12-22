# FE-04: Home map, location, and search

- **Depends on:** FE-01, FE-03
- **Branch:** `codex/fe-04-home-search-and-location`
- **Owns:** `mobile/src/app/(map)/{_layout,index}.tsx`, `mobile/src/app/{welcome,search,plan}.tsx`, `mobile/src/screens/{home,search}/**`, `mobile/src/hooks/useLaunchRouting.ts`, `mobile/src/hooks/queries/usePlaceSearch.ts`, `mobile/src/services/locationService.ts`, `mobile/src/components/map/**`, `mobile/src/stores/{location,journey,map}Store.ts`, `mobile/test/setup.ts`, and their tests; this plan and its row in `docs/exec-plans/frontend/README.md`
- **May also edit:** `mobile/package.json`; `mobile/app.config.ts`; `mobile/jest.config.js`; `mobile/src/app/_layout.tsx`; `mobile/src/app/(map)/results.tsx`; Settings files for the "Add commute" and "Station data" rows
- **Human steps:** No

## Purpose / Big Picture

After this plan, opening ChiDock shows the home screen from the design: a dark Apple Map centered on the user, live bike counts at nearby stations, a "Where to?" search bar, saved-commute chips, and a summary pill ("6 stations with bikes nearby · Within a 5-min walk · updated 40 s ago"). Picking a destination from search, tapping a commute chip, or entering a start and destination by hand produces a trip request and opens the results screen (a placeholder until FE-05). Settings gains "Add commute" and "Station data".

The edge states around the home screen work too: first launch asks for location (`00-first-launch.png`), a user without location enters a start address (`edge-location-off.png`), data more than 10 minutes old shows the "Data may be outdated" banner with gray counts (`edge-stale-data.png`), and an unreachable API shows "Can't reach ChiDock" (`edge-server-unreachable.png`). Screenshots are in `docs/design/screens/`.

## Progress

- [x] (2026-12-22 14:09Z) Reproduced the map and first-load regressions, corrected launch and resume, tested an experimental API build in dev and tested the rollout checks.
- [x] (2026-12-22 14:13Z) Replaced the custom HTTP probe with Cloud Run’s TCP defaults in Terraform and verified the rollout checks against fixtures.
- [x] (2026-12-22 14:15Z) Verified the owner’s infrastructure rollout in both environments and removed the legacy API health alias.
- [x] (2026-12-22 14:18Z) Restored the original Secret Manager import and TypeScript build after review.
- [x] (2026-12-22 14:28Z) Extracted the Home location and camera rules into `useMapCamera` and verified the existing behavior.
- [x] (2026-12-22 14:32Z) Applied the accuracy limit to cached watch readings and preserved the last fix for active trips. Ran the full workspace and Terraform checks.
- [x] (2026-12-22 15:20Z) Made the camera rules pure functions, moved the first-camera wait into `MapCanvas`, opened the map directly on an active trip and named the end of a location session.
- [x] (2026-12-22 20:10Z) Split nearby pills into classic and e-bike counts. First version: red 8 failed / 11 passed in `markers.test.tsx`, then green 19 passed. Review fixes (fixed frame, one VoiceOver label): red 4 failed, then green.
- [ ] Measure launch to visible station counts on an iPhone.
- [ ] In the simulator (needs a person): check that a pill stays on its station when a refresh removes a bike type, that pills in the Loop stay readable at the default zoom, and what VoiceOver reads for a pill.

- [x] (2026-11-27 23:57Z) FE-03 is `done` (pull request #34 merged; local `main` fast-forwarded to `01d2c43`). FE-01's code is merged (pull request #32) but its index row is `in progress` for its human steps; see the Decision Log. Created `codex/fe-04-home-search-and-location`. Baseline `pnpm test` passes (app 26 suites / 174 tests; shared 156, e2e 81, refresh job 64, API 275).
- [x] (2026-11-27 23:59Z) Installed `react-native-maps` 1.29.11 and `expo-location` 58.0.23 with `expo install`. Location permission text: red 1 failed / 1 passed (`test/location/appConfig.test.ts`; the no-background-modes guard passes before the change), green 2 passed. Added `test/setup.ts` (maps, location, and safe-area mocks) to `setupFiles`.
- [x] (2026-11-28 00:01Z) Location permission and position hooks: red 8 failed / 1 passed ("is null until the status has been read" matches the stub); green 9 passed.
- [x] (2026-11-28 00:02Z) Journey request store: red 2 failed / 2 passed (the empty start and the not-persisted guard match the stub); green 4 passed.
- [x] (2026-11-28 00:07Z) Map primitives: red 19 failed / 1 passed ("has no pill without a count" matches a `null` stub); green 20 passed after making one marker-order assertion order-independent. Commute-origin label: red 1 failed, green 21 passed.
- [x] (2026-11-28 00:10Z) Home logic: red 10 failed / 3 passed (two `Normal` tone rows and the hidden summary match the stubs); green 13 passed.
- [x] (2026-11-28 00:13Z) Home screen: red 10 failed (missing elements, empty scene); green 10 passed.
- [x] (2026-11-28 00:15Z) Welcome screen and launch routing: red 6 failed / 5 passed (the five `false` rows of `shouldShowWelcome` match the stub); green 11 passed.
- [x] (2026-11-28 00:18Z) Search: red 14 failed / 1 passed ("sends nothing under 2 characters" matches a disabled stub query); green 15 passed. One test expectation was corrected from "1.3 km" to the true 1.6 km straight-line distance before implementing.
- [x] (2026-11-28 00:20Z) Plan screen: red 10 failed; green 10 passed.
- [x] (2026-11-28 00:21Z) Settings "Add commute" row and "Station data" section: red 4 failed (missing elements); green 4 passed.
- [x] (2026-11-28 00:24Z) `pnpm --filter @chidock/mobile run ios:check` printed `PASS ios build` (exit 0). The generated Info.plist has `NSLocationWhenInUseUsageDescription` with the plan's text and no Always keys or background modes.
- [x] (2026-11-28 00:37Z) Simulator walkthrough, part 1 (iPhone 18 Pro, iOS 27.0, location set to the Loop): first launch, home with counts, stale, unreachable, and home without location. Comparisons are in Artifacts and Notes.
- [ ] Simulator walkthrough, part 2 (needs a person: the Simulator app is not installed with this Xcode, so nothing could tap or type): the iOS permission prompt from "Use my location", "Where to?" opening Plan a ride with location denied (`edge-location-off.png`), search for "Union" (`01b-search-suggestions.png`), each path to the results placeholder, Settings "Add commute" creating a chip, and the one-minute refresh. Steps are in Validation and Acceptance.
- [x] (2026-11-28 00:45Z) `scripts/ci/check.sh` exits 0 (app 41 suites / 273 tests); recorded evidence; set the index row to `in progress` because walkthrough part 2 needs a person; opened pull request #35.
- [x] (2026-11-28 02:10Z) Review follow-up. Red: binder read permission twice and started a second watch for a second reader; Plan a ride showed the trip-mode footer while permission was still null; a second place query kept the previous rows instead of "Searching…". Home scene characterization (unmount clears the scene; a later fix keeps markers and the camera) was already green. Green: app 42 suites / 279 tests; `pnpm typecheck` and `pnpm lint` pass.

## Surprises & Discoveries

- The iOS map applies its initial region when rendering starts. That can undo a camera command sent before the map is ready. The location watch itself can also replay a cached fix.
- On 2026-12-22 the live startup probes ran every ten seconds in both environments. The serving production revision took 10.02 seconds to become healthy and had a minimum of zero. Before the TCP change, the repository specified a one-second HTTP probe in both environments and one warm production instance.

- The `expo-location` config plugin writes default `NSLocationAlwaysAndWhenInUseUsageDescription` and `NSLocationAlwaysUsageDescription` strings unless those options are `false` (`createPermissionsPlugin` in `plugin/build/withLocation.js`). The config now sets them to `false`, and the prebuilt Info.plist has only the When In Use key (plus the plugin's temporary full-accuracy dictionary).
- TanStack Query clients created inside tests left garbage-collection timers running, so Jest printed "Jest did not exit one second after the test run has completed" and hung. Test clients now use `gcTime: Infinity` and are cleared after each test.
- `react-native-safe-area-context` needs its Jest mock (`jest/mock`, default export) for screens that read insets; it is in `test/setup.ts`.
- Expo Router's `Slot` is a `StackRouter` navigator that renders only the focused route with no wrapper view (`build/views/Navigator.js`), so screens drawn over the map receive touches only where they draw; screen roots use `pointerEvents="box-none"`.
- The stale `.expo/types/router.d.ts` (git-ignored, written by Metro) rejected the new routes in `pnpm typecheck` until Metro had run once. Without the file, as in CI, typecheck also passes.
- This Xcode install has no Simulator app, so the booted simulator is headless: no taps or typing. `xcrun simctl openurl booted chidock://…` shows an "Open in “ChiDock”?" alert that cannot be answered headless (a reboot clears it); `exp+chidock://` dev-client URLs open without the alert. The dev menu's first-launch sheet was turned off with `defaults write com.jacobrubin.chidock EXDevMenuIsOnboardingFinished -bool YES` (and `EXDevMenuShowsAtLaunch -bool NO`) through `simctl spawn`.
- On the 402-point-wide iPhone 18 Pro the stale banner body "Station counts last updated 14 min ago" wraps to two lines, where the 390-point design fits it on one. The banner is FE-00's component; left as is.
- Importing `PlanPurpose` from `PlanScreen` into Settings loaded `ApiProvider` and the Firebase native module, so `SettingsAdditions` failed with "Native module NativeRNFBTurboApp is not registered." The enum moved to `src/search/purpose.ts`, which imports nothing.
- Metro logs "(ADVICE) View … has a shadow set but cannot calculate shadow efficiently" for `GlassSurface` containers (FE-00). Harmless; not changed here.

## Decision Log

- Decision: `MapCanvas` draws each nearby pill centered in a fixed 120-point frame, and the pill has one accessibility label ("5 classic · 3 e-bike"). `SceneMarker` is a union by kind, so a bike marker without `ebikes` fails to compile. Rationale: a review found that react-native-maps 1.29.11 grows a marker's native frame but never shrinks it, which would move a pill off its station when a refresh removes a bike type. Date: 2026-12-22.
- Decision: Nearby station pills (`StationCountMarker`) show both classic (`IconName.Bike`) and electric (`IconName.Bolt`, filled) counts in the marker's existing tone color, classic first, omitting whichever type is 0 when bikes are available and keeping a single dashed `[bike 0]` pill when empty. `minBikes` continues to count total bikes. Rationale: owner requested showing both classic and electric bikes directly on map icons while keeping small pills crisp and unambiguous. Date: 2026-12-22.
- On 2026-12-22 the owner asked for clearer names. The Home camera hook is `useMapCamera`, its pure rule is `recenterIfNeeded`, and the wait is `useIsWaitingForLocation`. The location store uses `locatedAt` and `NO_LOCATION`. `HomeScreen` reads permission and position from the store directly.
- On 2026-12-22 the owner accepted a readability review of the map startup code. `MapCanvas` now waits for the first camera so the route layout does not handle MapKit startup. It uses state because the `react-hooks/refs` lint rule rejects reading a ref during render.
- On 2026-12-22 the owner asked to include the active trip case. When a route is the first camera, the map starts at the middle of the route and fits it without animation. Before this, it started at the Loop and slid to the route.
- On 2026-12-22 review showed that the trip controller rechecks stations immediately on return. Keep the last fix during a trip so its existing 30-second freshness check can use it. Home still starts a new location session on return.
- On 2026-12-22 the owner asked to keep centering logic out of Home. `useMapCamera` owns the fallback timer, the one-time correction of a cached center and the Locate me action. It returns separate centers for the camera and nearby queries so new readings can update bike counts without moving the map.
- On 2026-12-22 the owner asked to focus the backend performance fix on the HTTP startup delay. Restored the original Secret Manager import and removed the experimental bundle and its file-count check. The ten-second delay persisted with the bundled API while the HTTP probe was active.
- On 2026-12-22 the owner requested Cloud Run’s default TCP startup check. The shared Cloud Run module declares those defaults explicitly because the provider can retain the current HTTP probe when the block is omitted. After verifying that both services had switched to TCP, removed the hidden `/healthz` alias and updated the API route and database startup tests at the owner’s request. Smoke tests continue to use `/health`.
- On 2026-12-22 the owner requested fixes to both centering and initial bike load. This follow-up also covers location tracking, Home camera publication, App Check and environment verification. Keep dev at zero and prod at one as requested. Check the live settings because deploying an image alone left the old startup interval in place.
- On 2026-12-22 we chose to start the watch and cached lookup together. A cached fix up to one minute old can start the station query, and the first live fix corrects a center over 100 m away. If permission is granted but no fix arrives within one second, show the Loop until a fix arrives. This limits the wait while preserving later manual pans.

- Decision: The `(map)` route group's layout draws one persistent `MapCanvas` and renders the active screen over it with Expo Router's `Slot` (no native stack inside the group); screens describe what the map shows through a scene store. Rationale: home, results, route, and trip all share one map whose camera and overlays change; a native stack would mount a map per screen or block map gestures with opaque screen containers. Date: 2026-11-26.
- Decision: Home map markers come from `/v1/stations/nearby?mode=pickup&min=1&limit=20` around the user (or the Loop), refreshed every 60 seconds while the home screen is visible and whenever the app returns to the foreground. Stations below the user's minimum show in gray; empty stations are not shown. Rationale: the endpoint returns only stations meeting `min` (at least 1), so the design's gray "0" markers cannot be drawn without an API change that v1 does not need. Date: 2026-11-26. Superseded on 2026-12-20 by FE-09: the home map now asks for `min=0` and marks empty stations with a dashed outline.
- Decision: The summary pill counts stations within 400 m (`NEAR_RADIUS_METERS`) that meet the user's minimum bikes, and is hidden when the user's position is unknown. Rationale: matches "Within a 5-min walk" and avoids describing "nearby" relative to the Loop. Date: 2026-11-26.
- Decision: Location permission is "When In Use" only. Rationale: trip mode follows the user only while the app is open; handoffs to Apple Maps or Divvy advance the trip when the user returns (`docs/PRODUCT_SPEC.md`, Trip mode), so background location is unnecessary (TD-28). Date: 2026-11-26.
- Decision: When the user has not granted location, the search bar opens the "Plan a ride" screen instead of destination search. Rationale: the API needs an origin; the design's location-off screen collects it. Date: 2026-11-26.
- Decision: Search results show straight-line distance from the user, and place queries are debounced by 300 ms and sent only at 2 or more characters. Rationale: the API requires 2 to 100 characters and is rate-limited at 60 requests per minute per IP. Date: 2026-11-26.
- Decision: Start FE-04 although FE-01's index row is `in progress`. Rationale: all FE-01 code FE-04 uses (`useApi`, `ServerErrorCard`, `useSnapshotAge`, enums) is merged in pull request #32; only FE-01's human Firebase steps and manual checks remain, and the dev `GoogleService-Info.plist` and debug token were already present locally, so the simulator reached the dev API. Date: 2026-11-27.
- Decision: `useLocationPermission().status` is `LocationPermission | null`, with `null` until iOS answers, and the status lives in one shared store. Rationale: launch routing must not open the welcome before the real status is known, and an answer given on the welcome screen must reach the home screen and the map at once. Date: 2026-11-27.
- Decision: `useLaunchRouting()` runs in `app/(map)/_layout.tsx`, not `app/_layout.tsx`. Rationale: `router.push('/welcome')` needs the root navigator mounted; inside the root layout the effect can run before the `Stack` is ready. The behavior is the same. Date: 2026-11-27.
- Decision: Center cameras with `animateToRegion` (span in meters converted to latitude and longitude deltas, `regionFor`) and fit cameras with `fitToCoordinates`. Rationale: Apple Maps' `animateCamera` takes altitude, not span, so a meter span is exact only as a region. Date: 2026-11-27.
- Decision: Search and Plan a ride open results with `router.navigate('/results')` instead of `replace`. Rationale: `navigate` returns to the existing `(map)` route and pushes `results` in its `Slot`, closing the modal; `replace` would put a second `(map)` route, and a second map, on the root stack. Part 2 of the walkthrough confirms it on device. Date: 2026-11-27.
- Decision: `summaryFor` also returns `null` before any snapshot age is known. Rationale: an empty station list before the first response would otherwise read "No stations with bikes nearby". Date: 2026-11-27.
- Decision: The `expo-location` plugin sets `locationAlwaysAndWhenInUsePermission`, `locationAlwaysPermission`, `motionUsagePermission`, and `isIosBackgroundLocationEnabled` to `false`. Rationale: keeps When In Use as the only location string in Info.plist (TD-28); motion is unused. Date: 2026-11-27.
- Decision: `test/setup.ts` also mocks `expo-location` (undetermined, no position) and `react-native-safe-area-context`. Rationale: every screen test touches both; tests override the location mocks per case. Date: 2026-11-27.
- Decision: The app-config test is `test/location/appConfig.test.ts` and the Settings test is `test/settings/SettingsAdditions.test.tsx`. Rationale: `test/config/` belongs to FE-01, and tests follow their source folder (`src/settings/**` is in this plan's May also edit). Date: 2026-11-27.
- Decision: `SceneMarker.label` is drawn only for `CommuteOrigin` markers (a glass pill beside the circle); `SceneRoute.label` is a `LegTimeLabel` at the line's halfway point (walk in `textPrimary`; ride with the bike icon in `accentText`). Route stop rings are not part of FE-04's interfaces. Rationale: matches `02b` and `03`; FE-05 can draw the "You're 3.1 km south" pill and leg times through the scene. Date: 2026-11-27.
- Decision: When the nearby query fails, the home screen also hides the sliders button. Rationale: `edge-server-unreachable.png` shows only the search bar (appearance follows the screenshot). Date: 2026-11-27.
- Decision: The map hides Apple's points of interest (`showsPointsOfInterests={false}`). Rationale: the design's map shows only streets and labels, and POI pins compete with station counts. Date: 2026-11-27.
- Decision: The search and plan groups reuse FE-03's `SettingsSection` (uppercase caption title, `fillCard` group, separators, caption footer). Rationale: same visual group as the design; avoids a second copy. Date: 2026-11-27.
- Decision: A search row tapped before the first position fix does nothing. Rationale: search opens only with location granted, and the last known position arrives almost at once; a current-location origin without a position cannot be built. Date: 2026-11-27.
- Decision: The 100 m rounding used by nearby and place queries is `roundLatLng` in `src/location/round.ts`. Rationale: one rule for cache keys and for not sending precise positions with searches. Date: 2026-11-27.
- Decision: `useNearbyStations` sets `refetchOnWindowFocus: 'always'`. Rationale: "whenever the app returns to the foreground" must refetch even inside the default 30-second stale time. Date: 2026-11-27.
- Decision: `LocationBinder`, mounted once in `app/_layout.tsx`, is the only place that refreshes permission and watches position. `useLocationPermission` and `useCurrentPosition` only read the stores. Rationale: each mounted reader was starting its own `AppState` subscription and its own `watchPositionAsync`. Home stays mounted under Search and Plan, so those screens held a second GPS watch. Date: 2026-11-28.
- Decision: `usePublishedScene` writes markers, routes, and dimming, and its unmount is the only `resetScene`. The home camera ("Loop until the first fix, then once on the rider") is a separate effect with no cleanup. Rationale: the previous home effect reset the whole scene from a mount effect that read `position` while depending on `[]`, with an `eslint-disable`. Adding `position` to that array would have cleared markers on every move. FE-05 should publish through this hook. Date: 2026-11-28.
- Decision: Plan a ride treats location as off only when the status is `Denied` or `Undetermined`. The card and the trip-mode footer both use that value. Rationale: while the status is still null the footer said trip mode cannot follow you and the card was absent. Date: 2026-11-28.
- Decision: `PlaceResults` treats `isPlaceholderData` as still searching. Rationale: `keepPreviousData` leaves the previous places on `data` while the next query loads, so "Searching…" only appeared for the first query. Date: 2026-11-28.
- Decision: `PlanPurpose` lives in `src/search/purpose.ts`. Home and Settings pass `PlanPurpose.Commute`. Rationale: the enum value is the route param, and importing it from `PlanScreen` pulled the API client into Settings. Date: 2026-11-28.

## Outcomes & Retrospective

The December follow-up passes the workspace and Terraform checks. Dev smoke tests ran on the earlier experimental build. The iOS changes are JavaScript only. End-to-end iPhone latency after rollout remains unmeasured. Cloud Run reported 2.25 seconds to become healthy in dev and 3.94 seconds in prod on the sampled TCP revisions. These are container startup times only.

(2026-11-28) The home map, location, journey store, map primitives, welcome, search, Plan a ride / Add commute, and the Settings additions are built and covered by 99 new tests (app suite 41 suites / 273 tests); `scripts/ci/check.sh` and `ios:check` pass. A later pass the same day moved location side effects into one `LocationBinder`, split map publishing from the home camera, and fixed the pending-permission footer and placeholder search results (app suite 42 suites / 279 tests). On the simulator the first launch, home, stale, and unreachable states match their designs. What remains is part 2 of the walkthrough, which needs a person because this machine cannot tap or type in the simulator: the permission prompt, the Plan a ride and search screens, and the paths into the results placeholder. Lesson: plan device walkthroughs around the input tools that actually exist. Driving state through `simctl privacy`, `simctl location`, separate Metro instances per `API_BASE_URL`, and `exp+chidock://` URLs covered every state that needs no input.

## Context and Orientation

Earlier frontend plans provide, inside `app`:

- FE-00: Expo SDK 58 app with Expo Router; `src/theme` (`colors`, `TextVariant`, `layout`); `src/ui` (`AppText`, `Icon`/`IconName`, `GlassSurface`, `Button`, `IconButton`, `Card`, `Panel`, `Banner`/`BannerTone` with `actionIcon`); `@chidock/shared/mobile` (`LatLng`, `haversineMeters`, `NEAR_RADIUS_METERS`) and `src/geo` (`LOOP`); `src/format` (`formatDistance`, `formatAge`, `formatCount`); `ios:check`.
- FE-01: the `api` client from `services/api/client.ts` (`nearbyStations`, `searchPlaces`, `trip`, `station`); `ApiFailure` with `kind`; `ServerErrorCard`; `snapshot` metadata on query responses; enums `StationMode` and types `Station`, `Place`.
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
- Components: `StationCountMarker` (glass pill, a bike icon and classic count, then a bolt icon and e-bike count; tone `Normal` = `accentText`, `Muted` = `textTertiary`, `Low` = `warningMarker` fill), `StationPinMarker` (44-point pickup or dropoff circle with an optional count pill: a `StationCountMarker` for bikes, "6 docks" for docks), `DestinationMarker` (32-point light circle, optional home or work icon), `RouteLine` (walk: `textMuted` dots, width 5, dash `[0, 9]`, round caps; ride: `ink` width 12 under `accentText` width 7; `Completed` in `textTertiary` at 55% opacity; `Upcoming` at 40% opacity), `LegTimeLabel` (glass pill with an optional icon and text, anchored at a point).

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

**Human steps for the December startup fix**

The owner applied Terraform. Read-only service checks confirmed TCP on port 8080 with a minimum of zero in dev and one in prod.

After the app update, grant location away from the Loop and time launch to visible counts. Repeat after backgrounding and changing location. Confirm the rider is centered, manual panning survives a refresh, and counts appear within a few seconds with a target under one second. Record durations only.

```sh
git switch main && git pull --ff-only && git switch -c codex/fe-04-home-search-and-location
cd app && pnpm exec expo install react-native-maps expo-location && cd ../..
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

December follow-up evidence from the repository root

- `pnpm --filter @chidock/mobile test --watchman=false --runInBand MapCanvas useLocationTracking` failed the new trip test because the map started at the Loop. It passed after the fix. A test for cached and live readings with the same timestamp passed before and after the rewrite. The mounting test moved from the layout to `MapCanvas`.
- `pnpm --filter @chidock/mobile test --watchman=false --runInBand useLocationTracking locationService` exposed two review issues. A coarse cached watch event reached Home and an active trip lost its last fix on background. Both cases passed after the fixes. Final checks passed with `pnpm lint`, `pnpm typecheck`, `pnpm test` (546 mobile and 508 other tests), `sh scripts/ci/terraform-check.sh`, the mocked Terraform tests and the verification script tests.
- Before the extraction, `pnpm --filter @chidock/mobile test --watchman=false --runInBand HomeScreen usePublishedScene MapLayout MapCanvas useLocationTracking locationService` passed 42 tests. A characterization test for a small first correction followed by a larger move passed before and after extraction. This was a behavior-preserving refactor. The full mobile suite (`pnpm --filter @chidock/mobile test --watchman=false --runInBand`) passed all 543 tests, including a fresh fallback timer on resume. `pnpm lint` and `pnpm typecheck` passed.
- `terraform -chdir=terraform/modules/cloud-run test` initially failed the API contract, all four mocked root scenarios still showed HTTP, and `bash terraform/scripts/test-verify-env.sh` rejected healthy TCP fixtures. After the switch, all three module tests, all twelve mocked root tests, and the verification script tests passed. Terraform formatting and validation passed for the module and both environments.
- `pnpm --filter @chidock/api test test/app.test.ts test/stations/deferredRepository.test.ts` initially failed because `/healthz` returned 200. After removal, all nine focused tests passed, including a 404 for the old alias and 200 for `/health` during database startup. All 282 API tests, API typecheck and build, and lint passed.
- `pnpm --filter @chidock/mobile test --watchman=false --runInBand HomeScreen MapCanvas useLocationTracking appCheck.test` initially failed six assertions covering early camera moves, cached centering, unnecessary Loop requests, delayed tracking and duplicate token work. Later tests exposed two resume and old-fix failures and two initial map and watch replay failures. All passed in the final run.
- After restoring the original build, `pnpm build`, `pnpm --filter @chidock/api typecheck`, `pnpm --filter @chidock/api test` (282 passed), and `pnpm lint` passed.
- Dev health took 10.99 s cold and 63 ms warm before deployment. `pnpm deploy:dev api` passed all smoke checks. On the ready service about one second elapsed between the missing-token check and the successful nearby check, including test token creation. This excludes device startup and location acquisition.
- `bash terraform/scripts/test-verify-env.sh` missed both simulated configuration errors before the new check and passed afterward. `python3 -B -m unittest terraform.tests.test_roots.EnvironmentRootsTest` passed all 12 mocked tests with backends disabled.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` (541 mobile and 508 other tests), `pnpm test:integration` (33 tests against throwaway PostGIS), and `pnpm --filter @chidock/mobile exec expo export --platform ios` passed.

`summaryFor` cases (position at the Loop, `minBikes` 2, age 43 s, not stale):

| Stations within 400 m (bikes) | Title | Subtitle |
| --- | --- | --- |
| 2, 5, 3, 8, 11, 14 | 6 stations with bikes nearby | Within a 5-min walk · updated 40 s ago |
| 1, 5 | 1 station with bikes nearby | Within a 5-min walk · updated 40 s ago |
| 1 | No stations with bikes nearby | Within a 5-min walk · updated 40 s ago |
| any, with stale snapshot | Counts shown in gray | Check the dock before you rely on them |
| no position | (hidden) | |

Installed versions: `react-native-maps` 1.29.11, `expo-location` 58.0.23 (Expo SDK 58 matched by `expo install`).

Red-green evidence (`pnpm --filter @chidock/mobile exec jest <path>`):

| Tests | Red | Green |
| --- | --- | --- |
| `test/location/appConfig.test.ts` | 1 failed, 1 passed | 2 passed |
| `test/location/{permission,position}.test.ts` | 8 failed, 1 passed | 9 passed |
| `test/journey/journey.test.ts` | 2 failed, 2 passed | 4 passed |
| `test/map/*` | 19 failed, 1 passed; label 1 failed | 21 passed |
| `test/home/logic.test.tsx` | 10 failed, 3 passed | 13 passed |
| `test/home/HomeScreen.test.tsx` | 10 failed | 10 passed |
| `test/home/welcome.test.tsx` | 6 failed, 5 passed | 11 passed |
| `test/search/{logic,SearchScreen}.test.tsx` | 14 failed, 1 passed | 15 passed |
| `test/search/PlanScreen.test.tsx` | 10 failed | 10 passed |
| `test/settings/SettingsAdditions.test.tsx` | 4 failed | 4 passed |

Every red failure was an assertion or a missing element, not a setup error.

Final checks: `pnpm lint` clean; `pnpm typecheck` passes (with and without `.expo/types`); `bash scripts/ci/check.sh` exit 0 (app 41 suites / 273 tests; shared 156, e2e 81, refresh job 64, API 275); `ios:check` ends `PASS ios build`.

Review follow-up (2026-11-28), `pnpm --filter @chidock/mobile exec jest <path>` before the code change:

| Tests | Red |
| --- | --- |
| `test/location/binder.test.tsx` | permission read called 2 times (wanted 1); a second reader started a second watch |
| `test/search/PlanScreen.test.tsx` | trip-mode footer was on screen while permission was still pending |
| `test/search/SearchScreen.test.tsx` | "Searching…" was missing; the previous "Union Station" row was still shown |
| `test/home/HomeScreen.test.tsx` | the new unmount and later-fix scene cases passed before the scene split |

Afterward: those suites pass, and `pnpm --filter @chidock/mobile exec jest --no-coverage` is 42 suites / 279 tests. `pnpm typecheck` and `pnpm lint` pass. `scripts/ci/check.sh` was not re-run.

Simulator walkthrough, part 1 (iPhone 18 Pro, iOS 27.0, `xcrun simctl location booted set 41.8781,-87.6298`; screenshots were kept locally under the git-ignored `app/.expo/fe04/`):

| State | How | Compared with | Result |
| --- | --- | --- | --- |
| First launch | Location reset, fresh install, dev API | `00-first-launch.png` | Matches: glass card over the live map, accent app tile, title, tagline, three feature rows with bold leads, "Use my location", text link, caption. The home controls show through above the card. |
| Home with counts | Location granted, dev API | `01-search.png` | Matches: search bar and sliders, "+" (no commutes), glass count pills in `accentText`, a "1" in gray (below the default minimum of 2), the native user dot centered, "9 stations with bikes nearby" / "Within a 5-min walk · updated 40 s ago" with the clock, locate button. |
| Stale | Local API on a snapshot with `fetchedAt` 14 minutes old (`SNAPSHOT_WRITER=file … pnpm job:run`, `APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file … pnpm dev:api`, Metro with `API_BASE_URL=http://localhost:8080`) | `edge-stale-data.png` | Matches: "Data may be outdated" warning banner with the clock tile and refresh action, every count gray, pill "Counts shown in gray" / "Check the dock before you rely on them" without the clock. The banner body wraps to two lines (see Surprises). |
| Unreachable | Metro with `API_BASE_URL=http://localhost:9` | `edge-server-unreachable.png` | Matches: map dimmed, search bar only (no sliders, chips, pill, or markers), "Can't reach ChiDock" card with "Try again". |
| Home without location | `xcrun simctl privacy booted revoke location com.jacobrubin.chidock` | (no design) | Map centered on the Loop with counts; no user dot, summary pill, or locate button. |

Simulator walkthrough, part 2 (for a person; run `pnpm ios` with location reset as in Concrete Steps):

1. Fresh install: tap "Use my location" and confirm the iOS prompt shows the When In Use text; allow it and confirm the map centers on the Loop.
2. Settings app → ChiDock → Location → Never; return to ChiDock, tap "Where to?", and compare Plan a ride with `edge-location-off.png`; tap "Turn on in Settings" (opens iOS Settings).
3. Allow location again; tap "Where to?", type "U" (no request; the API log shows none), then "Union", and compare with `01b-search-suggestions.png`.
4. Choose a place, a saved place, a commute chip, and complete Plan a ride; each opens the results placeholder with the right origin → destination labels, and the search or plan modal is gone (one map underneath).
5. Settings → Add commute → pick two places, name it, Save commute; a chip appears on home.
6. Leave home open for a minute and confirm the "updated" age drops back after the refresh; pan the map to confirm gestures pass through the overlay.

## Interfaces and Dependencies

- Routes: `/` (home in the `(map)` group), `/welcome`, `/search`, `/plan?purpose=ride|commute`; `/results` placeholder for FE-05.
- `src/location/`: `LocationPermission`, `useLocationPermission`, `useCurrentPosition`, `LocationBinder` (mounted once from `app/_layout.tsx`; the hooks only read).
- `src/map/usePublishedScene`: writes `{ markers, routes, dimmed }` for the focused screen and calls `resetScene` on unmount. The camera is not part of that write.
- `src/search/purpose.ts`: `PlanPurpose` (`ride` | `commute`).
- `src/journey/`: `OriginKind`, `JourneyEndpoint`, `JourneyRequest`, `useJourney`.
- `src/map/`: `MapCanvas`, `useMapScene`, `MarkerKind`, `MarkerTone`, `RouteStyle`, `RouteState`, `CameraKind`, `StationCountMarker`, `StationPinMarker`, `DestinationMarker`, `RouteLine`, `LegTimeLabel`.
- `src/home/logic.ts`: `markerTone`, `summaryFor`, `useNearbyStations`.
- `src/search/`: `useDebouncedValue`, `usePlaceSearch`, `matchSavedPlaces`, `PlaceRow`, `SavedPlaceRow` (FE-05 reuses the rows for "Pick another destination").
- Libraries: `react-native-maps` and `expo-location` at the Expo-matched versions.
- Consumers: FE-05 reads `useJourney` and draws with `src/map`; FE-06 uses `useCurrentPosition`'s underlying location APIs at navigation accuracy.

