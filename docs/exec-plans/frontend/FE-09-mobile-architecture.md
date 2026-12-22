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
- [x] (2026-12-19 22:50Z) Simplified `services/api/client.ts` (calling `createClient<paths>({ baseUrl })` without a custom `fetch` parameter, dropping `RawResult`, `withSnapshot`, `coordinate`, `onSnapshot`, and `now`, and checking `response.ok`), removed `snapshotStore`, `useSnapshotAge`, `snapshotAge`, and `snapshotTypes`, and wired Home, Results, and Settings `StationDataRow` directly to TanStack Query `snapshot` responses.
- [x] (2026-12-19 23:32Z) Simplified hooks from 15 to 10 and kept the 5 stores. Replaced `useApi` and `ApiProvider` with a lazy `api` export and `QueryProvider`, folded the 300 ms debounce into `usePlaceSearch` (removing `useDebouncedValue` and `usePlaceSuggestions`), inlined `useHomeScreen` and `useResultsScreen`, moved `useLaunchRouting` to `hooks/`, folded `utils/map/routeScene.ts` into `useRouteScene`, and split `useLocationPermission()` into a status selector and `requestLocationPermission()`. Updated the mobile guide, mobile README and living frontend plan paths.
- [x] (2026-12-20 00:05Z) Built route-scene markers with explicit pushes instead of conditional spreads. Characterized pickup, dropoff and commute-origin marker cases, then kept the same marker order.
- [x] (2026-12-20 18:26Z) Added automatic simulator launch to the mobile start script and updated the development instructions.
- [x] (2026-12-20 18:30Z) Replaced the glass theme's legacy iOS shadow styles with `boxShadow` and verified both styles with regression tests.
- [x] (2026-12-20 18:38Z) Enabled Source code explorer and verified the iOS development map with and without compression.
- [x] (2026-12-20 19:10Z) Removed the plain action exports `addCommute`, `renameCommute`, `deleteCommute` and `requestLocationPermission`. Callers now use the store's `getState()`, like the journey and map stores. Updated the mobile guide.
- [ ] Rebuild the iOS development client, complete simulator checks and finish the pull request.

## Surprises & Discoveries

Metro 0.88.2 returns indexed maps. Expo SDK 58's iOS explorer expects top-level sources, names and mappings.

The starting tree already contains the source moves and a combined journey store. ESLint reports three forbidden component imports from map state and helpers.

The review baseline had one moved test importing `@/components/route/SaveCommuteForm` instead of `@/components/commute/SaveCommuteForm`, plus an unused test helper. Jest reported 52 passing suites and one suite that could not load; TypeScript and lint failed on the same move errors. The focused tests passed after correcting them.

The initial import rules covered aliases but not nested relative imports. `test/config/importRules.test.ts` proved three violations were accepted: a component importing a screen, a utility importing a component, and source importing a test. Extending the relative patterns made all five allowed/forbidden samples pass.

The query and debounce tests were still mixed into utility test files. They now live under `test/hooks/queries/` and `test/hooks/`, matching their sources.

The move dropped `theme/` from the Tailwind `content` globs, so text-size classes used only by `theme/type.ts` were never generated and six `AppText` variants fell back to the default size. A new `AppText` test checks every variant's font size; it failed for Count, Maneuver, SheetTitle, Secondary, Caption and Overline. Tailwind now scans all of `src/`.

The API module owned a second subscription mechanism for snapshot age. Its tests mixed the timer, metadata ordering and age calculation. Services could import app stores, and the ESLint test restriction stopped at three parent directories.

Jest resolved NativeWind’s JSX runtime through a transitive dependency, but Metro could not resolve it from the map layout under pnpm. Exporting also rewrote tsconfig until its include list named `nativewind-env.d.ts` explicitly.

Expo could update package versions but could not register the status bar plugin in the dynamic TypeScript configuration. The focused config test reproduced the missing plugin.

Removing the snapshot store left `ApiContext` holding a static client with no React state. Nine test files mocked `@/hooks/useApi` and cast the result with `as unknown as`, while no test used the context provider. `useHomeScreen` and `useResultsScreen` each had one caller and no tests of their own, and `useDebouncedValue` and the undebounced `usePlaceSearch` were only called from `usePlaceSuggestions`.

FE-06 still placed its future `useTripController` in `hooks/screens/`. It now goes in `hooks/` beside `useLocationTracking`.

## Decision Log

