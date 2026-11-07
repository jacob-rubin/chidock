# EP-05: Containers and GitHub Actions

- **Depends on:** EP-02, EP-04
- **Branch:** `codex/ep-05-containers-and-github-actions`
- **Owns:** `.github/workflows/**`, `scripts/ci/**`, `services/api/scripts/**`, `services/api/test/smoke/**`
- **May also edit:** `services/api/package.json` (add the `smoke` script and dependencies); `services/api/tsconfig.json` (include `scripts` in type checking); `.gitignore` (ensure `gha-creds-*.json` is ignored)
- **Human steps:** No (configuration and the first live workflows are verified in EP-08)

## Purpose / Big Picture

Package the API and refresh job as container images using Google Cloud Buildpacks through the `pack` CLI on GitHub-hosted runners, and define three GitHub Actions workflows. Google Buildpacks constructs the images without a Dockerfile; `pack` uses the runner's Docker daemon. Builds do not use the Cloud Build service.

- `.github/workflows/ci.yml`: PRs targeting `main` run lint, type checks, unit tests, Firestore emulator integration tests, and credential-free Terraform format/validate checks. Also expose `workflow_call` so dev deployment reuses the checks.
- `.github/workflows/deploy-dev.yml`: pushes to `main` run CI, build and push both images tagged with the full commit SHA, deploy dev by digest, execute the refresh job once, and smoke-test the API.
- `.github/workflows/promote-prod.yml`: pushes of `vX.Y.Z` tags promote the tagged commit's existing images to prod by digest, execute the job, and smoke-test. There is no rebuild or approval gate.

After this plan, both images build, the smoke script passes locally, and the workflows are ready for EP-06's federation and EP-07's environments. All cloud commands below describe workflow behavior; agents must not run them locally. A person configures GitHub variables and verifies live workflows in EP-08.

## Progress

- [x] (2026-11-06 15:05Z) Created `codex/ep-05-containers-and-github-actions` from an up-to-date `main` (`4448065`); EP-02 and EP-04 are `done` in the index.
- [x] (2026-11-06 15:20Z) Resolved pins (see Artifacts and Notes) and added `google-auth-library@^11` (11.3.0) as an API dev dependency.
- [x] (2026-11-06 15:24Z) Google Buildpacks helper `scripts/ci/build-image.sh`: allowlisted temporary context, pinned builder digest, credential exclusions, symlink rejection, and a cleared environment for `pack`. Red: 41 of 73 harness checks failed against a not-implemented stub. Green: 73 of 73.
- [x] (2026-11-06 15:28Z) Promotion helper `scripts/ci/promotion.sh` and harness `scripts/ci/test-promotion.sh`. Red: 55 of 99 checks failed against a not-implemented stub. Green: 99 of 99. Added `scripts/ci/check.sh` and `scripts/ci/terraform-check.sh`.
- [x] (2026-11-06 15:31Z) Smoke script `services/api/scripts/smoke.ts` with modules under `services/api/scripts/smoke/`, the Google Auth credential adapter, the `smoke` package script, and `scripts` in the API's type-check `tsconfig.json`. Red: 32 of 32 Vitest tests in `test/smoke/` failed (`Error: Not implemented`). Green: 32 of 32.
- [x] (2026-11-06 15:33Z) Workflows `ci.yml`, `deploy-dev.yml`, and `promote-prod.yml`, with version-tagged actions, minimal permissions, deploy concurrency groups, and digest promotion. actionlint 1.7.12 (with shellcheck 0.11.0) reports no findings.
- [x] (2026-11-06 15:36Z) Local validation: `bash scripts/ci/check.sh` exits 0, `pnpm build` exits 0, Terraform check prints `no terraform roots`, and a local smoke run passes all four endpoint checks. Fixed the root `test:integration` script, which started both Firestore emulators on port 8080 at once (see Surprises).
- [x] (2026-11-06 15:40Z) Index status set to `in progress`; live acceptance happens in EP-08.
- [ ] Real Google Buildpacks image builds, image inspection, and runtime checks. `pack` and Docker are not available locally; the first `deploy-dev` run performs these checks, and EP-08 records the results.
- [x] (2026-11-06 15:42Z) The owner approved committing; committed the code and this plan together, pushed the branch, and opened a pull request against `main`.
- [x] (2026-11-06 15:43Z) At the owner's request, the workflows reference each external action by its release version tag (for example `actions/checkout@v7.0.1`) instead of a commit SHA. Red: a YAML check that every `uses` matches `owner/repo@vX.Y.Z` reported `21 uses, 21 not version refs`. Green: `21 uses, 0 not version refs`. actionlint and Prettier still pass.
- [x] (2026-11-06 16:00Z) Cleanliness refactor: new `require-vars.sh`, `deploy.sh`, `stage-manifest.mjs`, `lib/testing.sh`, and `test-deploy.sh` (red: 12 of 15 checks failed before the scripts existed; green: 15 of 15); reworked `promotion.sh`, `build-image.sh`, both workflows, the smoke modules, and their tests. Baseline and final: `test-promotion.sh` and `test-buildpacks.sh` pass (78 and 61 checks after dropping redundant "explains" checks), `pnpm lint` and `pnpm typecheck` pass, and `pnpm test` passes except `server.test.ts > serves a file snapshot`, which needs to bind a port the sandbox denies (it failed identically before the edits).

- [x] (2026-11-06 16:48Z) Resolved the merge with `origin/main` (`88dd183`), preserving both EP-05 and EP-06 progress and the upstream `terraform/` migration. Corrected the Terraform CI helper after a failing fixture check; lint, typecheck, 427 unit tests, 5 integration tests, build, helper harnesses, actionlint, and real Terraform formatting/validation pass. Merge remains uncommitted.

## Surprises & Discoveries

- Merge resolution (2026-11-06): `main` (`88dd183`) added EP-06 under `terraform/`, while this branch still searched `infra/` in `scripts/ci/terraform-check.sh`. A temporary fixture check reproduced the silent skip: `wrong root discovery: []; output: no terraform roots`. Updated the helper to match the merged folder contract.

