# FE-07: App Attest, device builds, and TestFlight

> **Superseded by TD-34 and TD-35.** PR #55 introduced Codemagic. Ignore the old EAS setup and tag promotion instructions below. Follow the [iOS release runbook](../../runbooks/ios-release.md) and [deployment guide](../../agents/DEPLOYMENT.md).

## Remaining human verification

- [ ] Confirm the production TestFlight build passes App Check using App Attest on a physical iPhone.
- [ ] Check launch, location permission, search, results and trip start on that device. Record evidence in the [frontend index](README.md).

<details>
<summary>Original proposal for historical context only</summary>

- **Depends on:** FE-06; the API changes from FE-02 promoted to prod with a version tag
- **Branch:** `codex/fe-07-device-builds-and-testflight`
- **Owns:** `mobile/eas.json`, `mobile/assets/**`, `mobile/scripts/render-icon.sh`, `docs/runbooks/ios-release.md`; this plan and its row in `docs/exec-plans/frontend/README.md`
- **May also edit:** `mobile/app.config.ts` and `mobile/test/lib/config/appConfig.test.ts` (production API URL, App Attest entitlement, icon, splash, privacy manifest, EAS project ID); `mobile/package.json` (`expo-splash-screen`); `terraform/modules/firebase/main.tf`, `variables.tf`, `outputs.tf`, `tests/firebase.tftest.hcl`; `terraform/modules/environment/variables.tf` and `main.tf` (pass `apple_team_id` through); `terraform/dev/variables.tf`, `terraform/dev/main.tf`, `terraform/dev/terraform.tfvars.example` and the same three files in `terraform/prod/`; root-wiring tests under `terraform/tests/` if they enumerate root variables; the Firebase section of `terraform/README.md`
- **Human steps:** Yes. Apple Developer and App Store Connect setup, Terraform applies, Firebase config download, EAS setup and builds, TestFlight submission, and testing on a physical iPhone.

## Purpose / Big Picture

After this plan, ChiDock runs on a real iPhone from TestFlight against the production API, and every request passes App Check through Apple's App Attest. Until now the app ran only in the simulator with a debug token against dev.

Concretely:

- Terraform registers the Apple Team ID on each environment's Firebase iOS app and configures App Attest as its App Check provider (`google_firebase_app_check_app_attest_config`).
- Release builds point at the prod API, carry the App Attest entitlement, use the App Attest provider, and contain no debug token.
- The app has its icon (the white bike on the blue tile from `00-first-launch.png`) and a dark launch screen.
- `app/eas.json` defines development (device and simulator) and production profiles; EAS Build signs and builds, EAS Submit uploads to TestFlight.
- `docs/runbooks/ios-release.md` explains how to cut and ship the next build.

To see it working: install the TestFlight build on an iPhone running iOS 26 or later, allow location, search a destination, and get a result. A rejected App Check token would show "Can't verify this app" instead.

## Progress

- Confirm FE-06 is `done` and prod serves `/v1/directions` (read-only `curl` of `/health` version, or `gcloud run services describe`); create `codex/fe-07-device-builds-and-testflight` from an up-to-date `main`.
- Terraform: `apple_team_id` input and App Attest config, with module tests red, then green; `terraform fmt` and `validate` clean; root tests green.
- Production app config (API URL, App Attest entitlement, privacy manifest): config tests red, then green.
- Icon and splash assets; `render-icon.sh`; icon has no alpha channel.
- `eas.json` profiles; production JavaScript export contains no debug token.
- `ios:check` passes; `docs/runbooks/ios-release.md` written.
- Run every agent check in Validation and Acceptance; set the index status to `in progress`; open the pull request.
- (Human) Apple Developer setup: App ID with App Attest, App Store Connect record.
- (Human) Set `apple_team_id` in both `terraform.tfvars` files; apply dev, then prod.
- (Human) Download the prod Firebase config; create EAS project and environment variables; development build on the owner's iPhone; production build and TestFlight submission.
- (Human) Device acceptance checklist; record results; set the status to `done`.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: Register App Attest through Terraform (`google_firebase_app_check_app_attest_config`, token TTL one hour) and set `team_id` on `google_firebase_apple_app.ios` from a new `apple_team_id` input. Rationale: owner requirement 2 puts every Google Cloud resource in Terraform; App Attest verification requires the Team ID on the Firebase app. The Team ID is not secret. Date: 2026-11-26.
- Decision: Automated iOS TestFlight CI/CD and the App Attest, icon/splash, privacy manifest, and production API URL prerequisites were moved from manual EAS Build/Submit (TD-27) to Codemagic (`codemagic.yaml`, TD-34) and documented in `docs/runbooks/ios-release.md`. Date: 2026-12-16.
- Decision: Build numbers come from EAS (`appVersionSource: "remote"`, `autoIncrement`); the marketing version stays in `app.config.ts` and is raised by hand. Rationale: avoids committing a build number per upload. Date: 2026-11-26.
- Decision: The production Firebase config file reaches EAS as the file environment variable `GOOGLE_SERVICE_INFO_PLIST` in the `production` EAS environment; development builds on a device use the `development` environment with the dev file. Rationale: FE-01 keeps these files out of git; `app.config.ts` already reads the variable. Date: 2026-11-26.
- Decision: The App Attest entitlement environment is `production` for production builds and `development` for development builds. Rationale: Apple requires the production environment for TestFlight and App Store builds; development-signed builds must use the development environment. Date: 2026-11-26.
- Decision: TestFlight internal testing only; public App Store release is out of scope. Rationale: the product spec's open questions (App Store name availability, trademark search, and Divvy branding permission for strings such as "Unlock in Divvy") must be resolved by the owner first. Date: 2026-11-26.

