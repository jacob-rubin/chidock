# Testing workflow: red-green-refactor

Use red-green-refactor for every feature, bug fix, and behavior change. Work in small increments, one behavior at a time.

1. **Red — prove the test fails.** Before writing or changing implementation code, add or update a focused automated test that describes the intended behavior. For a bug fix, the test must reproduce the bug. Run the test and confirm it fails because the behavior is missing or incorrect; a setup, import, or syntax error does not count. If it passes immediately, strengthen the test until it exposes the missing behavior.
2. **Green — make it pass.** Write only the implementation needed to pass the failing test, then rerun it. Do not add unrelated behavior or weaken, skip, or delete assertions to get a passing result.
3. **Refactor — improve with tests green.** Once the test passes, improve structure, naming, or duplication without changing behavior. Rerun the relevant tests after refactoring. Before finishing, run the applicable checks, including any plan acceptance commands, and resolve regressions.

- Do not write the implementation first and add tests afterward. Repeat the cycle for each additional behavior.
- For a behavior-preserving refactor, first run the existing tests to establish a green baseline. Add characterization tests before editing if the affected behavior lacks coverage, and keep the tests green throughout.
- For infrastructure, configuration, or tooling changes, use an appropriate automated check that demonstrates the intended change; never use commands requiring cloud credentials. Documentation-only and formatting-only edits do not require a failing test. If a meaningful automated check cannot run locally, record the limitation and the alternative validation in the task, plan or handoff before implementation; do not claim an unobserved red or green result.
- Record evidence once in the PR, plan or handoff. Give the focused command, observed failure or green baseline, final result and any exceptions. Link that evidence from other records. Documentation checks run with `pnpm docs:check`. Regenerate API and mobile contracts together with `pnpm api:sync`.

## Local checks

Before installing, `node scripts/doctor.mjs` checks a fresh worktree without triggering a pnpm install. After setup use `pnpm run doctor` from the root. Bare `pnpm doctor` belongs to pnpm. Both ChiDock entry points accept `mobile`, `api` or `terraform` to check common dependencies and the selected area's prerequisites. Failures include inaccessible tools and exit nonzero. The doctor does not install or repair anything.

| Command | Coverage |
| --- | --- |
| `pnpm check` | Workflow and docs checks, lint, types, unit tests, isolated integration tests, shell regressions and Terraform checks |
| `pnpm check mobile` | Repo lint, mobile types and Jest. Follow the [mobile guide](../../mobile/AGENTS.md) for native and visual checks |
| `pnpm check api` | Repo lint, API types and unit tests, then all PostGIS integration tests |
| `pnpm check terraform` | [Isolated validation](../../terraform/README.md#credential-free-validation), style rules, mocked tests and Terraform shell regressions. Needs provider downloads |
| `pnpm db:test` | Docker publishes PostGIS on a random loopback port, overrides the test database URL for this run and stops its own container on exit |

`pnpm check --changed` compares commits since the merge base with local `origin/main` (fallback `main`) and includes staged, unstaged and untracked paths. Package changes include downstream workspace consumers. Database changes include shared and its consumers. Contract changes check API and mobile. Markdown selects the documentation check. Unknown paths or missing history select the full suite. CI still runs its complete checks against the provided PostGIS service.

## Test layers

| Layer | Where | Runs | Covers |
| --- | --- | --- | --- |
| Unit | `*/test/**/*.test.ts`, `e2e/test/unit/` | `pnpm test`, locally and in PR checks | Pure logic with fakes, including exact rate limits, malformed feeds, and failure paths |
| Integration | `*/test/integration/` | `pnpm test:integration` against PostGIS in Docker | Schema, grants, writer transactions, and API SQL queries |
| End-to-end | `e2e/test/deployed/` | Only deploy-dev.yml, after smoke | Deployed API serving current Cloud SQL data from scheduled refreshes |
| iOS end-to-end | `mobile/.maestro/` | `pnpm e2e:ios` on a Mac, or the `ios-release` workflow in Codemagic, where a failure stops the release | The real app in a simulator with stubbed API responses. Covers a full ride, reopening the app, ending early and a dropoff that fills up |
| Smoke | `services/api/scripts/smoke/` | Deployment verification in dev and prod | Health, App Check, and one request per endpoint |
| Manual | `services/api/postman/` | `pnpm postman` or the Postman app, by a person | Hand checks against local or dev |

The iOS end-to-end tests need Xcode and Java 17 or later. The first run downloads Maestro. After a native change run `pnpm ios` first, because the runner reuses `mobile/ios`. `--skip-build` reuses the last app build. Add flow names to run only those flows, for example `pnpm e2e:ios --skip-build full-ride`. The simulator opens in Device Hub so you can watch. Add `--headless` to hide it, as Codemagic does.

Each file in `mobile/.maestro/` is one flow, and `steps/` holds the steps they share. `mobile/e2e/stubs.ts` answers API calls from the fixtures in `mobile/test/fixtures/trip.ts`. Only builds made by `mobile/e2e/run.sh` include it. These tests send no HTTP requests, so the client and API tests cover those.

The runner prints flow names and times only and deletes Maestro's logs, because they contain locations, searches and destinations. Do not run `maestro` directly, because it keeps those logs in your home folder.

To debug a failing flow, don't save screenshots or screen contents. Run it by name and watch it in Device Hub. If you can't watch, put shorter variants in temporary flow files, see which ones pass with `--skip-build` and delete them afterwards. Keep the Mac awake, because a flow can fail if the Mac sleeps.

If a button in an alert has the same label as one behind it, Maestro can tap the wrong one. `index: 0` picks the one highest on the screen, as in `end-trip-early.yaml`.

The end-to-end suite (`test:deployed` in `@chidock/e2e`) runs only from deploy-dev.yml. Never run it from a developer shell, and never add it to `scripts/ci/check.sh`, a root script, a PR workflow, or prod verification. Its helper unit tests run with the normal `pnpm test`.