- On 2026-12-21, moved the app's controls to SwiftUI and its floating surfaces to Liquid Glass at the owner's request, and rewrote the rule in `docs/agents/MOBILE.md` to match (TD-36). This adds `@expo/ui` and `expo-glass-effect` as direct dependencies, so it needs a new native build. The minimum iOS version is now 26, so no fallback is needed.
- On 2026-12-21, made buttons on glass panels, banners, cards and form sheets solid, following Apple's advice against stacking glass. Buttons that stand alone stay glass. iOS draws the glass behind a form sheet, so those screens are wrapped in `GlassSheet`. Also restored the 220-point limit on commute chip labels. This is a JavaScript-only change.
- On 2026-12-20, updated `mobile/metro.config.js` at the owner's request to flatten iOS development maps before compression using the existing `@jridgewell/trace-mapping` dependency. Release bundles stay unchanged.
- On 2026-12-20, declared `babel-preset-expo@~58.0.31` as a direct dev dependency of `@chidock/mobile` at the owner's request. The Codemagic release build failed with `Cannot find module 'babel-preset-expo'` because `mobile/babel.config.js` names the preset, but pnpm only installed it as a dependency of `expo`, so Node could not resolve it from `mobile/`. The range matches what `expo@58.1.4` already requires, and the lockfile keeps the same 58.0.31 release.
- On 2026-12-20, declared `@babel/plugin-transform-react-jsx@^7.29.7` as a direct dev dependency of `@chidock/mobile`. The next Codemagic release build failed with `Cannot find module '@babel/plugin-transform-react-jsx'` because `nativewind/babel` names that plugin as a string, and pnpm does not hoist it out of `babel-preset-expo`. The lockfile already had 7.29.7.

- Decision: Continue on the existing FE-09 branch. Rationale: Keep the uncommitted migration intact. Date: 2026-12-18.
- Decision: Extract Results coordination into `hooks/screens/useResultsScreen.ts` and split the shared search rows into PascalCase component files. Rationale: Complete the screen-hook and filename conventions without changing rider behavior. Date: 2026-12-18.
- Decision: Update living frontend ownership paths and FE-06's future work for the new stores, services, hooks and single location watch. Leave completed plan narratives as history. Rationale: Future agents must not reintroduce removed interfaces or duplicate subscriptions. Date: 2026-12-18.
- Decision: Pass a snapshot callback from ApiProvider to the HTTP client. Keep only the latest metadata and timing in a nonpersistent Zustand store, and share the clock across hook readers. Rationale: Preserve the app-wide newest-snapshot rule without coupling the service to a store or duplicating cached station and trip data. Date: 2026-12-18.
- Decision: Keep Query defaults in config, handle app focus in ApiProvider and coordinate Home through a screen hook. Rationale: Keep cache policy and screen orchestration out of HTTP and rendering code. Date: 2026-12-18.

