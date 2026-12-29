# Branches and pull requests

Preserve the user's checkout and unrelated edits. Follow [planning guidance](../exec-plans/PLANS.md) to choose a record. Routine changes and cleanups can use a descriptive feature branch without a committed plan. Start a new plan branch from current main and keep one plan per branch and PR.

## Scope

Keep related fixes on the current branch while the task is active. Flag independent work for a separate PR before mixing it into the diff.

For an active plan, follow its scope and shared integration points. Record owner-requested additions on the current branch with their rationale. If you independently find a necessary change outside the agreed scope, pause that change and record why in the plan and handoff.

Use the package manager for `pnpm-lock.yaml`. Install compatible releases within agreed major versions, using Expo install for mobile packages. Resolve lockfile conflicts by regenerating from main with the merged manifests. Never hand-edit it.

## Publication

When authorized to publish, push the feature branch and open your own PR against main with Summary, Changes and Testing. Summarize or link [test evidence](TESTING.md). Follow [guardrails](GUARDRAILS.md) and [deployment rules](DEPLOYMENT.md). Leave merging to a person.
