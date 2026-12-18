# Frontend ExecPlan Index

Implementation plans for the ChiDock iOS app, a React Native (Expo) app in `mobile/`. The format and rules are the same as the backend plans: read [../PLANS.md](../PLANS.md) in full before implementing or editing a plan. Frontend plans are numbered `FE-NN`, their branches are `codex/fe-NN-<slug>`, and they start from [../TEMPLATE.md](../TEMPLATE.md) with `FE` in place of `EP`.

Sources every frontend plan relies on:

- Visual design: [../../design/README.md](../../design/README.md) and the screenshots in `docs/design/screens/`.
- Product behavior: [../../PRODUCT_SPEC.md](../../PRODUCT_SPEC.md) and [../../ARCHITECTURE.md](../../ARCHITECTURE.md).
- API contract: `docs/api/openapi.json`, generated from the API code (TD-01).
- Decisions: TD-22 to TD-29 in [../../TECHNICAL_DECISIONS.md](../../TECHNICAL_DECISIONS.md).

## How to run a plan

Give a coding agent this prompt, replacing `NN`:

> Implement `docs/exec-plans/frontend/FE-NN-*.md` following `docs/exec-plans/PLANS.md`.

Start a plan only when every plan in its "Depends on" column is `done`, in this index or in the backend index ([../README.md](../README.md)). Plans whose dependencies are met can run at the same time because their owned paths never overlap. A plan may edit a path owned by another plan only when its header lists that path under **May also edit**. `pnpm-lock.yaml` is the one shared generated file (rule 10 in PLANS.md).

## Plans

Status values: `not started`, `in progress`, `done`, `blocked`.

| FE | Title | Depends on | Owned paths | Human steps | Status |
| --- | --- | --- | --- | --- | --- |
| [FE-00](FE-00-mobile-foundation.md) | Mobile app foundation | EP-14 | `mobile/**` except the paths owned by later mobile plans below | Y | done |
| [FE-01](FE-01-api-client-and-app-check.md) | API client, App Check, and error states | FE-00 | `mobile/src/services/api/**`, `mobile/src/services/app-check/**`, `mobile/src/config/**`, `mobile/src/components/providers/ApiProvider.tsx`, `mobile/src/stores/snapshotStore.ts`, `mobile/src/hooks/{useApi,useSnapshotAge}.ts`, `mobile/src/types/snapshotTypes.ts`, `mobile/src/utils/stations/snapshotAge.ts`, `mobile/src/components/ui/ServerErrorCard.tsx`, `mobile/firebase/**`, and their tests | Y | in progress |
| [FE-02](FE-02-directions-and-step-positions.md) | Backend: directions endpoint and step positions | EP-14 | `services/api/src/routes/v1/directions.ts`, `services/api/src/services/directionsService.ts`, `services/api/test/directions/**` | N | in progress |
| [FE-03](FE-03-saved-data-and-settings.md) | On-device settings, saved commutes, and Settings screen | FE-00 | `mobile/src/stores/settingsStore.ts`, `mobile/src/stores/commutesStore.ts`, `mobile/src/services/storage/**`, `mobile/src/screens/settings/**`, `mobile/src/app/settings.tsx`, `mobile/src/app/commute/**`, and their tests (FE-04 adds the "Add commute" and "Station data" rows) | N | done |
| [FE-04](FE-04-home-search-and-location.md) | Home map, location, and search | FE-01, FE-03 | `mobile/src/app/(map)/_layout.tsx`, `mobile/src/app/(map)/index.tsx`, `mobile/src/app/{welcome,search,plan}.tsx`, `mobile/src/screens/{home,search}/**`, `mobile/src/hooks/screens/useHomeScreen.ts`, `mobile/src/hooks/usePlaceSuggestions.ts`, `mobile/src/services/locationService.ts`, `mobile/src/components/map/**`, `mobile/src/stores/{location,journey,map}Store.ts`, `mobile/test/setup.ts`, and their tests | N | in progress |
| [FE-05](FE-05-results-and-route.md) | Results, route, and trip edge cases | FE-04 | `mobile/src/app/(map)/{results,route}.tsx`, `mobile/src/app/save-commute.tsx`, `mobile/src/screens/{results,route}/**`, `mobile/src/services/appleMapsService.ts`, and their tests | N | in progress |
| [FE-06](FE-06-trip-mode.md) | Trip mode and arrival | FE-02, FE-05 | Trip-mode paths listed in the plan and `mobile/scripts/simulate-trip.sh` | N | not started |
| [FE-07](FE-07-device-builds-and-testflight.md) | App Attest, device builds, and TestFlight | FE-06 | `mobile/eas.json`, `mobile/assets/**`, `mobile/scripts/render-icon.sh`, `docs/runbooks/ios-release.md`; Terraform Firebase module edits listed in the plan | Y | not started |
| [FE-08](FE-08-mobile-screens.md) | Rename route UI to `screens/` and lift shared pieces into `components/` | FE-00 | `mobile/src/screens/**`, `mobile/src/components/**`, `mobile/src/types/planTypes.ts`, `docs/agents/MOBILE.md` | N | done |
| [FE-09](FE-09-mobile-architecture.md) | Finish the mobile architecture migration | FE-08 | `mobile/src/**`, `mobile/test/**`, mobile tooling, `docs/agents/MOBILE.md`, and current frontend plan paths | Y | in progress |

