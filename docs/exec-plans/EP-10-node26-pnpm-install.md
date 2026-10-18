# EP-10: Node 26 pnpm install compatibility

- **Depends on:** EP-00 (done)
- **Branch:** `codex/ep-10-node26-install`
- **Owns:** `pnpm-workspace.yaml`, `docs/exec-plans/EP-10-node26-pnpm-install.md`, this plan's row in `docs/exec-plans/README.md`
- **May also edit:** nothing else
- **Human steps:** No

## Purpose / Big Picture

On Node.js 26, contributors can run `pnpm install` without an extra command-line override. The root config will allow pnpm to install dependencies whose declared Node engine ranges do not include Node 26, while the root package continues to declare its supported Node version.

## Progress

- [x] (2026-10-18 22:18Z) Confirmed EP-00 is done and created `codex/ep-10-node26-install` from the checked-out `main` commit.
- [x] (2026-10-18 22:18Z) Confirmed pnpm 11 reads `engineStrict` from `pnpm-workspace.yaml`, where the pre-change value was `true`; EP-01 records the Node 26 failure from `superstatic@10.0.0` (`20 || 22 || 24`).
- [x] (2026-10-18 22:19Z) Set workspace `engineStrict` to false; restored `.npmrc` unchanged after confirming pnpm 11 ignores engine settings there.
- [x] (2026-10-18 22:19Z) Verified effective config and completed a frozen-lockfile install on Node 26 without a command-line engine override; lockfile is unchanged.
- [x] (2026-10-18 22:19Z) Recorded validation evidence and marked this plan done.

## Surprises & Discoveries

- EP-01's `pnpm install` on Node 26 failed with `ERR_PNPM_UNSUPPORTED_ENGINE` for `superstatic@10.0.0`, pulled in by `firebase-tools`. Its engine range is `20 || 22 || 24`, while the environment is Node 26.11.1. The install required `--config.engine-strict=false`.
- pnpm 11 reads workspace settings from `pnpm-workspace.yaml`; changing `.npmrc` did not affect `pnpm config get engineStrict`, which remained `true`. The effective setting was corrected in the workspace file.

## Decision Log

- Decision: set `engineStrict: false` in the root `pnpm-workspace.yaml`. Rationale: pnpm 11 reads workspace settings from that file and only reads registry and authentication settings from `.npmrc`; this allows the Node 26 install while preserving the existing `.npmrc` value. Date: 2026-10-18.

## Outcomes & Retrospective

Completed 2026-10-18. The root workspace config now allows dependency engine ranges that omit Node 26, and `pnpm install --frozen-lockfile` completes on Node 26 without an override. No lockfile or package version changes were needed. The key discovery was that pnpm 11 reads this setting from `pnpm-workspace.yaml`, not `.npmrc`.

## Context and Orientation

The root `package.json` declares Node `>=24`; pnpm 11 reads workspace settings from `pnpm-workspace.yaml`. EP-00 enabled strict engine checks there. EP-01 found that a transitive `firebase-tools` dependency, `superstatic@10.0.0`, rejects Node 26 even though ChiDock's own declared range accepts it. The workspace file explicitly notes that pnpm 11 reads only registry and authentication settings from `.npmrc`. EP-00 is done, and the repo's machine prerequisites say Node 26 is available for local development.

## Plan of Work

Change only `engineStrict` in the root `pnpm-workspace.yaml` from `true` to `false`; keep `.npmrc` unchanged. Verify pnpm reads the new value and run an install on Node 26 to demonstrate that the dependency engine warning no longer blocks installation. No package versions or lockfile contents should change.

## Concrete Steps

From the repository root:

```sh
pnpm config get engineStrict
pnpm install
```

The first command must print `false`. The install must exit 0 on Node 26 without `--config.engine-strict=false`, and the lockfile must remain unchanged.

## Validation and Acceptance

This is a package-manager configuration change, so a failing unit test is not applicable. The pre-change effective config is the focused red check: `pnpm config get engineStrict` prints `true`, and EP-01 records the install error from `superstatic@10.0.0`. After the edit:

- `pnpm config get engineStrict` prints `false`.
- `pnpm install` exits 0 on Node 26 without an engine-strict override.
- `git diff --exit-code -- pnpm-lock.yaml` succeeds.

## Idempotence and Recovery

Changing the setting is idempotent. Re-running the install is safe and must not change the lockfile. To restore the previous behavior, change `engineStrict` in `pnpm-workspace.yaml` back to `true`.

## Artifacts and Notes

Pre-change observation: `pnpm config get engineStrict` printed `true`; `node --version` printed `v26.11.1`; `pnpm --version` printed `11.25.0`. A first attempt to change `.npmrc` confirmed pnpm 11 ignores engine settings there; `pnpm config list` showed the workspace setting as `engineStrict: true`. EP-01 records that `pnpm install` needed `--config.engine-strict=false` because of `superstatic@10.0.0`.

Validation evidence (2026-10-18, Node.js 26.11.1, pnpm 11.25.0):

```text
Pre-change: pnpm config get engineStrict -> true
Post-change: pnpm config get engineStrict -> false
pnpm install --frozen-lockfile -> exit 0 (687 packages reused; no downloads)
pnpm install -> exit 0 (Already up to date; pnpm 11.25.0)
git diff --exit-code -- pnpm-lock.yaml -> exit 0
git diff --check -> exit 0
```

## Interfaces and Dependencies

- Depends on: EP-00 (root pnpm configuration and workspace setup; status `done`).
- Package manager: pnpm 11.25.0.
- Runtime used for validation: Node.js 26.11.1.
- Config interface: root `pnpm-workspace.yaml` key `engineStrict`.
- No new packages, environment variables, cloud resources, or APIs.
