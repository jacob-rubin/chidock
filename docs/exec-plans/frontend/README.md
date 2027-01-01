# Frontend ExecPlans

[Planning rules](../PLANS.md) · [Backend and repository](../README.md) · [Mobile guide](../../../mobile/AGENTS.md)

PR numbers identify changes on main. The project owner owns pending checks unless indicated. A dash means no outstanding check was recorded. Historical plan instructions may be obsolete. Use current guides and runbooks for operations.

| Plan | Area | Implementation | Remaining verification and gate |
| --- | --- | --- | --- |
| [FE-00](FE-00-mobile-foundation.md) | Mobile app foundation | merged (#31) | — |
| [FE-01](FE-01-api-client-and-app-check.md) | API client, App Check, and error states | merged (#32) | Verify dev Firebase setup, connected, offline and rejected-token states before App Check sign-off. |
| [FE-02](FE-02-directions-and-step-positions.md) | Backend: directions endpoint and step positions | merged (#33) | Confirm dev rollout and a direct directions request before trip acceptance. |
| [FE-03](FE-03-saved-data-and-settings.md) | On-device settings, saved commutes, and Settings screen | merged (#34) | — |
| [FE-04](FE-04-home-search-and-location.md) | Home map, location, and search | merged (#35, #80) | Check location permissions, search, commute creation, station refresh and launch timing before Home acceptance. |
| [FE-05](FE-05-results-and-route.md) | Results, route, and trip edge cases | merged (#36) | Check simulator layouts, Apple Maps handoffs and saving commutes before route acceptance. |
| [FE-06](FE-06-trip-mode.md) | Trip mode and arrival | merged (#63) | Complete FE-02 and FE-05 checks and a full simulator trip including app returns, timing and resume before trip sign-off. |
| [FE-07](FE-07-device-builds-and-testflight.md) | App Attest, device builds, and TestFlight | superseded (#55) | Use the [Codemagic runbook](../../runbooks/ios-release.md). Verify App Attest and a real iPhone TestFlight journey before device acceptance. |
| [FE-08](FE-08-mobile-screens.md) | Rename route UI to `screens/` and lift shared pieces into `components/` | merged (#59) | — |
| [FE-09](FE-09-mobile-architecture.md) | Finish the mobile architecture migration | merged (#61, #74) | Confirm rebuilt client, simulator walkthrough and native control behavior before UI sign-off. |
| [FE-10](FE-10-ios-end-to-end-tests.md) | iOS end-to-end tests | active | — |
| [FE-11](FE-11-explore-chicago.md) | Explore Chicago | active | Check the banner in the simulator. Verify remote and local iPhone flows, live services and review notes before submission. |
| [FE-12](FE-12-saved-places.md) | Saved places | active | Verify Results/Route star toggle, Home chips, Settings rename/delete, `pnpm e2e:ios` and TestFlight device flows before sign-off. |
