# FE-12 — Saved places

Branch `codex/fe-12-saved-places` · Implementation **active**

## Outcome and acceptance

Riders save frequently visited **destinations** ("Saved places") instead of fixed origin-to-destination commutes. Every saved place automatically starts from the rider's current Chicago location when tapped, removing the "away from start" state, fixed-origin banners, and multi-field commute creation forms.

**Observable acceptance examples**
- **Save and reuse:** A rider in Chicago searches `"433 W Van Buren St"`, lands on Results, and taps the `☆` button next to **See route**. The star fills (`★`) immediately with no naming sheet, and `"433 W Van Buren St"` appears as a chip below **Where to?** on Home. In Settings, the rider renames it to `"Work"`. Tapping `"Work"` on Home starts a trip from their current location to `"433 W Van Buren St"`, displaying `"My location → Work"` in the top bar, `"Work"` in Results, and `"Walk to Work"` in Route and Trip mode.
- **Coordinate match and one-tap unstar:** If the rider later searches `"433 W Van Buren St"` instead of tapping the `"Work"` chip, Results and Route still display `"Work"` with a filled `★`. Tapping `★` removes it immediately with no confirmation alert and drops the Home chip.
- **Location off or outside Chicago:** Tapping `"Work"` on Home when location permission is denied or the rider is more than 50 km from the Loop opens **Plan a ride** with `"Work"` pre-filled in **To** so they only enter a starting point.
- **Limit and empty states:** When 10 places are already saved, tapping an unfilled `☆` shows an alert explaining the 10-place limit and pointing to Settings. When 0 places are saved, Home renders no chip row (no `+` chip) and Settings shows a hint to star a destination on Results or Route.
- **Clean Arrival and Trip mode:** Arriving at a destination shows only the arrival summary and **Done** (no save form). During Ride (once away from pickup) and Walk to destination, Trip mode shows a full-width **Navigate** button without a mid-trip "Save trip" button.

**Acceptance checks from the repo root**
- `pnpm check mobile` — ESLint, Prettier, TypeScript strict check, and all mobile Jest suites pass with zero regressions.
- `pnpm docs:check` — all markdown links and plan index entries pass.
- `pnpm check --changed` — full affected check suite passes before PR.
- On macOS with Xcode simulator (owner / Mac runner): `pnpm e2e:ios --headless` passes all four Maestro flows (including `full-ride.yaml` tapping **Done** on Arrival), and a visual simulator walkthrough confirms Results, Route, Home, Arrival, and Settings layouts at default and largest Dynamic Type sizes.

## Scope and dependencies

- **Branch:** `codex/fe-12-saved-places` (off `main`).
- **Prerequisites:** [FE-03](FE-03-saved-data-and-settings.md), [FE-04](FE-04-home-search-and-location.md), [FE-05](FE-05-results-and-route.md), [FE-06](FE-06-trip-mode.md), and [FE-09](FE-09-mobile-architecture.md) are merged on `main`. [FE-10](FE-10-ios-end-to-end-tests.md) and [FE-11](FE-11-explore-chicago.md) are active in the index, though their files (`mobile/.maestro/full-ride.yaml`, `HomeScreen`, `PlanScreen`, `ResultsScreen`) are already on `main`.
- **Stable interfaces (unchanged):**
  - Backend API (`/v1/*`, `docs/api/openapi.json`) and `packages/shared` — no server or shared-package changes.
  - `mobile/src/types/savedPlace.ts` (`SavedPlace` / `savedPlaceSchema`), `mobile/src/stores/recentPlacesStore.ts`, and search result rows (`PlaceRow`, `PlaceResults`, `RecentPlaces`, `RecentPlaceRow`) keep their existing contracts.
  - Native iOS configuration (`mobile/app.config.ts`) and Expo dependencies — no native rebuild required (`pnpm mobile` suffices for dev iteration).
- **Explicit exclusions:**
  - No migration from `chidock.commutes.v1` — the store starts clean on a new AsyncStorage key `chidock.savedPlaces.v1`.
  - No icon picker, reordering, or address editing in Settings (rename and delete only; single pin icon on chips and rows).
  - No v1.1 pre-departure / "remind me" alert implementation (kept as a separate future item in [PRODUCT_SPEC.md](../../PRODUCT_SPEC.md)).