## Outcomes & Retrospective

Not started.

## Context and Orientation

**App state.** `app` is a complete Expo SDK 58 app (FE-00 to FE-06). `app.config.ts` resolves `APP_ENV` (`development` or `production`) and `API_BASE_URL` through `resolveExtra`, which throws for `production` without a URL; `ios.googleServicesFile` comes from `GOOGLE_SERVICE_INFO_PLIST`, else `firebase/<dev|prod>/GoogleService-Info.plist`, else a committed placeholder. `src/appcheck/appCheck.ts` selects the debug provider for development and `appAttest` for production (`appleProviderFor`) and passes `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN` only to the debug provider. The bundle ID is `com.jacobrubin.chidock` and the minimum iOS version is 18.4.

**App Attest** is Apple's service for proving that requests come from a genuine, unmodified install of an app on a real device. Firebase App Check exchanges an App Attest attestation for a Firebase token, which the API verifies (TD-14). It needs: the App Attest capability on the Apple App ID, the `com.apple.developer.devicecheck.appattest-environment` entitlement in the app, the Apple Team ID on the Firebase iOS app, and App Attest registered as the app's App Check provider. Known risk: a React Native Firebase issue (#9116) reported release builds installing the debug provider; acceptance checks this on a device.

**Terraform.** `terraform/modules/firebase/main.tf` declares `google_firebase_project.this` and `google_firebase_apple_app.ios` (`display_name = "ChiDock iOS (<env>)"`, `bundle_id = var.ios_bundle_id`), with tests in `terraform/modules/firebase/tests/firebase.tftest.hcl`. `terraform/modules/environment/main.tf` calls it with `project_id`, `env`, and `ios_bundle_id`. The dev and prod roots call the environment module. A person applies with `terraform/scripts/apply.sh dev` then `terraform/scripts/apply.sh prod` (`AGENTS.md`); agents run only `terraform fmt`, `validate`, and tests with mocked providers (`docs/agents/GUARDRAILS.md`). Never add toggles; real `terraform.tfvars` files are never committed.

**Environments.** Dev: project `chidock-dev-ef32`, API `https://chidock-api-3ywymqha3a-uc.a.run.app`, Firebase iOS app `1:1003446721573:ios:9cfa22a4dc758f4ad9b3cc`. Prod values: read them with read-only commands, for example `gcloud projects list --filter='projectId:chidock-prod-*' --format='value(projectId)'`, `gcloud run services describe chidock-api --region us-central1 --project <prod> --format='value(status.url)'`, and the Firebase app ID from `terraform/prod` outputs or `gcloud` Firebase list commands. Record them in Artifacts and Notes (none are secret).

**Tools.** The EAS CLI runs as `pnpm dlx eas-cli@latest`. `xcodebuild`, Chrome, and `sips` are available on the owner's Mac (after the frontend index's one-time setup).

## Plan of Work

**Terraform.** In `terraform/modules/firebase`: add `variable "apple_team_id"` (string; validation: 10 uppercase letters or digits), set `team_id = var.apple_team_id` on `google_firebase_apple_app.ios`, and add:

```hcl
resource "google_firebase_app_check_app_attest_config" "ios" {
  provider  = google-beta
  project   = google_firebase_project.this.project
  app_id    = google_firebase_apple_app.ios.app_id
  token_ttl = "3600s"
}
```

