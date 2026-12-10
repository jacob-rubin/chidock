# EP-15: GitHub Actions delivery

- **Depends on:** EP-13's merged implementation and EP-14 (done). EP-13 is still `in progress` because its live cutover never finished; this plan supersedes that remaining work (see Decision Log).
- **Branch:** `codex/ep-15-github-actions-delivery`
- **Owns:** `.github/workflows/**`, `scripts/ci/**`, `deploy/**` (deleted), `services/api/scripts/**`, `services/api/test/smoke/**`, `services/api/package.json`, `terraform/ops/**`, `terraform/modules/artifact-registry/**`, `terraform/modules/workload-identity/**` (new), `terraform/modules/cloud-build/**`, `terraform/modules/cloud-deploy/**`, and `terraform/modules/storage/**` (all three deleted), `terraform/dev/**`, `terraform/prod/**`, `terraform/tests/**`, `terraform/README.md`, `docs/runbooks/apple-maps.md`, and the Outcomes and status of the EP-05, EP-08, and EP-13 plan files
- **May also edit:** `terraform/modules/environment/**` (replace the Cloud Deploy target, execution-account grants, and deploy parameters with deployer grants); `terraform/modules/cloud-run/**` (the `lifecycle.ignore_changes` lists only, and only for a field proven to drift); `e2e/**` (comments and configuration that name Cloud Deploy as the runner); the delivery sections of `AGENTS.md`, `docs/agents/GUARDRAILS.md`, `docs/agents/TESTING.md`, `docs/ARCHITECTURE.md`, and `docs/TECHNICAL_DECISIONS.md`. EP-16 owns these paths afterwards. The shared `pnpm-lock.yaml` changes only through pnpm commands.
- **Human steps:** Yes (GitHub numeric IDs, environments, and variables; Terraform applies; disabling the Cloud Build triggers; the first dev and prod runs; release tags; deleting retired buckets, the Cloud Deploy pipeline and targets, and the Cloud Build GitHub token and app)

## Purpose / Big Picture

Move image builds, dev deployment, dev verification, and prod promotion from Cloud Build and Cloud Deploy to GitHub Actions. After this plan, a merge to `main` runs one GitHub Actions workflow that builds the API and refresh-job images with Google Cloud Buildpacks, pushes them to Artifact Registry in the ops project, deploys them to dev by digest, runs the refresh job, smoke-tests the new API revision, runs the dev-only end-to-end suite, and only then marks the images verified. Pushing a `vX.Y.Z` tag runs a second workflow that promotes the exact digests that passed dev to prod, with no rebuild, deploying a no-traffic candidate revision that must pass refresh and smoke before traffic moves.

GitHub Actions signs in to Google Cloud with Workload Identity Federation (WIF): GitHub issues each job a short-lived OpenID Connect (OIDC) token, and Google exchanges it for credentials of a deployer service account only when the token comes from this repository, the right workflow, and the right ref. No service-account key exists anywhere. Terraform stays manually applied and authoritative for every Cloud Run setting except images.

You can see it working when a merge produces a green `deploy-dev` run whose log shows the build, `PASS` lines for smoke and every end-to-end scenario, and the `verified-<sha>` tags; when a tag produces a green `promote-prod` run whose prod digests equal the `verified-<sha>` digests that dev tagged; and when `terraform plan` reports no changes in every root afterwards. Once prod has deployed through the new path, the Cloud Build triggers, GitHub connection, Cloud Deploy pipeline and targets, release buckets, their service accounts and IAM, and the `deploy/` folder are gone.

## Progress

- [x] (2026-12-06 16:00Z) Authored this plan and registered it in the plan index. Authoring created no cloud resource and ran no workflow.
- [x] (2026-12-08 01:05Z) Confirmed EP-14 is `done` and EP-13's implementation is on `main` (`origin/main` at `4a499ec`, which also merged this plan); created `codex/ep-15-github-actions-delivery` from it.
- [x] (2026-12-08 01:10Z) Recorded the local tool limits: `pack` is not installed, so no real image build ran locally; Docker Desktop is installed but unused. Terraform provider downloads, `pnpm install`, the Firestore emulator's ports, and read-only `gh` calls ran with approved sandbox escalation.
- [x] (2026-12-08 01:20Z) Milestone 1: added `scripts/ci/pack.sh` and `test-pack.sh`, and removed the verification files from `stage-build-context.sh` (red then green; see Artifacts).
- [x] (2026-12-08 01:30Z) Milestone 1: restored `promotion.sh`, `deploy.sh`, `require-vars.sh`, and their harnesses from `0304888^` (green baseline), then added the deploy-job check, the four `deploy.sh` subcommands, and `run-deployed-e2e.sh`, each red then green.
- [x] (2026-12-08 01:40Z) Milestone 1: added `deploy-dev.yml` and `promote-prod.yml` and `workflow_call` in `ci.yml`; `services/api/test/smoke/workflows.test.ts` went red against EP-05's restored workflows, then green; actionlint passes.
- [x] (2026-12-08 01:55Z) Milestone 1: added the `workload-identity` module, deployers and pools in `terraform/ops/deployers.tf`, deployer grants in the environment module and both roots, and the new Artifact Registry cleanup policies, each red then green in `terraform test` and `terraform/tests/test_roots.py`.
- [x] (2026-12-08 02:05Z) Milestone 1: added "GitHub Actions delivery" (cutover, rollback, troubleshooting) to `terraform/README.md` and ran every credential-free check (see Artifacts).
- [x] (2026-12-08 02:11Z) Milestone 1: opened the Milestone 1 pull request, https://github.com/jacob-rubin/chidock/pull/38.
- [x] (2026-12-08 02:26Z) Milestone 1 simplification at the owner's request: replaced the image manifest with `verified-<sha>` tags, moved the build, push, deploy, and traffic commands into the workflows, deleted `pack.sh`, `deploy.sh`, `promotion.sh`, `require-vars.sh`, their harnesses, and the workflow parse test, and moved the end-to-end filter checks into `test-deployed-e2e.sh` (see Decision Log and Artifacts).
- [x] (2026-12-09 03:17Z) At the owner's request, `deploy-dev` deploys the API with traffic and tests the live URL; `promote-prod` keeps the no-traffic candidate.
- [x] (2026-12-09 03:22Z) At the owner's request, removed the up-front GitHub variable checks from both workflows.
- [x] (2026-12-09 03:27Z) At the owner's request, replaced the inline `pack` download with `buildpacks/github-actions/setup-pack@v6.2.5`.
- [x] (2026-12-09 03:32Z) At the owner's request, `deploy-dev` authenticates before the build and publishes the images with `pack build --publish`.
- [x] (2026-12-09 03:38Z) At the owner's request, simplified `deploy-dev.yml` to 99 lines (see Decision Log).
- [x] (2026-12-09 03:40Z) At the owner's request, replaced the build-context staging script with a root `project.toml` and `engines.pnpm`.
- [x] (2026-12-09 03:48Z) At the owner's request, simplified `promote-prod.yml` to 80 lines (see Decision Log).
- [ ] (Human) Milestone 1 cutover: GitHub environments and variables, numeric IDs, disable the Cloud Build triggers, merge, apply, rerun `deploy-dev`, tag, and verify prod.
- [ ] Milestone 2: remove Cloud Build, Cloud Deploy, `deploy/`, their scripts, tests, IAM, and the GitHub token secret, using `removed` blocks where Terraform must not destroy; update the documents; open the Milestone 2 pull request.
- [ ] (Human) Milestone 2: apply, delete the retired pipeline, targets, buckets, GitHub token, and GitHub App installation; confirm no-change plans.
- [ ] Record live evidence, mark EP-13 superseded in its Outcomes, and set this plan's status.

## Surprises & Discoveries

