# FE-10 — iOS end-to-end tests

Branch `codex/fe-10-ios-end-to-end-tests`

## Outcome and acceptance

`pnpm e2e:ios` drives the real app in an iOS simulator through four trips and prints pass or fail for each. The same command runs on a developer's Mac and on Codemagic. It needs no backend, database or Docker, and no Expo, Firebase, Apple or Google Cloud credentials.

| Flow | What it proves |
| --- | --- |
| `full-ride` | A rider can search, start a trip, travel to each stop and arrive |
| `reopen-during-ride` | The app returns to the same trip after iOS closes it |
| `end-trip-early` | Ending a trip returns to Home, and the trip stays ended after a relaunch |
| `dropoff-fills-up` | The app switches to another station when the planned dropoff is full |

Every flow starts with cleared data and the rider in the Loop. The full ride takes these steps.

1. Wait for **Locate me**, which appears once the app has a position. Without a position, search leads to the manual planning screen.
2. Tap **Where to?**, type "Navy" and choose **Navy Pier**.
3. Check the stubbed pickup and dropoff, then tap **See route** and **Start trip**.
4. See `LEG 1 OF 3 · WALK TO PICKUP` and travel to the pickup.
5. See `LEG 2 OF 3 · RIDE TO DROPOFF` and travel to the dropoff.
6. See **Dock your bike** and `LEG 3 OF 3 · WALK TO NAVY PIER`, then travel to the destination.
7. See **You've arrived**, tap **Not now** and return to Home.

Acceptance requires all four flows to pass together five times in a row on a Mac and once on Codemagic. Each flow must also fail when the behavior it covers is broken.

When a dropoff fills up before the ride starts, the app must show **Dropoff changed** and continue to the new station.

## Scope and dependencies

Builds on trip mode from [FE-06](FE-06-trip-mode.md). A passing main flow covers the leg changes in FE-06's outstanding simulator walkthrough. App returns, timing and handoffs there still need a person.

| Path | Change |
| --- | --- |
| `mobile/.maestro/` | One file per flow, and the shared start of a trip in `steps/` |
| `mobile/e2e/stubs.ts` | Answers API and App Check calls from `mobile/test/fixtures/trip.ts` |
| `mobile/e2e/run.sh` | Builds the app, creates and deletes the simulator, runs the flows and prints their names and times |
| `mobile/e2e/install-maestro.sh` | Installs the pinned Maestro version |
| `mobile/e2e/metro.config.js` | Puts the stubs in place of the API client and App Check |
| `mobile/test/e2e/` | Tests for the runner, the stubs and the places the flows visit |
| `codemagic.yaml`, `scripts/ci/test-deploy-triggers.sh` | The `ios-e2e` workflow and the TestFlight exclusion |
| `package.json` | The `e2e:ios` command |

The root `e2e/` package keeps testing the deployed API and does not change. These tests send no HTTP requests. They also do not cover GPS drift, Apple's real routes, App Attest or the Divvy app. Those need a TestFlight ride.

## Design

- **Location** jumps to each stop with Maestro's `setLocation`. The app must detect each arrival, and the flow checks the screen before the next jump because trip mode can skip a phase.
- **API responses** come from `stubs.ts`, which implements `ApiClient` with the Jest trip fixtures. Jest tests keep each flow's stops equal to those fixtures. The destination decides the trip, and the planned dropoff for Ohio Street Beach is full when the app rechecks it.
- **Isolation** happens in Metro. The runner builds with `mobile/e2e/metro.config.js`, which bundles `stubs.ts` in place of the API client and App Check. The app's own Metro config never refers to the stubs, and the app source has no end-to-end exceptions.
- **The app** is an unsigned Release simulator build with an unreachable `API_BASE_URL`. The runner sets `APP_ENV=development` even when the shell has another value. `EXPO_NO_DOTENV=1` keeps a developer's debug token out. It has its own derived data path. The runner reuses an existing `mobile/ios`, including its Firebase file, and generates one with the placeholder when it is missing.
- **The simulator** is created for each run, addressed by its identifier and deleted afterwards, as `mobile-ui-check` does. It opens in Device Hub unless the run is `--headless`, which Codemagic uses. All flows share one Maestro session, because each start takes several seconds. It boots while the app builds, because booting can take many minutes on Codemagic.
- **Privacy.** Maestro's output, home and temporary folders all go in one folder that the runner deletes after success, failure or Ctrl-C. It first stops Maestro's Xcode helper, which can outlive Maestro and write more logs.

### Codemagic

- Add `ios-e2e` after `ios-testflight`, because the trigger test reads the first changeset in the file.
- Exclude `mobile/e2e/**` and `mobile/.maestro/**` from `ios-testflight`. Otherwise a test-only merge uploads a new build.
- Run `ios-e2e` when a merge to `main` changes `mobile/**`, `packages/shared/**` or `codemagic.yaml`, except Markdown files. It is separate from `ios-testflight`, so a failure does not stop the TestFlight upload.
- Compile only for the Mac doing the build. Keep Maestro and compiled code between builds, within the 3 GB that personal accounts can store. The build folder stays in `/tmp`, because Xcode reuses less compiled code when the folder moves.
- Merging this plan changes `codemagic.yaml`, so it uploads one TestFlight build. It also changes `package.json` and `scripts/ci/**`, so it runs backend delivery to dev and prod.

## Checkpoints