### Affected files

- **Proposed new files:**
  - `mobile/src/types/savedPlaceTypes.ts` — `SavedPlaceNameError` enum and `SavedDestination` (`{ id, name, place: SavedPlace, createdAt }`) type.
  - `mobile/src/utils/savedPlaces/savedPlaceName.ts` — `validateSavedPlaceName` and `savedPlaceSubtitle` pure helpers.
  - `mobile/src/utils/savedPlaces/savedPlaceMatch.ts` — `SAME_DESTINATION_METERS = 30`, `findSavedPlace`, `destinationWithSavedName`, and `buildSavedDestination`.
  - `mobile/src/stores/savedPlacesStore.ts` — Zustand persisted store (`SAVED_PLACES_KEY = 'chidock.savedPlaces.v1'`), `SavedPlaceStoreError`, `addSavedPlace`, `renameSavedPlace`, `deleteSavedPlace`, `useSavedPlaces`, `useSavedPlace`, `useSavedPlaceAt`.
  - `mobile/src/components/savedPlaces/SavedPlaceSymbol.tsx` — pin symbol shared by Home chips and Settings rows.
  - `mobile/src/components/savedPlaces/StarButton.tsx` — enabled one-tap `☆` / `★` glass toggle shared by `StationsPanel` and `RouteScreen` (moved out of `components/route/` to respect folder import boundaries).
  - `mobile/src/components/home/SavedPlaceChips.tsx` — chips-only strip (renders `null` when empty, no `+` button).
  - `mobile/src/components/settings/SavedPlaceRow.tsx` — `SavedPlaceRow` and `EmptySavedPlacesRow`.
  - `mobile/src/components/map/OriginMarker.tsx` — blue origin pin for manual `OriginKind.Place` starts (no away-from-start pill).
  - `mobile/src/screens/settings/SavedPlaceEditScreen.tsx` and `mobile/src/app/saved-place/[id].tsx` — rename and delete sheet.
  - Mirror test files under `mobile/test/` for every new module above.
- **Modified files:**
  - `mobile/src/constants/index.ts` — replace `MAX_COMMUTES` / `MAX_COMMUTE_NAME_LENGTH` with `MAX_SAVED_PLACES = 10` / `MAX_SAVED_PLACE_NAME_LENGTH = 40`.
  - `mobile/src/types/journeyTypes.ts`, `mobile/src/stores/journeyStore.ts` — remove `OriginKind.Commute`, `commuteId`, and `associateCommute`.
  - `mobile/src/types/planTypes.ts` — remove `PlanPurpose` (keep `PlanField`).
  - `mobile/src/types/mapTypes.ts`, `mobile/src/components/map/MapCanvas.tsx`, `mobile/src/utils/map/tripMarkers.ts`, `mobile/src/utils/map/resultsScene.ts`, `mobile/src/hooks/map/useResultsScene.ts` — replace `MarkerKind.CommuteOrigin` with `MarkerKind.Origin` and drop away-label / compass-arrow logic.
  - `mobile/src/utils/results/resultView.ts` — remove `CommuteAway` and `commuteAwayFrom`.
  - `mobile/src/components/trip/TripTopBar.tsx` — always show `origin → destination` (using resolved saved name when matched; drop `· saved commute`).
  - `mobile/src/components/results/StationsPanel.tsx`, `mobile/src/screens/results/ResultsScreen.tsx` — remove commute-away banner and `onStartHere`; add `StarButton` next to **See route** / **See route anyway** with 10-place limit alert; display resolved saved name.
  - `mobile/src/screens/route/RouteScreen.tsx` — wire shared `StarButton` toggle with coordinate match, immediate unstar, and 10-place limit alert; pass resolved destination label into `legRows` and `TripTopBar`.
  - `mobile/src/screens/home/HomeScreen.tsx` — use `SavedPlaceChips`; tap starts from `currentLocationOrigin(position)` when `canUseLocation` (passing `savedPlace.place` as destination), or navigates to `/plan` with `{ savedPlaceId }` when location is off or outside Chicago.
  - `mobile/src/screens/search/PlanScreen.tsx` — remove commute-creation mode (`PlanPurpose.Commute`, name field, save button); support `savedPlaceId` route param to pre-fill **To** with the saved place (using its saved name).
  - `mobile/src/screens/home/WelcomeScreen.tsx` — update bullet 3 copy from `"for the commutes you save"` to `"for the places you save"`.
  - `mobile/src/screens/settings/SettingsScreen.tsx` — rename section to `"Saved places"`, update footer (`"Saved on this iPhone only."`), remove `AddCommuteRow`, route rows to `/saved-place/[id]`.
  - `mobile/src/app/_layout.tsx` — replace `commute/[id]` with `saved-place/[id]`; remove `save-commute` screen and unused `fitSheet` options.
  - `mobile/src/types/trip/tripTypes.ts`, `mobile/src/utils/trip/tripMachine.ts`, `mobile/src/hooks/useTripController.ts`, `mobile/src/services/storage/activeTripStorage.ts` — remove `TripEventType.CommuteSaved`, `commuteId` on persisted `ActiveTrip.request`, and bump `ActiveTrip` `version` from `1` to `2`; bake resolved saved destination name into `request.destination.label` when starting a trip.
  - `mobile/src/screens/trip/TripScreen.tsx` — remove the secondary `"Save trip"` / `"Saved"` button so **Navigate** is full-width once past pickup.
  - `mobile/src/screens/trip/ArrivalScreen.tsx` — remove `SaveCommuteForm` card; always show arrival summary and **Done**.
  - `mobile/.maestro/full-ride.yaml` — tap **Done** instead of **Not now** on Arrival.
  - `docs/PRODUCT_SPEC.md`, `docs/design/README.md`, `mobile/AGENTS.md`, `mobile/README.md` — align docs with Saved places and note v1.1 pre-departure alerts as a separate future feature.
  - Corresponding existing tests under `mobile/test/`.