- Recorded before implementation (2026-11-06): this machine has no `pack`, Docker, `actionlint`, `shellcheck`, or Terraform (`which` finds none). Real Buildpacks builds, image inspection, and Terraform `fmt`/`validate` against roots cannot run locally. The stubbed helper harnesses remain mandatory; real builds and runtime checks are deferred to GitHub Actions and recorded in EP-08. actionlint 1.7.12 and shellcheck 0.11.0 were later downloaded (checksum-verified) into `/tmp/ep05-tools` for linting only; nothing was installed in the repo. The local `/bin/bash` is 3.2, so the CI scripts avoid Bash 4 features (an early harness draft used `${var^^}` and failed with `bad substitution`).
- `gcr.io/buildpacks/builder:latest` and `:google-24` are the same single-architecture (`linux/amd64`) manifest, published 2026-11-01 as `universal_builder_20261028_RC00`. The newest `pack` release is v0.40.10, not the v0.40.9 a web search reported.
- The root `pnpm test:integration` ran both packages' emulator scripts concurrently, so the second Firestore emulator failed: `⚠  firestore: Port 8080 is not open on 127.0.0.1, could not start Firestore Emulator.` / `Error: Could not start Firestore Emulator, port taken.` Earlier plans ran the integration tests per package, so this went unnoticed. It would have failed every `pr-checks` run.
- The Codex sandbox refuses to listen on sockets (`listen EPERM: operation not permitted 127.0.0.1`). Emulator, local API, and smoke runs were executed with approved escalation. The unit test for a stopped API therefore uses a fake `fetch` with Node's `ECONNREFUSED` rejection shape, and a real run against the stopped local API confirmed the same output.
- The installed Firebase Admin SDK (14.5.0) signs with `IAMSigner` whenever the credential is not a `ServiceAccountCredential` (`lib/utils/crypto-signer.js` `cryptoSignerFromApp`). `getAccountId()` returns the app's `serviceAccountId`, and `sign()` posts to `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/<account>:signBlob`. An early test run that accidentally used the real Firebase app confirmed this: minting with the adapter failed with `getaddrinfo ENOTFOUND iamcredentials.googleapis.com` inside the sandbox. Real signing and token exchange remain EP-08 checks.
- Without ADC, `google-auth-library` prints its own `MetadataLookupWarning` to stderr after probing the metadata server. The smoke output itself stays `FAIL app-check-token: token minting failed (Error)`; the warning contains no token or URL.

## Decision Log

