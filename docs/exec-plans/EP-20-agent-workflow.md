# EP-20: Simplify agent instructions and planning

- **Depends on:** none. The workflow and test suites this changes are already on main.
- **Branch:** `codex/ep-20-agent-workflow`
- **Owns:** `AGENTS.md`, `mobile/AGENTS.md`, `terraform/AGENTS.md`, `docs/agents/*.md`, `docs/TECHNICAL_DECISIONS.md`, `docs/exec-plans/{PLANS,TEMPLATE,README}.md`, `docs/exec-plans/frontend/README.md`, `.agents/skills/cleanup/SKILL.md`, `.agents/skills/mobile-ui-check/SKILL.md`, `.worktreeinclude`, `scripts/ci/{check.sh,terraform-check.sh,test-terraform-check.sh,check-docs.mjs,workflow.test.mjs}`
- **May also edit:** `docs/README.md`, `mobile/README.md`, `terraform/README.md`, `docs/exec-plans/frontend/FE-07-device-builds-and-testflight.md`, root `package.json` scripts, the Terraform job in `.github/workflows/ci.yml`, `terraform/tests/`, `.claude/skills`, `mobile/CLAUDE.md`, `terraform/CLAUDE.md`, `.gcloudignore` (approved scope extensions) and this file.
- **Human steps:** Yes. A person reviews and merges. No manual provisioning or deployment.

## Purpose / Big Picture

A routine bug fix should require a focused failing test, a passing result and one concise handoff. A risky migration should still leave another engineer enough information to resume and recover. Deliver both workflows and the supporting checks on one branch in one pull request (PR). Leave product behavior, Terraform resources and deployment triggers unchanged.

## Progress

- [x] (2026-12-22 22:35Z) 1. Create the branch, carry over EP-20 and establish baselines.
- [x] (2026-12-22 22:35Z) 2. Protect fresh worktrees and preserve deployment boundaries.
- [x] (2026-12-22 22:35Z) 3. Shorten the root instructions and scope area guidance.
- [x] (2026-12-22 22:37Z) 4. Adopt proportional planning and reconcile existing work.
- [x] (2026-12-22 22:37Z) 5. Add mobile UI verification and remove the standalone cleanup skill after review.
- [x] (2026-12-22 22:39Z) 6. Add contract regeneration and documentation checks.
- [x] (2026-12-22 22:42Z) 7. Run isolated Terraform tests locally and in PR checks.
- [x] (2026-12-22 22:43Z) 8. Exercise representative tasks, run acceptance checks and prepare one PR.

## Surprises & Discoveries

The environment module declares the `google.ops` alias, which its parent supplies. Standalone validation failed with “Provider configuration not present.” Validate all five roots and run mocked tests in all roots and modules. The shell fixture reproduces the alias limitation.

At `81405cc`, the root README already links to `mobile/README.md`. The newer deployment guide forbids pushing or merging to main and rerunning backend deployments. A merge touching `scripts/ci/**`, root `package.json` or `.github/workflows/ci.yml` triggers backend delivery even when the application is unchanged.

## Decision Log

- **Decision** — Restore the original `.worktreeinclude` at the owner's request, and remove the test and guardrail that required copying to be off. This reverses the copying change in step 2. **Rationale** — Owner decision. **Date** — 2026-12-22.
- **Decision** — Remove the Terraform history suite and keep its style rules in `terraform/tests/test_style.py`. This replaces step 7's history requirement. **Rationale** — The suite compared the current configuration with two old commits and listed every expected difference, so an ordinary new resource would fail CI and block backend delivery. A person reviews live plans. **Date** — 2026-12-22.
- **Decision** — Load the shared skills and area guides in Claude Code with `.claude/skills` and a one-line `CLAUDE.md` beside each area guide. **Rationale** — Version 2.1.323 loaded no project skills, and a root `CLAUDE.md` turns off its own `AGENTS.md` discovery. **Date** — 2026-12-22.
- **Decision** — Mark TD-22 to TD-26, TD-28 and TD-29 accepted. **Rationale** — The app and API already implement them, and agents are told to read accepted decisions. **Date** — 2026-12-22.

- **Decision** — Add one `create-plan` skill for both indexes at the owner's request. **Rationale** — The skill investigates the change and writes the plan. The existing generator owns IDs, paths and index rows. **Date** — 2026-12-22.

- **Decision** — At the owner's request, extend this branch with local check selection, a setup doctor, disposable database tests, plan generation and two debugging skills. **Rationale** — Extract repeated execution steps into tools and keep diagnosis in targeted skills. The pinned pnpm reserves `doctor`, so use `pnpm run doctor`. **Date** — 2026-12-22.