- Decision: Share search timing, the location fallback and saved places in `usePlaceSuggestions`. Rationale: Search and Plan use the same query but handle field focus and selection differently. Date: 2026-12-18.
- Decision: Declare NativeWind’s existing JS runtime `react-native-css-interop@0.2.7` directly and include the existing type declaration. Rationale: Babel emits imports from the app. Metro needs to resolve them there. Keep the existing native versions and Metro configuration. Date: 2026-12-18.
- Decision: Apply the requested dependency fixes with `pnpm --filter @chidock/mobile exec expo install --fix --pnpm` and register `expo-status-bar` in `mobile/app.config.ts`. Rationale: Expo recommended compatible releases within SDK 58. This follow-up changes native dependencies and requires a new development build. Date: 2026-12-18.
- Decision: Simplify `services/api/client.ts` (calling `createClient<paths>({ baseUrl })` without injecting `fetch`, consolidating `send` into a single `try / catch / finally` with `response.ok`, and dropping `RawResult`, `withSnapshot`, `coordinate`, `onSnapshot`, and `now`) and delete `snapshotStore`, `useSnapshotAge`, `snapshotAge`, and `snapshotTypes`, reading `snapshot` directly from TanStack Query responses (`useNearbyStations` on Home and Settings `StationDataRow`, `useTripPlan` on Results). Rationale: Owner-approved simplification superseding the earlier `onSnapshot` callback store; keeps `client.ts` pure HTTP transport without generic path-indexing types or custom `fetch` parameters and avoids maintaining a separate store and 10-second clock for query metadata. Date: 2026-12-19.
- Decision: Export a lazily built `api` client from `services/api/client.ts`, keep `createApiClient` for client tests, and replace `ApiProvider` with `QueryProvider`, which only provides the query client and app focus. Rationale: The client is stateless after the snapshot store removal, and `jest.spyOn(api, ...)` is type checked where the old module mocks needed casts. Supersedes the 2026-12-18 ApiProvider decisions. Date: 2026-12-19.
- Decision: Debounce inside `usePlaceSearch` and delete `useDebouncedValue` and `usePlaceSuggestions`; Search and Plan read saved places and the location fallback themselves. Rationale: An undebounced call to the rate-limited place search becomes impossible, and three hook files become one. Supersedes the 2026-12-18 `usePlaceSuggestions` decision. Date: 2026-12-19.
- Decision: Inline `useHomeScreen` and `useResultsScreen` into their screens, move `useLaunchRouting` to `hooks/`, and remove `hooks/screens/`. Keep one `hooks/map/` scene hook per map screen, and fold the single-caller `utils/map/routeScene.ts` into `useRouteScene` as private helpers. Rationale: The screen hooks only handed values back to one caller, while the scene hooks keep the camera object stable so station polls and GPS ticks do not move a panned map. Supersedes the 2026-12-18 `useResultsScreen` decision. Date: 2026-12-19.
- Decision: Keep the five stores separate, and have `useLocationPermission()` return the status while `requestLocationPermission()` performs the request. Rationale: Settings and commutes persist under separate keys and schemas, location permission readers must not re-render on GPS fixes, and the old hook allocated a new object on every render although most callers read only the status. Date: 2026-12-19.
- Decision: Assemble route markers by pushing optional pickup, dropoff and origin pins onto an array. Rationale: The previous conditional spreads hid which markers were present and in what order. Date: 2026-12-20.
- On 2026-12-20, added Expo's `--ios` option to `mobile/package.json` so both the mobile `pnpm run start` command and the root `pnpm mobile` command launch the installed iOS development build.
- On 2026-12-20, switched glass surfaces and controls to `boxShadow` to keep their translucent backgrounds without triggering the legacy iOS shadow fallback. React Native sets the iOS layer radius to half the CSS blur radius, so the new blur values are twice the old native values.
- Decision: Move commute record building and rename relabeling into pure `buildCommute` and `renamedCommute` helpers in `utils/commutes/commuteRecord.ts`, and drop the sort in `addCommute`. Rationale: The owner asked for a readable `createCommutesStore`; a new commute always has the newest `createdAt`, so appending keeps creation order. The public store API and saved format are unchanged. Date: 2026-12-20.
- Decision: Request `min: 0` from the home map and draw working stations with 0 bikes as a hollow pill with a dashed gray outline (`MarkerTone.Empty`), even when the snapshot is stale. The results map is unchanged. The API change that allows `min=0` on `GET /v1/stations/nearby` only ships separately in PR #60 (`codex/nearby-min-zero`) and must deploy first, because the deployed API rejects `min=0` and the home map would show "Can't reach ChiDock". `mobile/src/services/api/schema.d.ts` here is already regenerated from that contract. Rationale: The owner asked for empty stations with their own marker and for the backend change in its own pull request. Supersedes the FE-04 decision that empty stations are not shown. Date: 2026-12-20.
- Decision: Stores export selector hooks only. Callers run actions through `getState()`, so `addCommute`, `renameCommute`, `deleteCommute` and `requestLocationPermission` are no longer exported. Rationale: The owner asked for one pattern across all stores. The exports only forwarded to store actions, and the factory-built stores must keep their actions inside the store for tests, so each export repeated a signature. Supersedes the `requestLocationPermission()` part of the 2026-12-19 store decision. Date: 2026-12-20.

## Outcomes & Retrospective

The initial move retains all 50 original test suites. The architecture review adds explicit import-boundary checks, an actual nearby-refresh camera check and mirrored query tests. The follow-up review separated station freshness from HTTP and verified an iOS export. All 20 Expo Doctor checks now pass. The hook review then removed wrapper hooks: a feature now goes from screen to one query hook and one map scene hook, with 10 hooks and 5 stores in total. A native rebuild, simulator checks and the pull request remain.

## Context and Orientation

Expo Router loads routes from `mobile/src/app/`. A scene describes the markers, lines and camera shown by the single MapCanvas. Screens can stay mounted behind another route. TanStack Query caches responses. Zustand stores shared app state. TD-22 through TD-26 and TD-28 in `docs/TECHNICAL_DECISIONS.md` describe the stack and privacy constraints.

## Plan of Work

Keep each route URL and the existing storage keys. Test overlapping map screens and late location events before changing those behaviors. Move map calculations to utilities, isolate shared types, and let one root hook manage the location watch. Share commute conversion and let screens call their query and map scene hooks directly. Exercise static import rules with allowed and forbidden samples.

## Concrete Steps

