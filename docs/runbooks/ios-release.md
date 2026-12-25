# iOS Release & TestFlight Runbook

ChiDock builds and uploads iOS TestFlight releases through **Codemagic** ([codemagic.yaml](../../codemagic.yaml)), separate from the Google Cloud backend pipelines in GitHub Actions.

## How the pipelines are separated

| Pipeline | Platform | Trigger on `main` | What it deploys |
| --- | --- | --- | --- |
| `deploy-dev.yml` | GitHub Actions | Push changing `services/**`, `packages/shared/**`, `db/**`, `e2e/**`, `scripts/ci/**`, `project.toml`, `package.json`, `tsconfig.base.json`, `.github/workflows/deploy-dev.yml`, or `.github/workflows/ci.yml` | Backend dev Cloud Run services (`chidock-api`, `chidock-refresh`) + smoke + e2e |
| `deploy-dev.yml` (**Deploy Prod** job) | GitHub Actions | Runs after the **Deploy Dev** job passes | The same backend images to Cloud Run prod |
| `ios-testflight` | Codemagic | Push changing `mobile/**`, `packages/shared/**`, or `codemagic.yaml` (excluding `**/*.md`, `mobile/test/**`, `mobile/e2e/**` and `mobile/.maestro/**`), plus manual builds in Codemagic UI | Production iOS `.ipa` pointing at the prod API (`https://chidock-api-ir3vkikfoq-uc.a.run.app`) to TestFlight internal testing |
| `ios-e2e` | Codemagic | Push to `main` changing `mobile/**`, `packages/shared/**` or `codemagic.yaml` (excluding `**/*.md`), plus manual builds in Codemagic UI | Nothing. Runs the [iOS end-to-end tests](../agents/TESTING.md) in a simulator, separately from `ios-testflight`. A failure does not stop the TestFlight upload. That build has stubbed API responses, so keep signing and `chidock_ios_prod` out of this workflow. |

## Prerequisites

- **Apple Developer Program** membership with App Manager or Admin access.
- **App Store Connect** access for `jacob-rubin/chidock`.
- **Codemagic** account connected to the `jacob-rubin/chidock` GitHub repository.
- Local tools for one-time setup: Terraform (`>= 1.11`), Google Cloud CLI (`gcloud`), GitHub CLI (`gh`), and Firebase CLI (`pnpm dlx firebase-tools`, or download from the Firebase Console).

## One-time human setup

Never commit secrets, `.p8` keys, `terraform.tfvars`, or real `GoogleService-Info.plist` files.

### 1. Apple Developer: enable App Attest and note your Team ID