- **Decision** — Remove the cleanup skill at the owner’s request. **Rationale** — The testing and Git guides cover routine refactors. No local schedule or repository workflow referenced the skill. **Date** — 2026-12-22.

- **Decision** — The owner authorized extending scope to `terraform/tests/test_state_moves.py`. **Rationale** — The mocked ops suite failed on the single production provider condition update required by EP-19. Assert both workflow changes and equality of every other field. **Date** — 2026-12-22.

- **Decision** — Use the existing twelve sections for EP-20 and the shorter template for future plans. **Rationale** — This plan must remain executable across the rule change. **Date** — 2026-12-22.
- **Decision** — Keep policy in versioned guides, interactive procedures in skills and repeatable checks in commands. **Rationale** — Privacy and deployment restrictions must apply even when a skill never runs. **Date** — 2026-12-22.

## Outcomes & Retrospective

All eight steps are implemented and locally verified. Root guidance shrank from 926 to 284 words. Routine work keeps evidence in its handoff, while complex plans use four core sections and optional recovery. CI now checks active links and isolated Terraform behavior. The historical suite exposed a stale expectation that would have failed on main.

The owner still reviews and merges the PR, then checks normal delivery. The mobile skill was validated as guidance. No app UI changed or simulator verification was claimed.

## Context and Orientation

Start with `AGENTS.md`, the linked agent guides, `docs/TECHNICAL_DECISIONS.md` and `docs/exec-plans/PLANS.md`. TD-20 currently assumes a plan per branch. Both plan indexes conflate merged work and pending acceptance. FE-04 through FE-06 record exceptions. TD-34 and TD-35 describe Codemagic for TestFlight and GitHub Actions for backend delivery. FE-07 still includes obsolete EAS build steps. TD-36 explains why native SwiftUI controls require simulator checks.

The two existing contract tests are `services/api/test/openapi.test.ts` and `mobile/test/services/api/schema.test.ts`. The Terraform procedure is under “Credential-free validation” in `terraform/README.md`. The current PR workflow runs format and validation, but omits the mocked Terraform and Python suites.

## Plan of Work

1. **Start cleanly.** Inspect the working tree and current main. Carry the local plan and its index entry onto the branch. Preserve unrelated edits separately without staging them. Record existing failures before changing rules or tooling. Keep the eight checkpoints in this order, using small reviewable commits on the same branch.
2. **Restrict worktree copying.** Check tracked setup instructions and scripts for dependencies on copied files. Remove the blanket `.env`, `.env.*`, `*.tfvars` and `secrets/` entries from `.worktreeinclude`. Default to no automatic copies. Document setup using tracked examples and explicit local configuration. Never inspect secret values or modify existing local files. Keep credential rules in GUARDRAILS and deployment authority in DEPLOYMENT. Preserve dev deployment without approval through `pnpm deploy:dev`, GitHub Actions alone for prod, and all existing human-only restrictions.
3. **Reduce startup reading.** Target roughly 300 words in root AGENTS. Keep privacy, credentials, deployment, service boundaries, test-first work, deployed e2e restrictions and task routing prominent. Replace inventories with links to package scripts and docs. Keep `CLAUDE.md` pointing to the root. Move the mobile and Terraform guides into their area AGENTS files, link both explicitly from the root and leave short redirects at the old paths for historical links. Fix relative links. Refer to relevant accepted decisions by area. Keep mobile dark-only, iPhone-only, generated native files, Expo install rules, SwiftUI checks and Terraform restrictions intact. Separate current tooling from proposed additions.
4. **Change the planning contract together.** Update TD-20, GIT, TESTING, PLANS, TEMPLATE and both indexes. Routine work gets PR or handoff evidence. A bounded multi-step task gets a checklist. Use a committed plan for risky delivery, migration, parallel ownership or cross-session handoff. Retain red-green-refactor and green baselines for refactors. Record evidence once, linking to it elsewhere. Replace per-step timestamps with milestone updates. Use five headings covering outcome and acceptance, scope and dependencies, checkpoints, decisions and evidence, and optional rollout and recovery.

   In each index separate implementation (planned, active, merged, superseded or unknown) from remaining verification (owner, check and what it blocks). Verify merges against Git history. Preserve unresolved items, including blocked work, without assuming that a merge proves live acceptance. Reconcile EP-14's contradictory status in the index. Mark FE-07's obsolete instructions superseded at the top, point to `docs/runbooks/ios-release.md` and retain only outstanding device and App Attest checks as actionable. Freeze other historical narratives. Remove duplicate live ownership and dependency listings that can drift. Keep old plan links stable.
