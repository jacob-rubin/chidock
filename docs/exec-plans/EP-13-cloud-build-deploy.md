# EP-13: Cloud Build and Cloud Deploy

- **Depends on:** The merged implementations from EP-05 through EP-08 and EP-12. EP-05 through EP-08's remaining rollout work and EP-12's live dev acceptance are superseded by this plan; the owner explicitly approves starting while those plans remain `in progress`, matching the EP-08 prerequisite exception.
- **Branch:** `codex/ep-13-cloud-build-deploy`
- **Owns:** `deploy/scripts/**`, `e2e/**` (Cloud Deploy integration only), `.github/workflows/**`, `scripts/ci/**`, `services/api/scripts/**`, `services/api/test/smoke/**`, `services/api/package.json`, `services/api/tsconfig.json`, `terraform/ops/**`, `terraform/delivery/**`, `terraform/modules/environment/**`, `terraform/envs/**`, `terraform/scripts/**`, `terraform/README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/TECHNICAL_DECISIONS.md`, `docs/agents/GUARDRAILS.md`, `docs/agents/TESTING.md`, and the EP-05 through EP-08, EP-12, and EP-14 plan files
- **May also edit:** Nothing else. The shared `pnpm-lock.yaml` may change only through pnpm commands.
- **Human steps:** Yes (GitHub App authorization, Terraform applies, trigger cutover, release tags, and live acceptance)

## Purpose / Big Picture

Replace the custom GitHub Actions build, deployment, and promotion machinery with Google Cloud Build and Cloud Deploy, all centered on the existing ops project. GitHub Actions continues to run credential-free pull-request checks. A push to `main` builds missing images in Cloud Build, creates one Cloud Deploy release, deploys it to dev, executes the refresh job, runs authenticated smoke checks, and then runs EP-12's e2e suite against dev. A `vX.Y.Z` tag promotes that same release and its exact image digests to prod without rebuilding or an approval gate. Prod verification executes refresh and smoke only; the e2e suite runs only in dev.

Cloud Build is Google's managed build service. Cloud Deploy is Google's managed release-delivery service; a **release** is the immutable set of images and rendered configuration, and a **rollout** is one deployment of a release to a target. The `chidock` delivery pipeline and both targets live in `chidock-ops-<sfx>` in `us-central1`; their Cloud Run runtimes remain in the separate dev and prod projects.

After this plan, a person can observe a successful dev rollout with authenticated smoke and e2e results after merging, then tag that commit and observe a successful prod rollout with identical API and refresh-job digests. A failed e2e run leaves dev verification unsuccessful and blocks promotion. The old Workload Identity Federation (WIF), deployment workflows, GitHub image-manifest artifact, and custom promotion helper are gone. Terraform remains manually applied and authoritative for Cloud Run runtime values.

## Progress

- [x] (2026-11-07 17:28Z) Authored EP-13 and registered it in the plan index. No implementation, branch, commit, or cloud operation was part of authoring.
- [x] (2026-11-07 17:45Z) Fast-forwarded through `origin/main` `37394e3`, incorporated EP-12/EP-14, and made EP-12's deployed e2e suite a dev-only verification requirement and prod-promotion gate.
- [x] (2026-11-07 17:59Z) Moved both complete Cloud Build trigger definitions and the Skaffold/Cloud Run configuration into delivery-root Terraform, with configuration objects published through a private versioned GCS bucket.
- [x] (2026-11-07 18:03Z) Renumbered the migration from EP-14 to EP-13 at the owner's request so it executes before EP-14's review and cleanup.
- [x] (2026-11-07 18:25Z) Applied the verified PR review findings: one Cloud Run workload per target with a predeploy hook for the refresh job, explicit actAs grants for build callers, a staged build context that pack honors, and assertion-based red evidence.
- [x] (2026-11-07 19:04Z) Applied the follow-up review fixes: an external shared build-context volume, explicit `PREDEPLOY` execution identity, a Terraform-managed release-source bucket with scoped upload/read grants, and EP-12's snapshot-consistent checks. Updated implementation acceptance criteria and validated plan structure, shell syntax, and whitespace; no implementation or cloud operation was performed.
- [ ] Confirm the merged EP-05 through EP-08 and EP-12 implementations, record the owner's prerequisite exception, and create `codex/ep-13-cloud-build-deploy` from up-to-date `main`.
- [ ] Add failing smoke-adapter, release/promotion, Terraform, and manifest-contract tests; record the focused red results.
- [ ] Implement the Cloud Deploy adapter and production verification dependencies, including dev-only e2e invocation and prod e2e exclusion; observe its tests passing.
- [ ] Implement the build context, parameterized runtime manifests, Skaffold configuration, Cloud Build configurations, and release/promotion helpers; observe focused tests passing.
- [ ] Implement ops, environment, and delivery Terraform with least-privilege identities and disabled-by-default triggers; observe Terraform tests passing.
- [ ] Remove the legacy deployment workflows, WIF, deployer configuration, and superseded CI helpers; update architecture, decisions, guardrails, and runbooks.
- [ ] Run all credential-free acceptance checks and record red/green and final evidence below.
- [ ] Complete the human cutover and live dev/prod acceptance, including dev e2e passage, blocked promotion after an e2e failure, digest equality, and no-change Terraform plans.
- [ ] Update EP-05 through EP-08 and EP-12 outcomes and statuses for their superseded acceptance work, set EP-13's final status, and open the pull request after explicit commit approval.

## Surprises & Discoveries

- Cloud Build extracts the checkout into `/workspace`, so `/workspace/.build-context` conflicts with the staging helper's outside-checkout guard. A named volume outside `/workspace` must be mounted by the staging and both pack steps.
- Custom render/deploy execution environments also need an explicit `PREDEPLOY` usage when a stage enables a predeploy hook. Cloud Logging-only builds still need separate Cloud Storage upload permission for Cloud Deploy release source.

## Decision Log

