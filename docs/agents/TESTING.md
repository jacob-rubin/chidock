# Testing workflow: red-green-refactor

Use red-green-refactor for every feature, bug fix, and behavior change. Work in small increments, one behavior at a time.

1. **Red — prove the test fails.** Before writing or changing implementation code, add or update a focused automated test that describes the intended behavior. For a bug fix, the test must reproduce the bug. Run the test and confirm it fails because the behavior is missing or incorrect; a setup, import, or syntax error does not count. If it passes immediately, strengthen the test until it exposes the missing behavior.
2. **Green — make it pass.** Write only the implementation needed to pass the failing test, then rerun it. Do not add unrelated behavior or weaken, skip, or delete assertions to get a passing result.
3. **Refactor — improve with tests green.** Once the test passes, improve structure, naming, or duplication without changing behavior. Rerun the relevant tests after refactoring. Before finishing, run the applicable checks, including any plan acceptance commands and resolve regressions.

- Do not write the implementation first and add tests afterward. Repeat the cycle for each additional behavior.
- For a behavior-preserving refactor, first run the existing tests to establish a green baseline. Add characterization tests before editing if the affected behavior lacks coverage, and keep the tests green throughout.
- For infrastructure, configuration, or tooling changes, use an appropriate automated check that demonstrates the intended change; never use commands requiring cloud credentials. Documentation-only and formatting-only edits do not require a failing test. If a meaningful automated check cannot run locally, record the limitation and the alternative validation in the task, plan or handoff before implementation; do not claim an unobserved red or green result.
- Record evidence once in the PR, plan or handoff. Give the focused command, observed failure or green baseline, final result and any exceptions. Link that evidence from other records. Documentation checks run with `pnpm docs:check`. Regenerate API and mobile contracts together with `pnpm api:sync`.

## Test layers

| Layer | Where | Runs | Covers |
| --- | --- | --- | --- |
| Unit | `*/test/**/*.test.ts`, `e2e/test/unit/` | `pnpm test`, locally and in PR checks | Pure logic with fakes, including exact rate limits, malformed feeds, and failure paths |
| Integration | `*/test/integration/` | `pnpm test:integration` against PostGIS in Docker | Schema, grants, writer transactions, and API SQL queries |
| End-to-end | `e2e/test/deployed/` | Only deploy-dev.yml, after smoke | Deployed API serving current Cloud SQL data from scheduled refreshes |
| Smoke | `services/api/scripts/smoke/` | Deployment verification in dev and prod | Health, App Check, and one request per endpoint |
| Manual | `services/api/postman/` | `pnpm postman` or the Postman app, by a person | Hand checks against local or dev |

The end-to-end suite (`test:deployed` in `@chidock/e2e`) runs only from deploy-dev.yml. Never run it from a developer shell, and never add it to `scripts/ci/check.sh`, a root script, a PR workflow, or prod verification. Its helper unit tests run with the normal `pnpm test`.
