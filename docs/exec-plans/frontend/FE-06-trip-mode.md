# FE-06: Trip mode and arrival

- **Depends on:** FE-02 (merged and deployed to dev), FE-05
- **Branch:** `codex/fe-06-trip-mode`
- **Owns:** `mobile/src/app/(map)/{trip,arrived}.tsx`, `mobile/src/screens/trip/**`, `mobile/src/components/trip/**`, `mobile/src/hooks/{map/useTripScene.ts,useTripController.ts}`, `mobile/src/stores/tripStore.ts`, `mobile/src/services/{divvyService.ts,storage/activeTripStorage.ts,trip/**}`, `mobile/src/{utils,types}/trip/**`, `mobile/scripts/simulate-trip.sh`, and their tests; this plan and its row in `docs/exec-plans/frontend/README.md`
- **May also edit:** `mobile/src/services/api/{schema.d.ts,client.ts}` and `mobile/test/services/api/client.test.ts`; `mobile/src/services/appleMapsService.ts` and its test; `mobile/src/app/_layout.tsx` and `mobile/src/hooks/useLocationTracking.ts` (resume trips and retain one location watch)
- **Human steps:** No

## Purpose / Big Picture

After this plan, "Start trip" opens trip mode: one screen that follows the rider through walk, ride, and walk, as the product spec describes and screens `04-trip-walk-to-pickup.png` through `06-arrived-save-trip.png` show (in `docs/design/screens/`).

- The map shows the whole route with the current leg highlighted, finished legs gray, and the user's live position.
- A banner shows the next maneuver ("60 m · Turn right onto Monroe St"); the panel shows "LEG 1 OF 3 · WALK TO PICKUP", the station, its re-checked count, and the current steps with finished ones struck through.
- The trip advances when the rider comes within 30 m of the pickup, the dropoff, and the destination. If the rider leaves for the Divvy app or Apple Maps, the trip catches up when they return.
- "Unlock in Divvy" opens the Divvy/Lyft app; "Navigate", "Navigate by bike" open Apple Maps for the current leg.
- The pickup is re-checked when the trip starts and on every return to the app during the first walk; the dropoff is re-checked when the ride starts and on every return during the ride. A station that fell below the minimum is replaced by the nearest one that meets it, with the route redrawn from the rider's position and a banner ("Dropoff changed … about 1 min more walking").
- Arrival shows "You've arrived" with the elapsed time and the save-as-commute form.
- A trip survives the app being closed by iOS while the rider is in another app.

To see it working: start a trip in the simulator, then run `mobile/scripts/simulate-trip.sh` with the trip's points; the screen moves through all three legs and ends on "You've arrived".

## Progress

- [ ] Confirm FE-02 is `done` (and dev serves `/v1/directions`) and FE-05 is `done`; create `codex/fe-06-trip-mode` from an up-to-date `main`; `pnpm test` passes (baseline).
- [ ] Regenerate API types; `ApiClient.directions`: red, then green.
- [ ] Divvy link: red, then green.
- [ ] Polyline projection and step tracking (`mobile/src/utils/trip/progress.ts`): red, then green.
- [ ] Instruction display rules (`maneuverFor`, `displaySteps`): red, then green.
- [ ] Trip reducer (`reduceTrip`): every rule in Plan of Work, red, then green.
- [ ] Re-check and replacement effects (`runEffect` with a fake API): red, then green.
- [ ] Active-trip persistence and resume: red, then green.
- [ ] Trip screen UI and arrival screen: render tests red, then green.
- [ ] `simulate-trip.sh` and the simulator walkthrough (all legs, Divvy and Apple Maps returns, a dropoff replacement against the local API).
- [ ] Run every check in Validation and Acceptance, record evidence, update the index, and open the pull request.

## Surprises & Discoveries

None yet.

## Decision Log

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

## Outcomes & Retrospective