- Decision: keep GitHub Actions only for pull-request checks; use Cloud Build for images and Cloud Deploy for dev/prod delivery. Rationale: this removes runner, federation, and custom release-tracking complexity without moving the existing credential-free tests. Date: 2026-11-07.
- Decision: place the delivery pipeline, targets, releases, rollouts, triggers, and deployment service accounts in ops. Rationale: owner requirement; environment projects retain only runtime resources and narrowly scoped grants. Date: 2026-11-07.
- Decision: retain automatic `vX.Y.Z` promotion without an approval gate and require a successful dev rollout first. Rationale: preserves TD-12's tested-image promotion behavior. Date: 2026-11-07.
- Decision: keep Terraform authoritative for runtime values through target deploy parameters, using a new `terraform/delivery` root applied after dev and prod. Rationale: owner selected Terraform ownership; the new root avoids an ops/environment remote-state cycle and builds need no state credentials. Date: 2026-11-07.
- Decision: use the API image as the `verify` image and add a small adapter that executes refresh before running the existing smoke checks. Rationale: avoids a third image and preserves the exact release-image relationship. Date: 2026-11-07.
- Decision: run EP-12's e2e suite after refresh and smoke only when `CLOUD_DEPLOY_TARGET=chidock-dev`; do not run it locally, in PR CI, during image builds, or in prod. Rationale: owner requirement, and a successful dev rollout containing e2e is the promotion gate. Date: 2026-11-07.
- Decision: use the Cloud Build GitHub App, imported into Terraform after console authorization, instead of a personal access token or WIF. Rationale: repository-scoped GitHub access with no service-account key or token value in tfvars. Date: 2026-11-07.
- Decision: triggers start disabled and are enabled only after ops, both environments, and delivery have been applied following the migration merge. Rationale: prevents a deployment gap or race with the legacy pipeline during cutover. Date: 2026-11-07.
- Decision: wait for existing target rollouts to become quiescent; fail a concurrent creation race with retry instructions instead of adding a distributed lock. Rationale: preserves serialized deployments without introducing another stateful locking system. Date: 2026-11-07.
- Decision: define both Cloud Build triggers and all their build steps inline in `terraform/delivery`, and publish Terraform-rendered Skaffold/Cloud Run YAML from a private versioned GCS bucket. Rationale: owner wants Cloud Build and Cloud Deploy defined in Terraform as much as possible; only application code and shell control flow that Terraform cannot represent remain outside it. Date: 2026-11-07.
- Decision: each target deploys only the `chidock-api` service. A Skaffold custom action, run as the stage's predeploy hook, updates the `station-refresh` job image to the release-level deploy parameter `REFRESH_JOB_IMAGE`. Rationale: Cloud Deploy allows one Cloud Run service, job, or worker pool per target. A predeploy hook runs before the deploy and verify jobs and receives deploy parameters, so one release still carries both digests, prod receives the dev-tested pair, rollback to an earlier release reapplies its job digest, and e2e runs once per dev rollout. Separate service and job targets would need two releases per commit and coordinated verification. Date: 2026-11-07.
- Decision: `cloudbuild-release` gets Service Account User on both `clouddeploy-dev` and `clouddeploy-prod`; `cloudbuild-promote` gets it on `clouddeploy-prod` only. Rationale: Cloud Deploy requires release callers to act as every target's rendering account and rollout callers to act as the deploying account. Release creation renders for all targets and starts the dev rollout. Date: 2026-11-07.
- Decision: keep an explicitly staged build directory as pack's only context, refactored from `build-image.sh` into `scripts/ci/stage-build-context.sh`. Rationale: pack v0.40.10 filters files only through `project.toml` include and exclude lists and does not read `.dockerignore`; the existing staging also excludes credential files, rejects symlinks, and generates a clean `.npmrc`. Date: 2026-11-07.
- Decision: red evidence comes from importable stubs that return incorrect results, and from Terraform skeleton resources with placeholder values. Rationale: `docs/agents/TESTING.md` excludes import, setup, and syntax errors, so a missing module or undeclared resource does not prove an assertion detects the behavior. Date: 2026-11-07.
- Decision: mount a named `build-context` volume at `/build-context` in the staging and both pack steps, and stage into `/build-context/staged`. Rationale: the source checkout stays in `/workspace`, preserving the staging helper's outside-checkout guard while sharing the sanitized context between steps. Date: 2026-11-07.
- Decision: configure `RENDER`, `PREDEPLOY`, `DEPLOY`, and `VERIFY` explicitly for each target using its matching execution account. Rationale: the job-update hook needs the same environment-scoped permissions as deployment and verification. Date: 2026-11-07.
- Decision: provision a separate release-source staging bucket in delivery Terraform, grant the release account bucket-scoped Object Creator and the render execution accounts Object Viewer, and pass its URI explicitly to release creation. Rationale: uploading local release source requires storage permission independently of build logging and Cloud Deploy Releaser. Date: 2026-11-07.

## Outcomes & Retrospective

Plan authoring is complete; implementation and live migration have not started. Authoring and subsequent revisions changed only EP-12, EP-13, EP-14, and the plan index. The follow-up review fixes define shared build storage, predeploy execution identity, release-source upload permissions, and EP-12's snapshot-consistent assertions; live deployment acceptance remains pending.

## Context and Orientation

The current deployment path is split across `.github/workflows/deploy-dev.yml`, `.github/workflows/promote-prod.yml`, and helpers under `scripts/ci/`:

- `build-image.sh` stages a sanitized pnpm workspace and invokes Google Buildpacks through `pack` on a GitHub-hosted Docker daemon. `stage-manifest.mjs` supplies the exact Node and pnpm engine ranges required by Google's Node buildpack.
- `deploy.sh` updates Cloud Run by image digest, executes `station-refresh`, and obtains the API URL for `services/api/scripts/smoke.ts`.
- `promotion.sh` finds a successful GitHub dev run, downloads its `dev-images.json` artifact, and verifies that prod receives the same two digests.
- `terraform/ops` creates Artifact Registry, two GitHub WIF pools/providers, and `gha-deploy-dev`/`gha-deploy-prod`. Environment roots grant those accounts Cloud Run and smoke-signing permissions.
- `terraform/modules/environment/runtime.tf` owns the Cloud Run API service and refresh job. Terraform ignores image and client metadata changes while deployment changes only images.

