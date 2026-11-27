# FE-00: Mobile app foundation

- **Depends on:** EP-14 (backend MVP complete; EP-09 may still be `blocked`)
- **Branch:** `codex/fe-00-mobile-foundation`
- **Owns:** `apps/mobile/**` except the paths the frontend index assigns to FE-01 and FE-03 to FE-07; `docs/exec-plans/frontend/FE-00-mobile-foundation.md`; this plan's row in `docs/exec-plans/frontend/README.md`
- **May also edit:** `pnpm-workspace.yaml` (add `apps/*` to `packages`; add `allowBuilds` entries that `pnpm install` asks for); root `package.json` (Prettier globs gain `tsx`, scripts `mobile` and `ios`, dev dependency `eslint-plugin-react-hooks`); `eslint.config.js` (ignores and one block for the app); `.gitignore`; `.prettierignore`; the commands table in `AGENTS.md`
- **Human steps:** Yes. A person runs the one-time machine setup in [README.md](README.md#prerequisites-on-the-developer-machine) (select Xcode, install CocoaPods) before the native build checks.

## Purpose / Big Picture

After this plan, the repo contains a React Native app in `apps/mobile` that builds and runs in the iOS simulator. It does nothing useful yet: it shows a placeholder screen on the design's dark background with a glass "Where to?" bar and a blue "Use my location" button, built from the same pieces every later screen uses. The foundation every later frontend plan builds on is in place:

- One workspace package, `@chidock/mobile`, that `pnpm install`, `pnpm lint`, `pnpm typecheck`, and `pnpm test` cover from the repo root, so the existing PR checks (`scripts/ci/check.sh`) check the app without changes.
- The design's colors, type styles, sizes, and icons as code (`src/theme`, `src/ui`), matching [docs/design/README.md](../../design/README.md).
- Formatting and distance helpers that produce the design's strings ("210 m", "2.4 km", "14 min", "8:46 AM", "updated 40 s ago").
- `pnpm --filter @chidock/mobile run ios:check`, which generates the native iOS project from scratch and compiles it for the simulator without credentials, printing `PASS ios build`.

To see it working: `pnpm ios` opens the simulator with the placeholder screen, and `pnpm test` runs the app's Jest suite alongside the backend's Vitest suites.

## Progress

- [x] (2026-11-27 04:06Z) The owner confirmed EP-14 is complete and its index row is now `done`; created `codex/fe-00-mobile-foundation` from up-to-date `main`; baseline `bash scripts/ci/check.sh` exited 0.
- [x] (2026-11-27 05:00Z) (Human) The owner selected Xcode, installed CocoaPods and Watchman, and completed the native toolchain setup.
- [x] (2026-11-27 04:14Z) Workspace package and Expo/Jest/TypeScript configuration installed; the Jest smoke test passed (1 suite, 1 test).
- [x] (2026-11-27 04:16Z) App config: red 3 failed tests on the stub, green 3 passed tests with the full config.
- [x] (2026-11-27 04:18Z) Formatting helpers: red 14 failed assertions against stubs, green 14 passed tests.
- [x] (2026-11-27 04:19Z) Geo helpers and shared-selection parity: red 12 failed / 2 passed, green 14 passed tests.
- [x] (2026-11-27 04:25Z) Theme tokens and UI primitives: red 7 failed assertions against null components, green 7 passed tests.
- [x] (2026-11-27 04:26Z) Added the Expo Router shell and placeholder screen.
- [x] (2026-11-27 04:29Z) Integrated root lint, Prettier, ESLint React Hooks rules, ignore files, and scripts; `pnpm lint` and `pnpm typecheck` pass.
- [x] (2026-11-27 04:31Z) Created `scripts/ios-build-check.sh`; native config generation and a 1,255-module iOS Metro export passed.
- [x] (2026-11-27 05:00Z) (Human) The owner confirmed `ios:check` ended with `PASS ios build`; `pnpm ios` launched the placeholder and the supplied simulator screenshot matches the required dark background, glass search bar, and accent button.
- [x] (2026-11-27 04:34Z) Added the local Xcode simulator guide; lint, typecheck, all unit suites, Expo Doctor (20/20), Metro startup, and `scripts/ci/check.sh` passed; generated paths are ignored.
- [x] (2026-11-27 04:40Z) Expanded the guide with the daily Metro + Xcode Debug workflow, a visible-text Fast Refresh check, and connection/cache troubleshooting.
- [x] (2026-11-27 04:39Z) Clean-clone frozen install, app tests, and typecheck passed; opened pull request #31. Native acceptance remains unchecked above.

## Surprises & Discoveries

- `expo install` generated an `app.json` containing only its automatically selected plugins. It was removed after `app.config.ts` became the single native configuration source, as required by TD-22.
- pnpm 11 initially rejected the install because `@parcel/watcher@2.6.0` has a build script. Allowing that script succeeded; Expo's CLI also added exact versions to `minimumReleaseAgeExclude` in `pnpm-workspace.yaml` during installation.
- pnpm reports one peer warning: the Expo CLI's transitive `react-dom@19.3.1` wants `react ^19.3.1`, while SDK 58 pins the app to `react@19.3.0`. Expo Doctor nevertheless passes all 20 checks, so the SDK-pinned React version remains unchanged.
- React Native Testing Library 14's `render` and `fireEvent` methods are asynchronous, and its old `UNSAFE_queryByType` helper no longer exists. Tests use awaited async APIs and host-tree queries. Also, `react-native-svg` places drawing elements under one native `RNSVGGroup`, so the icon-child assertions inspect that group.
- The plan's `doctor` script initially could not run because `expo-doctor` was not listed as a dependency. After adding it, Doctor requested `expo ~58.1.0` rather than the initially installed 58.0.26; the SDK-compatible upgrade passes.
- Before the human setup, `xcodebuild` pointed to Command Line Tools and `pod` was absent. The owner subsequently completed setup and the native build passed. During compilation, React Native prebuilt headers emitted `@deprecated` documentation warnings and `react-native-screens` emitted property-synthesis and unused-variable warnings; these third-party warnings did not fail the build.

## Decision Log

- Decision: Expo SDK 58 (React Native 0.88, React 19.3) with Expo Router and Continuous Native Generation: the `ios/` folder is generated by `expo prebuild` and never committed; native settings live in `app.config.ts` and config plugins. Rationale: TD-22; Expo is the React Native team's recommended framework, and generated native projects avoid hand-maintaining Xcode files. Date: 2026-11-26.
- Decision: Minimum iOS version 18.4. Rationale: TD-23; the product spec's per-leg "Navigate" handoff opens Apple Maps in cycling mode, which a URL can do only on iOS 18.4 and later; older versions would need a custom native module. Date: 2026-11-26.
- Decision: Dark appearance only (`userInterfaceStyle: 'dark'`), metric units, and the system font. Rationale: TD-23; every screen in the design is dark and uses metres and kilometres. Date: 2026-11-26.
- Decision: Jest with the `jest-expo` preset and React Native Testing Library for the app, while the backend keeps Vitest. Rationale: TD-24; `jest-expo` supplies the React Native transforms and native-module mocks that Vitest lacks. Date: 2026-11-26.
- Decision: The app keeps its own copy of the station-selection constants (400 m, 1.5 km, thresholds 1 to 20, default 2) in `src/geo/constants.ts`, and a Jest test compares them with `packages/shared/src/selection.ts`. Rationale: `@chidock/shared` exports Node-style TypeScript source (`.js` import suffixes) or a build output; bundling it into the app would couple Metro to the backend build. The parity test catches drift. Date: 2026-11-26.
- Decision: Libraries that Expo manages are installed with `expo install`, which picks the version matching the SDK, rather than the latest release of the major version (PLANS.md rule 11). Rationale: Expo tests each SDK against specific native library versions; mismatches break native builds. Date: 2026-11-26.
- Decision: No macOS job in GitHub Actions; native builds are checked locally with `ios:check` in each frontend plan and by EAS Build in FE-07. Rationale: TD-24; macOS runner minutes are expensive on private repositories, and the JavaScript checks already run in `scripts/ci/check.sh`. Date: 2026-11-26.
- Decision: Map panels are fixed-height and not draggable, so the app omits the decorative grabber bar that the design draws on them; native sheets (Settings, search) keep the iOS grabber. Rationale: a grabber that does not drag misleads; draggable sheets would add Reanimated and a sheet library for little v1 value. Date: 2026-11-26.
- Decision: Allow `@parcel/watcher`'s install script in `allowBuilds`. Rationale: the package needs its install step to select or build its native file-watching binding; all other blocked build policies remain unchanged. Date: 2026-11-27.
- Decision: Keep the pnpm-generated `minimumReleaseAgeExclude` entries for the Expo packages installed inside the repository's minimum-release-age window. Rationale: `expo install` added the exact versions automatically and a clean frozen-lockfile install must resolve the same SDK-matched versions. Date: 2026-11-27.
- Decision: Add `expo-doctor` as an app dev dependency and use `expo@~58.1.0`. Rationale: the checked-in `doctor` script needs its executable, and Doctor identifies 58.1.0 as the compatible SDK 58 patch release; all 20 checks then pass. Date: 2026-11-27.
- Decision: Add `apps/mobile/README.md` and link it from the root `README.md`, which is outside the plan's original integration list. Rationale: the owner asked for local Xcode simulator instructions during implementation and then requested explicit Fast Refresh guidance; the guide covers terminal and manual Xcode workflows, watch mode, and a concrete reload verification. Date: 2026-11-27.

## Outcomes & Retrospective

The mobile foundation is complete: the workspace app, design tokens and primitives, formatting and geo helpers, placeholder route, local simulator and Fast Refresh guide, and native build script are in place. The full CI script passes, Expo Doctor reports 20/20 checks, the owner confirmed `PASS ios build`, and the simulator screenshot satisfies the placeholder acceptance criteria. FE-00 is `done`.

The main implementation lesson is to validate SDK tooling early: Doctor caught the Expo patch mismatch, and React Native Testing Library 14 required asynchronous tests and host-tree queries rather than the older synchronous API assumed by the plan.

## Context and Orientation

ChiDock helps Chicago commuters find a Divvy bike near them and an open dock near their destination (`docs/PRODUCT_SPEC.md`). The backend is complete: a Fastify API in `services/api` (contract in `docs/api/openapi.json`), a refresh job in `services/refresh-job`, and shared logic in `packages/shared`. This plan starts the iOS app.

**The repo today.** A pnpm workspace (`pnpm-workspace.yaml` lists `packages/*`, `services/*`, `e2e`). Root scripts run in every package: `pnpm typecheck` runs each package's `typecheck` script, and `pnpm test` runs each `test` script. `pnpm lint` runs ESLint (flat config in `eslint.config.js`, typescript-eslint, Prettier compatibility) and `prettier --check` over `**/*.{ts,js,mjs,json,yaml,yml}`; `.tsx` files are not yet included. `scripts/ci/check.sh` runs install, lint, typecheck, test, and integration tests; the GitHub Actions `pr-checks` workflow runs it on Ubuntu. `tsconfig.base.json` targets Node (`module: NodeNext`), so the app does not extend it. Node 24 is the supported runtime (`.nvmrc`); Node 26 also works locally.

**Terms.**

- **Expo** is a framework and toolchain for React Native. An Expo **SDK** version pins compatible versions of React Native and Expo's native libraries.
- **Expo Router** maps files under `apps/mobile/app/` to screens: `app/index.tsx` is the first screen, `app/_layout.tsx` wraps every screen.
- **Continuous Native Generation (CNG)**: `expo prebuild` writes the Xcode project into `apps/mobile/ios/` from `app.config.ts`; the folder is disposable and gitignored.
- **Development build**: an app binary containing `expo-dev-client` that loads JavaScript from the Metro bundler (`expo start`). Expo Go is not used because later plans add native modules (maps, Firebase).
- **Metro**: React Native's JavaScript bundler.
- **Jest / jest-expo / React Native Testing Library**: the app's unit test runner, its Expo preset, and helpers for rendering components in tests without a simulator.

**Design.** [docs/design/README.md](../../design/README.md) lists every color, type style, size, and icon used here; the screenshots are in `docs/design/screens/`. Rules from `docs/agents/STYLE.md` apply: short comments and string enums instead of string-literal unions.

**Machine.** On 2026-11-26 Xcode was installed but not selected, and CocoaPods was missing (see the frontend index prerequisites). `xcodebuild` and the simulator cannot run inside the agent sandbox; run them outside it. They need no credentials.

## Plan of Work

**Workspace.** Add `apps/*` to `packages` in `pnpm-workspace.yaml`. Create `apps/mobile/package.json` with `"name": "@chidock/mobile"`, `"private": true`, `"main": "expo-router/entry"`, and scripts:

| Script | Command |
| --- | --- |
| `start` | `expo start --dev-client` |
| `ios` | `expo run:ios` |
| `ios:check` | `bash scripts/ios-build-check.sh` |
| `typecheck` | `tsc -p tsconfig.json --noEmit` |
| `test` | `jest` |
| `doctor` | `expo-doctor` |

Install `expo@~58` with `pnpm --filter @chidock/mobile add expo@~58`, then the rest through `expo install` so versions match the SDK: `expo-router`, `expo-dev-client`, `expo-constants`, `expo-linking`, `expo-status-bar`, `expo-system-ui`, `expo-build-properties`, `expo-blur`, `expo-linear-gradient`, `react`, `react-native`, `react-native-safe-area-context`, `react-native-screens`, `react-native-svg`; dev dependencies `jest-expo`, `jest`, `@types/jest`, `@testing-library/react-native`, `typescript`, `@types/react`, and `expo-doctor` (the last installed with `pnpm add -D` because it is a standalone development tool). If pnpm 11 reports blocked build scripts, add each named package to `allowBuilds` in `pnpm-workspace.yaml` with `true` only if the package needs its script to work (record each in the Decision Log), otherwise `false`.

Expo SDK 52 and later configure Metro for monorepos automatically. Add `apps/mobile/metro.config.js` (from `expo/metro-config`'s `getDefaultConfig`) only if bundling fails to resolve a workspace or pnpm path, and record why. If a native module fails to autolink because pnpm did not hoist it, add it as a direct dependency of `@chidock/mobile`; do not switch the whole workspace to a hoisted `node-linker`.

**TypeScript and Jest.** `apps/mobile/tsconfig.json` extends `expo/tsconfig.base` and sets `strict`, `noUncheckedIndexedAccess`, and `noImplicitOverride`; it includes `**/*.ts`, `**/*.tsx`, `.expo/types/**/*.ts`, and `expo-env.d.ts`. `apps/mobile/jest.config.js` uses `preset: 'jest-expo'`, `testMatch: ['<rootDir>/test/**/*.test.ts?(x)']`, a `moduleNameMapper` that maps relative `.js` imports to extensionless ones (for the `@chidock/shared` parity test), and the pnpm-aware `transformIgnorePatterns` from Artifacts and Notes.

**App config** (`apps/mobile/app.config.ts`, typed `ExpoConfig`): `name: 'ChiDock'`, `slug: 'chidock'`, `scheme: 'chidock'`, `version: '0.1.0'`, `orientation: 'portrait'`, `userInterfaceStyle: 'dark'`, `backgroundColor: '#1C1F25'`, `platforms: ['ios']`, `ios.bundleIdentifier: 'com.jacobrubin.chidock'` (the bundle ID Terraform registers with Firebase, `terraform/modules/environment/variables.tf`), `ios.supportsTablet: false`, `ios.infoPlist.ITSAppUsesNonExemptEncryption: false`, plugins `expo-router` and `['expo-build-properties', { ios: { deploymentTarget: '18.4' } }]`, and `experiments.typedRoutes: true`. Later plans add plugins and fields to this file.

**Constants and geo** (`src/geo/`):

- `constants.ts`: `NEAR_RADIUS_METERS = 400`, `SERVICE_AREA_RADIUS_METERS = 1500`, `DEFAULT_THRESHOLD = 2`, `MIN_THRESHOLD = 1`, `MAX_THRESHOLD = 20`, `STALE_AFTER_SECONDS = 600`, `LOOP: LatLng = { lat: 41.8781, lng: -87.6298 }` (the API's default search bias).
- `types.ts`: `interface LatLng { lat: number; lng: number }`.
- `distance.ts`: `haversineMeters(a: LatLng, b: LatLng): number` (Earth radius 6,371,000 m, matching `EARTH_RADIUS_METERS` in `packages/shared/src/geo.ts`).
- `direction.ts`: `enum CompassDirection { North = 'north', Northeast = 'northeast', East = 'east', Southeast = 'southeast', South = 'south', Southwest = 'southwest', West = 'west', Northwest = 'northwest' }` and `compassDirection(from: LatLng, to: LatLng): CompassDirection` using the initial bearing rounded to the nearest 45°. FE-05 uses it for "You're 3.1 km south".

**Formatting** (`src/format/`). Every function is pure; the exact outputs are the tests.

| Function | Rule | Examples |
| --- | --- | --- |
| `formatDistance(meters)` | Below 1000: round to the nearest 10 m, minimum 10 → `"<n> m"`. Otherwise one decimal → `"<n.n> km"` | 207 → `210 m`; 4 → `10 m`; 995 → `1.0 km`; 2412 → `2.4 km` |
| `formatMinutes(seconds)` | `max(1, round(seconds / 60))` → `"<n> min"` | 0 → `1 min`; 170 → `3 min`; 840 → `14 min` |
| `minutes(seconds)` | Same number without the unit | 840 → `14` |
| `formatClock(date, options?)` | `Intl.DateTimeFormat(options.locale, { hour: 'numeric', minute: '2-digit', timeZone: options.timeZone })` | `2026-11-26T14:46:00Z`, en-US, America/Chicago → `8:46 AM` |
| `formatAge(seconds)` | Below 15 → `just now`; below 60 → round down to 10 s, `"<n> s ago"`; below 3600 → `"<n> min ago"` (rounded down); otherwise `"<n> h ago"` | 4 → `just now`; 43 → `40 s ago`; 840 → `14 min ago`; 7300 → `2 h ago` |
| `formatCount(n, singular, plural)` | `"<n> <singular>"` when n is 1, else plural | `(1, 'bike', 'bikes')` → `1 bike`; `(6, 'open dock', 'open docks')` → `6 open docks` |

**Theme** (`src/theme/`): `colors.ts` exports `colors`, an object with exactly the names and values in the Colors table of [docs/design/README.md](../../design/README.md); `type.ts` exports `enum TextVariant { LargeTitle = 'largeTitle', Count = 'count', Maneuver = 'maneuver', SheetTitle = 'sheetTitle', Headline = 'headline', Body = 'body', BodySmall = 'bodySmall', Secondary = 'secondary', Caption = 'caption', Overline = 'overline' }` and `textStyles: Record<TextVariant, TextStyle>` from the Type table; `layout.ts` exports `layout` with the Layout section's numbers (`screenMargin: 16`, `controlGap: 10`, `searchBarHeight: 54`, `topBarHeight: 50`, `chipHeight: 40`, `panelInset: 8`, `panelRadius: 42`, `cardRadius: 24`, `buttonHeight: 54`, `closeButtonSize: 32`, `maneuverTileSize: 50`); `glass.ts` exports the glass gradient, border, and shadow values.

**UI primitives** (`src/ui/`), each with an `accessibilityLabel` or visible text, and `maxFontSizeMultiplier={1.3}` on text so Dynamic Type grows text without breaking the layout:

- `AppText`: `{ variant?: TextVariant; color?: string } & TextProps`; default `Body` in `textPrimary`; `Overline` uppercases its text.
- `Icon`: `enum IconName` with one member per row of the design's Icons table (values are the camel-case names, for example `IconName.TurnRight = 'turnRight'`), props `{ name: IconName; size?: number (default 22); color?: string; strokeWidth?: number }`; draws the paths with `react-native-svg`.
- `GlassSurface`: `expo-blur` `BlurView` (`tint="dark"`, intensity 40) under an `expo-linear-gradient` overlay with the glass colors, 1-point border, and shadow; props `{ radius: number; style?; children }`.
- `Button`: `enum ButtonKind { Primary = 'primary', Secondary = 'secondary', Text = 'text' }`; props `{ kind?: ButtonKind; label: string; icon?: IconName; trailingIcon?: IconName; onPress: () => void; disabled?: boolean; accessibilityLabel?: string }` (`icon` before the label, as in "Start trip"; `trailingIcon` after it, as the chevron in "See route"). Primary is 54 high, radius 27, `accent` fill, white 17 / 600 label; Secondary uses `fillControl`; Text is `accentText` 16 / 600 without a background. Disabled buttons render at 40% opacity and ignore presses.
- `IconButton`: round glass button, props `{ icon: IconName; size?: 50 | 54; onPress; accessibilityLabel: string }`.
- `Card`: `fillCard` background, radius 24, padding 12 / 14.
- `Panel`: the bottom panel container: glass, inset 8 from the sides and from the bottom safe-area edge, radius 42, padding 10 / 14 / 16, 10-point gaps.
- `Banner`: `enum BannerTone { Info = 'info', Warning = 'warning', Riding = 'riding', Dropoff = 'dropoff' }`; props `{ tone; icon: IconName; title: string; body?: string; actionLabel?: string; actionIcon?: IconName; onAction?: () => void; linkLabel?: string; onLink?: () => void }`. An action with `actionLabel` renders as a small pill button ("OK", "Got it"); an action with only `actionIcon` renders as a 36-point round button (the stale-data refresh button); `linkLabel` renders as an `accentText` text link under the body. Warning uses the warning gradient and border with a `warning` icon; Info uses glass; Riding and Dropoff use glass with a 36-point round icon on `riding` or `dropoff`.

**Router shell and placeholder.** `app/_layout.tsx` wraps the app in `SafeAreaProvider`, sets a light status bar, and renders an Expo Router `Stack` with `headerShown: false` and `contentStyle: { backgroundColor: colors.mapBase }`. `app/index.tsx` is a placeholder that FE-04 deletes: on `mapBase`, a `GlassSurface` "Where to?" bar with the `search` icon (not pressable), the app name in `SheetTitle`, and a Primary `Button` "Use my location" with the `locate` icon that does nothing.

**Native build check** (`apps/mobile/scripts/ios-build-check.sh`): runs `pnpm exec expo prebuild --platform ios --clean`, then `xcodebuild -workspace ios/ChiDock.xcworkspace -scheme ChiDock -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO -quiet build`, then prints `PASS ios build`; it exits non-zero on any failure. It changes directory to `"$(dirname "$0")/.."` first. Every later frontend plan runs it.

**Root integration.** In root `package.json`, change both Prettier globs to `"**/*.{ts,tsx,js,mjs,json,yaml,yml}"` and add `"mobile": "pnpm --filter @chidock/mobile run start"` and `"ios": "pnpm --filter @chidock/mobile run ios"`. Add `eslint-plugin-react-hooks@^7` as a root dev dependency. In `eslint.config.js`, add `apps/mobile/ios/**`, `apps/mobile/.expo/**`, and `apps/mobile/expo-env.d.ts` to `ignores`; add a block for `apps/mobile/**/*.{ts,tsx}` that applies the React Hooks recommended rules; add a block for `apps/mobile/*.js` with `sourceType: 'commonjs'` and Node globals (`module`, `require`, `__dirname`). Add `apps/mobile/ios/`, `apps/mobile/.expo/`, `apps/mobile/expo-env.d.ts`, and `*.ipa` to `.gitignore`, and the first two to `.prettierignore`. Add rows for `pnpm mobile` ("Start Metro for the iOS development build") and `pnpm ios` ("Build and run the app in the iOS simulator") to the `AGENTS.md` commands table.

**Red-green increments.** (1) `test/config/appConfig.test.ts` imports `app.config.ts` and asserts the bundle ID, dark appearance, iOS-only platform, and the `deploymentTarget: '18.4'` plugin entry; red against a stub exporting `{ name: 'ChiDock', slug: 'chidock' }`. (2) `test/format/*.test.ts` asserts every example in the Formatting table; red against stubs that return `''`, so each test fails on an assertion (`Expected: "210 m" Received: ""`) rather than on a thrown error, which `docs/agents/TESTING.md` does not count as red. (3) `test/geo/*.test.ts`: haversine agrees with `haversineMeters` from `packages/shared/src/geo.ts` within 0.5 m for three Chicago pairs; `compassDirection` returns `South` for a point 3 km due south; `constants.test.ts` asserts the five shared constants equal the exports of `packages/shared/src/selection.ts` (red with a stub of `0`s). (4) `test/ui/*.test.tsx`: `Button` calls `onPress` once when pressed and never when disabled; `Icon` renders the expected number of SVG children for `IconName.Bike` (3) and `IconName.Locate` (1); `Banner` renders its title, body, and action, and calls `onAction`; `AppText` with `Overline` renders uppercase. Red against components that render `null`.

## Concrete Steps

Run from the repo root unless noted.

```sh
git switch main && git pull --ff-only && git switch -c codex/fe-00-mobile-foundation
bash scripts/ci/check.sh                       # baseline, expect exit 0
pnpm --filter @chidock/mobile add expo@~58     # after creating apps/mobile/package.json
cd apps/mobile
pnpm exec expo install expo-router expo-dev-client expo-constants expo-linking expo-status-bar expo-system-ui expo-build-properties expo-blur expo-linear-gradient react react-native react-native-safe-area-context react-native-screens react-native-svg
pnpm exec expo install jest-expo jest @types/jest @testing-library/react-native typescript @types/react -- -D
cd ../..
pnpm --filter @chidock/mobile add -D expo-doctor
pnpm add -D -w eslint-plugin-react-hooks@^7
pnpm --filter @chidock/mobile test             # red runs, then green runs
```

Expected red output: every new test fails on an assertion (for example `Expected: "210 m" Received: ""`) and none fails to load; green: the Jest summary reports every test passed. Then, outside the agent sandbox:

```sh
pnpm --filter @chidock/mobile run ios:check    # ends with: PASS ios build
pnpm ios                                       # launches the simulator
xcrun simctl io booted screenshot /tmp/fe-00-placeholder.png
```

**Human steps** (before the native checks, once per machine): the commands in [README.md](README.md#prerequisites-on-the-developer-machine).

## Validation and Acceptance

1. `pnpm install --frozen-lockfile` succeeds from a clean clone.
2. `pnpm lint`, `pnpm typecheck`, and `pnpm test` exit 0; `pnpm test` output includes the app's Jest summary with every test in `apps/mobile/test` passing, and the backend suites unchanged.
3. `bash scripts/ci/check.sh` exits 0 (it runs integration tests too; Java 21 is required, as before).
4. `pnpm --filter @chidock/mobile run doctor` prints no failed checks (it fetches Expo's compatibility data, so it needs network access).
5. `pnpm --filter @chidock/mobile run ios:check` prints `PASS ios build`.
6. `pnpm ios` launches the app in an iOS 18.4+ simulator; the screenshot shows the dark background, a glass "Where to?" bar, and a blue "Use my location" button whose color, height, and corner radius match `docs/design/screens/00-first-launch.png`. Record the screenshot path and a one-line comparison in Artifacts and Notes.
7. Red and green evidence for each increment in Plan of Work is recorded in Progress and Artifacts and Notes.
8. `git status --ignored` shows `apps/mobile/ios/` and `apps/mobile/.expo/` as ignored, never as untracked.

## Idempotence and Recovery

Every step is repeatable. `expo prebuild --clean` deletes and regenerates `apps/mobile/ios/`, so a broken native project is fixed by rerunning `ios:check`. If `pnpm install` leaves the lockfile in a bad state, restore it from `main` and rerun `pnpm install` (rule 10). If a simulator misbehaves, `xcrun simctl shutdown all && xcrun simctl erase all` resets it. Nothing in this plan touches cloud resources.

## Artifacts and Notes

pnpm-aware Jest transform pattern (from the jest-expo documentation, with the `.pnpm` segment):

```js
transformIgnorePatterns: [
  'node_modules/(?!(?:.pnpm/)?((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|react-native-svg))',
],
```

Installed versions: `expo` 58.1.0; `react-native` 0.88.1; `react` 19.3.0; `expo-router` 58.0.33; `jest-expo` 58.0.16; `jest` 30.5.2; `@testing-library/react-native` 14.1.0; `react-native-svg` 15.16.0; `expo-blur` 58.0.6; `expo-doctor` 1.21.8; `eslint-plugin-react-hooks` 7.1.1.

Red-green evidence:

| Increment | Red | Green |
| --- | --- | --- |
| Workspace smoke test | Not applicable; tooling check | 1 suite, 1 test passed |
| App config | 3 failed assertions | 3 tests passed |
| Formatting | 3 suites, 14 tests failed (`Expected: "210 m" Received: ""`) | 3 suites, 14 tests passed |
| Geo and shared parity | 3 suites, 12 failed / 2 passed | 3 suites, 14 tests passed |
| UI primitives | 4 suites, 7 failed assertions against null components | 4 suites, 7 tests passed |

Final unit run: app 12 suites / 39 tests passed; shared 7 / 155; API 28 / 261; refresh job 7 / 64; e2e helpers 7 / 81. `pnpm lint` and `pnpm typecheck` exited 0. `bash scripts/ci/check.sh` exited 0, including integration tests. `expo-doctor` reported `20/20 checks passed. No issues detected!`

`expo prebuild --platform ios --clean --no-install` generated the native project successfully. The generated project contains `PRODUCT_BUNDLE_IDENTIFIER = "com.jacobrubin.chidock"`, target-level `IPHONEOS_DEPLOYMENT_TARGET = 18.4`, `UIUserInterfaceStyle = Dark`, and `ITSAppUsesNonExemptEncryption = false`. `expo export --platform ios` bundled 1,255 modules successfully. Offline Metro startup reached `Waiting on http://localhost:8099` before the expected `simctl` failure from the unselected Xcode installation.

`git status --short --ignored apps/mobile` showed `!! apps/mobile/ios/`, `!! apps/mobile/.expo/`, `!! apps/mobile/dist/`, and `!! apps/mobile/expo-env.d.ts`.

A clean clone of the branch completed `pnpm install --frozen-lockfile` in 4.9 seconds; the app then passed all 12 suites / 39 tests and typecheck in that clone.

Native acceptance: the owner reported that `pnpm --filter @chidock/mobile run ios:check` ended with `PASS ios build`. The third-party React Native and `react-native-screens` compiler warnings did not fail the build.

Simulator screenshot: `/tmp/fe-00-placeholder.png` (copied from the owner-supplied `Screenshot iPhone 18 Pro 11-26-2026 at 10.58.17 PM.png`, 1206 × 2622). Comparison with `docs/design/screens/00-first-launch.png`: the placeholder is intentionally simpler than the full first-launch design, but its required pieces match: dark `#1C1F25` background, a rounded glass `Where to?` bar with search icon, centered `ChiDock` title, and an accent-blue 54-point `Use my location` button with radius 27, white label, and locate icon.

Pull request: [#31](https://github.com/jacob-rubin/chidock/pull/31).

## Interfaces and Dependencies

At completion these exist and later plans rely on them:

- Package `@chidock/mobile` at `apps/mobile`, scripts `start`, `ios`, `ios:check`, `typecheck`, `test`, `doctor`; root scripts `mobile` and `ios`.
- `apps/mobile/app.config.ts` (default export `ExpoConfig`) with bundle ID `com.jacobrubin.chidock`, scheme `chidock`, iOS deployment target 18.4, dark only.
- `src/geo/constants.ts`: `NEAR_RADIUS_METERS`, `SERVICE_AREA_RADIUS_METERS`, `DEFAULT_THRESHOLD`, `MIN_THRESHOLD`, `MAX_THRESHOLD`, `STALE_AFTER_SECONDS`, `LOOP`. `src/geo/types.ts`: `LatLng`. `src/geo/distance.ts`: `haversineMeters`. `src/geo/direction.ts`: `CompassDirection`, `compassDirection`.
- `src/format/index.ts` re-exporting `formatDistance`, `formatMinutes`, `minutes`, `formatClock`, `formatAge`, `formatCount`.
- `src/theme/`: `colors`, `TextVariant`, `textStyles`, `layout`, `glass`.
- `src/ui/`: `AppText`, `Icon` and `IconName`, `GlassSurface`, `Button` and `ButtonKind`, `IconButton`, `Card`, `Panel`, `Banner` and `BannerTone`.
- `apps/mobile/scripts/ios-build-check.sh` printing `PASS ios build`.
- Libraries: `expo@~58` and the SDK-matched packages listed in Plan of Work; dev: `jest-expo`, `jest`, `@testing-library/react-native`, `expo-doctor`; root dev: `eslint-plugin-react-hooks@^7`.
- Depends on EP-14 only for sequencing (owner requirement 1); this plan calls no API.

