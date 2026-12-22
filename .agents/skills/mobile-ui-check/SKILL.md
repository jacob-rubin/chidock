---
name: mobile-ui-check
description: Verify visible ChiDock iPhone changes in the iOS simulator, especially SwiftUI controls, map overlays, text sizing and accessibility. Use for visual changes or UI review.
---

# Verify a visible change

Follow the [mobile guide](../../../mobile/AGENTS.md) and [privacy rules](../../../docs/agents/GUARDRAILS.md). Pick the affected screen and one realistic failure case from the [design](../../../docs/design/README.md). A long button beside another control, a map pill near an edge, or a keyboard covering a submit action often exposes layout issues.

1. Run the focused Jest tests. SwiftUI mocks can prove the requested label or action, but layout needs the real control.
2. Use an iPhone simulator with the development client. Use `pnpm mobile` for JS changes or `pnpm ios` after native dependencies or config change. A passing build alone gives no evidence about the rendered screen.
3. With synthetic data, replay the interaction at default and large accessibility text sizes on a small available iPhone. Check clipping, safe areas, overlay collisions, focus order, accessible labels and whether taps reach the intended native control. Check VoiceOver on a supported device when relevant. Restore any changed simulator settings.
4. Capture only safe evidence. Omit screenshots containing locations, searches, destinations, personal content or credentials. Do not paste device logs.

Report the screen, simulator, sizes, observed result, focused test result and rebuild requirement. Identify any unavailable checks and the shortest manual reproduction path. If simulator access or app setup is missing, continue with available checks and explicitly leave visual acceptance pending.
