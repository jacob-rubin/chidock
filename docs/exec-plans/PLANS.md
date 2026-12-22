# Choosing a plan

Use the smallest record that lets someone finish and verify the change.

| Work | Record |
| --- | --- |
| Routine fix, feature or cleanup | Evidence in the PR or handoff |
| Several bounded steps in one session | Task or PR checklist and evidence |
| Risky rollout, migration, parallel ownership or a handoff across sessions | Committed ExecPlan using [the template](TEMPLATE.md) |

## Start

Read [AGENTS.md](../../AGENTS.md), applicable area guides, [Git](../agents/GIT.md), [testing](../agents/TESTING.md) and the relevant [technical decisions](../TECHNICAL_DECISIONS.md). Read the full plan before implementing it. Explain the outcome, context, dependencies, stable interfaces and verification commands well enough to resume without chat history. Define unfamiliar terms. Link maintained guides for shared procedures.

Run `pnpm plan:new "Title"` for the [backend and repository index](README.md) or `pnpm plan:new --frontend "Title"` for the [frontend index](frontend/README.md). The command chooses the next ID from files and index rows, creates a draft from the template and appends a planned row. It prints the suggested branch and leaves Git untouched.

Use one branch and PR per plan. Fill in the draft, name exclusive paths and integration points for concurrent work, update status in the index and run `pnpm docs:check`.

## Check prerequisites

Implementation is **planned**, **active**, **merged**, **superseded** or **unknown**. Record merged only with evidence on main. For each outstanding check record who owns it, what to verify and which action it blocks. A merged interface can unblock development while device acceptance still blocks release. If a required prerequisite lacks proof, pause that action, record the blocker and continue independent work. A superseded plan points to its replacement.

## Implement and hand off

- Follow red-green-refactor. Use the planned behavior as the contract. Record consequential deviations and their rationale. Pause for an unresolved product decision or scope conflict.
- Update checkpoints at milestones, blockers and handoffs. Keep the next action obvious. No per-step timestamps required.
- Run acceptance checks and record observed evidence once, linking to the PR or tests where appropriate. Distinguish local success from live acceptance. Keep [restricted operations](../agents/DEPLOYMENT.md) in a **Human steps** section and link the current runbook.
- Commit the plan with the work. Follow [Git](../agents/GIT.md) for publication. Keep recovery instructions for risky changes. Omit rollout and recovery when irrelevant.
- Once accepted, freeze the narrative. Record later merge or acceptance evidence in the index. Put follow-up fixes in their own PRs and maintain current behavior in tests, specs, decisions and runbooks. Older plans retain their original format as history.
