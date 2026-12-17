# FE-08: Mobile screens folder

- **Depends on:** FE-00. The app already lives in `mobile/`, with Expo Router routes in `mobile/app/`.
- **Branch:** the frontend cleanup branch already in progress. Do not open a separate `codex/fe-08` branch.
- **Owns:** `mobile/features/**` (renamed to `mobile/screens/**`), `mobile/test/features/**` (renamed to `mobile/test/screens/**`), `mobile/components/**`, `mobile/lib/journey/purpose.ts`, `docs/agents/MOBILE.md`, this plan, and this plan's row in `docs/exec-plans/frontend/README.md`
- **May also edit:** living path lines in `docs/exec-plans/frontend/README.md` and the **Owns** line of `docs/exec-plans/frontend/FE-06-trip-mode.md`. Import sites in `mobile/app/**`.
- **Human steps:** No

## Purpose / Big Picture

Someone opening `mobile/` can tell a route file from the screen it renders. `mobile/app/` stays the Expo Router directory. Each screen and the pieces only that screen uses live in `mobile/screens/<name>/`. Visuals used by more than one screen live in `mobile/components/`. There is no `features/` folder.

To see it: `mobile/app/(map)/index.tsx` still re-exports `HomeScreen`, and that component lives at `mobile/screens/home/HomeScreen.tsx`. `rg "features/" mobile docs/agents/MOBILE.md` finds nothing.

## Progress

- [x] (2026-12-17 17:20Z) Decided the folder name: `screens`, with no parallel `features/` layer. Recorded in the Decision Log.
- [x] (2026-12-17 17:27Z) Rename `mobile/features/` to `mobile/screens/` and `mobile/test/features/` to `mobile/test/screens/`. Rewrite `@/features/` imports to `@/screens/`.
- [x] (2026-12-17 17:27Z) Move the cross-screen pieces listed in Plan of Work into `mobile/components/` or `mobile/lib/journey/`, and point every importer at the new path.
- [x] (2026-12-17 17:27Z) Update the structure section of `docs/agents/MOBILE.md` and the living `features/` paths in the frontend index and FE-06.
- [x] (2026-12-17 17:27Z) Run the mobile typecheck and the mobile Jest suite. Record the result in Artifacts and Notes.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: Name the route-UI folders `screens`, and do not keep or add a `features/` layer. Rationale: In this app a folder under the old `features/` name is the interface for one route (`home`, `search`, `results`, `route`, `settings`, `trip`). Expo's guide uses `screens` for that: the route file in `app/` re-exports the screen, and private pieces sit beside it. A feature is a product action reused by several screens. ChiDock has no such module. A second folder that held only `*Screen.tsx` while the rest stayed in `features/` would split one screen across two trees. Feature-Sliced layers (pages, widgets, entities) are out of scope. Date: 2026-12-17.
- Decision: A screen folder holds the screen and pieces only that screen uses. A piece imported by a second screen moves to `mobile/components/`. `PlanPurpose` moves to `mobile/lib/journey/purpose.ts` because it is the ride-versus-commute choice, not a view. `mobile/lib/` otherwise stays put (API client, storage, theme, location, journey). `mobile/app/` stays the Expo Router directory. Filenames stay PascalCase for components. Tests stay mirrored under `mobile/test/`, not colocated. No `src/` wrapper. Date: 2026-12-17.

## Outcomes & Retrospective

The route UI now lives in `mobile/screens/`. Pieces used by more than one screen live in `mobile/components/`, and `PlanPurpose` lives in `mobile/lib/journey/purpose.ts`. `mobile/features/` is gone. The typecheck and the existing 342 tests passed with no behavior change. `COMMUTE_ROW_TEXT_INSET` stayed on `CommuteRow` because only the settings screen uses it.

## Context and Orientation

ChiDock's iOS app is the pnpm package `@chidock/mobile` in `mobile/`. Expo Router maps files in `mobile/app/` to screens. Those route files are one-line re-exports. The screen bodies and their private pieces are in `mobile/features/{home,search,results,route,settings,trip}/`. Shared map code is in `mobile/components/map/`. Design chrome (`GlassSurface`, `Panel`, `Button`, and the rest) is in `mobile/components/ui/`. API, storage, theme, location, and the in-memory journey are in `mobile/lib/`. Tests mirror that tree under `mobile/test/`. `docs/agents/MOBILE.md` is the guide agents read before editing the app.

A screen is the UI for one route. A feature, in the Feature-Sliced Design sense, is a product action that more than one screen can perform. This plan uses the first meaning and does not introduce the second as a folder.

These modules are imported from outside their screen folder today:

- `SheetBackground` and `SettingsSection` (including `ROW_PADDING`) from `mobile/features/settings/`, used by search and the save-commute sheet.
- `commuteIconStyles` from `mobile/features/settings/CommuteRow.tsx`, used by home, search, and results.
- `TripTopBar` from `mobile/features/results/`, used by the route screen.
- `polylinePoints`, `destinationMarker`, and `originMarker` from `mobile/features/results/scene.ts`, used by `mobile/features/route/scene.ts`.
- `PlanPurpose` from `mobile/features/search/purpose.ts`, used by home and settings.

`mobile/components/map/scene.ts` is the map scene store (marker and route types, plus the Zustand store). Do not merge the results-screen builders into that file.

## Plan of Work

Rename first, then lift shared pieces, so each move is a path change with the same exports.

