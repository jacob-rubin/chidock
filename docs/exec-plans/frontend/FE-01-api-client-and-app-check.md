# FE-01: API client, App Check, and error states

- **Depends on:** FE-00
- **Branch:** `codex/fe-01-api-client-and-app-check`
- **Owns:** `apps/mobile/src/api/**`, `apps/mobile/src/appcheck/**`, `apps/mobile/src/config/**`, `apps/mobile/src/ui/ServerErrorCard.tsx`, `apps/mobile/firebase/**`, `apps/mobile/.env.example`, `apps/mobile/test/api/**`, `apps/mobile/test/appcheck/**`, `apps/mobile/test/config/env.test.ts`, `apps/mobile/test/ui/ServerErrorCard.test.tsx`; this plan and its row in `docs/exec-plans/frontend/README.md`
- **May also edit:** `apps/mobile/package.json` (dependencies and an `api:types` script); `apps/mobile/app.config.ts` (Firebase plugins, `ios.googleServicesFile`, `extra`, development-only local networking, `useFrameworks`); `apps/mobile/app/_layout.tsx` (initialize App Check and add the API provider); `apps/mobile/app/index.tsx` (FE-00's placeholder: a connection status line); `apps/mobile/test/config/appConfig.test.ts`; `.gitignore`, `.prettierignore`, and `eslint.config.js` (ignore rules for the generated schema, local Firebase files, and `apps/mobile/.env.local`)
- **Human steps:** Yes. A person downloads the dev Firebase config file and registers an App Check debug token for the simulator.

## Purpose / Big Picture

After this plan, the app can talk to the ChiDock API. Every request carries a Firebase App Check token, every failure is turned into one of a few kinds the UI can explain, and the "Can't reach ChiDock" card from the design (`docs/design/screens/edge-server-unreachable.png`) exists as a reusable component.

To see it working: run the app in the simulator against the dev API. FE-00's placeholder screen now shows "Connected · data updated 40 s ago" (from `GET /v1/stations/nearby` around the Loop). With the network off, it shows the "Can't reach ChiDock" card; "Try again" recovers once the network is back. Without a registered debug token, it shows "Can't verify this app".

## Progress

- [ ] Confirm FE-00 is `done`; create `codex/fe-01-api-client-and-app-check` from an up-to-date `main`; `pnpm test` passes (baseline).
- [ ] Generated API types: `api:types` script and the up-to-date test (red with an empty `schema.d.ts`, green after generating).
- [ ] Wire enums (`TripOutcome`, `TripWarning`, `StationMode`, `LegKind`, `ApiErrorCode`) and their parity test against `docs/api/openapi.json`: red, then green.
- [ ] App config resolution (`extra.appEnv`, `extra.apiBaseUrl`; production without a URL fails) and `getAppConfig`: red, then green.
- [ ] Error mapping (`toApiFailure`, `isRetryable`): red, then green, including the privacy assertions.
- [ ] API client (paths, query strings, App Check header, timeout): red, then green.
- [ ] Snapshot age tracking: red, then green.
- [ ] App Check provider choice and initialization; Firebase config plugins and placeholder plist; `ios:check` passes.
- [ ] `ServerErrorCard` and `failureCopy`: red, then green.
- [ ] Query client, `ApiProvider`, and the placeholder status line.
- [ ] (Human) Download the dev `GoogleService-Info.plist`; create and register a debug token.
- [ ] Manual simulator checks against dev: connected, offline, and unregistered-token states.
- [ ] Run every check in Validation and Acceptance, record evidence, update the index, and open the pull request.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: Generate TypeScript types from `docs/api/openapi.json` with `openapi-typescript@^7` into `src/api/schema.d.ts` (committed, ignored by Prettier and ESLint) and call the API through `openapi-fetch`. Rationale: TD-01 and TD-25; the app is built against the published contract, and a test fails when the contract changes without regenerating. Date: 2026-11-26.
- Decision: Server state goes through TanStack Query v5. Rationale: TD-25; it supplies retries, refetch on app focus, and loading and error states that every screen needs. Date: 2026-11-26.
- Decision: `@react-native-firebase/app` and `@react-native-firebase/app-check` with the modular API. Development builds use the debug provider with a token from `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN`; release builds use App Attest only, without the DeviceCheck fallback. Rationale: TD-26; the spec names App Attest, and App Attest does not work in the simulator. Date: 2026-11-26.
- Decision: Firebase config files are not committed. `apps/mobile/firebase/placeholder/GoogleService-Info.plist` holds well-formed fake values so native builds and tests work without credentials; real files live in gitignored `apps/mobile/firebase/dev/` and `apps/mobile/firebase/prod/`, or come from the `GOOGLE_SERVICE_INFO_PLIST` environment variable in EAS builds (FE-07). Rationale: the files carry a Google API key and project identifiers; keeping them out of git follows the secrets guardrail, and the placeholder keeps `ios:check` credential-free. Date: 2026-11-26.
- Decision: Requests time out after 10 seconds. Rationale: a commuter on a weak signal should see the retry card quickly; the API's own upstream calls finish well within that. Date: 2026-11-26.
- Decision: Rate-limit (429) and App Check (401) failures reuse the "Can't reach ChiDock" card layout with their own title and body. Rationale: the design has one error card; these failures need different advice. Date: 2026-11-26.

## Outcomes & Retrospective

Not started.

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

**Types and enums** (`src/api/types.ts`). Aliases from `components['schemas']`: `Trip`, `TripLeg`, `Station`, `SnapshotMeta`, `Place`, `LatLngDto`. String enums whose values equal the wire strings: `TripOutcome { Ok = 'ok', WalkInstead = 'walk_instead', DestinationOutsideServiceArea = 'destination_outside_service_area', OriginOutsideServiceArea = 'origin_outside_service_area' }`, `TripWarning { LowAvailabilityPickup = 'LOW_AVAILABILITY_PICKUP', LowAvailabilityDropoff = 'LOW_AVAILABILITY_DROPOFF', FarPickup = 'FAR_PICKUP', FarDropoff = 'FAR_DROPOFF' }`, `StationMode { Pickup = 'pickup', Dropoff = 'dropoff' }`, `LegKind { Walk = 'walk', Ride = 'ride' }`, and `ApiErrorCode` with the ten error codes. `test/api/types.test.ts` reads `docs/api/openapi.json` and asserts each enum's values equal the corresponding `enum` list in the document.

**Config** (`src/config/env.ts`). `enum AppEnv { Development = 'development', Production = 'production' }` and `getAppConfig(): AppConfig` returning `{ appEnv: AppEnv; apiBaseUrl: string; appCheckDebugToken: string | null }` from `Constants.expoConfig.extra` and `process.env.EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN`. In `app.config.ts`, add a pure exported helper `resolveExtra(env: Record<string, string | undefined>)` that reads `APP_ENV` (default `development`) and `API_BASE_URL`; the default URL for `development` is the dev API URL above; `production` has no default yet and throws `API_BASE_URL is required for production builds` until FE-07 sets it. For `development` only, set `ios.infoPlist.NSAppTransportSecurity = { NSAllowsLocalNetworking: true }` so the simulator may call `http://localhost:8080`. `ios.googleServicesFile` is `GOOGLE_SERVICE_INFO_PLIST` if set, else `./firebase/dev/GoogleService-Info.plist` (development) or `./firebase/prod/GoogleService-Info.plist` (production) when that file exists, else `./firebase/placeholder/GoogleService-Info.plist`. Add `apps/mobile/firebase/dev/`, `apps/mobile/firebase/prod/`, and `apps/mobile/.env.local` to `.gitignore`, and the exception `!apps/mobile/.env.example` (the root rule `.env.*` would otherwise ignore it). `.env.example` documents `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN=` and `API_BASE_URL=` with empty values.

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
2. Create a debug token with `uuidgen` and put it in `apps/mobile/.env.local` as `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN=<uuid>`. Never commit it.
3. In the Firebase console for `chidock-dev-ef32`: App Check → Apps → ChiDock iOS (dev) → overflow menu → Manage debug tokens → Add, with the same value. If the console requires a registered attestation provider first, stop and record it; FE-07 registers App Attest through Terraform, and the owner may move that Terraform step earlier.

Then the agent (outside the sandbox) runs `pnpm ios` and checks the three states in Validation and Acceptance.

## Validation and Acceptance

1. `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass; the app suite includes the tests named in Plan of Work, all green, with recorded red evidence.
2. Editing any enum in `docs/api/openapi.json` (in a scratch copy) makes `test/api/types.test.ts` fail; regenerating without the edit makes `schema.test.ts` pass again.
3. `pnpm --filter @chidock/mobile run ios:check` prints `PASS ios build` with no real Firebase file present.
4. With the dev file and a registered debug token, `pnpm ios` shows "Connected · data updated …" on the placeholder.
5. With the simulator's network off (turn off the Mac's Wi-Fi or use Network Link Conditioner's 100% Loss profile), the placeholder shows "Can't reach ChiDock"; after restoring the network, "Try again" shows "Connected".
6. With `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN` removed, the placeholder shows "Can't verify this app".
7. `git status --ignored` lists `apps/mobile/firebase/dev/` and `apps/mobile/.env.local` as ignored; `git grep -n "EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN=."` finds nothing.

## Idempotence and Recovery

All steps repeat safely. Regenerating `schema.d.ts` is deterministic. A wrong or expired debug token is fixed by registering a new one and updating `.env.local`; delete the old one in the console. If `useFrameworks: 'static'` breaks another native module, record it and follow the module's documented workaround; rerun `ios:check`.

## Artifacts and Notes

Record: installed versions of `openapi-fetch`, `openapi-typescript`, `@tanstack/react-query`, `@react-native-firebase/app`, `@react-native-firebase/app-check`; red and green summaries; the exact modular App Check function names used (they changed across React Native Firebase majors); screenshots of the three placeholder states.

Never paste the debug token, a request URL with coordinates, or the contents of a real `GoogleService-Info.plist` here.

## Interfaces and Dependencies

- `src/config/env.ts`: `AppEnv`, `AppConfig`, `getAppConfig()`; `app.config.ts` exports `resolveExtra`.
- `src/api/types.ts`: `Trip`, `TripLeg`, `Station`, `SnapshotMeta`, `Place`, `LatLngDto`, `TripOutcome`, `TripWarning`, `StationMode`, `LegKind`, `ApiErrorCode`.
- `src/api/errors.ts`: `ApiFailureKind`, `ApiFailure`, `toApiFailure`, `isRetryable`.
- `src/api/client.ts`: `ApiClient`, `createApiClient`. FE-06 adds `directions` after FE-02.
- `src/api/snapshotStatus.ts`: `recordSnapshot`, `snapshotAge`, `useSnapshotAge`.
- `src/api/queryClient.ts`, `src/api/ApiProvider.tsx`: `createQueryClient`, `ApiProvider`, `useApi`.
- `src/appcheck/appCheck.ts`: `appleProviderFor`, `initAppCheck`, `getAppCheckToken`.
- `src/ui/ServerErrorCard.tsx`: `ServerErrorCard`, `failureCopy`.
- Environment variables: `APP_ENV`, `API_BASE_URL`, `GOOGLE_SERVICE_INFO_PLIST` (build time); `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN` (development builds only).
- Libraries: `openapi-fetch@^0`, `openapi-typescript@^7` (dev), `@tanstack/react-query@^5`, `@react-native-firebase/app` and `@react-native-firebase/app-check` (same major).
- Depends on FE-00's `@chidock/shared/mobile`, `src/geo`, `src/format`, `src/ui`, and `ios:check`.

