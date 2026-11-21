# AGENTS.md

Guidance for coding agents working in this repo.

## What this is

ChiDock helps Chicago commuters find a Divvy bike near them and an open dock near their destination. The backend (Node.js + TypeScript on Google Cloud, infrastructure in Terraform) is built first; the React Native iOS app comes later.

- Product: [docs/PRODUCT_SPEC.md](docs/PRODUCT_SPEC.md)
- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Divvy feeds: [docs/DIVVY_API.md](docs/DIVVY_API.md)
- Decisions (read before writing code): [docs/TECHNICAL_DECISIONS.md](docs/TECHNICAL_DECISIONS.md)
- How work is executed: [docs/exec-plans/PLANS.md](docs/exec-plans/PLANS.md) and the plan index [docs/exec-plans/README.md](docs/exec-plans/README.md)

## Repo layout

Target layout once the ExecPlans are implemented. Some paths may not exist yet; check the plan index for status.

```text
packages/shared/        GBFS schemas, feed merge, snapshot types, distance and station selection
services/api/           Fastify API service (Cloud Run service)
services/refresh-job/   Station refresh job (Cloud Run job, runs every minute)
e2e/                    Dev-only end-to-end verification (run by Cloud Deploy)
terraform/              Terraform; a person applies ops, then dev, then prod with ./terraform-apply.sh
  bootstrap/            Root: projects, billing links, base APIs, and the state bucket (applied once by hand)
  ops/                  Root: Artifact Registry, GitHub connection, build and deploy identities, Cloud Deploy pipeline, Cloud Build triggers, release buckets
  dev/  prod/           Roots: one call to modules/environment each, including that environment's Cloud Deploy target in ops
  modules/              One module per Google Cloud resource type, plus environment/, which composes them for one environment
  tests/  scripts/      Root-wiring and state-move checks; verify-env.sh and its test
.github/workflows/      GitHub Actions: ci.yml (credential-free pull-request checks only)
scripts/ci/             Shared checks, Terraform validation, and build-context staging
deploy/cloudbuild/      Cloud Build files the release (main) and promotion (vX.Y.Z tag) triggers run
deploy/release/         Skaffold config and Cloud Run service manifest each release uploads
deploy/scripts/         Cloud Build release, promotion, and Buildpacks control flow (Cloud Deploy)
docs/                   Spec, architecture, decisions, exec plans, agent guides (docs/agents/), generated OpenAPI (docs/api/)
```

## Commands

Run from the repo root (available after EP-00):

| Command | What it does |
| --- | --- |
| `pnpm install` | Install workspace dependencies |
| `pnpm lint` | ESLint and Prettier check |
| `pnpm typecheck` | TypeScript check in every package |
| `pnpm test` | Unit tests (Vitest) in every package |
| `pnpm test:integration` | Integration tests against the Firestore emulator (needs Java 21) |
| `pnpm dev:api` | Run the API locally in watch mode |
| `pnpm job:run` | Run the refresh job once locally |
| `pnpm openapi` | Regenerate `docs/api/openapi.json` |
| `pnpm postman` | Run the Postman collection against the local API (`pnpm postman dev` for dev) |
| `pnpm appcheck-token` | Copy a one-hour dev App Check token to the clipboard for the Postman app |

## Rules

Each rule is summarized here; the linked guide has the full text.

- Use red-green-refactor for every feature, bug fix, and behavior change: prove a focused test fails before writing the code. [TESTING.md](docs/agents/TESTING.md)
- Never create a branch unless the user asks or you are starting a new ExecPlan. [GIT.md](docs/agents/GIT.md)
- Never log coordinates, search queries, destinations, or full request URLs. [GUARDRAILS.md](docs/agents/GUARDRAILS.md)
- Never run commands that create, change, or delete cloud resources or need cloud credentials; write them down as human steps. Read-only `gcloud ... describe`/`list`/`get-iam-policy` and `gh ... list`/`view` are allowed. [GUARDRAILS.md](docs/agents/GUARDRAILS.md)
- Never add on/off toggles to Terraform; everything it declares is always enabled. [GUARDRAILS.md](docs/agents/GUARDRAILS.md)
- Never commit secrets, `.env` files, Terraform state, or real `*.tfvars`. [GUARDRAILS.md](docs/agents/GUARDRAILS.md)
- The API service never writes Firestore and never calls Divvy; only the refresh job does. [GUARDRAILS.md](docs/agents/GUARDRAILS.md)
- Read [STYLE.md](docs/agents/STYLE.md) before writing code (short comments, string enums).
- Read [PLANS.md](docs/exec-plans/PLANS.md) in full before creating or updating an ExecPlan. Start new plans from [TEMPLATE.md](docs/exec-plans/TEMPLATE.md), and keep each plan's Progress, Decision Log, Surprises & Discoveries, Outcomes & Retrospective, and validation evidence current.

## Agent guides

| Guide | Read it |
| --- | --- |
| [docs/agents/TESTING.md](docs/agents/TESTING.md) | Before any feature, bug fix, behavior change, or refactor |
| [docs/agents/STYLE.md](docs/agents/STYLE.md) | Before writing code |
| [docs/agents/GIT.md](docs/agents/GIT.md) | Before branching, editing outside a plan's paths, or opening a pull request |
| [docs/agents/GUARDRAILS.md](docs/agents/GUARDRAILS.md) | Before touching logging, infrastructure, secrets, or the API/refresh-job boundary |
