# ExecPlan Index

Implementation plans for the ChiDock backend and repository workflows. The format and rules are in [PLANS.md](PLANS.md); the decisions they rely on are in [../TECHNICAL_DECISIONS.md](../TECHNICAL_DECISIONS.md).

The iOS app plans (`FE-00` to `FE-07`) have their own index in [frontend/README.md](frontend/README.md). They start after EP-14.

## How to run a plan

Give a coding agent this prompt, replacing `NN`:

> Implement `docs/exec-plans/EP-NN-*.md` following `docs/exec-plans/PLANS.md`.

Start a plan only when every plan in its "Depends on" column is `done`. Plans in different tracks can run at the same time because their owned paths never overlap. A plan may edit a file owned by an earlier plan only when that file is listed under **May also edit** in its header. `pnpm-lock.yaml` is the one shared generated file (see rule 10 in PLANS.md).

## Plans

Status values: `not started`, `in progress`, `done`, `blocked`.

| EP | Title | Depends on | Owned paths | Human steps | Status |
| --- | --- | --- | --- | --- | --- |
| [EP-00](EP-00-monorepo-foundation.md) | Monorepo foundation | — | Root config: `package.json`, `pnpm-workspace.yaml`, `.npmrc`, `tsconfig.base.json`, `eslint.config.js`, `.prettierrc.json`, `.prettierignore`, `.nvmrc`, `.gitignore`, `firebase.json`; package shells (`package.json`, `tsconfig*.json`, `vitest.config.ts`, placeholder source and test) in `packages/shared`, `services/api`, `services/refresh-job` | N | done |
| [EP-01](EP-01-shared-domain.md) | Shared domain package | EP-00 | `packages/shared/**` | N | done |
| [EP-02](EP-02-refresh-job.md) | Station refresh job | EP-01 | `services/refresh-job/**` | N | done |
| [EP-03](EP-03-api-core.md) | API core and station endpoints | EP-01 | `services/api/**` except the EP-04 and EP-05 paths below; `docs/api/**` | N | done |
| [EP-04](EP-04-maps-and-trip.md) | Maps providers, place search, and trip | EP-03 | `services/api/src/maps/**`, `services/api/src/trip/**`, `services/api/src/services/tripService.ts`, `services/api/src/routes/v1/places.ts`, `services/api/src/routes/v1/trip.ts`, `services/api/test/maps/**`, `services/api/test/trip/**`, `services/api/test/services/tripService.test.ts` | N | done |
| [EP-05](EP-05-containers-and-github-actions.md) | Containers and GitHub Actions | EP-02, EP-04 | `.github/workflows/**`, `scripts/ci/**`, `services/api/scripts/**`, `services/api/test/smoke/**` | N | in progress |
| [EP-06](EP-06-terraform-bootstrap-and-ops.md) | Terraform bootstrap and ops project | EP-00 | `terraform/bootstrap/**`, `terraform/ops/**`, `terraform/README.md` | Y | in progress |
| [EP-07](EP-07-terraform-environments.md) | Terraform dev and prod environments | EP-06 | `terraform/modules/environment/**`, `terraform/envs/**` | Y | in progress |
| [EP-08](EP-08-first-rollout.md) | First rollout to dev and prod | EP-05, EP-07 | `terraform/scripts/**` | Y | in progress |
| [EP-09](EP-09-apple-maps-enablement.md) | Apple Maps enablement | EP-08 | `docs/runbooks/apple-maps.md` | Y | blocked (dev Apple Maps enabled and verified; prod verification awaits real image promotion) |
| [EP-10](EP-10-node26-pnpm-install.md) | Node 26 pnpm install compatibility | EP-00 | `pnpm-workspace.yaml`, this plan | N | done |
| [EP-11](EP-11-postman-collection.md) | Postman collection for local and dev API testing | EP-03, EP-04 | `services/api/postman/**`, `services/api/test/postman/**` | Y | in progress |
| [EP-12](EP-12-e2e-tests.md) | Dev end-to-end test harness | EP-02, EP-03, EP-04 (start after EP-11's PR merges); EP-13 performs live acceptance | `e2e/**` | Y | in progress |
| [EP-13](EP-13-cloud-build-deploy.md) | Cloud Build and Cloud Deploy | EP-05 through EP-08 and EP-12 merged implementations (owner-approved rollout exception) | `deploy/**`, deployment workflows/helpers, API smoke and dev e2e integration, Terraform roots and per-resource-type modules, deployment docs | Y | in progress |
| [EP-14](EP-14-review-and-cleanup.md) | Backend review, cleanup, and final acceptance | EP-05, EP-06, EP-07, EP-08, EP-11, EP-12, EP-13 | This plan only during review; afterwards, the files named by owner-accepted findings | Y | done |
| [EP-15](EP-15-github-actions-delivery.md) | GitHub Actions delivery | EP-13 (merged implementation; its live cutover is superseded), EP-14 | `.github/workflows/**`, `scripts/ci/**`, `deploy/**` (removed), API smoke scripts and `services/api/package.json`, `terraform/ops/**`, the artifact-registry, workload-identity, cloud-build, cloud-deploy, and storage modules, `terraform/dev/**`, `terraform/prod/**`, `terraform/github/**`, `terraform/tests/**`, `terraform/README.md`, `docs/runbooks/apple-maps.md` | Y | in progress (manual promotion implemented; live adoption pending) |
| [EP-16](EP-16-cloud-sql-storage.md) | Cloud SQL storage | EP-15 | `packages/shared/**`, API source and tests (except smoke), `services/refresh-job/**`, `e2e/**`, `db/**`, `firebase.json` (removed), the cloud-sql, firestore, environment, cloud-run, apis, monitoring, and budget modules, `terraform/scripts/**`, `AGENTS.md`, `docs/agents/**`, `docs/ARCHITECTURE.md`, `docs/TECHNICAL_DECISIONS.md`, `docs/PRODUCT_SPEC.md`, `docs/DIVVY_API.md`, `docs/README.md`, `docs/specs/**` | Y | in progress (single-release implementation; Docker replaces Java for integration tests) |
| [EP-17](EP-17-refresh-service.md) | Refresh as a Cloud Run service | EP-16 | `services/refresh-job/**`, the cloud-run, scheduler, monitoring, and environment modules, `terraform/tests/**`, `terraform/scripts/verify-env.sh` and its test; the refresh step in both deploy workflows and refresh wording in the docs | Y | in progress (service implemented; apply, verify, and the one-day cost check remain) |
| [EP-18](EP-18-bigquery-history.md) | BigQuery station history | EP-17 | `services/refresh-job/**`, `db/**`, the schema integration test, the new bigquery module, the environment module, `terraform/tests/**`, `docs/ARCHITECTURE.md`, `docs/TECHNICAL_DECISIONS.md`, `terraform/README.md` | Y | in progress (implemented; dev and prod applies, deployment, and the schema rerun remain) |
| [EP-19](EP-19-automatic-prod-delivery.md) | Automatic production delivery | EP-15, EP-17 | `.github/workflows/deploy-dev.yml`, `.github/workflows/promote-prod.yml`, the smoke wait option, `scripts/ci/test-deploy-triggers.sh`, `terraform/ops/deployers.tf`, `terraform/tests/test_roots.py`, delivery and rollback wording in the docs | Y | in progress (implemented and ops applied; the first live run remains) |
| [EP-20](EP-20-agent-workflow.md) | Simplify agent instructions and planning | — | Agent guides, decisions, plan rules, template and indexes, skills, worktree settings, package scripts, CI checks and documentation links | Y | in progress |

## Dependencies

```mermaid
flowchart LR
    EP00["EP-00 Monorepo foundation"]
    EP01["EP-01 Shared domain"]
    EP02["EP-02 Refresh job"]
    EP03["EP-03 API core"]
    EP04["EP-04 Maps + trip"]
    EP05["EP-05 Containers + GitHub Actions"]
    EP06["EP-06 TF bootstrap + ops"]
    EP07["EP-07 TF environments"]
    EP08["EP-08 First rollout"]
    EP09["EP-09 Apple Maps enablement"]
    EP10["EP-10 Node 26 pnpm install compatibility"]
    EP11["EP-11 Postman collection"]
    EP12["EP-12 E2E test harness"]
    EP13["EP-13 Cloud Build + Cloud Deploy"]
    EP14["EP-14 Review, cleanup, final acceptance"]
    EP15["EP-15 GitHub Actions delivery"]
    EP16["EP-16 Cloud SQL storage"]
    EP17["EP-17 Refresh service"]
    EP18["EP-18 BigQuery history"]
    EP19["EP-19 Automatic prod delivery"]
    EP20["EP-20 Agent workflow"]

    EP00 --> EP01
    EP01 --> EP02
    EP01 --> EP03
    EP03 --> EP04
    EP02 --> EP05
    EP04 --> EP05
    EP00 --> EP06
    EP06 --> EP07
    EP05 --> EP08
    EP07 --> EP08
    EP08 --> EP09
    EP00 --> EP10
    EP03 --> EP11
    EP04 --> EP11
    EP02 --> EP12
    EP03 --> EP12
    EP04 --> EP12
    EP05 --> EP13
    EP06 --> EP13
    EP07 --> EP13
    EP08 --> EP13
    EP12 --> EP13
    EP05 --> EP14
    EP08 --> EP14
    EP11 --> EP14
    EP12 --> EP14
    EP13 --> EP14
    EP13 --> EP15
    EP14 --> EP15
    EP15 --> EP16
    EP16 --> EP17
    EP16 --> EP18
    EP17 --> EP18
    EP15 --> EP19
    EP17 --> EP19
```

**Tracks.** After EP-00, two tracks run in parallel:

- **Code:** EP-01, then EP-02 and EP-03 in parallel, then EP-04, then EP-05.
- **Infrastructure:** EP-06, then EP-07.

EP-08 joins both tracks; EP-09 follows EP-08 once Apple Maps credentials exist.

EP-12 can start as soon as EP-11's pull request merges, but its deployed suite runs only through EP-13's Cloud Deploy dev verification. EP-13 supersedes the remaining rollout work in EP-05 through EP-08 and EP-12's live acceptance; the owner has approved starting it from their merged implementations while those plans remain `in progress`. EP-14 runs last, with no other plan in flight, because its fixes may touch any path. Its first milestone is a review that stops for the owner's triage. EP-09 may remain `blocked`; the backend MVP counts as complete when every other plan is `done`. EP-15 and then EP-16 run after EP-14, one at a time, because EP-16 owns several paths that EP-15 also edits. EP-17 runs after EP-16, and EP-18 runs after EP-17 because both own `services/refresh-job/**`.

## Automatic production delivery added — 2026-12-22

The owner asked for prod to deploy automatically when dev passes, and to roll back when its tests fail. EP-19 links both deployments in one workflow run, removes the manual production start and the `verified` image tags, and restores the previous versions when a prod deployment fails. It supersedes the manual promotion in EP-15, so remaining production steps in earlier plans now happen through a merge. No other plan's status changes.

## Refresh service plan added — 2026-12-13

The owner asked to replace the Cloud Run refresh job with a Cloud Run service to cut cost. Jobs bill each run for at least one minute. Measured dev refreshes take 0.5–1.2 seconds, so prod's every-minute job costs about $44 a month and dev's about $10. EP-17 runs the same refresh code behind a private `POST /refresh` endpoint that Cloud Scheduler calls with an identity token. The service uses request-based billing, a single instance, and internal ingress. `verify-env.sh` and the alerts move from job executions to the service's logs and request metrics, and the deploy workflows swap the service's image instead of the job's. The plan is written against `main` at `8426c22`. This revision adds the plan, its index row, and the diagram edge, and changes no other plan's status.

## Refresh service implementation — 2026-12-14

The refresh code, Terraform, workflows, and documents are implemented. The index row is `in progress` because a person still applies dev and prod, deletes the protected prod job, promotes, verifies both environments, and records one day of billable instance time. No other plan's status changes.

Before merge, the owner asked to simplify the refresh service. It now answers only `POST /` through Google's Functions Framework, writes each snapshot in one SQL statement that returns the changed stations, and logs one line per run with a changed-station count. EP-18 rebases onto that statement for its BigQuery history.

## BigQuery history plan added — 2026-12-15

EP-18 moves station history from the Cloud SQL `history` table to the BigQuery table `chidock.history` in dev and prod, as the product spec requires. The owner wants history only for debugging and occasional analysis, so each refresh makes one streaming insert, with no retries, no alert, and no copy of the old Cloud SQL rows. The product spec was updated to match. Ordering nearest stations with `<->` is left for a later plan. The plan comes from `codex/ep-18-bigquery-history`, where an earlier, larger version was implemented on EP-17's branch before EP-17 was simplified. That code stays on the old branch, and the plan restarts on `codex/ep-18-bigquery-history-v2` from `main`, rewritten against the simplified refresh service. This revision adds EP-18, its index row, and its diagram edges, and changes no other plan's status.

## Delivery and storage plans added — 2026-12-06

The owner asked for two backend plans. EP-15 moves builds, dev deployment and verification, and prod promotion from Cloud Build and Cloud Deploy back to GitHub Actions with Workload Identity Federation, reusing EP-05's design from git history. Prod runs in a GitHub `production` environment limited to `v*` tags, the API deploys as a no-traffic `candidate` revision that is smoke-tested before traffic moves, and a 90-day dev manifest plus a registry digest check prove that a tag's images passed dev. Cloud Build, Cloud Deploy, and `deploy/` are removed only after prod deploys through the new path. EP-16 replaces Firestore with Cloud SQL for PostgreSQL 18 and PostGIS, following the owner's spec, added as `docs/specs/CLOUD_SQL_SPEC.md` and folded into the main documents by EP-16. It moves station selection into SQL, applies one hand-run `db/schema.sql` per environment with no migration tooling or Firestore backfill, runs integration tests against a PostGIS container, and removes Firestore and the Java CI setup. The owner confirmed GitHub Actions first. EP-16 owns the shared files both plans touch, and EP-15 lists them under **May also edit**. Both plans record their open questions in their Decision Logs.

This revision adds the two plans, the spec, their index rows, and the diagram edges. It changes no other plan's status. Validation: all 17 backend plans keep the twelve required sections in order, every relative Markdown link in the changed files resolves, every shell block in the two new plans parses with `bash -n` after placeholder substitution, and `git diff --check` passes. No code, Terraform, workflow, or cloud command ran.

## Frontend plans added — 2026-11-26

The owner added the iOS design (`docs/design/`) and asked for frontend ExecPlans in `docs/exec-plans/frontend/`. Eight plans, FE-00 to FE-07, cover the app from the Expo foundation to TestFlight; FE-02 is a small API change (`GET /v1/directions` and step positions) that trip mode needs. FE-00 and FE-02 depend on EP-14, so the backend MVP still finishes first. TD-22 to TD-29 record the frontend decisions as Planned. This revision changes documentation only; backend plan statuses are unchanged.

## Build files revision — 2026-11-11

At the owner's request, EP-13's Cloud Build steps moved from inline Terraform into `deploy/cloudbuild/release.yaml` and `deploy/cloudbuild/promote.yaml`, and the Skaffold configuration and API service manifest into `deploy/release/`, which each release uploads from its commit. Terraform still owns the triggers, their accounts, ref filters, and substitutions, and every target deploy parameter. The config bucket is dropped; ops forgets it with a `removed` block, and a person deletes it after the next ops apply. This supersedes the inline-build and config-bucket parts of the 2026-11-07 design revision below. EP-13's Decision Log records the details; plan statuses are unchanged.

## Design revision — 2026-11-07

The owner selected Cloud Build for image builds and Cloud Deploy for dev/prod delivery, with all delivery resources in the ops project. GitHub Actions remains responsible only for credential-free PR checks. Version tags still promote the exact tested images without rebuilding or an approval gate.

EP-13 adds a `terraform/delivery` root and uses Terraform-provided Cloud Deploy parameters so runtime values remain Terraform-owned without build-time state access. The delivery root also defines both Cloud Build triggers with complete inline build steps and publishes Terraform-rendered Skaffold/Cloud Run configuration to a private versioned GCS bucket; standalone Cloud Build, Skaffold, and Cloud Run YAML files are eliminated. It replaces GitHub deployment workflows, WIF, and custom promotion artifacts with commit-named Cloud Deploy releases and verification rollouts. EP-12 now targets only the deployed dev environment; its e2e suite is a required dev verification step and never runs locally, in PR CI, or in prod. A failed dev e2e run prevents prod promotion.

This revision authors or updates only EP-12, EP-13, EP-14, and this index; it creates no branch, commit, cloud resource, or pipeline implementation. Existing plan statuses are preserved. Validation confirms the required section order, local Markdown links, shell syntax after placeholder substitution, and clean diff whitespace.

## Plan numbering revision — 2026-11-07

The owner moved the Cloud Build/Deploy migration from EP-14 to EP-13 so it runs before the final review and cleanup, now EP-14. File names, branch names, plan links, and dependencies reflect that order. EP-10 was already marked `done` in both the plan and this index; its status remains unchanged.

## Review revision — 2026-11-07

PR review findings were verified against Cloud Deploy, Cloud Build, and pack sources before EP-12 and EP-13 changed. Each Cloud Deploy target now deploys only the API service, and a predeploy hook applies the release's refresh-job digest; build callers receive the actAs grants Cloud Deploy requires; pack builds from an explicitly staged context; red evidence must come from assertion failures; and the deployed e2e suite no longer asserts rate limits that per-instance counters cannot guarantee.

## Plans added — 2026-11-07

The owner added two closing plans. EP-12 originally proposed a local end-to-end suite against a fake GBFS server and the Firestore emulator; the later 2026-11-07 design revision above supersedes that execution model before implementation and makes the suite dev-only. EP-14 reviews the whole backend and records the results in a Findings table and a Backend requirement matrix, then fixes only the findings the owner accepts. It finishes with a post-cleanup release verified in dev and prod. This revision changes documentation only; no statuses of existing plans changed.

## Design revision — 2026-10-16

The owner selected GitHub Actions for CI/CD, with dev deployed from `main`, version tags promoting the tested image digests to prod without approval, and Terraform applies remaining manual. EP-05 through EP-08 now describe federation, workflow configuration, digest evidence, authenticated smoke tests, and rollout. EP-00 and EP-03 reserve the credential ignore rule and smoke-test ownership needed by EP-05.

Documentation validation passed: all ten plans retain the required twelve sections, 33 relative Markdown links resolve, seven shell examples parse after substituting documented placeholders, interface names and ownership agree, and legacy CI references are removed. This revision changes documentation only; executable workflows, Terraform, and live verification remain unimplemented, and all plan statuses are preserved.

## Design revision — 2026-11-01

The owner selected Google Cloud Buildpacks through `pack` on GitHub Actions for both images. EP-05 replaces Dockerfile targets with an allowlisted pnpm workspace context, pinned Google builder and `pack` release, separate service entrypoints, and an embedded API commit SHA. Artifact Registry storage, federation, SHA tags, and promotion of tested digests remain as planned. The Docker daemon supports `pack`; builds do not use the Cloud Build service.

This revision changes only documents under `docs/exec-plans/`: EP-05, the EP-00/EP-03 handoffs, EP-08, and this index. EP-05's Decision Log records the owner's override of conflicting Dockerfile/base-image requirements in `AGENTS.md` and `docs/TECHNICAL_DECISIONS.md`; those files are intentionally unchanged. Historical decision entries are retained, and all implementation statuses and progress checkbox states are preserved. The initial editing pass included no implementation, build, cloud operation, branch creation, or commit. The owner subsequently authorized committing, pushing, and opening a PR; publication incorporates newer `main` changes while preserving EP-04's completed status and the EP-10 index entry.

Documentation validation results are recorded in EP-05's Artifacts and Notes. These checks do not establish that a Buildpacks image or workflow works.

## Design revision — 2026-11-06

The owner chose `terraform/` instead of `infra/` as the Terraform folder. Every folder path and command that named `infra/` now names `terraform/`, including EP-05's `scripts/ci/terraform-check.sh` contract, EP-08's `terraform/scripts/verify-env.sh`, the `AGENTS.md` layout, TD-10, `docs/agents/GUARDRAILS.md`, `.prettierignore`, and the `eslint.config.js` ignore list. Only paths changed; no design or status changed. EP-06's Decision Log records the edits outside its owned paths.

## Dev refresh design revision — 2026-11-06

EP-07 and EP-08 now specify a five-minute dev refresh interval and a one-minute prod interval. The reusable environment module accepts cadence and monitoring inputs; dev uses a fifteen-minute stale-data threshold and twenty-minute failure-count window, while prod retains five-minute windows. EP-08 verification reads the effective interval and stale threshold from environment outputs, uses matching execution/snapshot age limits, and measures alert delivery from the last successful write. Deployment-triggered refreshes still run immediately.

This documentation-only revision reduces planned dev background usage; Terraform implementation, verification scripts, and live rollout remain future work. Plan statuses and implementation/human progress checkboxes are preserved. Documentation checks cover required sections, relative links, shared cadence contracts, and whitespace.

## Prerequisites on the developer machine

Observed on 2026-10-13: Node 26 and pnpm 11 are installed; Terraform, the Google Cloud CLI, Docker, and Java are not.

- **Node.js 24+ and pnpm**: needed from EP-00 on. Node 26 works for local development; production images use Node 24.
- **Docker**: needed for the local PostGIS database and integration tests from EP-16 on: `brew install --cask docker`.
- **Terraform >= 1.9**: needed for `terraform fmt` and `terraform validate` (EP-06, EP-07): `brew install hashicorp/tap/terraform`.
- **Google Cloud CLI**: needed only for human steps (EP-06 to EP-09): `brew install --cask google-cloud-sdk`.
- **GitHub CLI**: needed for human GitHub ID lookup, Actions variable configuration, and workflow inspection in EP-06 to EP-08: `brew install gh`.
- **`pack` CLI and Docker daemon**: optional locally, required for actual Google Buildpacks image builds in EP-05. Install `pack` using `brew install buildpacks/tap/pack` and provide a running Docker daemon. `pack` constructs images using Google's builder without a Dockerfile; the daemon also runs and pushes the resulting images. GitHub-hosted runners provide the daemon and EP-05 installs a pinned, checksum-verified `pack` release. Local image acceptance requires `linux/amd64` support; without these tools, run the credential-free stubbed helper checks and record actual builds/runtime checks in EP-08.
