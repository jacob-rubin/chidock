# ChiDock iOS app

The app is an Expo development build (`@chidock/mobile`), not an Expo Go app. The `ios/` directory is generated and ignored; native settings belong in `app.config.ts`, not in manual Xcode edits.

## Source layout

Application code lives in `src/`. Expo Router routes in `src/app/` only re-export screens from `src/screens/`; visual pieces live in `src/components/`. Query hooks, map scenes and app lifecycle hooks live in `src/hooks/`; screens call them directly. Zustand stores, external services, pure utilities, shared types and constants have separate top-level folders. Tests mirror this layout under `test/`.

TanStack Query caches server responses—including station lists, trip plans and their `snapshot` freshness metadata—using defaults in `src/config/queryClient.ts`.

Use `@/` imports from `src/`. Components and hooks cannot import screens or routes. Stores, services and utilities cannot import UI, navigation or app hooks. Services and utilities cannot import stores. Application source cannot import tests. See [the mobile agent guide](../docs/agents/MOBILE.md) for the complete conventions and examples.

## One-time Mac setup

Install Node 24 or newer and pnpm, then install Xcode with an iOS 18.4 or newer simulator runtime. Select Xcode and install CocoaPods and Watchman:

```sh
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
sudo xcodebuild -license accept
xcodebuild -downloadPlatform iOS
brew install cocoapods watchman
```

No Apple Developer account, signing certificate, or cloud credentials are needed for simulator builds.

## Build and launch from the terminal

From the repository root:

```sh
pnpm install
pnpm ios
```

`pnpm ios` generates the native project, installs CocoaPods dependencies, builds the app, installs it in an iOS simulator, and launches it. Home shows a dark map with nearby station counts, a glass **Where to?** bar, saved commutes, and location and settings controls.

To check only that the native project builds, without launching a simulator:

```sh
pnpm --filter @chidock/mobile run ios:check
```

A successful check ends with `PASS ios build`.

## Daily development in the Xcode simulator

Use an Expo development build in **Debug** configuration and keep Metro running. This enables Fast Refresh: saving JavaScript or TypeScript updates the running app without another Xcode build, preserving component state when possible.

1. From the repository root, start Metro in a terminal and leave it running:

   ```sh
   pnpm mobile
   ```

   This runs `expo start --dev-client --ios` on port 8081 and opens the installed development build in the iOS Simulator. From `mobile/`, `pnpm run start` does the same thing. **Do not set `CI=1` or `CI=true`** in this terminal: Expo's CI mode disables watch mode and reloads. If your environment sets `CI` globally, start it with:

   ```sh
   unset CI
   pnpm mobile
   ```

   To browse the app source, press `m` in the Metro terminal with the app connected, then choose **Tools → Source code explorer** and search for `HomeScreen.tsx`.

2. To build or debug in Xcode, open the generated workspace from the repository root in a second terminal:

   ```sh
   open mobile/ios/ChiDock.xcworkspace
   ```

   If `ios/` does not exist yet, or after changing native configuration or native dependencies, generate it first:

   ```sh
   pnpm --filter @chidock/mobile exec expo prebuild --platform ios --clean
   open mobile/ios/ChiDock.xcworkspace
   ```

3. Open `ChiDock.xcworkspace`, not `ChiDock.xcodeproj`. In Xcode, select the **ChiDock** scheme and an iPhone simulator running iOS 18.4 or newer, then choose **Product → Run** (⌘R). Use the normal Debug run, not an Archive or Release build.

4. Wait for the app to launch and connect to the Metro terminal. Leave both Metro and the simulator running while you edit source files. You do not need to rerun `pnpm ios`, prebuild, or Xcode for ordinary JavaScript and component changes.

### Verify Fast Refresh works

1. Confirm the Metro terminal shows its `Waiting on http://localhost:8081` address and does **not** say `Metro is running in CI mode, reloads are disabled`.
2. With the app visible in the simulator, open `mobile/src/screens/home/WelcomeScreen.tsx` and temporarily change the visible text `ChiDock` to `ChiDock Reloaded`.
3. Save the file. The simulator should update automatically without an Xcode rebuild. Undo the edit and save again; the original text should return.

If the text does not update, focus the simulator and press **⌘R** to request a reload, or **⌘D** to open the development menu and choose **Reload**. Then check the troubleshooting steps below.

### Fast Refresh troubleshooting

- Stop Metro and restart it with `CI` unset as shown above. Watch mode must be enabled for automatic reloads.
- Make sure the app is the ChiDock development build launched in Debug mode, not Expo Go, a Release build, or a previously exported production bundle.
- Keep Metro on the same Mac as the simulator. If the app cannot connect, reload it from the development menu after Metro is ready, then stop and relaunch it from Xcode.
- Clear Metro's transform cache if reloading still fails:

  ```sh
  pnpm --filter @chidock/mobile exec expo start --dev-client --clear
  ```

- Confirm Watchman is installed with `watchman version`; reinstall it with `brew install watchman` if needed.
- Fast Refresh does not apply native changes. After editing `app.config.ts`, config plugins, or native dependencies, regenerate and rebuild with `pnpm ios` (or prebuild followed by **Product → Run** in Xcode).

## Other iteration and troubleshooting

- `expo prebuild --clean` deletes and recreates `ios/`. Do not keep manual edits there.
- If `xcodebuild` is unavailable, confirm `xcode-select -p` points to `/Applications/Xcode.app/Contents/Developer`.
- Confirm `xcodebuild -version` and `pod --version` both print versions before investigating app code.
- Capture the running simulator with `xcrun simctl io booted screenshot /tmp/chidock-simulator.png`.
- If the simulator itself is misbehaving, shut it down and erase it with `xcrun simctl shutdown all && xcrun simctl erase all`, then run `pnpm ios` again.
