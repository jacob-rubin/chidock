---
name: debug-mobile
description: Diagnose ChiDock iPhone development build failures, startup problems, Metro connectivity and Fast Refresh issues. Use for simulator and runtime failures. Use mobile-ui-check for visual acceptance.
---

# Diagnose local iOS failures

Follow the [mobile guide](../../../mobile/AGENTS.md) and [privacy rules](../../../docs/agents/GUARDRAILS.md). Find the last working step and first reproducible failure. Use synthetic examples. Omit raw logs, locations, queries, destinations, request URLs and tokens.

Start with `pnpm run doctor mobile` at the repo root. Before installing dependencies, use `node scripts/doctor.mjs mobile`. Distinguish restricted simulator access from a missing runtime. Refer to [Mac setup](../../../mobile/README.md#one-time-mac-setup) for failed prerequisites.

## Narrow the cause

- **Build fails.** Inspect the first compiler or CocoaPods error. Check the selected Xcode and iOS 26+ runtime, then the generated workspace and Debug scheme. Use `pnpm --filter @chidock/mobile run doctor` for Expo dependency compatibility. Fix native settings through app config or plugins. A clean `ios:check` regenerates the native project. Check for local work before using it.
- **App launches without JS.** Confirm the installed app is the ChiDock development client. Identify which project owns Metro on port 8081 before starting `pnpm mobile`. Leave unrelated servers alone. Reconnect the client once Metro is ready. Check the first bundler error before rebuilding.
- **Changes do not appear.** Native dependencies and config require `pnpm ios`. For JS changes verify Debug mode, Metro outside CI mode and Watchman. Try a manual reload, then [Fast Refresh troubleshooting](../../../mobile/README.md#fast-refresh-troubleshooting). Clear the bundler cache only for suspected stale transforms. Avoid simulator data resets.
- **Runtime or request failure.** Isolate the screen, hook, store or service and reproduce with a failing Jest test. Distinguish local debug registration from TestFlight App Attest. A person handles credentials. Use [delivery diagnostics](../debug-deployment/SKILL.md) for evidence of a backend or release failure.
- **Simulator log noise.** Ignore `hapticpatternlibrary.plist` errors, because simulators lack that keyboard vibration file. Also ignore `cannot add handler to 0 from 0 - dropping` from Core Animation unless an animation visibly breaks.

Repeat the failing action after the smallest fix. Run `pnpm check mobile` after code changes. Report the failing layer, evidence, fix and remaining checks. Separate a passing build from successful launch. Use the [UI check](../mobile-ui-check/SKILL.md) for visible changes.
