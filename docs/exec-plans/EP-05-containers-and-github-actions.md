# EP-05: Containers and GitHub Actions

- **Depends on:** EP-02, EP-04
- **Branch:** `codex/ep-05-containers-and-github-actions`
- **Owns:** `Dockerfile`, `.dockerignore`, `.github/workflows/**`, `scripts/ci/**`, `services/api/scripts/**`, `services/api/test/smoke/**`
- **May also edit:** `services/api/package.json` (add the `smoke` script and dependencies); `services/api/tsconfig.json` (include `scripts` in type checking); `.gitignore` (ensure `gha-creds-*.json` is ignored)
- **Human steps:** No (configuration and the first live workflows are verified in EP-08)

## Purpose / Big Picture

Package the API and refresh job as container images and define three GitHub Actions workflows:

- `.github/workflows/ci.yml`: PRs targeting `main` run lint, type checks, unit tests, Firestore emulator integration tests, and credential-free Terraform format/validate checks. Also expose `workflow_call` so dev deployment reuses the checks.
- `.github/workflows/deploy-dev.yml`: pushes to `main` run CI, build and push both images tagged with the full commit SHA, deploy dev by digest, execute the refresh job once, and smoke-test the API.
- `.github/workflows/promote-prod.yml`: pushes of `vX.Y.Z` tags promote the tagged commit's existing images to prod by digest, execute the job, and smoke-test. There is no rebuild or approval gate.

After this plan, both images build, the smoke script passes locally, and the workflows are ready for EP-06's federation and EP-07's environments. All cloud commands below describe workflow behavior; agents must not run them locally. A person configures GitHub variables and verifies live workflows in EP-08.

## Progress

- [ ] Create the branch; confirm EP-02 and EP-04 are `done`.
- [ ] `Dockerfile` targets and credential exclusions in `.dockerignore` / `.gitignore`.
- [ ] Shared check scripts and promotion validation helpers/tests under `scripts/ci/`.
- [ ] Three workflows, pinned external actions, minimal permissions, concurrency, digest promotion.
- [ ] Smoke script, Google Auth credential adapter, dependencies, and `smoke` package script.
- [ ] Local checks, YAML/actionlint review, smoke verification, optional Docker builds; index; pull request.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: bake `APP_VERSION` into the API image using the full commit SHA. Rationale: Terraform owns runtime environment variables; deployments must not use `--set-env-vars`. Date: 2026-10-13.
- Decision: use `pnpm deploy --legacy` to create production dependencies for each service. Rationale: this preserves the normal symlinked workspace for local development. Date: 2026-10-13.
- Decision: the owner selected GitHub Actions, version-tag promotion without approval, and manual Terraform applies. This documentation revision replaces the prior pipeline design; implementation remains not started. Rationale: owner's revised requirements. Date: 2026-10-16.
- Decision: obtain smoke-test OAuth credentials through `google-auth-library` and give Firebase Admin an explicit credential adapter and signing service-account email. Rationale: the auth action documents a Firebase Admin limitation with federated credential files; remote IAM signing avoids private keys. Date: 2026-10-16.
- Decision: deployed environments require a Firebase app ID and authenticated smoke checks. Rationale: EP-07 creates app IDs before rollout, so missing configuration must fail visibly. Local testing may explicitly turn off App Check. Date: 2026-10-16.

## Outcomes & Retrospective

Not started.

## Context and Orientation

Read `docs/TECHNICAL_DECISIONS.md` TD-04, TD-10 to TD-12, and TD-16. The workspace and application exist after EP-00 to EP-04. The API entry is `dist/server.js` (port 8080); the refresh job entry is `dist/main.js`. Terraform may land in parallel, so its check script must tolerate no roots yet.

Terms:

- **GitHub Actions:** workflows in `.github/workflows/` run jobs on fresh GitHub-hosted Ubuntu runners. Use `ubuntu-24.04`, Node 24, pnpm from `packageManager`, Java Temurin 21, and Terraform 1.x >= 1.9. Resolve and record specific tool versions at implementation time.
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

