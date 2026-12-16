# EP-18: BigQuery station history

- **Depends on:** EP-17 (merged to `main`; its remaining human steps do not block this plan, see Decision Log)
- **Branch:** `codex/ep-18-bigquery-history-v2`, started from `main` at `5e49fa7`
- **Owns:** `services/refresh-job/**`; `db/**`; `packages/shared/test/integration/schema.int.test.ts`; `terraform/modules/bigquery/**` (new); `terraform/modules/environment/**`; `terraform/tests/**`; `docs/ARCHITECTURE.md`, `docs/TECHNICAL_DECISIONS.md`, and `terraform/README.md`; `pnpm-lock.yaml` (through `pnpm add` only)
- **May also edit:** `pnpm-workspace.yaml` (only an `allowBuilds` entry that `pnpm add` asks for)
- **Human steps:** Yes (dev and prod Terraform applies, deployment and promotion, and the `db/schema.sql` rerun that drops the Cloud SQL `history` table)

## Purpose / Big Picture

The product spec (`docs/PRODUCT_SPEC.md`) keeps each station's latest state in the Cloud SQL table `snapshots` and its change history in BigQuery. Today both live in Cloud SQL: the one statement that writes `snapshots` also inserts the changed stations into a Cloud SQL `history` table, which grows forever on the 10 GB database disk. History is only for debugging and occasional analysis, so this plan keeps the BigQuery side as small as it can be.

After this plan, each refresh still writes `snapshots` in one statement that returns the changed stations. Right after that statement, if `HISTORY_TABLE` is set, the refresh service sends those rows to the BigQuery table `chidock.history` with one streaming insert. If the insert fails, the service logs a `history_write_failed` warning and the run still succeeds. There are no retries, no alert, and no copy of the old Cloud SQL rows. Dev and prod both get the dataset. The Cloud SQL `history` table is dropped, and its rows are discarded.

To see it working: in dev, `bq query --use_legacy_sql=false 'SELECT count(*) FROM chidock.history WHERE fetched_at > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 10 MINUTE)'` returns a positive count, `SELECT to_regclass('history')` in Cloud SQL Studio returns null, and `terraform/scripts/verify-env.sh dev` still passes.

## Progress

- [x] (2026-12-16 02:47Z) Schema: red, "drops a leftover history table" failed with `expected 'history' to be null`. Green: shared integration tests 7 passed after `DROP TABLE IF EXISTS history`.
- [x] (2026-12-16 02:48Z) Snapshot statement: red, all 10 refresh-job integration tests failed with `relation "history" does not exist`. Green: 10 passed after removing the `recorded` CTE.
- [x] (2026-12-16 02:50Z) History insert: installed `@google-cloud/bigquery` 9.7.2. Red: 6 failures (`expected undefined to be 'chidock.history'`, and `not implemented` from the stubs). Green: refresh-job unit tests 33 passed, and `tsc` was clean.
- [x] (2026-12-16 02:51Z) Refresh: red, `history.int.test.ts` failed with `expected [] to deeply equal [ 6 ]`. Green: refresh-job integration tests 11 passed after `refresh()` called `appendHistory`.
- [x] (2026-12-16 02:54Z) Terraform: red, `bigquery.tftest.hcl` failed with `Reference to undeclared resource`. `test_roots.py` failed 4 times (refresh env missing `HISTORY_TABLE`) with 4 errors (no BigQuery resources). Green: bigquery 1 run, environment 25, `test_roots.py` 24, and `test_state_moves.py` 5 passed. The composition assertion and the state-move created set were written before the configuration but not run red on their own; `test_roots.py` covered the same wiring.
- [x] (2026-12-16 02:55Z) Fixed `TRUNCATE snapshots, history` in the API station repository integration test, outside this plan's paths (Decision Log). Red: the recorded-selection tests failed. Green: 14 passed.
- [x] (2026-12-16 02:56Z) Updated `docs/TECHNICAL_DECISIONS.md` (TD-31 superseded, TD-33), `docs/ARCHITECTURE.md`, and `terraform/README.md` (BigQuery history cutover).
- [x] (2026-12-16 02:56Z) `bash scripts/ci/check.sh` exited 0, `sh scripts/ci/terraform-check.sh` exited 0, `terraform fmt -check -recursive terraform` passed, and the local refresh acceptance passed. Set the index row to `in progress`.
- [ ] (Human) Dev: apply, merge, confirm BigQuery rows, rerun the schema, and verify.
- [x] (2026-12-16 13:50Z) Station name on `codex/ep-18-history-station-name`: red, the snapshot tests "returns every station on the first write" and "stores every station field in its own column" failed without `name`, and `bigquery.tftest.hcl` failed its schema assertion. Green: refresh-job integration 11 and unit 31 passed, and the bigquery module test passed.
- [ ] (Human) Station name, dev then prod: apply Terraform (the plan must update `chidock.history` in place), then deploy, then confirm new rows have a name.
- [ ] (Human) Prod: apply, promote, confirm BigQuery rows, rerun the schema, and verify. Set the index row to `done`.