- Decision: bake `APP_VERSION` into the API image using the full commit SHA. Rationale: Terraform owns runtime environment variables; deployments must not use `--set-env-vars`. Date: 2026-10-13.
- Decision: use `pnpm deploy --legacy` to create production dependencies for each service. Rationale: this preserves the normal symlinked workspace for local development. Date: 2026-10-13.
- Decision: the owner selected GitHub Actions, version-tag promotion without approval, and manual Terraform applies. This documentation revision replaces the prior pipeline design; implementation remains not started. Rationale: owner's revised requirements. Date: 2026-10-16.
- Decision: obtain smoke-test OAuth credentials through `google-auth-library` and give Firebase Admin an explicit credential adapter and signing service-account email. Rationale: the auth action documents a Firebase Admin limitation with federated credential files; remote IAM signing avoids private keys. Date: 2026-10-16.
- Decision: deployed environments require a Firebase app ID and authenticated smoke checks. Rationale: EP-07 creates app IDs before rollout, so missing configuration must fail visibly. Local testing may explicitly turn off App Check. Date: 2026-10-16.
- Decision: use Google Cloud Buildpacks through `pack` on GitHub Actions, with the runner's Docker daemon and no Dockerfile or Cloud Build service. This owner requirement supersedes the Dockerfile/base-image portions of TD-07, TD-08, and TD-10 in `docs/TECHNICAL_DECISIONS.md`, the target-layout Dockerfile entry in `AGENTS.md`, and this plan's earlier `pnpm deploy --legacy` packaging decision. Node 24 and all other runtime/deployment decisions remain as currently planned; future runtime changes configure Buildpacks rather than a Docker base image. Rationale: the owner selected Google Buildpacks and explicitly chose the GitHub runner with `pack`. Date: 2026-11-01.
- Decision: stage an allowlisted copy of the full pnpm workspace, let Google's Node.js buildpack install/build/prune it, and select a launch command for each image. Embed `APP_VERSION` in the API launch command instead of changing Cloud Run environment variables. Rationale: both services need compiled `@chidock/shared`; copying either service directory alone loses workspace dependencies. Date: 2026-11-01.
- Decision: this revision edits only `docs/exec-plans/`, including the EP-00/EP-03 handoffs, EP-08 rollout, and index; leave implementation statuses and progress checkboxes unchanged. Rationale: the owner authorized documentation only, with no implementation, builds, branches, or commits. Conflicting historical requirements outside this directory are superseded above and those files are intentionally unchanged. Date: 2026-11-01.
- Decision: publish the documentation on `codex/docs-google-buildpacks` after the owner explicitly requested commit, push, and PR. Merge newer `main` without rewriting commits and resolve the index conflict by retaining EP-04's completed status, EP-10's existing entry, and EP-05's Buildpacks ownership. Rationale: publication is now authorized, and concurrent completed work must be preserved; the resulting PR still changes only the five ExecPlan documents. Date: 2026-11-01.
- Decision: pin `pack` v0.40.10 (`pack-v0.40.10-linux.tgz`, SHA-256 `687c3616e21824a449b56d4f989613ca68c921c6cce670b4de4459b025233806`, matching the published `.sha256` file) and `gcr.io/buildpacks/builder@sha256:96afc55cce80e7cd6006d19cb7d1a69d9156faf74047a2cd863a992927fbb80d` (`google-24`/`latest`, Ubuntu 24 stack). Rationale: newest releases on 2026-11-06; `google-24` is the current default builder. Date: 2026-11-06.
- Decision: `build-image.sh` passes `--platform linux/amd64` and runs `pack` under `env -i` with only `PATH`, an empty temporary `HOME`, and `DOCKER_HOST` when set. Rationale: the builder is amd64-only and Cloud Run runs amd64. The empty `HOME` keeps Docker config, ADC files, and OIDC variables away from `pack` while the daemon stays reachable. Date: 2026-11-06.
- Decision: `build-image.sh` stages files with `find`/`cp`, checks every package `src` for symlinks before creating the context, and requires the temporary directory to resolve outside the checkout. Rationale: portable to macOS and Linux, and a symlink can never pull outside content into the context. Date: 2026-11-06.
- Decision: `promotion.sh` exposes `validate-tag`, `latest-dev-run`, `read-manifest`, `image-status`, `resolve-images`, and `verify-images`. `deploy-dev.yml` reuses `image-status` (push only missing tags) and `resolve-images`, so dev and prod resolve digests the same way. Rationale: one tested place for registry error handling. A dev run that cannot find an image after pushing reports the same documented "not found" text. Date: 2026-11-06.
- Decision: `gcloud` errors whose stderr matches `not[ _]found` (case-insensitive) mean "image missing"; every other failure, including `PERMISSION_DENIED ... (or it may not exist)`, is an authorization or registry error that fails the job. Rationale: the plan requires failing on authorization errors instead of treating them as missing. EP-08 must confirm the real `gcloud` wording for a missing tag. Date: 2026-11-06.
- Decision: `latest-dev-run` picks the highest `run_number` among successful `push` runs of `deploy-dev.yml` on `main` for the SHA. It requires a non-expired `dev-images-<sha>` artifact on that run before the download step. Rationale: this fails closed with a rerun instruction when evidence is missing or expired. Date: 2026-11-06.
- Decision: the smoke test validates configuration before any request (`FAIL config: ...`) and stops at the first failing check. Minting prints no PASS line, matching the expected output in Artifacts. Each request has a 15-second timeout. Failure reasons contain only script-written text, safe error codes, or error class names. Rationale: later checks depend on earlier ones, and SDK or fetch messages can contain URLs or tokens. Date: 2026-11-06.
- Decision: split the smoke script into `scripts/smoke/config.ts`, `scripts/smoke/appCheck.ts`, and `scripts/smoke/checks.ts`, with the entry point `scripts/smoke.ts`. The checks reuse `APP_CHECK_HEADER_NAME`, `ErrorCode`, and `TripOutcome` from `src`. Minting initializes a named Firebase app `chidock-smoke` and deletes it afterwards. Rationale: testable units without drift from the API contract, and a process that exits once checks finish. Date: 2026-11-06.
- Decision: change the root `test:integration` script to `pnpm -r --workspace-concurrency=1 --if-present run test:integration`. This is outside EP-05's owned paths (EP-00 owns `package.json`). Rationale: `check.sh` must run `pnpm test:integration`, which failed deterministically on the emulator port collision. `AGENTS.md` directs such changes onto the current branch with a Decision Log entry. Red: `Error: Could not start Firestore Emulator, port taken.` Green: both integration suites pass (2 and 3 tests). Date: 2026-11-06.
- Decision: pin CI tools to Node `24.22.2` (latest Node 24 LTS on 2026-11-06), Terraform `1.17.1` with the wrapper off, and Temurin Java `21` (setup-java resolves the patch release); pnpm comes from `packageManager` (11.25.0). PR checks cache the pnpm store through `setup-node`; deploy jobs disable package-manager caching. Rationale: reproducible checks, and deployments never restore caches. Date: 2026-11-06.
- Decision: workflows default to `shell: bash --noprofile --norc -euo pipefail {0}`. Untrusted values reach `run` scripts only through `env` (a parse check confirms no `run` block contains a GitHub expression). Each deploy job checks its repository variables before any checkout or authentication. The prod `validate-release` job validates the tag before anything else. Rationale: the plan's shell, injection, and fail-early requirements. Date: 2026-11-06.
- Decision: leave all changes uncommitted and do not open the pull request. Rationale: `AGENTS.md` forbids commits without the owner's explicit approval, which takes precedence over PLANS rule 8. Date: 2026-11-06.
- Decision: commit, push, and open the pull request after the owner explicitly approved committing. The root `test:integration` change is also called out in the pull request description, because `docs/agents/GIT.md` (merged to `main` during this plan) asks that self-discovered changes outside owned paths be recorded there as well. Rationale: owner approval; transparency about the out-of-lane edit. Date: 2026-11-06.
- Decision: reference external actions by exact release version tags (for example `actions/checkout@v7.0.1`) instead of full commit SHAs. This supersedes the plan's original SHA-pinning requirement. Rationale: owner request on PR #13. Exact tags keep the versions explicit and readable. A tag can be moved by the action's maintainer, which a commit SHA cannot; the owner accepted that trade-off. The Google builder digest and the `pack` checksum are unchanged. Date: 2026-11-06.
- Decision: install `pack` with the official `buildpacks/github-actions/setup-pack@v6.2.2` action (`pack-version: 0.40.10`) instead of the manual `curl`, checksum, and `tar` step. This supersedes the pinned SHA-256 in the earlier `pack` decision and the plan's own-checksum requirement; the action verifies the download against the release checksum, and the Google builder digest pin is unchanged. Rationale: owner request; the manual install was long and the action is the project's supported path. The action's `pack` 0.40.10 support is unconfirmed until the first `deploy-dev` run in EP-08. Date: 2026-11-06.
- Decision: select the Google builder by version tag, `gcr.io/buildpacks/builder:google-24`, instead of the `@sha256:` digest. This supersedes the builder digest pin in the earlier `pack` decision and the plan's digest-pinning requirement. Rationale: owner review comment on PR #13 (the digest was long and unreadable). `google-24` is Google's Ubuntu 24 builder line; a tag can be republished, so builds are no longer byte-for-byte reproducible, which the owner accepted (same trade-off as the action version tags). Date: 2026-11-06.
- Decision: cleanliness refactor requested after review of PR #13, behavior preserved. Added `scripts/ci/require-vars.sh` (replaces the duplicated "Check configuration" loops; it now names the empty job-level variable, for example `GCP_PROJECT_ID`, not the repository variable behind it) and `scripts/ci/deploy.sh <api-image> <refresh-image>` (summary, `gcloud run deploy`, job update and execute, API URL); `resolve-images` and `verify-images` output goes straight to `$GITHUB_ENV` as `api_image` and `refresh_image`, which `deploy.sh` receives as arguments. The deploy scripts take no environment-name argument (the review plan listed one) because nothing in them depends on it. Both workflows' "Check configuration" steps run after checkout so the script exists. Rationale: remove ~60 duplicated lines between `deploy-dev.yml` and `promote-prod.yml` while keeping the OIDC and permissions layout unchanged. Date: 2026-11-06.
- Decision: in the same refactor, `promotion.sh` now treats a missing image as the digest "missing" (one helper, no `case` on exit codes), `latest-dev-run` is split into `find_dev_run` and `require_live_manifest` with a shared `gh_json`, `die` uses the `promotion: error:` prefix like `build-image.sh`, and usage is a heredoc. `build-image.sh` checks symlinks inside the staging loop, passes `pack` its environment inline, and calls `scripts/ci/stage-manifest.mjs`. The smoke checks use a `Step` list (no `SILENT` symbol; minting stays silent via `silent: true`, so the output is unchanged), `config.ts` uses a `z.discriminatedUnion`, and the shell harnesses share `scripts/ci/lib/testing.sh`. Rationale: the cleanliness review. The checkout for this refactor was detached at `3f614a2` because the branch was checked out in another worktree. Date: 2026-11-06.

- Decision: resolve the merge with `origin/main` (`88dd183`) by retaining EP-05's implementation and review decisions, EP-06's progress, and the upstream `terraform/` paths and agent guides. Update `scripts/ci/terraform-check.sh` to discover the merged roots. Rationale: the owner requested conflict resolution; both parallel plans' work must survive. The worktree remains detached at `f321cc9`, with the merge left uncommitted under the repository's explicit-approval rule. Date: 2026-11-06.

- Decision: commit the resolved merge and push `HEAD` to the existing `codex/ep-05-containers-and-github-actions` remote branch. Rationale: the owner explicitly requested "commit and push" after reviewing the resolution and validation results; this authorizes publication and supersedes the earlier decision to leave this merge uncommitted. Date: 2026-11-06.

## Outcomes & Retrospective

Merge-resolution milestone (2026-11-06): combined EP-05 and EP-06 without discarding either plan's progress; the CI helper now checks the incoming `terraform/` roots. The owner subsequently authorized committing and pushing this resolution.

Milestone reached on 2026-11-06; the plan stays `in progress` until EP-08 records the live runs. Implemented:

- `scripts/ci/build-image.sh`, which stages an allowlisted, credential-free workspace copy and runs `pack` with the digest-pinned Google builder.
- `scripts/ci/promotion.sh`, which validates release tags, finds the successful dev run and its manifest, and resolves and compares digests. It never deploys.
- Credential-free harnesses for both helpers, plus the shared check and Terraform check scripts.
- The three workflows.
- The authenticated smoke test, with the Google Auth credential adapter for Firebase Admin.

Every local check passes, and the smoke test passes against a local API using a live Divvy snapshot.

Not achieved locally: no Google Buildpacks image was built or inspected, because `pack` and Docker are unavailable. Builder compatibility with pnpm 11.25.0 and Node 24, workspace pruning, the non-root user, and the baked `APP_VERSION` are still unproven. So are the federated deployment, IAM signing, and the exact `gcloud` "not found" wording that `promotion.sh` classifies. The first `deploy-dev` and `promote-prod` runs in EP-08 must prove these.

Lessons:

- Run the root-level scripts that CI will call. The emulator port collision was invisible to the per-package runs in earlier plans.
- Clearing `pack`'s environment also hides stub configuration, so test doubles must not depend on inherited variables.

## Context and Orientation

Read `docs/TECHNICAL_DECISIONS.md` TD-04, TD-07 to TD-12, and TD-16, applying the owner's 2026-11-01 Buildpacks override in this plan's Decision Log. The workspace and application exist after EP-00 to EP-04. From the workspace root, the API entry is `services/api/dist/server.js` (port 8080); the refresh job entry is `services/refresh-job/dist/main.js`. Both resolve compiled `packages/shared/dist` through pnpm workspace links. Terraform may land in parallel, so its check script must tolerate no roots yet.

Terms:

- **GitHub Actions:** workflows in `.github/workflows/` run jobs on fresh GitHub-hosted Ubuntu runners. Use `ubuntu-24.04`, Node 24, pnpm from `packageManager`, Java Temurin 21, and Terraform 1.x >= 1.9. Resolve and record specific tool versions at implementation time.
- **Google Cloud Buildpacks / `pack`:** Google's builder image detects Node.js and pnpm, installs dependencies, compiles the workspace, and produces a runnable container image. The `pack` CLI runs this process against the local Docker daemon. Pin a released `pack` version with its download checksum and pin Google's `gcr.io/buildpacks/builder` by immutable digest; resolve and record versions during implementation. The builder must support Node 24 and the exact workspace pnpm version. Neither tool needs Google credentials to build local images from public dependencies.
- **OIDC (OpenID Connect) / Workload Identity Federation (WIF):** a deployment job exchanges GitHub's short-lived identity token for Google credentials and impersonates its environment's deployer. EP-06 configures trust; no downloaded service-account keys are used.
- **Artifact Registry:** image names are `${AR_REPO}/api:<sha>` and `${AR_REPO}/refresh-job:<sha>`. A digest such as `sha256:...` identifies immutable image contents; deployment uses `${AR_REPO}/api@sha256:...` rather than a mutable tag.
- **Cloud Run deployment:** update only the image of service `chidock-api` and job `station-refresh`. EP-07 owns all other settings and ignores image changes in Terraform.
- **App Check smoke token:** Firebase Admin mints an App Check token using remote IAM signing, as the deployer. It needs `roles/firebaseappcheck.admin` in the target project and `roles/iam.serviceAccountTokenCreator` on itself.

Repository-level GitHub Actions configuration variables (not secrets), set by a person in EP-08:

| Variable | Source / meaning |
| --- | --- |
| `GCP_REGION` | Bootstrap output `region` (`us-central1`) |
| `AR_REPO` | Ops output `artifact_registry_repo` |
| `GCP_DEV_PROJECT_ID`, `GCP_PROD_PROJECT_ID` | Respective environment output `project_id` |
| `GCP_DEV_WIF_PROVIDER`, `GCP_PROD_WIF_PROVIDER` | Ops output `workload_identity_providers[dev/prod]`, full provider resource names |
| `GCP_DEV_DEPLOYER_SA`, `GCP_PROD_DEPLOYER_SA` | Ops output `deployer_service_accounts[dev/prod]` |
| `FIREBASE_DEV_IOS_APP_ID`, `FIREBASE_PROD_IOS_APP_ID` | Respective environment output `firebase_ios_app_id` |
| `GCP_DEV_APPCHECK_SIGNER_SA`, `GCP_PROD_APPCHECK_SIGNER_SA` | Respective environment output `appcheck_smoke_service_account` (added in EP-08) |

Map the chosen environment's variables into shell variables `GCP_PROJECT_ID`, `WIF_PROVIDER`, `DEPLOYER_SA`, `APPCHECK_SIGNER_SA`, and `FIREBASE_IOS_APP_ID`; keep the common names `GCP_REGION` and `AR_REPO`. Fail clearly if required configuration is empty, before authentication or deployment. Do not pass untrusted GitHub expressions directly into shell command text; use environment variables and quote them.

## Plan of Work

1. **Buildpacks helper.** Add `scripts/ci/build-image.sh <api|refresh-job> <image-reference> <commit-sha>` (bash, `set -euo pipefail`), run from the repo root. Require a nonempty image reference and a lowercase 40-hex commit SHA; reject other service names or malformed inputs before invoking `pack`. Create a temporary directory outside the checkout and remove it on success or failure. Stage the workspace using the allowlist below, then run `pack build` with that directory as `--path` and the pinned Google builder. Build into the local daemon without `--publish`; registry authentication and push belong to the deployment workflow. Use native `linux/amd64` runners; local builds for acceptance also need that architecture or configured emulation.
   - In the staged root `package.json` only, set `engines.node` to `24.x` and `engines.pnpm` to the exact version parsed from the checked-in `packageManager` (currently `pnpm@11.25.0`); preserve the other fields. Do not modify tracked manifests or regenerate the lockfile. Google's buildpack detects pnpm from `pnpm-lock.yaml` and uses `engines.pnpm` to select its version.
   - Pass only explicit build variables: `GOOGLE_NODEJS_VERSION=24.x.x`, `GOOGLE_NODE_RUN_SCRIPTS=build`, and `CI=true` so pnpm uses its frozen lockfile behavior. The root `build` script compiles all packages in dependency order. Let the buildpack install development tools for compilation and prune development dependencies afterward; do not set build-time `NODE_ENV=production` and thereby omit TypeScript.
   - Select `GOOGLE_ENTRYPOINT="env NODE_ENV=production APP_VERSION=${COMMIT_SHA} node services/api/dist/server.js"` for `api` and `GOOGLE_ENTRYPOINT="env NODE_ENV=production node services/refresh-job/dist/main.js"` for `refresh-job`. The validated SHA is substituted while constructing the image, so the API reports the same version after promotion without a deployment-time env override. Use Google's non-root runtime user; do not require the Dockerfile-specific username `node`.
   - Both images must retain their compiled service and compiled `@chidock/shared`, with production workspace links resolving through the shared package's `default` export condition. Neither image starts through `tsx` or a package-manager wrapper. Check actual pnpm workspace pruning with the pinned builder; mocks alone cannot prove the final images work.

