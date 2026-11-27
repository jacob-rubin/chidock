# ExecPlans

An ExecPlan is a design-and-execution document that a coding agent, or a person new to this repo, can follow from start to finish to deliver one working, verifiable piece of ChiDock. This file defines the format and the rules. The list of plans and their status is in [README.md](README.md).

The format follows OpenAI's ExecPlan conventions, adapted for this repo.

## Principles

- **Self-contained.** A plan contains all the context needed to implement it: what exists, what to build, which files to touch, exact commands, and how to know it worked. It may cite documents checked into this repo (`docs/*.md`) using full repo-relative paths, but it must never depend on chat history or knowledge that lives only in someone's head. When in doubt, restate the fact in the plan.
- **Plain language.** Define every term that is not ordinary English the first time it appears (for example "GBFS", "App Check", "ADC").
- **Outcome-focused.** Every plan ends in observable behavior: a command that passes, an HTTP response, a document in Firestore, a clean `terraform validate`. "It compiles" alone is not an outcome.
- **Living document.** The implementing agent updates the plan while it works. `Progress`, `Surprises & Discoveries`, `Decision Log`, and `Outcomes & Retrospective` must match reality when the pull request opens. The plan is committed in the same pull request as the code.
- **Decisions are already made.** Plans fix interfaces, names, values, and behaviors. If the implementer must deviate (for example, a library API changed), make the smallest change that keeps the plan's intent and record it in the `Decision Log` with the reason.

## Required sections, in order

Every ExecPlan contains these twelve `##` sections, in this order, with these exact headings:

1. **Purpose / Big Picture** — what someone can do after this plan that they could not do before, and how to see it working.
2. **Progress** — a checkbox list of granular steps. When a step is completed, check it and add a UTC timestamp, for example `- [x] (2026-10-14 15:02Z) Added mergeFeeds.` Split partially completed steps into done and remaining parts. This section must always reflect the true current state.
3. **Surprises & Discoveries** — unexpected behavior, bugs, or library quirks found while implementing, with short evidence (test output, an error message). Starts as "None yet."
4. **Decision Log** — every decision made while implementing, as `Decision / Rationale / Date`.
5. **Outcomes & Retrospective** — filled in at completion or at a major milestone: what was achieved, what was not, lessons learned. Starts as "Not started."
6. **Context and Orientation** — the current state of the repo relevant to this plan, written for a reader who knows nothing: key files, terms, and how this piece fits the system.
7. **Plan of Work** — prose describing the sequence of edits: which file, what changes, and why.
8. **Concrete Steps** — exact commands (with working directory) and their expected output.
9. **Validation and Acceptance** — how to prove the plan is done, as observable behavior with exact inputs and outputs, including the tests that must exist and pass.
10. **Idempotence and Recovery** — whether steps can be safely repeated, and how to recover or roll back if one fails halfway.
11. **Artifacts and Notes** — short examples (payloads, expected logs, snippets) that help the implementer.
12. **Interfaces and Dependencies** — the exact types, function signatures, paths, environment variables, libraries, and resource names that must exist at the end, plus the earlier plans this one depends on.

Frontend (iOS app) plans live in [frontend/](frontend/README.md), use the prefix `FE` in place of `EP` (`# FE-NN: Title`, branch `codex/fe-NN-<slug>`), and keep their status in the frontend index; every other rule here applies to them unchanged.

Each plan starts with a header block before section 1:

```md
# EP-NN: Title

- **Depends on:** EP-xx, EP-yy (merged to `main` first)
- **Branch:** `codex/ep-NN-<slug>`
- **Owns:** paths this plan may create or modify
- **May also edit:** narrowly listed integration points owned by an earlier plan (optional)
- **Human steps:** Yes/No
```

## Rules for implementing agents

1. **Read first.** Read `AGENTS.md` and the guides it links in `docs/agents/`, `docs/TECHNICAL_DECISIONS.md`, this file, and the whole ExecPlan before changing anything. Confirm every plan under "Depends on" is `done` in `docs/exec-plans/README.md` (or `docs/exec-plans/frontend/README.md` for `FE` plans); if not, stop and report.
2. **Branch.** Start from an up-to-date `main` and work on the branch named in the plan header (`codex/ep-NN-<slug>`).
3. **Stay in your lane.** Edit only the paths under **Owns**, the integration points under **May also edit**, the plan file itself, and the plan's row in `docs/exec-plans/README.md` (or the frontend index). Changes the owner asks for outside those paths go on the current branch and are recorded in the `Decision Log`; if you find on your own that something else must change, stop and record why. See [`docs/agents/GIT.md`](../agents/GIT.md).
4. **No cloud credentials.** Never run the credential-requiring commands listed in [`docs/agents/GUARDRAILS.md`](../agents/GUARDRAILS.md). Write such commands into a clearly marked **Human steps** block in the plan (and in `terraform/README.md` where relevant) for a person to run.
5. **Keep the plan current.** Update `Progress` after each step and record surprises and decisions as they happen, not at the end.
6. **Prove it.** Run every command in `Validation and Acceptance` and paste the key output into `Artifacts and Notes` or the pull request description.
7. **Stop when blocked.** If a dependency is missing, a command needs credentials, or the plan is wrong in a way that changes behavior, stop. Set the plan's status to `blocked` in the index, write the reason in `Surprises & Discoveries`, and report it. Do not invent workarounds that change the design.
8. **Finish with a pull request.** Commit the code and the updated plan together, set the index status to `done` (or `in progress` if human steps remain), and open a pull request against `main` with Summary, Changes, and Testing sections.
9. **Privacy.** Follow the logging rules in [`docs/agents/GUARDRAILS.md`](../agents/GUARDRAILS.md), in code and in test output committed to the repo.
10. **Lockfile.** `pnpm-lock.yaml` is the only file every plan may change, and only by running `pnpm install` or `pnpm add`. If it conflicts during a rebase, take `main`'s version and run `pnpm install` again to regenerate it; never hand-edit it.
11. **Versions.** Install the latest release of each library within the major version the plan names (for example `pnpm add fastify@^5`). Record the exact installed versions in the plan's `Artifacts and Notes`.