- [x] **1. Prove the risky parts.** A Release build opens without the development launcher. Maestro taps SwiftUI buttons and types in search, and the app follows the simulator's location.
- [x] **2. Stub the API and App Check.** Swap them in Metro for end-to-end builds only.
- [x] **3. Add the runner and main flow.** Cleanup must also run after a failure or Ctrl-C. Meet the local acceptance above.
- [x] **4. Add the Codemagic workflow.** The first build passed, and it now runs on merges to `main`.
- [x] **5. Add flows.** Dropoff fills up, app closed mid-ride and reopened, and rider ends early. Keep **Unlock in Divvy** out of the required set because it opens a live link.
- [x] **6. Update the docs.** [Testing](../../agents/TESTING.md), TD-24 in [technical decisions](../../TECHNICAL_DECISIONS.md), the [release runbook](../../runbooks/ios-release.md) and this plan's index row. Run `pnpm docs:check` and `pnpm check`.

## Decisions and evidence

- Flows live in `mobile/.maestro/`, the folder name in [Expo's Maestro guide](https://docs.expo.dev/eas/workflows/examples/e2e-tests/). The runner and stubs stay in `mobile/e2e/`, because TypeScript skips folders that start with a dot. Tests run locally and on Codemagic. Owner decision, 2026-12-23.
- The `ios-e2e` workflow moved into `ios-release`, where a failed flow stops the release. The Codemagic design above describes the earlier separate workflow. See TD-37. Owner decision, 2026-12-24.
- Maestro Cloud was declined because of its monthly price. Expo's build service was left out because Codemagic already builds the app. Owner decision, 2026-12-23.
- `ios-e2e` stays on the M2 Mac and starts automatically only on merges to `main`. A run takes about 21 minutes, mostly because that Mac has 8 GB of memory, which is too slow for pull requests. The M4 Mac needs billing turned on. Owner decision, 2026-12-24.
- Stubbed responses inside the app replaced a local API with PostGIS, and one Maestro flow replaced a TypeScript runner that moved the simulator. The aim was less code to maintain. The cost is that this ride no longer sends HTTP requests. The backend smoke and deployed end-to-end tests are unchanged. Owner decision, 2026-12-23.
- App Check stays on for TestFlight. An earlier version of this plan skipped it in the app source for localhost builds. The Metro swap made that exception unnecessary, so it was removed.
- Maestro over Detox. Detox's documented React Native support trails the app's 0.88. Checkpoint 1 can overturn this.
- Maestro's logs and screenshots hold locations, searches and destinations, which the [guardrails](../../agents/GUARDRAILS.md) forbid keeping. The runner prints flow names and times only. Codemagic stores no artifacts. The cost is that a failure has to be rerun on a Mac to see the screen.
- Test-first evidence, 2026-12-23. The stub swap tests failed because Metro returned the real files, and the ride and runner tests failed because their files did not exist. All nine tests in `mobile/test/e2e/` then passed.
- Acceptance evidence, 2026-12-23. `pnpm e2e:ios` passed from a clean build on an iPhone 17e simulator with iOS 27.2 and Maestro 2.14.0. Ten more rides with `--skip-build` passed in a row at 71 to 80 seconds each. With the arrival radius set to -1 the ride failed at step 14, the wait for the riding screen at the pickup. Ctrl-C during a ride left no simulator, process or Maestro folder.
- Isolation evidence, 2026-12-23. The end-to-end bundle contained the stubs and neither the App Check header nor the API paths. Development and production exports were the reverse.
- Privacy evidence, 2026-12-23. After the ten rides, no Maestro or simulator file in the home log folders or temporary folders contained a stop or the destination.
- Four-flow test-first evidence, 2026-12-23. Before the change, 11 of the 17 tests in `mobile/test/e2e/` failed. The flow files and the full dropoff did not exist, and the runner printed one unnamed result. It also passed a shell's `APP_ENV=production` into the build. The trigger test failed until TestFlight excluded `mobile/.maestro/**`. All 17 tests and the trigger test then passed.
- Four-flow acceptance evidence, 2026-12-23. `pnpm e2e:ios` passed all four flows five times in a row on an iPhone 17e simulator with iOS 27.2, at 163 to 200 seconds a run. The first run included an app build. `pnpm check` passed.
- Four-flow failure evidence, 2026-12-23. Without the reopened trip screen, `reopen-during-ride` failed. With automatic station changes turned off, `dropoff-fills-up` failed. When an ended trip stayed saved, `end-trip-early` failed. The other flows passed in each build.
- Runner rewrite evidence, 2026-12-23. A new test showed that Ctrl-C could stop one flow and start the next when Maestro handled the interrupt itself. It passes with the rewritten `run.sh`, along with the other tests. All four flows then passed from a clean copy of the repo with no generated `mobile/ios`.
- Codemagic evidence, 2026-12-23. The first `ios-e2e` build passed all four flows. The test step took 24 minutes 31 seconds, because it compiled every native library from source for both Intel and Apple silicon.
- Build time evidence, 2026-12-24. Clean app builds on a Mac took 205 seconds for both architectures and 121 seconds for Apple silicon only. Reusing compiled code brought that to 78 seconds, or 102 seconds from a different build folder.
- Flow time evidence, 2026-12-24. The second `ios-e2e` build took 384 seconds to build the app and 694 seconds to run the flows, with nothing saved from an earlier build. On a Mac, four Maestro sessions took 129 seconds and one shared session took 87 seconds.
- Simulator evidence, 2026-12-24. The third `ios-e2e` build failed before any flow ran. Starting the simulator after the app build took 1,110 seconds, and Maestro then could not start its helper app.
- Codemagic evidence, 2026-12-24. The fourth `ios-e2e` build booted the simulator during the app build and passed all four flows in 21 minutes 26 seconds.

### Human steps

None. Merging is left to the project owner.
