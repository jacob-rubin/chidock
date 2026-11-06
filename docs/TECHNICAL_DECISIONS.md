# ChiDock — Technical Decisions

Decisions that every implementation plan in [exec-plans/](exec-plans/README.md) relies on. Product intent lives in [PRODUCT_SPEC.md](PRODUCT_SPEC.md), system design in [ARCHITECTURE.md](ARCHITECTURE.md), and the Divvy feeds in [DIVVY_API.md](DIVVY_API.md). If a decision here conflicts with those documents, this file wins for implementation details; raise product conflicts with the owner before changing behavior.

## Owner requirements

These come directly from the project owner and are not open for reinterpretation by an implementing agent:

1. **Backend first.** The Google Cloud backend (API service and station refresh job) is built and deployed before the React Native app or any frontend work starts.
2. **Terraform for infrastructure.** Every Google Cloud resource is declared in Terraform. Documented human steps cover billing setup, secret values, and GitHub Actions configuration. People apply Terraform using their own credentials.
3. **Node.js + TypeScript backend.** The API service and the refresh job run on Node.js and are written in TypeScript.
4. **GitHub Actions for CI/CD.** Pull requests run checks, pushes to `main` deploy dev, and version tags promote the same images to prod without an approval gate. GitHub Actions authenticates to Google Cloud with short-lived federated credentials, without stored service-account keys.

## Decision record

Status values: **Accepted** (in force), **Planned** (agreed, not yet in force), **Superseded** (kept for history).