Add an output `ios_app_id` if the module does not already expose it to the roots. Pass `apple_team_id` through `terraform/modules/environment` and both roots (variable without a default; `terraform.tfvars.example` gets `apple_team_id = "ABCDE12345"`). Tests first: `firebase.tftest.hcl` asserts the `team_id` and the App Attest `token_ttl`, failing against a placeholder resource with `token_ttl = "1800s"` (an assertion failure, not a validation error), then passing; root tests that list required variables gain `apple_team_id`. Update the Firebase section of `terraform/README.md` with the new input and the human steps.

**Production config.** In `app.config.ts`: set the `production` default of `API_BASE_URL` to the prod URL read above; add `ios.entitlements['com.apple.developer.devicecheck.appattest-environment']` (`production` for `APP_ENV=production`, `development` otherwise); set `ios.privacyManifests` with the required-reason API entries Expo's privacy manifest guide lists for SDK 58 and the libraries in use (at least `NSPrivacyAccessedAPICategoryUserDefaults` with reason `CA92.1`), and `NSPrivacyCollectedDataTypes` empty because no data is stored off the device. Tests in `appConfig.test.ts` (red first): production resolves the prod URL and the `production` entitlement; development resolves the dev URL and `development`; the privacy manifest lists UserDefaults with `CA92.1`.

**Icon and splash.** `mobile/assets/icon.svg`: a 1024 × 1024 full-bleed `#1A73E8` square with the design's bike icon in white, centered, about 560 points wide, stroke scaled from 2.3 at 24 points. `mobile/scripts/render-icon.sh` renders it to `assets/icon.png` with headless Chrome at 1024 × 1024 and removes the alpha channel; `sips -g hasAlpha assets/icon.png` must print `hasAlpha: no`. Add `expo-splash-screen` (`expo install`) with background `#1C1F25` and the bike glyph (`assets/splash-icon.png`, rendered the same way at 400 × 400). Set `icon: './assets/icon.png'`.

**EAS profiles** (`app/eas.json`):

```json
{
  "cli": { "version": ">= 16.0.0", "appVersionSource": "remote" },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "environment": "development",
      "env": { "APP_ENV": "development" }
    },
    "development-simulator": { "extends": "development", "ios": { "simulator": true } },
    "production": {
      "environment": "production",
      "env": { "APP_ENV": "production" },
      "autoIncrement": true
    }
  },
  "submit": { "production": {} }
}
```

**Debug-token check.** With a throwaway value `EXPO_PUBLIC_APPCHECK_DEBUG_TOKEN=00000000-0000-4000-8000-000000000000` in the shell, run `APP_ENV=production pnpm --filter @chidock/mobile exec expo export --platform ios --output-dir /tmp/chidock-export` and confirm `grep -r 00000000-0000-4000-8000-000000000000 /tmp/chidock-export` finds nothing. If it is found, make `getAppConfig` ignore the variable when `appEnv` is `production` (test first) and repeat.

**Runbook** (`docs/runbooks/ios-release.md`): prerequisites (Apple Developer Program, Expo account, Xcode, the Firebase files); one-time setup (the human steps below); building a development client for a device; cutting a TestFlight build (raise `version` when needed, run the production build and submit); adding internal testers; rotating the simulator debug token; changing the API URL; what to check before a public release (name, trademark, Divvy branding, App Privacy answers).

## Concrete Steps

Agent (no credentials):

```sh
git switch main && git pull --ff-only && git switch -c codex/fe-07-device-builds-and-testflight
terraform -chdir=terraform/modules/firebase init -backend=false && terraform -chdir=terraform/modules/firebase test   # red, then green
terraform fmt -check -recursive terraform && sh scripts/ci/terraform-check.sh
pnpm --filter @chidock/mobile test                    # config tests red, then green
bash mobile/scripts/render-icon.sh && sips -g hasAlpha mobile/assets/icon.png
pnpm lint && pnpm typecheck && pnpm test
pnpm --filter @chidock/mobile run ios:check           # outside the sandbox
```

**Human steps** (owner):

