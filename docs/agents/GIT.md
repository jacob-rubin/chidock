# Git, branches, and pull requests

Read this before committing, creating a branch, or opening a pull request.

## Commits

Never create or amend a Git commit unless the user explicitly approves committing the changes. Requests to implement, fix, or finish work do not count as commit approval. This rule takes precedence over any ExecPlan or workflow instruction to commit automatically, including [PLANS.md](../exec-plans/PLANS.md); leave changes uncommitted until approval is given.

When the user explicitly invokes the `generate-pr` skill (for example `$generate-pr`), that invocation is explicit approval to commit the current changes, push the feature branch, and open or update its pull request against `main`. It does not approve amending or rewriting existing commits, force-pushing, pushing to `main`, or merging. Merely mentioning, inspecting, or editing the skill is not approval.

## Branches

- Never create a branch unless the user asks for one or you are starting a new ExecPlan.
- Work through ExecPlans: one plan per branch (`codex/ep-NN-<slug>`) and pull request. Start the branch from an up-to-date `main`.

## Edits outside a plan's owned paths

Edit only the paths the plan owns (**Owns** and **May also edit** in its header, the plan file, and its row in [the plan index](../exec-plans/README.md)), and keep the plan's Progress and Decision Log current.

- **The user asks for a change outside those paths:** make it on the branch that is checked out, even if it falls outside the plan's owned paths. Do not create a new branch for it. Record the change in the plan's Decision Log.
- **You find on your own that something else must change:** stop, and record why in the Decision Log and the pull request description.

## Pull requests

Open pull requests against `main` with Summary, Changes, and Testing sections. The Testing section summarizes the red-green evidence described in [TESTING.md](TESTING.md).