5. **Give skills narrow jobs.** Remove the standalone cleanup skill. Use the shared testing and Git guides for routine refactors. Add a mobile UI skill for visible iPhone changes. Select a representative screen, small viewport, default and large text, and realistic edge states. Inspect clipping, native controls and accessibility. Use synthetic data and safe screenshots only. Report simulator observations separately from mocked Jest results and flag anything unavailable. Check whether a native rebuild is needed. Avoid adding a second planning system as a skill.
6. **Automate repeatable steps.** Add `pnpm api:sync` as `pnpm openapi && pnpm --filter @chidock/mobile run api:types`. Preserve both existing drift tests. Add `pnpm docs:check` for local relative links in active Markdown, including nested guides, skills, runbooks, plan rules, template and indexes. Validate plan links and IDs against existing files. Ignore external URLs, code examples, fragments and frozen plan bodies. Report the source path and line for failures. Run the checker and its tests from `scripts/ci/check.sh`. Avoid enforcing word counts or historical formatting.
7. **Make Terraform checks reproducible.** Keep `sh scripts/ci/terraform-check.sh` as the shared entry point. Run formatting, backend-disabled initialization, validation, mocked root and module tests and `terraform/tests/test_roots.py` in a temporary clean copy. Exclude cached Terraform directories, real values, state and overrides, unset inherited Terraform data paths and clean up on failure. Preserve test fixtures and lockfiles. Run `python3 terraform/tests/test_state_moves.py` as a separate Terraform CI step from the original checkout with both historical commits available. Give only the Terraform job full Git history, keep checkout credentials disabled, and preserve job names and read-only permissions. Keep existing shell tests. Replace the duplicated manual recipe with the tested commands. Never initialize a live backend or use cloud credentials.
8. **Review the combined result.** Walk through the cases below from a fresh reader's perspective. Check all changed paths, including `git diff --check origin/main...HEAD` after committing, report baseline failures separately, update this plan and its index entry and prepare a single PR with Summary, Changes and Testing. Explicitly flag the normal deployment triggered by a human merge. Do not mark the branch merged in advance.

## Concrete Steps

Run from the repository root. Verify current main against the fetched remote before branching. If these plan edits are still local and main is current, switching branches carries them along.

```sh
git status --short --branch
git diff -- docs/exec-plans/README.md
git fetch origin main
git rev-parse HEAD origin/main
git switch -c codex/ep-20-agent-workflow origin/main
git cat-file -e '077a799^{commit}'
git cat-file -e 'ab8b615^{commit}'
bash scripts/ci/test-deploy-triggers.sh
pnpm lint
pnpm typecheck
pnpm test
```

Expect matching revisions on main, both historical commits present, and green checks. If main advanced, start from the new tip and carry over only the planned changes. If the branch exists, resume it after checking its base.

For each behavior below, write the focused assertion first, run the indicated command, record the intended failure, implement, rerun and refactor with tests green. Documentation-only edits need review and link checks. No artificial failing test is required for prose.

| Step | Focused command | Expected failure and passing result |
| --- | --- | --- |
| 2 | `node --test --test-name-pattern=worktree scripts/ci/workflow.test.mjs` | Current sensitive copy patterns fail the policy check. Empty or absent rules pass. Synthetic unsafe patterns still fail. |
| 6 | `node --test --test-name-pattern=sync scripts/ci/workflow.test.mjs` | The root scripts lack ordered regeneration. Verify order and failure propagation with stub commands. |
| 6 | `node --test --test-name-pattern=docs scripts/ci/workflow.test.mjs` | Assert the missing CI check first. Then test valid, broken, duplicate-ID and ignored-link examples in temporary fixtures. |
| 7 | `bash scripts/ci/test-terraform-check.sh` | Stub tools expose skipped suites and in-place initialization. Require isolation, correct test calls, history availability, failure propagation and scratch cleanup. Run this test in the Terraform CI job too. |

## Validation and Acceptance

Run all commands below after the focused tests. Expect zero exits and no generated contract diff. Confirm CI invokes the new checks and a deliberately failing fixture exits nonzero. Resolve regressions before handoff. If a prerequisite is unavailable, record the affected check and remaining verification explicitly.

```sh
node --test scripts/ci/workflow.test.mjs
pnpm docs:check
pnpm api:sync
pnpm api:sync
git diff --exit-code HEAD -- docs/api/openapi.json mobile/src/services/api/schema.d.ts
bash scripts/ci/test-terraform-check.sh
sh scripts/ci/terraform-check.sh
bash scripts/ci/check.sh
git diff --check HEAD
git status --short
```

