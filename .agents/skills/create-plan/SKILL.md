---
name: create-plan
description: Plan a ChiDock feature, migration, rollout or handoff. Use when asked to create or refine an implementation plan or ExecPlan. Choose a checklist or a repository plan and use pnpm plan:new for new EP and FE files.
---

# Plan a ChiDock change

## Decide what to write

Read [AGENTS.md](../../../AGENTS.md) and [planning rules](../../../docs/exec-plans/PLANS.md). Respect the requested format. If the user explicitly asks for an ExecPlan, create one. For a chat-only plan, return it in chat. Otherwise use the smallest record the work needs. A single label fix usually needs only the regression test and verification steps. A storage migration needs a durable plan with recovery instructions.

Planning alone does not authorize implementation, changing branches, publishing, or deployment.

## Inspect the work

- Follow the current behavior from its entry point to the affected code and nearest tests. Compare it with the [product spec](../../../docs/PRODUCT_SPEC.md), [architecture](../../../docs/ARCHITECTURE.md) and relevant accepted [decisions](../../../docs/TECHNICAL_DECISIONS.md). Identify the observable gap, stable interfaces and affected paths.
- For iOS, consult the [mobile guide](../../../mobile/AGENTS.md), relevant [design screens](../../../docs/design/README.md) and generated API contract. For infrastructure or delivery, review [Terraform](../../../terraform/AGENTS.md), [guardrails](../../../docs/agents/GUARDRAILS.md) and [deployment](../../../docs/agents/DEPLOYMENT.md).
- Check the [EP index](../../../docs/exec-plans/README.md) and [FE index](../../../docs/exec-plans/frontend/README.md) for overlapping work and prerequisites. Confirm dependencies against code and merge evidence. Distinguish development prerequisites from release checks. Flag product decisions the repo cannot settle.
- If a checklist suffices, return ordered steps and verification in the handoff. Leave the indexes unchanged.

## Write an ExecPlan

For an existing planned or active effort, read the whole plan and refine it in place. Preserve decisions, evidence and unrelated edits. Leave accepted plans frozen.

For new work run **one** command at the repository root with a short descriptive title.

- Backend, infrastructure or repository work — `pnpm plan:new "Title"`
- iOS work — `pnpm plan:new --frontend "Title"`

For a change spanning both, choose the index for the main outcome and include both sides of the contract. Separate plans only when independent PRs are needed. Use the generated ID, path, branch suggestion and index row. Check for a partial draft before retrying.

Replace the template prompts with enough detail to resume without chat history.

1. Describe the outcome with an observable acceptance example and an important failure case.
2. Name files, interfaces, constraints and explicit exclusions. Specify ownership and shared integration points for parallel edits.
3. Order checkpoints by dependency. Follow the [testing guide](../../../docs/agents/TESTING.md). For behavior changes name the focused test, expected failure, smallest implementation and passing result. For refactors start with a green baseline. Include exact commands from the repo root and any native or manual checks.
4. Explain consequential choices and unresolved blockers. Keep planned work unchecked and expected outcomes separate from observed evidence.
5. Include rollout and recovery only when needed. State the sequence, stop conditions and how to verify recovery. Put restricted operations under **Human steps** with an owner and a link to the current runbook.

## Validate and hand off

Review the plan and index together. Verify paths and commands against the checkout, label proposed files, and confirm the ID and branch agree. Keep a new draft **planned**. Record who owns outstanding verification and what it blocks. Run `pnpm docs:check` and review the diff, including untracked drafts.

Return the plan link, suggested branch, first actionable checkpoint, validation result and any outstanding decision. Leave execution for a separate request unless the user also requested implementation.