- **Deleted files:**
  - `mobile/src/types/commuteTypes.ts`
  - `mobile/src/stores/commutesStore.ts`
  - `mobile/src/utils/commutes/commuteName.ts` and `mobile/src/utils/commutes/commuteRecord.ts`
  - `mobile/src/utils/geo/compassDirection.ts` (unused once commute-away arrow is removed)
  - `mobile/src/components/commute/CommuteSymbol.tsx` and `mobile/src/components/commute/SaveCommuteForm.tsx`
  - `mobile/src/components/home/CommuteChips.tsx`
  - `mobile/src/components/route/StarButton.tsx` (moved to `components/savedPlaces/StarButton.tsx`)
  - `mobile/src/components/settings/CommuteRow.tsx` and `mobile/src/components/settings/AddCommuteRow.tsx`
  - `mobile/src/components/map/CommuteOriginMarker.tsx`
  - `mobile/src/screens/route/SaveCommuteSheet.tsx` and `mobile/src/app/save-commute.tsx`
  - `mobile/src/screens/settings/CommuteEditScreen.tsx` and `mobile/src/app/commute/[id].tsx`
  - Obsolete test files (`commutesStore.test.ts`, `commuteName.test.ts`, `commuteRecord.test.ts`, `compassDirection.test.ts`, `SaveCommuteSheet.test.tsx`, `CommuteEditScreen.test.tsx`), replaced by Saved places tests.

## Checkpoints

Follow red-green-refactor (`docs/agents/TESTING.md`) for every checkpoint: write or update the focused Jest test first, confirm it fails for the intended reason, implement the smallest change to pass, then refactor while green.

- [x] **1. Saved places store and pure matching/naming utilities**
  - **Red:** Add focused unit tests (`mobile/test/utils/savedPlaces/savedPlaceMatch.test.ts`, `savedPlaceName.test.ts`, `mobile/test/stores/savedPlacesStore.test.ts`) covering: adding a destination defaults `name` to `place.label` (trimmed, capped at 40 chars if needed); matching by coordinates within `30 m` regardless of custom rename; rejecting duplicates within `30 m`; enforcing `MAX_SAVED_PLACES = 10` (`SavedPlaceStoreError.Limit`); renaming and deleting; validating persisted state on `chidock.savedPlaces.v1`. Run `pnpm --filter @chidock/mobile test -- savedPlace` and observe failure.
  - **Green:** Implement `savedPlaceTypes.ts`, `savedPlaceName.ts`, `savedPlaceMatch.ts`, `savedPlacesStore.ts`, and update `constants/index.ts`. Re-run the focused Jest suite and confirm green.
