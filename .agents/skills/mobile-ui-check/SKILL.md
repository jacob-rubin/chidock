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

[`scripts/sim.sh`](scripts/sim.sh) creates a separate simulator and deletes it afterwards, so the person's own simulators and app data stay untouched. Run it and Metro outside the sandbox. Start Metro in the checkout you are testing:

```sh
env -u CI pnpm --filter @chidock/mobile exec expo start --dev-client
```

Then use these from the repo root:

```sh
sim=.agents/skills/mobile-ui-check/scripts/sim.sh
$sim start                  # about 30 seconds, then wait for the first bundle
$sim location               # optional: allow location, in the Loop
$sim seed /tmp/seed.json    # optional: {"chidock.commutes.v1": {"version": 1, "state": {...}}}
$sim open search
$sim text largest
$sim shot /tmp/screen.png
$sim stop
```

`location` and `seed` restart the app, so wait for it to load before opening a screen. Stop Metro when you finish.

## Taps and swipes

- With computer use, open Device Hub (`com.apple.dt.Devices`), which replaced the Simulator app in Xcode 27, and select "ChiDock UI check".
- Prefer element numbers to coordinates. Rows also list their accessibility actions, such as Delete.
- Screenshots can be smaller than the window. Before using coordinates, click an empty area, see where the pointer lands and scale to match.
- Simulated drags sometimes don't register. Before blaming the app, repeat the drag several times and compare it with one that starts elsewhere and with no drag at all.