1. Sign in to [Apple Developer](https://developer.apple.com/account) and note your 10-character **Team ID** under **Membership details**.
2. Under **Certificates, Identifiers & Profiles -> Identifiers**, create or edit the App ID `com.jacobrubin.chidock`.
3. Enable the **App Attest** capability and save.

### 2. App Store Connect: create the app, internal group, and API key

1. In [App Store Connect](https://appstoreconnect.apple.com), go to **Apps -> + -> New App**:
   - Platform: **iOS**
   - Name: **ChiDock** (if unavailable, use the product spec fallback: ChiStation, ChiPedal, or ChiSpot)
   - Bundle ID: `com.jacobrubin.chidock`
   - SKU: `com.jacobrubin.chidock`
2. Open **General -> App Information** and copy the numeric **Apple ID** (used as `APP_STORE_APPLE_ID`).
3. Open **TestFlight -> Internal Testing** and create an internal testing group (for example `Internal Testers`) with **Enable automatic distribution** checked, and add yourself. Because `codemagic.yaml` exports with `testFlightInternalTestingOnly: true`, uploaded builds go directly to internal testers without triggering external Beta App Review.
4. Go to **Users and Access -> Integrations -> App Store Connect API** and generate a new Team Key with **App Manager** (or **Admin**) access:
   - Download the `.p8` private key once.
   - Note the **Issuer ID** and **Key ID**.

### 3. Terraform: register Team ID and App Attest in `dev` and `prod`

1. Add `apple_team_id` to your local, gitignored `terraform/dev/terraform.tfvars` and `terraform/prod/terraform.tfvars`:

   ```hcl
   apple_team_id = "<10-CHAR-TEAM-ID>"
   ```

2. Apply dev first, then prod:

   ```sh
   terraform/scripts/apply.sh dev
   terraform/scripts/apply.sh prod
   ```

   Confirm each apply updates `google_firebase_apple_app.ios` (`team_id`) and creates `google_firebase_app_check_app_attest_config.ios` (`token_ttl = "3600s"`).

### 4. Download the production Firebase iOS config

Download the production plist locally (gitignored under `mobile/firebase/prod/`):

```sh
mkdir -p mobile/firebase/prod
pnpm dlx firebase-tools apps:sdkconfig IOS 1:651685054198:ios:e7ce4d5b1c7b482f26ced7 \
  --project chidock-prod-ef32 \
  --out mobile/firebase/prod/GoogleService-Info.plist
```

Base64-encode it onto your clipboard for Codemagic:

```sh
base64 -i mobile/firebase/prod/GoogleService-Info.plist | tr -d '\n' | pbcopy
```

### 5. Codemagic: connect repository, App Store Connect, and secrets

1. In Codemagic, add the `jacob-rubin/chidock` application and choose **`codemagic.yaml`** as the configuration source.
2. Under **Team settings -> Integrations -> App Store Connect**, add an API key integration named **`chidock_app_store_connect`** using your Issuer ID, Key ID, and `.p8` private key.
3. Under the app's **Environment variables**, create a group named **`chidock_ios_prod`** with two **Secret** variables:
   - `GOOGLE_SERVICE_INFO_PLIST_BASE64`: paste the base64-encoded production `GoogleService-Info.plist` from step 4.
   - `APP_STORE_APPLE_ID`: the numeric App Store Connect Apple ID from step 2.
4. Under **Settings -> Code signing identities**, set up signing for `ios_signing` in `codemagic.yaml`:
   - **iOS certificates -> Generate certificate**: type **Apple Distribution**, API key `chidock_app_store_connect`. Codemagic stores the private key; skip this if an Apple Distribution certificate is already uploaded.
   - Create an **App Store** provisioning profile for `com.jacobrubin.chidock` with that certificate (Apple Developer -> **Profiles**, or the App Store Connect API), then **iOS provisioning profiles -> Fetch profiles** and download it into Codemagic. The profile must list `com.apple.developer.devicecheck.appattest-environment`, so create it after App Attest is enabled.
5. Click **Start new build**, choose branch `main` and workflow **`ios-testflight`**, and run an initial build to establish the Codemagic changeset baseline and upload build `1` to TestFlight.

## Routine releases

- **Automatic builds:** Any push or merged PR to `main` touching `mobile/**`, `packages/shared/**`, or `codemagic.yaml` (outside `**/*.md`, `mobile/test/**`, `mobile/e2e/**` and `mobile/.maestro/**`) automatically builds and uploads a new TestFlight build with an incremented build number.
- **Manual builds:** Start `ios-testflight` on `main` from the Codemagic UI at any time (manual runs ignore `when.changeset` filters).
- **Marketing version (`0.1.0`):** Edit `version` in [mobile/app.config.ts](../../mobile/app.config.ts) when starting a new version train; build numbers auto-increment from the latest TestFlight build via `app-store-connect get-latest-testflight-build-number`.

## Troubleshooting

- **App shows `"Can't verify this app"` on TestFlight:** Check in order:
  1. App ID `com.jacobrubin.chidock` in Apple Developer has **App Attest** enabled (and the provisioning profile used by Codemagic includes it).
  2. Built entitlement `com.apple.developer.devicecheck.appattest-environment` is `production` (verified in `app.config.ts` when `APP_ENV=production`).
  3. `team_id` is set on `google_firebase_apple_app.ios` in `chidock-prod-ef32` (`terraform/scripts/apply.sh prod`).
  4. Firebase App Check in the `chidock-prod-ef32` console shows **App Attest** registered for `1:651685054198:ios:e7ce4d5b1c7b482f26ced7`.
  5. `GOOGLE_SERVICE_INFO_PLIST_BASE64` in Codemagic belongs to `chidock-prod-ef32` (not dev or placeholder).
- **Build fails on `GOOGLE_SERVICE_INFO_PLIST_BASE64` or `APP_STORE_APPLE_ID`:** Verify the `chidock_ios_prod` environment group exists in Codemagic and both variables are spelled exactly as in `codemagic.yaml`.
- **No build triggered on push to `main`:** Confirm the commit modified at least one non-Markdown, non-test file under `mobile/**`, `packages/shared/**`, or `codemagic.yaml`. (Backend-only pushes intentionally skip Codemagic.)

## Before a public App Store release

TestFlight internal testing is the current scope. Before submitting to public App Store Review:

1. Resolve the open product spec questions (App Store name/trademark check and Divvy branding permission for copy such as "Unlock in Divvy").
2. Publish the privacy and support pages in [site/](../../site). In the GitHub repository, open **Settings -> Pages** and set the source to **GitHub Actions**. The `deploy-site` workflow publishes them on each merge to `main` that changes `site/**`. Check that both links in ChiDock's settings open.
3. In App Store Connect, enter `https://jacob-rubin.github.io/chidock/privacy/` as the Privacy Policy URL and `https://jacob-rubin.github.io/chidock/support/` as the Support URL.
4. Answer the App Privacy questions. "Data Not Collected" is accurate only when production runs an API without the search cache and with hashed rate-limit keys, and the shipped build has `FirebaseDataCollectionDefaultEnabled` set to false. On a real iPhone, confirm that stations load and that App Check requests have no `X-firebase-client` header.
5. Remove `testFlightInternalTestingOnly` / set `submit_to_app_store` only when ready for App Review.
