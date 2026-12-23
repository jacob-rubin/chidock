# Run notes

Problems earlier runs hit with tools, the sandbox and the workflow, and what works. Agents add to this with [`$run-notes`](../../.agents/skills/run-notes/SKILL.md). Delete a note once its cause is fixed.

## Sandbox

- **`CoreSimulatorService connection became invalid`** The sandbox blocks the simulator, not a broken Xcode. Run `xcrun simctl` and Metro outside it from the first try. (2026-12-22)
- **`Could not resolve host`** The sandbox has no network. Run the command outside it. To install in a new worktree, `pnpm install --offline --frozen-lockfile` uses the local store. (2026-12-22)

## Shell

- **`zsh: no matches found`** One unmatched wildcard stops the whole command. List files with `rg --files -g '<pattern>'`. (2026-12-22)

## Codex

- **A new or edited hook does nothing.** Codex skips it until a person trusts it with `/hooks`. A linked worktree uses the main checkout's `.codex/hooks.json`, so a hook that exists only on a worktree's branch never loads. (2026-12-22)