Map the chosen environment's variables into shell variables `GCP_PROJECT_ID`, `WIF_PROVIDER`, `DEPLOYER_SA`, and `FIREBASE_IOS_APP_ID`; keep the common names `GCP_REGION` and `AR_REPO`. Fail clearly if required configuration is empty, before authentication or deployment. Do not pass untrusted GitHub expressions directly into shell command text; use environment variables and quote them.

## Plan of Work

1. **`Dockerfile`** (multi-stage):
   - `base`: `node:24-slim`, `corepack enable`, `WORKDIR /repo`.
   - `build`:
     1. Copy `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.npmrc`, and each package's `package.json`.
     2. `pnpm install --frozen-lockfile`.
     3. Copy the rest and run `pnpm -r run build`.
     4. `pnpm --filter @chidock/api deploy --prod --legacy /out/api` and the same for `@chidock/refresh-job` into `/out/refresh-job`. If pnpm rejects `--legacy`, use `--config.force-legacy-deploy=true` and record it.
   - `api` (final): `node:24-slim`, `ARG APP_VERSION=dev`, `ENV NODE_ENV=production APP_VERSION=$APP_VERSION`, `WORKDIR /app`, `COPY --from=build --chown=node:node /out/api ./`, `USER node`, `EXPOSE 8080`, `CMD ["node", "dist/server.js"]`.
   - `refresh-job` (final): same pattern from `/out/refresh-job`, `CMD ["node", "dist/main.js"]`, no `EXPOSE`.

   The deployed package must contain `dist/` and the compiled `@chidock/shared` (`dist/` resolved through the `default` export condition).

2. **Ignore files.** `.dockerignore`: `node_modules`, `**/node_modules`, `**/dist`, `coverage`, `.git`, `.github`, `scripts/ci`, `infra`, `docs`, `*.md`, `.env*`, `gha-creds-*.json`. Ensure `.gitignore` also contains `gha-creds-*.json`; EP-00 should already provide it. Generated credentials must never enter images, caches, or uploaded artifacts.