- [x] **2. Remove fixed-origin commutes from journey, map, and results view**
  - **Red:** Update `resultView.test.ts`, `journeyStore.test.ts`, and `components/map/markers.test.tsx` to assert `JourneyRequest` has no `commuteId`, `OriginKind` has only `CurrentLocation` and `Place`, `resultViewFor` returns only `{ kind }` (no `commuteAway`), and `originMarker` emits `MarkerKind.Origin` with no label pill. Run those focused tests and observe failure.
  - **Green:** Update `journeyTypes.ts`, `journeyStore.ts`, `resultView.ts`, `mapTypes.ts`, `OriginMarker.tsx`, `MapCanvas.tsx`, `tripMarkers.ts`, `resultsScene.ts`, `useResultsScene.ts`, and `TripTopBar.tsx`. Delete `CommuteOriginMarker.tsx` and `compassDirection.ts` (and its test). Re-run focused tests until green.
- [x] **3. One-tap star toggle on Results and Route**
  - **Red:** Update `ResultsScreen.test.tsx` and `RouteScreen.test.tsx` to assert:
    - Both Results (`Ready` and `Warning` panels) and Route render an enabled `StarButton` next to the primary button.
    - Tapping `☆` saves the destination immediately under its place label without opening a sheet, and fills `★` on both screens.
    - Re-searching a destination within `30 m` of a renamed saved place (`"Work"`) shows `"Work"` in `TripTopBar`, Results title, dropoff walk line, and Route leg rows, with `★` already filled.
    - Tapping a filled `★` deletes the saved place immediately with no confirmation alert.
    - Tapping an unfilled `☆` when 10 places are saved opens `Alert.alert` explaining the limit.
    - No commute-away banner or `"Start from my location instead"` link exists.
    Run `pnpm --filter @chidock/mobile test -- ResultsScreen RouteScreen` and observe failure.
  - **Green:** Move and update `StarButton.tsx` (remove `disabled={saved}`, update accessibility labels), wire the shared toggle + limit alert in `ResultsScreen` / `StationsPanel` and `RouteScreen`, and delete `SaveCommuteSheet.tsx`, `SaveCommuteForm.tsx`, `app/save-commute.tsx`, and `SaveCommuteSheet.test.tsx`. Re-run focused tests until green.
- [x] **4. Home chips, Plan a ride fallback, and Welcome copy**
  - **Red:** Update `HomeScreen.test.tsx`, `PlanScreen.test.tsx`, `SearchScreen.test.tsx`, and `WelcomeScreen.test.tsx` to assert:
    - Home renders no chip strip and no `+` button when 0 places are saved, and renders saved place chips (without `+`) when places exist.
    - Tapping a saved place chip on Home with usable Chicago location starts a trip from `OriginKind.CurrentLocation` without adding to `recentPlacesStore`.
    - Tapping a saved place chip on Home when location is denied or outside Chicago opens `/plan` with `{ savedPlaceId }` and pre-fills **To** with the saved place's name and coordinates so the rider only picks **From**.
    - `PlanScreen` has no commute-creation mode (`Add commute` title, Name field, or Save commute button).
    - `WelcomeScreen` says `"for the places you save"`.
    Run `pnpm --filter @chidock/mobile test -- HomeScreen PlanScreen SearchScreen WelcomeScreen` and observe failure.
  - **Green:** Implement `SavedPlaceChips.tsx` and `SavedPlaceSymbol.tsx`, update `HomeScreen.tsx`, `PlanScreen.tsx`, `planTypes.ts`, `SearchScreen.tsx`, and `WelcomeScreen.tsx`, and delete `CommuteChips.tsx` and `CommuteSymbol.tsx`. Re-run focused tests until green.
