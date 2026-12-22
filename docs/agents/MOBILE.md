# Mobile

Read this before writing or editing the iOS app in `mobile/`. [STYLE.md](STYLE.md), [TESTING.md](TESTING.md), and [GUARDRAILS.md](GUARDRAILS.md) still apply. Application paths below are inside `mobile/src/` unless they start with `mobile/`, `docs/`, or a root command.

## Project

- iOS-only React Native app built with Expo (Expo Router, TypeScript). The workspace package is `@chidock/mobile`.
- Target iPhone only (`supportsTablet: false`). Do not add Android-specific code, config, or an `android/` directory.
- Run a development build (`expo-dev-client`), not Expo Go.

## Stack

| Need                    | Use                                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- |
| Routing                 | Expo Router (file-based, `app/` folder)                                                                     |
| Layout and styling      | NativeWind (Tailwind CSS classes via `className`; use the Tailwind major version NativeWind's docs require) |
| Native controls         | SwiftUI from `@expo/ui/swift-ui` (buttons, text fields, pickers, steppers, forms, menus)                    |
| Floating surfaces       | Liquid Glass through `GlassSurface` (`expo-glass-effect`)                                                   |
| Server data             | TanStack Query                                                                                              |
| App state               | Zustand                                                                                                     |
| Tokens and secrets      | `expo-secure-store`                                                                                         |
| Small key-value storage | `expo-sqlite/kv-store` or MMKV                                                                              |
| Images                  | `expo-image`                                                                                                |
| Animations and gestures | `react-native-reanimated` + `react-native-gesture-handler`                                                  |
| Long lists              | FlashList                                                                                                   |
| Crash reporting         | `@sentry/react-native`                                                                                      |
| Tests                   | `jest-expo` + React Native Testing Library                                                                  |

Do not add a library for something this stack already covers without asking.

NativeWind 4 (Tailwind CSS 3), Reanimated, `@expo/ui`, and `expo-glass-effect` are installed. Screens use `className`. `expo-secure-store`, `expo-sqlite/kv-store`, MMKV, `expo-image`, Gesture Handler, FlashList, and Sentry are not installed yet. Saved settings and commutes still persist with AsyncStorage (TD-25). TD-23 is still dark-only. Match the neighboring code until a task adopts one of those. Do not install one of these libraries as a side effect of another task.

## Commands

Run these from the repo root.

| Task                                          | Command                                                                                                  |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Start the dev server                          | `pnpm mobile`                                                                                            |
| Build and run the dev client in the simulator | `pnpm ios`                                                                                               |
| Build and run on a physical iPhone            | `pnpm --filter @chidock/mobile exec expo run:ios -- --device`                                            |
| Install a package                             | `pnpm --filter @chidock/mobile exec expo install <pkg>`                                                  |
| Fix package versions after an SDK upgrade     | `pnpm --filter @chidock/mobile exec expo install --fix`                                                  |
| Check project health                          | `pnpm --filter @chidock/mobile run doctor`                                                               |
| Lint                                          | `pnpm lint`                                                                                              |
| Type-check                                    | `pnpm --filter @chidock/mobile typecheck`                                                                |
| Test                                          | `pnpm --filter @chidock/mobile test`                                                                     |
| Store build                                   | `pnpm --filter @chidock/mobile exec eas build --profile development\|preview\|production --platform ios` |
| OTA update (JS-only)                          | `pnpm --filter @chidock/mobile exec eas update --branch production`                                      |

Install Expo and React Native packages with `expo install`, never `npm install` or a plain `pnpm add`. `expo install` picks the version that matches the SDK. `pnpm lint` is the repo's ESLint and Prettier check; there is no separate `expo lint` script.

`eas.json` is not in the repo yet. Do not add an EAS profile or an `eas update` setup unless that is the task.

## Project structure

Application source lives in `mobile/src/`. Build configuration, assets, scripts, and the generated `ios/` directory stay at the `mobile/` root. `ios/` is generated by `pnpm exec expo prebuild` and gitignored. Never edit it by hand. Change native config through `mobile/app.config.ts` or a config plugin.

- `app/` holds Expo Router routes and layouts. `_layout.tsx` defines the navigator for its folder. `[param].tsx` is a dynamic segment. `(group)` folders do not affect the URL. A route file re-exports its screen and does not hold the screen body.
- `screens/<area>/` holds full screens and routed sheets only, grouped by rider flow (`home`, `search`, `results`, `route`, `settings`, `trip`).
- `components/<area>/` holds every other visual component, including one used by only one screen. `components/ui` is the design chrome (`GlassSurface`, `Panel`, `Banner`, `Icon`, `FullScreenBackground`, `SettingsSection`). `components/map` renders the persistent map. Do not add new wrappers around `Text`, `View`, or `Pressable`. Controls use SwiftUI and floating surfaces use Liquid Glass; see [SwiftUI and Liquid Glass](#swiftui-and-liquid-glass).
- `hooks/queries/` holds one TanStack Query hook per API endpoint and cache policy (`useNearbyStations`, `usePlaceSearch`, `useTripPlan`). `hooks/map/` describes one screen's map scene. App lifecycle hooks (`useLocationTracking`, `useLaunchRouting`, `useHydrated`) stay directly in `hooks/`.
- `stores/` holds one Zustand store per responsibility. `journeyStore` holds the current request and the selected itinerary together. `mapStore` holds the shared map scene. Settings and commutes persist. Journey, location and map stay in memory.
- `services/` talks to external systems and keeps helpers private to that integration. `services/api` is the HTTP client. `services/locationService.ts` talks to Expo Location. `services/appleMapsService.ts` opens Apple Maps. `services/storage/validatedStorage.ts` reads and writes device storage.
- `utils/` holds calculations that do not own state or perform I/O, grouped by subject.
- `types/` and `constants/` hold declarations shared by more than one file, grouped by subject. Keep component props, internal store types, and a value used by one file with that file. Reuse `@chidock/shared/mobile` and generated API types before adding a local one.
- `theme/` holds colors, type, layout, glass, and NativeWind interop.
- `config/runtimeConfig.ts` reads runtime values from Expo. `config/queryClient.ts` defines cache and retry defaults. Build-time values stay in `mobile/app.config.ts`.

There is no `features/` or `lib/` directory. Create a subject subfolder when it has code. Do not create an empty folder to match this list.

### Names

Match a component or screen filename to its PascalCase export, such as `ResultsScreen.tsx`. Use descriptive camelCase for other TypeScript files, such as `useTripPlan.ts`, `journeyStore.ts`, `commuteTypes.ts`, and `commuteLimits.ts`. Keep Expo Router filenames. A test mirrors its source name under `mobile/test/`.

### Imports

Import with the `@/` alias. A same-folder `./` import is fine. Components and hooks do not import `screens/` or `app/`. Stores, services, and utilities do not import UI, navigation or app hooks. Services and utilities cannot import stores or create Zustand state. A provider or hook connects them. Application source does not import `mobile/test`. ESLint checks these paths. It does not prove the whole dependency graph, so use judgment for a new boundary.

A screen calls its store selectors, query hook and map scene hook directly. Do not wrap them in a single-caller screen hook that hands the same values back. For example, `HomeScreen` reads the location and settings stores, calls `useNearbyStations` and passes the result to `useHomeScene`. Search and Plan each call `usePlaceSearch`, which waits 300 ms after typing stops so callers cannot send an undebounced place search.

A store exports selector hooks for reading, such as `useCommutes()` and `useLocationPermission()`. Outside render, call an action through the store's `getState()`, as in `useCommutesStore.getState().addCommute(input)` or `useLocationStore.getState().request()`. Do not export plain functions that only forward to a store action.

### State

TanStack Query owns server responses. Zustand owns shared app state. `useState` owns temporary input and view state. Preserve the current refresh windows. Nearby stations poll every minute while focused, place search stays fresh for five minutes, and a trip plan stays fresh for one minute without refreshing on focus.

Query hooks import the `api` client from `services/api/client.ts`. It builds the HTTP client from runtime config on the first request, and tests replace a method with `jest.spyOn(api, ...)`. `createApiClient` stays exported for the client's own tests. `QueryProvider` supplies `QueryClientProvider` and forwards foreground changes to TanStack Query. Station lists, trip responses and their `snapshot` freshness metadata stay in TanStack Query; Home and Settings read `nearby.data.snapshot`, and Results reads `trip.snapshot`.

`setRequest` replaces the journey and clears the selected itinerary. `selectTrip` captures the itinerary the rider chose. `associateCommute` records a saved commute without changing that itinerary. `clear` removes both. A cache refresh cannot change the route the rider is reading.

The `(map)` layout keeps one `MapCanvas` mounted. Each map screen publishes its markers, lines, and camera through its own hook. `usePublishedScene` gives that screen an owner. Only the current owner can clear the scene when it leaves.

### Tests

Tests live in `mobile/test/` and mirror `mobile/src/`. Shared examples live in `mobile/test/fixtures/`. Shared test helpers live in `mobile/test/helpers/`. Setup stays in `mobile/test/setup.ts`.

## Code conventions

- TypeScript `strict` mode. No `any` without a comment explaining why.
- Function components and hooks only. No class components.
- Never mutate state. Return new arrays and objects (`[...items, x]`, `{ ...obj, key }`).
- Use the updater form when new state depends on old state: `setCount(c => c + 1)`.
- Call hooks at the top level only, never inside conditions, loops, or callbacks.
- Every `useEffect` lists all its dependencies and returns a cleanup for subscriptions, timers, and listeners.
- Fetch server data with TanStack Query, not `useEffect` plus `useState`.
- All text must be inside a `<Text>` component.
- In JSX conditionals use `count > 0 && ...` or a ternary, never `count && ...`.
- Use FlashList or `FlatList` for lists. Never `ScrollView` plus `.map()` for long data.
- Use `KeyboardAvoidingView` on screens with text inputs.
- Follow [STYLE.md](STYLE.md) for shared types, short comments, and string enums.

## Styling

- Style React Native views with NativeWind `className` utilities. For a third-party component that does not accept `className` (for example `expo-image`), register it with NativeWind's `cssInterop` once, in a shared file. Avoid `StyleSheet.create` unless a value must be computed at runtime.
- Support light and dark mode with `dark:` variants. The app follows the system setting (`userInterfaceStyle: "automatic"`).

Leave the current dark theme in place until a task changes TD-23. `app.config.ts` still sets `userInterfaceStyle: 'dark'`.

### SwiftUI and Liquid Glass

SwiftUI takes precedence over hand-built controls, and the whole app uses Liquid Glass. Both rules win over matching older neighboring code.

- Build every control with SwiftUI: buttons, text fields, pickers, toggles, steppers, menus, and settings forms. Start with the shared ones in `components/ui`: `Button`, `GlassButton`, `IconButton`, `PanelIconButton`, and `TextField`. Do not build a control from `View` and `Pressable`, and do not use React Native's `TextInput` or `Switch`.
- Use React Native views and NativeWind for screen layout, text, and content rows. A content row that opens something, such as a search result, can stay a `Pressable`.
- Put SwiftUI views inside `SwiftUIHost`, which sets the dark appearance and the text size limit. Size it with `style` or `matchContents`. Tailwind classes do not apply inside it; use modifiers from `@expo/ui/swift-ui/modifiers`.
- Put everything that floats over the map (bars, pills, banners, and panels) on `GlassSurface`. Never imitate glass with a blur or gradient elsewhere.
- Do not stack glass on glass. Cards inside a panel use `Card`, and a `GlassSurface` inside another one draws a plain fill. A `Button` on glass is solid, and one that stands alone is glass. iOS draws the glass behind a form sheet, so wrap the sheet's screen in `GlassSheet`.
- The app requires iOS 26 (TD-23), so Liquid Glass is always available. Do not add availability checks or fallbacks for it.
- Use SF Symbols from `components/ui/symbols.ts` inside SwiftUI controls, and `Icon` in React Native views.
- Jest cannot run SwiftUI. `mobile/test/mocks/swiftUi.tsx` stands in for it, so add a stand-in there when you use a new SwiftUI view, and check the real control in the simulator.

## Config

- Native settings live in `app.config.ts`, not `app.json`. Keep `scheme` set for deep links. The target update policy is `runtimeVersion: { "policy": "fingerprint" }`.
- A change to native code, a native package, or native config in `app.config.ts` needs a new build (`pnpm ios` or `eas build`), not an OTA update.
- Only `EXPO_PUBLIC_*` environment variables reach the app, and they are public. Never put secrets or private API keys in the app. Keep them on the server.
- The EAS `production` profile uses `"autoIncrement": true`.

## Before finishing a task

1. `pnpm --filter @chidock/mobile typecheck` passes.
2. `pnpm lint` passes.
3. `pnpm --filter @chidock/mobile test` passes for the areas you touched. A behavior change still starts from a failing test, as [TESTING.md](TESTING.md) describes.
4. If packages changed, `pnpm --filter @chidock/mobile run doctor` passes.
5. Say whether the change needs a new native build or can ship as an OTA update.