2. **Build context and credentials.** Copy only root `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig.base.json`, and, for `packages/shared`, `services/api`, and `services/refresh-job`, each `package.json`, `tsconfig.json`, `tsconfig.build.json`, and `src/**`. Retain their workspace-relative paths. Copy `.npmrc` settings only through a generated credential-free staged file containing `engine-strict=true`; never copy a developer's registry/auth settings. Within `src/**`, reject symlinks and exclude `.env*` and `gha-creds-*.json` at every depth. The allowlist excludes preexisting `node_modules`, `dist`, coverage, tests, fixtures outside `src`, Git/GitHub metadata, CI scripts, infrastructure, docs, and arbitrary root files. Do not rely on `.dockerignore`: `pack` receives only the staged directory. Ensure `.gitignore` still contains `gha-creds-*.json`. Do not forward host environment variables, ADC files, Docker config, or OIDC tokens to `pack`. Credentials must never enter contexts, image layers, build caches, or uploaded artifacts.

   Follow red-green-refactor for the helper with `scripts/ci/test-buildpacks.sh`: use a temporary fixture repo and a stub `pack` executable to inspect the staged tree, manifest, explicit arguments, and entrypoints while the context exists. First demonstrate each missing behavior fails its assertion, then implement it and record the passing result. Cover both services, SHA validation, pnpm version selection, excluded credential sentinels (including nested source files), symlink rejection, unchanged tracked inputs/lockfile, cleanup after a failed build, and propagation of a nonzero `pack` exit. The harness runs without Docker or cloud credentials and must never invoke a real build or print credential sentinel contents.

3. **Shared checks.** `scripts/ci/check.sh` (bash, `set -euo pipefail`) runs `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, `bash scripts/ci/test-buildpacks.sh`, `bash scripts/ci/test-promotion.sh`, and `bash scripts/ci/test-deploy.sh`. Tool installation belongs to the workflow, not this script. `scripts/ci/terraform-check.sh` (POSIX sh) prints `no terraform roots` and exits 0 when there are no `terraform/**/*.tf` files; otherwise runs `terraform fmt -check -recursive terraform` and, for each existing root `terraform/bootstrap`, `terraform/ops`, `terraform/envs/dev`, `terraform/envs/prod`, runs `init -backend=false -input=false` and `validate`. Never read remote state, plan, or apply in CI.

4. **Workflow conventions.** Reference every external action by an exact release version tag (`owner/action@vX.Y.Z`, owner decision of 2026-11-06 replacing commit-SHA pins); record the versions in Artifacts. Use checkout with `persist-credentials: false`. Default workflow permissions are `contents: read`; only the actual cloud deployment job gets `id-token: write`. There is no `pull_request_target`, OIDC permission on check jobs, cloud secret injection, or `secrets: inherit`. Checks time out after 30 minutes; deploy jobs after 40 minutes. Use bash with `set -euo pipefail`, without command tracing. Use `concurrency: { group: deploy-dev, cancel-in-progress: false }` and the corresponding `deploy-prod` group at deployment-job level; active deployments are not cancelled. GitHub may replace older pending runs; deployments are serialized but are not a FIFO queue.

5. **`ci.yml`** (`name: pr-checks`): events `pull_request` with branches `[main]` and `workflow_call`. Two independent jobs: `node-checks` sets up Node 24, the repo's pnpm version, and Java Temurin 21, then runs `bash scripts/ci/check.sh`; `terraform-checks` sets up Terraform and runs `sh scripts/ci/terraform-check.sh`. Cache only dependency stores, without credentials. `deploy-dev.yml` calls this local reusable workflow in a `checks` job; successful checks gate its deployment job.

6. **`deploy-dev.yml`** (`name: deploy-dev`): only `push` on branches `[main]`. After checks:
   - Checkout the pushed commit; set up Node/pnpm and install dependencies before cloud authentication. Install the pinned `pack` release with checksum verification and confirm the runner's Docker daemon is available. Use `git rev-parse HEAD` as `COMMIT_SHA` and embed it in the API's Buildpacks launch command.
   - Build local images with `bash scripts/ci/build-image.sh api "${AR_REPO}/api:${COMMIT_SHA}" "$COMMIT_SHA"` and the equivalent `refresh-job` invocation. These use Google's pinned builder on native `linux/amd64` runners and require no cloud identity. Authenticate only when needed for registry/deploy operations, using pinned `google-github-actions/auth` with `workload_identity_provider`, `service_account`, and `project_id`; then use pinned `setup-gcloud` and `gcloud auth configure-docker "${GCP_REGION}-docker.pkg.dev" --quiet`. Docker CLI use here is limited to supporting `pack`, inspecting/running images, and pushing already-built images; never use `docker build`.
   - For retry safety, first check whether each commit tag already exists after authentication and reuse it if so; only push a missing tag. Builds before authentication may be discarded when an image already exists. Do not overwrite existing SHA tags on rerun. Fail on authorization or registry errors rather than treating every error as a missing image.
   - Resolve and validate both registry digests with `gcloud artifacts docker images describe "${AR_REPO}/<image>:${COMMIT_SHA}" --format='value(image_summary.digest)'`; use the resulting digest references for both deployments. Record the SHA and both digest references in the job summary.
   - Run `gcloud run deploy chidock-api --image=<api digest reference> --region="$GCP_REGION" --project="$GCP_PROJECT_ID" --quiet`; update `station-refresh` with its digest reference, execute it with `--wait`, and read the API URL from `gcloud run services describe ... --format='value(status.url)'`.
   - Re-run the auth action immediately before smoke tests so credential lifetime during builds/deployment does not break minting. Run `API_URL=... GCP_PROJECT_ID=... FIREBASE_IOS_APP_ID=... SMOKE_SERVICE_ACCOUNT="$APPCHECK_SIGNER_SA" pnpm --filter @chidock/api smoke` (revised 2026-11-06 in EP-08: the environment's `appcheck-smoke` account replaced the deployer as signer). Do not print tokens, credential contents, or full request URLs. Mark the workflow successful only if refresh and all smoke checks pass. After smoke succeeds, upload only `dev-images.json` as artifact `dev-images-${COMMIT_SHA}` using a pinned upload-artifact action. The JSON contains `commitSha`, `apiImage`, and `refreshImage`, with the two fully qualified digest references actually deployed. Use 30-day retention and `overwrite: true` for reruns of the same run ID, fail if upload fails, and exclude all credentials. This records the exact tested pair, including after a retry or rebuild following registry cleanup.

7. **`promote-prod.yml`** (`name: promote-prod`): only `push` with tags `['v*']`. GitHub tag filters are globs, not regexes. First use a credential-free validation job to enforce `^v[0-9]+\.[0-9]+\.[0-9]+$` on `GITHUB_REF_NAME`; resolve the peeled commit with `git rev-parse HEAD` after checkout so annotated tags work too. Pass that SHA as a job output. Put version validation and promotion checks in `scripts/ci/promotion.sh`, shared by the workflow and its local failure-case harness `scripts/ci/test-promotion.sh`. The helper validates inputs and resolves/verifies images; it must not perform deployments.
   - Before cloud authentication, use the GitHub Actions API with the built-in `GITHUB_TOKEN` and job permission `actions: read` to require a successful `deploy-dev.yml` push run on `main` for that exact SHA. Fail with a clear message if dev has not succeeded. No PAT is required. This verification belongs in the credential-free validation job. From the latest successful dev run for that SHA, download its `dev-images-${COMMIT_SHA}` artifact using the built-in token (with a pinned download-artifact action and that run ID). Validate the manifest commit and digest-reference formats and pass both digest references as job outputs. Missing/expired artifacts fail closed with instructions to rerun dev. Only the deployment job receives OIDC permission.
   - Authenticate using prod variables. Require both commit-tagged images to exist, resolve both digests, and deploy exactly those references. Require both resolved references to equal the recorded successful-dev manifest pair; a mismatch fails with instructions to validate the rebuilt images through dev first. A missing image or mismatched digest fails before either Cloud Run resource changes. Error text: `Images for <sha> not found. Tag a commit successfully deployed to dev from main.`
   - Use the same deploy, refresh execution, and authenticated smoke sequence as dev. Install smoke dependencies before auth. There are no image builds, `pack` setup, registry writes, CI reruns, GitHub environment approval requirements, or manual dispatch triggers. Existing failed runs can be rerun by a person.

8. **Smoke test** `services/api/scripts/smoke.ts`. Add `smoke: node --conditions=@chidock/source --import tsx scripts/smoke.ts` to the API package and `google-auth-library` as an API dev dependency (the script runs on the runner). Reuse the package's `firebase-admin` dependency. Add `scripts` to the API's `tsconfig.json` includes so the smoke script and adapter are type-checked; production build inputs remain unchanged. Put focused adapter tests under `services/api/test/smoke/`, which the existing Vitest include already discovers.

   | Variable | Default / requirement |
   | --- | --- |
   | `API_URL` | Required |
   | `SMOKE_EXPECT_APP_CHECK` | `true` |
   | `FIREBASE_IOS_APP_ID` | Required when App Check is expected |
   | `GCP_PROJECT_ID` | Required when minting |
   | `SMOKE_SERVICE_ACCOUNT` | Required when minting; the environment-project account the credential impersonates and signs as |
   | `SMOKE_MAX_SNAPSHOT_AGE_SECONDS` | 600 |

   Use `new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient()` to load the auth action's ADC file, then impersonate `SMOKE_SERVICE_ACCOUNT` with google-auth-library `Impersonated` (cloud-platform scope, 300-second lifetime) so signing and the App Check exchange both run as that account (EP-08, 2026-11-06). Wrap the impersonated client's `getAccessToken()` in a Firebase Admin `Credential.getAccessToken()` returning `{ access_token: token, expires_in: 60 }`; reject an empty token and let the Google client handle token refresh. The conservative cache lifetime avoids overstating the federated token lifetime. Initialize Firebase Admin with this explicit credential, `projectId`, and `serviceAccountId: SMOKE_SERVICE_ACCOUNT`. Do not give Firebase Admin the external-account file directly or use a private key. Verify against the installed Admin SDK that it uses remote IAM `signBlob`, and that `getAppCheck().createToken(appId)` returns the exchanged App Check token used in the request header.

   Run checks in order, printing `PASS <name>` or `FAIL <name>: <sanitized reason>`:
   1. `/health` returns 200 and `ok: true`.
   2. When App Check is expected, the nearby request without a token returns 401 `APP_CHECK_REQUIRED`.
   3. Mint a token when App Check is expected. Missing configuration, failed OAuth, failed signing, or failed token exchange exits 1; never silently skip authenticated checks.
   4. Nearby at Chicago city center returns 200, at least one station, and snapshot age <= `SMOKE_MAX_SNAPSHOT_AGE_SECONDS`.
   5. A trip from `41.8781,-87.6298` to `41.8917,-87.6086` returns 200 with `outcome` of `ok` or `walk_instead`.
   6. Place search for `navy` returns 200.

   Local runs with `SMOKE_EXPECT_APP_CHECK=false` skip only token minting and the 401 check, and still exercise all four endpoints. Print names and counts, never coordinates, search queries, tokens, full URLs, or raw SDK errors. Exit 1 on any failure.

## Concrete Steps

From the repository root:

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-05-containers-and-github-actions
# Implement the files above; resolve and record action versions, pack version/checksum, and builder digest.
bash -n scripts/ci/build-image.sh
bash -n scripts/ci/test-buildpacks.sh
bash -n scripts/ci/check.sh
sh -n scripts/ci/terraform-check.sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
sh scripts/ci/terraform-check.sh
# Run actionlint if installed; its workflow analysis must pass.
actionlint
bash scripts/ci/test-buildpacks.sh
bash scripts/ci/test-promotion.sh
# Start the API using the local snapshot fixture from EP-03 in another terminal:
APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api
# In this terminal:
API_URL=http://localhost:8080 SMOKE_EXPECT_APP_CHECK=false pnpm --filter @chidock/api smoke
# If pack and a Docker daemon with linux/amd64 support are available:
pack version
docker info
COMMIT_SHA=$(git rev-parse HEAD)
bash scripts/ci/build-image.sh api chidock-api:local "$COMMIT_SHA"
bash scripts/ci/build-image.sh refresh-job chidock-refresh-job:local "$COMMIT_SHA"
```