1. `git mv mobile/features mobile/screens` and `git mv mobile/test/features mobile/test/screens`. Replace `@/features/` with `@/screens/` in `mobile/` and in living docs. Route files in `mobile/app/` keep re-exporting the same components.

2. Move shared visuals, and update imports in the same commit as each move:
   - `SheetBackground.tsx` and `SettingsSection.tsx` to `mobile/components/ui/`. `ROW_PADDING` stays exported from `SettingsSection.tsx`.
   - `commuteIconStyles` (and `COMMUTE_ROW_TEXT_INSET` if it must move with the icon size it uses) to `mobile/components/commute/iconStyles.ts`. `CommuteRow` imports it from there. Home chips, search rows, and results import it from there too.
   - `TripTopBar.tsx` to `mobile/components/trip/TripTopBar.tsx`.
   - `polylinePoints`, `destinationMarker`, and `originMarker` to `mobile/components/map/tripMarkers.ts`. `mobile/screens/results/scene.ts` and `mobile/screens/route/scene.ts` import those three from the new file. The rest of `results/scene.ts`, including `useResultsScene`, stays in the results screen folder.

3. Move `PlanPurpose` to `mobile/lib/journey/purpose.ts`. Home, search, and settings import it from there.

4. Rewrite the structure bullets in `docs/agents/MOBILE.md`. `app/` is Expo Router. `screens/<name>/` is one route's screen and its private pieces. `components/` is visuals used by more than one screen. `lib/` is non-visual code. State that this app does not use a `features/` folder. Update the frontend index footnote and the FE-03 through FE-06 path cells that name `features/` as a current path, plus the **Owns** line in `FE-06-trip-mode.md`. Leave completed plan narrative bodies as history.

This is a file move. Behavior stays the same, so no new failing test is required before the move. Existing tests move with the modules they import.

## Concrete Steps

From the repo root:

```sh
git mv mobile/features mobile/screens
git mv mobile/test/features mobile/test/screens
```

After the import rewrite and the shared-piece moves:

```sh
CI=true pnpm --filter @chidock/mobile typecheck
CI=true pnpm --filter @chidock/mobile exec jest --watchman=false --ci --no-coverage
rg -n "features/" mobile docs/agents/MOBILE.md docs/exec-plans/frontend/README.md docs/exec-plans/frontend/FE-06-trip-mode.md
```

Expected: typecheck exits 0, Jest reports the same suite count as before the move (50 suites, 342 tests at the time this plan was written), and `rg` prints no matches.

No credential-requiring commands.

## Validation and Acceptance

- `mobile/screens/home/HomeScreen.tsx` exists, and `mobile/features/` does not.
- `mobile/app/(map)/index.tsx` re-exports `HomeScreen` from `@/screens/home/HomeScreen`.
- `SheetBackground`, `SettingsSection`, `commuteIconStyles`, and `TripTopBar` are imported from `mobile/components/`, not from a screen folder.
- `PlanPurpose` is imported from `@/lib/journey/purpose`.
- `docs/agents/MOBILE.md` describes `screens/` and does not tell agents to add a `features/` folder.
- The typecheck and Jest commands in Concrete Steps exit 0.

## Idempotence and Recovery

`git mv` of a path that is already `mobile/screens` fails. If a move stops halfway, `git status` shows the remaining `mobile/features` files; move those and re-run the import rewrite. The shared-piece moves are safe to repeat once imports point at the new paths. Restore the previous tree with `git checkout -- mobile docs/agents/MOBILE.md docs/exec-plans/frontend` before committing, if the suite does not match the pre-move result.

## Artifacts and Notes

Target tree:

```text
mobile/app/                         Expo Router routes, one-line re-exports
mobile/screens/home/                HomeScreen and pieces only home uses
mobile/screens/search/
mobile/screens/results/
mobile/screens/route/
mobile/screens/settings/
mobile/screens/trip/
mobile/components/ui/               GlassSurface, Button, SheetBackground, SettingsSection
mobile/components/commute/          commuteIconStyles
mobile/components/trip/TripTopBar.tsx
mobile/components/map/              shared map, plus tripMarkers.ts
mobile/lib/journey/purpose.ts       PlanPurpose
mobile/test/screens/                tests mirroring screens/
```

Validation on 2026-12-17 17:27Z, from the repo root:

```text
CI=true pnpm --filter @chidock/mobile typecheck
# tsc -p tsconfig.json --noEmit (exit 0)

CI=true pnpm --filter @chidock/mobile exec jest --watchman=false --ci --no-coverage
# Test Suites: 50 passed, 50 total
# Tests:       342 passed, 342 total
```

`rg "features/" mobile docs/agents/MOBILE.md docs/exec-plans/frontend/README.md docs/exec-plans/frontend/FE-06-trip-mode.md` prints nothing. `mobile/screens/home/HomeScreen.tsx` exists.

## Interfaces and Dependencies

- `export enum PlanPurpose { Ride = 'ride', Commute = 'commute' }` lives in `mobile/lib/journey/purpose.ts`.
- `export const commuteIconStyles` keeps its current value shape and lives in `mobile/components/commute/iconStyles.ts`.
- `export function polylinePoints`, `export function destinationMarker`, and `export function originMarker` keep their current signatures and live in `mobile/components/map/tripMarkers.ts`.
- `export function SheetBackground`, `export function SettingsSection`, `export const ROW_PADDING`, and `export function TripTopBar` keep their current props and live under `mobile/components/` as named in Plan of Work.
- No new environment variables, libraries, or network resources.
- Depends on FE-00. Does not wait for FE-06 or FE-07.