## Surprises & Discoveries

Found on this branch: inside the agent sandbox, Terraform's provider plugin failed its handshake, and localhost and Docker connections were blocked. Terraform tests, Vitest runs that open sockets, and `scripts/ci/check.sh` therefore ran outside the sandbox with approval. In `bigquery.tftest.hcl`, an unset `clustering` is `null`, so the test checks `== null` instead of `length(...) == 0`. An earlier implementation on `codex/ep-18-bigquery-history` found two things that may recur:

- Vitest could not load the `@opentelemetry/api` ESM build that `@google-cloud/bigquery-storage` pulled in (`Cannot find module .../build/esm/baggage/utils`), although plain Node loaded it. This plan uses `@google-cloud/bigquery` instead. If Vitest fails the same way, load the client with `await import('@google-cloud/bigquery')` inside `appendHistory` and record it here.
- `pnpm add` wrote the placeholder `core-js: set this to true or false` under `allowBuilds` in `pnpm-workspace.yaml`, which broke later pnpm commands. Setting it to `false` fixed it; core-js's install script only prints a message.

## Decision Log

- Decision: keep `snapshots` and its single statement in Cloud SQL, and move only history to BigQuery. The BigQuery insert runs after the statement and is not part of it. Rationale: the owner's product spec. Readers never see a half-applied refresh, and a history failure cannot block fresh station data. Date: 2026-12-14.
- Decision: keep the BigQuery side minimal. History is for debugging and occasional analysis. This drops several things from the earlier design: the Storage Write API client, retries, the `history_write_failed` log metric and alert, the one-time copy of Cloud SQL history, clustering, table deletion protection, the `HISTORY_TABLE` format check, the separate no-op writer class, and the `<->` nearest-station change. Rationale: the owner's request. The owner's product spec was updated on this branch to match. That file is outside this plan's paths, so the change is recorded here (`docs/agents/GIT.md`). Date: 2026-12-15.
- Decision: create the BigQuery dataset in both dev and prod. Rationale: `docs/agents/GUARDRAILS.md` forbids on/off toggles, and both roots call the same environment module. Dev also runs the history insert before prod does, and dev's five-minute cadence keeps its cost near zero. Date: 2026-12-15.
- Decision: insert with `@google-cloud/bigquery` `table.insert(rows)` (the streaming `insertAll` API). Rationale: it is one REST call with no gRPC client and no stream setup. Streaming inserts bill each row as at least 1 KB at $0.05 per GB, about $0.05 per million rows. At a few hundred changed stations a minute in prod, that is a few dollars a year. The client adds a random `insertId` to each row, so BigQuery drops some accidental duplicates. Date: 2026-12-15.
- Decision: make one insert attempt. On failure, log `history_write_failed` at `WARNING` with `changedCount` and the error message, never the rows, and let the run answer `204`. Rationale: a missed minute of history does not matter for analysis. The next run compares against the committed snapshot, so a missed change stays missed. Date: 2026-12-15.
- Decision: `HISTORY_TABLE` holds `<dataset>.<table>`, set by Terraform to `chidock.history`. The BigQuery client takes its project from Application Default Credentials, which on Cloud Run is the service's own project. When the variable is unset, the service skips history, so local runs and tests need no Google credentials. There is no format check, because a bad value shows up as a `history_write_failed` warning. Date: 2026-12-15.
- Decision: the dataset is `chidock` in `us-central1`. The table is `history`, partitioned by `MONTH` on `fetched_at`, with seven `REQUIRED` columns and `deletion_protection = false` in both environments. There is no clustering. Rationale: the spec's table and region. A monthly partition is one block, and it keeps time-range queries from scanning the whole table. Analysis data does not need protection. Date: 2026-12-15.
- Decision: grant `roles/bigquery.dataEditor` on the `chidock` dataset to `chidock-refresh` only. Rationale: the spec makes the refresh service's account the only writer. The developer queries the data as project owner. Date: 2026-12-15.
- Decision: do not copy the existing Cloud SQL history. Drop the table once the new code is serving. Rationale: the owner's choice. History restarts in BigQuery at the first deployment. The old image still inserts into Cloud SQL `history`, so the table must not be dropped before the new image serves. Date: 2026-12-15.
- Decision: accept that two overlapping runs can insert the same change twice. Rationale: `changed` is read before the upsert. Without the Cloud SQL primary key and `ON CONFLICT DO NOTHING`, both runs report the change. Max instances and concurrency are both 1, so overlaps are rare, duplicates carry identical values, and the newest-row-per-station query gives the same answer. The concurrent-write integration test now checks only `snapshots`. Date: 2026-12-15.
- Decision: leave ordering nearest stations by `location <-> point` out of this plan. The spec sentence stays, for a later plan. Rationale: it has nothing to do with BigQuery. The earlier attempt showed it also forces every distance onto the sphere so the order and the returned meters agree. Date: 2026-12-15.
- Decision: start before EP-17 is `done`. Rationale: the owner asked on 2026-12-14 for this plan to proceed ahead of EP-17's human steps. EP-17's code is merged to `main`. Date: 2026-12-15.
- Decision: restart this plan on `codex/ep-18-bigquery-history-v2`, started from `main` at `5e49fa7` after EP-17 merged. The earlier implementation stays on `codex/ep-18-bigquery-history` for reference. Rationale: the owner asked for the plan alone on a new branch, and EP-17 was simplified before merge, so the earlier code no longer fits. Date: 2026-12-15.
- Decision: change `TRUNCATE snapshots, history` to `TRUNCATE snapshots` in `services/api/test/integration/stationRepository.int.test.ts`, which is outside this plan's paths. Rationale: dropping the Cloud SQL `history` table broke the test's setup, so every recorded-selection test failed. The fix is that one statement. Found during implementation, recorded here and in the pull request per `docs/agents/GIT.md`. Date: 2026-12-16.
- Decision: fold `openHistoryTable` into `appendHistory(rows, historyTable)`, which splits `dataset.table` and builds the client inline. Tests mock `@google-cloud/bigquery` itself. Rationale: the owner found the separate function and `HistoryTable` interface more structure than one insert needs, and the old `indexOf` slice mangled a value without a dot. Date: 2026-12-16.
- Decision: add the station's current `name` to each history row, as a `NULLABLE` `STRING` column appended last to `chidock.history`. A rename alone still adds no row. Rationale: the owner wants readable analysis without joining Cloud SQL. BigQuery can add a column to a table with rows only if it is nullable, and appending it keeps the provider's schema change in place; rows written before the change have a null name. Date: 2026-12-16.