Artifact Registry stores container images. A **digest** (`sha256:...`) identifies immutable image contents, while a full-commit tag is a mutable lookup name that this pipeline never overwrites. **Skaffold** is the renderer Cloud Deploy uses for Cloud Run manifests, deploy hooks, and verification containers. Cloud Deploy **deploy parameters** are key/value pairs substituted into rendered manifests after Skaffold rendering and exposed as environment variables to hook and verification containers. Target-level parameters come from Terraform; the release-level `REFRESH_JOB_IMAGE` parameter comes from release creation and therefore travels unchanged from dev to prod. A **predeploy hook** is a container Cloud Deploy runs as the first job of a rollout, before the deploy and verify jobs.

Cloud Deploy allows one Cloud Run service, job, or worker pool per target. Each target therefore deploys the `chidock-api` service, and the predeploy hook updates only the image of the Terraform-managed `station-refresh` job, the same image-only change `deploy.sh` makes today.

The new `terraform/delivery` root reads bootstrap, ops, `envs/dev`, and `envs/prod` remote state. It is applied after all four, so it can create ops-project pipeline/target/trigger resources from environment and ops outputs without making ops depend on environment state. Runtime values come from one environment-module structure used both by the Cloud Run Terraform resources and by exported deploy parameters. The delivery root holds Cloud Build's inline build definitions and the Skaffold configuration and API service YAML as HCL strings, then publishes those strings to GCS for release creation. There are no standalone Cloud Build, Skaffold, or Cloud Run YAML files in Git.

Relevant current decisions are TD-02 through TD-06 and TD-10 through TD-12 in `docs/TECHNICAL_DECISIONS.md`. EP-13 updates them to split PR checks from Google-managed deployment, adds the `delivery` state prefix, and retains manual Terraform applies, full-commit tags, digest promotion, and no prod approval gate. EP-05 through EP-08 contain historical implementation evidence; their unfinished deployment acceptance is completed here rather than repeated. EP-12 supplies the dev-only e2e package and its safe reporter; EP-13 is its only live runner.

## Plan of Work

1. **Add deployment verification with red-green tests.** Add `services/api/scripts/cloudDeployVerify.ts` and focused tests under `services/api/test/smoke/`. Export `runCloudDeployVerification(env, deps)` returning `Promise<number>` so tests can inject refresh, smoke, e2e, and sanitized writer dependencies. Require nonempty `CLOUD_RUN_PROJECT`, `CLOUD_RUN_LOCATION`, `FIREBASE_IOS_APP_ID`, and `SMOKE_SERVICE_ACCOUNT`; require exactly one comma-free `CLOUD_RUN_SERVICE_URLS` value and a `CLOUD_DEPLOY_TARGET` of `chidock-dev` or `chidock-prod`. Execute `projects/<project>/locations/<region>/jobs/station-refresh:run` with `@google-cloud/run` and await its long-running operation before calling the existing smoke entrypoint. Map Cloud Run values to `GCP_PROJECT_ID` and `API_URL`, force `SMOKE_EXPECT_APP_CHECK=true`, and retain the existing 600-second smoke snapshot limit.

   After smoke passes, only `chidock-dev` invokes `node e2e/node_modules/vitest/vitest.mjs run --config e2e/vitest.deployed.config.ts`. Derive `APP_VERSION` from `CLOUD_DEPLOY_RELEASE=chidock-<40-hex-sha>` and pass the EP-12 inputs in the child environment. `chidock-prod` never spawns e2e. Capture child output and forward only EP-12's safe PASS/FAIL reporter lines; discard assertion diffs, SDK errors, URLs, and all other output. Any e2e failure returns nonzero and fails dev verification. Move `google-auth-library` to API production dependencies and add production `tsx` and `@google-cloud/run`; keep the root development `tsx` for local workspace commands. Step 3's staged build context includes the adapter, smoke scripts, and EP-12's runtime files. Do not add a local/root e2e command or put `test:deployed` in `scripts/ci/check.sh`.

   Begin with an importable stub of `runCloudDeployVerification` that returns 0 without calling any dependency. Each focused test must first fail on an assertion against that stub, for example an expected refresh call that never happened, then pass after implementation.

2. **Define release configuration in Terraform.** In `terraform/delivery`, define the Skaffold configuration as an HCL object serialized with `yamlencode`, and the API service as an HCL heredoc string that preserves Cloud Deploy's `# from-param: ${NAME}` comments. Use Cloud Deploy's Cloud Run deployer with exactly one manifest, the `chidock-api` service, and image names `api` and `verify`. Match the Terraform runtime: public `chidock-api`, port 8080, concurrency 80, 30-second timeout, 0 minimum instances, 1 CPU/512 MiB, CPU throttling and startup boost, `/healthz` startup probe, and required App Check and maps environment. The `station-refresh` job stays fully defined in Terraform with its image ignored, as today. Do not put secret values in the configuration.

   The same Skaffold configuration defines one verification container using `verify`, whose command runs the Cloud Deploy adapter, and one custom action `update-refresh-job` using the pinned Cloud SDK image. The action rejects any `REFRESH_JOB_IMAGE` that is not a `refresh-job@sha256:<64-hex>` reference in the ops registry, then runs `gcloud run jobs update station-refresh --image="$REFRESH_JOB_IMAGE" --project="$GCP_PROJECT_ID" --region="$CLOUD_RUN_LOCATION" --quiet` and prints only the job name and digest. Rerunning it with the same digest has no further effect. Because the action lives in the rendered configuration stored with each release, a rollback to an earlier release reapplies that release's job digest.

   Create a private, uniform-access, public-access-prevented, versioned bucket `chidock-deploy-config-<ops-project-id>` in `us-central1`. Publish the two strings as `skaffold.yaml` and `api-service.yaml` with `text/yaml` content types. Grant only `cloudbuild-release` Object Viewer on this bucket. Release planning downloads both into `/workspace/deploy/`; release creation stores their contents in the Cloud Deploy release, so prod promotion never rereads or re-renders them. Object versions provide configuration recovery and audit history.

   Also create a private, uniform-access, public-access-prevented bucket `chidock-deploy-source-<ops-project-id>` in `us-central1` for the source archives uploaded by `gcloud deploy releases create`. Grant `cloudbuild-release` `roles/storage.objectCreator` on this bucket and grant both `clouddeploy-dev` and `clouddeploy-prod` `roles/storage.objectViewer` there so each target can render the uploaded configuration. Give `cloudbuild-promote` no access to this bucket. Use a unique `<release>/<build-id>/` staging prefix for each creation attempt, and retain source objects for existing releases. This bucket is separate from the read-only Terraform configuration bucket and from Terraform state.

