# Frontend ExecPlan Index

Implementation plans for the ChiDock iOS app, a React Native (Expo) app in `app`. The format and rules are the same as the backend plans: read [../PLANS.md](../PLANS.md) in full before implementing or editing a plan. Frontend plans are numbered `FE-NN`, their branches are `codex/fe-NN-<slug>`, and they start from [../TEMPLATE.md](../TEMPLATE.md) with `FE` in place of `EP`.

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
| [FE-00](FE-00-mobile-foundation.md) | Mobile app foundation | EP-14 | `mobile/**` except the paths owned by FE-01 and FE-03 to FE-07 below | Y | done |
| [FE-01](FE-01-api-client-and-app-check.md) | API client, App Check, and error states | FE-00 | `mobile/lib/api/**`, `lib/app-check/**`, `lib/config/**`, `components/ui/ServerErrorCard.tsx`, `mobile/firebase/**`, and their tests | Y | in progress |
| [FE-02](FE-02-directions-and-step-positions.md) | Backend: directions endpoint and step positions | EP-14 | `services/api/src/routes/v1/directions.ts`, `services/api/src/services/directionsService.ts`, `services/api/test/directions/**` | N | in progress |
| [FE-03](FE-03-saved-data-and-settings.md) | On-device settings, saved commutes, and Settings screen | FE-00 | `mobile/lib/storage/**`, `screens/settings/**`, `app/settings.tsx`, `app/commute/**`, and their tests (FE-04 adds the "Add commute" and "Station data" rows) | N | done |
| [FE-04](FE-04-home-search-and-location.md) | Home map, location, and search | FE-01, FE-03 | `app/(map)/_layout.tsx`, `app/(map)/index.tsx`, `app/welcome.tsx`, `app/search.tsx`, `app/plan.tsx`, `screens/home/**`, `screens/search/**`, `lib/location/**`, `components/map/**`, `lib/journey/**`, `test/setup.ts`, and their tests | N | in progress |
| [FE-05](FE-05-results-and-route.md) | Results, route, and trip edge cases | FE-04 | `app/(map)/results.tsx`, `app/(map)/route.tsx`, `app/save-commute.tsx`, `screens/results/**`, `screens/route/**`, `lib/handoff/**`, and their tests | N | in progress |
| [FE-06](FE-06-trip-mode.md) | Trip mode and arrival | FE-02, FE-05 | `app/(map)/trip.tsx`, `app/(map)/arrived.tsx`, `screens/trip/**`, `mobile/scripts/simulate-trip.sh`, and their tests | N | not started |
| [FE-07](FE-07-device-builds-and-testflight.md) | App Attest, device builds, and TestFlight | FE-06 | `mobile/eas.json`, `mobile/assets/**`, `mobile/scripts/render-icon.sh`, `docs/runbooks/ios-release.md`; Terraform Firebase module edits listed in the plan | Y | not started |
| [FE-08](FE-08-mobile-screens.md) | Rename route UI to `screens/` and lift shared pieces into `components/` | FE-00 | `mobile/screens/**`, `mobile/components/**`, `mobile/lib/journey/purpose.ts`, `docs/agents/MOBILE.md` | N | done |

"`app/`", "`screens/`", "`components/`", "`lib/`", and "test" paths are under `mobile/`. `app/` is Expo Router's route directory. `screens/` holds each route's screen. Each plan's tests live in `mobile/test/` under the same folder name as its source (for example `lib/api/client.ts` is tested by `test/lib/api/client.test.ts`).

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
```

**Tracks.** The backend MVP comes first (owner requirement 1 in [../../TECHNICAL_DECISIONS.md](../../TECHNICAL_DECISIONS.md)), so FE-00 and FE-02 wait for EP-14. EP-09 may still be `blocked`; the app works against the `fake` maps provider until it is done. After FE-00, three plans can run in parallel:

- **App data:** FE-01 and FE-03 in parallel, then FE-04, then FE-05.
- **Backend:** FE-02 (one API pull request; it deploys through the normal Cloud Build release).

FE-06 joins both tracks. FE-07 runs last because release builds and TestFlight need every screen.

**Shared files.** FE-01 and FE-03 both add a provider to `mobile/app/_layout.tsx`, and later plans register routes there. Every such edit is listed under **May also edit**; resolve merge conflicts there by keeping both changes.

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

