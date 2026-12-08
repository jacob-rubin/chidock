# chidock

- [PRODUCT_SPEC.md](PRODUCT_SPEC.md): what ChiDock does and why
- [ARCHITECTURE.md](ARCHITECTURE.md): system design for v1
- [DIVVY_API.md](DIVVY_API.md): the Divvy GBFS feeds, with live-verified samples
- [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md): implementation decisions (backend first on Google Cloud, Terraform, Node.js + TypeScript)
- [specs/CLOUD_SQL_SPEC.md](specs/CLOUD_SQL_SPEC.md): the owner's Cloud SQL storage spec, which EP-16 implements and then folds into the documents above
- [design/](design/README.md): the iOS app design, with one screenshot per screen
- [exec-plans/](exec-plans/README.md): step-by-step implementation plans for coding agents; iOS app plans are in [exec-plans/frontend/](exec-plans/frontend/README.md)
- [agents/](../AGENTS.md): rules for coding agents, linked from the root `AGENTS.md`
  - [TESTING.md](agents/TESTING.md): the red-green-refactor workflow
  - [STYLE.md](agents/STYLE.md): code comments and string enums
  - [GIT.md](agents/GIT.md): commits, branches, owned paths, and pull requests
  - [GUARDRAILS.md](agents/GUARDRAILS.md): privacy, cloud credentials, secrets, and service boundaries
