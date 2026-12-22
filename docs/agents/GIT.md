# Git, branches, and pull requests

Read this before creating a branch or opening a pull request.

## Branches

- Start new work from an up-to-date `main` on a new branch and open a pull request against `main` rather than committing directly to `main`.
- For ExecPlans, use one plan per branch (`codex/ep-NN-<slug>` or `codex/fe-NN-<slug>`) and pull request.
- For standalone bug fixes and ad-hoc requests, create a short descriptive branch (for example `fix/<slug>` or `codex/<slug>`).

## Edits outside a plan's owned paths

Edit only the paths the plan owns (**Owns** and **May also edit** in its header, the plan file, and its row in [the plan index](../exec-plans/README.md)), and keep the plan's Progress and Decision Log current.

- **The user asks for a change outside those paths:** either make it on the branch that is checked out (and record the change in the plan's Decision Log) or create a separate branch and pull request.
- **You find on your own that something else must change:** stop, and record why in the Decision Log and the pull request description.

## Pull requests

Agents may create branches, push them, and open pull requests against `main`. Include Summary, Changes, and Testing sections. The Testing section summarizes the red-green evidence described in [TESTING.md](TESTING.md).