The final CI script requires local Docker/PostGIS or an isolated test database. It includes workspace checks, integration tests and shell regressions. Never run the deployed e2e suite locally. Review the branch diff against main including new files.

- A label fix leads to a failing regression test, the mobile UI skill and a concise handoff without editing an old plan.
- A cleanup follows the Git guide and starts with green tests. A migration starts with the new template and names the human gate and recovery action.
- A merged dependency can unblock development while required device acceptance remains visibly pending. No active guide routes an agent to EAS release, direct prod actions or credential copying.

**Human steps** — Review the combined PR and deployment impact. Only a person merges. Observe normal GitHub Actions results after merge. No agent pushes to main, reruns delivery, applies Terraform or deploys prod.

## Idempotence and Recovery

Rerun checks without touching live resources. Use a new scratch directory per Terraform run. Never reset unrelated work. If a checkpoint regresses, fix or revert its isolated change on the feature branch and rerun affected checks. Keep the previous guides discoverable until replacement links pass. After merge, use a reviewed corrective PR for workflow regressions.

## Artifacts and Notes

- At `81405cc` both historical commits were present. Trigger checks, lint, types and 1,057 baseline tests passed. Localhost tests first hit sandbox EPERM and passed with local network access. The focused worktree test rejected the previous copy patterns and passed with comment-only rules. No tracked setup script required automatic copies.
- Root instructions link to both scoped guides and retain production, privacy and test restrictions. The original guide paths redirect to the scoped copies.
- Checked first-parent merges through #81. PR #48 changed agent rules and the cleanup skill only, so EP-14 review completion remains unknown. Pending rollout and device checks are separate from merge evidence.
- The mobile UI skill passed quick_validate.py with locally available PyYAML. Walkthroughs route label changes to simulator checks, cleanup to green baselines, and migrations to the new template.
- Sync and docs checks first failed on missing scripts and CI wiring. Duplicate plan filenames also reproduced a missed case. All four workflow tests now pass. The live scan caught a bad mobile guide path in the new frontend index, now fixed. Two api:sync runs left both generated files unchanged.
- The isolation harness failed 13 checks on the old script. It now passes, including injected failure and cleanup. Isolated validation passed for 5 roots, 65 Terraform tests and 27 Python wiring checks. The history suite went from one unexpected update to 5 passing tests after checking the exact EP-19 change. No Terraform resources changed.
- An active plan with a broken link initially escaped detection. The regression fixture now checks active and frozen states separately. Final `bash scripts/ci/check.sh` passed with a disposable PostGIS container, including 4 workflow tests, lint, types, 1,057 unit tests, 33 integration tests and the shell suites. `actionlint`, `pnpm docs:check` and `git diff --check` passed. No deployed tests or live operations ran.
- The follow-up tests failed on four absent commands and missing CI wiring. All eight new tooling tests passed, including database startup and test failure cleanup. `pnpm check --changed` selected and passed the full suite. Separate mobile and API runs passed 549 and 282 unit tests respectively. The API scope also passed all 33 integration tests.
- The doctor reported all 11 checks passing with local Docker and Simulator access. A fresh fixture correctly reported missing dependencies. Both plan types generated in a temporary project. The two debugging skills passed the skill validator and link checks. No simulator or live deployment incident was exercised.
- The planning skill passed the skill validator. Both generator commands produced a unique plan, branch suggestion and planned row in a disposable checkout. Documentation links and all 12 workflow and tooling tests passed. No draft was added to either live index.
- Final review fixes. New checks first failed on the missing `.claude/skills` link, missing style step, remaining history suite and missing upload exclusion, then passed. In an offline run Claude Code went from 0 to 4 project skills. The moved style rules reject a fixture with a comment, two `locals` blocks and a `moved` block. The mobile guide went from 1,877 to 884 words, and its names and paths match the code. The full Terraform suite was not rerun locally because approval review was unavailable, so CI must confirm it.

## Interfaces and Dependencies

New commands are `pnpm api:sync`, `pnpm docs:check`, `pnpm check`, `pnpm run doctor`, `pnpm db:test` and `pnpm plan:new`. Skills cover `create-plan`, `mobile-ui-check`, `debug-mobile` and `debug-deployment`. Reuse Node 24, pnpm 11, Bash, Python 3, rsync, Git and the existing Terraform version in CI. No new runtime libraries, application interfaces, cloud resources, secrets or environment variables are required.