If Terraform or actionlint is unavailable, record the skipped validation and its reason. If `pack`, a Docker daemon, or the required architecture support is unavailable locally, record the limitation before implementation and defer actual image-build/runtime acceptance to GitHub Actions in EP-08; keep the stubbed helper checks mandatory. Do not substitute Dockerfile builds. No cloud login is needed for these local checks.

## Validation and Acceptance

1. Lint, typecheck, unit tests, build, shell syntax checks, and actionlint pass when the tools are available. Terraform checks succeed with no roots and validate all existing roots without credentials. A PR from a fork can run checks without cloud access.
2. Local smoke passes all four endpoint checks and exits 0. A stopped API exits 1 with `FAIL health`. App Check enabled with missing app ID or signer exits 1 instead of skipping.
3. Add focused tests under `services/api/test/smoke/` for the credential adapter with a mocked Google Auth client: token mapping, empty-token failure, and an explicit signing account. Verify minting errors produce sanitized failure output. Real IAM signing and token acceptance are verified in EP-08, not claimed by mocks.
4. `bash scripts/ci/test-buildpacks.sh` passes without Docker or cloud credentials and records the observed red/green results for context exclusions, both launch commands, pnpm version selection, input validation, and cleanup/failure propagation. With `pack` and a suitable Docker daemon available, both images build using Google's pinned builder, run as a non-root user, and resolve compiled `@chidock/shared` after production pruning. The API health response reports the full baked commit SHA and the job exits non-zero against an unreachable feed. Inspect image metadata and all saved image layers for generated credential files, excluded sentinel filenames, and development-only tooling; report failures without printing file contents. No generated credentials are present in the context, caches, or final images. Record actual build/runtime checks or the explicit local-tooling limitation; stubbed calls do not prove Buildpacks/pnpm compatibility.
5. Static workflow review: checks precede dev deployment; PRs have no OIDC permission; external actions are referenced by exact version tags and the Google builder is digest-pinned; the `pack` release is checksum-verified; only deploy jobs authenticate; both digests are resolved and matched to a successful-dev manifest before changes; prod has no build/push or `pack` installation; no step changes runtime env vars; concurrency groups are distinct with cancellation disabled. Invalid tags (including `v1.2`, `v1.2.3-rc1`) fail before auth; `v1.2.3` is accepted. The local `test-promotion.sh` harness stubs GitHub/registry responses without credentials and verifies valid promotion, missing image, malformed digest, digest mismatch, missing/expired manifest, absent successful dev run, and authorization/registry errors; every failure must return non-zero before deployment. Use temporary fixtures/stub executables without tokens, and keep this harness out of the Buildpacks context.
6. EP-08 records live acceptance: denied trust for unauthorized refs, successful dev and prod runs including authenticated smoke, rejection of missing images, and identical promoted digests. Never mark these live checks as passed from YAML review alone.