- `origin/main` already contained this plan when implementation started: PR #37 merged `codex/docs-ep-15-16-plans` while the local checkout was one commit behind. Evidence: `git log 1309fc4..origin/main` listed `4a499ec Merge pull request #37`.
- The GitHub jobs API reports no environment for a job, so "the run used the `development` environment's deploy job" cannot be read directly. A skipped job still leaves a run `success`, so the check requires the run's latest-attempt job named `deploy-dev` to have concluded `success`; the WIF condition then guarantees that job authenticated in `development`.
- The repository is private (`gh repo view` reports `PRIVATE`) and has no environments yet (`gh api .../environments` returns `[]`). The account plan could not be read with the local token (`gh api user --jq .plan.name` printed nothing), so human step 1 still has to confirm that environments with deployment-branch rules work here.
- The EP-05 prefixed Actions variables (`GCP_DEV_*`, `GCP_PROD_*`, `FIREBASE_*_IOS_APP_ID`) and `GCP_REGION`/`AR_REPO` still exist; EP-13's cleanup step never ran. Human step 3 now sets the new names and deletes the prefixed ones.
- `terraform/tests/test_state_moves.py` failed once the environment module gained a required `deployer_service_account_email` input (`No value for required variable`); its "current" run now sets it. The old `google_project_iam_member.environment["deployer_run"]` still plans as a retired delete, because `moved.tf` has no block for it.
- The plan's human step 1 had `+` where its `gh api --method PUT` lines needed a `\` line continuation; fixed below and in `terraform/README.md`.
- First cutover run (2026-12-10, run 48668981288): the run the merge started failed at `google-github-actions/auth` because the variables were not set yet, as expected. After the rerun, sign-in through `gh-deploy-dev` succeeded, but the build failed with `ERROR: could not parse reference: gcr.io/buildpacks/builder:google-24@main`: the merged `deploy-dev.yml` had `BUILDER` ending in `@main` instead of the pinned digest. The same log showed `CLOUDSDK_CORE_PROJECT: chidock-ops-ef32`: without `project_id`, the auth action sets the default project from the service account's (ops) project and overrides the job's env, so every `gcloud run` command would have targeted ops. Fixed in both workflows by restoring the digest and passing `project_id` to the auth action. Nothing was built or deployed by either failed run.
- Second cutover run (2026-12-10, run 48670568489): with the builder and project fixed, the build reached `pnpm install` inside the builder and failed with `EACCES` while creating `/workspace/packages/shared/node_modules`. pack's `include` list adds only the matching files to the app tar, not their parent folders, so the folders are created owned by root and the build user cannot write into them. `project.toml` now uses an `exclude` list, which keeps every folder entry. Nothing was published or deployed.
- Third cutover run (2026-12-10, run 48672089102): the build, push, and API deploy succeeded, but `station-refresh` failed with `[ERR_PNPM_NO_SCRIPT_OR_SERVER] Missing script start or file server.js`. The refresh-job build passed `GOOGLE_ENTRYPO INT=...` (a stray space), so the buildpack ignored it and fell back to `pnpm start`. The dev job was rolled back by hand to its previous image (`refresh-job@sha256:04436e04...`), and the typo was fixed. Dev kept serving the new API revision, and no `verified-<sha>` tag was added.

## Decision Log

