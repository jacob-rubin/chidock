# iOS Release Runbook

[Codemagic](../../codemagic.yaml) builds ChiDock for internal TestFlight testing on eligible pushes to `main`. It uses production signing, Firebase and the production API. App Store submissions are disabled. See [Restore App Store releases](#restore-app-store-releases) when the app is ready.

## How the pipelines are separated

| Pipeline | Platform | Trigger on `main` | What it deploys |
| --- | --- | --- | --- |
| `deploy-dev.yml` | GitHub Actions | Push changing `services/**`, `packages/shared/**`, `db/**`, `e2e/**`, `scripts/ci/**`, `project.toml`, `package.json`, `tsconfig.base.json`, `.github/workflows/deploy-dev.yml`, or `.github/workflows/ci.yml` | Backend dev Cloud Run services (`chidock-api`, `chidock-refresh`) + smoke + e2e |
| `deploy-dev.yml` (**Deploy Prod** job) | GitHub Actions | Runs after the **Deploy Dev** job passes | The same backend images to Cloud Run prod |
| `ios-testflight` | Codemagic | Push changing `mobile/**`, `packages/shared/**`, or `codemagic.yaml` (excluding `**/*.md`, `mobile/test/**`, `mobile/e2e/**` and `mobile/.maestro/**`), plus manual builds in Codemagic UI | Internal TestFlight testing |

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
3. Open **TestFlight -> Internal Testing** and create an internal testing group (for example `Internal Testers`) with **Enable automatic distribution** checked, and add yourself. Uploaded builds go to internal testers without external Beta App Review.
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
5. Click **Start new build**, select `main` and **iOS TestFlight**, then confirm the processed build reaches the internal group.

## TestFlight builds

Codemagic runs type checks and unit tests before building and uploading a signed IPA. A failure stops the build. Run the [iOS end-to-end tests](../agents/TESTING.md) locally with `pnpm e2e:ios`.

- **Test on an iPhone.** Merge an app change or select **Start new build → main → iOS TestFlight**. App Store Connect distributes the upload to the internal group automatically. Codemagic leaves `submit_to_testflight` off because that option requests external beta review. Test builds leave pending App Store submissions alone.
- **Versions:** Each build is version `1.0.<build number>`, because Apple closes a version once it is approved. To move to `1.1`, edit `version` in [mobile/app.config.ts](../../mobile/app.config.ts).
- **Release notes:** Edit [mobile/release_notes.json](../../mobile/release_notes.json) in the pull request. The text appears in TestFlight and as **What's New** in the App Store. Do not use `<` or `>`.
- **Test-only changes:** A merge that changes only tests does not start the workflow. The next app change runs the unit tests.

### Dependency cache

Codemagic caches npm downloads, the pnpm store and CocoaPods downloads. The signed TestFlight build starts with a clean Expo prebuild.

## Troubleshooting

- **App shows `"Can't verify this app"` on TestFlight:** Check in order:
  1. App ID `com.jacobrubin.chidock` in Apple Developer has **App Attest** enabled (and the provisioning profile used by Codemagic includes it).
  2. Built entitlement `com.apple.developer.devicecheck.appattest-environment` is `production` (verified in `app.config.ts` when `APP_ENV=production`).
  3. `team_id` is set on `google_firebase_apple_app.ios` in `chidock-prod-ef32` (`terraform/scripts/apply.sh prod`).
  4. Firebase App Check in the `chidock-prod-ef32` console shows **App Attest** registered for `1:651685054198:ios:e7ce4d5b1c7b482f26ced7`.
  5. `GOOGLE_SERVICE_INFO_PLIST_BASE64` in Codemagic belongs to `chidock-prod-ef32` (not dev or placeholder).
- **Build fails on `GOOGLE_SERVICE_INFO_PLIST_BASE64` or `APP_STORE_APPLE_ID`:** Verify the `chidock_ios_prod` environment group exists in Codemagic and both variables are spelled exactly as in `codemagic.yaml`.
- **No TestFlight build triggered on push to `main`:** Confirm the commit modified at least one non-Markdown, non-test file under `mobile/**`, `packages/shared/**`, or `codemagic.yaml`. (Backend-only pushes intentionally skip Codemagic.)

## Before the first App Store release

Complete the listing in App Store Connect before submitting a build for review. Internal testing can continue while you prepare it.

1. Resolve the open product spec questions (App Store name/trademark check and Divvy branding permission for copy such as "Unlock in Divvy").
2. Publish the privacy and support pages in [site/](../../site). GitHub Pages must use **GitHub Actions** as its source, under **Settings -> Pages**. The `deploy-site` workflow publishes them on each merge to `main` that changes `site/**`. Check that both links in ChiDock's settings open.
3. Confirm on a real iPhone that a TestFlight build passes App Attest, completes a trip and sends App Check requests without an `X-firebase-client` header.
4. Complete App Privacy in App Store Connect. "Data Not Collected" is accurate only when production runs an API without the search cache and with hashed rate-limit keys, and the build has `FirebaseDataCollectionDefaultEnabled` set to false.
5. Add App Review contact details and notes. Explain how to plan a trip between two Chicago places, because a reviewer elsewhere sees no nearby stations.
6. Complete the age rating, pricing, availability, description and screenshots. Enter `https://jacob-rubin.github.io/chidock/privacy/` as the Privacy Policy URL and `https://jacob-rubin.github.io/chidock/support/` as the Support URL.

## Restore App Store releases

Keep the existing TestFlight trigger. To restore the manual release workflow, append this block under `workflows:` in [codemagic.yaml](../../codemagic.yaml), alongside `ios-testflight`.

```yaml
  ios-release:
    <<: *ios_build
    name: iOS App Store release
    publishing:
      app_store_connect:
        auth: integration
        submit_to_testflight: false
        submit_to_app_store: true
        cancel_previous_submissions: true
        release_type: AFTER_APPROVAL
```

1. Restore Java 17 in the `ios_build` environment. To reuse matching simulator builds, run `CHIDOCK_E2E_CACHE="$HOME/.cache/chidock/e2e-ios" pnpm e2e:ios --headless` after unit tests and before decoding the production Firebase plist. This keeps the simulator build on the placeholder plist.
2. Update the [trigger tests](../../scripts/ci/test-deploy-triggers.sh) to expect both workflows and the end-to-end step. Check that only TestFlight has a push trigger and only `ios-release` submits to App Review. Run `bash scripts/ci/test-deploy-triggers.sh` and `pnpm check --changed`.
3. After merge, wait for the TestFlight upload to finish processing so the two builds use different build numbers. Test the app on an iPhone and confirm `main` still points to the revision you tested.
4. In Codemagic, select **Start new build → main → iOS App Store release**. This creates a new build, **replaces any pending submission** and publishes automatically on approval. Check the post-processing log to confirm submission. If it fails, check the listing for missing fields.

To stop a pending release, cancel the submission in App Store Connect. After approval, submit a new build with the fix or revert.