- [x] **5. Settings, edit sheet, Trip mode, Arrival, and Maestro flow**
  - **Red:** Update `SettingsScreen.test.tsx`, `SettingsAdditions.test.tsx`, new `SavedPlaceEditScreen.test.tsx`, `TripScreen.test.tsx`, `ArrivalScreen.test.tsx`, `tripMachine.test.ts`, `activeTripStorage.test.ts`, and `useTripResume.test.tsx` to assert:
    - Settings shows `"Saved places"`, footer `"Saved on this iPhone only."`, no `"Add saved place"` row, and a star hint when empty.
    - `SavedPlaceEditScreen` renames and deletes a saved place (with delete confirmation) and displays its underlying place label/detail.
    - `TripScreen` renders only full-width **Navigate** during Ride (after leaving pickup) and Walk to destination (no `"Save trip"` button), and uses the resolved saved name in walk steps and headers.
    - `ArrivalScreen` always renders the arrival summary and **Done** with no save form.
    - `activeTripStorage` uses `version: 2` without `commuteId` and discards incompatible v1 persisted trips cleanly.
    Run `pnpm --filter @chidock/mobile test -- Settings SavedPlaceEdit TripScreen ArrivalScreen tripMachine activeTripStorage useTripResume` and observe failure.
  - **Green:** Implement `SavedPlaceRow.tsx`, `SavedPlaceEditScreen.tsx`, `app/saved-place/[id].tsx`, update `SettingsScreen.tsx`, `app/_layout.tsx`, `TripScreen.tsx`, `ArrivalScreen.tsx`, `tripTypes.ts`, `tripMachine.ts`, `useTripController.ts`, `activeTripStorage.ts`, `mobile/test/fixtures/trip.ts`, and `mobile/.maestro/full-ride.yaml`. Delete remaining legacy commute files (`commutesStore.ts`, `commuteTypes.ts`, `utils/commutes/*`, `CommuteRow.tsx`, `AddCommuteRow.tsx`, `CommuteEditScreen.tsx`, `app/commute/[id].tsx`, and their tests). Re-run focused tests until green.
- [x] **6. Product spec, design docs, and full repo checks**
  - Update [PRODUCT_SPEC.md](../../PRODUCT_SPEC.md) (Goals, Core user flow, Features table, Data/storage, v1 scope, and note v1.1 pre-departure / "remind me" alerts as a separate future feature), [design README](../../design/README.md), [mobile/AGENTS.md](../../../mobile/AGENTS.md), and [mobile/README.md](../../../mobile/README.md).
  - Run `pnpm check mobile`, `pnpm docs:check`, and `pnpm check --changed` from the repo root, and verify zero remaining unintended `commute` references in `mobile/src/`.

## Decisions and evidence

- **Owner product decisions (2026-12-31):**
  - Replace fixed-origin **Commutes** with destination-only **Saved places** that always route from current location when in Chicago.
  - Keep **Plan a ride** (manual From + To) only as a fallback when location permission is off or the rider is outside Chicago; tapping a saved place chip in that state opens Plan a ride with **To** pre-filled.
  - Pure star-only saving (Option A): one-tap `☆` / `★` toggle on Results and Route only. No `+` chip on Home, no `"Add saved place"` row in Settings, no naming sheet, and no save prompt on Arrival.
  - Match saved places by destination coordinates (`30 m` radius, matching `ARRIVAL_RADIUS_METERS`) so re-searching an already-saved spot shows a filled `★` and its custom saved name everywhere without creating duplicates.
  - Tapping a filled `★` removes it immediately with no confirmation dialog; tapping an unfilled `☆` at the 10-place cap shows an alert pointing to Settings.
  - Keep chip visuals and editing minimal: single pin icon, rename and delete in Settings.
  - Start fresh on `chidock.savedPlaces.v1` with no migration from `chidock.commutes.v1` (app is still in internal TestFlight per TD-38).
  - Keep v1.1 pre-departure alerts as a separate future feature (may reintroduce commutes or a dedicated "remind me" flow independently in v1.1).