3. **Shared checks.** `scripts/ci/check.sh` (bash, `set -euo pipefail`) runs `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, and `bash scripts/ci/test-promotion.sh`. Tool installation belongs to the workflow, not this script. `scripts/ci/terraform-check.sh` (POSIX sh) prints `no terraform roots` and exits 0 when there are no `infra/**/*.tf` files; otherwise runs `terraform fmt -check -recursive infra` and, for each existing root `infra/bootstrap`, `infra/ops`, `infra/envs/dev`, `infra/envs/prod`, runs `init -backend=false -input=false` and `validate`. Never read remote state, plan, or apply in CI.

4. **Workflow conventions.** Pin every external action to its full commit SHA with a version comment; record resolved versions in Artifacts. Use checkout with `persist-credentials: false`. Default workflow permissions are `contents: read`; only the actual cloud deployment job gets `id-token: write`. There is no `pull_request_target`, OIDC permission on check jobs, cloud secret injection, or `secrets: inherit`. Checks time out after 30 minutes; deploy jobs after 40 minutes. Use bash with `set -euo pipefail`, without command tracing. Use `concurrency: { group: deploy-dev, cancel-in-progress: false }` and the corresponding `deploy-prod` group at deployment-job level; active deployments are not cancelled. GitHub may replace older pending runs; deployments are serialized but are not a FIFO queue.

5. **`ci.yml`** (`name: pr-checks`): events `pull_request` with branches `[main]` and `workflow_call`. Two independent jobs: `node-checks` sets up Node 24, the repo's pnpm version, and Java Temurin 21, then runs `bash scripts/ci/check.sh`; `terraform-checks` sets up Terraform and runs `sh scripts/ci/terraform-check.sh`. Cache only dependency stores, without credentials. `deploy-dev.yml` calls this local reusable workflow in a `checks` job; successful checks gate its deployment job.

6. **`deploy-dev.yml`** (`name: deploy-dev`): only `push` on branches `[main]`. After checks:
   - Checkout the pushed commit; set up Node/pnpm and install dependencies before cloud authentication. Use `git rev-parse HEAD` as `COMMIT_SHA` and bake it into the API build arg.
   - Build both images using Docker's `--target api` / `--target refresh-job`; use native `linux/amd64` images. Authenticate only when needed for registry/deploy operations, using pinned `google-github-actions/auth` with `workload_identity_provider`, `service_account`, and `project_id`; then use pinned `setup-gcloud` and `gcloud auth configure-docker "${GCP_REGION}-docker.pkg.dev" --quiet`.
   - For retry safety, first check whether each commit tag already exists after authentication and reuse it if so; only push a missing tag. Builds before authentication may be discarded when an image already exists. Do not overwrite existing SHA tags on rerun. Fail on authorization or registry errors rather than treating every error as a missing image.
   - Resolve and validate both registry digests with `gcloud artifacts docker images describe "${AR_REPO}/<image>:${COMMIT_SHA}" --format='value(image_summary.digest)'`; use the resulting digest references for both deployments. Record the SHA and both digest references in the job summary.
   - Run `gcloud run deploy chidock-api --image=<api digest reference> --region="$GCP_REGION" --project="$GCP_PROJECT_ID" --quiet`; update `station-refresh` with its digest reference, execute it with `--wait`, and read the API URL from `gcloud run services describe ... --format='value(status.url)'`.
   - Re-run the auth action immediately before smoke tests so credential lifetime during builds/deployment does not break minting. Run `API_URL=... GCP_PROJECT_ID=... FIREBASE_IOS_APP_ID=... SMOKE_SERVICE_ACCOUNT="$DEPLOYER_SA" pnpm --filter @chidock/api smoke`. Do not print tokens, credential contents, or full request URLs. Mark the workflow successful only if refresh and all smoke checks pass. After smoke succeeds, upload only `dev-images.json` as artifact `dev-images-${COMMIT_SHA}` using a pinned upload-artifact action. The JSON contains `commitSha`, `apiImage`, and `refreshImage`, with the two fully qualified digest references actually deployed. Use 30-day retention and `overwrite: true` for reruns of the same run ID, fail if upload fails, and exclude all credentials. This records the exact tested pair, including after a retry or rebuild following registry cleanup.

7. **`promote-prod.yml`** (`name: promote-prod`): only `push` with tags `['v*']`. GitHub tag filters are globs, not regexes. First use a credential-free validation job to enforce `^v[0-9]+\.[0-9]+\.[0-9]+$` on `GITHUB_REF_NAME`; resolve the peeled commit with `git rev-parse HEAD` after checkout so annotated tags work too. Pass that SHA as a job output. Put version validation and promotion checks in `scripts/ci/promotion.sh`, shared by the workflow and its local failure-case harness `scripts/ci/test-promotion.sh`. The helper validates inputs and resolves/verifies images; it must not perform deployments.
   - Before cloud authentication, use the GitHub Actions API with the built-in `GITHUB_TOKEN` and job permission `actions: read` to require a successful `deploy-dev.yml` push run on `main` for that exact SHA. Fail with a clear message if dev has not succeeded. No PAT is required. This verification belongs in the credential-free validation job. From the latest successful dev run for that SHA, download its `dev-images-${COMMIT_SHA}` artifact using the built-in token (with a pinned download-artifact action and that run ID). Validate the manifest commit and digest-reference formats and pass both digest references as job outputs. Missing/expired artifacts fail closed with instructions to rerun dev. Only the deployment job receives OIDC permission.
   - Authenticate using prod variables. Require both commit-tagged images to exist, resolve both digests, and deploy exactly those references. Require both resolved references to equal the recorded successful-dev manifest pair; a mismatch fails with instructions to validate the rebuilt images through dev first. A missing image or mismatched digest fails before either Cloud Run resource changes. Error text: `Images for <sha> not found. Tag a commit successfully deployed to dev from main.`
   - Use the same deploy, refresh execution, and authenticated smoke sequence as dev. Install smoke dependencies before auth. There are no Docker builds, registry writes, CI reruns, GitHub environment approval requirements, or manual dispatch triggers. Existing failed runs can be rerun by a person.

8. **Smoke test** `services/api/scripts/smoke.ts`. Add `smoke: node --conditions=@chidock/source --import tsx scripts/smoke.ts` to the API package and `google-auth-library` as an API dev dependency (the script runs on the runner). Reuse the package's `firebase-admin` dependency. Add `scripts` to the API's `tsconfig.json` includes so the smoke script and adapter are type-checked; production build inputs remain unchanged. Put focused adapter tests under `services/api/test/smoke/`, which the existing Vitest include already discovers.

   | Variable | Default / requirement |
   | --- | --- |
   | `API_URL` | Required |
   | `SMOKE_EXPECT_APP_CHECK` | `true` |
   | `FIREBASE_IOS_APP_ID` | Required when App Check is expected |
   | `GCP_PROJECT_ID` | Required when minting |
   | `SMOKE_SERVICE_ACCOUNT` | Required when minting; the remote signing account |
   | `SMOKE_MAX_SNAPSHOT_AGE_SECONDS` | 600 |

   Use `new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient()` to load the auth action's ADC file. Wrap that client's `getAccessToken()` in a Firebase Admin `Credential.getAccessToken()` returning `{ access_token: token, expires_in: 60 }`; reject an empty token and let the Google client handle token refresh. The conservative cache lifetime avoids overstating the federated token lifetime. Initialize Firebase Admin with this explicit credential, `projectId`, and `serviceAccountId: SMOKE_SERVICE_ACCOUNT`. Do not give Firebase Admin the external-account file directly or use a private key. Verify against the installed Admin SDK that it uses remote IAM `signBlob`, and that `getAppCheck().createToken(appId)` returns the exchanged App Check token used in the request header.

   Run checks in order, printing `PASS <name>` or `FAIL <name>: <sanitized reason>`:
   1. `/healthz` returns 200 and `ok: true`.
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
# Implement the files above; resolve and record action commit SHAs.
bash -n scripts/ci/check.sh
sh -n scripts/ci/terraform-check.sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
sh scripts/ci/terraform-check.sh
# Run actionlint if installed; its workflow analysis must pass.
actionlint
bash scripts/ci/test-promotion.sh
# Start the API using the local snapshot fixture from EP-03 in another terminal:
APP_CHECK_ENFORCED=false SNAPSHOT_STORE=file pnpm dev:api
# In this terminal:
API_URL=http://localhost:8080 SMOKE_EXPECT_APP_CHECK=false pnpm --filter @chidock/api smoke
# If Docker is installed:
docker build --target api --build-arg APP_VERSION=local -t chidock-api:local .
docker build --target refresh-job -t chidock-refresh-job:local .
```

