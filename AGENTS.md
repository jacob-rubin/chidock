# ChiDock

ChiDock helps Chicago riders find a Divvy bike and an open dock. See [docs](docs/README.md) for product, design, architecture and feeds.

## Always

- Never log coordinates, search queries, destinations or full request URLs, including saved test output. Never read secret values or commit secrets, environment files, real tfvars or Terraform state.
- The API only reads the database and never calls Divvy. Only the refresh service calls Divvy or writes station data.
- Leave cloud changes and credentialed operations to people except as permitted in [guardrails](docs/agents/GUARDRAILS.md). Read them before touching logging, secrets, infrastructure or service boundaries.
- Read [deployment](docs/agents/DEPLOYMENT.md) before deploying or affecting prod. Use `pnpm deploy:dev <api|refresh|all>` without asking for backend iteration. Only GitHub Actions deploys prod. Never merge or push to main, rerun backend delivery or apply Terraform.
- Deployed end-to-end tests run only in the dev deployment workflow.

## Before editing

- Start with the smallest change that meets the request. Check the [product spec](docs/PRODUCT_SPEC.md) and accepted decisions before adding a fallback, setting or new flow.
- Read [style](docs/agents/STYLE.md), [testing](docs/agents/TESTING.md) and relevant accepted [decisions](docs/TECHNICAL_DECISIONS.md) before coding. Reuse types from `@chidock/shared`.
- Follow [mobile instructions](mobile/AGENTS.md) for iOS and [Terraform instructions](terraform/AGENTS.md) for infrastructure. Never hand-edit generated iOS files or add Terraform toggles.
- Read the [Git guide](docs/agents/GIT.md) before branching, changing scope or opening a PR.
- Check the [run notes](docs/agents/RUN_NOTES.md) for known sandbox, shell and tool problems. After a user correction, recurring engineering mistake or setup retry, use the [run-notes skill](.agents/skills/run-notes/SKILL.md) before finishing. Keep one-off preferences local to the task.
- Use a PR or handoff for routine work and a checklist for bounded multi-step changes. For risky delivery, migrations, parallel ownership or cross-session handoffs, follow [PLANS.md](docs/exec-plans/PLANS.md). Use [`$create-plan`](.agents/skills/create-plan/SKILL.md) to draft an ExecPlan.

## Verification

Prove a focused test fails for the intended reason before each behavior change. Start refactors with green tests. Use `pnpm check --changed` from the repo root for affected checks or `pnpm check` for the full suite. Diagnose setup with `pnpm run doctor`. See [testing](docs/agents/TESTING.md) for scope and prerequisites. Report evidence once, including skipped checks and why.

When explaining a branch, compare it with main, walk through the affected flow in order and link the files that implement each step.