Application source paths are under `mobile/src/`. `app/` is Expo Router's route directory, and `screens/` holds each route's screen. Tests mirror source paths under `mobile/test/`; for example, `src/services/api/client.ts` is tested by `test/services/api/client.test.ts`.

## Dependencies

```mermaid
flowchart LR
    EP14["EP-14 Backend review and final acceptance"]
    FE00["FE-00 Mobile foundation"]
    FE01["FE-01 API client + App Check"]
    FE02["FE-02 Directions + step positions (backend)"]
    FE03["FE-03 Settings + saved commutes"]
    FE04["FE-04 Home, location, search"]
    FE05["FE-05 Results + route"]
    FE06["FE-06 Trip mode"]
    FE07["FE-07 App Attest + TestFlight"]
    FE08["FE-08 Mobile screens"]
    FE09["FE-09 Mobile architecture"]

    EP14 --> FE00
    EP14 --> FE02
    FE00 --> FE01
    FE00 --> FE03
    FE01 --> FE04
    FE03 --> FE04
    FE04 --> FE05
    FE05 --> FE06
    FE02 --> FE06
    FE06 --> FE07
    FE00 --> FE08
    FE08 --> FE09
```

**Tracks.** The backend MVP comes first (owner requirement 1 in [../../TECHNICAL_DECISIONS.md](../../TECHNICAL_DECISIONS.md)), so FE-00 and FE-02 wait for EP-14. EP-09 may still be `blocked`; the app works against the `fake` maps provider until it is done. After FE-00, three plans can run in parallel:

- **App data:** FE-01 and FE-03 in parallel, then FE-04, then FE-05.
- **Backend:** FE-02 (one API pull request; it deploys through the normal Cloud Build release).

FE-06 joins both tracks. FE-07 runs last because release builds and TestFlight need every screen.

**Shared files.** FE-01 and FE-03 both add a provider to `mobile/src/app/_layout.tsx`, and later plans register routes there. Every such edit is listed under **May also edit**; resolve merge conflicts there by keeping both changes.

## Prerequisites on the developer machine

Observed on 2026-11-26: Node 26, pnpm 11, Google Cloud CLI, and Xcode are installed, but the active developer directory is the Command Line Tools, so `xcodebuild` and `xcrun simctl` do not run; CocoaPods, Watchman, the EAS CLI, and the Firebase CLI are not on the `PATH`. A person runs these once before FE-00:

```sh
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
sudo xcodebuild -license accept
xcodebuild -downloadPlatform iOS      # iOS simulator runtime, 18.4 or newer
brew install cocoapods watchman
```

- **Xcode with an iOS 18.4+ simulator runtime:** builds and runs the app (FE-00 onward). `xcodebuild` and the simulator do not run inside the agent sandbox; run them outside it, as EP-11 recorded for port binding.
- **CocoaPods:** `expo prebuild` installs the native iOS dependencies with it.
- **Firebase CLI:** `pnpm exec firebase` from the repo root (it is a root dev dependency), used only in human steps to download Firebase config files (FE-01, FE-07).
- **Apple Developer Program membership and an Expo account:** needed only for physical-device builds, App Attest, and TestFlight (FE-07). The EAS CLI runs through `pnpm dlx eas-cli`.

## Plans added — 2026-11-26

The owner added the iOS design (`docs/design/`) and asked for frontend ExecPlans in this folder. The plans cover the 20 screens on the design board. Comparing the design with `docs/api/openapi.json` found two gaps, which FE-02 closes in the API. Rerouting to a new dropoff mid-ride needs directions from the rider's current position, and the trip-mode maneuver banner needs to know where each step starts on the route line. One gap is handled in the app instead: the "Just walk" screen names the shared station, but `walk_instead` trips return null stations, so FE-05 drops the station name from that sentence rather than change the contract that EP-12's e2e suite checks.

This revision adds documentation only: the design files, these plans, TD-22 to TD-29, and links from the backend index, PLANS.md, and AGENTS.md. No branch, commit, code, or cloud resource was created.