If Terraform or actionlint is unavailable, record the skipped validation and its reason. Docker was absent on 2026-10-13; without it, record that first actual image builds are verified by GitHub Actions in EP-08. No cloud login is needed for these local checks.

## Validation and Acceptance

1. Lint, typecheck, unit tests, build, shell syntax checks, and actionlint pass when the tools are available. Terraform checks succeed with no roots and validate all existing roots without credentials. A PR from a fork can run checks without cloud access.
2. Local smoke passes all four endpoint checks and exits 0. A stopped API exits 1 with `FAIL healthz`. App Check enabled with missing app ID or signer exits 1 instead of skipping.
3. Add focused tests under `services/api/test/smoke/` for the credential adapter with a mocked Google Auth client: token mapping, empty-token failure, and an explicit signing account. Verify minting errors produce sanitized failure output. Real IAM signing and token acceptance are verified in EP-08, not claimed by mocks.
4. If Docker exists, both targets build, run as `node`, and the API health response reports the baked version. The job exits non-zero against an unreachable feed. No generated credentials are present in the context or final images.
5. Static workflow review: checks precede dev deployment; PRs have no OIDC permission; external actions are SHA-pinned; only deploy jobs authenticate; both digests are resolved and matched to a successful-dev manifest before changes; prod has no build/push; no step changes runtime env vars; concurrency groups are distinct with cancellation disabled. Invalid tags (including `v1.2`, `v1.2.3-rc1`) fail before auth; `v1.2.3` is accepted. The local `test-promotion.sh` harness stubs GitHub/registry responses without credentials and verifies valid promotion, missing image, malformed digest, digest mismatch, missing/expired manifest, absent successful dev run, and authorization/registry errors; every failure must return non-zero before deployment. Use temporary fixtures/stub executables without tokens, and keep this harness out of the Docker context.
6. EP-08 records live acceptance: denied trust for unauthorized refs, successful dev and prod runs including authenticated smoke, rejection of missing images, and identical promoted digests. Never mark these live checks as passed from YAML review alone.