- **Engineering choices:**
  - **Drop TripScreen's mid-trip `"Save trip"` button:** `TripScreen` previously rendered a secondary `"Save trip"` button that opened `/save-commute` during Ride (away from pickup) and Walk to destination. Removing it keeps saving strictly to Results and Route (matching the 1–2 entry-point goal) and leaves a clean full-width **Navigate** button while riding.
  - **Keep `types/savedPlace.ts` untouched:** `SavedPlace` in `mobile/src/types/savedPlace.ts` is already the shared coordinate+label value type used by `recentPlacesStore` and search components. Naming the bookmarked record `SavedDestination` in `types/savedPlaceTypes.ts` avoids unnecessary churn across search and recent-places code while keeping user-facing copy as **Saved places**.
  - **Privacy-safe `/plan` handoff:** Pass the local on-device store UUID (`savedPlaceId`, not an external Maps Place ID and not coordinates or place labels) in Expo Router params when Home opens `/plan` for a saved place while location is unavailable, so `PlanScreen` reads the exact stored coordinates from `savedPlacesStore` while preserving TD-19 / TD-28 privacy rules.
  - **Preserve underlying place on `JourneyRequest`:** `HomeScreen` puts `savedPlace.place` on `JourneyRequest.destination` and resolves the custom display name reactively from `savedPlacesStore` on Results/Route (and bakes it into `ActiveTrip` on trip start). Unstarring and re-starring on Results/Route therefore retains the underlying address/label cleanly.
  - **Long place names on one-tap star:** When starring a place whose Apple Maps label exceeds `MAX_SAVED_PLACE_NAME_LENGTH` (40 chars), `buildSavedDestination` trims and truncates `name` to 40 characters so one-tap save never fails validation; `place.label` remains intact.
  - **Shared toggle hook (`mobile/src/hooks/useSavedPlaceToggle.ts`):** Extracted the coordinate match, immediate save/remove toggle, custom label lookup, and 10-place alert into one hook shared by `ResultsScreen` and `RouteScreen`.
- **Observed verification (2026-12-31):**
  - Red-green-refactor verified at each checkpoint:
    - Checkpoint 1: `pnpm --filter @chidock/mobile test -- savedPlace` failed 21/27 before implementation, then passed 27/27 across 3 suites.
    - Checkpoint 2: `pnpm --filter @chidock/mobile test -- resultView journeyStore markers` failed 9/36 before implementation, then passed 55/55 across 6 suites (`resultView`, `journeyStore`, `markers`, `resultsScene`, `MapCanvas`, `useRouteScene`).
    - Checkpoint 3: `pnpm --filter @chidock/mobile test -- ResultsScreen RouteScreen` failed 7/29 before implementation, then passed 29/29 across 2 suites.
    - Checkpoint 4: `pnpm --filter @chidock/mobile test -- HomeScreen PlanScreen SearchScreen WelcomeScreen` failed 11/76 before implementation, then passed 76/76 across 4 suites.
    - Checkpoint 5: `pnpm --filter @chidock/mobile test -- SettingsScreen SavedPlaceEditScreen TripScreen ArrivalScreen tripMachine activeTripStorage useTripResume` failed 15/78 before implementation, then passed 93/93 across 9 suites.
  - Final repo check: `pnpm check --changed` passed (`docs:check`, `eslint`, `prettier --check`, `@chidock/mobile` `tsc --noEmit`, and all 79 Jest suites / 617 tests; Linux VM runs Node 22.23.5 with pnpm engine warning only).
  - Skipped on this Linux VM: macOS Xcode simulator visual check (`mobile-ui-check`) and `pnpm e2e:ios` (Maestro); owned by the project owner on macOS under Human steps below.

## Human steps

- [ ] **Simulator visual and Maestro acceptance (Project owner, on macOS):** After implementation passes `pnpm check mobile`, run `pnpm e2e:ios --headless` to verify all four Maestro flows (especially `full-ride.yaml` ending with **Done**) and visually inspect Home (0 places vs. saved places), Results (`Ready` and `Warning` with `☆`/`★`), Route (`☆`/`★`), Trip mode (full-width **Navigate**), Arrival (**Done** only), and Settings (**Saved places** empty and populated) at default and largest Dynamic Type sizes per `.agents/skills/mobile-ui-check/SKILL.md`. Blocks UI sign-off.
- [ ] **Device TestFlight smoke check (Project owner):** After merge and Codemagic `ios-testflight` upload ([iOS release runbook](../../runbooks/ios-release.md)), verify starring, renaming, tapping a saved place inside Chicago, and tapping a saved place with location denied on a real iPhone. Blocks release sign-off.
