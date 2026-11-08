# Testing workflow: red-green-refactor

Use red-green-refactor for every feature, bug fix, and behavior change. Work in small increments, one behavior at a time.

1. **Red — prove the test fails.** Before writing or changing implementation code, add or update a focused automated test that describes the intended behavior. For a bug fix, the test must reproduce the bug. Run the test and confirm it fails because the behavior is missing or incorrect; a setup, import, or syntax error does not count. If it passes immediately, strengthen the test until it exposes the missing behavior.
2. **Green — make it pass.** Write only the implementation needed to pass the failing test, then rerun it. Do not add unrelated behavior or weaken, skip, or delete assertions to get a passing result.
3. **Refactor — improve with tests green.** Once the test passes, improve structure, naming, or duplication without changing behavior. Rerun the relevant tests after refactoring. Before finishing, run the checks required by the ExecPlan's Validation and Acceptance section and resolve regressions.

- Do not write the implementation first and add tests afterward. Repeat the cycle for each additional behavior.
- For a behavior-preserving refactor, first run the existing tests to establish a green baseline. Add characterization tests before editing if the affected behavior lacks coverage, and keep the tests green throughout.
- For infrastructure, configuration, or tooling changes, use an appropriate automated check that demonstrates the intended change; never use commands requiring cloud credentials. Documentation-only and formatting-only edits do not require a failing test. If a meaningful automated check cannot run locally, record the limitation and the alternative validation in the ExecPlan before implementation; do not claim an unobserved red or green result.
- Keep evidence in the ExecPlan's Progress and Artifacts and Notes, and summarize it in the pull request's Testing section: the test/check command, the expected failure observed before implementation, and the passing result afterward. State any exception and its reason explicitly.

## Test layers

| Layer | Where | Runs | Covers |
| --- | --- | --- | --- |
| Unit | `*/test/**/*.test.ts`, `e2e/test/unit/` | `pnpm test`, locally and in PR checks | Pure logic with fakes, including exact rate limits, malformed feeds, and failure paths |
| Integration | `*/test/integration/` | `pnpm test:integration` against the Firestore emulator | One service against real Firestore behavior |
| End-to-end | `e2e/test/deployed/` | Only Cloud Deploy dev verification, after refresh and smoke | Deployed refresh job, dev Firestore, and API together, read-only |
| Smoke | `services/api/scripts/smoke/` | Deployment verification in dev and prod | Health, App Check, and one request per endpoint |
| Manual | `services/api/postman/` | `pnpm postman` or the Postman app, by a person | Hand checks against local or dev |

The end-to-end suite (`test:deployed` in `@chidock/e2e`) runs only from Cloud Deploy's dev verification. Never run it from a developer shell, and never add it to `scripts/ci/check.sh`, a root script, a PR workflow, or prod verification. Its helper unit tests run with the normal `pnpm test`.