- Decision: number this plan EP-15 and run it before EP-16 (Cloud SQL). Rationale: the owner recommended this order so the database plan wires into one pipeline. The owner later chose to apply the database schema by hand, so EP-16 adds no migration step; the order still holds because EP-16 rewrites the dev end-to-end suite and the deployer's database access, and doing that once against GitHub Actions avoids wiring it into Cloud Deploy's verify container first. Confirmed. Date: 2026-12-06.
- Decision: start while EP-13 is `in progress`, and treat its unfinished live cutover as superseded. Rationale: the owner asked to replace Cloud Build and Cloud Deploy; finishing EP-13's acceptance first would prove a pipeline that is about to be deleted. EP-13's Outcomes record the supersession when this plan finishes. Date: 2026-12-06.
- Decision: deliver in two milestones, each its own pull request from this plan's branch restarted from `main`. Milestone 1 adds the GitHub Actions path and keeps Cloud Build and Cloud Deploy in place; Milestone 2 removes them after a prod deployment succeeds through GitHub Actions. Rationale: owner requirement that removal waits for one successful prod deployment, and the old path stays available for rollback until then. Date: 2026-12-06.
- (Superseded on 2026-12-08 by the owner's simplification below.) Decision: reuse EP-05's design and code from `0304888^` where it still fits: the workflow shapes, `promotion.sh` (tag validation, dev-run lookup, manifest, digest checks), `require-vars.sh`, the WIF attribute conditions on numeric repository and owner IDs, and separate dev and prod pools. Replace EP-05's `build-image.sh` with the existing `stage-build-context.sh` plus a `scripts/ci/pack.sh` moved from `deploy/scripts/pack.sh`. Rationale: the code was reviewed and tested; staging already moved into its own script in EP-13. Date: 2026-12-06.
- Decision: new identity names: pools `gh-deploy-dev` and `gh-deploy-prod`, each with provider `github`, and deployer accounts `github-deploy-dev` and `github-deploy-prod` in ops. Rationale: deleted pool IDs stay reserved for 30 days, and new account names avoid stale bindings that still name the deleted `gha-deploy-*` accounts. Separate pools keep a dev token from ever matching the prod account's binding. Date: 2026-12-06.
- Decision: the dev job runs in a GitHub environment `development` limited to `main`, and the prod job in `production` limited to tags matching `v*`. The WIF conditions require the matching `assertion.environment` as well as the ref, event, workflow path, and numeric IDs. Environment-scoped variables replace the prefixed `GCP_DEV_*`/`GCP_PROD_*` repository variables. Rationale: owner requirement for prod; the same structure for dev keeps the workflows symmetric. If the GitHub plan cannot use environments on this private repository (see Interfaces), drop the environment clause and use repository variables, keeping the ref and workflow conditions. Date: 2026-12-06.
- (Superseded on 2026-12-08 by the owner's simplification below.) Decision: prove that a tag's digests passed dev the way EP-05 did. A successful `deploy-dev` run uploads `dev-images-<sha>` (`dev-images.json` with `commitSha`, `apiImage`, `refreshImage`) only after refresh, smoke, and end-to-end checks pass. The prod workflow finds the newest successful `deploy-dev.yml` push run on `main` for the tag's commit through the GitHub API with the built-in token, downloads that artifact, and then requires both commit-tagged images in the registry to still resolve to those exact digests before anything changes. Artifacts are kept 90 days, GitHub's maximum. Rationale: Cloud Deploy releases no longer record the tested pair; the artifact is written only by a verified run, and the registry check catches a rebuild after cleanup. An expired artifact or a cleaned-up image fails closed with instructions to rerun dev or tag a newer verified commit. Date: 2026-12-06.
- Decision: deploy the API with `gcloud run deploy chidock-api --image=<digest> --no-traffic --tag=candidate`, run refresh, smoke (and in dev the end-to-end suite) against the candidate tag URL, then `gcloud run services update-traffic chidock-api --to-latest` and remove the `candidate` tag. Update the refresh job directly with `gcloud run jobs update station-refresh --image=<digest>` and execute it with `--wait`. Rationale: owner requirement. `--to-latest` also releases any traffic pin left by a rollback (the EP-08 surprise about pinned traffic). The job update cannot be staged like a revision, so a failed smoke leaves the new job image in place; the runbook covers it. Date: 2026-12-06.
- Decision: workflows change only images, traffic, and the `candidate` tag. If a no-change Terraform plan after the first run shows drift in the API service's `traffic` block, add exactly that field to the `ignore_changes` list in `terraform/modules/cloud-run/main.tf` with a comment, and record the observed diff here. Rationale: TD-04 keeps Terraform authoritative for runtime values; the provider's handling of an unset traffic block must be observed, not assumed. Date: 2026-12-06.
- Decision: run the end-to-end suite on the GitHub runner through `scripts/ci/run-deployed-e2e.sh`, which forwards only lines matching EP-12's safe reporter format and prints `FAIL e2e: suite failed` when the suite fails without a safe failure line. It runs only in `deploy-dev.yml`. Delete `services/api/scripts/cloudDeployVerify.ts`, `verify.ts`, and their tests. Rationale: the Cloud Deploy verify container and its adapter no longer exist; the filter keeps the adapter's privacy guarantee in workflow logs. Date: 2026-12-06.
- Decision: the images no longer carry verification code. `stage-build-context.sh` drops `services/api/scripts` and the `e2e/` files from its allowlist, and the API moves `google-auth-library` and `tsx` back to development dependencies and removes `@google-cloud/run`. Rationale: verification now runs on the runner from a full `pnpm install`; smaller images and fewer production dependencies. EP-16 moves `e2e/`'s runtime dependencies to development dependencies, since it owns that package. Date: 2026-12-06.
- Decision: Artifact Registry keeps mutable tags (no immutable-tag setting) with three cleanup policies: delete untagged versions older than 14 days, keep the 20 most recent versions of each image, and delete tagged versions older than 30 days. The workflows never overwrite an existing commit tag. Rationale: the owner wants old images cleaned up, including prod's; with immutable tags on, Artifact Registry cleanup cannot delete tagged images. A serving Cloud Run revision keeps working after its image is deleted, but a deleted image cannot be redeployed or promoted, so rollback of the refresh job is limited to images still in the registry. Date: 2026-12-06.
- Decision: delete the old `chidock-deploy-config-chidock-ops-ef32` bucket as a Milestone 1 human step, and drop its `removed` block in Milestone 2. Rationale: owner request; the block must stay until an ops apply has run with it, in case state still lists the bucket. Date: 2026-12-06.
- Decision: in Milestone 2, Terraform forgets (does not destroy) the Cloud Deploy pipeline, both targets, and the source and artifact buckets through `removed` blocks, and a person deletes them; Terraform destroys the triggers, connection, repository link, token secret, build and execution accounts, and their IAM. Rationale: the buckets hold objects and have `force_destroy` off, and deleting a pipeline that still has releases needs `--force`, which the provider does not offer. Date: 2026-12-06.
- Decision: the merge that adds the workflows is expected to start a `deploy-dev` run before the deployer exists; it fails at the configuration or authentication step, before any change. After the human applies Terraform and sets variables, they rerun that run. Rationale: matches EP-08's documented cutover; every Terraform apply happens from `main`. Date: 2026-12-06.
- (Superseded on 2026-12-08 by the owner's simplification below.) Decision: in Milestone 1, add `scripts/ci/pack.sh` as a new script and leave `deploy/scripts/pack.sh` in place until Milestone 2 deletes `deploy/`. Rationale: Milestone 1 keeps Cloud Build and its harness (`test-cloud-release.sh`) intact for rollback, and both call the old script. Date: 2026-12-08.
- (Superseded on 2026-12-08 by the owner's simplification below.) Decision: `check.sh` runs `test-pack.sh`, `test-promotion.sh`, and `test-deploy.sh` from Milestone 1, beside `test-cloud-release.sh` until Milestone 2 removes it. Rationale: the new helpers need PR coverage before they deploy anything. Date: 2026-12-08.
- (Superseded on 2026-12-08 by the owner's simplification below.) Decision: `pack.sh` keeps its checksum pinned in the script with no override; `test-pack.sh` proves the success path against a copy of the script whose checksum line is rewritten to the fixture tarball's, and separately checks the pinned values in the real script. `pack.sh build` also requires the image to be `<registry>/<service>:<sha>` for the same service and SHA. Rationale: an override variable would weaken the pin, and the commit tag is the only name a pushed image gets. Date: 2026-12-08.
- (Superseded on 2026-12-08 by the owner's simplification below.) Decision: `latest-dev-run` requires the latest attempt of the run's `deploy-dev` job to have concluded `success` (jobs API, `filter=latest`), and fails closed on the newest successful run instead of searching older ones. Rationale: see Surprises; a dev deploy for the same commit that later succeeds is found by a rerun. Date: 2026-12-08.
- (Superseded on 2026-12-08 by the owner's simplification below.) Decision: `deploy.sh previous` prints the single revision serving 100%, or `revision=percent` pairs joined by commas when traffic is split. All `deploy.sh` stdout is only `name=value` lines; `gcloud` progress goes to stderr. Rationale: a manual split must not fail a deploy, and the workflow appends stdout to `$GITHUB_OUTPUT`. Date: 2026-12-08.
- (Superseded on 2026-12-08: neither workflow writes a summary now.) Decision: the workflows write the job summary before anything changes (commit, both digests, previous revision and refresh image) and add one line after traffic moves, so no step needs `if: always()`. Rationale: a failed run must still show what to restore, and the workflow test forbids `if` and `continue-on-error` in the deploy jobs. Date: 2026-12-08.
- (Superseded on 2026-12-08 by the owner's simplification below.) Decision: the workflow parse check is a Vitest test, `services/api/test/smoke/workflows.test.ts`, using `yaml@^2` (already in the lockfile transitively) as a new development dependency of `@chidock/api`. Rationale: no YAML parser is available to bash or Python here, this plan owns `services/api/package.json` and `services/api/test/smoke/**`, and `pnpm test` runs it in PR checks. Date: 2026-12-08.
- Decision: all three workflows use the newest release in each pinned action major as of 2026-12-08: `actions/checkout@v7.0.1`, `pnpm/action-setup@v6.1.1`, `actions/setup-node@v7.2.0`, `actions/setup-java@v6.3.0` (`ci.yml` only), `hashicorp/setup-terraform@v4.0.1`, `google-github-actions/auth@v3.0.0`, `google-github-actions/setup-gcloud@v3.0.1`, `actions/upload-artifact@v7.0.2`, `actions/download-artifact@v8.0.2`. Rationale: plan requirement; one version list for all workflows. Date: 2026-12-08.
- Decision: the GitHub Actions resources live in a new `terraform/ops/deployers.tf` with their own `module "deployer_iam"` instead of extending ops' `module "iam"`. Rationale: existing state addresses stay unchanged, and Milestone 2 deletes Cloud Build and Cloud Deploy without touching this file. Date: 2026-12-08.
- (Superseded on 2026-12-08 by the owner's simplification below.) Decision: `promote-prod.yml` reads the tagged commit with `git rev-parse 'HEAD^{commit}'`, and gives `validate-release` 15 minutes and `deploy-prod` 30. Rationale: an annotated tag resolves to its commit; the prod job builds nothing. Date: 2026-12-08.

- Decision: at the owner's request after reviewing PR #38, simplify Milestone 1. Prod deploys whatever Artifact Registry's `api:verified-<sha>` and `refresh-job:verified-<sha>` tags point to, and only `deploy-dev` adds those tags, after smoke and the end-to-end suite pass and traffic moves. This replaces the `dev-images-<sha>` manifest, the GitHub API lookup of dev runs, and the digest comparison. The workflows now hold the build, push, deploy, and traffic commands inline, so `scripts/ci/pack.sh`, `deploy.sh`, `promotion.sh`, `require-vars.sh`, and their harnesses are deleted; `pack` is still downloaded at a pinned version and checked with `sha256sum -c`. `deploy-dev` always pushes both commit tags; a rerun may replace their digests, which cannot reach prod because prod reads only `verified-<sha>`. The workflow parse test and its `yaml` dependency are deleted, and `promote-prod.yml` is one `deploy-prod` job that checks the tag format first. Only `run-deployed-e2e.sh` remains, with its checks moved into `test-deployed-e2e.sh`. Rationale: the owner found the scripts hard to read and more than two Cloud Run workloads need; the dev deployer already has registry writer (which can add and move tags) and the prod deployer reader. Tradeoff: workflow behavior is now checked only by actionlint and the live cutover, and a `verified-<sha>` tag could in principle be added by anything with registry writer (the dev deployer, which runs only from `main`, and the owner). Date: 2026-12-08.
- (Superseded on 2026-12-08: neither workflow writes a summary now.) Decision: the job summary records the revisions that serve traffic (`revision=percent` pairs read from `status.traffic`) instead of `latestReadyRevisionName`. Rationale: after a failed run the newest ready revision is the unused candidate, which would be the wrong rollback target. Date: 2026-12-08.
- Decision: each deploy job sets `CLOUDSDK_CORE_PROJECT` and `CLOUDSDK_RUN_REGION` from the GitHub variables, so the `gcloud` commands carry no project or region flags. Rationale: shorter, more readable commands; both values still come only from the environment's variables. Date: 2026-12-08.
- Decision: `deploy-dev` deploys the API with all traffic and tests the live service URL; only `promote-prod` deploys a no-traffic `candidate` first. This narrows the 2026-12-06 candidate decision to prod. Rationale: owner request to simplify; dev has no users to protect, and `verified-<sha>` is still added only after every dev check passes, so a failing commit can never reach prod. Tradeoff: a failed dev run leaves dev serving the broken revision until a fix merges or a person rolls dev back. Date: 2026-12-08.
- Decision: the workflows do not check their GitHub variables up front. Rationale: owner request; the variables are set once during the cutover and rarely change, and an unset one fails the first step that uses it. Most fail before any deployment change; `APPCHECK_SIGNER_SA` and `FIREBASE_IOS_APP_ID` are first read by smoke, so a missing one fails after the deploy (dev keeps the new revision and gets no `verified-<sha>` tag; prod's traffic does not move, but `station-refresh` already runs the new image). Date: 2026-12-08.
- Decision: install `pack` with the official `buildpacks/github-actions/setup-pack@v6.2.5` (`pack-version: 0.40.10`) instead of an inline download. Rationale: owner request after research; no official action builds the image in one step (the community `dfreilich/pack-action` only wraps `pack` arguments), so the build stays two `pack build` commands. Tradeoff: the action checks the download against the `.sha256` file published with the same `pack` release, which catches corruption but not a tampered release, where the removed `PACK_SHA256` pin would have. Date: 2026-12-08.
- Decision: `deploy-dev` signs in to Google before the build, and `pack build --publish` pushes each image straight to Artifact Registry through gcloud's Docker credential helper; the digests come from `gcloud artifacts docker images describe`. This drops EP-05's rule that builds run before any credential exists, along with the separate `docker push` and `docker inspect` lines. Rationale: owner request; fewer steps. Tradeoff: the deployer's short-lived credentials exist on the runner while the pinned Google builder and its buildpacks run. Date: 2026-12-08.
- Decision: simplify `deploy-dev.yml` for readability at the owner's request. It deploys and tags `<AR_REPO>/<image>:<github.sha>` directly instead of resolving digests; the `deploy-dev` concurrency group keeps another run from moving those tags in between, and Cloud Run pins the digest in each revision. The job drops the commit-reading step, the `--platform` flag (GitHub's Ubuntu runners are amd64), `GOOGLE_NODEJS_VERSION` (the staged `package.json` sets `engines.node: 24.x`), the dev job summary (dev fixes forward; `gcloud run revisions list` has the history), and the second `google-github-actions/auth` step (the action's credentials file fetches fresh tokens for the whole job). Smoke and e2e settings move to job env. `promote-prod.yml` is unchanged and still deploys by digest and writes a summary. Tradeoff: the re-authentication and Node-version removals are unverified until the first live run. Date: 2026-12-08.
- Decision: replace `stage-build-context.sh`, `stage-manifest.mjs`, and `test-build-context.sh` with a root `project.toml` include list and build env, plus `engines.pnpm` in the root `package.json` (an EP-00 file, edited at the owner's request). `pack build` runs from the repository root. Rationale: owner request to simplify; pack honors the project descriptor, and on the runner the checkout holds only tracked files plus `node_modules` and the auth action's `gha-creds-*.json`, which the include list leaves out. Tradeoffs: the include list cannot also exclude `.env*` files inside `src/` or reject symlinks as the script did (neither is tracked); whether the Google builder and pack 0.40.10 apply the include list as expected is unverified until the first live build; and `deploy/cloudbuild/release.yaml` can no longer stage its context, which only matters if someone re-enables the retired Cloud Build triggers before Milestone 2 deletes `deploy/`. Date: 2026-12-08.
- Decision: simplify `promote-prod.yml` for readability at the owner's request. It deploys `<AR_REPO>/<image>:verified-<github.sha>` directly instead of resolving digests first (a missing tag fails the candidate deploy before any change), drops the job summary (rollback is rerunning the previous release's `promote-prod` run, or the manual commands in `terraform/README.md`), the second `google-github-actions/auth` step, and the `git rev-parse` step, and moves the smoke settings into job env. Rationale: same as the `deploy-dev.yml` simplification. Tradeoffs: `github.sha` must be the tagged commit, which holds for the lightweight tags the runbook creates; if it ever were not, the deploy fails safely on a missing image. GitHub allows reruns for 30 days, after which rollback uses the manual commands. Date: 2026-12-08.
- Decision: `project.toml` uses an `exclude` list instead of an `include` list (see Surprises). Rationale: pack's include filtering leaves parent folders root-owned in the build container. Tradeoff: it is a deny list, so a new top-level folder enters the images until it is added; on the runner the checkout holds only tracked files plus `node_modules` and `gha-creds-*.json`, both excluded. Date: 2026-12-10.

## Outcomes & Retrospective

Milestone 1 (agent part, 2026-12-08): the GitHub Actions path exists beside Cloud Build and Cloud Deploy and passes every credential-free check. A merge to `main` will run `deploy-dev`: checks, sign-in, a Buildpacks build that publishes straight to Artifact Registry, a deploy with traffic, refresh, smoke and e2e against the service, and finally `verified-<sha>` tags. A `vX.Y.Z` tag will run `promote-prod`: it resolves those tags to digests, then deploys the candidate, refreshes, smoke-tests, and moves traffic. Ops defines the two pools and deployers, and each environment grants its deployer. After review, the owner asked for a simpler design; the two workflows now read top to bottom as plain commands, with one helper script left for the e2e privacy filter. Nothing has run live: no image was built with `pack` locally, and the federation, workflows, and IAM are proven only by actionlint, stubs, and mocked Terraform until the human cutover. Milestone 2 has not started.

## Context and Orientation

ChiDock has two Cloud Run workloads in each of two Google Cloud projects (`chidock-dev-ef32` and `chidock-prod-ef32`): the API service `chidock-api` and the refresh job `station-refresh`, which Cloud Scheduler runs every five minutes in dev and every minute in prod. A third project, `chidock-ops-ef32`, holds the Artifact Registry repository `chidock` (`us-central1-docker.pkg.dev/chidock-ops-ef32/chidock`) and today all delivery machinery. Read `docs/TECHNICAL_DECISIONS.md` owner requirement 4 and TD-04, TD-06, TD-10, TD-11, TD-12, and TD-16, and `docs/ARCHITECTURE.md` section 8.

How delivery works today (EP-13):

- `.github/workflows/ci.yml` (`pr-checks`) runs credential-free checks on pull requests: `bash scripts/ci/check.sh` (lint, typecheck, unit tests, Firestore emulator integration tests, shell harnesses) and `sh scripts/ci/terraform-check.sh`.
- The Cloud Build trigger `chidock-main` runs `deploy/cloudbuild/release.yaml` on each push to `main`. It stages the build context with `scripts/ci/stage-build-context.sh`, installs `pack` 0.40.10 with a SHA-256 check through `deploy/scripts/pack.sh install`, builds each missing image with `pack.sh build` (builder `gcr.io/buildpacks/builder:google-24@sha256:96afc55cce80e7cd6006d19cb7d1a69d9156faf74047a2cd863a992927fbb80d`), and creates Cloud Deploy release `chidock-<sha>` through `deploy/scripts/release.sh`. `chidock-prod-tag` runs `deploy/cloudbuild/promote.yaml` and `deploy/scripts/promote.sh` for `vX.Y.Z` tags.
- The Cloud Deploy pipeline `chidock` has targets `chidock-dev` and `chidock-prod`, created by the dev and prod roots through `module.cloud_deploy_target` in `terraform/modules/environment/main.tf`. A predeploy hook in `deploy/release/skaffold.yaml` updates the job image; a verify container runs `services/api/scripts/verify.ts`, which calls `cloudDeployVerify.ts` (refresh, smoke, then the e2e suite in dev). The service manifest `deploy/release/api-service.yaml` mirrors the Terraform service through deploy parameters (`cloud_deploy_parameters` output and its precondition).
- `terraform/ops` (`main.tf`, `buckets.tf`, `pipeline.tf`, `release_config.tf`, `triggers.tf`, `outputs.tf`, `variables.tf`) creates the registry, the GitHub token secret `cloud-build-github-token`, connection `chidock-github`, accounts `cloudbuild-release`, `cloudbuild-promote`, `clouddeploy-dev`, `clouddeploy-prod`, buckets `chidock-deploy-source-chidock-ops-ef32` and `chidock-deploy-artifacts-chidock-ops-ef32`, the pipeline, and the triggers.
- The environment module grants the Cloud Deploy execution account `roles/run.developer`, Service Account User on the API and refresh accounts, Token Creator on `appcheck-smoke`, and in dev `roles/datastore.viewer` for the end-to-end suite's Firestore reads.
- `scripts/ci/check.sh` runs `test-build-context.sh`, `test-cloud-release.sh`, `test-terraform-apply.sh`, and `terraform/scripts/test-verify-env.sh`.

State found while authoring this plan (2026-12-06):

- `terraform/ops/buckets.tf` still holds the `removed` block for `module.config_bucket`. EP-13's human step 3a (delete `chidock-deploy-config-chidock-ops-ef32`, then drop the block) never finished.
- EP-13's last recorded state (2026-11-09) shows prod still running Google's placeholder images, so this plan's first prod promotion may be prod's first real deployment. Check with read-only `gcloud run services describe` before cutover.
- Google keeps a deleted Workload Identity pool ID reserved for 30 days. EP-13 deleted the pools `github-dev` and `github-prod` and the accounts `gha-deploy-dev` and `gha-deploy-prod` around 2026-11-09, so this plan uses new IDs.
- EP-05's workflows and helpers survive in git history at commit `0304888^` (the parent of EP-13's implementation commit): `.github/workflows/deploy-dev.yml`, `promote-prod.yml`, `scripts/ci/promotion.sh`, `deploy.sh`, `require-vars.sh`, `build-image.sh`, `test-promotion.sh`, `test-deploy.sh`, and the WIF resources in `terraform/ops/main.tf`.

Terms used below:

- **Google Cloud Buildpacks and `pack`:** Google's builder image turns the staged pnpm workspace into a runnable image without a Dockerfile. The `pack` CLI drives it against a Docker daemon, which GitHub-hosted Ubuntu runners provide.
- **Digest:** the `sha256:...` identity of an image's contents. Deployments always use `<registry>/<image>@sha256:<digest>`; the commit-SHA tag is only a lookup name.
- **Revision tag:** a Cloud Run traffic tag gives one revision its own URL (`https://candidate---<service-url-host>`) without sending it user traffic.
- **GitHub environment:** a named deployment target in repository settings with its own variables and rules about which branches or tags may deploy to it. A job that names an environment gets an OIDC subject of `repo:jacob-rubin/chidock:environment:<name>` and an `environment` claim.

## Plan of Work

### Milestone 1: add the GitHub Actions path

1. **Build context.** `pack build` runs from the repository root, and the root `project.toml` (project descriptor schema 0.2) excludes everything the images do not need: `.git`, `.github`, `apps`, `deploy`, `docs`, `e2e`, `scripts`, `terraform`, tests and Vitest configs, the API's `postman` and `scripts`, `node_modules`, build output, `.env*`, and the auth action's `gha-creds-*.json`. It also sets the build env `GOOGLE_NODEJS_VERSION=24.x.x`, `GOOGLE_NODE_RUN_SCRIPTS=build`, and `CI=true`. The root `package.json` declares `engines.pnpm: 11.25.0`, matching `packageManager`, because the Google Node.js buildpack picks pnpm from `engines.pnpm`. `scripts/ci/stage-build-context.sh`, `stage-manifest.mjs`, and `test-build-context.sh` are deleted; `deploy/` stays until Milestone 2 deletes it.

2. **Dev-verified tags.** `deploy-dev` tags both pushed images `api:verified-<sha>` and `refresh-job:verified-<sha>` as its last step, after smoke and the end-to-end suite pass. `promote-prod` deploys those two tags directly; Cloud Run pins each tag's digest in the revision it creates. If dev never verified the commit, the first deploy fails with an image not found error before any change. No manifest artifact or GitHub API lookup exists.

3. **Cloud Run commands.** Both deploy jobs set `CLOUDSDK_CORE_PROJECT` and `CLOUDSDK_RUN_REGION` from the environment's variables and run these inline steps; dev differs only in the API deploy (see `deploy-dev.yml` below):
   - `gcloud run deploy chidock-api --image=$API_IMAGE --no-traffic --tag=candidate --quiet`, then write the `candidate` URL from `services describe --format=json` (read with `jq`) to `API_URL`;
   - `gcloud run jobs update station-refresh --image=$REFRESH_IMAGE --quiet`, then `gcloud run jobs execute station-refresh --wait --quiet`;
   - after the checks, `gcloud run services update-traffic chidock-api --to-latest --quiet`, then `--remove-tags=candidate`.

4. **End-to-end runner.** Add `scripts/ci/run-deployed-e2e.sh`, which runs `pnpm --silent --filter @chidock/e2e run test:deployed`, forwards only lines matching `^(PASS|FAIL) [a-z0-9-]+(: [A-Z_]+)?$` (EP-12's `SAFE_REPORTER_LINE`), keeps the suite's exit code, and prints `FAIL e2e: suite failed` when the suite fails without printing a `FAIL` line. Cover it in `scripts/ci/test-deployed-e2e.sh` with a stub `pnpm` that prints URLs, coordinates, and tokens beside safe lines.

5. **Workflows.** Exact release-tag action versions, `persist-credentials: false`, default `permissions: contents: read`, `id-token: write` only on the two deploy jobs, `shell: bash --noprofile --norc -euo pipefail {0}`, untrusted values passed only through `env`, and concurrency groups `deploy-dev` and `deploy-prod` with `cancel-in-progress: false`.
   - `ci.yml`: add `workflow_call` beside `pull_request` so `deploy-dev` reuses the checks.
   - `deploy-dev.yml` (`on: push: branches: [main]`): job `checks` calls `ci.yml`; job `deploy` (`name: deploy-dev`, `environment: development`, 45 minutes) sets `API_IMAGE` and `REFRESH_IMAGE` to `<AR_REPO>/<image>:<github.sha>`, the digest-pinned `BUILDER`, and the smoke settings in job env. It installs dependencies and `pack` 0.40.10 (`buildpacks/github-actions/setup-pack@v6.2.5`), authenticates, then in one step runs `gcloud auth configure-docker` and `pack build --publish` from the repository root for both images, passing only the entrypoints `env NODE_ENV=production APP_VERSION=<sha> node services/api/dist/server.js` and `env NODE_ENV=production node services/refresh-job/dist/main.js`; step 1's `project.toml` supplies everything else. It deploys the API with traffic (`gcloud run deploy chidock-api --image=$API_IMAGE --quiet`, then `update-traffic --to-latest` to release any rollback pin) and writes `status.url` to `API_URL`, updates and runs the refresh job, runs smoke and `run-deployed-e2e.sh` (`CLOUD_RUN_LOCATION` from `GCP_REGION`, `APP_VERSION=<sha>`), and finishes with step 2's tags.
   - `promote-prod.yml` (`on: push: tags: ['v*']`): one job `deploy` (`name: deploy-prod`, `environment: production`, 30 minutes) sets `API_IMAGE` and `REFRESH_IMAGE` to `<AR_REPO>/<image>:verified-<github.sha>` and the smoke settings in job env, checks the tag against `^v[0-9]+\.[0-9]+\.[0-9]+$`, installs dependencies for smoke, authenticates, and runs step 3 with smoke only. It never installs `pack`, builds, pushes, or runs the end-to-end suite.

6. **Ops Terraform.** Add `terraform/modules/workload-identity` (one `google_iam_workload_identity_pool` and its `google_iam_workload_identity_pool_provider`; inputs `project_id`, `pool_id`, `display_name`, `attribute_condition`, `attribute_mapping`; output `provider_name` and `pool_name`) with its own mocked test. In `terraform/ops`, enable `sts.googleapis.com`, add variables `github_repository_id` and `github_owner_id` (numbers, validated positive), create `github-deploy-dev` and `github-deploy-prod` through `modules/service-accounts`, one pool per environment with the conditions in Artifacts, `roles/iam.workloadIdentityUser` for each pool's `principalSet` (filtered on `attribute.repository_id`) on only its matching account, Artifact Registry writer for dev and reader for prod, and outputs `workload_identity_providers` and `deployer_service_accounts` (maps keyed `dev` and `prod`). Leave every Cloud Build and Cloud Deploy resource unchanged in this milestone.

7. **Registry cleanup.** In `terraform/modules/artifact-registry/main.tf`, replace the two policies with `delete-untagged` (DELETE, `tag_state = "UNTAGGED"`, `older_than = "1209600s"`), `keep-recent` (KEEP, `most_recent_versions { keep_count = 20 }`), and `delete-old` (DELETE, `tag_state = "TAGGED"`, `older_than = "2592000s"`). Keep `cleanup_policy_dry_run = false`. Update the module test first so it fails on the old policies.

8. **Environment grants.** In `terraform/modules/environment`, add input `deployer_service_account_email` and grant that account `roles/run.developer` in the environment project, Service Account User on the API and refresh accounts, Token Creator on `appcheck-smoke`, and, in dev only, `roles/datastore.viewer` for the end-to-end suite until EP-16 removes its Firestore read. Keep the Cloud Deploy grants and target in this milestone. The dev and prod roots pass `data.terraform_remote_state.ops.outputs.deployer_service_accounts[local.env]`. Extend `terraform/tests/test_roots.py` to assert the wiring.

9. **Runbook.** In `terraform/README.md`, add "GitHub Actions delivery" with the human steps below, an updated Ops section (numeric IDs instead of the GitHub App), Verify's isolation review for the deployer accounts, and Rollback for the new path. Keep the Cloud Deploy sections until Milestone 2.

### Milestone 2: remove Cloud Build and Cloud Deploy

Start only after the human steps record a successful `promote-prod` run.

1. **Terraform, ops.** Delete `triggers.tf`, `pipeline.tf`, `release_config.tf`, the GitHub token secret, connection, build and execution accounts, their IAM, the `clouddeploy` and `cloudbuild` outputs, and the variables `github_app_installation_id` and `github_token_file`. Replace `buckets.tf`'s contents with `removed` blocks (`lifecycle { destroy = false }`) for `module.source_bucket`, `module.artifact_bucket`, and `module.cloud_deploy_pipeline`; drop the `module.config_bucket` block. Remove `cloudbuild`, `clouddeploy`, and `secretmanager` from the ops API list (the module never disables APIs). Delete `terraform/ops/tests/delivery.tftest.hcl` and `test_release_config.py`, and the modules `cloud-build`, `cloud-deploy`, and `storage` once nothing calls them.
2. **Terraform, environments.** Remove the Cloud Deploy target module, the execution-account grants, the `cloud_deploy_*` inputs, locals, outputs, and precondition from the environment module and both roots. In `terraform/dev/main.tf` and `terraform/prod/main.tf`, add `removed { from = module.environment.module.cloud_deploy_target lifecycle { destroy = false } }`. Update module, root, and state-move tests.
3. **Code and scripts.** Delete `deploy/`, `scripts/ci/test-cloud-release.sh`, `services/api/scripts/cloudDeployVerify.ts`, `verify.ts`, and `services/api/test/smoke/cloudDeployVerify.test.ts`; drop `test-cloud-release.sh` from `check.sh`; run `pnpm --filter @chidock/api remove @google-cloud/run` and move `google-auth-library` and `tsx` to development dependencies.
4. **Documents.** Add TD-30 to `docs/TECHNICAL_DECISIONS.md` (delivery runs in GitHub Actions with WIF; supersedes TD-11 and TD-12), mark TD-11 and TD-12 Superseded, rewrite owner requirement 4, and update TD-02 (no Cloud Build or Cloud Deploy in the Terraform list), TD-04, TD-06, TD-10, and TD-16 for the new path. Rewrite `docs/ARCHITECTURE.md` section 8 "Delivery" and its diagram. Update the `AGENTS.md` layout (no `deploy/`; `.github/workflows/` holds `ci.yml`, `deploy-dev.yml`, `promote-prod.yml`; ops no longer lists Cloud Build or Cloud Deploy), `docs/agents/GUARDRAILS.md` (credential list: `gh workflow run`, `gh run rerun`, and pushing release tags are human; deployment identities are the GitHub deployers), `docs/agents/TESTING.md` (the end-to-end suite runs only in `deploy-dev.yml`), `terraform/README.md` (delete the Cloud Deploy cutover, rollback, and troubleshooting entries), `docs/runbooks/apple-maps.md` (rollback commands), and comments in `e2e/` that name Cloud Deploy.

## Concrete Steps

Agent commands run from the repository root and need no cloud credentials.

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-15-github-actions-delivery

# Red, then green, one behavior at a time.
bash scripts/ci/test-deployed-e2e.sh
terraform -chdir=terraform/modules/workload-identity test
terraform -chdir=terraform/modules/artifact-registry test
terraform -chdir=terraform/modules/environment test
terraform -chdir=terraform/ops test
python3 terraform/tests/test_roots.py

# Final credential-free validation for each milestone.
bash scripts/ci/check.sh
pnpm build
sh scripts/ci/terraform-check.sh
python3 terraform/tests/test_state_moves.py
actionlint .github/workflows/*.yml
bash -n scripts/ci/*.sh
git diff --check
```

Terraform tests need provider plugins and the integration tests need a local port; both fail inside the agent sandbox and run with approved escalation, as in EP-13. `actionlint` and `shellcheck` may be downloaded to `/tmp` with checksum verification, as in EP-05.

### Human steps: Milestone 1

A person runs these with their own Google and GitHub credentials; agents never do. Run from the repository root.

1. Before merging Milestone 1, record the numeric IDs, prepare GitHub, and delete the old config bucket. Set `github_repository_id` and `github_owner_id` in the ignored `terraform/ops/terraform.tfvars`. If `gh api` reports that environments are unavailable for this repository, stop and tell the agent (see the environment decision).

```sh
gh api repos/jacob-rubin/chidock --jq '.id, .owner.id'
gh api --method PUT repos/jacob-rubin/chidock/environments/development \
  -F 'deployment_branch_policy[protected_branches]=false' -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api --method POST repos/jacob-rubin/chidock/environments/development/deployment-branch-policies -f name=main -f type=branch
gh api --method PUT repos/jacob-rubin/chidock/environments/production \
  -F 'deployment_branch_policy[protected_branches]=false' -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api --method POST repos/jacob-rubin/chidock/environments/production/deployment-branch-policies -f name='v*' -f type=tag
gcloud storage rm --recursive --all-versions gs://chidock-deploy-config-chidock-ops-ef32
```

2. Record the current images in both environments for rollback, then disable `chidock-main` and `chidock-prod-tag` on the Cloud Build triggers page so the merge does not also start a Cloud Deploy release.

```sh
for ROLL_ENV in dev prod; do
  ROLL_PROJECT=$(terraform -chdir=terraform/$ROLL_ENV output -raw project_id)
  gcloud run services describe chidock-api --region=us-central1 --project="$ROLL_PROJECT" --format='value(spec.template.spec.containers[0].image)'
  gcloud run jobs describe station-refresh --region=us-central1 --project="$ROLL_PROJECT" --format='value(spec.template.spec.template.spec.containers[0].image)'
done
```

3. Merge Milestone 1. The `deploy-dev` run it starts fails before changing anything. Apply Terraform, then disable both Cloud Build triggers again, because the ops apply re-enables them; merge nothing else until that is done. Set the variables, and delete the EP-05 prefixed variables, which nothing reads.

```sh
./terraform-apply.sh
gh variable set GCP_REGION --repo jacob-rubin/chidock --body us-central1
gh variable set AR_REPO --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/ops output -raw artifact_registry_repo)"
for ROLL_ENV in dev prod; do
  case "$ROLL_ENV" in dev) ROLL_GH_ENV=development ;; prod) ROLL_GH_ENV=production ;; esac
  gh variable set GCP_PROJECT_ID --env "$ROLL_GH_ENV" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/$ROLL_ENV output -raw project_id)"
  gh variable set FIREBASE_IOS_APP_ID --env "$ROLL_GH_ENV" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/$ROLL_ENV output -raw firebase_ios_app_id)"
  gh variable set APPCHECK_SIGNER_SA --env "$ROLL_GH_ENV" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/$ROLL_ENV output -raw appcheck_smoke_service_account)"
  gh variable set WIF_PROVIDER --env "$ROLL_GH_ENV" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/ops output -json workload_identity_providers | jq -r --arg env "$ROLL_ENV" '.[$env]')"
  gh variable set DEPLOYER_SA --env "$ROLL_GH_ENV" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/ops output -json deployer_service_accounts | jq -r --arg env "$ROLL_ENV" '.[$env]')"
done
for NAME in GCP_DEV_PROJECT_ID GCP_PROD_PROJECT_ID GCP_DEV_WIF_PROVIDER GCP_PROD_WIF_PROVIDER GCP_DEV_DEPLOYER_SA \
  GCP_PROD_DEPLOYER_SA FIREBASE_DEV_IOS_APP_ID FIREBASE_PROD_IOS_APP_ID GCP_DEV_APPCHECK_SIGNER_SA GCP_PROD_APPCHECK_SIGNER_SA; do
  gh variable delete "$NAME" --repo jacob-rubin/chidock
done
```

4. Rerun the failed `deploy-dev` run and watch it. Require the build, `PASS` smoke lines, every end-to-end `PASS` line, and both images tagged `verified-<sha>`. Then verify dev and require no Terraform changes.

```sh
gh run list --repo jacob-rubin/chidock --workflow deploy-dev.yml --branch main --event push --limit 3
gh run rerun <dev-run-id> --repo jacob-rubin/chidock
gh run watch <dev-run-id> --repo jacob-rubin/chidock --exit-status
terraform/scripts/verify-env.sh dev
terraform -chdir=terraform/dev plan
```

5. Rerun the same run once more. It pushes both commit tags again (their digests may change), must pass, leave traffic on its new revision, and move both `verified-<sha>` tags to the images it just pushed.

6. Tag the exact commit of the successful dev run with the next unused version and watch `promote-prod`. Require prod's new revision and `station-refresh` to run the `verified-<sha>` images, refresh and smoke `PASS` lines, no end-to-end lines, and no changes in every root.

```sh
git tag <next-version> <dev-verified-sha>
git push origin <next-version>
gh run list --repo jacob-rubin/chidock --workflow promote-prod.yml --limit 3
gh run watch <prod-run-id> --repo jacob-rubin/chidock --exit-status
terraform/scripts/verify-env.sh prod
for ROLL_ROOT in ops dev prod; do terraform -chdir=terraform/$ROLL_ROOT plan; done
```

7. Prove the federation rejects other refs with EP-08's disposable-branch probe: a temporary workflow on a throwaway branch that requests a token from each provider with `token_format: access_token` and no other step. Both must fail; delete the branch afterwards.

### Human steps: Milestone 2

1. After Milestone 2 merges, apply, then delete what Terraform forgot. The pipeline delete with `--force` also deletes its releases and rollouts.

```sh
./terraform-apply.sh
ROLL_OPS=chidock-ops-ef32
gcloud deploy delivery-pipelines delete chidock --force --region=us-central1 --project="$ROLL_OPS" --quiet
gcloud deploy targets delete chidock-dev --region=us-central1 --project="$ROLL_OPS" --quiet
gcloud deploy targets delete chidock-prod --region=us-central1 --project="$ROLL_OPS" --quiet
gcloud storage rm --recursive "gs://chidock-deploy-source-$ROLL_OPS" "gs://chidock-deploy-artifacts-$ROLL_OPS"
for ROLL_ROOT in ops dev prod; do terraform -chdir=terraform/$ROLL_ROOT plan; done
```

2. Revoke the classic GitHub token Cloud Build used (GitHub Settings, Developer settings, Personal access tokens), delete `secrets/github-cloud-build-token.txt`, remove `github_app_installation_id` and `github_token_file` from `terraform/ops/terraform.tfvars`, and uninstall the Google Cloud Build GitHub App from the account's installed apps.

## Validation and Acceptance

Every behavior change starts with a focused check that fails on an assertion, as in `docs/agents/TESTING.md`; an import, syntax, or missing-file error does not count.

1. **Helpers.** `test-deployed-e2e.sh` proves the end-to-end filter forwards only safe reporter lines, keeps the suite's exit code, fails on a `FAIL` line, and reports an unreported failure as `FAIL e2e: suite failed`.
2. **Terraform.** Module and root tests first fail against placeholder values, then pass: each pool's condition contains its numeric IDs, `push`, its exact ref rule, workflow path, and environment; each deployer is bound only to its own pool; registry roles are writer for dev and reader for prod; the three cleanup policies match step 7; the environment grants exist only for the matching deployer and the dev-only Firestore read exists only in dev. In Milestone 2, tests prove no Cloud Build, Cloud Deploy, or storage resource remains and the `removed` blocks name the right addresses; the state-move test shows no unexpected destroy.
3. **Workflows.** actionlint passes, including shellcheck on every `run` block. By the owner's choice (2026-12-08) there is no local parse test of the workflows; the step order (`verified-<sha>` is added only after smoke and the end-to-end suite, prod moves traffic only after smoke, prod never builds or pushes) is checked by review and by the live cutover.
4. **Repository checks.** `bash scripts/ci/check.sh`, `pnpm build`, `sh scripts/ci/terraform-check.sh`, `bash -n` on every script, and `git diff --check` pass. After Milestone 2, `rg -n 'Cloud Deploy|clouddeploy|Cloud Build|cloudbuild' --glob '!docs/exec-plans/**'` finds nothing outside historical notes.
5. **Live (human evidence).** A dev run and its rerun pass and each ends by tagging both images `verified-<sha>`; a prod run deploys exactly the `verified-<sha>` digests; a tag whose commit has no verified images fails before any change; the unauthorized-branch probes fail; every `terraform plan` reports `No changes.` after each milestone. Static review never substitutes for this.

## Idempotence and Recovery

Every helper and harness is repeatable. A rerun of `deploy-dev` builds and pushes both commit tags again (a rebuild may change their digests), deploys a new revision with traffic, and moves `verified-<sha>` only after every check passes. A rerun of `promote-prod` deploys whatever `verified-<sha>` points to. Never move, delete, or re-push a release tag; tag a newer verified commit instead.

If prod's smoke check fails, prod's traffic stays on the previous revision, but `station-refresh` already runs the new image; restore it by rerunning the previous release's `promote-prod` run, which redeploys that release's `verified-<sha>` images. If a dev check fails, dev keeps serving the new revision and no `verified-<sha>` tag is added; merge a fix or roll dev back the same way. If a deployment that already moved traffic must be undone:

```sh
ROLL_PROJECT=$(terraform -chdir=terraform/prod output -raw project_id)
gcloud run revisions list --service=chidock-api --region=us-central1 --project="$ROLL_PROJECT" --limit=5
gcloud run services update-traffic chidock-api --to-revisions=<previous-revision>=100 --region=us-central1 --project="$ROLL_PROJECT"
gcloud run jobs update station-refresh --image=<previous-refresh-digest-ref> --region=us-central1 --project="$ROLL_PROJECT" --quiet
```

The next successful deployment's `--to-latest` releases the traffic pin. A previous refresh image can be restored only while the registry still holds it. To stop deployments, disable `deploy-dev` or `promote-prod` with `gh workflow disable`; to stop one environment's federation completely, a person disables its WIF provider in the console, and the next ops apply restores it.

Between the Milestone 1 and Milestone 2 merges, both paths exist. Cloud Deploy rollback (`gcloud deploy targets rollback`) still works for releases it created, but do not re-enable the Cloud Build triggers. If Milestone 2's apply fails partway, rerun it; the `removed` blocks never destroy the pipeline or buckets.

## Artifacts and Notes

WIF attribute conditions (ops `locals`; the common part joins the environment part with `&&`):

```text
common = assertion.repository_id == '<github_repository_id>'
      && assertion.repository_owner_id == '<github_owner_id>'
      && assertion.event_name == 'push'
dev    = assertion.ref == 'refs/heads/main'
      && assertion.workflow_ref == 'jacob-rubin/chidock/.github/workflows/deploy-dev.yml@refs/heads/main'
      && assertion.environment == 'development'
prod   = assertion.ref.matches('^refs/tags/v[0-9]+[.][0-9]+[.][0-9]+$')
      && assertion.workflow_ref == 'jacob-rubin/chidock/.github/workflows/promote-prod.yml@' + assertion.ref
      && assertion.environment == 'production'
mapping: google.subject = assertion.sub, attribute.repository_id = assertion.repository_id,
         attribute.repository_owner_id = assertion.repository_owner_id
```

Dev-verified tags, added by `deploy-dev` after every check passes and read by `promote-prod`:

```text
us-central1-docker.pkg.dev/chidock-ops-ef32/chidock/api:verified-<40-hex>          -> api@sha256:<64-hex>
us-central1-docker.pkg.dev/chidock-ops-ef32/chidock/refresh-job:verified-<40-hex>  -> refresh-job@sha256:<64-hex>
```

Expected dev verification output (the end-to-end order may vary):

```text
PASS health
PASS app-check-required
PASS nearby (stations=5, snapshotAge=12s)
PASS trip (outcome=ok)
PASS places-search
PASS health-and-version
PASS app-check
PASS nearby-stations
PASS station-by-id
PASS station-not-found
PASS trip
PASS place-search
PASS validation
PASS refresh-and-snapshot
```

References to check during implementation: [GitHub OIDC claims](https://docs.github.com/en/actions/reference/security/oidc), [GitHub deployment environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments), [Google auth action](https://github.com/google-github-actions/auth), [Cloud Run traffic tags](https://docs.cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration), [Artifact Registry cleanup policies](https://docs.cloud.google.com/artifact-registry/docs/repositories/cleanup-policy).

Authoring validation (2026-12-06) is recorded in the plan index revision note. During implementation, record red and green output, action and tool versions, and the human evidence: run IDs, commit SHAs, both digests, previous revisions, `PASS` lines, probe denials with tokens removed, and every no-change plan. Never record tokens, URLs with query strings, coordinates, or search text.

### Milestone 1 evidence (2026-12-08)

Tools: Terraform 1.17.1 (Google provider 7.46.2 from the committed locks), actionlint 1.7.12, shellcheck, Node 26.11.1, pnpm 11.25.0, `yaml` 2.9.1. `pack` was not installed, so no real image was built.

Red, then green (every red was an assertion failure, not a missing file or syntax error):

| Check                                                       | Red                                                                                                                                   | Green                             |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `bash scripts/ci/test-pack.sh`                              | 48 checks failed against a `pack.sh` that exited 0                                                                                    | `all pack checks passed`          |
| `bash scripts/ci/test-build-context.sh`                     | 4 failed (`stages no API scripts`, `stages no e2e package`, allowlist)                                                                | `all build-context checks passed` |
| `bash scripts/ci/test-promotion.sh`                         | restored baseline green; then 10 failed (`checks the deploy job of that run`, skipped, failed, cancelled, or missing job)             | `all promotion checks passed`     |
| `bash scripts/ci/test-deploy.sh`                            | 31 failed against EP-05's `deploy.sh` and a placeholder `run-deployed-e2e.sh`                                                         | `all deploy checks passed`        |
| `services/api/test/smoke/workflows.test.ts`                 | 7 of 11 failed against EP-05's restored workflows (no `workflow_call`, no environments, no candidate, no `pack.sh install`)           | `Tests 11 passed (11)`            |
| `terraform -chdir=terraform/modules/artifact-registry test` | `delete-old deletes tagged versions older than 30 days` assertion failed                                                              | `1 passed, 0 failed`              |
| `terraform -chdir=terraform/modules/workload-identity test` | 4 assertions failed against a stub; the empty-condition validation was written with the stub, so it had no separate red               | `2 passed, 0 failed`              |
| `terraform -chdir=terraform/ops test`                       | 5 assertions and 2 missing expected failures (APIs, deployers, pools, registry roles, outputs, ID validation)                         | `16 passed, 0 failed`             |
| `terraform -chdir=terraform/modules/environment test`       | composition assertions failed (missing deployer grants)                                                                               | `31 passed, 0 failed`             |
| `OpsFederationTest` in `test_roots.py`                      | the conditions were written first; red shown by deleting the environment clauses (`!= ... && assertion.environment == 'development'`) | `OK` after restoring              |
| `test_github_deployer_wiring` in `test_roots.py`            | red shown by wiring dev to `cloud_deploy_execution_service_accounts` (`clouddeploy-dev ... != github-deploy-dev`)                     | `Ran 23 tests ... OK`             |

Final credential-free validation, all passing: `bash scripts/ci/check.sh` (exit 0; lint, typecheck, unit tests including `services/api` 286 tests, integration tests, and all shell harnesses), `pnpm build`, `sh scripts/ci/terraform-check.sh`, `python3 terraform/tests/test_roots.py` (23 tests), `python3 terraform/tests/test_state_moves.py`, `actionlint .github/workflows/*.yml`, `shellcheck` on the new and changed scripts, `bash -n scripts/ci/*.sh`, and `git diff --check`.

Simplification (2026-12-08, owner request; see Decision Log). The `test-pack.sh`, `test-promotion.sh`, `test-deploy.sh`, and `workflows.test.ts` rows above describe checks that were later deleted with the code they tested. `test-deploy.sh`'s 12 end-to-end filter checks moved unchanged into `test-deployed-e2e.sh`: green before the move (in `test-deploy.sh`) and after (`all deployed-e2e checks passed`); the filter itself did not change, so there was no red. The new inline workflow steps have no local automated test by the owner's choice; actionlint (with shellcheck on every `run` block) passes, and the live cutover is their first real check. Validation after the simplification, all passing: `bash scripts/ci/check.sh` (exit 0; `services/api` now 275 tests), `pnpm build`, `sh scripts/ci/terraform-check.sh`, `actionlint .github/workflows/*.yml`, `shellcheck scripts/ci/run-deployed-e2e.sh`, `bash -n scripts/ci/*.sh`, and `git diff --check`. Terraform is unchanged, so its tests were not rerun. `services/api/package.json` and `pnpm-lock.yaml` again match `main` after `pnpm --filter @chidock/api remove yaml`.

## Interfaces and Dependencies

- **Earlier plans:** EP-05 (design and history at `0304888^`), EP-08 (`verify-env.sh` and the probe procedure), EP-12 (`@chidock/e2e` and `SAFE_REPORTER_LINE`), and EP-13 (current Terraform layout, `stage-build-context.sh`, pins).
- **Workflows:** `.github/workflows/ci.yml` (`pull_request` and `workflow_call`), `deploy-dev.yml`, `promote-prod.yml`. Image tags `api:verified-<sha>` and `refresh-job:verified-<sha>`, added only by `deploy-dev`.
- **GitHub configuration:** environments `development` (branch `main`) and `production` (tags `v*`); repository variables `GCP_REGION` and `AR_REPO`; environment variables `GCP_PROJECT_ID`, `WIF_PROVIDER`, `DEPLOYER_SA`, `FIREBASE_IOS_APP_ID`, `APPCHECK_SIGNER_SA`. Environments on a private repository need a paid GitHub plan; confirm this in human step 1 before relying on the environment conditions.
- **Scripts:** `scripts/ci/run-deployed-e2e.sh` (`PNPM_BIN` overrides `pnpm` in its harness); harness `test-deployed-e2e.sh`. `deploy-dev.yml` pins the build with `setup-pack`'s `pack-version: 0.40.10` and job env `BUILDER`; the root `project.toml` holds the exclude list and build env.
- **Terraform:** module `terraform/modules/workload-identity`; ops variables `github_repository_id` and `github_owner_id`; ops outputs `workload_identity_providers` and `deployer_service_accounts` (keys `dev`, `prod`), plus the existing registry outputs; environment input `deployer_service_account_email`. Pools `gh-deploy-dev` and `gh-deploy-prod` (provider `github`); accounts `github-deploy-dev` and `github-deploy-prod`.
- **Removed at the end:** `deploy/**`, Cloud Build triggers `chidock-main` and `chidock-prod-tag`, connection `chidock-github`, secret `cloud-build-github-token`, pipeline `chidock`, targets `chidock-dev` and `chidock-prod`, both delivery buckets, the four Cloud Build and Cloud Deploy accounts, their IAM, `cloudDeployVerify.ts`, `verify.ts`, `test-cloud-release.sh`, and the `cloud_deploy_*` Terraform interfaces.
- **Unchanged:** HTTP routes, runtime settings, App Check enforcement, the refresh schedule, Firestore (until EP-16), the smoke script's interface, and Node 24 with the pinned builder and `pack`.