| ID | Decision | Rationale | Status |
| --- | --- | --- | --- |
| TD-01 | Build the Google Cloud backend first; the iOS app comes later. The app is built against the published contract in `docs/api/openapi.json`, generated from the API code. | Owner requirement. A generated contract gives the app a stable, testable API. | Accepted |
| TD-02 | All infrastructure is Terraform (`>= 1.9`) using providers `hashicorp/google` and `hashicorp/google-beta` `~> 7.0`. | Owner requirement. Reviewable, repeatable environments. | Accepted |
| TD-03 | Terraform state lives in a versioned GCS bucket `chidock-tfstate-<sfx>` in the ops project, one prefix per root (`bootstrap`, `ops`, `envs/dev`, `envs/prod`). | Shared, durable, recoverable state. | Accepted |
| TD-04 | Terraform is applied manually by a person using their own credentials. GitHub Actions validates Terraform and builds and deploys container images; Terraform ignores image changes on Cloud Run resources (`lifecycle.ignore_changes`). | Keeps deployer service accounts narrow (no infrastructure apply permissions in CI) while every merge still deploys. | Accepted |
| TD-05 | Three Google Cloud projects with no parent organization: `chidock-ops-<sfx>`, `chidock-dev-<sfx>`, `chidock-prod-<sfx>`, where `<sfx>` is a 4-hex-character `random_id`. Terraform creates the projects and links them to `var.billing_account_id`. | Owner uses a personal account (no organization). Separate dev/prod limits blast radius; ops holds shared CI and state. The suffix avoids global project ID collisions. | Accepted |
| TD-06 | Region `us-central1` for Cloud Run, Firestore, Cloud Scheduler, and Artifact Registry. GitHub Actions uses GitHub-hosted Ubuntu runners; Workload Identity Federation resources are global. | Closest Google Cloud region to Chicago (product spec). | Accepted |
| TD-07 | Runtime: Node.js 24 LTS (`node:24-slim` images, `.nvmrc` = `24`, `engines.node >=24`). TypeScript strict mode, ES modules (`"type": "module"`, `module: NodeNext`). | Current LTS line. | Accepted |
| TD-08 | Move the runtime to Node.js 26 once it becomes LTS (October 28, 2026): update the Docker base image, `.nvmrc`, and `engines`. | Stay on a supported LTS. | Planned |
| TD-09 | Tooling: pnpm workspaces, Fastify 5 with Zod (`fastify-type-provider-zod`), Vitest, ESLint flat config with typescript-eslint, Prettier. | Fast, typed, schema-validated HTTP; one validation library for the API, the job, and OpenAPI generation. | Accepted |
| TD-10 | Repo layout: `packages/shared` (GBFS parsing, merge, station selection), `services/api`, `services/refresh-job`, `terraform/` (Terraform), `.github/workflows/` (GitHub Actions), `scripts/ci/` (shared checks), one root `Dockerfile` with a target per service. | The spec requires the job and the API to share the GBFS merge code in one repo. | Accepted |
| TD-11 | CI/CD runs on GitHub Actions. PR checks have no cloud credentials. Deployment jobs impersonate separate dev/prod service accounts through Terraform-managed Workload Identity Federation, restricted by numeric repository/owner IDs, event, workflow, and ref. | Owner revised the CI/CD choice on 2026-10-16; short-lived credentials avoid stored service-account keys. | Accepted |
| TD-12 | Promotion: pull requests to `main` run CI only. A push to `main` checks, builds images tagged with the full commit SHA, and deploys dev by digest. A git tag matching `^v[0-9]+\.[0-9]+\.[0-9]+$` promotes the same commit's existing images to prod by digest without rebuilding or an approval gate. | Prod runs exactly the images that were tested in dev. Owner confirmed version tags on 2026-10-16. | Accepted |
| TD-13 | Apple Maps sits behind a `MapsProvider` interface with `fake` and `apple` implementations, selected by `MAPS_PROVIDER`. Both environments start on `fake` until Apple Maps Server API credentials exist. | Credentials are not available yet; the rest of the backend should not wait for them. | Accepted |
| TD-14 | Firebase App Check is required on every `/v1/*` route (header `X-Firebase-AppCheck`). The API refuses to start when `APP_CHECK_ENFORCED=false` while running on Cloud Run (`K_SERVICE` is set). `/health` is unauthenticated (`/healthz` serves only the Cloud Run startup probe). | Spec security requirement; the guard makes shipping with enforcement off impossible by accident. | Accepted |
| TD-15 | The Cloud Run API service allows unauthenticated invocation (`allUsers` has `roles/run.invoker`); App Check is the access gate. | A mobile app cannot hold Google IAM credentials. | Accepted |
| TD-16 | Least-privilege service accounts per environment: `chidock-api` (Firestore read, Apple Maps secret read), `chidock-refresh` (Firestore write), `chidock-scheduler` (runs the refresh job). Deployer service accounts in ops get only what deploys need. | Spec: only the refresh job can write Firestore. | Accepted |
| TD-17 | Billing budgets of $25/month per environment (dev and prod), alerting at 50%, 90%, and 100%. | Cost guard for a personal billing account. | Accepted |
| TD-18 | Rate limits and caches are in memory per Cloud Run instance (no Redis, Cloud Armor, or load balancer). The service uses its default `run.app` URL. | Lowest cost and complexity at v1 traffic. | Accepted |
| TD-19 | Never log coordinates, search queries, destinations, or full request URLs. Request logs contain only method, route pattern, status code, and latency. | Spec privacy requirement. | Accepted |
| TD-20 | Work is split into ExecPlans under `docs/exec-plans/` (format in `docs/exec-plans/PLANS.md`), with one branch (`codex/ep-NN-<slug>`) and one pull request per plan. | Lets coding agents implement the backend in independent, verifiable pieces. | Accepted |
| TD-21 | Divvy feeds are GBFS 2.3 only (the newest version Divvy publishes); the parsers reject other versions. Feed URLs are `https://gbfs.lyft.com/gbfs/2.3/chi/en/station_information.json` and `station_status.json`. | Owner wants only the latest Divvy API; failing loudly on a wrong version keeps the previous snapshot in place instead of silently reading an old format. Divvy published only 1.1 and 2.3 on 2026-10-16. | Accepted |
