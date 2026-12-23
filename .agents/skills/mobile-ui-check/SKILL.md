---
name: mobile-ui-check
description: Verify visible ChiDock iPhone changes in the iOS simulator, especially SwiftUI controls, map overlays, text sizing and accessibility. Use for visual changes or UI review.
---

# Verify a visible change

Follow the [mobile guide](../../../mobile/AGENTS.md) and [privacy rules](../../../docs/agents/GUARDRAILS.md). Pick the affected screen and one realistic failure case from the [design](../../../docs/design/README.md). A long button beside another control, a map pill near an edge, or a keyboard covering a submit action often exposes layout issues.

1. Run the focused Jest tests. SwiftUI mocks can prove the requested label or action, but layout needs the real control.
2. Open the app with the [simulator script](#simulator-script). Run `pnpm ios` first if native dependencies or config changed. A passing build alone gives no evidence about the rendered screen.
3. With synthetic data, replay the interaction at default and large accessibility text sizes on a small available iPhone. Check clipping, safe areas, overlay collisions, focus order, accessible labels and whether taps reach the intended native control. Check VoiceOver on a supported device when relevant. Restore any changed simulator settings.
4. Capture only safe evidence. Omit screenshots containing locations, searches, destinations, personal content or credentials. Do not paste device logs.

Report the screen, simulator, sizes, observed result, focused test result and rebuild requirement. Identify any unavailable checks and the shortest manual reproduction path. If simulator access or app setup is missing, continue with available checks and explicitly leave visual acceptance pending.

## Simulator script

[`scripts/sim.sh`](scripts/sim.sh) creates a fresh simulator for each run. It checks the Metro project and Xcode workspace for the current checkout. If either is wrong, leave other projects alone. Run Metro and the script with simulator and loopback access.

Start Metro in this checkout if needed, and only stop it if you started it.

```sh
env -u CI pnpm --filter @chidock/mobile exec expo start --dev-client
```

From the repo root, capture the handle and keep it for cleanup. Use the same shell or pass `CHIDOCK_SIM_RUN` again in each new shell.

```sh
sim=.agents/skills/mobile-ui-check/scripts/sim.sh
CHIDOCK_SIM_RUN=$("$sim" start) || exit 1
export CHIDOCK_SIM_RUN
"$sim" location            # optional
"$sim" seed "$fixture"     # optional, synthetic JSON object mapping storage keys to values
"$sim" open search
"$sim" text largest
"$sim" shot "$screenshot"  # optional, safe content only
"$sim" stop
```

Wait for the first bundle and for each restart after `location` or `seed`. Use private temporary paths for optional files. Always run `stop` for your handle, even if a check fails.

## Taps and swipes

- With computer use, open Device Hub (`com.apple.dt.Devices`), which replaced the Simulator app in Xcode 27, and select "ChiDock UI check" followed by your run handle.
- Prefer element numbers to coordinates. Rows also list their accessibility actions, such as Delete.
- Screenshots can be smaller than the window. Before using coordinates, click an empty area, see where the pointer lands and scale to match.
- Simulated drags sometimes don't register. Before blaming the app, repeat the drag several times and compare it with one that starts elsewhere and with no drag at all.