3. **Implement Cloud Build release and promotion in Terraform.** In `terraform/delivery`, create `google_cloudbuild_trigger.chidock_main` and `google_cloudbuild_trigger.chidock_prod_tag` with complete inline `build` blocks, not `filename` or `git_file_source`. Define every step's image, arguments, environment, entrypoint, dependencies, and timeout in Terraform, plus `options { logging = "CLOUD_LOGGING_ONLY" }` and a 2400-second build timeout. Put pinned builder images, Skaffold version, registry prefix, pipeline name, region, and config/source-bucket names in typed locals and pass them through trigger substitutions. Use narrow helpers under `deploy/scripts/` only for idempotent control flow that an inline build template cannot express cleanly. Refactor the staging half of `build-image.sh` into `scripts/ci/stage-build-context.sh <destination>`, keeping its allowlist, `.env*` and `gha-creds-*.json` exclusions, symlink rejection, generated `.npmrc`, refusal to stage inside the checkout, and `stage-manifest.mjs` root manifest. Extend the allowlist with `services/api/scripts/**` and EP-12's `e2e/` runtime files (`package.json`, TypeScript configs, `vitest.deployed.config.ts`, `src/**`, and `test/deployed/**`), because the verify image runs them. Mount the same named `build-context` volume at `/build-context` in the Node staging step and both pack steps. The source checkout remains at `/workspace`. The Node step runs `scripts/ci/stage-build-context.sh /build-context/staged` once; both pack steps wait for it and build with `--path /build-context/staged`, differing only in `GOOGLE_ENTRYPOINT`. The volume outlives the staging container and lies outside the checkout; retain the helper's rejection of destinations inside `/workspace`. Pack reads only `project.toml` include and exclude lists, so the staged directory is the sole context boundary; do not add a `.dockerignore` or `project.toml` filter. Use pinned `node:24.22.2-slim`, Cloud SDK, `buildpacksio/pack:0.40.10`, and `gcr.io/buildpacks/builder:google-24` images; resolve and record their current digests before use. Build with `GOOGLE_NODEJS_VERSION=24.x.x`, `GOOGLE_NODE_RUN_SCRIPTS=build`, `CI=true`, `linux/amd64`, `--publish`, and the existing API/refresh entrypoints. Cloud Build supplies registry identity; no GitHub OIDC credentials or local ADC files enter the build.

   The release configuration performs five phases: `release.sh plan` checks the release and both image tags and writes `/workspace/release.env`; the staging step builds the context; two pack steps build only images marked missing; `release.sh finish` resolves both digests and creates or redeploys the release; and a shared rollout helper waits for verification. A new release is `chidock-<40-hex-sha>` and receives `--source=/workspace/deploy`, `--skaffold-file=/workspace/deploy/skaffold.yaml`, `--gcs-source-staging-dir=gs://chidock-deploy-source-<ops-project-id>/<release>/<build-id>/`, `--images=api=<api-digest-ref>,verify=<api-digest-ref>`, and `--deploy-parameters=REFRESH_JOB_IMAGE=<refresh-digest-ref>`. The source directory contains only the two downloaded release configuration files; never upload the checkout. Pass the source-bucket URI through a typed trigger substitution to `release.sh finish`; do not rely on the default Cloud Deploy staging bucket. `REFRESH_JOB_IMAGE` is set only at release level, never on a target or pipeline stage, because Cloud Deploy rejects a release when one parameter has different values at different levels. If the release already exists, do not build; redeploy it to dev with rollout ID `dev-<first-12-sha>-<first-8-build-id>`. If its images have been cleaned up, fail and require a new commit instead of rebuilding an existing release.

   The tag configuration validates the trigger's exact `vX.Y.Z` tag and 40-hex commit, requires the newest dev rollout for `chidock-<sha>` to be `SUCCEEDED`, then promotes that release explicitly to prod with rollout ID `prod-<first-12-sha>-<first-8-build-id>`. It never builds, pushes, resolves a mutable tag for deployment, or creates a new release. Both configurations wait for their target rollout to reach `SUCCEEDED`; any failed, cancelled, halted, or timed-out rollout fails the build.

   Shared rollout code treats `PENDING`, `IN_PROGRESS`, `CANCELLING`, and `HALTED` as active. Before creating a rollout, poll existing rollouts for that target every 15 seconds for at most 35 minutes. If a creation race still rejects the new rollout, fail with a retry message. A rerun after failure reuses the release and creates a new unique rollout. Keep the Cloud Build timeout at 40 minutes and use Cloud Logging only.

4. **Move ops identity to Terraform.** Replace the WIF/deployer portions of `terraform/ops` while retaining Artifact Registry and its cleanup policies. Enable `cloudbuild.googleapis.com`, `clouddeploy.googleapis.com`, and `secretmanager.googleapis.com`. Add the `chidock-github` Cloud Build second-generation connection, repository link for `https://github.com/jacob-rubin/chidock.git`, `cloudbuild-release` and `cloudbuild-promote` service accounts, and `clouddeploy-dev`/`clouddeploy-prod` execution accounts. Add the GitHub app installation ID and OAuth secret-version resource name inputs. The connection secret's value is never a Terraform input. Export repository, registry, and deployment-account values consumed by `terraform/delivery`.

   The release account gets Artifact Registry write and Logs Writer; the promotion account gets Artifact Registry read and Logs Writer. Neither gets Terraform state access. Grant Cloud Build's service agent Token Creator on both accounts and Secret Accessor on the connection secret. Grant Cloud Deploy's service agent Service Account User on each execution account. Grant `cloudbuild-release` Service Account User on both `clouddeploy-dev` and `clouddeploy-prod`, because release creation renders for every target and starts dev rollouts. Grant `cloudbuild-promote` Service Account User on `clouddeploy-prod` only, because it creates only prod rollouts. Use Cloud Logging-only builds so no broad default storage grant is needed for build logs. Release source upload is separate: delivery grants the release account bucket-scoped Object Creator on the explicit source bucket from step 2.

