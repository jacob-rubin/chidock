# FE-06: Trip mode and arrival

- **Depends on:** FE-02 (merged and deployed to dev), FE-05
- **Branch:** `codex/fe-06-trip-mode`
- **Owns:** `mobile/src/app/(map)/{trip,arrived}.tsx`, `mobile/src/screens/trip/**`, `mobile/src/components/trip/**`, `mobile/src/hooks/{map/useTripScene.ts,useTripController.ts}`, `mobile/src/stores/tripStore.ts`, `mobile/src/services/{divvyService.ts,storage/activeTripStorage.ts,trip/**}`, `mobile/src/{utils,types}/trip/**`, `mobile/scripts/simulate-trip.sh`, and their tests; this plan and its row in `docs/exec-plans/frontend/README.md`
- **May also edit:** `mobile/src/services/api/{schema.d.ts,client.ts}` and `mobile/test/services/api/client.test.ts`; `mobile/src/services/appleMapsService.ts` and its test; `mobile/src/app/_layout.tsx`, `mobile/src/hooks/{useLocationTracking.ts,useTripResume.ts}` (resume trips and retain one location watch); `mobile/src/services/locationService.ts` and `mobile/src/stores/locationStore.ts` with their tests (fix times and navigation accuracy, added 2026-12-20); `mobile/test/fixtures/activeTrip.ts`
- **Human steps:** No

## Purpose / Big Picture

After this plan, "Start trip" opens trip mode: one screen that follows the rider through walk, ride, and walk, as the product spec describes and screens `04-trip-walk-to-pickup.png` through `06-arrived-save-trip.png` show (in `docs/design/screens/`).

- The map shows the whole route with the current leg highlighted, finished legs gray, and the user's live position.
- A banner shows the next maneuver ("60 m · Turn right onto Monroe St"); the panel shows "LEG 1 OF 3 · WALK TO PICKUP", the station, its re-checked count, and the current steps with finished ones struck through.
- The trip advances when the rider comes within 30 m of the pickup, the dropoff, and the destination. If the rider leaves for the Divvy app or Apple Maps, the trip catches up when they return.
- "Unlock in Divvy" opens the Divvy/Lyft app; "Navigate", "Navigate by bike" open Apple Maps for the current leg.
- The pickup is re-checked when the trip starts and on every return to the app during the first walk; the dropoff is re-checked when the ride starts and on every return during the ride. A station that fell below the minimum is replaced by the nearest one that meets it, with the route redrawn from the rider's position and a banner ("Dropoff changed … about 1 min more walking"), when that adds 3 minutes of walking or less. A longer detour waits for the rider, who can keep the original station behind a warning.
- Arrival shows "You've arrived" with the elapsed time and the save-as-commute form.
- A trip survives the app being closed by iOS while the rider is in another app.

To see it working: start a trip in the simulator, then run `mobile/scripts/simulate-trip.sh` with the trip's points; the screen moves through all three legs and ends on "You've arrived".

## Progress

- [x] (2026-12-22) Kept "Unlock in Divvy" as the label for retries and shortened the button beside it: red, then green.

- [x] (2026-12-21 00:50Z) Fixed review findings 1–5 and verified trip guidance, launch failures, notice handling and station checks with regression tests.

- [x] (2026-12-21 00:11Z) Verified station marker alignment and count label framing on the iPhone simulator.

- [x] (2026-12-21 00:02Z) Reproduced the ignored destination tap in the simulator and verified the manual start flow through loaded station results.

- [x] (2026-12-20 23:58Z) Moved Chicago filtering, result limits and out-of-area fallback to the API.

- [x] (2026-12-20 23:48Z) Fixed commute selection after blur, limited place suggestions to Chicago and removed the deprecated NativeWind registration.

