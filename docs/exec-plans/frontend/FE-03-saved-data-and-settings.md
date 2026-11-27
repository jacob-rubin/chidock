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

- [ ] Confirm FE-00 is `done`; create `codex/fe-03-saved-data-and-settings` from an up-to-date `main`; `pnpm test` passes (baseline).
- [ ] Install `zustand`, `@react-native-async-storage/async-storage`, `zod`, `expo-crypto`.
- [ ] Settings store (defaults, clamping, persistence, invalid stored data): red, then green.
- [ ] Commute rules (`labelsFromName`, `commuteIcon`, `savedPlaces`, name validation): red, then green.
- [ ] Commute store (add, rename, delete, limit of 10, persistence): red, then green.
- [ ] Settings sheet (`app/settings.tsx` and `src/settings/` components): render tests red, then green.
- [ ] Commute edit sheet (`app/commute/[id].tsx`): red, then green.
- [ ] Placeholder settings button; simulator check of persistence; `ios:check` passes.
- [ ] Run every check in Validation and Acceptance, record evidence, update the index, and open the pull request.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: Separate minimums for bikes and docks, as the design's Settings screen shows. Rationale: the design answers the product spec's open question "Should threshold N differ for pickup and dropoff?"; `/v1/trip` already accepts `minBikes` and `minDocks`. Date: 2026-11-26.
- Decision: On-device state uses Zustand stores persisted to AsyncStorage under versioned keys `chidock.settings.v1` and `chidock.commutes.v1`, validated with Zod on load; invalid or unreadable data falls back to defaults instead of crashing. Rationale: TD-25; small, typed, and testable with the AsyncStorage Jest mock. Date: 2026-11-26.
- Decision: "Saved places" are the distinct ends of saved commutes, not a separate list. Rationale: the design's saved places ("Home · West Loop", "Work · River North") are exactly the ends of its two commutes, and the spec has no separate saved-places feature. Date: 2026-11-26.
- Decision: A commute's end labels come from its name when the name has the form "A → B" (also "A -> B"); otherwise the start is labeled with its place name, or "Start" when it was the current location, and the destination with its place name. Rationale: lets "Home → Work" produce the "Home" and "Work" places in the design without asking for extra labels. Date: 2026-11-26.
- Decision: Commute icons are derived from the start label: "Home" gets the home icon on `accent`, "Work" the briefcase on `dropoff`, anything else a pin on `fillControl`. Rationale: matches the design's chips and list without an icon picker. Date: 2026-11-26.
- Decision: At most 10 saved commutes; names are 1 to 40 characters after trimming. Rationale: keeps the home chips and lists usable; the design shows two. Date: 2026-11-26.
- Decision: Tapping a commute in Settings opens a small edit sheet (rename or delete) that the design does not show; it reuses the design's field, button, and list styles. Rationale: the design's rows have chevrons, and users need a way to fix or remove a commute. Date: 2026-11-26.

## Outcomes & Retrospective

Not started.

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