5. **Share environment runtime values and permissions.** In `terraform/modules/environment`, define one local runtime-values structure and use it for both Cloud Run resources and a new `cloud_deploy_parameters` output. Include `ENV`, `GCP_PROJECT_ID`, `API_SERVICE_ACCOUNT`, `API_MAX_INSTANCES`, `MAPS_PROVIDER`, `APPLE_MAPS_TEAM_ID`, `APPLE_MAPS_KEY_ID`, `APPLE_MAPS_KEY_SECRET`, `FIREBASE_IOS_APP_ID`, and `SMOKE_SERVICE_ACCOUNT`. Add assertions that every placeholder in the API service manifest and every target parameter the hook and verify containers read has a value, that no value exceeds Cloud Deploy's 512-character limit, and that the map never contains `REFRESH_JOB_IMAGE`. Rename `deployer_service_account_email` to `cloud_deploy_execution_service_account_email`, sourced from the matching ops execution account. Grant that account `roles/run.developer` in only its environment, Service Account User on only API/refresh runtime accounts, Token Creator on only that environment's `appcheck-smoke`, Artifact Registry read, `roles/clouddeploy.jobRunner` and Logs Writer in ops. Grant `roles/datastore.viewer` to `clouddeploy-dev` only for EP-12's read-only snapshot assertions; prod receives no e2e data grant. Preserve runtime least privilege and image-only ignore rules.

6. **Add the delivery root as the pipeline/build control plane.** Create the usual backend, providers, variables, outputs, examples, and tests under `terraform/delivery`. Its state prefix is `delivery` and its provider project is ops. Read the four remote states. Add `cloud_build_triggers_enabled`, default `false`, and create triggers `chidock-main` on `^main$` and `chidock-prod-tag` on `^v[0-9]+[.][0-9]+[.][0-9]+$`, using the inline build definitions from step 3 and ops repository/account outputs. Emit build status to GitHub.

   Create `google_clouddeploy_delivery_pipeline.chidock` with ordered dev/prod stages, each using the standard strategy with `predeploy { actions = ["update-refresh-job"] }` and `verify = true`, and `google_clouddeploy_target` resources `chidock-dev` and `chidock-prod`. Each target points to its environment's Cloud Run location, uses the environment's deploy parameters, and has one explicit execution configuration with `usages = ["RENDER", "PREDEPLOY", "DEPLOY", "VERIFY"]`, its matching execution account, and a 3600-second timeout. Do not let the predeploy hook fall back to a default account; it must use the environment-scoped job-update permissions from step 5. Grant `cloudbuild-release` and `cloudbuild-promote` their pipeline-scoped Cloud Deploy release access here, after the pipeline exists. Create both buckets from step 2, the configuration objects, and their bucket-scoped IAM here as well. Output pipeline, target, trigger, config-bucket, and source-bucket names for runbooks and tests.

7. **Remove superseded machinery and update documents.** Delete `deploy-dev.yml`, `promote-prod.yml`, `promotion.sh`, `deploy.sh`, `require-vars.sh`, and their dedicated harnesses. Replace `build-image.sh` with `stage-build-context.sh`, and adapt `test-buildpacks.sh` into `test-build-context.sh` with the same sentinel, symlink, and cleanup cases plus the new allowlist entries. Remove `workflow_call` from `ci.yml`; retain PR checks and add the new focused harnesses to `scripts/ci/check.sh`. Remove WIF variables/outputs and obsolete GitHub setup from Terraform documentation. Update `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/TECHNICAL_DECISIONS.md`, `docs/agents/GUARDRAILS.md`, and `terraform/README.md` for `deploy/scripts/`, inline Cloud Build resources in `terraform/delivery`, the configuration bucket, GitHub App authorization, Cloud Deploy rollback, and the API/refresh boundary. Do not change application API routes or the refresh schedule.

8. **Validate, cut over, and finish historical plans.** Run every local check before requesting commit approval, without invoking `test:deployed`. Complete the human steps below with triggers initially disabled. After successful live dev/prod acceptance, update EP-05 through EP-08 and EP-12 Outcomes to identify which remaining items EP-13 superseded and completed, then mark those rows and EP-13 done. Update EP-14 to consume Cloud Deploy's dev e2e gate rather than a local e2e command. Do not mark historical plans done from static review alone.

## Concrete Steps

All agent commands run from the repository root. Do not run anything in the Human steps block.

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-13-cloud-build-deploy

# Red: importable stubs return incorrect results; record only assertion failures.
pnpm --filter @chidock/api exec vitest run test/smoke/cloudDeployVerify.test.ts
pnpm --filter @chidock/e2e run test
# Red: skeleton Terraform resources carry placeholder values; record only failed assertions.
terraform -chdir=terraform/delivery test
terraform -chdir=terraform/ops test
terraform -chdir=terraform/modules/environment test
bash scripts/ci/test-cloud-release.sh
bash scripts/ci/test-build-context.sh

# Implement the adapter and move/add production verification dependencies.
pnpm --filter @chidock/api remove google-auth-library
pnpm --filter @chidock/api add @google-cloud/run@^3 google-auth-library@^11 tsx@^4
pnpm --filter @chidock/api exec vitest run test/smoke/cloudDeployVerify.test.ts
pnpm --filter @chidock/e2e run test   # helper unit tests only; never test:deployed locally