1. Apple Developer: create the App ID `com.jacobrubin.chidock` with the **App Attest** capability; note the Team ID (Membership details). App Store Connect: create the app "ChiDock" with that bundle ID (if the name is taken, record the fallback from the product spec: ChiStation, ChiPedal, ChiSpot).
2. Add `apple_team_id = "<Team ID>"` to `terraform/dev/terraform.tfvars` and `terraform/prod/terraform.tfvars`; run `terraform/scripts/apply.sh dev`, then `terraform/scripts/apply.sh prod`; confirm the plans add one App Attest config and update `team_id` on the iOS app in each.
3. Download the prod Firebase file into `mobile/firebase/prod/GoogleService-Info.plist` (`pnpm exec firebase apps:sdkconfig IOS <prod app id> --project <prod project> --out …`).
4. `cd mobile && pnpm dlx eas-cli@latest login && pnpm dlx eas-cli@latest init`; add the printed `projectId` (and `owner`) to `app.config.ts` under `extra.eas` and commit it on this branch (record in the Decision Log).
5. Create the file variables: `pnpm dlx eas-cli@latest env:create --name GOOGLE_SERVICE_INFO_PLIST --type file --value ./firebase/prod/GoogleService-Info.plist --environment production --visibility secret` and the same with the dev file for `--environment development`.
6. Development build on the iPhone: `pnpm dlx eas-cli@latest device:create`, then `pnpm dlx eas-cli@latest build --platform ios --profile development`; install it and run `pnpm mobile`. App Attest works on the device; confirm the app reaches dev without a debug token.
7. Production: `pnpm dlx eas-cli@latest build --platform ios --profile production`, then `pnpm dlx eas-cli@latest submit --platform ios --latest`; add yourself as an internal tester in App Store Connect; answer App Privacy ("Data Not Collected" if the owner agrees that location and destinations are used only to answer each request, per `docs/PRODUCT_SPEC.md`).
8. Run the device checklist in Validation and Acceptance and give the results to the agent to record.

## Validation and Acceptance

Agent checks:

1. Terraform module tests, `terraform fmt -check`, `scripts/ci/terraform-check.sh`, and root tests pass; the red run failed on the `token_ttl` assertion.
2. `pnpm lint`, `pnpm typecheck`, `pnpm test` pass; `ios:check` prints `PASS ios build`.
3. `sips -g hasAlpha mobile/assets/icon.png` prints `hasAlpha: no`; the icon matches the first-launch tile.
4. The production export contains no debug token.

Human checks on an iPhone with iOS 26 or later, from the TestFlight build (record pass or fail for each):

1. First launch shows the welcome card; "Use my location" shows the permission prompt with the FE-04 text.
2. Home shows live counts near the phone; the summary pill's age is under two minutes (prod refreshes every minute).
3. Search, results, route, and "Start trip" work; no "Can't verify this app" card appears anywhere (App Attest works with the prod API).
4. "Navigate" opens Apple Maps walking directions and "Navigate by bike" opens cycling directions.
5. "Unlock in Divvy" opens the Divvy or Lyft app's unlock screen; returning shows "Welcome back — you're riding".
6. A short real trip (or a walk past the pickup) advances the leg within about 30 m of the station.
7. Settings changes and saved commutes survive an app restart.

## Idempotence and Recovery

Terraform applies are repeatable; the App Attest config can be removed by reverting the module change and applying. EAS builds and submissions are independent; a bad TestFlight build is expired in App Store Connect and replaced by a new build. If App Attest fails on the device, check in order: the App ID capability, the entitlement environment in the build (`production`), the Team ID on the Firebase app, and the App Attest provider in the Firebase console; record findings in Surprises & Discoveries.

## Artifacts and Notes

Record: the prod project ID, API URL, and Firebase iOS app ID; Terraform plan summaries from the human applies (resource counts only); EAS build IDs and the TestFlight build number; versions of `expo-splash-screen` and the EAS CLI; the device checklist results. Never record the Team ID's account details beyond the ID itself, Apple credentials, the debug token, or the contents of a Firebase config file.

## Interfaces and Dependencies

- Terraform: `var.apple_team_id` in the Firebase module, the environment module, and both roots; `google_firebase_app_check_app_attest_config.ios` (`token_ttl = "3600s"`); `google_firebase_apple_app.ios.team_id`.
- `app/eas.json` profiles `development`, `development-simulator`, `production`; EAS environments `development` and `production` with the file variable `GOOGLE_SERVICE_INFO_PLIST`.
- `app.config.ts`: production API URL default, App Attest entitlement, privacy manifest, icon, splash, `extra.eas.projectId`.
- `mobile/assets/icon.svg`, `icon.png`, `splash-icon.png`; `mobile/scripts/render-icon.sh`.
- `docs/runbooks/ios-release.md`.
- Libraries: `expo-splash-screen` (Expo-matched); the EAS CLI through `pnpm dlx`.
- Depends on FE-01's config and App Check code, FE-02 in prod, and the whole app from FE-03 to FE-06.

</details>
