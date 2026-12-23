# chidock

- [PRODUCT_SPEC.md](PRODUCT_SPEC.md): what ChiDock does and why
- [ARCHITECTURE.md](ARCHITECTURE.md): system design for v1
- [DIVVY_API.md](DIVVY_API.md): the Divvy GBFS feeds, with live-verified samples
- [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md): implementation decisions (backend first on Google Cloud, Terraform, Node.js + TypeScript)
- [design/](design/README.md): the iOS app design, with one screenshot per screen
- [exec-plans/](exec-plans/README.md): implementation plans and verification status for complex changes; iOS app plans are in [exec-plans/frontend/](exec-plans/frontend/README.md)
- [WORKFLOW.md](WORKFLOW.md): a one-page reminder for people working with agents
- [agents/](../AGENTS.md): rules for coding agents, linked from the root `AGENTS.md`
  - [TESTING.md](agents/TESTING.md): the red-green-refactor workflow
  - [STYLE.md](agents/STYLE.md): code comments and string enums
  - [GIT.md](agents/GIT.md): commits, branches, owned paths, and pull requests
  - [GUARDRAILS.md](agents/GUARDRAILS.md): privacy, cloud credentials, secrets, and service boundaries
  - [DEPLOYMENT.md](agents/DEPLOYMENT.md) — dev deployments and human-only actions
  - [RUN_NOTES.md](agents/RUN_NOTES.md) — sandbox, shell and tool problems earlier runs hit, and what works
  - [Mobile](../mobile/AGENTS.md) and [Terraform](../terraform/AGENTS.md) — area conventions and checks
  - [Planning](exec-plans/PLANS.md) — choose a handoff, checklist or committed plan
