---
name: cleanup
description: Make one small, behavior-preserving readability or style cleanup in ChiDock and open a draft PR for review. Use when the user asks for a cleanup or refactor pass, or when the scheduled cleanup automation runs.
---

# Cleanup

Produce one focused cleanup PR that a reviewer can read in a few minutes. Routine cleanup needs no ExecPlan. Behavior, wire values, and deployed infrastructure stay the same.

## Start

1. Read [AGENTS.md](../../../AGENTS.md), then the guides it links that apply to the files you will touch. STYLE.md and TESTING.md always apply; follow [mobile](../../../mobile/AGENTS.md) for the app and [Terraform](../../../terraform/AGENTS.md) for infrastructure. Read [guardrails](../../../docs/agents/GUARDRAILS.md) and [deployment](../../../docs/agents/DEPLOYMENT.md) for infrastructure or delivery.
2. Stop and report the PR if a cleanup PR is already open:
   `gh pr list --repo jacob-rubin/chidock --state open --json number,url,headRefName --jq '.[] | select(.headRefName | startswith("codex/cleanup-"))'`
3. Leave the user's work alone. If the current checkout has uncommitted changes, create a worktree under `~/.codex/worktrees/cleanup-<yyyymmdd>/chidock` instead.
4. `git fetch origin main`, then create `codex/cleanup-<yyyymmdd>-<slug>` from `origin/main`.

## Choose the change

Pick one theme in one area. Favor problems lint cannot catch:

- STYLE.md violations: string-literal unions instead of string enums, repeated `kind === X` checks instead of a `Record<Kind, ...>` lookup, local types that duplicate `@chidock/shared`, comments that restate code.
- Unclear names, long functions, dead code, duplicated logic, confusing test setup.
- `terraform/`: Terraform style violations (comments, more than one `locals` block per file, compact code that is hard to follow).
- `.github/` and `scripts/`: duplicated steps, unclear step or job names, scripts that are hard to follow.

Before choosing, skim recent cleanup PRs (`gh pr list --repo jacob-rubin/chidock --state all --limit 20 --search "head:codex/cleanup-"`) so you don't repeat one or re-propose one the user closed without merging.

Keep the diff under about 300 changed lines. If nothing is clearly worth changing, stop without opening a PR and say what you looked at.

Never change:

- Values that leave the process: API fields, log keys, env var names, database names, workflow `name:` values that branch protection or other workflows depend on.
- Generated files: `docs/api/openapi.json`, `.terraform.lock.hcl`, `pnpm-lock.yaml`.
- `db/schema.sql`, secrets, `.env` files, and `*.tfvars`.
- Terraform resource or module addresses and argument values. A cleanup must not cause anything to be destroyed, recreated, or updated in place.

## Verify

Follow the behavior-preserving refactor flow in TESTING.md: run the relevant tests before editing to get a green baseline, add characterization tests where coverage is missing, then keep them green.

- TypeScript: `pnpm lint`, `pnpm typecheck`, `pnpm test`. Add `pnpm test:integration` when SQL, database, or writer code changes (needs Docker). If Docker isn't running, say so in the Testing section.
- `terraform/`: `sh scripts/ci/terraform-check.sh`, then `python3 terraform/tests/test_state_moves.py` with full history, and `bash terraform/scripts/test-apply.sh` or `test-verify-env.sh` when those scripts change. Never run `terraform plan`, `apply`, or `init` with a backend.
- `.github/`: `actionlint`, plus `pnpm lint` for YAML formatting.

## Open the PR

When publication is authorized, commit with a conventional message such as `refactor(api): ...` or `refactor(terraform): ...`, push the branch, and open a draft PR:

`gh pr create --repo jacob-rubin/chidock --draft --base main --body-file <tmp file>`

The body has Summary (what was hard to read and why the new version is clearer), Changes, and Testing (baseline and final results of each check). If pushing a `.github/workflows` change is rejected because the token lacks the `workflow` scope, stop and report it. Never merge the PR, push to main or rerun delivery.
