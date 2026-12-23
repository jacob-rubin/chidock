# Working with agents

A one-page reminder for people. Agents follow [AGENTS.md](../AGENTS.md) and the guides it links. If this page disagrees with them, they win.

## What to ask for

| You want to | Ask for |
| --- | --- |
| Fix a bug or make a small change | Just describe it. The evidence goes in the PR. |
| Build something with a few steps | Describe it and ask for a checklist first |
| Do something risky, or spread over several sessions | `$create-plan` and a description. It stops at the plan so you can review it. |
| Start a planned piece of work | "Implement EP-21" |
| Check a visual change in the simulator | `$mobile-ui-check` |
| Find out why the app, simulator or Metro is misbehaving | `$debug-mobile` |
| Find out why a deployment or TestFlight build failed | `$debug-deployment` |
| Tidy up what agents have learned from past runs | "Review the run notes" with `$run-notes` |

Type skills with `$` in Codex and `/` in Claude Code. Agents can also pick one themselves when the task fits.

## Commands

| Command | Use it to |
| --- | --- |
| `pnpm check --changed` | Check what your changes affect |
| `pnpm check` | Run everything. Add `mobile`, `api` or `terraform` for one area. |
| `pnpm run doctor` | Find setup problems. Plain `pnpm doctor` is a different, built-in command. |
| `pnpm db:test` | Run the database tests in a throwaway container |
| `pnpm api:sync` | Regenerate the API contract and the app's types |
| `pnpm docs:check` | Find broken links and plan index mistakes |
| `pnpm plan:new "Title"` | Start a blank plan. Put `--frontend` before the title for iOS. |

The full check, the API check and `pnpm db:test` need Docker running. [Testing](agents/TESTING.md) has the details.

## What only you do

- Merge PRs. Merging backend, shared package, CI or root `package.json` changes deploys to dev and then prod. Merging app or shared package changes sends a build to TestFlight.
- Apply Terraform, and handle secrets and accounts.
- Do the checks listed as remaining in the [backend](exec-plans/README.md) and [iOS](exec-plans/frontend/README.md) plan indexes.
- Trust hooks. Codex skips the one in `.codex/hooks.json` until you approve it with `/hooks`, and again after each change to that file.

Agents may deploy to dev without asking. See [deployment](agents/DEPLOYMENT.md).

## Where to change a rule

| To change | Edit |
| --- | --- |
| A rule for every task | [AGENTS.md](../AGENTS.md) |
| iOS or Terraform conventions | [mobile/AGENTS.md](../mobile/AGENTS.md) or [terraform/AGENTS.md](../terraform/AGENTS.md) |
| When to write a plan | [PLANS.md](exec-plans/PLANS.md) |
| How a skill works | Its `SKILL.md` in `.agents/skills/`. Claude Code reads the same files. |
| When Codex is reminded to write a run note | `.codex/hooks/run-notes.mjs`. Claude Code doesn't run it. |
| A lasting technical choice | [Technical decisions](TECHNICAL_DECISIONS.md) |

Two plans started on separate branches can get the same number. If that happens, rename one before merging.
