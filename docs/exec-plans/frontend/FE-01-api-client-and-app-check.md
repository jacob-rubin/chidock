# FE-01: API client, App Check, and error states

- **Depends on:** FE-00
- **Branch:** `codex/fe-01-api-client-and-app-check`
- **Owns:** `apps/mobile/src/api/**`, `apps/mobile/src/appcheck/**`, `apps/mobile/src/config/**`, `apps/mobile/src/ui/ServerErrorCard.tsx`, `apps/mobile/firebase/**`, `apps/mobile/.env.example`, `apps/mobile/test/api/**`, `apps/mobile/test/appcheck/**`, `apps/mobile/test/config/env.test.ts`, `apps/mobile/test/ui/ServerErrorCard.test.tsx`; this plan and its row in `docs/exec-plans/frontend/README.md`
- **May also edit:** `apps/mobile/package.json` (dependencies and an `api:types` script); `apps/mobile/app.config.ts` (Firebase plugins, `ios.googleServicesFile`, `extra`, development-only local networking, `useFrameworks`); `apps/mobile/app/_layout.tsx` (initialize App Check and add the API provider); `apps/mobile/app/index.tsx` (FE-00's placeholder: a connection status line); `apps/mobile/test/config/appConfig.test.ts`; `.gitignore`, `.prettierignore`, and `eslint.config.js` (ignore rules for the generated schema, local Firebase files, and `apps/mobile/.env`)
- **Human steps:** Yes. A person downloads the dev Firebase config file and registers an App Check debug token for the simulator.

## Purpose / Big Picture

After this plan, the app can talk to the ChiDock API. Every request carries a Firebase App Check token, every failure is turned into one of a few kinds the UI can explain, and the "Can't reach ChiDock" card from the design (`docs/design/screens/edge-server-unreachable.png`) exists as a reusable component.

To see it working: run the app in the simulator against the dev API. FE-00's placeholder screen now shows "Connected · data updated 40 s ago" (from `GET /v1/stations/nearby` around the Loop). With the network off, it shows the "Can't reach ChiDock" card; "Try again" recovers once the network is back. Without a registered debug token, it shows "Can't verify this app".

## Progress

- [x] (2026-11-27 16:40Z) FE-00 merged to `main` in pull request #31 (its index row is `done`); fast-forwarded `main` to `b3316ed` and created `codex/fe-01-api-client-and-app-check`. Baseline `pnpm test` exits 0 outside the sandbox (app 11 suites / 39 tests; shared 156, e2e 81, refresh job 64, API 261).
- [x] (2026-11-27 16:48Z) Installed `openapi-fetch`, `@tanstack/react-query`, `@react-native-firebase/app`, `@react-native-firebase/app-check`, and `openapi-typescript` (versions in Artifacts and Notes).
- [x] (2026-11-27 16:49Z) Generated API types: red 1 failed ("src/api/schema.d.ts is out of date: run pnpm --filter @chidock/mobile run api:types") against an empty `schema.d.ts`; `api:types` wrote 575 lines; green 1 passed.
- [x] (2026-11-27 16:50Z) Wire enums: red 5 failed (each value list differed from the document's) with empty enums; green 5 passed.
- [x] (2026-11-27 16:52Z) App config resolution and `getAppConfig`: red 14 failed / 3 passed against stubs (the passes were FE-00's bundle-identifier and dark-only checks and the empty-token case, which a stub returning `null` satisfies); green 17 passed. The tests also cover the Firebase file choice, development-only local networking, the React Native Firebase plugins, and `useFrameworks: 'dynamic'` (see Surprises).
- [x] (2026-11-27 16:53Z) Error mapping: red 24 failed / 6 passed against the all-`Unavailable` stub (the passes were the unreadable-body row, the four non-retryable kinds, and the privacy guard, which a stub that copies nothing satisfies); green 30 passed.
- [x] (2026-11-27 16:54Z) Snapshot age tracking: red 5 failed / 1 passed ("no age yet" matches the `null` stub); green 6 passed, including the 10-second re-render with fake timers.
- [x] (2026-11-27 16:55Z) API client: red 9 failed / 1 passed (the timer-cleared check passes when no timer is started) against a client that resolves `{}`; green 10 passed. `pnpm run typecheck` passes.
- [x] (2026-11-27 16:58Z) App Check provider choice and initialization: red 6 failed against stubs (the first attempt used dynamic `import()`, which this Jest setup cannot run, so it did not count; the tests now load a fresh module with `jest.isolateModules`); green 6 passed.
- [x] (2026-11-27 17:00Z) Firebase config plugins and placeholder plist: red 1 failed ("points at a Google services file for this bundle identifier": the file did not exist); green 18 passed in `test/config`; `plutil -lint` reports the placeholder OK. Added the `.gitignore` rules and `.env.example`.
- [x] (2026-11-27 17:29Z) `pnpm --filter @chidock/mobile run ios:check` (outside the sandbox, placeholder plist, no real Firebase file) ended with `PASS ios build` and exit 0; prebuild and `pod install` accepted the dynamic frameworks, and the "[RNFB] Embed Firebase SPM Frameworks" phase ran.
- [x] (2026-11-27 17:02Z) `ServerErrorCard` and `failureCopy`: red 11 failed against a `null` component and empty copy; green 11 passed.
- [x] (2026-11-27 17:04Z) Query client: red 3 failed against a client that always retries; green 3 passed. Added `ApiProvider`/`useApi`, App Check start-up and the provider in `app/_layout.tsx`, and the placeholder status line. App suite 20 suites / 126 tests; `pnpm lint` and `pnpm typecheck` pass.
- [x] (2026-11-27 17:06Z) Validation 2: changing `TripLeg.kind` to include `scooter` in `docs/api/openapi.json` failed 2 tests (`LegKind` parity and "schema.d.ts is out of date"); restoring the file from a backup made all 6 contract tests pass.
- [x] (2026-11-27 17:36Z) Launched the placeholder build with `pnpm ios` on the iPhone 18 Pro simulator: the app starts with Firebase linked and shows the "Can't verify this app" card with a working "Try again" button, as expected with the placeholder config and no debug token. This proves the native wiring and the App Check failure path; the connected and offline states need the human steps below.
- [ ] (Human) Download the dev `GoogleService-Info.plist`; create and register a debug token.
- [ ] Manual simulator checks against dev: connected, offline, and unregistered-token states (Validation 4 to 6).
- [x] (2026-11-27 17:40Z) Ran the automated checks in Validation and Acceptance (1, 2, 3, 7) and `scripts/ci/check.sh` (exit 0); recorded evidence below; set the index row to `in progress` because the human steps remain; opened pull request #32.
- [x] (2026-11-27 17:41Z) Code review follow-up: re-exported `StationMode` and `SelectionWarning` from `@chidock/shared/mobile` and deleted the local duplicates; renamed the client's shadowing `RequestInit` to `SendInit`; documented why `BuildAppEnv` stays separate from `AppEnv`; noted that query cancellation signals are not yet forwarded to `fetch`.
- [x] (2026-11-27 23:10Z) CI fix: PR checks (Node 24.22.2) failed `test/api/types.test.ts` and `test/api/schema.test.ts` with "You are trying to `require` a file outside of the scope of the test code" (see Surprises). Added `test/config/testEnvironment.test.ts`: red 1 failed (listed both files as `@jest-environment` overrides); removed the `@jest-environment node` docblocks; green, app suite 21 suites / 127 tests.

## Surprises & Discoveries

- React Native Firebase 27 (the latest major) distributes the Firebase Apple SDK only through Swift Package Manager and requires dynamic frameworks: its Podfile hook `rnfirebase_fail_if_spm_static_linkage!` fails `pod install` under `use_frameworks! :linkage => :static`, and its README says to use `expo-build-properties` `ios.useFrameworks: "dynamic"`. The plan's `'static'` would not build, so `app.config.ts` uses `'dynamic'` (Idempotence and Recovery: follow the module's documented workaround).
- openapi-fetch wraps response types in `Readable<T>`, whose array mapping widens tuples, so the `/v1/trip` result types `polyline` as `number[][]` while `components['schemas']['Trip']` has `[number, number][]`. `client.ts` narrows that one result with `as Trip`, which TypeScript still checks for compatibility.
- `openapi-typescript@7` declares a peer dependency on TypeScript 5; the repo uses TypeScript 6. Generation works and the up-to-date test passes, so this is only a `pnpm peers check` warning.
- Adding `openapi-typescript` made pnpm re-key existing lockfile entries from `supports-color@8.1.1` to `supports-color@10.2.2` peer suffixes; no package versions changed, but the lockfile diff is large.
- Jest inside the agent sandbox fails to start Watchman (`fchmod ... Operation not permitted`); running `jest --no-watchman` avoids it. The API's server tests also need to bind a port, so the root `pnpm test` runs outside the sandbox, as EP-11 recorded.
- TanStack Query's `refetchOnReconnect` needs a network-state source in React Native (its `onlineManager` listens for browser `online` events). The plan lists no such library (for example `expo-network`), so reconnects are not detected automatically yet; "Try again" and refetch on app focus cover recovery. FE-04 can add a network listener if the home screen needs it.
- `send()` in `client.ts` uses its own `AbortController` for the 10-second timeout and does not forward TanStack Query's signal, so an in-flight request continues after unmount (bounded by the timeout). FE-04 should forward the query signal when real screens land.
- `xcodebuild -quiet` prints "error: the following command failed with exit code 0 but produced no further output" (12 times) after compile steps that emitted only third-party warnings; the build still succeeds and `ios:check` exits 0.
- `pnpm ios` reused the `ios:check` build and installed it, but the deep link it sent did not open the app. `xcrun simctl launch booted com.jacobrubin.chidock` followed by `xcrun simctl openurl booted 'exp+chidock://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081'` loaded the bundle.
- Validation 7's `git grep -n "EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN=."` always matches this plan's own text (the check itself and `=<uuid>`) and FE-07's all-zero throwaway value. Scoped to the app, `git grep -n --untracked "EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN=." -- apps/mobile` finds nothing.

- The two contract tests used `@jest-environment node`, which replaces jest-expo's environment. At teardown, Jest 30's `resetModules` calls `clearMocksOnScope`, which reads every enumerable global, including Expo's lazy `fetch`, `structuredClone`, and `__ExpoImportMetaRegistry` getters; each `require()`s its module between tests and throws. jest-expo's environment skips accessor globals for this reason. Locally (Node 26.11.1) the error is thrown but does not fail the suite, so the failure shows only in CI (Node 24.22.2); the Node version is the likely cause, but this was not confirmed. All mobile tests now use the preset environment, and a test keeps it that way.

## Decision Log

- Decision: Generate TypeScript types from `docs/api/openapi.json` with `openapi-typescript@^7` into `src/api/schema.d.ts` (committed, ignored by Prettier and ESLint) and call the API through `openapi-fetch`. Rationale: TD-01 and TD-25; the app is built against the published contract, and a test fails when the contract changes without regenerating. Date: 2026-11-26.
- Decision: Server state goes through TanStack Query v5. Rationale: TD-25; it supplies retries, refetch on app focus, and loading and error states that every screen needs. Date: 2026-11-26.
- Decision: `@react-native-firebase/app` and `@react-native-firebase/app-check` with the modular API. Development builds use the debug provider with a token from `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN`; release builds use App Attest only, without the DeviceCheck fallback. Rationale: TD-26; the spec names App Attest, and App Attest does not work in the simulator. Date: 2026-11-26.
- Decision: Firebase config files are not committed. `apps/mobile/firebase/placeholder/GoogleService-Info.plist` holds well-formed fake values so native builds and tests work without credentials; real files live in gitignored `apps/mobile/firebase/dev/` and `apps/mobile/firebase/prod/`, or come from the `GOOGLE_SERVICE_INFO_PLIST` environment variable in EAS builds (FE-07). Rationale: the files carry a Google API key and project identifiers; keeping them out of git follows the secrets guardrail, and the placeholder keeps `ios:check` credential-free. Date: 2026-11-26.
- Decision: Requests time out after 10 seconds. Rationale: a commuter on a weak signal should see the retry card quickly; the API's own upstream calls finish well within that. Date: 2026-11-26.
- Decision: Rate-limit (429) and App Check (401) failures reuse the "Can't reach ChiDock" card layout with their own title and body. Rationale: the design has one error card; these failures need different advice. Date: 2026-11-26.
- Decision: `StationMode` and `SelectionWarning` are re-exported from `@chidock/shared/mobile` instead of being redefined in `src/api/types.ts`; the OpenAPI parity test stays as the drift guard. Rationale: the code review flagged the cross-package duplicate, and the shared package is the canonical home for the selection model. Date: 2026-11-27.
- Decision: `ApiFailure` takes no `cause`; `toApiFailure` recognizes the timeout and token failures through two small error classes in `errors.ts` (`RequestTimeoutError`, `AppCheckTokenError`). Rationale: a thrown `TypeError` or server message can contain the request URL and coordinates, and nothing printable may carry them. Date: 2026-11-27.
- Decision: Only development builds use a debug token: `getAppConfig` returns `appCheckDebugToken: null` in production, and `initAppCheck` omits the `debugToken` key when it is null. Rationale: the token is for the simulator only (TD-26). Date: 2026-11-27.
- Decision: `snapshotStatus.ts` keeps the newest snapshot by `fetchedAt`, and its logic lives in `createSnapshotStore()` so tests get a fresh store; the exported `recordSnapshot`, `snapshotAge`, and `useSnapshotAge` use one app-wide instance. Rationale: a slow response can carry an older snapshot than one already shown. Date: 2026-11-27.
- Decision: Query retries use a function that allows at most two retries for retryable kinds other than rate limits and never retries errors that are not `ApiFailure`s. A unit test covers it although the plan listed no test for the query layer. Rationale: it is behavior every screen depends on. Date: 2026-11-27.
- Decision: The mobile app's local environment file is `apps/mobile/.env`, not `.env.local`; `.env.example` still documents the keys, and the root `.gitignore` already ignores `.env` and `.env.*`. Rationale: user preference for a single `.env` file. Date: 2026-11-27.

## Outcomes & Retrospective

2026-11-27, code complete; human steps outstanding. The app has a typed API client generated from the contract, App Check on every request, failures reduced to eight kinds with no URLs or coordinates in them, snapshot age tracking, TanStack Query with a bounded retry policy, and the "Can't reach ChiDock" card with rate-limit and App Check variants. The placeholder build compiles and launches with Firebase linked, and shows the App Check card. The connected and offline states against dev (Validation 4 and 5) and the unregistered-token check against the real dev Firebase app (Validation 6) wait for the owner to download the dev config and register a debug token; set the index row to `done` after they pass.

Lessons: React Native Firebase 27 needs dynamic frameworks, which the plan did not anticipate; it built cleanly with Expo SDK 58. Writing the failure mapping before the client kept the client small, because every error path goes through `toApiFailure`.

## Context and Orientation

FE-00 created `@chidock/mobile` in `apps/mobile`: an Expo SDK 58 app with Expo Router, Jest tests in `apps/mobile/test/`, theme tokens in `src/theme/`, UI primitives in `src/ui/` (`AppText`, `Button`, `GlassSurface`, `Icon`, `Banner`, and others), geo helpers (`LOOP` from `src/geo/`, `LatLng` and `haversineMeters` from `@chidock/shared/mobile`), and formatting helpers in `src/format/` (`formatAge`). `pnpm --filter @chidock/mobile run ios:check` builds the simulator app from scratch.

**The API.** The contract is `docs/api/openapi.json`, generated from `services/api` (`pnpm openapi`). All routes are under `/v1/`, use the header `X-Firebase-AppCheck`, and share a limit of 60 requests per minute per IP:

| Route | Query | 200 body |
| --- | --- | --- |
| `GET /v1/trip` | `from`, `to` as `lat,lng`; `minBikes`, `minDocks` (1–20, default 2) | `Trip`: `outcome`, `pickup`, `dropoff`, `legs`, `totals`, `warnings`, `snapshot` |
| `GET /v1/stations/nearby` | `lat`, `lng`, `mode` (`pickup` or `dropoff`), `min`, `limit` (1–20, default 5) | `{ stations, snapshot }` |
| `GET /v1/stations/{id}` | `mode`, `min` | `{ station, snapshot }`; unknown id is 404 `STATION_NOT_FOUND` |
| `GET /v1/places/search` | `q` (2–100 characters), `near` (`lat,lng`, defaults to the Loop) | `{ places }` |

Errors have the body `{ error: { code, message } }` with codes `VALIDATION_ERROR`, `APP_CHECK_REQUIRED`, `APP_CHECK_INVALID`, `STATION_NOT_FOUND`, `NOT_FOUND`, `RATE_LIMITED`, `MAPS_UPSTREAM_ERROR` (502), `SNAPSHOT_UNAVAILABLE` (503), `NO_USABLE_STATION` (503), `INTERNAL_ERROR`. Every station response carries `snapshot: { fetchedAt, ageSeconds, stale }`, where `stale` means older than 600 seconds.

**App Check** is Firebase's proof that a request comes from the genuine app. On a real device, **App Attest** (an Apple service) produces it; in the simulator, the **debug provider** sends a fixed debug token that a person has registered in the Firebase console. The API verifies the token on every `/v1` request (TD-14) unless it runs locally with `APP_CHECK_ENFORCED=false`.

**Dev environment values** (from EP-11, none secret): API URL `https://chidock-api-3ywymqha3a-uc.a.run.app`; project `chidock-dev-ef32`; Firebase iOS app ID `1:1003446721573:ios:9cfa22a4dc758f4ad9b3cc`; bundle ID `com.jacobrubin.chidock`. The prod API URL is filled in by FE-07.

**Running against a local API.** `SNAPSHOT_WRITER=file pnpm job:run`, then `APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api` serves `http://localhost:8080` with the fake maps provider; the simulator reaches it as `localhost`.

**Privacy.** `docs/agents/GUARDRAILS.md` forbids logging coordinates, search queries, destinations, or full request URLs. The app has no logging or analytics (TD-28); error objects created here must not carry URLs or query values either, because a later crash reporter or `console.error` could print them.

## Plan of Work

**Dependencies.** Add `openapi-fetch@^0` and `@tanstack/react-query@^5` with pnpm, `@react-native-firebase/app` and `@react-native-firebase/app-check` (same major, latest) with pnpm, and `openapi-typescript@^7` as a dev dependency. Follow the React Native Firebase Expo instructions: add its config plugins to `app.config.ts` and set `expo-build-properties` `ios.useFrameworks: 'static'` (the existing plugin entry gains this key next to `deploymentTarget`).

**Generated types.** Script `"api:types": "openapi-typescript ../../docs/api/openapi.json -o src/api/schema.d.ts"`. Add `apps/mobile/src/api/schema.d.ts` to `.prettierignore` and the ESLint ignores. `test/api/schema.test.ts` (Node test environment) runs the same command into a temporary file through `child_process.execFileSync` and expects it to equal the committed file, failing with "run pnpm --filter @chidock/mobile run api:types".

**Types and enums** (`src/api/types.ts`). Aliases from `components['schemas']`: `Trip`, `TripLeg`, `Station`, `SnapshotMeta`, `Place`, `LatLngDto`. String enums whose values equal the wire strings: `TripOutcome { Ok = 'ok', WalkInstead = 'walk_instead', DestinationOutsideServiceArea = 'destination_outside_service_area', OriginOutsideServiceArea = 'origin_outside_service_area' }`, `LegKind { Walk = 'walk', Ride = 'ride' }`, and `ApiErrorCode` with the ten error codes; `StationMode` and `SelectionWarning` are re-exported from `@chidock/shared/mobile` (Decision Log). `test/api/types.test.ts` reads `docs/api/openapi.json` and asserts each enum's values equal the corresponding `enum` list in the document.

**Config** (`src/config/env.ts`). `enum AppEnv { Development = 'development', Production = 'production' }` and `getAppConfig(): AppConfig` returning `{ appEnv: AppEnv; apiBaseUrl: string; appCheckDebugToken: string | null }` from `Constants.expoConfig.extra` and `process.env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN`. In `app.config.ts`, add a pure exported helper `resolveExtra(env: Record<string, string | undefined>)` that reads `APP_ENV` (default `development`) and `API_BASE_URL`; the default URL for `development` is the dev API URL above; `production` has no default yet and throws `API_BASE_URL is required for production builds` until FE-07 sets it. For `development` only, set `ios.infoPlist.NSAppTransportSecurity = { NSAllowsLocalNetworking: true }` so the simulator may call `http://localhost:8080`. `ios.googleServicesFile` is `GOOGLE_SERVICE_INFO_PLIST` if set, else `./firebase/dev/GoogleService-Info.plist` (development) or `./firebase/prod/GoogleService-Info.plist` (production) when that file exists, else `./firebase/placeholder/GoogleService-Info.plist`. Add `apps/mobile/firebase/dev/`, `apps/mobile/firebase/prod/`, and `apps/mobile/.env` to `.gitignore`, and the exception `!apps/mobile/.env.example` (the root rule `.env.*` would otherwise ignore it). `.env.example` documents `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN=` and `API_BASE_URL=` with empty values.

**Placeholder Firebase file** (`apps/mobile/firebase/placeholder/GoogleService-Info.plist`): `BUNDLE_ID` `com.jacobrubin.chidock`, `PROJECT_ID` `chidock-placeholder`, `GOOGLE_APP_ID` `1:000000000000:ios:0000000000000000000000`, `GCM_SENDER_ID` `000000000000`, `API_KEY` a 39-character fake starting with `AIza` followed by zeros, and `IS_APPCHECK_ENABLED` unset. A comment at the top says it is a non-functional placeholder. Builds with it launch, and every API call fails App Check, which shows the "Can't verify this app" card.

**App Check** (`src/appcheck/appCheck.ts`). `appleProviderFor(appEnv: AppEnv): AppleAppCheckProvider` returns `'debug'` for development and `'appAttest'` for production. `initAppCheck(config: AppConfig): Promise<void>` creates the React Native Firebase custom provider, configures `apple: { provider: appleProviderFor(config.appEnv), debugToken: config.appCheckDebugToken ?? undefined }`, and calls `initializeAppCheck` with `isTokenAutoRefreshEnabled: true`. `getAppCheckToken(): Promise<string>` returns the current token (cached by Firebase; `forceRefresh` false). `app/_layout.tsx` calls `initAppCheck` once before rendering the stack.

**Errors** (`src/api/errors.ts`). `enum ApiFailureKind { Offline = 'offline', Timeout = 'timeout', RateLimited = 'rate_limited', AppCheck = 'app_check', NotFound = 'not_found', Validation = 'validation', NoUsableStation = 'no_usable_station', Unavailable = 'unavailable' }` and `class ApiFailure extends Error { readonly kind: ApiFailureKind; readonly status: number | null; readonly code: ApiErrorCode | null }`. Its message is only the kind and status (for example "API unavailable (502)"). `toApiFailure(input: { status: number; body: unknown } | { thrown: unknown }): ApiFailure` maps:

| Input | Kind |
| --- | --- |
| Thrown network error (`TypeError` from `fetch`) | Offline |
| Abort caused by the 10-second timer | Timeout |
| 401, or code `APP_CHECK_REQUIRED` / `APP_CHECK_INVALID`, or a failure to get a token | AppCheck |
| 429 | RateLimited |
| 404 | NotFound |
| 400 | Validation |
| 503 with `NO_USABLE_STATION` | NoUsableStation |
| 502, other 503s, any other status, or an unreadable body | Unavailable |

`isRetryable(kind)` is true for Offline, Timeout, RateLimited, and Unavailable.

**Client** (`src/api/client.ts`). `createApiClient(deps: { baseUrl: string; getAppCheckToken: () => Promise<string>; fetch?: typeof fetch; timeoutMs?: number; now?: () => Date }): ApiClient` with:

- `trip(q: { from: LatLng; to: LatLng; minBikes: number; minDocks: number }): Promise<Trip>`
- `nearbyStations(q: { at: LatLng; mode: StationMode; min: number; limit: number }): Promise<{ stations: Station[]; snapshot: SnapshotMeta }>`
- `station(id: string, q: { mode: StationMode; min: number }): Promise<{ station: Station; snapshot: SnapshotMeta }>`
- `searchPlaces(q: { query: string; near: LatLng }): Promise<Place[]>`

Coordinates are sent as `lat,lng` with six decimal places. Each request gets the App Check header (a token failure becomes an AppCheck failure before any request is sent), a 10-second abort timer, and every non-200 response or thrown error goes through `toApiFailure`. Every successful response that carries `snapshot` is passed to `recordSnapshot`.

**Snapshot age** (`src/api/snapshotStatus.ts`). `recordSnapshot(meta: SnapshotMeta, receivedAt: Date)` keeps the newest; `snapshotAge(now: Date): { ageSeconds: number; stale: boolean } | null` returns `meta.ageSeconds` plus the seconds since `receivedAt`, and `stale` when that exceeds `STALE_SNAPSHOT_SECONDS` (from `@chidock/shared/mobile`) or `meta.stale` was true; `useSnapshotAge()` subscribes through `useSyncExternalStore` and re-renders every 10 seconds. FE-03's Settings row and FE-04's home pill read it.

**Query layer** (`src/api/queryClient.ts`, `src/api/ApiProvider.tsx`). `createQueryClient()`: queries retry at most twice and only when `isRetryable` and the kind is not RateLimited; `staleTime` 30 seconds; `refetchOnReconnect`. React Native's `AppState` drives TanStack's `focusManager`, so queries refetch when the app returns to the foreground. `ApiProvider` builds the client from `getAppConfig()` and `getAppCheckToken`, provides it through context with `useApi(): ApiClient`, and wraps children in `QueryClientProvider`. `app/_layout.tsx` wraps the stack in `ApiProvider`.

**Error card** (`src/ui/ServerErrorCard.tsx`). Props `{ failure: ApiFailure; onRetry: () => void; retrying?: boolean }`. Layout from `docs/design/screens/edge-server-unreachable.png`: a glass card, a 64-point `fillControl` circle with the `cloudOff` icon, a 22 / 700 title, a 15-point `textSecondary` body, and a Primary button with the `refresh` icon labeled "Try again" ("Trying…" while `retrying`, disabled). `failureCopy(kind): { title: string; body: string }`:

| Kind | Title | Body |
| --- | --- | --- |
| Offline, Timeout, Unavailable, NotFound, Validation, NoUsableStation | Can't reach ChiDock | Live station data needs a connection. Check your signal or Wi-Fi and try again. |
| RateLimited | Too many requests | ChiDock is getting a lot of requests from your network. Try again in a minute. |
| AppCheck | Can't verify this app | ChiDock couldn't confirm this is the official app. Update to the latest version and try again. |

Screens that have a better message for NotFound, Validation, or NoUsableStation (FE-05, FE-06) handle those kinds themselves before falling back to this card.

**Placeholder status line.** `app/index.tsx` (FE-00's placeholder, deleted by FE-04) queries `nearbyStations({ at: LOOP, mode: StationMode.Pickup, min: 1, limit: 1 })` and shows "Connected · data updated <formatAge>" on success or the `ServerErrorCard` on failure.

**Red-green increments.** Each bullet above has a test file under `apps/mobile/test/` with the same folder name; write it first and observe assertion failures against stubs (empty schema file, enums with no members, `toApiFailure` returning `Unavailable` for everything, a client that resolves `{}`, `snapshotAge` returning `null`, `failureCopy` returning empty strings, `appleProviderFor` returning `'debug'` for both). The client tests use a fake `fetch` that records the request and returns canned responses; they assert the path, the query string, the header, the parsed body, the timeout (fake timers), and that `ApiFailure.message` contains neither the base URL nor any coordinate digits from the request.

## Concrete Steps

```sh
git switch main && git pull --ff-only && git switch -c codex/fe-01-api-client-and-app-check
pnpm --filter @chidock/mobile add openapi-fetch@^0 @tanstack/react-query@^5 @react-native-firebase/app @react-native-firebase/app-check
pnpm --filter @chidock/mobile add -D openapi-typescript@^7
pnpm --filter @chidock/mobile run api:types
pnpm --filter @chidock/mobile test          # red per increment, then green
pnpm lint && pnpm typecheck && pnpm test
pnpm --filter @chidock/mobile run ios:check # outside the sandbox; PASS ios build (placeholder plist)
```

**Human steps** (the owner; Firebase credentials required):

1. Download the dev config: `pnpm exec firebase apps:sdkconfig IOS 1:1003446721573:ios:9cfa22a4dc758f4ad9b3cc --project chidock-dev-ef32 --out apps/mobile/firebase/dev/GoogleService-Info.plist` (after `pnpm exec firebase login`), or download it from the Firebase console under Project settings → Your apps → ChiDock iOS (dev).
2. Create a debug token with `uuidgen` and put it in `apps/mobile/.env` as `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN=<uuid>`. Never commit it.
3. In the Firebase console for `chidock-dev-ef32`: App Check → Apps → ChiDock iOS (dev) → overflow menu → Manage debug tokens → Add, with the same value. If the console requires a registered attestation provider first, stop and record it; FE-07 registers App Attest through Terraform, and the owner may move that Terraform step earlier.

Then the agent (outside the sandbox) runs `pnpm ios` and checks the three states in Validation and Acceptance.

## Validation and Acceptance

1. `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass; the app suite includes the tests named in Plan of Work, all green, with recorded red evidence.
2. Editing any enum in `docs/api/openapi.json` (in a scratch copy) makes `test/api/types.test.ts` fail; regenerating without the edit makes `schema.test.ts` pass again.
3. `pnpm --filter @chidock/mobile run ios:check` prints `PASS ios build` with no real Firebase file present.
4. With the dev file and a registered debug token, `pnpm ios` shows "Connected · data updated …" on the placeholder.
5. With the simulator's network off (turn off the Mac's Wi-Fi or use Network Link Conditioner's 100% Loss profile), the placeholder shows "Can't reach ChiDock"; after restoring the network, "Try again" shows "Connected".
6. With `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN` removed, the placeholder shows "Can't verify this app".
7. `git status --ignored` lists `apps/mobile/firebase/dev/` and `apps/mobile/.env` as ignored; `git grep -n "EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN=."` finds nothing.

## Idempotence and Recovery

All steps repeat safely. Regenerating `schema.d.ts` is deterministic. A wrong or expired debug token is fixed by registering a new one and updating `.env`; delete the old one in the console. If `useFrameworks: 'static'` breaks another native module, record it and follow the module's documented workaround; rerun `ios:check`.

## Artifacts and Notes

Record: installed versions of `openapi-fetch`, `openapi-typescript`, `@tanstack/react-query`, `@react-native-firebase/app`, `@react-native-firebase/app-check`; red and green summaries; the exact modular App Check function names used (they changed across React Native Firebase majors); screenshots of the three placeholder states.

Never paste the debug token, a request URL with coordinates, or the contents of a real `GoogleService-Info.plist` here.

Pull request: [#32](https://github.com/jacob-rubin/chidock/pull/32).

**Installed versions** (2026-11-27): `openapi-fetch` 0.17.0, `openapi-typescript` 7.13.0 (dev), `@tanstack/react-query` 5.108.4, `@react-native-firebase/app` 27.2.0, `@react-native-firebase/app-check` 27.2.0.

**Modular App Check API used (React Native Firebase 27):** `getApp()` from `@react-native-firebase/app`; `new ReactNativeFirebaseAppCheckProvider()` and `provider.configure({ apple: { provider: 'debug' | 'appAttest', debugToken? } })`; `initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true })`, which returns the `AppCheck` instance synchronously in v27; `getToken(appCheck, false)`, which resolves `{ token, expireTimeMillis }`.

**Red and green** (`pnpm exec jest --no-watchman <file>` in `apps/mobile`):

| Increment | Red | Green |
| --- | --- | --- |
| `test/api/schema.test.ts` | 1 failed: "src/api/schema.d.ts is out of date: run pnpm --filter @chidock/mobile run api:types" | 1 passed |
| `test/api/types.test.ts` | 5 failed | 5 passed |
| `test/config/appConfig.test.ts`, `test/config/env.test.ts` | 14 failed, 3 passed | 17 passed |
| `test/api/errors.test.ts` | 24 failed, 6 passed | 30 passed |
| `test/api/snapshotStatus.test.ts` | 5 failed, 1 passed | 6 passed |
| `test/api/client.test.ts` | 9 failed, 1 passed | 10 passed |
| `test/appcheck/appCheck.test.ts` | 6 failed | 6 passed |
| Placeholder plist (`appConfig.test.ts`) | 1 failed (file missing) | `test/config` 18 passed |
| `test/ui/ServerErrorCard.test.tsx` | 11 failed | 11 passed |
| `test/api/queryClient.test.ts` | 3 failed | 3 passed |

Tests that passed against a stub did so because the stub's default happened to be the right answer (for example `null` before any snapshot, or a stub that copies nothing satisfying the privacy guard); Progress names each one.

**Validation run** (2026-11-27 17:40Z):

- 1: `pnpm lint` and `pnpm typecheck` pass; `pnpm test` (outside the sandbox) passes with app 20 suites / 126 tests, shared 156, e2e 81, refresh job 64, API 261. `bash scripts/ci/check.sh` exits 0, including the frozen-lockfile install and the Firestore emulator integration tests.
- 2: adding `scooter` to `TripLeg.kind` in `docs/api/openapi.json` failed 2 tests (`LegKind` parity and the schema up-to-date test); restoring the file passed all 6.
- 3: `ios:check` printed `PASS ios build` with only the placeholder plist present.
- 4 to 6: not run yet (human steps). The placeholder build shows "Can't verify this app" in the simulator.
- 7: `git check-ignore -v --no-index` matches `apps/mobile/firebase/dev/`, `apps/mobile/firebase/prod/`, and `apps/mobile/.env`; `apps/mobile/.env.example` and the placeholder plist are not ignored. The scoped token grep finds nothing (see Surprises).

## Interfaces and Dependencies

- `src/config/env.ts`: `AppEnv`, `AppConfig`, `getAppConfig()`; `app.config.ts` exports `resolveExtra`.
- `src/api/types.ts`: `Trip`, `TripLeg`, `Station`, `SnapshotMeta`, `Place`, `LatLngDto`, `TripOutcome`, `SelectionWarning`, `StationMode`, `LegKind`, `ApiErrorCode`.
- `src/api/errors.ts`: `ApiFailureKind`, `ApiFailure`, `toApiFailure`, `isRetryable`.
- `src/api/client.ts`: `ApiClient`, `createApiClient`. FE-06 adds `directions` after FE-02.
- `src/api/snapshotStatus.ts`: `recordSnapshot`, `snapshotAge`, `useSnapshotAge`.
- `src/api/queryClient.ts`, `src/api/ApiProvider.tsx`: `createQueryClient`, `ApiProvider`, `useApi`.
- `src/appcheck/appCheck.ts`: `appleProviderFor`, `initAppCheck`, `getAppCheckToken`.
- `src/ui/ServerErrorCard.tsx`: `ServerErrorCard`, `failureCopy`.
- Environment variables: `APP_ENV`, `API_BASE_URL`, `GOOGLE_SERVICE_INFO_PLIST` (build time); `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN` (development builds only).
- Libraries: `openapi-fetch@^0`, `openapi-typescript@^7` (dev), `@tanstack/react-query@^5`, `@react-native-firebase/app` and `@react-native-firebase/app-check` (same major).
- Depends on FE-00's `@chidock/shared/mobile`, `src/geo`, `src/format`, `src/ui`, and `ios:check`.