## Outcomes & Retrospective

The refresh service now writes `snapshots` without touching a Cloud SQL `history` table. After each write it inserts the changed stations into BigQuery `chidock.history` once, when `HISTORY_TABLE` is set, and logs `history_write_failed` as a warning on failure. `db/schema.sql` drops the Cloud SQL table. Terraform declares the BigQuery API, dataset, monthly-partitioned table, writer grant, and `HISTORY_TABLE` in both environments. The live applies, deployment, and schema rerun remain human steps. The only surprise was the API integration test that still truncated `history`.

## Context and Orientation

ChiDock helps Chicago riders find a Divvy bike and an open dock. A **refresh** fetches Divvy's two GBFS (General Bikeshare Feed Specification) feeds, merges them, and writes one row per station. It runs in the private Cloud Run service `chidock-refresh` on Google's Functions Framework. Cloud Scheduler calls it with `POST /` every minute in prod and every five minutes in dev (TD-32). The API service `chidock-api` only reads `snapshots`, and only the refresh service calls Divvy or writes station data (`docs/agents/GUARDRAILS.md`).

Terms used here:

- **BigQuery:** Google's analytics warehouse. A **dataset** groups tables in one location. A table **partitioned by month** on `fetched_at` stores each month separately, so a query over a time range reads less.
- **Streaming insert:** BigQuery's `tabledata.insertAll` API, exposed in the Node.js client `@google-cloud/bigquery` as `table.insert(rows)`. Rows can be queried within seconds.

Current code in `services/refresh-job/src/`:

- `index.ts` registers the Functions Framework handler. It answers `204` when `refresh()` resolves. When it throws, the handler logs `refresh_failed` and answers `500`.
- `refresh.ts` defines `refresh()`, which:
  - loads config;
  - fetches and merges the feeds, then checks the station count;
  - opens a one-connection pool and calls `writeSnapshot`;
  - logs `snapshot_written` with `stationCount`, `changedCount`, and `durationMs`;
  - closes the pool.
- `snapshots.ts` defines `HistoryRow` (`station_id`, `fetched_at`, `bikes`, `ebikes`, `docks`, `is_renting`, `is_returning`) and `writeSnapshot(pool, snapshot): Promise<HistoryRow[]>`. It runs one statement with four CTEs:
  - `incoming` holds the merged stations;
  - `changed` holds the stations that are new, or newer with different counts or flags;
  - `upserted` is the guarded upsert into `snapshots`;
  - `recorded` inserts `changed` into `history` with `ON CONFLICT DO NOTHING`.

  The statement returns `changed`.
- `config.ts` defines `loadConfig()`, which parses `process.env` with the zod `EnvSchema` and returns `RefreshConfig { database, stationInformationUrl, stationStatusUrl, fetchTimeoutMs }`.

Current tests:

- Unit tests in `services/refresh-job/test/`: `config.test.ts`, `refresh.test.ts`, `handler.test.ts`, `feeds.test.ts`, and the helpers in `helpers.ts` (`TEST_ENV`, `stubEnv`, `stubFetch`, `captureStdout`, and `captureRejection`).
- `test/integration/snapshots.int.test.ts` counts `history` rows in several tests. Its concurrency test delays inserts with a trigger on `history`.
- `test/integration/refresh.int.test.ts` runs `refresh()` against PostGIS. It expects `changedCount` 6 and then 0.
- Both integration files use `createTestDatabase` from `@chidock/shared/testing`, which applies `db/schema.sql`.

Current database: `db/schema.sql` creates `snapshots`, its GiST index, and `history`. It grants the API `SELECT` on `snapshots`, and grants the refresh role `SELECT, INSERT, UPDATE` on `snapshots` and `INSERT` on `history`. It ends with the developer grant block. A person reruns it in each environment by hand (`terraform/README.md`, "Cloud SQL schema"). `packages/shared/test/integration/schema.int.test.ts` refers to `history` in "allows the API to read snapshots but not write or read history", "keeps history append-only and prevents refresh deletes", and "can apply the schema repeatedly".

Current infrastructure:

- `terraform/modules/environment/main.tf`:
  - enables APIs through the `services` list of `module "apis"`;
  - sets `local.refresh_env` (`DATABASE_INSTANCE`, `DATABASE_NAME`, `DATABASE_USER`), which `module "cloud_run"` passes to the refresh service unchanged;
  - names workload accounts in `local.accounts`.
- `terraform/modules/bigquery` is not in git. An ignored `.terraform` directory may be left over locally from the earlier branch.
- `terraform/tests/test_roots.py`: `test_configuration_reaches_runtime` asserts the refresh service's exact environment map.
- `terraform/tests/test_state_moves.py`: `test_environments_retire_delivery_and_switch_storage` asserts the exact created set when planning the current roots over an older state.
- Terraform rules (`docs/agents/TERRAFORM.md`): no comments, one `locals` block per file, no `removed`, `moved`, or `import` blocks, and no toggles.

Relevant decisions: TD-31 (Cloud SQL stores current stations and history), which this plan supersedes, and TD-32 (the refresh service).

## Plan of Work

**Milestone 1: schema.** In `schema.int.test.ts`:

- Rename "allows the API to read snapshots but not write or read history" to "allows the API to read snapshots but not write them", and remove its `history` assertion.
- Replace "keeps history append-only and prevents refresh deletes" with "prevents refresh deletes on snapshots", which keeps only the `snapshots` assertions.
- Add "drops a leftover history table": as admin, create a `history (station_id text)` table, apply the schema, and expect `to_regclass('history')` to be null.
- In "can apply the schema repeatedly", count only `snapshots`.

Red: the new test fails because the schema still creates `history`. Then, in `db/schema.sql`, remove the `CREATE TABLE IF NOT EXISTS history` block and `GRANT INSERT ON history`, and add `DROP TABLE IF EXISTS history;` after the index.

**Milestone 2: snapshot statement.** In `snapshots.int.test.ts`:

- Remove every `history` count and row check.
- Rename "returns every station on the first write and records each in history" to "returns every station on the first write".
- Change "rolls back both tables when the statement fails" to "rolls back when the statement fails", checking only `snapshots`.
- Change "stores every station field in its own column" to check the fields of the returned `HistoryRow` values instead of `history` rows.
- Replace "lets two simultaneous identical writes succeed with one history row" with "lets two simultaneous identical writes both succeed". It moves the delay trigger to `BEFORE INSERT ON snapshots` and expects one `snapshots` row for the station, without checking the returned rows (Decision Log).

Red: after Milestone 1 the test database has no `history` table, so the writes fail with `relation "history" does not exist`. Then delete the `recorded` CTE from `WRITE_SNAPSHOT`.

**Milestone 3: history insert.** Install the client with `pnpm --filter @chidock/refresh-job add @google-cloud/bigquery@latest`, and record the installed version in Artifacts and Notes. Write the tests first:

- `test/config.test.ts`: with `HISTORY_TABLE` unset, `historyTable` is `undefined`; `chidock.history` is passed through.
- New `test/history.test.ts` mocks `@google-cloud/bigquery` with `fakeBigQueryModule` from `test/helpers.ts`, which records each insert's dataset, table, and rows:
  - `appendHistory(rows, 'chidock.history')` inserts once into dataset `chidock` and table `history`, with each row's fields unchanged except `fetched_at` as an ISO string (`2026-12-10T12:00:00.123Z`);
  - an unset `HISTORY_TABLE`, or an empty row list, makes no insert;
  - when the insert rejects, `appendHistory` resolves and logs exactly one line, `{ severity: 'WARNING', message: <error message>, event: 'history_write_failed', changedCount: <rows> }`, and the output contains no station ID.

Red: `src/history.ts` exists only as stubs that throw `not implemented`, and `historyTable` is missing from the config. Then:

- `config.ts`: add `HISTORY_TABLE: z.string().min(1).optional()` to `EnvSchema` and `historyTable?: string` to `RefreshConfig`.
- `src/history.ts`: `appendHistory` as in Artifacts and Notes.

**Milestone 4: refresh.** Add a new file, `test/integration/history.int.test.ts`, with its own `createTestDatabase()`. It mocks `@google-cloud/bigquery` with `fakeBigQueryModule`. With `HISTORY_TABLE=chidock.history`, the first `refresh()` inserts 6 rows and the second inserts none. Red: the fake records nothing. Then, in `refresh()`, call `await appendHistory(changed, config.historyTable)` right after `writeSnapshot` and before logging `snapshot_written`. `appendHistory` never throws, so the run's result is unchanged.

**Milestone 5: Terraform.** Write the tests first, then the configuration.

- New `terraform/modules/bigquery` with `main.tf` (Artifacts and Notes), `variables.tf` (`project_id`, `region`, `labels`, and `writer_member`), `outputs.tf` (`table_ref`), `versions.tf` (copied from `terraform/modules/cloud-sql/versions.tf`), and `tests/bigquery.tftest.hcl`. With a mocked provider, the test asserts:
  - the dataset ID `chidock` and its location;
  - the `MONTH` partition on `fetched_at`;
  - `deletion_protection = false`;
  - seven `REQUIRED` columns;
  - one `roles/bigquery.dataEditor` member equal to `writer_member`;
  - `table_ref = "chidock.history"`.
- In `terraform/modules/environment`:
  - add `"bigquery.googleapis.com"` to `module "apis"`;
  - add `module "bigquery"` with `project_id = var.project_id`, `region = var.region`, `labels = local.labels`, `writer_member = "serviceAccount:${local.accounts["refresh"]}"`, and `depends_on = [module.apis]`;
  - add `HISTORY_TABLE = module.bigquery.table_ref` to `local.refresh_env`.
  - In `tests/composition.tftest.hcl`, assert the new API and the refresh environment value.
- `test_roots.py`: `test_configuration_reaches_runtime` expects `"HISTORY_TABLE": "chidock.history"` in the refresh environment map. Add a test that checks, for both roots, the dataset location `us-central1` and the writer member `serviceAccount:chidock-refresh@chidock-<env>-ef32.iam.gserviceaccount.com`.
- `test_state_moves.py`: the created set gains `module.environment.module.apis.google_project_service.this["bigquery.googleapis.com"]` and the three `module.environment.module.bigquery` resources. If Terraform plans a different action, record it under Surprises & Discoveries and assert the actual action.

