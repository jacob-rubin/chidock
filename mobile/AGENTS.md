# Mobile

Read this before editing the iOS app. [Style](../docs/agents/STYLE.md), [testing](../docs/agents/TESTING.md) and [guardrails](../docs/agents/GUARDRAILS.md) still apply. The choices behind these rules are TD-22 to TD-26, TD-28, TD-34 and TD-36 in [technical decisions](../docs/TECHNICAL_DECISIONS.md), and the [design screens](../docs/design/README.md) show how the app should look.

Paths below are inside `mobile/src/` unless they start with `mobile/`. Run commands from the repo root.

## Limits

- The app is iPhone only, portrait, dark only and iOS 26 or later. Do not add Android code, a light theme, or fallbacks for older iOS versions.
- It runs as an Expo development build. Expo Go does not work.
- `mobile/ios/` is generated. Change native settings in `mobile/app.config.ts` or a config plugin. Keep `scheme` set there, because deep links need it.
- Everything in the app bundle is public, including `EXPO_PUBLIC_*` variables. Keep secrets on the server.
- Do not add analytics, crash reporting or background location.
- Ask before adding a library. Install Expo and React Native packages with `pnpm --filter @chidock/mobile exec expo install <pkg>`, which picks the version that matches the SDK.

## Where code goes

| Folder | Holds |
| --- | --- |
| `app/` | Expo Router routes and layouts. A route file only re-exports its screen. |
| `screens/<area>/` | Full screens and routed sheets |
| `components/<area>/` | Every other visual piece, even one used by a single screen. Shared controls and surfaces are in `components/ui`. |
| `hooks/queries/` | One TanStack Query hook per endpoint |
| `hooks/map/` | The map scene each screen publishes |
| `hooks/` | App lifecycle and trip coordination |
| `stores/` | One Zustand store per responsibility |
| `services/` | API client, location, storage, App Check, and links to Apple Maps and Divvy |
| `utils/<subject>/` | Calculations with no state or I/O |
| `types/`, `constants/` | Declarations used by more than one file |
| `theme/`, `config/` | Visual tokens, and runtime and query settings |

Name component and screen files after their PascalCase export, and use camelCase for other files. Import with `@/`, or `./` within a folder. Lint enforces which folders may import each other. If it rejects an import, connect the two sides in a hook or provider.

Reuse `@chidock/shared/mobile` and the generated API types before adding a type. Run `pnpm api:sync` after the API contract changes.

## State and data

- **Server data** stays in TanStack Query, including each response's `snapshot` freshness. Query hooks call `api` from `services/api/client.ts`. Each hook sets its own refresh timing, so keep those values unless the task is to change them.
- **Shared app state** lives in Zustand. Read it through a store's selector hooks. Outside render, call actions with `getState()`. Do not add functions that only forward to an action.
- **Screens** call their selectors, query hook and map scene hook directly. Do not wrap them in a hook used by one screen.
- **Effects** list every dependency and clean up their timers, listeners and subscriptions. Lint only warns about a missing dependency.
- **Saved data** uses AsyncStorage and is validated with Zod when read. Settings, commutes and recent places persist through their stores. A trip in progress persists through `useTripController`, and `useTripResume` reopens it. Never save Apple's place names, addresses or coordinates. Save a `SavedPlace` and look the details up again (TD-37). Journey, location and map state stay in memory.
- **The journey** keeps the itinerary the rider chose. A query refresh must never change the route they are reading.
- **Trip mode** changes only through `dispatchTrip`. The rules are pure functions in `utils/trip/tripMachine.ts`, and the controller runs the effects they return.
- **The map** is one `MapCanvas`, mounted by the `(map)` layout. Screens describe markers, lines and camera through `usePublishedScene`, and only the current owner can clear the scene. Anything that hides the bottom of the map reports its height with `useMapBottomCover`, which keeps Apple's logo and legal link visible. Show Apple's place names and addresses only on screens drawn over the map.

## Building UI

These rules win over older code nearby.

- Build controls with SwiftUI from `@expo/ui/swift-ui`. Start with `Button`, `GlassButton`, `IconButton`, `PanelIconButton` and `TextField` in `components/ui`. Do not make a control from `Pressable`, or use React Native's `TextInput` or `Switch`. A content row that opens something can stay a `Pressable`.
- Put SwiftUI views inside `SwiftUIHost`, which sets the dark appearance and text size limit. Tailwind classes do not work inside it, so use modifiers from `@expo/ui/swift-ui/modifiers`.
- In a SwiftUI `List` with `SwipeActions`, keep the default button style on rows. With `buttonStyle('plain')`, sliding one row while another is open taps it.
- Use React Native views with NativeWind `className` for layout and content. Use `style` for values computed at runtime. Register third-party components that lack `className` in `theme/interop.ts`.
- Use `AppText` with a `TextVariant` for all text outside SwiftUI. Do not add other wrappers around `Text`, `View` or `Pressable`.
- Put anything that floats over the map on `GlassSurface`, and wrap form sheets in `GlassSheet`. Do not stack glass on glass or imitate it with blur. Cards inside a panel use `Card`.
- Take SF Symbols from `components/ui/symbols.ts` inside SwiftUI, and use `Icon` elsewhere.

## Testing and finishing

Tests in `mobile/test/` mirror `mobile/src/`. Replace API methods with `jest.spyOn(api, ...)`. Jest cannot run SwiftUI, so add a stand-in to `mobile/test/mocks/swiftUi.tsx` for each new SwiftUI view.

1. Run `pnpm check mobile`.
2. If packages changed, run `pnpm --filter @chidock/mobile run doctor`.
3. If native code, packages or config changed, rebuild with `pnpm ios` and say so in the handoff. `pnpm mobile` is enough for other changes.
4. For visible changes, follow the [mobile UI check](../.agents/skills/mobile-ui-check/SKILL.md).

If the build, simulator or Metro misbehaves, use [mobile diagnostics](../.agents/skills/debug-mobile/SKILL.md). See the [mobile README](README.md) for setup and the [iOS release runbook](../docs/runbooks/ios-release.md) for TestFlight.