## Idempotence and Recovery

Reuse existing full-SHA image tags on retries and build/push only missing images. Re-running a failed deployment may create another revision for the same digest. Do not overwrite a commit tag or move a release tag to recover; rerun the existing workflow after fixing configuration or permissions, or publish a new version tag for a different commit. Registry cleanup may remove old images; if missing, re-run dev for that commit before promoting again. Each promotion must still reference a successful dev run and its recorded digest manifest. If a rebuilt pair differs from that manifest, complete dev deployment and smoke again before promotion. If the manifest expires, rerun dev to produce new evidence even if images still exist.

If smoke fails after deployment, the workflow fails but changes may already be live. Neither workflow guarantees an atomic update of the API and job. A person rolls the API traffic and job digest back separately following EP-08. Active runs are not cancelled by newer runs.

## Artifacts and Notes

### Merge resolution (2026-11-06)

- Red: `python3 /tmp/chidock-terraform-merge-check.py`, a temporary fixture and stub Terraform executable, failed because all four `terraform/` roots were silently skipped (`wrong root discovery: []; output: no terraform roots`).
- Green: the same command passes after the path fix: no roots skips Terraform; all four roots receive `init -backend=false -input=false` and `validate` after recursive formatting; modules are not treated as roots; a formatting failure propagates before validation. No cloud credentials or remote backend are used.
- Conflict resolution only changes documentation and reconciles the Terraform helper with the merged folder contract; no new application behavior requires red-green tests.
- `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (427 tests), `pnpm build`, and `pnpm test:integration` (5 tests) pass. The initial sandboxed unit run hit the known socket `EPERM`; the approved rerun with local socket access passes.
- `bash scripts/ci/test-buildpacks.sh`, `bash scripts/ci/test-promotion.sh`, and `bash scripts/ci/test-deploy.sh` pass. `/tmp/ep05-tools/actionlint -shellcheck /tmp/ep05-tools/shellcheck` passes.
- `sh scripts/ci/terraform-check.sh` passes against the actual merged bootstrap and ops roots: recursive format check, backend-disabled initialization, and both configuration validations. `sh -n` and ShellCheck on the changed helper pass.
- An extra `shellcheck scripts/ci/*.sh` run reports existing informational findings in unchanged harnesses (SC1091 for the sourced shared harness; SC2016 for intentional single-quoted `bash -c` code). These are unrelated to conflict resolution and remain unchanged.
- Plan-section/status checks and a tracked-file conflict-marker scan pass. Application image builds and live cloud acceptance remain deferred to EP-08 as before.

Documentation revision (2026-11-01): only ExecPlan documents changed. Documentation-only edits do not require a failing test. No implementation, build, runtime, or cloud acceptance is claimed by this revision.

- Inline `python3` assertions passed: all ten plans retain the required header fields and twelve sections in order; checkbox states and all ten index statuses match `HEAD`; all 13 relative Markdown links in this directory resolve; EP-05 ownership matches the index and excludes Dockerfile/ignore-file ownership; exactly the five authorized Markdown files changed; historical decision entries are retained.
- The same check extracted three EP-05/EP-08 shell examples, substituted documentation placeholders, and passed each to `bash -n` on stdin. This checked syntax only; none of the example commands ran.
- `rg -n -i 'dockerfile|docker build|docker context|docker image|--target|build.arg|pnpm deploy' docs/exec-plans` plus review found only historical/superseded entries and explicit statements that these build instructions no longer apply; no active Dockerfile build instruction remains.
- `git diff --check` passed. No application tests or image builds ran because this revision changes documentation only.
- Publication validation after incorporating newer `main`: the same inline `python3` checks passed for all 11 plan structures, all 14 relative links, three shell examples, unchanged upstream statuses/checkboxes/history, ownership, and exactly five changed Markdown files compared with `origin/main`. `git diff --check origin/main` passed; EP-04 and EP-10 completion evidence is preserved.

### Implementation evidence (2026-11-06)

GitHub Actions versions referenced in the workflows. The commits are what each tag pointed to on 2026-11-06 (resolved with `git ls-remote`; peeled commits for annotated tags); the workflows reference the tags, not these commits:

| Action | Version | Commit |
| --- | --- | --- |
| `actions/checkout` | v7.0.1 | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| `actions/setup-node` | v7.1.0 | `949feb2413d6458794dcd2491c4babbbce0c15c1` |
| `pnpm/action-setup` | v6.1.1 | `73e46992e05b19abd31f2f3c20e0e7370d762115` |
| `actions/setup-java` | v6.2.0 | `77dd5b2ce225ea11469928ac317850245a74ae78` |
| `hashicorp/setup-terraform` | v4.0.1 | `dfe3c3f87815947d99a8997f908cb6525fc44e9e` |
| `google-github-actions/auth` | v3.0.0 | `7c6bc770dae815cd3e89ee6cdf493a5fab2cc093` |
| `google-github-actions/setup-gcloud` | v3.0.1 | `aa5489c8933f4cc7a4f7d45035b3b1440c9c10db` |
| `actions/upload-artifact` | v7.0.2 | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| `actions/download-artifact` | v8.0.2 | `9000827ccba6bdab643e8b6fd33ac0654aef8333` |

Other pins and versions:

- `pack` v0.40.10, SHA-256 as in the Decision Log.
- Google builder digest as in the Decision Log. The run-image identity is reported by the first real build (EP-08).
- Node 24.22.2 and Temurin 21 in CI.
- Terraform 1.17.1.
- pnpm 11.25.0.
- `google-auth-library` 11.3.0 and `firebase-admin` 14.5.0.
- Local machine: Node 26.11.1 and Temurin 27.

Red/green evidence:

- `bash scripts/ci/test-buildpacks.sh` against a stub that exits `not implemented`: `41 check(s) failed` (73 checks). After implementation: `all build-image checks passed` (73).
  - Negative checks also assert the specific error text, so a script that fails everything cannot pass them.
  - Removing the `.env*` or `gha-creds-*.json` exclusion, the cleanup `trap`, or `--platform` in a scratch copy each made the harness fail.
- `bash scripts/ci/test-promotion.sh` against a stub: `55 check(s) failed` (99 checks). After implementation: `all promotion checks passed` (99).
  - Scratch-copy mutations that classify `PERMISSION_DENIED` as missing, accept non-push runs, or ignore artifact expiry each made it fail.
- `pnpm exec vitest run test/smoke` (in `services/api`) against stubs: `Tests 32 failed (32)`, with `Error: Not implemented`. After implementation: `Tests 32 passed (32)`.
- Root `pnpm test:integration`: red and green as recorded in the Decision Log.

Local validation:

- `bash scripts/ci/check.sh` exits 0, including:
  - unit tests: shared 155, refresh-job 64, api 208;
  - integration tests: api 2, refresh-job 3;
  - both harness pass lines.
- `pnpm build` exits 0.
- `sh scripts/ci/terraform-check.sh` prints `no terraform roots`.
  - A scratch fixture with `infra/ops` and `infra/envs/dev` roots and a stub `terraform` ran `fmt -check -recursive infra`, then `init -backend=false -input=false` and `validate` for exactly those roots.
  - A failing stub exit propagated.
- `/tmp/ep05-tools/actionlint -shellcheck /tmp/ep05-tools/shellcheck` exits 0 with no output. `shellcheck scripts/ci/*.sh` exits 0.
- `bash -n` on every bash script and `sh -n scripts/ci/terraform-check.sh` pass.
- `git diff --check` passes.
- A YAML parse of all three workflows found no GitHub expression inside a `run` block, and every `uses` is an exact version tag (`owner/repo@vX.Y.Z`) or the local reusable workflow.

Local smoke runs:

1. `SNAPSHOT_WRITER=file pnpm job:run` wrote a live snapshot of 2,079 stations. Then `APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api`, and `API_URL=http://localhost:8080 SMOKE_EXPECT_APP_CHECK=false pnpm --filter @chidock/api smoke` printed the following and exited 0:

   ```text
   PASS healthz
   PASS nearby (stations=5, snapshotAge=24s)
   PASS trip (outcome=ok)
   PASS places-search
   ```

2. Against the stopped API, the same command printed `FAIL healthz: request failed (ECONNREFUSED)` and exited 1.
3. With App Check expected and no app ID or signer, the command printed `FAIL config: Invalid or missing configuration: FIREBASE_IOS_APP_ID, GCP_PROJECT_ID, SMOKE_SERVICE_ACCOUNT` and exited 1.
4. Against a local API with App Check enforced, with full minting settings but no Google credentials, it printed `PASS healthz`, `PASS app-check-required`, and `FAIL app-check-token: token minting failed (Error)`, then exited 1.

Not run locally:

- Real Google Buildpacks builds, image metadata and layer inspection, the non-root runtime user check, the `APP_VERSION` health check, and the refresh job against an unreachable feed. These need `pack` and Docker; GitHub Actions performs them on the first `deploy-dev` run, recorded in EP-08.
- Terraform `fmt`/`validate` against real roots. No roots exist yet, and Terraform is not installed.
- No cloud command ran.

During implementation, record action release versions, `pack` version/checksum, Google builder digest and reported run-image identity, Node/pnpm versions, local check results, helper red/green evidence, and any skipped tools. Expected live smoke output:

```text
PASS healthz
PASS app-check-required
PASS nearby (stations=5, snapshotAge=37s)
PASS trip (outcome=ok)
PASS places-search
```

References for implementation verification: [Google Buildpacks build guide](https://docs.cloud.google.com/docs/buildpacks/build-application), [Google Node.js buildpack configuration](https://docs.cloud.google.com/docs/buildpacks/nodejs), [Buildpacks entrypoint configuration](https://docs.cloud.google.com/docs/buildpacks/service-specific-configs), [Google auth action](https://github.com/google-github-actions/auth), [GitHub workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax), and [Firebase Admin remote IAM signer](https://github.com/firebase/firebase-admin-node/blob/master/src/utils/crypto-signer.ts). Check the pinned builder's workspace behavior and installed SDK behavior before claiming build or federation compatibility.

## Interfaces and Dependencies

- **Depends on:** EP-00 workspace/tool scripts; EP-02 refresh entry and env contract; EP-03/EP-04 API entry, health and protected endpoints, local snapshot fixture.
- **Build interface:** `bash scripts/ci/build-image.sh <api|refresh-job> <image-reference> <commit-sha>` creates one local image using Google's pinned builder (`PACK_BIN` overrides the `pack` executable for tests), plus `bash scripts/ci/test-buildpacks.sh` for credential-free helper checks.
- **Promotion interface:** `bash scripts/ci/promotion.sh` with `validate-tag <tag>`, `latest-dev-run <owner/repo> <sha>` (prints the run ID), `read-manifest <dev-images.json> <sha> <ar-repo>`, `image-status <image:tag>` (prints `present` or `missing`), `resolve-images <ar-repo> <sha>`, and `verify-images <ar-repo> <sha> <expected-api> <expected-refresh>`. The last three print `api_image=` and `refresh_image=` lines. `GH_BIN` and `GCLOUD_BIN` override the tools for `bash scripts/ci/test-promotion.sh`. It needs `jq`, which GitHub's Ubuntu runners include. Node 24, pnpm from the root `packageManager`, a pinned `pack` release, and a Docker daemon are required for real builds. Root manifests are changed only in temporary contexts. No Dockerfile, `.dockerignore`, Cloud Build API, build service account, or new GitHub configuration variable is needed.
- **EP-06 / EP-08 handoff:** exact workflow paths `ci.yml`, `deploy-dev.yml`, `promote-prod.yml` under `.github/workflows/`; repository variables in Context and Orientation. Deployment workflows authenticate only for `push` events on their allowed refs, without a reusable deploy workflow that would change the OIDC claim contract.
- **EP-07 handoff:** Cloud Run service `chidock-api`, job `station-refresh`, image names `${AR_REPO}/api` and `${AR_REPO}/refresh-job`.
- **IAM:** dev writer / prod reader on the ops registry; each deployer gets target-project `roles/run.developer`, `roles/firebaseappcheck.admin`, `roles/iam.serviceAccountUser` on runtime accounts, `roles/iam.serviceAccountTokenCreator` on itself, and pool-scoped `roles/iam.workloadIdentityUser`. Check jobs have no Google service account or state access.
- **Promotion evidence:** successful dev run artifact `dev-images-${COMMIT_SHA}`, containing `dev-images.json` with `commitSha`, `apiImage`, and `refreshImage`; both image values are fully qualified digest references. Retain 30 days; expired evidence requires a successful dev rerun.
- **Smoke interface:** the environment variables and explicit Google Auth-backed Admin credential described above. All credentialed validation remains a human step in EP-08.
