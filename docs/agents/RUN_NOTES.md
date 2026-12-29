# Run notes

Use the [run-notes skill](../../.agents/skills/run-notes/SKILL.md) to maintain these workarounds. Remove fixed advice. Review on the next update after two weeks or when the list reaches 15 notes.

Last reviewed 2026-12-23.

## Sandbox

- **`CoreSimulatorService connection became invalid`** A restricted sandbox can block the simulator. Compare `pnpm run doctor mobile` with and without simulator access before troubleshooting Xcode. (2026-12-22)
- **`Could not resolve host`** Check network access. In a new worktree, `pnpm install --offline --frozen-lockfile` needs a populated, accessible store. For `ERR_PNPM_NO_OFFLINE_TARBALL`, check `pnpm store path` and retry with store or network access. (2026-12-22)
- **`listen EPERM` or `connect EPERM 127.0.0.1`** Some service tests open local ports. In a sandbox that blocks them, run `pnpm check` with loopback and Docker access from the first try. (2026-12-23)
- **Database checks stop after unit tests** Run `pnpm run doctor api` with Docker access. If Docker Desktop is stopped, `docker desktop start` starts it before rerunning the checks. (2026-12-23)
- **`pnpm exec` starts an install and fails** In a sandbox without network access this can also remove installed packages. Run `pnpm install --frozen-lockfile` with network access, then call the tool from `node_modules/.bin`. (2026-12-24)
- **Doctor reports Node below 24** A Linux sandbox may ship an older Node without nvm. Unpack the Node 24 Linux tarball from nodejs.org into a user directory, put its `bin` first on `PATH` for each command, then run `pnpm install --frozen-lockfile`. (2026-12-27)

## Shell

- **`zsh: no matches found`** One unmatched wildcard stops the whole command. Quote patterns in options, such as `grep --include='*.ts'`. List files with `rg --files -g '<pattern>'`. (2026-12-23)

## Claude Code

- **`/run-notes` works but the reminder is missing** Starting in a subdirectory can skip project settings. Start `claude` at the repo root and check `/hooks` for the Bash `PostToolUseFailure` hook. (2026-12-23)

## Codex

- **A new or edited hook does nothing.** Check the loaded source and trust status in Settings → Hooks or CLI `/hooks`. Linked worktrees can load definitions from the main checkout. The reminder script must also exist in the active checkout. (2026-12-22)
