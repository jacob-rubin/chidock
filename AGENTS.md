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
terraform/              Terraform: bootstrap/, ops/, modules/environment/, envs/{dev,prod}/, scripts/
.github/workflows/      GitHub Actions: ci.yml, deploy-dev.yml, promote-prod.yml
scripts/ci/             Shared CI and Terraform validation scripts
Dockerfile              Multi-stage build with targets api and refresh-job
docs/                   Spec, architecture, decisions, exec plans, generated OpenAPI (docs/api/)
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

## Required workflow: red-green-refactor

Use red-green-refactor for every feature, bug fix, and behavior change. Work in small increments, one behavior at a time.

1. **Red — prove the test fails.** Before writing or changing implementation code, add or update a focused automated test that describes the intended behavior. For a bug fix, the test must reproduce the bug. Run the test and confirm it fails because the behavior is missing or incorrect; a setup, import, or syntax error does not count. If it passes immediately, strengthen the test until it exposes the missing behavior.
2. **Green — make it pass.** Write only the implementation needed to pass the failing test, then rerun it. Do not add unrelated behavior or weaken, skip, or delete assertions to get a passing result.
3. **Refactor — improve with tests green.** Once the test passes, improve structure, naming, or duplication without changing behavior. Rerun the relevant tests after refactoring. Before finishing, run the checks required by the ExecPlan's Validation and Acceptance section and resolve regressions.

- Do not write the implementation first and add tests afterward. Repeat the cycle for each additional behavior.
- For a behavior-preserving refactor, first run the existing tests to establish a green baseline. Add characterization tests before editing if the affected behavior lacks coverage, and keep the tests green throughout.
- For infrastructure, configuration, or tooling changes, use an appropriate automated check that demonstrates the intended change; never use commands requiring cloud credentials. Documentation-only and formatting-only edits do not require a failing test. If a meaningful automated check cannot run locally, record the limitation and the alternative validation in the ExecPlan before implementation; do not claim an unobserved red or green result.
- Keep evidence in the ExecPlan's Progress and Artifacts and Notes, and summarize it in the pull request's Testing section: the test/check command, the expected failure observed before implementation, and the passing result afterward. State any exception and its reason explicitly.

## Rules

- Never create or amend a Git commit unless the user explicitly approves committing the changes. Requests to implement, fix, or finish work do not count as commit approval. This rule takes precedence over any ExecPlan or workflow instruction to commit automatically; leave changes uncommitted until approval is given.
- Keep code comments short. Add one only to explain business logic or a non-obvious reason that the code can't show, such as a Divvy feed quirk or a product rule. Don't write comments that restate the code, narrate steps, or run several lines when one will do.
- Prefer TypeScript string enums over hardcoded string-literal union types, including key lists passed to `Pick` or `Omit`. Write `enum StationMode { Pickup = 'pickup', Dropoff = 'dropoff' }`, not `type StationMode = 'pickup' | 'dropoff'`. Name members in PascalCase, and keep values that appear in API responses, logs, Firestore, or env vars unchanged. Use plain `enum`, not `const enum` (`isolatedModules` is on). Tests that check wire output, such as log JSON, still assert the literal strings.
- Before creating or updating any ExecPlan, read `docs/exec-plans/PLANS.md` in full. Follow its header format, exact section headings and order, and content requirements. Start new plans from `docs/exec-plans/TEMPLATE.md`, replacing all authoring prompts with concrete details. Keep each plan self-contained and update its Progress, Decision Log, Surprises & Discoveries, Outcomes & Retrospective, and validation evidence during implementation.
- Work through ExecPlans: one plan per branch (`codex/ep-NN-<slug>`) and pull request. Edit only the paths the plan owns, and keep the plan's Progress and Decision Log current.
- Never create a branch unless the user asks for one or you are starting a new ExecPlan. Make every other change on the branch that is checked out, even if it falls outside the plan's owned paths. Record those changes in the plan's Decision Log.
- Never log coordinates, search queries, destinations, or full request URLs. Request logs carry only method, route pattern, status code, and latency.
- Never run commands that need cloud credentials (`terraform apply`, `gcloud` calls to Google APIs, secret changes). Write them down as human steps instead.
- Never commit secrets, `.env` files, Terraform state, or `*.tfvars` files with real values (`*.tfvars.example` is fine).
- The API service never writes Firestore and never calls Divvy; only the refresh job does.