**Milestone 6: documents.**

- `docs/TECHNICAL_DECISIONS.md`: set TD-31's status to `Superseded by TD-33`, and add TD-33.
  - Decision: "Cloud SQL for PostgreSQL with PostGIS holds only `snapshots`. After each snapshot write, the refresh service inserts the changed stations into the BigQuery table `chidock.history` (`us-central1`, monthly partitions on `fetched_at`) with one streaming insert, in dev and prod. A failed insert logs a `history_write_failed` warning, and the run still succeeds. There are no retries and no alert."
  - Rationale: "History is for debugging and occasional analysis and should not grow the database disk. A streaming insert is one call and costs a few dollars a year."
- `docs/ARCHITECTURE.md`:
  - the context diagram labels Cloud SQL `PostGIS: snapshots` and adds `BQ[("BigQuery<br/>chidock.history")]` with `Svc -- "insert changed stations" --> BQ`;
  - the component table gains a BigQuery row: it stores the change history, and only `chidock-refresh` may write it;
  - the Cloud SQL row, the API row's "read `history`", and the access paragraph drop `history`;
  - the refresh sequence adds `Svc->>BQ: insert changed stations (one attempt)` after the statement;
  - the `history` data model section becomes the BigQuery table, with the query `SELECT * EXCEPT(rn) FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY station_id ORDER BY fetched_at DESC) AS rn FROM chidock.history WHERE fetched_at <= @at) WHERE rn = 1`;
  - the cost paragraph replaces "$0.17 for each extra GB of history" with the streaming insert cost, plus BigQuery's free 10 GiB of storage and 1 TiB of queries a month;
  - the open questions "move old rows to Cloud Storage" and "now that history is relational" become one question: decide a BigQuery retention rule after measuring growth.
- `terraform/README.md`:
  - add a "BigQuery history cutover" subsection with the human steps below;
  - in the deletion paragraph, replace "history restarts with a full baseline" with "BigQuery history is unaffected";
  - in the dev cadence paragraph, say that history rows go to BigQuery.

## Concrete Steps

All commands run from the repository root.

    git switch codex/ep-18-bigquery-history-v2
    pnpm install --frozen-lockfile
    pnpm test && pnpm test:integration                     # baseline, all green (Docker running)

Focused red and green runs:

    pnpm --filter @chidock/shared test:integration          # Milestone 1 red: to_regclass('history') is not null
    pnpm --filter @chidock/refresh-job test:integration     # Milestone 2 red: relation "history" does not exist
    pnpm --filter @chidock/refresh-job exec vitest run test/config.test.ts test/history.test.ts
    pnpm --filter @chidock/refresh-job test:integration     # Milestone 4 red: expected 6 inserted rows, received 0

Terraform, editing tests before configuration:

    terraform -chdir=terraform/modules/bigquery init -backend=false -input=false >/dev/null
    terraform -chdir=terraform/modules/bigquery test
    terraform -chdir=terraform/modules/environment test
    python3 terraform/tests/test_roots.py
    python3 terraform/tests/test_state_moves.py
    terraform fmt -check -recursive terraform
    sh scripts/ci/terraform-check.sh

Local run against Docker PostGIS (`HISTORY_TABLE` unset, so no BigQuery call):

    pnpm db:up            # applies the schema; prints DROP TABLE if an older local database still has history
    pnpm job:run          # snapshot_written with changedCount equal to stationCount on a fresh database
    pnpm job:run          # changedCount small, often 0 to a few dozen