- [x] (2026-12-20) Created `codex/fe-06-trip-mode` from `main` at 7e11b2b; baseline mobile suite 59 suites / 377 tests passing. FE-02 and FE-05 are still `in progress` (see the Decision Log entry on starting in parallel).
- [ ] Before marking FE-06 `done`: FE-02's dev rollout check plus a direct `/v1/directions` request on dev, and FE-05's simulator walkthrough, screenshot comparisons, Apple Maps handoffs, and commute save.
- [x] (2026-12-20) `ApiClient.directions`: red, then green. The generated schema already had `/v1/directions` and `pathIndex`, so `api:types` was not rerun.
- [x] (2026-12-20) Divvy link: red, then green.
- [x] (2026-12-20) Polyline projection and step tracking (`mobile/src/utils/trip/progress.ts`): red, then green.
- [x] (2026-12-20) Instruction display rules (`maneuverFor`, `displaySteps`, `stepWindow`): red, then green.
- [x] (2026-12-20) Trip reducer (`reduceTrip`): every rule, red, then green.
- [x] (2026-12-20) Re-check and replacement (`recheckStation` with a fake API): red, then green.
- [x] (2026-12-20) Active-trip persistence and resume: red, then green.
- [x] (2026-12-20) Location fix times and navigation accuracy during a trip: red, then green.
- [x] (2026-12-20) Trip screen UI and arrival screen: render tests red, then green.
- [x] (2026-12-20) `simulate-trip.sh`: red, then green, with a fake `xcrun` on `PATH`.
- [ ] Simulator walkthrough (all legs, Divvy and Apple Maps returns, both sides of the 3-minute rule, keeping a station, relaunch mid-ride). Needs a person at the simulator.
- [x] (2026-12-20) `pnpm lint`, `pnpm typecheck`, the mobile suite (70 suites / 484 tests), and `ios:check` (`PASS ios build`) pass; index updated to `in progress`.
- [x] (2026-12-20) Opened draft pull request [#63](https://github.com/jacob-rubin/chidock/pull/63).

## Surprises & Discoveries

- A pending pickup request blocked the next trip’s first check and could update the same station on that trip. A deferred response reproduced both problems.

A blur before a press removed the result row. A frozen install also restored the deprecated ImageBackground registration even though the original local install lacked it.

- The simulator steps assumed file-backed snapshots (`SNAPSHOT_WRITER=file`, `SNAPSHOT_STORE=file`). EP-16 replaced them with a local PostGIS database, so Concrete Steps now use `pnpm db:up` and an SQL update to empty a dock.
- The location store kept only the latest position, so a cached iOS fix looked the same as a live one. Trip mode would have advanced on a stale position after a relaunch. The location service now reports each fix's timestamp.
- Projecting a rider standing exactly on a corner tied between two segments and picked the earlier one, which kept the finished instruction current. Ties now go to the later segment.
- Jest's watchman integration cannot write its state file inside the Codex sandbox; `jest --watchman=false` runs the same suite.

## Decision Log

- Decision: Scope requests to a unique in-memory trip session and retain the last fresh guidance position only for that session. Rationale: responses and progress must never carry into the next trip. Date: 2026-12-21.
- Decision: Keep recording handoffs before iOS can suspend the app and undo the handoff if the launch fails. Treat a stale nearby list as a failed replacement lookup. Rationale: a failed launch cannot confirm an unlock, and outdated availability cannot justify switching stations. Date: 2026-12-21.

- Decision: Preserve the native layout frames for station pins and labeled commute origins and reserve space for count pills in the results camera. Rationale: React Native flattened the layout view, shifting the station icons east by the space reserved for a count. Date: 2026-12-21.

- Decision: Keep the selected destination in local Search state and show Plan when the device has no position. Rationale: Permission can precede a usable fix, and the rider can supply a start immediately. Date: 2026-12-21.

- Decision: At the owner’s request, extend this branch to mobile search, API place filtering and providers, generated contracts and a pnpm patch for react-native-css-interop 0.2.7. Rationale: Keep the selection target through blur, let the API alone own the Chicago bounds and five-result limit so future changes require only a server release, and remove the unused registration on every install. Date: 2026-12-20.

- Decision: Trip logic is a pure reducer `reduceTrip(trip, event) → { trip, effects }`; a controller hook performs effects (API re-checks, persistence, navigation) and feeds results back as events. Rationale: every rule in the spec (30 m advance, handoff returns, re-checks, replacements) can be tested without a device, location services, or timers. Date: 2026-11-26.
- Decision: On any position (live update or return to the app), the trip advances to the furthest checkpoint within 30 m: the pickup ends leg 1, the dropoff ends leg 2, and the destination ends leg 3. Rationale: the spec's 30 m rule, extended so a rider who returns from Apple Maps already past a station is not stuck on an old leg. Date: 2026-11-26.
- Decision: Returning to the app after pressing "Unlock in Divvy" during the first walk starts the ride leg, even without a position within 30 m. Rationale: design screen 4b ("Back from the Divvy app — ride starts"); unlocking is the strongest signal that the ride began. Date: 2026-11-26.
- Decision: The pickup is re-checked at trip start and on each return during the first walk, and replaced when it falls below the minimum, mirroring the spec's dropoff rule. Rationale: the design shows "8 bikes · re-checked just now" on the walk leg; the spec does not say what to do when the pickup empties, and the dropoff rule is the natural model. Date: 2026-11-26.
- Decision: A replacement station is the nearest that meets the minimum: for the pickup, nearest to the rider's position; for the dropoff, nearest to the destination (`/v1/stations/nearby` with `limit: 2`, skipping the current station). The new legs come from `/v1/directions` starting at the rider's position (or the old leg's start if the position is unknown). If no station qualifies or a call fails, the trip keeps its station; a failure is retried on the next return. Rationale: the spec's re-check rule plus FE-02's endpoint. Date: 2026-11-26.
- Decision: The current step is the last step whose `pathIndex` is at or before the rider's projected segment on the leg polyline; the maneuver arrow comes from the instruction text (turn right, turn left, otherwise straight). Rationale: Apple Maps Server API steps have no maneuver type; FE-02 added `pathIndex`. Date: 2026-11-26.
- Decision: The active trip is saved on the device under `chidock.activeTrip.v1` after every change and deleted when the trip ends; at launch, a saved trip less than 3 hours old that has not arrived reopens trip mode. Rationale: iOS may close the app while the rider is in Apple Maps or the Divvy app; the spec requires advancing "when they return". The data never leaves the phone. Date: 2026-11-26.
- Decision: The panel shows a window of three step rows: the previous step (struck through), the current step (bold, with its arrow), and the next. Steps with empty instructions (Apple's zero-length first step) are hidden. Rationale: matches screens 4, 4c, and 4e. Date: 2026-11-26.
- Decision: No in-app voice guidance, rerouting off the planned path, background location, or Live Activity. Rationale: out of scope for v1 in `docs/PRODUCT_SPEC.md`. Date: 2026-11-26.
- Decision: Follow FE-09's file-type architecture and single location subscription. Pure trip rules live in `utils/trip`, shared state in `stores/tripStore.ts`, I/O in services, and coordination in screen and map hooks. The trip controller reads the root location store instead of starting another watch. Rationale: keep trip mode consistent with the app's established ownership boundaries. Date: 2026-12-18.
- Decision: Start FE-06 while FE-02's dev rollout check and FE-05's simulator checks are still open, and require both before FE-06 is `done`. Rationale: the owner chose to work in parallel, as FE-04 and FE-05 did; development uses the local API. Date: 2026-12-20.
- Decision: "Unlock in Divvy" stays available at the pickup after the ride leg starts, until a fresh position puts the rider more than 60 m from the pickup. Returning from Divvy is taken as a successful unlock (no confirmation question), and the button then reads "Try unlocking again". Rationale: the 30 m rule would otherwise remove the unlock button as the rider reaches the bikes, and the Divvy link reports nothing back, so a cancelled scan needs a retry. Date: 2026-12-20.
- Decision: A replacement station is applied automatically only when it adds 180 seconds of walking or less; above that the banner asks "Switch pickup?" or "Switch dropoff?" with "Switch" and "Keep this dock" / "Keep this station". For a pickup, the extra walk is the new walk minus the walk still left to the old pickup from the rider's position; for a dropoff, the new last walk minus the old one. Rationale: the nearby search has no distance limit, and time already walked is not part of the detour the rider faces. This replaces the automatic switch in the 2026-11-26 replacement decision. Date: 2026-12-20.
- Decision: A rider can keep a station below the minimum, even at zero. Declining a switch, or dismissing "no other station", keeps it; background rechecks then update the counts without switching or asking, and a warning with "Recheck" stays up. A manual recheck can propose a switch again. Rationale: the rider may expect a dock to open or know the area better. Date: 2026-12-20.
- Decision: Without live location, trip mode pauses: only fixes at most 30 s old move the trip, the current steps and Apple Maps buttons stay, and progress resumes with the next fresh fix. No manual "I've docked" controls. While a trip is active the app's one watch runs at `BestForNavigation` every 5 m. Rationale: the owner asked for the simplest fallback; a 25 m balanced watch is too coarse for a 30 m arrival rule. This edits `locationService.ts` and `locationStore.ts` at the owner's request. Date: 2026-12-20.
- Decision: A failed or stale station check keeps the route, shows "couldn't recheck" or "data may be outdated" beside the count, and raises a warning with "Recheck"; it retries on the next return. "Welcome back — you're riding" appears only after a fresh, successful dropoff check. Rationale: the product spec's retry and stale-data rules; the app never claims a recheck it did not get. Date: 2026-12-20.
- Decision: Notices are `RidingConfirmed`, `StationChanged` (with the mode), `ReplacementProposed`, and `NoReplacement`; check state is one `StationCheck` per station (`ok`, `low`, `stale`, `failed`, with the time of the last good answer). Rationale: one shape covers both stations and the new ask and keep rules. Date: 2026-12-20.
- Decision: A relaunched trip restores the journey request (so "Save trip" works and a saved commute is not saved twice) and counts as a return to the app, so a Divvy handoff interrupted by iOS still starts the ride and rechecks the dropoff. Rationale: iOS often closes the app while the rider is in Divvy or Apple Maps. Date: 2026-12-20.
- Decision: The trip and arrival maps use the existing pins, destination marker, and `RouteState.Completed` lines instead of the design's stop rings and arrival check marker, and ending a trip uses `router.dismissTo('/')` as Results does. Rationale: `components/map` and `MarkerKind` belong to FE-04; the shapes can follow there without changing trip logic. Date: 2026-12-20.


- Decision: Patch `react-native-maps` so a custom marker's center stays on its coordinate while the map zooms. Rationale: the owner saw the start and end markers slide off the route. Apple Maps was moving each marker's center to keep its bottom fixed, including while a pinch made the view's frame unreliable. The patch is outside this plan's paths; the owner asked for it on this branch. Date: 2026-12-20.
- Decision: Give the `(map)` screen an explicit `presentation: 'card'`. Rationale: without it, expo-router groups the base map with the `welcome` transparent modal above it and treats the map as a modal, printing a dev warning. The edit is inside this plan's `_layout.tsx` May-also-edit list; the owner asked for it on this branch. Date: 2026-12-20.
- Decision: Choosing a search or plan result calls `router.dismissTo('/results')`, and those sheets slide up instead of fading. Rationale: the faded modal stayed over the map, so tapping a result looked like it did nothing. Date: 2026-12-20.
- Decision: The unlock button always reads "Unlock in Divvy", including after a return from Divvy, and the ride's "Navigate by bike" reads "Navigate" while the unlock button is beside it. Rationale: the owner asked for one label; "Try unlocking again" wrapped to four lines, and the longer navigate label leaves too little width for either unlock label. This replaces the retry label in the 2026-12-20 unlock decision. Date: 2026-12-22.

## Outcomes & Retrospective

The 2026-12-21 review fixes preserve the current route on stale data, isolate successive trips, surface launch errors, remove outdated notices and pause guidance on location loss. Device walkthroughs remain separate from automated checks.

The commute regression now saves the chosen origin. Search uses approximate Chicago-area bounds including Evanston and O’Hare. The iOS simulator now reaches results after a destination tap without a position and a manual start selection.

(2026-12-20) Trip mode and arrival are built and covered by 107 new automated tests (mobile suite 70 suites / 484 tests). "Start trip" follows the rider through all three legs with turn guidance, Divvy and Apple Maps handoffs, rechecks with the 3-minute rule and keep option, resume after relaunch, and the arrival save form. Lint, typecheck, tests, and `ios:check` pass. Still open: the simulator walkthrough and screenshot comparisons, and the FE-02 and FE-05 checks this plan waits on. The change is JavaScript only and needs no new native build beyond the existing dev client.

## Context and Orientation

Inside `mobile/src`, earlier plans provide:

- FE-01: the `api` client from `services/api/client.ts` (`station(id, { mode, min })` returns `{ station, snapshot }` where `station.meetsThreshold` says whether it is usable and at or above `min`; `nearbyStations`; `trip`), `ApiFailure`, regenerable types (`pnpm --filter @chidock/mobile run api:types`).
- FE-03: `useSettings` (`minBikes`, `minDocks`); `addCommute`.
- FE-04: `useJourney` (`request` and `selectedTrip` together); `useLocationPermission`; `useCurrentPosition`; `stores/mapStore.ts`; `components/map/` (`RouteLine` with `RouteState.Active` / `Upcoming` / `Completed`, `StationPinMarker`, `DestinationMarker`, `LegTimeLabel`); `types/mapTypes.ts` camera and scene kinds.
- FE-05: `selectedTrip` (`{ trip, minBikes, minDocks, plannedAt }` for an `ok` trip with legs walk, ride, walk) and the journey request; `openAppleMaps` and `TravelMode`; `components/commute/SaveCommuteForm.tsx`; "Start trip" pushes `/trip` (a placeholder).
- FE-00: `Panel`, `Banner` (`BannerTone.Riding`, `Dropoff`), `Button`, `AppText`, `Icon` (`turnRight`, `turnLeft`, `straight`, `checkCircle`, `pin`, `dock`, `unlock`, `locate`, `star`, `check`), `formatDistance`, `formatMinutes`, `formatClock`, `formatAge`, `haversineMeters` from `@chidock/shared/mobile`.

**API from FE-02.** `GET /v1/directions?from=&to=&mode=walk|ride` returns `{ leg: TripLeg }`, and every step in every leg has `pathIndex`, the index in the leg's `polyline` where that step starts. It must be deployed to dev before this plan's simulator checks against dev; local checks can use the local API.

**Divvy.** `docs/DIVVY_API.md` records Divvy's iOS rental link `https://chi.lft.to/lastmile_qr_scan`, a universal link that opens the Lyft/Divvy app's unlock scanner (or a web page when the app is not installed, as in the simulator).

**Design copy** (exact unless the Decision Log says otherwise):

- Panel overline: "LEG 1 OF 3 · WALK TO PICKUP", "LEG 2 OF 3 · RIDE TO DROPOFF", "LEG 2 OF 3 · RIDE TO NEW DROPOFF" (in `dropoffText`), "LEG 3 OF 3 · WALK TO WORK" (the destination label, uppercased).
- Subtitles: "8 bikes · re-checked just now · 1 min away"; "6 open docks · re-checked 4 min ago · arrive 8:44 AM"; "180 m · 2 min · arrive 8:46 AM".
- Buttons: "Unlock in Divvy" and "Navigate" (walk to pickup, and the ride while still near the pickup); "Navigate by bike" and "Save trip" (rest of the ride); "Navigate" and "Save trip" (last walk).
- Notices: "Welcome back — you're riding" / "Your dock is still free: Wells St & Hubbard St has 6 open docks, checked just now." / "OK"; "Dropoff changed" / "Wells St & Hubbard St filled up. New dropoff: Franklin St & Illinois St, 4 open docks, about 1 min more walking." / "Got it".
- Dock banner: "Dock your bike" / "Ride done · 9 min, 2.4 km"; first row of leg 3: "Dock at Wells St & Hubbard St" with "6 open".
- Arrival: "You've arrived", "15 min · 2.8 km · arrived 8:47 AM", then the FE-05 save form ("Save commute", "Not now").

## Plan of Work

Decision Log entries dated 2026-12-20 replace the replacement, notice, handoff, and location details below where they differ.

**API and handoff additions.** Run `api:types` against the updated `docs/api/openapi.json`. Add `directions(q: { from: LatLng; to: LatLng; mode: LegKind }): Promise<TripLeg>` to `ApiClient` (same header, timeout, and error mapping). Add `services/divvyService.ts`: `DIVVY_UNLOCK_URL = 'https://chi.lft.to/lastmile_qr_scan'` and `openDivvy()`. Pass direction requests to `openAppleMaps`; URL construction stays private to `appleMapsService.ts`.

**Progress** (`utils/trip/progress.ts`), all pure:

- `cumulativeMeters(polyline): number[]` (haversine between consecutive points; first entry 0).
- `projectOnPolyline(position, polyline): { segmentIndex: number; alongMeters: number; offRouteMeters: number }`: nearest point over all segments using a local flat projection (metres per degree of latitude 111,320; of longitude 111,320 × cos(latitude)); a single-point polyline projects onto that point.
- `currentStepIndex(steps, segmentIndex): number`: the last index whose `pathIndex` is at most `segmentIndex` (0 when none).
- `distanceToNextStep(leg, cumulative, stepIndex, alongMeters): number`: distance from `alongMeters` to the next step's start, or to the leg's end for the last step, never negative.
- `remainingSeconds(leg, alongMeters, legLength): number`: `durationSeconds × max(0, 1 − along / length)`.

**Steps for display** (`utils/trip/steps.ts`; shared trip declarations in `types/trip/`):

- `maneuverFor(instruction): ManeuverKind`: `Right` when it matches "turn right", "slight right", "sharp right", "bear right", or "keep right" (case-insensitive); `Left` for the left equivalents; otherwise `Straight`. A `components/trip/` lookup maps the enum to `IconName`, keeping UI imports out of utilities.
- `displaySteps(leg, phase, names: { pickup; dropoff; destination }, dropoffDocks)`: drops empty instructions; rewrites "The destination is on your left/right" (and "Your destination is on the …") to "Station is on your …" (walk to pickup), "Dock is on your …" (ride), or "<destination> is on your …" (last walk), with the `pin`, `dock`, or `pin` icon; when the leg has no such arrival step, appends "Arrive at <pickup>" / "Dock at <dropoff>" / "Arrive at <destination>"; for the last walk, prepends the row "Dock at <dropoff>" with "<docks> open" as its right-hand text.
- `stepWindow(rows, currentIndex)`: rows from `max(0, currentIndex − 1)`, three at most, each marked `Done`, `Current`, or `Next` (string enum `StepRowState`).

**Reducer** (`utils/trip/tripMachine.ts`).

- Enums: `TripPhase { WalkToPickup = 'walk_to_pickup', Ride = 'ride', WalkToDestination = 'walk_to_destination', Arrived = 'arrived' }`; `HandoffTarget { Divvy = 'divvy', AppleMaps = 'apple_maps' }`; `NoticeKind { RidingConfirmed = 'riding_confirmed', PickupChanged = 'pickup_changed', DropoffChanged = 'dropoff_changed', NoReplacement = 'no_replacement' }`; `TripEventType` and `TripEffectKind { RecheckPickup = 'recheck_pickup', RecheckDropoff = 'recheck_dropoff', Persist = 'persist', Arrived = 'arrived', Ended = 'ended' }`.
- `ActiveTrip`: `version: 1`, `request`, `minBikes`, `minDocks`, `pickup` and `dropoff` (`Station`), `legs` (three `TripLeg`s), `phase`, `startedAt`, `arrivedAt`, `pendingHandoff`, `awaitingRideConfirmation`, `pickupCheckedAt`, `dropoffCheckedAt`, `pickupReplaced`, `dropoffReplaced`, `lastPosition` (in memory only; not persisted), `notice`.
- `startTrip(selected: SelectedTrip, now): { trip; effects }`: phase `WalkToPickup`; effects `RecheckPickup` and `Persist`.
- `reduceTrip(trip, event)` rules:
  1. **Position** (`PositionUpdated { position, at }`): store it; advance to the furthest checkpoint within `ARRIVAL_RADIUS_METERS = 30` at or beyond the current phase.
  2. **Handoff** (`HandoffOpened { target }`): set `pendingHandoff`; `Persist`.
  3. **Return** (`Foregrounded { position | null, at }`): if `pendingHandoff` is `Divvy` and the phase is `WalkToPickup`, enter `Ride` and set `awaitingRideConfirmation`; then apply rule 1 with the position; clear `pendingHandoff`; then add `RecheckPickup` during `WalkToPickup` or `RecheckDropoff` during `Ride`.
  4. **Entering Ride** by any rule adds `RecheckDropoff` (once per entry). **Entering Arrived** sets `arrivedAt` and adds `Arrived`.
  5. **Checked** (`StationChecked { mode, station, at }`): replace the station's counts and its `checkedAt`; if it is the dropoff and `awaitingRideConfirmation`, show `RidingConfirmed` and clear the flag.
  6. **Replaced** (`StationReplaced { mode, station, legs, at }`): for the pickup, replace `legs[0]` (walk from the rider to the new pickup) and `legs[1]` (ride to the dropoff); for the dropoff, replace `legs[1]` (ride from the rider to the new dropoff) and `legs[2]` (walk to the destination). Set the replaced flag and a `PickupChanged` or `DropoffChanged` notice with the old name, new name, count, and the extra walking minutes (new walking leg duration minus the old one, rounded to whole minutes, at least 0). Clears `awaitingRideConfirmation`.
  7. **No replacement** (`NoReplacement { mode, station, at }`): update the counts and show `NoReplacement`.
  8. `NoticeDismissed` clears the notice. `Ended` returns effect `Ended`.
  9. Every change adds `Persist`.

Notice copy (`noticeCopy(notice, trip)`):

| Notice | Title | Body |
| --- | --- | --- |
| `RidingConfirmed` | Welcome back — you're riding | Your dock is still free: <dropoff> has <n> open docks, checked just now. |
| `DropoffChanged` | Dropoff changed | <old> filled up. New dropoff: <new>, <n> open docks, about <m> min more walking. (When m is 0: "about the same walking.") |
| `PickupChanged` | Pickup changed | <old> ran low on bikes. New pickup: <new>, <n> bikes, <walk> min walk. |
| `NoReplacement` | Few docks left / Few bikes left | <station> has <n> open docks / bikes, and no other station nearby has <min> or more. |

**Effects** (`services/trip/tripEffects.ts`). `runEffect(effect, trip, deps: { api; position: LatLng | null; save; navigate })` returns the events to dispatch. `RecheckDropoff`: `api.station(dropoff.id, { mode: Dropoff, min: minDocks })`; `meetsThreshold` true → `StationChecked`; false or 404 → `api.nearbyStations({ at: destination, mode: Dropoff, min: minDocks, limit: 2 })`, first station that is not the current one; found → two `directions` calls (ride from `position ?? legs[1].from` to it; walk from it to the destination) → `StationReplaced`; none → `NoReplacement`. `RecheckPickup` mirrors it with the pickup, `minBikes`, the nearby search around the position, a walk to the new pickup, and a ride to the dropoff. Any other failure returns no events. At most one re-check per station is in flight; a result that arrives after the phase moved on is dropped. `Persist` saves; `Arrived` navigates to `/arrived`; `Ended` deletes the saved trip, clears the journey and the current trip's map scene, and goes home.

**Persistence** (`services/storage/activeTripStorage.ts`). `saveActiveTrip(trip)`, `loadActiveTrip(now)` (Zod-validated; returns `null` for invalid data, arrived trips, or trips older than 3 hours, deleting them), `clearActiveTrip()`. `app/_layout.tsx` calls `loadActiveTrip` after launch and opens `/trip` when one exists.

**Controller** (`hooks/useTripController.ts`, with `stores/tripStore.ts`). Holds the `ActiveTrip` in a Zustand store; dispatches events through `reduceTrip` and runs effects. It consumes the root location store's position and foreground revisions and dispatches `Foregrounded` on return. `useLocationTracking` remains the only position watcher; if trip mode needs `Accuracy.BestForNavigation` and a 5 m distance interval, the root hook changes that one watch while a trip is active. It never logs positions.

**Trip screen** (`app/(map)/trip.tsx` re-exports `screens/trip/TripScreen.tsx`; visual pieces live in `components/trip/`).

- **Top banner**, one of: the notice (`Banner`: `Riding` tone with the bike icon and "OK" for `RidingConfirmed`; `Dropoff` tone with the `refresh` icon and "Got it" for changes; `Warning` tone for `NoReplacement`); the dock banner during `WalkToDestination` while within 30 m of the dropoff (a `dropoff` tile with the `dock` icon, "Dock your bike", "Ride done · <ride min> min, <ride distance>"); otherwise the maneuver banner (50-point `accent` tile with the icon for `maneuverFor`, `formatDistance(distanceToNextStep)` in `Maneuver` style, the current instruction in 16 / 600).
- **Panel:** a three-segment progress bar (segment widths proportional to leg durations, 4 high, 4-point gaps, `accent` fill for done and current progress, `fillControl` track); the overline; the name in `SheetTitle`; the subtitle; a close button that asks "End this trip?" with "End trip" (destructive, effect `Ended`) and "Keep going"; the step window (`checkCircle` and strike-through for `Done` rows in `textTertiary`; bold for `Current`; distances right-aligned); and two buttons by phase (Decision Log copy). "Unlock in Divvy" dispatches `HandoffOpened(Divvy)` then opens the Divvy link. "Navigate" dispatches `HandoffOpened(AppleMaps)` and opens walking directions to the pickup or destination; "Navigate by bike" opens cycling directions to the dropoff. "Save trip" opens `/save-commute`; when the journey already has a `commuteId` it reads "Saved", with a filled star, and is disabled.
- **Map scene:** `hooks/map/useTripScene.ts` publishes each leg as a `RouteLine` (finished legs `Completed`, current `Active`, later `Upcoming`), pickup and dropoff stop rings, the destination marker, and a camera centered on the rider's position with a 600 m span, updated at most every 2 seconds.

**Arrival** (`app/(map)/arrived.tsx` re-exports `screens/trip/ArrivalScreen.tsx`). Map: the whole route in `accentText` at 55% opacity and an `accent` check marker at the destination. Panel: a 52-point `accent` circle with `check`, "You've arrived", "<formatMinutes(arrivedAt − startedAt)> · <total distance> · arrived <clock>"; when the journey has no `commuteId`, a `Card` with `SaveCommuteForm` (saving or "Not now" ends the trip and goes home); otherwise a Primary "Done" that ends the trip.

**Simulation script** (`mobile/scripts/simulate-trip.sh`). Takes two or more `lat,lng` waypoints as arguments and runs `xcrun simctl location booted start --speed=<m/s>` with them; the speed comes from `SIMULATE_SPEED` (default 6 m/s, about cycling speed). It prints nothing but errors and never writes waypoints to a file. `xcrun simctl location booted clear` stops it.

**Red-green increments.** Every rule in the reducer list has a test in `mobile/test/utils/trip/tripMachine.test.ts` written first against a stub reducer that returns the input trip and no effects, failing on assertions. Progress, steps, effects (with a fake API whose station, nearby, and directions calls return canned data and record calls), notice copy, persistence (AsyncStorage mock; 3-hour expiry with a fixed clock), and the UI (render tests for each phase's overline, subtitle, buttons, and banners; pressing "Unlock in Divvy" dispatches the handoff and opens the link) follow the same pattern. Fixtures use public station names and the Loop / Navy Pier coordinates.

## Concrete Steps

```sh
git switch main && git pull --ff-only && git switch -c codex/fe-06-trip-mode
pnpm --filter @chidock/mobile run api:types
pnpm --filter @chidock/mobile test             # red, then green per increment
pnpm lint && pnpm typecheck && pnpm test
pnpm --filter @chidock/mobile run ios:check    # outside the sandbox
```

Simulator walkthrough against the local API (fake maps provider, so legs are straight lines; Docker Desktop running; outside the sandbox):

```sh
pnpm db:up
pnpm job:run                                     # one refresh into local PostGIS
APP_CHECK_ENFORCED=false pnpm dev:api
xcrun simctl location booted set 41.8781,-87.6298
API_BASE_URL=http://localhost:8080 pnpm mobile   # with the development build installed
# In the app: search "Navy Pier", See route, Start trip. Read the pickup and dropoff
# positions from the local API's /v1/trip response in a terminal (not committed), then:
bash mobile/scripts/simulate-trip.sh <origin> <pickup> <dropoff> <destination>
```

For a dropoff replacement, after the ride starts run `pnpm db:psql` and `UPDATE snapshots SET docks = 0 WHERE station_id = '<dropoff id>';`, then background and reopen the app. To see the ask and keep path, pick a dropoff whose nearest alternative adds more than 3 minutes of walking, or reduce several nearby stations the same way. `pnpm job:run` restores real counts.

## Validation and Acceptance

1. `pnpm lint`, `pnpm typecheck`, `pnpm test` pass; red evidence for every reducer rule is recorded.
2. `ios:check` prints `PASS ios build`.
3. Simulated walkthrough: the overline moves from "LEG 1 OF 3 · WALK TO PICKUP" to "LEG 2 OF 3 · RIDE TO DROPOFF" within 30 m of the pickup, the dock banner appears at the dropoff, "LEG 3 OF 3 · WALK TO NAVY PIER" follows, and "You've arrived" appears within 30 m of the destination. Screenshots compared with `04-trip-walk-to-pickup.png`, `04c-riding.png`, `04d-at-the-dock.png`, `04e-last-walk.png`, and `06-arrived-save-trip.png`.
4. Handoffs: "Unlock in Divvy" opens the Divvy link (Safari in the simulator); returning shows "Welcome back — you're riding" with the dropoff's dock count (`04b-back-from-divvy.png`). "Navigate by bike" opens Apple Maps in cycling mode; returning while still mid-ride keeps the ride leg and re-checks the dropoff.
   Near the pickup the buttons still read "Unlock in Divvy" and "Navigate", each on one line at the default text size on a 402-point-wide iPhone; once the rider is more than 60 m away they become "Navigate by bike" and "Save trip".
5. Replacement: with the dropoff's docks set to 0, returning to the app shows "Dropoff changed" with the new station, the overline "RIDE TO NEW DROPOFF", and a redrawn route (`05-dropoff-rerouted.png`).
6. Resume: during the ride, `xcrun simctl terminate booted com.jacobrubin.chidock` and relaunch; trip mode reopens on the ride leg.
7. "End trip" returns home and the trip does not resume at the next launch.
8. Longer detour: with a replacement that adds more than 3 minutes, returning shows "Switch dropoff?"; "Keep this dock" leaves a "No open docks at your dropoff" warning with "Recheck", and later returns do not ask again until "Recheck" is pressed.
9. Location: turning location off mid-trip keeps the current steps and Navigate button; turning it back on resumes progress at the next fresh fix.

## Idempotence and Recovery

All steps repeat safely. A stuck saved trip is removed by ending it, waiting 3 hours, or deleting the app. Stop a running location simulation with `xcrun simctl location booted clear`. Restore the snapshot file by rerunning `SNAPSHOT_WRITER=file pnpm job:run`.

## Artifacts and Notes

Unlock button (2026-12-22). Before the change, `jest --watchman=false test/screens/trip/TripScreen.test.tsx` failed because the ride leg had no "Navigate" button beside the unlock button. Afterward all 532 mobile tests, mobile type checking and lint passed. A throwaway SwiftUI app with the same button styles on the iPhone 17 simulator showed "Unlock in Divvy" wrapping beside "Navigate by bike" and fitting on one line beside "Navigate" at the 357-point panel width. It still takes two lines at a 330-point width (375-point phones) or at the largest text size. The full app was not run.

Review follow-up (2026-12-21). Before each fix, `pnpm --filter @chidock/mobile test --watchman=false --runInBand stationRecheck TripScreen tripMachine divvyService` reproduced stale reroutes, a skipped pickup check, retained failed handoffs, outdated notices and reset turn guidance. All 63 focused tests passed after the fixes. `pnpm lint`, `pnpm typecheck` and `pnpm test` passed (501 mobile tests, 985 workspace tests).

Marker tests initially found missing native frame protection and the results test exposed insufficient camera padding. All 491 mobile tests, mobile type checking and lint passed after the fix. Simulator checks confirmed station alignment and visible counts. Nearby markers and walking time labels can still overlap at overview scale.

The SearchScreen regression failed because the To field never appeared with permission granted and no fix. After the change, all 489 mobile tests, mobile type checking and repository lint passed.

Search follow-up (2026-12-20). Before the fixes, PlanScreen lost the suggestion after blur, usePlaceSearch exposed stale and distant matches, and provider tests received eight results. Afterward, pnpm --filter @chidock/mobile test --watchman=false --maxWorkers=4 passed 488 tests, API passed 258 and shared passed 125. pnpm lint, pnpm typecheck and all 20 Expo Doctor checks passed. The mobile hook initially truncated the server response and changed an out-of-area bias. Tests now verify it preserves the response and the API uses the Loop before caching. The installed CSS interop runtime no longer references ImageBackground.

Reducer test names to include (one per rule): "advances to Ride within 30 m of the pickup", "skips to WalkToDestination when the first position after a return is at the dropoff", "starts the ride on return from Divvy", "re-checks the dropoff once when the ride starts", "re-checks the pickup on return during the first walk", "confirms riding after the dropoff check", "replaces the dropoff and redraws legs 2 and 3", "replaces the pickup and redraws legs 1 and 2", "keeps the station when no replacement exists", "arrives within 30 m of the destination", "persists after every change".

Record screenshots, the simulated walkthrough timings, and any instruction phrasings from Apple Maps that `maneuverFor` or `displaySteps` did not handle (do not record coordinates).

Red-green evidence (2026-12-20, `pnpm exec jest --watchman=false <test file>` in `mobile/`; each test was written first against a stub that returned empty or trivial values):

- API directions + Divvy link: 2 failed (empty Divvy URL; directions not implemented); all passing after the implementation.
- Route progress (projection, remaining time): 8 of 8 failed against stub; all passing after the implementation.
- Step rows (maneuvers, arrival rewrite, window): 14 of 14 failed against stub; all passing after the implementation.
- Trip reducer (every rule): 25 of 26 failed against stub; the walk-only start test passed because the stub returns null; all passing after the implementation.
- Trip copy (overline, check phrase, notices, warning): 8 of 8 failed against stub; all passing after the implementation.
- Station recheck service (fake API): 10 of 10 failed against stub; all passing after the implementation.
- Active trip storage: 6 of 8 failed against stub after strengthening two tests that passed vacuously; "nothing saved" and "failed write" describe no-op behavior; all passing after the implementation.
- Location fix times and navigation accuracy during a trip: 3 of 3 new tests failed; all passing after the implementation.
- Trip and arrival screens, controller, scene, resume: 22 of 23 failed against the "coming soon" placeholder and stubs; "nothing saved stays home" describes the stub's no-op; all passing after the implementation.
- simulate-trip.sh (fake xcrun on PATH): 4 of 4 failed against a stub script that exits 0; all passing after the implementation.

Final checks (2026-12-20): `pnpm lint` and `pnpm typecheck` pass; the mobile suite passes with 70 suites / 484 tests (baseline 59 / 377); `pnpm --filter @chidock/mobile run ios:check` prints `PASS ios build`.

## Interfaces and Dependencies

- Routes: `/trip`, `/arrived`.
- `mobile/src/utils/trip/tripMachine.ts`: `TripPhase`, `HandoffTarget`, `NoticeKind`, `TripEventType`, `TripEffectKind`, `ActiveTrip`, `ARRIVAL_RADIUS_METERS`, `startTrip`, `reduceTrip`, `noticeCopy`.
- `mobile/src/utils/trip/progress.ts`: `cumulativeMeters`, `projectOnPolyline`, `currentStepIndex`, `distanceToNextStep`, `remainingSeconds`.
- `mobile/src/utils/trip/steps.ts`: `maneuverFor`, `displaySteps`, `stepWindow`, `StepRowState`.
- `mobile/src/services/trip/tripEffects.ts`: `runEffect`. `mobile/src/services/storage/activeTripStorage.ts`: `saveActiveTrip`, `loadActiveTrip`, `clearActiveTrip` (key `chidock.activeTrip.v1`). `mobile/src/hooks/useTripController.ts` and `mobile/src/stores/tripStore.ts`.
- `mobile/src/services/divvyService.ts`: `DIVVY_UNLOCK_URL`, `openDivvy`. `ApiClient.directions`.
- `mobile/scripts/simulate-trip.sh`.
- API: `GET /v1/directions` and `steps[].pathIndex` from FE-02; `GET /v1/stations/{id}` and `/v1/stations/nearby`.
- No new libraries.