## Idempotence and Recovery

Reuse existing full-SHA image tags on retries and build/push only missing images. Re-running a failed deployment may create another revision for the same digest. Do not overwrite a commit tag or move a release tag to recover; rerun the existing workflow after fixing configuration or permissions, or publish a new version tag for a different commit. Registry cleanup may remove old images; if missing, re-run dev for that commit before promoting again. Each promotion must still reference a successful dev run and its recorded digest manifest. If a rebuilt pair differs from that manifest, complete dev deployment and smoke again before promotion. If the manifest expires, rerun dev to produce new evidence even if images still exist.

If smoke fails after deployment, the workflow fails but changes may already be live. Neither workflow guarantees an atomic update of the API and job. A person rolls the API traffic and job digest back separately following EP-08. Active runs are not cancelled by newer runs.

## Artifacts and Notes

Record action commit SHAs with release versions, tool/dependency versions, local check results, and any skipped tools. Expected live smoke output:

```text
PASS healthz
PASS app-check-required
PASS nearby (stations=5, snapshotAge=37s)
PASS trip (outcome=ok)
PASS places-search
```

References for implementation verification: [Google auth action](https://github.com/google-github-actions/auth), [GitHub workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax), and [Firebase Admin remote IAM signer](https://github.com/firebase/firebase-admin-node/blob/master/src/utils/crypto-signer.ts). Check installed SDK behavior before claiming federation compatibility.

## Interfaces and Dependencies

- **Depends on:** EP-00 workspace/tool scripts; EP-02 refresh entry and env contract; EP-03/EP-04 API entry, health and protected endpoints, local snapshot fixture.
- **EP-06 / EP-08 handoff:** exact workflow paths `ci.yml`, `deploy-dev.yml`, `promote-prod.yml` under `.github/workflows/`; repository variables in Context and Orientation. Deployment workflows authenticate only for `push` events on their allowed refs, without a reusable deploy workflow that would change the OIDC claim contract.
- **EP-07 handoff:** Cloud Run service `chidock-api`, job `station-refresh`, image names `${AR_REPO}/api` and `${AR_REPO}/refresh-job`.
- **IAM:** dev writer / prod reader on the ops registry; each deployer gets target-project `roles/run.developer`, `roles/firebaseappcheck.admin`, `roles/iam.serviceAccountUser` on runtime accounts, `roles/iam.serviceAccountTokenCreator` on itself, and pool-scoped `roles/iam.workloadIdentityUser`. Check jobs have no Google service account or state access.
- **Promotion evidence:** successful dev run artifact `dev-images-${COMMIT_SHA}`, containing `dev-images.json` with `commitSha`, `apiImage`, and `refreshImage`; both image values are fully qualified digest references. Retain 30 days; expired evidence requires a successful dev rerun.
- **Smoke interface:** the environment variables and explicit Google Auth-backed Admin credential described above. All credentialed validation remains a human step in EP-08.