From the repo root run `pnpm --filter @chidock/mobile test --watchman=false --runInBand`, `pnpm --filter @chidock/mobile typecheck` and `pnpm lint`. Append a test filename to the Jest command for a focused run. Expect all tests and checks to pass after the fixes.

## Validation and Acceptance

Verify that background updates cannot replace the foreground scene, a sheet preserves the map, a nearby refresh leaves the camera alone and stopped watches ignore callbacks. Check journey selection, saving and clearing, Apple Maps source and mode, query windows and OpenAPI generation in the mobile suite. Check that ESLint rejects UI imports in utilities and test imports in source.

**Human steps** — In an iPhone development build, launch the app, check dark styling, grant and revoke location, open Home → Results → Route and back, save a commute and reopen it after relaunch. Check walking and cycling in Apple Maps.

## Idempotence and Recovery

Repeat the local checks after any change. If a move fails, move the file and its imports back together. No data migration or cloud operation is required.

## Artifacts and Notes

For Source code explorer, start Metro with `pnpm mobile`. Use Node fetch with the iOS Expo manifest's launch asset and replace `.bundle` with `.map`, keeping the query. Before the change, the check for HomeScreen.tsx in sourcesContent failed because only sections existed. Afterward, both default and identity encoding returned 2,148 sources with content, including HomeScreen.tsx. Mobile typecheck, 372 tests and lint passed. The simulator UI remains unverified.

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

After the API client and snapshot simplification on 2026-12-19: focused consumer tests (`test/utils/home/homeLogic.test.tsx`, `test/screens/home/HomeScreen.test.tsx`, `test/screens/results/ResultsScreen.test.tsx`, `test/screens/settings/SettingsAdditions.test.tsx`, `test/screens/settings/SettingsScreen.test.tsx`) first failed 8 of 50 assertions across 4 suites before wiring screens directly to query `snapshot` responses, then passed 50 of 50. After simplifying `client.ts` and deleting `snapshotStore`, `useSnapshotAge`, `snapshotAge`, `snapshotTypes`, and their 3 test suites, all 367 tests in 57 mobile suites passed, along with `tsc --noEmit`, `eslint .`, `prettier --check`, and `git diff --check`.

After the hook and store simplification on 2026-12-19, a behavior-preserving refactor: `test/hooks/queries/usePlaceSearch.test.tsx` now covers the 300 ms debounce formerly in `useDebouncedValue.test.tsx`, `test/components/providers/QueryProvider.test.tsx` covers focus forwarding, `test/services/api/client.test.ts` covers the lazy default client wiring, and the query and screen tests use `jest.spyOn(api, ...)`. `pnpm --filter @chidock/mobile test --watchman=false` passed all 367 tests in 56 suites, and `pnpm --filter @chidock/mobile typecheck`, `pnpm lint` and `git diff --check` passed. This change is TypeScript only and can ship as an OTA update; the earlier SDK 58 dependency change still needs the native rebuild above.

After simplifying route markers on 2026-12-20, a behavior-preserving refactor: `test/screens/route/RouteScreen.test.tsx` and `test/hooks/map/usePublishedScene.test.ts` passed 10 tests before the change. New characterization in `test/hooks/map/useRouteScene.test.ts` and the saved-commute route test passed against the spread version, then against the push version. `pnpm --filter @chidock/mobile exec jest --watchman=false` passed 370 tests in 57 suites, and `pnpm --filter @chidock/mobile typecheck`, `pnpm lint` and `git diff --check` passed. This change is TypeScript only and can ship as an OTA update.

For automatic simulator launch, an assertion on `scripts.start` first failed because `--ios` was missing, then passed after the change. `pnpm --filter @chidock/mobile run start --help` confirmed that the installed Expo CLI recognizes `--ios` and `--dev-client`. The local sandbox denied access to CoreSimulator, so the simulator launch remains unverified.

For the glass shadows, both cases in `test/theme/glass.test.ts` failed with the legacy props and passed after switching to `boxShadow`. All 372 tests in 58 mobile suites passed, as did mobile typecheck and scoped ESLint and Prettier checks. The latest repo-wide lint run reported an unrelated undefined `URL` in the working copy of `mobile/metro.config.js`. The rendered shadows and native warning output still need a simulator check.

## Interfaces and Dependencies

Reuse FE-08 screens, Expo Router, TanStack Query 5, Zustand 5, AsyncStorage and `@chidock/shared/mobile`. Keep `useJourney` actions `setRequest`, `selectTrip`, `associateCommute` and `clear`. Keep `openAppleMaps(request: DirectionsRequest): Promise<void>`. Read station `snapshot` metadata directly from TanStack Query responses. The only new direct dependency is the existing NativeWind runtime. No new native modules, environment variables or cloud resources.
