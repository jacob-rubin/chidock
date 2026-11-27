# FE-03: On-device settings, saved commutes, and Settings screen

- **Depends on:** FE-00
- **Branch:** `codex/fe-03-saved-data-and-settings`
- **Owns:** `apps/mobile/src/storage/**`, `apps/mobile/src/settings/**`, `apps/mobile/app/settings.tsx`, `apps/mobile/app/commute/**`, `apps/mobile/test/storage/**`, `apps/mobile/test/settings/**`; this plan and its row in `docs/exec-plans/frontend/README.md`
- **May also edit:** `apps/mobile/package.json` (dependencies); `apps/mobile/app/_layout.tsx` (register the `settings` and `commute/[id]` sheets); `apps/mobile/app/index.tsx` (FE-00's placeholder: one settings button)
- **Human steps:** No

## Purpose / Big Picture

ChiDock keeps everything personal on the phone: the two station thresholds and the user's saved commutes (`docs/PRODUCT_SPEC.md`, "Identity and storage"). After this plan:

- The minimum bikes at pickup and minimum open docks at dropoff (each 1 to 20, default 2) persist across launches.
- Saved commutes (name, start, destination) persist on the device, with the rules later plans use to create them, label their ends, pick their icons, and list "saved places".
- The Settings sheet from `docs/design/screens/settings.png` works: steppers for both thresholds, the saved-commute list, and an edit sheet to rename or delete a commute.

To see it working: open the placeholder's settings button in the simulator, raise "Minimum bikes at pickup" to 3, force-quit and relaunch the app, and the value is still 3. A commute added in a test build (or, after FE-04, through "Add commute") appears in the list with the design's icon and subtitle.

The Settings rows "Add commute" and "Station data" come in FE-04, which owns place search and reads the API's snapshot age.

## Progress

- [x] (2026-11-27 23:12Z) Confirmed FE-00 is `done`; created `codex/fe-03-saved-data-and-settings` from an up-to-date `main` (b42a22c); baseline mobile tests pass (21 suites, 127 tests).
- [x] (2026-11-27 23:13Z) Installed `zustand`, `@react-native-async-storage/async-storage`, `zod`, `expo-crypto` (versions in Artifacts and Notes).
- [x] (2026-11-27 23:15Z) Settings store (defaults, clamping, persistence, invalid stored data): red, then green.
- [x] (2026-11-27 23:16Z) Commute rules (`labelsFromName`, `commuteIcon`, `savedPlaces`, name validation): red, then green.
- [x] (2026-11-27 23:17Z) Commute store (add, rename, delete, limit of 10, persistence): red, then green.
- [x] (2026-11-27 23:19Z) Settings sheet (`app/settings.tsx` and `src/settings/` components): render tests red, then green.
- [x] (2026-11-27 23:20Z) Commute edit sheet (`app/commute/[id].tsx`): red, then green.
- [x] (2026-11-27 23:27Z) Placeholder settings button; simulator check of persistence; `ios:check` passes. The stepper's VoiceOver value fix found in the simulator went through its own red-green cycle.
- [x] (2026-11-27 23:29Z) Ran every check in Validation and Acceptance, recorded evidence, updated the index, and opened pull request #34.

## Surprises & Discoveries

- jest-expo's automatic native mock makes `expo-crypto`'s `randomUUID()` return `undefined` (the first green run of the commute store showed `"id": undefined`). Store tests mock `expo-crypto` with Node's `crypto.randomUUID`.
- iOS turns an `accessibilityValue` of `{ min, max, now }` into a percentage: VoiceOver read the stepper buttons as "11%" at a value of 2. Adding `text: String(value)` makes it read "2"; the render test now asserts the text value.
- ESLint's `no-require-imports` rejects `require()` inside `jest.mock` factories; the tests use `jest.requireActual` instead.
- Inside the agent sandbox, Jest needs `--no-watchman` (Watchman fails with `fchmod ... Operation not permitted`), and three API tests fail because they bind local ports (`listen EPERM`), as EP-11 recorded. Outside the sandbox, `pnpm test` passes in every package.
- This machine's Xcode has no `Simulator.app`; the simulator window is `/Applications/Xcode.app/Contents/Applications/DeviceHub.app`.

## Decision Log

- Decision: Separate minimums for bikes and docks, as the design's Settings screen shows. Rationale: the design answers the product spec's open question "Should threshold N differ for pickup and dropoff?"; `/v1/trip` already accepts `minBikes` and `minDocks`. Date: 2026-11-26.
- Decision: On-device state uses Zustand stores persisted to AsyncStorage under versioned keys `chidock.settings.v1` and `chidock.commutes.v1`, validated with Zod on load; invalid or unreadable data falls back to defaults instead of crashing. Rationale: TD-25; small, typed, and testable with the AsyncStorage Jest mock. Date: 2026-11-26.
- Decision: "Saved places" are the distinct ends of saved commutes, not a separate list. Rationale: the design's saved places ("Home · West Loop", "Work · River North") are exactly the ends of its two commutes, and the spec has no separate saved-places feature. Date: 2026-11-26.
- Decision: A commute's end labels come from its name when the name has the form "A → B" (also "A -> B"); otherwise the start is labeled with its place name, or "Start" when it was the current location, and the destination with its place name. Rationale: lets "Home → Work" produce the "Home" and "Work" places in the design without asking for extra labels. Date: 2026-11-26.
- Decision: Commute icons are derived from the start label: "Home" gets the home icon on `accent`, "Work" the briefcase on `dropoff`, anything else a pin on `fillControl`. Rationale: matches the design's chips and list without an icon picker. Date: 2026-11-26.
- Decision: At most 10 saved commutes; names are 1 to 40 characters after trimming. Rationale: keeps the home chips and lists usable; the design shows two. Date: 2026-11-26.
- Decision: Tapping a commute in Settings opens a small edit sheet (rename or delete) that the design does not show; it reuses the design's field, button, and list styles. Rationale: the design's rows have chevrons, and users need a way to fix or remove a commute. Date: 2026-11-26.
- Decision: `createValidatedStorage(schema)` takes no `defaults` argument. A missing key, unreadable storage, bad JSON, or data failing the schema loads as `null`, and the store keeps the defaults it was created with. Rationale: same result as returning the defaults, but a change made before loading finishes is never overwritten with defaults. Date: 2026-11-27.
- Decision: The stored shape is Zustand's persist envelope, `{ "state": {...}, "version": 1 }`, and the schema requires `version` to be `1`. Rationale: this is the `version: 1` field the plan asks for, without a second wrapper. Date: 2026-11-27.
- Decision: Store errors other than name errors are a string enum, `CommuteStoreError { Limit = 'limit', NotFound = 'not_found' }`. `renameCommute` returns the same result type as `addCommute`, with `NotFound` for an unknown ID. Rationale: STYLE.md prefers string enums to literal unions; the wire value `'limit'` is unchanged. Date: 2026-11-27.
- Decision: `setMinBikes` and `setMinDocks` ignore `NaN` and keep the current value. Rationale: rounding and clamping cannot turn `NaN` into a valid threshold. Date: 2026-11-27.
- Decision: Both sheets use `SheetBackground` (`src/settings/`), the design's glass gradient over `mapBase`, with a full-height form-sheet detent. Save closes the edit sheet. Deleting closes it through the same effect that closes it for an unknown ID. That effect waits for the commute store to load (`useHydrated` in `src/storage/`), so opening a commute link at launch does not close the sheet early. Rationale: one close path, and no false "unknown" before loading finishes. Date: 2026-11-27.
- Decision: "Delete commute" is a `Pressable` with `danger` text inside the edit sheet. Rationale: `Button`'s Text kind is always `accentText`, and `src/ui` belongs to FE-00. Date: 2026-11-27.
- Decision: The placeholder's settings button has no automated test. It was checked in the simulator. Rationale: FE-00's placeholder screen is temporary (FE-04 replaces it), and testing it means rendering the API provider and query client for one `router.push`. Date: 2026-11-27.

## Outcomes & Retrospective

Done. Thresholds and saved commutes persist on the device through validated Zustand stores, and the commute rules FE-04 and FE-05 need are in place. The Settings sheet and the commute edit sheet work in the simulator: minimums set to 3 and 1 survived a force-quit and relaunch, and a rename saved from the edit sheet showed up in the list. The "Add commute" and "Station data" rows remain for FE-04, as planned.

Lessons: write the persist stubs with a no-op storage from the start, so a red run fails on assertions instead of a missing `persist` API (the first settings-store red run was a setup error and was redone). Checking VoiceOver output in the simulator caught the percentage problem, which the Jest render tests could not show.

## Context and Orientation

FE-00 created `@chidock/mobile` (Expo SDK 58, Expo Router, Jest tests under `apps/mobile/test/`), theme tokens (`src/theme`), UI primitives (`src/ui`: `AppText`, `Button`, `IconButton`, `Card`, `Icon` with `IconName`), geo helpers (`@chidock/shared/mobile`: `LatLng`, `haversineMeters`, `MIN_THRESHOLD` 1, `MAX_THRESHOLD` 20, `DEFAULT_THRESHOLD` 2), and a placeholder home screen at `app/index.tsx`. `app/_layout.tsx` renders an Expo Router `Stack`.

**Terms.** **AsyncStorage** is React Native's on-device key-value store; it persists across launches and is removed when the app is deleted. **Zustand** is a small state library; its `persist` middleware saves a store to AsyncStorage. A **form sheet** is an iOS sheet presentation that slides up over the current screen with a grabber.

**Design.** `docs/design/screens/settings.png` shows the sheet: large title "Settings" with a blue "Done" pill; sections STATION SELECTION (two stepper rows and a caption), SAVED COMMUTES (rows with a 30-point round icon, name, subtitle, and chevron; a caption), and STATION DATA (FE-04). Copy is exact:

- Rows: "Minimum bikes at pickup", "Minimum open docks at dropoff".
- Caption: "Counts classic bikes and e-bikes. Stations that aren't renting or returning, or haven't reported in 60 minutes, are always skipped."
- Caption: "Saved on this iPhone only. Pickup is always chosen near the commute's start."
- Commute subtitle: "West Loop to River North" (the two ends' details).

Section headers are 13 / 600 uppercase `textSecondary`; grouped rows sit in one `fillCard` container with `separator` lines; stepper values are 17 / 700 in `accentText` (bikes) or `dropoffText` (docks) between "−" and "+" buttons on a `fillControl` pill.

## Plan of Work

**Types** (`src/storage/types.ts`): `SavedPlace { label: string; detail: string | null; lat: number; lng: number }`; `Commute { id: string; name: string; origin: SavedPlace; destination: SavedPlace; createdAt: string }` (ISO time); `NewCommute { name: string; origin: { placeName: string | null; detail: string | null; lat: number; lng: number }; destination: { placeName: string; detail: string | null; lat: number; lng: number } }`, where `origin.placeName` is `null` when the start was the current location.

**Settings store** (`src/storage/settingsStore.ts`): state `{ minBikes: number; minDocks: number; welcomeSeen: boolean }`, defaults `{ 2, 2, false }`; actions `setMinBikes(n)` and `setMinDocks(n)` round and clamp to `[MIN_THRESHOLD, MAX_THRESHOLD]`; `markWelcomeSeen()`. Persisted under `chidock.settings.v1`. Hook `useSettings`.

**Commute rules** (`src/storage/commuteRules.ts`):

- `MAX_COMMUTES = 10`, `MAX_NAME_LENGTH = 40`.
- `validateName(name): CommuteNameError | null` with `enum CommuteNameError { Empty = 'empty', TooLong = 'too_long' }` after trimming.
- `labelsFromName(name): { origin: string; destination: string } | null`: split on the first `→`, or else the first `->`; both trimmed parts must be non-empty.
- `endLabels(input: NewCommute): { origin: string; destination: string }`: `labelsFromName(name)` if it returns a value, else `{ origin: input.origin.placeName ?? 'Start', destination: input.destination.placeName }`.
- `enum CommuteIcon { Home = 'home', Work = 'work', Place = 'place' }` and `commuteIcon(label: string): CommuteIcon` (case-insensitive trimmed equality with "home" or "work").
- `commuteSubtitle(commute): string`: `"<origin.detail ?? origin.label> to <destination.detail ?? destination.label>"`.
- `savedPlaces(commutes): SavedPlace[]`: every commute's origin then destination in creation order, skipping a place whose label matches an earlier one case-insensitively and lies within 50 m of it.

**Commute store** (`src/storage/commutesStore.ts`): state `{ commutes: Commute[] }` ordered by `createdAt`; `addCommute(input: NewCommute): { ok: true; commute: Commute } | { ok: false; error: CommuteNameError | 'limit' }` (ID from `expo-crypto` `randomUUID()`, labels from `endLabels`, `createdAt` from an injectable clock); `renameCommute(id, name)` with the same validation (labels are recomputed from the new name only when it has the "A → B" form; otherwise the existing labels stay); `deleteCommute(id)`; selectors `useCommutes()` and `useCommute(id)`. Persisted under `chidock.commutes.v1`.

**Validated persistence** (`src/storage/persisted.ts`): `createValidatedStorage(schema, defaults)` wraps AsyncStorage for Zustand's `persist` so that a missing key, unparseable JSON, or data failing the Zod schema yields the defaults. Persisted shapes include a `version: 1` field.

**Settings sheet.** Register `settings` in `app/_layout.tsx` as `presentation: 'formSheet'` with `sheetGrabberVisible: true` and a full-height detent. `app/settings.tsx` composes components from `src/settings/`:

- `SettingsHeader`: "Settings" in `LargeTitle` and a "Done" pill (36 high, radius 18, `accent`, 16 / 600) that closes the sheet.
- `SettingsSection`: header text, a grouped container, and an optional caption.
- `StepperRow`: label, value, and "−" / "+" buttons (disabled at the bounds), with accessibility labels "Decrease minimum bikes", "Increase minimum bikes", and the dock equivalents, and `accessibilityValue` set to the number.
- `CommuteRow`: round icon (from `commuteIcon` of the origin label), name in `Headline`, `commuteSubtitle` in `Secondary`, chevron; opens `/commute/<id>`. With no commutes, the section shows one row "No saved commutes yet" in `textSecondary`.

**Commute edit sheet** (`app/commute/[id].tsx`, form sheet): title "Edit commute" in `SheetTitle`; "NAME" overline and a single-line text field (glass, 50 high, radius 16, `Body` text) prefilled with the name; a `Secondary`-style line "<origin label> to <destination label>"; a Primary "Save" button (disabled while the name is invalid or unchanged; validation messages "Enter a name" and "Use 40 characters or fewer" below the field); a Text button "Delete commute" in `danger` that asks "Delete <name>?" with "Delete" (destructive) and "Cancel", then deletes and closes. An unknown ID closes the sheet.

**Placeholder.** Add a sliders `IconButton` to FE-00's placeholder that opens `/settings` (FE-04 replaces the placeholder).

**Red-green increments.** Tests use the AsyncStorage Jest mock (`@react-native-async-storage/async-storage/jest/async-storage-mock`) and a mocked `expo-router`. Stores: defaults; clamping 0 → 1 and 25 → 20; a value written, the store rebuilt from storage, the value read back; corrupted JSON and out-of-range stored values yield defaults. Rules: every example in Artifacts and Notes. Store: add, the 11th add returns `limit`, rename, delete, persistence round trip. Settings sheet: renders both values; "+" raises bikes to 3 and persists; "−" is disabled at 1; commute rows show the subtitle and navigate on press. Edit sheet: rename saves; an empty name disables Save and shows "Enter a name"; delete after confirming (mocked `Alert.alert` invoking the destructive button) removes the commute. Each red run fails on assertions against stubs that return defaults or render nothing.

## Concrete Steps

```sh
git switch main && git pull --ff-only && git switch -c codex/fe-03-saved-data-and-settings
cd apps/mobile
pnpm exec expo install @react-native-async-storage/async-storage expo-crypto
pnpm add zustand@^5 zod@^4
cd ../..
pnpm --filter @chidock/mobile test        # red, then green per increment
pnpm lint && pnpm typecheck && pnpm test
pnpm --filter @chidock/mobile run ios:check   # outside the sandbox
pnpm ios                                       # manual persistence check
```

## Validation and Acceptance

1. `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass with the tests named above, and red evidence is recorded.
2. `ios:check` prints `PASS ios build`.
3. In the simulator: open Settings from the placeholder, press "+" on "Minimum bikes at pickup" to reach 3 and "−" on docks to reach 1 ("−" is then disabled), press Done, force-quit (`xcrun simctl terminate booted com.jacobrubin.chidock`), relaunch, reopen Settings: values are 3 and 1.
4. A screenshot of the Settings sheet next to `docs/design/screens/settings.png` shows the same sections, copy, and colors (minus the FE-04 rows); record it.

## Idempotence and Recovery

All steps repeat safely. To reset stored data in the simulator, delete the app (`xcrun simctl uninstall booted com.jacobrubin.chidock`). Changing a persisted shape later requires a new key version (`v2`) and a migration; never reinterpret `v1` data.

## Artifacts and Notes

Rule examples (each is a test case):

| Input | Expected |
| --- | --- |
| `labelsFromName('Home → Work')` | `{ origin: 'Home', destination: 'Work' }` |
| `labelsFromName('Gym -> Office')` | `{ origin: 'Gym', destination: 'Office' }` |
| `labelsFromName('Morning ride')`, `labelsFromName('→ Work')` | `null` |
| `endLabels` with name "Morning ride", current-location start, destination "Wrigley Field" | `{ origin: 'Start', destination: 'Wrigley Field' }` |
| `commuteIcon(' home ')`, `commuteIcon('Work')`, `commuteIcon('Gym')` | `Home`, `Work`, `Place` |
| `commuteSubtitle` with details "West Loop" and "River North" | `West Loop to River North` |
| `commuteSubtitle` with null details, labels Start and Wrigley Field | `Start to Wrigley Field` |
| `savedPlaces` for "Home → Work" and "Work → Home" with the same coordinates | `[Home, Work]` |
| `validateName('   ')`, a 41-character name | `Empty`, `TooLong` |

Test coordinates use the Loop and Navy Pier only. Record installed versions of `zustand`, `zod`, `@react-native-async-storage/async-storage`, and `expo-crypto`.

**Installed versions.** `zustand` 5.1.0, `zod` 4.6.7 (same as the backend), `@react-native-async-storage/async-storage` 2.2.0, `expo-crypto` 58.0.9.

Pull request: [#34](https://github.com/jacob-rubin/chidock/pull/34).

**Red evidence** (`pnpm --filter @chidock/mobile exec jest --no-watchman <path>`, against stubs that return defaults or render nothing):

- `test/storage/settingsStore.test.ts`: 2 failed, 6 passed. Clamping received the default `2`, and persistence read `null` from `chidock.settings.v1`. The four fallback cases passed against the stub because it never reads storage; they guard the real loader.
- `test/storage/commuteRules.test.ts`: 12 failed, 2 passed (the passing ones are the constants). For example, `validateName('   ')` returned `null`.
- `test/storage/commutesStore.test.ts`: 9 failed, 3 passed. The stub's `addCommute` returned `limit`.
- `test/settings/SettingsScreen.test.tsx`: 7 failed ("Unable to find an element with text: Settings", etc.). The later VoiceOver fix failed with "Received … {"max": 20, "min": 1, "now": 4}" before `text` was added.
- `test/settings/CommuteEditScreen.test.tsx`: 6 failed ("Unable to find an element with text: Edit commute"; `router.back` called 0 times for an unknown ID).

**Green evidence.**

- `pnpm lint`: `All matched files use Prettier code style!`, ESLint clean. `pnpm typecheck`: every package `Done`.
- `pnpm test` (outside the sandbox): shared 156, e2e 81, refresh-job 64, mobile 26 suites / 174 tests, API 275, all passed.
- `pnpm --filter @chidock/mobile run ios:check`: `PASS ios build`.

**Simulator check** (iPhone 18 Pro, iOS 27.0, `pnpm ios`). Opened Settings from the placeholder's sliders button. Pressed "+" on bikes (2 → 3) and "−" on docks (2 → 1); "Decrease minimum docks" then reported disabled. Pressed Done, ran `xcrun simctl terminate booted com.jacobrubin.chidock` and `xcrun simctl launch booted com.jacobrubin.chidock`, and reopened Settings: bikes 3, docks 1, docks "−" disabled. AsyncStorage on the device held `{"state":{"minBikes":3,"minDocks":1,"welcomeSeen":false},"version":1}`. With two commutes seeded into the simulator's AsyncStorage ("Home → Work" and "Work → Home", West Loop and River North), the sheet matched `docs/design/screens/settings.png` without the FE-04 rows. It showed the large title and blue Done pill, uppercase section headers, both steppers (blue 3, orange 1) in one grouped card with a separator, the caption copy, and commute rows with a blue home icon and an orange briefcase, name, subtitle ("West Loop to River North"), and chevron. Tapping "Home → Work" opened "Edit commute" with the name filled in and Save disabled. Renaming it to "Weekday ride" and saving closed the sheet, and the row showed "Weekday ride" with the same icon and subtitle.

## Interfaces and Dependencies

- `src/storage/types.ts`: `SavedPlace`, `Commute`, `NewCommute`.
- `src/storage/settingsStore.ts`: `useSettings` with `minBikes`, `minDocks`, `welcomeSeen`, `setMinBikes`, `setMinDocks`, `markWelcomeSeen`.
- `src/storage/commutesStore.ts`: `useCommutes`, `useCommute`, `addCommute`, `renameCommute`, `deleteCommute`.
- `src/storage/commuteRules.ts`: `MAX_COMMUTES`, `MAX_NAME_LENGTH`, `CommuteNameError`, `validateName`, `labelsFromName`, `endLabels`, `CommuteIcon`, `commuteIcon`, `commuteSubtitle`, `savedPlaces`.
- `src/settings/`: `SettingsHeader`, `SettingsSection`, `StepperRow`, `CommuteRow` (FE-04 adds rows using these).
- Routes: `/settings`, `/commute/[id]` (form sheets).
- Storage keys: `chidock.settings.v1`, `chidock.commutes.v1`.
- Libraries: `zustand@^5`, `zod@^4` (same major as the backend), `@react-native-async-storage/async-storage` and `expo-crypto` (Expo-matched versions).
- Consumers: FE-04 (home chips, search's saved section, plan screen, Add commute, Station data row), FE-05 (thresholds for `/v1/trip`, save-commute sheet), FE-06 (thresholds for re-checks).

