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
- [x] (2026-12-18 19:31Z) Reviewed the mobile architecture against the branch and confirmed a green baseline. Characterized provider wiring and the shared snapshot clock. Reproduced the client and import boundary gaps.
- [x] (2026-12-18 19:34Z) Separated snapshot state, age and subscriptions. Passed the 18 focused client, provider, store, hook and age tests and 13 import samples.
- [x] (2026-12-18 19:35Z) Verified Home and app focus, shared search suggestions and grouped the planning and commute enums under types.
- [x] (2026-12-18 19:37Z) Reproduced and resolved a Metro runtime import failure. Exported the iOS bundle and checked package health.
- [x] (2026-12-18 19:38Z) Verified all 60 mobile suites, typecheck, lint and diff checks after the bundle fix. Updated the guide and current plan paths.
- [x] (2026-12-18 19:41Z) Aligned the nine packages flagged by Expo Doctor within SDK 58 and verified the updated status bar configuration, mobile suite and iOS export.
- [ ] Rebuild the iOS development client, complete simulator checks and finish the pull request.

## Surprises & Discoveries

The starting tree already contains the source moves and a combined journey store. ESLint reports three forbidden component imports from map state and helpers.

The review baseline had one moved test importing `@/components/route/SaveCommuteForm` instead of `@/components/commute/SaveCommuteForm`, plus an unused test helper. Jest reported 52 passing suites and one suite that could not load; TypeScript and lint failed on the same move errors. The focused tests passed after correcting them.

The initial import rules covered aliases but not nested relative imports. `test/config/importRules.test.ts` proved three violations were accepted: a component importing a screen, a utility importing a component, and source importing a test. Extending the relative patterns made all five allowed/forbidden samples pass.

The query and debounce tests were still mixed into utility test files. They now live under `test/hooks/queries/` and `test/hooks/`, matching their sources.

The move dropped `theme/` from the Tailwind `content` globs, so text-size classes used only by `theme/type.ts` were never generated and six `AppText` variants fell back to the default size. A new `AppText` test checks every variant's font size; it failed for Count, Maneuver, SheetTitle, Secondary, Caption and Overline. Tailwind now scans all of `src/`.

The API module owned a second subscription mechanism for snapshot age. Its tests mixed the timer, metadata ordering and age calculation. Services could import app stores, and the ESLint test restriction stopped at three parent directories.

Jest resolved NativeWind’s JSX runtime through a transitive dependency, but Metro could not resolve it from the map layout under pnpm. Exporting also rewrote tsconfig until its include list named `nativewind-env.d.ts` explicitly.

Expo could update package versions but could not register the status bar plugin in the dynamic TypeScript configuration. The focused config test reproduced the missing plugin.

## Decision Log

- Decision: Continue on the existing FE-09 branch. Rationale: Keep the uncommitted migration intact. Date: 2026-12-18.
- Decision: Extract Results coordination into `hooks/screens/useResultsScreen.ts` and split the shared search rows into PascalCase component files. Rationale: Complete the screen-hook and filename conventions without changing rider behavior. Date: 2026-12-18.
- Decision: Update living frontend ownership paths and FE-06's future work for the new stores, services, hooks and single location watch. Leave completed plan narratives as history. Rationale: Future agents must not reintroduce removed interfaces or duplicate subscriptions. Date: 2026-12-18.
- Decision: Pass a snapshot callback from ApiProvider to the HTTP client. Keep only the latest metadata and timing in a nonpersistent Zustand store, and share the clock across hook readers. Rationale: Preserve the app-wide newest-snapshot rule without coupling the service to a store or duplicating cached station and trip data. Date: 2026-12-18.
- Decision: Keep Query defaults in config, handle app focus in ApiProvider and coordinate Home through a screen hook. Rationale: Keep cache policy and screen orchestration out of HTTP and rendering code. Date: 2026-12-18.

- Decision: Share search timing, the location fallback and saved places in `usePlaceSuggestions`. Rationale: Search and Plan use the same query but handle field focus and selection differently. Date: 2026-12-18.
- Decision: Declare NativeWind’s existing JS runtime `react-native-css-interop@0.2.7` directly and include the existing type declaration. Rationale: Babel emits imports from the app. Metro needs to resolve them there. Keep the existing native versions and Metro configuration. Date: 2026-12-18.
- Decision: Apply the requested dependency fixes with `pnpm --filter @chidock/mobile exec expo install --fix --pnpm` and register `expo-status-bar` in `mobile/app.config.ts`. Rationale: Expo recommended compatible releases within SDK 58. This follow-up changes native dependencies and requires a new development build. Date: 2026-12-18.

## Outcomes & Retrospective

The initial move retains all 50 original test suites. The architecture review adds explicit import-boundary checks, an actual nearby-refresh camera check, a dedicated Results screen hook, and mirrored query tests. The follow-up review separated station freshness from HTTP, consolidated Home and search logic and verified an iOS export. All 20 Expo Doctor checks now pass. A native rebuild, simulator checks and the pull request remain.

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

Review baseline on 2026-12-18 with the same pnpm and Jest settings passed 57 suites and 362 tests, typecheck and lint. The provider and shared timer characterization tests passed before refactoring. The focused client tests observed zero callbacks for trip, nearby stations and station. The four new import samples all returned status 0 instead of 1.

The focused provider, Home and query run passed 21 tests. The Search, Plan, settings, Home and debounce run passed 44. The import suite now passes all 13 samples, including legal storage types.

`pnpm --filter @chidock/mobile exec expo export --platform ios --output-dir <temporary-directory> --max-workers 2` failed on `react-native-css-interop/jsx-runtime`, then bundled 1,992 modules after `expo install react-native-css-interop@0.2.7`. The export used offline mode and placeholder Firebase configuration. `pnpm --filter @chidock/mobile run doctor` passed 19 of 20 checks online. Expo flagged nine pre-existing versions (Expo, Router, Blur, Dev Client, Location, Status Bar, React Native, Screens and jest-expo). The new direct dependency was not flagged.

The final review run used `pnpm_config_verify_deps_before_run=false` with `pnpm --filter @chidock/mobile test --watchman=false --runInBand`. All 373 tests in 60 suites passed, including schema generation, journey selection, map ownership, Apple Maps links, location subscriptions and query behavior. `pnpm --filter @chidock/mobile typecheck`, `pnpm lint` and `git diff --check` passed. The manual iPhone walkthrough remains open.

After the SDK 58 dependency follow-up, `test/config/appConfig.test.ts` went from a missing `expo-status-bar` assertion to 19 passing tests. Expo Doctor passed 20/20 and the iOS export bundled 1,998 modules. All 374 tests in 60 suites passed along with typecheck, lint and `git diff --check`. Two pre-existing pnpm peer warnings remain for openapi-typescript with TypeScript and react-dom with React.

Installed versions are expo 58.1.4, expo-blur 58.0.7, expo-dev-client 58.0.23, expo-location 58.0.24, expo-router 58.1.1, expo-status-bar 58.0.6, react-native 0.88.2, react-native-screens 4.31.0 and jest-expo 58.0.17.

## Interfaces and Dependencies

Reuse FE-08 screens, Expo Router, TanStack Query 5, Zustand 5, AsyncStorage and `@chidock/shared/mobile`. Keep `useJourney` actions `setRequest`, `selectTrip`, `associateCommute` and `clear`. Keep `openAppleMaps(request: DirectionsRequest): Promise<void>`. Pass `onSnapshot(meta: SnapshotMeta, receivedAt: Date)` to `createApiClient`. The only new direct dependency is the existing NativeWind runtime. No new native modules, environment variables or cloud resources.