# Implement deployment configuration, helpers, manifests, and Terraform; then rerun focused tests.
bash scripts/ci/test-cloud-release.sh
bash scripts/ci/test-build-context.sh
terraform -chdir=terraform/ops test
terraform -chdir=terraform/modules/environment test
terraform -chdir=terraform/delivery test
python3 terraform/envs/tests/test_roots.py

# Final credential-free validation.
bash scripts/ci/check.sh
pnpm build
python3 terraform/envs/tests/test_roots.py
sh scripts/ci/terraform-check.sh
bash -n deploy/scripts/*.sh
actionlint .github/workflows/ci.yml
git diff --check
```

Record exact installed package and builder/Skaffold versions in Artifacts and Notes. Use the newest Cloud Deploy-supported Skaffold release and pin it in a typed delivery local passed to release creation. Validate the Terraform-emitted Skaffold/YAML strings through mocked delivery tests and a `skaffold diagnose` step before release creation. Do not read Terraform state from Cloud Build or claim that HCL review proves rendering compatibility.

### Human steps

These commands create or change cloud resources or require cloud credentials. A person runs them; the implementing agent must not. Run from the repository root. Placeholders in angle brackets come from Terraform outputs, never from logged secrets.

1. Before merging, use the ops-project Cloud Build console to create the second-generation `chidock-github` connection in `us-central1`, authorize the Cloud Build GitHub App, and grant it access only to `jacob-rubin/chidock`. Describe the completed connection and copy only its app installation ID and OAuth secret-version resource name into ignored `terraform/ops/terraform.tfvars`. Leave delivery's `cloud_build_triggers_enabled` at its default `false`.

2. Record the current API and refresh-job image digests in both environments for first-release rollback. Use read-only `gcloud run services describe chidock-api` and `gcloud run jobs describe station-refresh`, with the environment project and `us-central1`, formatting only the image field. Do not record request URLs or runtime data.

3. After the EP-13 merge, import the existing connection, then apply in order. The old deployment workflows are already absent on `main`, and new triggers remain disabled during these applies:

   ```sh
   terraform -chdir=terraform/ops import google_cloudbuildv2_connection.github \
     projects/<ops-project-id>/locations/us-central1/connections/chidock-github
   terraform -chdir=terraform/ops apply
   terraform -chdir=terraform/envs/dev apply
   terraform -chdir=terraform/envs/prod apply
   terraform -chdir=terraform/delivery init
   terraform -chdir=terraform/delivery apply
   ```

4. Set `cloud_build_triggers_enabled = true` in ignored delivery tfvars and reapply delivery. Run `gcloud builds triggers run chidock-main --branch=main --region=us-central1 --project=<ops-project-id>` and watch the resulting build. Confirm the release is `chidock-<merged-sha>`, its predeploy job set `station-refresh` to the release's `REFRESH_JOB_IMAGE` digest, its dev rollout is `SUCCEEDED`, refresh completed, all authenticated smoke checks passed, and EP-12's D1–D8 scenarios passed in the dev verification logs. Confirm the same release's prod verification configuration contains no e2e invocation. Run `terraform/scripts/verify-env.sh dev` and require a no-change `terraform -chdir=terraform/envs/dev plan`.

5. Test rerun behavior by rerunning the same main trigger. Require the same release and image digests, a new unique dev rollout, no image overwrite, and successful verification. Before tagging, create or identify a release with an unsuccessful dev rollout and confirm the promotion helper rejects it without creating a prod rollout; use a credential-free harness for this negative case rather than intentionally damaging live dev.

6. Tag the exact successfully verified commit with the next unused `vX.Y.Z` tag and push it. Watch `chidock-prod-tag`, require a `SUCCEEDED` prod rollout with passing refresh and authenticated smoke but no e2e process or Firestore e2e reads, and compare the prod API digest and `station-refresh` digest with the release's `api` image and `REFRESH_JOB_IMAGE` parameter. Run `terraform/scripts/verify-env.sh prod` and require no-change plans for every root.

7. Remove obsolete GitHub Actions deployment variables after both environments pass. Record build/rollout IDs, commit SHA, both digests, config-bucket object generations, Skaffold/builder versions, verification output, negative-case evidence, and no-change results in Artifacts and Notes. Only then update EP-05 through EP-08, EP-12, and EP-13 statuses.

## Validation and Acceptance

Every behavior change needs an observed focused failure before implementation and a passing result afterward. Documentation-only edits do not need artificial red tests.

1. **Verification adapter:** tests first fail on assertions against the importable stub, which returns 0 without calling refresh, smoke, or e2e; an import or module-resolution error does not count. Final cases cover missing variables, multiple or empty service URLs, refresh-before-smoke order, refresh failure preventing smoke, smoke failure preventing e2e, forced App Check, dev e2e invocation after smoke, e2e failure failing dev, prod never invoking e2e, malformed release SHA, and sanitized output. The existing smoke tests plus the new cases pass. EP-12's helper unit tests run normally; `test:deployed` never runs locally.
2. **Release/promotion:** the harness first fails on assertions against stub helpers that exit 0 and record no planned actions; a missing-file error does not count. It then proves missing/present image planning, `REFRESH_JOB_IMAGE` passed only as a release parameter, no overwrite on reruns, digest-reference validation, existing-release redeploy, missing cleaned-up images, unsuccessful dev rejection, malformed tag/SHA rejection, unique rollout IDs, active-rollout waiting, terminal failure propagation, and authorization errors before mutation. Capture release-create arguments and require the explicit source-bucket URI with a unique release/build prefix, `/workspace/deploy` as the only source directory, and the downloaded Skaffold file. Reject a missing staging URI before invoking release creation. Prod tests assert no build or push command occurs.
3. **Terraform:** begin with skeleton resources whose values are placeholders, so each new test fails on an assertion; an undeclared-resource or validation error does not count. Tests then pass for ops APIs, connection/repository, delivery triggers and every inline build step, exact branch/tag filters, disabled default, service-account isolation, build-caller Service Account User bindings (release on both execution accounts, promote on prod only), pipeline order, predeploy action and verification, all four execution usages (`RENDER`, `PREDEPLOY`, `DEPLOY`, `VERIFY`) on each target with its matching execution account, target parameters, config bucket protections/object contents/IAM, source bucket protections and scoped IAM (release Object Creator, both render accounts Object Viewer, no promote-account grant), remote-state wiring, runtime manifest parameter agreement, and preservation of runtime IAM. Assert that neither trigger uses `filename` or `git_file_source`, that the source-bucket substitution reaches release creation, and that staging and both pack steps mount `build-context` at `/build-context`, use `/build-context/staged`, and order pack after staging. All four existing root suites plus delivery validate without real tfvars.
4. **Manifests and builds:** the API service is the only manifest and its placeholders cover all runtime values; Terraform object contents and `skaffold diagnose` produce the expected service settings, `api`/`verify` aliases, verify container, and `update-refresh-job` action. The staged context contains the allowlisted files, including `services/api/scripts/**` and EP-12's runtime files, and no excluded sentinel files. The context harness stages successfully into an external temporary directory, rejects a destination inside the checkout, and preserves symlink rejection; mocked inline-build checks verify the shared volume and matching `--path` in both pack steps. Cloud Build produces both amd64 images with Node 24, working compiled `@chidock/shared`, non-root users, correct entrypoints, and the API's full commit SHA. The API image successfully runs the verification adapter. Promotion uses the configuration stored in the release, not newer bucket objects.
5. **Repository checks:** `bash scripts/ci/check.sh`, `pnpm build`, all Terraform tests, `sh scripts/ci/terraform-check.sh`, shell syntax, actionlint, and `git diff --check` pass. The only remaining GitHub workflow is `ci.yml`, with no cloud identity permission. No legacy WIF, dev-manifest, or promotion-helper references remain in active documentation.
6. **Live acceptance:** dev executes refresh, authenticated smoke, and all EP-12 deployed scenarios; prod executes only refresh and authenticated smoke. Prod runs exactly the digests that passed dev; a rerun reuses them; an e2e or other dev-verification failure cannot promote; all post-rollout Terraform plans report no changes. Static/local checks do not substitute for this evidence.

## Idempotence and Recovery

Local tests and Terraform validation are repeatable. Terraform applies use the documented order and normal state locking; import the GitHub connection once, then let `terraform apply` manage it. Never import it a second time or put its OAuth token in configuration.

Cloud Build source checkouts, the shared build-context volume, and release planning are disposable. Release-source objects are retained for existing releases. Failed creation attempts use a fresh build-ID prefix on retry, so the release account never needs overwrite or delete permission. If a new release fails after one image is pushed, a rerun reuses that tag and builds only the other. The predeploy action is idempotent: if it fails, the API is unchanged and a retry reapplies the same digest; if the API deploy fails after it succeeds, the job already runs the new image until a retry or rollback reapplies a digest. If release creation succeeds but rollout/verification fails, a rerun redeploys the same release with a fresh rollout ID. If prod promotion fails before creating a rollout, rerun the tag trigger; if it fails afterward, rerun to create another prod rollout from the same release. Missing images for an existing release require a new commit because rebuilding could change the tested digest.

A failed verification can leave the API or job updated; Cloud Deploy does not make the pair atomic and does not automatically roll back. After at least one successful Cloud Deploy release, use `gcloud deploy targets rollback <dev-or-prod-target> --delivery-pipeline=chidock --region=us-central1 --project=<ops-project-id> --release=<known-good-release>` as a human recovery command and then verify the environment. During the first migration, roll back to the recorded pre-migration API and job digests using the existing Cloud Run runbook. Disable both triggers through delivery Terraform to stop new deployments. Restore a previous config-object version only when creating a new release; existing releases retain their original configuration. Do not move release tags or overwrite commit image tags.

## Artifacts and Notes

Release and promotion references:

```text
release = chidock-<40-hex-commit>
api image (alias api) = <region>-docker.pkg.dev/<ops-project>/chidock/api@sha256:<64-hex>
verify image (alias verify) = the same API digest reference
REFRESH_JOB_IMAGE (release parameter) = <region>-docker.pkg.dev/<ops-project>/chidock/refresh-job@sha256:<64-hex>
rerun dev rollout = dev-<first-12-commit>-<first-8-build-id>
prod rollout = prod-<first-12-commit>-<first-8-build-id>
release configuration = gs://chidock-deploy-config-<ops-project-id>/{skaffold.yaml,api-service.yaml}
release source staging = gs://chidock-deploy-source-<ops-project-id>/<release>/<build-id>/
build context = /build-context/staged (named volume build-context, outside /workspace)
```

Cloud Deploy provides verification with `CLOUD_RUN_PROJECT`, `CLOUD_RUN_LOCATION`, `CLOUD_RUN_SERVICE_URLS`, `CLOUD_DEPLOY_TARGET`, and `CLOUD_DEPLOY_RELEASE`. Terraform target parameters supply `FIREBASE_IOS_APP_ID` and `SMOKE_SERVICE_ACCOUNT` to the same container. The adapter combines these with the existing smoke configuration; it does not read Terraform state. Only `chidock-dev` then invokes EP-12 with the additional derived `APP_VERSION`.

Implementation references:

- [Cloud Build GitHub App repository connections](https://docs.cloud.google.com/build/docs/automating-builds/github/connect-repo-github)
- [Cloud Build shared volumes](https://docs.cloud.google.com/build/docs/configuring-builds/pass-data-between-steps)
- [Cloud Deploy execution configurations](https://docs.cloud.google.com/deploy/docs/config-files#executionconfigs)
- [Cloud Deploy release creation and source staging](https://docs.cloud.google.com/sdk/gcloud/reference/deploy/releases/create)
- [Cloud Storage IAM roles](https://docs.cloud.google.com/iam/docs/roles-permissions/storage)
- [Cloud Build user-managed service accounts](https://docs.cloud.google.com/build/docs/securing-builds/configure-user-specified-service-accounts)
- [Google Node.js Buildpacks](https://docs.cloud.google.com/docs/buildpacks/nodejs)
- [Cloud Deploy Cloud Run targets](https://docs.cloud.google.com/deploy/docs/run-targets)
- [Cloud Deploy parameters](https://docs.cloud.google.com/deploy/docs/parameters)
- [Cloud Deploy verification](https://docs.cloud.google.com/deploy/docs/verify-deployment)
- [Cloud Deploy deploy hooks](https://docs.cloud.google.com/deploy/docs/hooks)
- [Cloud Deploy service accounts and caller permissions](https://docs.cloud.google.com/deploy/docs/cloud-deploy-service-account)
- [Cloud Native Buildpacks project descriptor](https://buildpacks.io/docs/reference/config/project-descriptor/)
- [Cloud Deploy release promotion](https://docs.cloud.google.com/deploy/docs/promote-release)
- [Cloud Deploy rollback](https://docs.cloud.google.com/deploy/docs/roll-back)

Authoring validation on 2026-11-07: the twelve required sections matched the template order, local Markdown links resolved, shell blocks parsed after placeholder substitution, and `git diff --check` passed. No behavioral test was required for these documentation-only revisions. An optional Prettier check could not run because dependencies were absent and the sandbox blocked registry downloads; its retrying process exited.

Follow-up review-fix validation on 2026-11-07: a Python standard-library check confirmed the twelve required sections in order and balanced code fences in both revised plans. `bash -n` passed for all three shell blocks across EP-12 and EP-13 after placeholder substitution; commands were parsed only. `git diff --check` passed. The Cloud Build workspace/volume, Cloud Deploy execution-usage, release-source staging, and Storage role contracts were checked against the linked Google documentation. These edits change plans only, so the documentation-only exception in `docs/agents/TESTING.md` applies; no application tests, Terraform execution, deployed e2e, or cloud operations were run.

During implementation, record observed red/green output, exact package versions, pinned image/Skaffold digests, and any local-tool limitations here. During human cutover, record the evidence listed in the acceptance section. Never include tokens, OAuth secret contents, coordinates, search queries, destinations, full request URLs, or raw smoke SDK errors.

## Interfaces and Dependencies

- **Earlier plans:** consumes merged EP-05 Buildpacks/smoke code, EP-06 ops/registry, EP-07 environments/runtime, EP-08 verification/runbooks, and EP-12's dev-only e2e package. The owner explicitly permits EP-13 to supersede their incomplete rollout/live acceptance steps while their statuses remain `in progress`.
- **Terraform control plane:** `terraform/delivery` contains both complete inline Cloud Build trigger definitions, all build steps and substitutions, pipeline/targets, explicit `RENDER`/`PREDEPLOY`/`DEPLOY`/`VERIFY` execution settings, config and release-source buckets, and the Skaffold and API service YAML strings published as objects. No standalone Cloud Build, Skaffold, or Cloud Run YAML files exist in Git.
- **Build helpers:** `scripts/ci/stage-build-context.sh <destination>` with `scripts/ci/stage-manifest.mjs`, plus idempotent control flow under `deploy/scripts/`; the legacy build/deploy/promotion helpers are removed. Cloud Build staging and pack steps share the `build-context` volume at `/build-context`, with the sanitized context at `/build-context/staged`.
- **Release contract:** pipeline `chidock`; targets `chidock-dev` and `chidock-prod`, each deploying only `chidock-api`; release `chidock-<full-sha>`; image aliases `api` and `verify`; release-level deploy parameter `REFRESH_JOB_IMAGE` applied to `station-refresh` by predeploy action `update-refresh-job`; full-commit registry tags and digest-only deployment.
- **Trigger contract:** `chidock-main` on `^main$`, `chidock-prod-tag` on `^v[0-9]+[.][0-9]+[.][0-9]+$`; both are Terraform-managed in delivery and disabled by delivery's `cloud_build_triggers_enabled = false` until cutover.
- **Verification interface:** `runCloudDeployVerification(env, deps): Promise<number>`; input variables `CLOUD_RUN_PROJECT`, `CLOUD_RUN_LOCATION`, `CLOUD_RUN_SERVICE_URLS`, `CLOUD_DEPLOY_TARGET`, `CLOUD_DEPLOY_RELEASE`, `FIREBASE_IOS_APP_ID`, and `SMOKE_SERVICE_ACCOUNT`. It executes `station-refresh`, then smoke in both environments, then EP-12's `test:deployed` only for `chidock-dev`. Any dev e2e failure blocks prod promotion through the unsuccessful dev rollout.
- **Terraform:** `terraform/delivery` uses prefix `delivery` and reads bootstrap, ops, dev, and prod. Environment output `cloud_deploy_parameters` is a string map containing the keys listed in Plan of Work. Environment input `cloud_deploy_execution_service_account_email` replaces the old deployer input. The config bucket is `chidock-deploy-config-<ops-project-id>`, versioned and private, with objects readable only by `cloudbuild-release` for new release creation. The separate private source bucket is `chidock-deploy-source-<ops-project-id>`; the release account has bucket-scoped Object Creator, both render execution accounts have Object Viewer, and promotion has no grant. Release creation always passes `--gcs-source-staging-dir` with a unique release/build prefix.
- **Service accounts:** `cloudbuild-release`, `cloudbuild-promote`, `clouddeploy-dev`, and `clouddeploy-prod` in ops; runtime accounts remain unchanged. `cloudbuild-release` can act as both execution accounts and `cloudbuild-promote` as `clouddeploy-prod` only. No deployment identity receives Terraform state access or an exported private key.
- **Dependencies:** API production dependencies include `@google-cloud/run@^3`, `google-auth-library@^11`, and `tsx@^4`; EP-12's production image dependencies include `@google-cloud/firestore@^9`, `vitest@^5`, and `vite@^8`. Record exact installed versions. Node remains 24 and the Google builder/pack pins remain explicit.
- **Unchanged interfaces:** application HTTP routes, Firestore ownership, scheduler cadence, App Check enforcement, runtime settings, and authenticated smoke behavior remain unchanged except for the added Cloud Deploy adapter. No local/root e2e command is added, and prod has no e2e invocation or e2e Firestore permission.