Not started.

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
- Buttons: "Unlock in Divvy" and "Navigate" (walk to pickup); "Navigate by bike" and "Save trip" (ride); "Navigate" and "Save trip" (last walk).
- Notices: "Welcome back — you're riding" / "Your dock is still free: Wells St & Hubbard St has 6 open docks, checked just now." / "OK"; "Dropoff changed" / "Wells St & Hubbard St filled up. New dropoff: Franklin St & Illinois St, 4 open docks, about 1 min more walking." / "Got it".
- Dock banner: "Dock your bike" / "Ride done · 9 min, 2.4 km"; first row of leg 3: "Dock at Wells St & Hubbard St" with "6 open".
- Arrival: "You've arrived", "15 min · 2.8 km · arrived 8:47 AM", then the FE-05 save form ("Save commute", "Not now").

## Plan of Work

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

Simulator walkthrough against the local API (fake maps provider, so legs are straight lines; outside the sandbox):

```sh
SNAPSHOT_WRITER=file pnpm job:run
APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api
xcrun simctl location booted set 41.8781,-87.6298
API_BASE_URL=http://localhost:8080 pnpm mobile   # with the development build installed
# In the app: search "Navy Pier", See route, Start trip. Read the pickup and dropoff
# positions from the local API's /v1/trip response in a terminal (not committed), then:
bash mobile/scripts/simulate-trip.sh <origin> <pickup> <dropoff> <destination>
```

For a dropoff replacement, after the ride starts set the chosen dropoff's `docks` to 0 in the temporary snapshot file and background then reopen the app.

## Validation and Acceptance

1. `pnpm lint`, `pnpm typecheck`, `pnpm test` pass; red evidence for every reducer rule is recorded.
2. `ios:check` prints `PASS ios build`.
3. Simulated walkthrough: the overline moves from "LEG 1 OF 3 · WALK TO PICKUP" to "LEG 2 OF 3 · RIDE TO DROPOFF" within 30 m of the pickup, the dock banner appears at the dropoff, "LEG 3 OF 3 · WALK TO NAVY PIER" follows, and "You've arrived" appears within 30 m of the destination. Screenshots compared with `04-trip-walk-to-pickup.png`, `04c-riding.png`, `04d-at-the-dock.png`, `04e-last-walk.png`, and `06-arrived-save-trip.png`.
4. Handoffs: "Unlock in Divvy" opens the Divvy link (Safari in the simulator); returning shows "Welcome back — you're riding" with the dropoff's dock count (`04b-back-from-divvy.png`). "Navigate by bike" opens Apple Maps in cycling mode; returning while still mid-ride keeps the ride leg and re-checks the dropoff.
5. Replacement: with the dropoff's docks set to 0, returning to the app shows "Dropoff changed" with the new station, the overline "RIDE TO NEW DROPOFF", and a redrawn route (`05-dropoff-rerouted.png`).
6. Resume: during the ride, `xcrun simctl terminate booted com.jacobrubin.chidock` and relaunch; trip mode reopens on the ride leg.
7. "End trip" returns home and the trip does not resume at the next launch.

## Idempotence and Recovery

All steps repeat safely. A stuck saved trip is removed by ending it, waiting 3 hours, or deleting the app. Stop a running location simulation with `xcrun simctl location booted clear`. Restore the snapshot file by rerunning `SNAPSHOT_WRITER=file pnpm job:run`.

## Artifacts and Notes

Reducer test names to include (one per rule): "advances to Ride within 30 m of the pickup", "skips to WalkToDestination when the first position after a return is at the dropoff", "starts the ride on return from Divvy", "re-checks the dropoff once when the ride starts", "re-checks the pickup on return during the first walk", "confirms riding after the dropoff check", "replaces the dropoff and redraws legs 2 and 3", "replaces the pickup and redraws legs 1 and 2", "keeps the station when no replacement exists", "arrives within 30 m of the destination", "persists after every change".

Record screenshots, the simulated walkthrough timings, and any instruction phrasings from Apple Maps that `maneuverFor` or `displaySteps` did not handle (do not record coordinates).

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