**Human steps** (a person with the owner's credentials runs these; agents must not). Do dev completely, then prod. `HIST_ENV` is `dev` or `prod`, and `HIST_PROJECT` is `chidock-dev-ef32` or `chidock-prod-ef32`.

1. Apply the environment. For dev, apply from the branch checkout before merging, because a push to `main` deploys dev:

        terraform/scripts/apply.sh "$HIST_ENV"

   Expect the BigQuery API, the dataset, the table, and the dataset IAM member to be created, and `chidock-refresh` to be updated in place with `HISTORY_TABLE`. The running image ignores the new variable until the next deployment.

2. Deploy the new code. Dev: merge the pull request and wait for **Deploy to development** to pass. Prod: run **Deploy to production**.
3. One refresh interval after the deployment, confirm rows arrive:

        bq query --project_id="$HIST_PROJECT" --use_legacy_sql=false 'SELECT count(*) AS rows FROM chidock.history WHERE fetched_at > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 10 MINUTE)'

   Expect `rows` greater than 0, and no `history_write_failed` entries in the `chidock-refresh` logs.

4. Only after step 2, drop the Cloud SQL table by rerunning the schema as in `terraform/README.md` ("Cloud SQL schema"). Confirm that `SELECT to_regclass('history');` returns null.
5. Run `terraform/scripts/verify-env.sh "$HIST_ENV"` and expect four `PASS` lines. Run the apply again and expect no changes.

## Validation and Acceptance

These tests must exist and pass. Each must fail first for the reason given in Plan of Work:

- `packages/shared/test/integration/schema.int.test.ts`: "drops a leftover history table", the two renamed grant tests, and "can apply the schema repeatedly".
- `services/refresh-job/test/integration/snapshots.int.test.ts`: the returned rows for each case, with no `history` table, and "lets two simultaneous identical writes both succeed".
- `services/refresh-job/test/config.test.ts` and `test/history.test.ts`: the cases in Milestone 3.
- `services/refresh-job/test/integration/history.int.test.ts`: 6 rows inserted, then none.
- `terraform/modules/bigquery/tests/bigquery.tftest.hcl`, the updated environment composition test, `test_roots.py`, and `test_state_moves.py`.

Repository checks, all passing:

    pnpm lint
    pnpm typecheck
    pnpm test
    pnpm test:integration
    bash scripts/ci/check.sh
    terraform fmt -check -recursive terraform

Committed test output and logs contain no station coordinates, and `history_write_failed` carries only a count and an error message.

Live acceptance comes from human steps 3, 4, and 5 in both environments: fresh BigQuery rows, no Cloud SQL `history` table, a passing `verify-env.sh`, and a plan with no changes.

## Idempotence and Recovery

Code, tests, and documents can be rerun freely. `terraform/scripts/apply.sh <env>` can be rerun. `db/schema.sql` can be rerun, and `DROP TABLE IF EXISTS` does nothing once the table is gone.

If the schema is rerun before the new image serves, the old image's refreshes fail with `relation "history" does not exist`, and snapshots go stale until the deployment finishes. Finish step 2 to recover.

If BigQuery inserts fail, snapshots stay fresh and `history_write_failed` warnings appear in the logs. A `403` means the dataset IAM member is missing. A `404` means `HISTORY_TABLE` is wrong or the API is not enabled. Fix the cause and reapply. Changes during the gap are not recovered.

To roll back, recreate the empty Cloud SQL table first, because the old code writes to it. Run the previous schema (`git show 5e49fa7:db/schema.sql`) as in "Cloud SQL schema", then revert the merge and redeploy. The BigQuery rows stay.

## Artifacts and Notes

BigQuery resources in `terraform/modules/bigquery/main.tf`, with the output in `outputs.tf` (no comments in Terraform files):

    resource "google_bigquery_dataset" "history" {
      project    = var.project_id
      dataset_id = "chidock"
      location   = var.region
      labels     = var.labels
    }

    resource "google_bigquery_table" "history" {
      project             = var.project_id
      dataset_id          = google_bigquery_dataset.history.dataset_id
      table_id            = "history"
      deletion_protection = false
      labels              = var.labels

      time_partitioning {
        type  = "MONTH"
        field = "fetched_at"
      }

      schema = jsonencode([
        { name = "station_id", type = "STRING", mode = "REQUIRED" },
        { name = "fetched_at", type = "TIMESTAMP", mode = "REQUIRED" },
        { name = "bikes", type = "INT64", mode = "REQUIRED" },
        { name = "ebikes", type = "INT64", mode = "REQUIRED" },
        { name = "docks", type = "INT64", mode = "REQUIRED" },
        { name = "is_renting", type = "BOOL", mode = "REQUIRED" },
        { name = "is_returning", type = "BOOL", mode = "REQUIRED" },
        { name = "name", type = "STRING", mode = "NULLABLE" },
      ])
    }

    resource "google_bigquery_dataset_iam_member" "writer" {
      project    = var.project_id
      dataset_id = google_bigquery_dataset.history.dataset_id
      role       = "roles/bigquery.dataEditor"
      member     = var.writer_member
    }

    output "table_ref" {
      value = "${google_bigquery_dataset.history.dataset_id}.${google_bigquery_table.history.table_id}"
    }

The history insert in `services/refresh-job/src/history.ts`:

    import { BigQuery } from '@google-cloud/bigquery';
    import { Severity, log } from '@chidock/shared/log';

    import type { HistoryRow } from './snapshots.js';

    function splitHistoryTable(historyTable: string) {
      const [datasetId = '', tableId = ''] = historyTable.split('.');
      return { datasetId, tableId };
    }

    export async function appendHistory(
      rows: HistoryRow[],
      historyTable: string | undefined,
    ): Promise<void> {
      if (!historyTable || rows.length === 0) return;
      const { datasetId, tableId } = splitHistoryTable(historyTable);
      try {
        await new BigQuery()
          .dataset(datasetId)
          .table(tableId)
          .insert(rows.map((row) => ({ ...row, fetched_at: row.fetched_at.toISOString() })));
      } catch (error) {
        log(Severity.Warning, error instanceof Error ? error.message : String(error), {
          event: 'history_write_failed',
          changedCount: rows.length,
        });
      }
    }

Tests mock `@google-cloud/bigquery` with `fakeBigQueryModule` from `test/helpers.ts`, which records each insert's dataset, table, and rows, and can reject with a set error.

Expected log lines:

    {"severity":"WARNING","message":"Permission denied","event":"history_write_failed","changedCount":37}
    {"severity":"INFO","message":"snapshot written","event":"snapshot_written","stationCount":2088,"changedCount":37,"durationMs":912}

Evidence from this implementation (2026-12-16):

- Installed `@google-cloud/bigquery` 9.7.2. Vitest loaded it directly, so no dynamic import was needed.
- Local acceptance: `sh db/local.sh up` printed `DROP TABLE` on the existing local database, and `to_regclass('history')` then returned null. Two `pnpm job:run` calls logged `snapshot_written` with `stationCount` 2089, `changedCount` 881 and then 0, and `durationMs` 686 and 648.
- `bash scripts/ci/check.sh` exited 0. Unit tests: e2e 70, shared 125, refresh-job 33, API 252. Integration tests: shared 7, API 14, refresh-job 11. The deployed-e2e, terraform-apply, and verify-env harnesses also passed.
- Terraform: bigquery 1 and environment 25 module runs, `test_roots.py` 24, and `test_state_moves.py` 5 passed. `sh scripts/ci/terraform-check.sh` validated every root, and `terraform fmt -check -recursive terraform` passed.

Record during execution: each red and green result, the installed `@google-cloud/bigquery` version, the Terraform plan summaries from step 1, the row count from step 3, and both `verify-env.sh` outputs.

## Interfaces and Dependencies

Code, in `services/refresh-job/src/`:

    // config.ts
    export interface RefreshConfig { /* existing fields */ historyTable?: string }

    // history.ts
    export async function appendHistory(rows: HistoryRow[], historyTable: string | undefined): Promise<void>;

    // snapshots.ts (unchanged signature; the statement no longer writes history)
    export async function writeSnapshot(pool: pg.Pool, snapshot: Snapshot): Promise<HistoryRow[]>;

Library: `@google-cloud/bigquery`, the latest release at implementation time, recorded in Artifacts and Notes. It authenticates with Application Default Credentials, which on Cloud Run is `chidock-refresh`.

Environment variables on `chidock-refresh`: the existing ones plus `HISTORY_TABLE=chidock.history`.

Log events: `snapshot_written` is unchanged. New: `history_write_failed` (`WARNING`, `changedCount`, `message`).

Database: `db/schema.sql` creates only `snapshots` and its index, drops `history` if present, and grants the API `SELECT` and the refresh role `SELECT, INSERT, UPDATE` on `snapshots`.

Terraform at completion:

- `terraform/modules/bigquery`:
  - inputs: `project_id`, `region`, `labels`, and `writer_member`;
  - resources: `google_bigquery_dataset.history`, `google_bigquery_table.history`, and `google_bigquery_dataset_iam_member.writer`;
  - output: `table_ref`.
- `terraform/modules/environment`: the APIs gain `bigquery.googleapis.com`, `module.bigquery` is added, and the refresh environment gains `HISTORY_TABLE`.
- Google Cloud resources per environment: the BigQuery dataset `chidock` and the table `chidock.history` in `us-central1`. There is no Cloud SQL `history` table.

Earlier plans consumed: EP-16 (`db/schema.sql`, the IAM database users, and `createTestDatabase`) and EP-17 (`refresh()`, `writeSnapshot`, the `chidock-refresh` service, and `verify-env.sh`).
