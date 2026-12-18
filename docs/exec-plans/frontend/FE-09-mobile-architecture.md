# FE-09: Finish the mobile architecture migration

- **Depends on:** FE-08
- **Branch:** `codex/fe-09-mobile-architecture`
- **Owns:** `mobile/src/**`, `mobile/test/**`, `mobile/README.md`, `docs/agents/MOBILE.md`
- **May also edit:** `mobile/app.config.ts`, `mobile/{jest.config.js,tsconfig.json,tailwind.config.js,package.json}`, `eslint.config.js`, `.prettierignore`, frontend plan paths in `docs/exec-plans/frontend/`
- **Human steps:** Yes

## Purpose / Big Picture

A developer can follow a route from its screen to query, device service or store. A rider can open a route and save it without another screen replacing the map or itinerary.

## Progress

- [x] (2026-12-18 16:26Z) Confirmed FE-08 is done. Reviewed the existing moves on the FE-09 branch. Ran baseline tests, typecheck and lint.
- [x] (2026-12-18 17:16Z) Separated map ownership from rendering and calculations; verified late cleanup, sheets and nearby refreshes.
- [x] (2026-12-18 17:16Z) Split device access, shared state and screen logic, including `useResultsScreen` and shared commute conversion.
- [x] (2026-12-18 17:19Z) Verified imports, routes, schema and tests. Updated the mobile guide, mobile README and current frontend plan paths.
- [ ] Complete simulator checks and pull request.

## Surprises & Discoveries

The starting tree already contains the source moves and a combined journey store. ESLint reports three forbidden component imports from map state and helpers.

The review baseline had one moved test importing `@/components/route/SaveCommuteForm` instead of `@/components/commute/SaveCommuteForm`, plus an unused test helper. Jest reported 52 passing suites and one suite that could not load; TypeScript and lint failed on the same move errors. The focused tests passed after correcting them.

The initial import rules covered aliases but not nested relative imports. `test/config/importRules.test.ts` proved three violations were accepted: a component importing a screen, a utility importing a component, and source importing a test. Extending the relative patterns made all five allowed/forbidden samples pass.

The query and debounce tests were still mixed into utility test files. They now live under `test/hooks/queries/` and `test/hooks/`, matching their sources.

The move dropped `theme/` from the Tailwind `content` globs, so text-size classes used only by `theme/type.ts` were never generated and six `AppText` variants fell back to the default size. A new `AppText` test checks every variant's font size; it failed for Count, Maneuver, SheetTitle, Secondary, Caption and Overline. Tailwind now scans all of `src/`.

## Decision Log

- Decision: Continue on the existing FE-09 branch. Rationale: Keep the uncommitted migration intact. Date: 2026-12-18.
- Decision: Extract Results coordination into `hooks/screens/useResultsScreen.ts` and split the shared search rows into PascalCase component files. Rationale: Complete the screen-hook and filename conventions without changing rider behavior. Date: 2026-12-18.
- Decision: Update living frontend ownership paths and FE-06's future work for the new stores, services, hooks and single location watch. Leave completed plan narratives as history. Rationale: Future agents must not reintroduce removed interfaces or duplicate subscriptions. Date: 2026-12-18.

## Outcomes & Retrospective

The initial move retains all 50 original test suites. The architecture review adds explicit import-boundary checks, an actual nearby-refresh camera check, a dedicated Results screen hook, and mirrored query tests. Simulator checks and the pull request remain.

## Context and Orientation

Expo Router loads routes from `mobile/src/app/`. A scene describes the markers, lines and camera shown by the single MapCanvas. Screens can stay mounted behind another route. TanStack Query caches responses. Zustand stores shared app state. TD-22 through TD-26 and TD-28 in `docs/TECHNICAL_DECISIONS.md` describe the stack and privacy constraints.

## Plan of Work

Keep each route URL and the existing storage keys. Test overlapping map screens and late location events before changing those behaviors. Move map calculations to utilities, isolate shared types, and let one root hook manage the location watch. Share commute conversion and move complex coordination into screen hooks. Exercise static import rules with allowed and forbidden samples.

## Concrete Steps

From the repo root run `pnpm --filter @chidock/mobile test --watchman=false --runInBand`, `pnpm --filter @chidock/mobile typecheck` and `pnpm lint`. Append a test filename to the Jest command for a focused run. Expect all tests and checks to pass after the fixes.

## Validation and Acceptance

Verify that background updates cannot replace the foreground scene, a sheet preserves the map, a nearby refresh leaves the camera alone and stopped watches ignore callbacks. Check journey selection, saving and clearing, Apple Maps source and mode, query windows and OpenAPI generation in the mobile suite. Check that ESLint rejects UI imports in utilities and test imports in source.

**Human steps** — In an iPhone development build, launch the app, check dark styling, grant and revoke location, open Home → Results → Route and back, save a commute and reopen it after relaunch. Check walking and cycling in Apple Maps.

## Idempotence and Recovery

Repeat the local checks after any change. If a move fails, move the file and its imports back together. No data migration or cloud operation is required.

## Artifacts and Notes

Baseline with `pnpm_config_verify_deps_before_run=false` to reuse installed dependencies and Jest Watchman disabled: 50 suites, 343 tests passed. Typecheck passed. Lint found three map imports.

Import-rule red-green evidence: `pnpm --filter @chidock/mobile test --watchman=false --runInBand test/config/importRules.test.ts` first reported three failures (expected ESLint status 1, received 0) and two passes. After the configuration change, all five tests passed. `test/screens/results/ResultsScreen.test.tsx` passed all 18 tests after extracting the screen hook.

Final local verification on 2026-12-18: `pnpm --filter @chidock/mobile test --watchman=false --runInBand` passed 57 suites and 352 tests, including OpenAPI schema verification. `pnpm --filter @chidock/mobile typecheck`, `pnpm lint`, and `git diff --check` passed. The iPhone routing, styling, permission, persistence, Apple Maps and map-transition walkthrough was not run in this review and remains in Validation and Acceptance.

After the Tailwind content fix: `test/components/ui/AppText.test.tsx` failed 6 of 11 before the change and passed after; the full mobile suite passed 57 suites and 362 tests, and typecheck and lint passed.

## Interfaces and Dependencies

Reuse FE-08 screens, Expo Router, TanStack Query 5, Zustand 5, AsyncStorage and `@chidock/shared/mobile`. Keep `useJourney` actions `setRequest`, `selectTrip`, `associateCommute` and `clear`. Keep `openAppleMaps(request: DirectionsRequest): Promise<void>`. No new packages, environment variables or cloud resources.
