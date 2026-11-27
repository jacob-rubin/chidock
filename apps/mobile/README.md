# ChiDock iOS app

The app is an Expo development build (`@chidock/mobile`), not an Expo Go app. The `ios/` directory is generated and ignored; native settings belong in `app.config.ts`, not in manual Xcode edits.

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

`pnpm ios` generates the native project, installs CocoaPods dependencies, builds the app, installs it in an iOS simulator, and launches it. The placeholder screen has a dark background, a glass **Where to?** bar, and a **Use my location** button.

To check only that the native project builds, without launching a simulator:

```sh
pnpm --filter @chidock/mobile run ios:check
```

A successful check ends with `PASS ios build`.

## Run through Xcode

Generate the workspace and install its native dependencies from the repository root:

```sh
pnpm --filter @chidock/mobile exec expo prebuild --platform ios --clean
open apps/mobile/ios/ChiDock.xcworkspace
```

Open `ChiDock.xcworkspace`, not `ChiDock.xcodeproj`. In Xcode:

1. Select the **ChiDock** scheme.
2. Select an iPhone simulator running iOS 18.4 or newer.
3. Choose **Product → Run** (⌘R).

For JavaScript changes and reloads, leave Metro running in a separate terminal:

```sh
pnpm mobile
```

## Iterating and troubleshooting

- JavaScript and component changes normally reload through Metro; rerun `pnpm ios` after changing native configuration or dependencies.
- `expo prebuild --clean` deletes and recreates `ios/`. Do not keep manual edits there.
- If `xcodebuild` is unavailable, confirm `xcode-select -p` points to `/Applications/Xcode.app/Contents/Developer`.
- Confirm `xcodebuild -version` and `pod --version` both print versions before investigating app code.
- Capture the running simulator with `xcrun simctl io booted screenshot /tmp/chidock-simulator.png`.
- If the simulator itself is misbehaving, shut it down and erase it with `xcrun simctl shutdown all && xcrun simctl erase all`, then run `pnpm ios` again.
