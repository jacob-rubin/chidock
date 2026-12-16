# EP-18: BigQuery station history

- **Depends on:** EP-17 (merged to `main` and `done`)
- **Branch:** `codex/ep-18-bigquery-history-v2`, started from `main` at `5e49fa7` (Decision Log)
- **Owns:** `services/refresh-job/**`; `db/**`; `packages/shared/test/integration/schema.int.test.ts`; `services/api/src/stations/repository.ts` and `services/api/test/integration/stationRepository.int.test.ts`; `terraform/modules/bigquery/**` (new); `terraform/modules/environment/**`, `terraform/modules/cloud-run/**`, and `terraform/modules/monitoring/**`; `terraform/tests/**`; `docs/ARCHITECTURE.md`, `docs/TECHNICAL_DECISIONS.md`, and `terraform/README.md`; `pnpm-lock.yaml` (through `pnpm add` only)
- **May also edit:** `terraform/dev/**` and `terraform/prod/**` (only to export `history_table`); `pnpm-workspace.yaml` (the `core-js` build setting only)
- **Human steps:** Yes (dev and prod Terraform applies, deployment and promotion, the one-time history copy from Cloud SQL to BigQuery, and the `db/schema.sql` rerun that drops the Cloud SQL `history` table)

## Purpose / Big Picture

The product spec (`docs/PRODUCT_SPEC.md`) keeps each station's latest state in the Cloud SQL table `snapshots` and keeps the permanent change history in BigQuery. Today both live in Cloud SQL: each refresh appends changed stations to a Cloud SQL `history` table in the same transaction that upserts `snapshots`. That table grows forever on a 10 GB disk that costs about $0.17 for each extra GB, and it is only for debugging.

After this plan, each refresh still upserts `snapshots` in one transaction. Inside that transaction it selects the stations whose bike, e-bike, or dock counts or renting or returning flags changed, as it does today. After the commit it appends those rows to the BigQuery table `chidock.history` through the BigQuery Storage Write API. A failed BigQuery write is retried twice, then logged as `history_write_failed`, which raises an alert. The refresh still succeeds, because the snapshot it serves is already committed. Existing Cloud SQL history is copied into BigQuery once, so the record has no gap at the cutover, and the Cloud SQL `history` table is then dropped.

The plan also brings the API's nearest-station query in line with the spec: it orders by `location <-> point`, the PostGIS distance operator that a GiST index can serve, so the database can walk the index instead of sorting every matching station.

To see it working: in dev, `bq query --use_legacy_sql=false 'SELECT count(*) FROM chidock.history WHERE fetched_at > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 10 MINUTE)'` returns a positive count. The rows copied from Cloud SQL match the exported row count. `SELECT to_regclass('history')` in Cloud SQL Studio returns null. `terraform/scripts/verify-env.sh dev` still passes.

## Progress

- [ ] Update Context and Orientation, Plan of Work, and Concrete Steps for the simplified refresh service on `main` (Decision Log).
- [ ] Install `@google-cloud/bigquery-storage`.
- [ ] Writer: the snapshot write returns the changed stations it selected (red, then green).
- [ ] Schema: `db/schema.sql` drops a leftover Cloud SQL `history` table and still reruns cleanly (red, then green).
- [ ] History writers: config, `appendHistory`, `NoopHistoryWriter`, and `BigQueryHistoryWriter` (red, then green).
- [ ] Refresh: appends changed stations after the snapshot write, with retries and `history_write_failed` (red, then green).
- [ ] API: nearest stations ordered through the location index with `<->` (red, then green).
- [ ] Terraform: the `bigquery` module, environment wiring, `HISTORY_TABLE`, and the monitoring alert (red, then green).
- [ ] `test_roots.py` and `test_state_moves.py` (red, then green).
- [ ] Update `docs/TECHNICAL_DECISIONS.md`, `docs/ARCHITECTURE.md`, and `terraform/README.md`.
- [ ] `bash scripts/ci/check.sh` exits 0, the local refresh acceptance passes, and the index row is `in progress`.
- [ ] (Human) Dev: apply, merge, confirm BigQuery rows, copy Cloud SQL history, rerun the schema, and verify.
- [ ] (Human) Prod: apply, promote, confirm BigQuery rows, copy Cloud SQL history, rerun the schema, and verify. Set the index row to `done`.

## Surprises & Discoveries

These came from an earlier implementation on `codex/ep-18-bigquery-history`, which was built on EP-17's branch before EP-17 was simplified. They are kept for the next implementer.

- `<->` on geography measures on the sphere, while `ST_Distance` defaults to the spheroid. On the existing fixture (stations 1,000 m east and 1,001 m north), the sphere puts east first and the spheroid puts north first, so pure `<->` ordering listed a station first while returning a larger distance (`expected 1002.61682762 to be less than 999.88442659`).
- Vitest cannot load the BigQuery client's `@opentelemetry/api` ESM build (`Cannot find module .../build/esm/baggage/utils`), although plain Node imports the client and its named exports. `openBigQueryConnection` therefore lives in `src/history/connection.ts`, loaded with a dynamic import only when `HISTORY_TABLE` is set.
- `pnpm add` wrote the placeholder `core-js: set this to true or false` under `allowBuilds` in `pnpm-workspace.yaml`, which broke later pnpm commands. Set to `false`; core-js's install script only prints a message.
- Inside the agent sandbox, pnpm's pre-run dependency check tried to purge `node_modules` and localhost connections were blocked, so focused tests ran through `../../node_modules/.bin/vitest` with approval. `scripts/ci/check.sh` ran unchanged.
- The managed writer's JSON encoder already converts `Date` values to TIMESTAMP microseconds; the writer still sends epoch microseconds explicitly so the conversion is unit-tested.
- PostGIS adds `spatial_ref_sys` to `public`, so the rerun test checks only `snapshots` and `history`.

## Decision Log

- Decision: keep `snapshots` and its transaction in Cloud SQL, and move only history to BigQuery. History is written after the commit and is not part of the transaction. Rationale: the owner's product spec. Readers never see a half-applied refresh, and a history failure cannot block fresh station data. Date: 2026-12-14.
- Decision: retry a failed history append twice (three attempts), waiting 500 ms and then 2,000 ms. On final failure, log `history_write_failed` at `ERROR` and still answer `204`. Rationale: the spec says "a couple of retries" and that the run still succeeds. The waits total 2.5 seconds, well inside the 50-second request timeout. The next run compares against the committed snapshot, so a lost change stays lost. The alert makes that gap visible. Date: 2026-12-14.
- Decision: write to the table's default stream with `managedwriter.JSONWriter` from `@google-cloud/bigquery-storage`. Rationale: the default stream needs no stream creation or commit step, and it fits about 1 to 2,000 rows a minute. Delivery is at-least-once, so a retry after an ambiguous failure can duplicate rows. Readers take the newest row per station at or before a time, and duplicates have identical values, so they change no answer. Date: 2026-12-14.
- Decision: `HISTORY_TABLE` is optional. When it is unset, `NoopHistoryWriter` discards rows, so local runs need no Google credentials. When it is set, it must match `projects/<project>/datasets/<dataset>/tables/<table>`, and anything else is `INVALID_CONFIG`. Terraform always sets it on `chidock-refresh`, and `terraform/tests/test_roots.py` asserts it in both roots. Rationale: local development uses Docker PostGIS only (`docs/ARCHITECTURE.md`, Local development), and BigQuery has no official local emulator. Date: 2026-12-14.
- Decision: grant `roles/bigquery.dataEditor` on the `chidock` dataset to `chidock-refresh` only. Rationale: the spec makes the refresh service's account the only writer. Storage Write API appends need `bigquery.tables.updateData`, which that role includes. Cloud Scheduler's account only calls the service. Date: 2026-12-14.
- Decision: the dataset is `chidock` in `us-central1` with `delete_contents_on_destroy = false`. The table is `history`, partitioned by `MONTH` on `fetched_at`, clustered by `station_id`, with every column `REQUIRED`. Its `deletion_protection` comes from `database_deletion_protection` (dev `false`, prod `true`). Rationale: the spec's table, region, and retention, with Cloud SQL's existing protection rule. Date: 2026-12-14.
- Decision: copy existing Cloud SQL history into BigQuery once, after the new code is deployed and before `db/schema.sql` drops the table. Rationale: a change is recorded by exactly one side. The old code appends to Cloud SQL until the new image serves, and the new code then compares each fetch against `snapshots` and appends to BigQuery. Copying afterwards loses nothing and duplicates nothing. Date: 2026-12-14.
- Decision: order nearest-station queries by `location <-> ST_MakePoint($1, $2)::geography, station_id COLLATE "C"` and keep returning `ST_Distance` meters. The low-availability fallback query, which orders by count first, stays unchanged. Rationale: the spec says nearest stations are found with `ORDER BY location <-> point LIMIT n` on a GiST index. Ordering by the computed `meters` forces a sort of every matching row. Date: 2026-12-14.
- Decision: add `historyRows` (the number of changed stations, whether or not BigQuery accepted them) to `snapshot_written`. Rationale: one field shows how much history a run produced, and `history_write_failed` shows whether it landed. Date: 2026-12-14.
- Decision (superseded 2026-12-15, see below): implement this plan now, ahead of EP-17's human steps, on `codex/ep-18-bigquery-history` started from `codex/ep-17-refresh-service` (`9bbf040`). Rationale: the owner asked for the new spec's requirements to be implemented, then asked that the EP-17 branch hold only the scheduler and refresh-service design. This plan needs EP-17's refresh service, so its branch starts from EP-17's; merge EP-17 first, then rebase this branch onto `main`. Date: 2026-12-14.
- Decision: compute every station distance on the sphere: `ST_Distance(..., false)` for returned meters and `ST_DWithin(..., false)` for the 400 m and 1.5 km radius checks (TD-34). This replaces "keep returning `ST_Distance` meters" above. Rationale: `<->` orders by sphere distance, so spheroid meters could contradict the order. The models differ by about 0.3%. The ordering guard keeps its fixture and now expects `['east', 'north']`. Date: 2026-12-14.
- Decision: put `openBigQueryConnection` in `src/history/connection.ts` and load it with `await import` from `createHistoryWriter`. Rationale: Vitest cannot resolve the client's OpenTelemetry ESM build, and local runs then never load gRPC. Date: 2026-12-14.
- Decision: `nearbySql` takes `StationMode` (the repository's existing enum) instead of `SelectionMode`. Date: 2026-12-14.
- Decision: set `core-js: false` in `pnpm-workspace.yaml` `allowBuilds`, outside this plan's owned paths. Rationale: `pnpm add` left an invalid placeholder there, and the file must name a value. Date: 2026-12-14.
- Decision: restart this plan on `codex/ep-18-bigquery-history-v2`, started from `main` at `5e49fa7` after EP-17 merged, carrying only this plan and its index row. The earlier implementation stays on `codex/ep-18-bigquery-history` for reference. Progress and Outcomes are reset, and the Surprises and decisions above are kept. Rationale: the owner asked for the plan alone on a new branch. Before merge, EP-17 was simplified: the refresh service now answers `POST /` through the Functions Framework and writes each snapshot in one SQL statement in `services/refresh-job/src/snapshots.ts` that returns the changed stations. Context and Orientation, Plan of Work, and Concrete Steps still describe the earlier code (`writers/postgres.ts`, `refreshOnce`, `run.ts`), so under `docs/exec-plans/PLANS.md` rule 7 they must be updated against `main` before implementation starts. Date: 2026-12-15.

## Outcomes & Retrospective

Not started.

## Context and Orientation

This section describes `main` after EP-17 merges. If `PostgresSnapshotWriter` no longer appends to a Cloud SQL `history` table, or `refreshOnce` no longer lives in `services/refresh-job/src/refresh.ts`, stop and update this plan (`docs/exec-plans/PLANS.md` rule 7).

ChiDock helps Chicago riders find a Divvy bike and an open dock. A **refresh** fetches Divvy's two GBFS (General Bikeshare Feed Specification) feeds, merges them, and writes one row per station. It runs in the private Cloud Run service `chidock-refresh`, which Cloud Scheduler calls with `POST /refresh` every minute in prod and every five minutes in dev (TD-32). The API service `chidock-api` only reads station data, and only the refresh service calls Divvy or writes station data (`docs/agents/GUARDRAILS.md`).

Terms used here:

- **BigQuery:** Google's analytics warehouse. A **dataset** groups tables in one location. A table **partitioned by month** on `fetched_at` stores each month separately, so queries over a time range read less. **Clustering** by `station_id` sorts rows within each partition so per-station queries read less.
- **Storage Write API:** BigQuery's streaming ingestion API. The **default stream** (`<table>/streams/_default`) accepts appends immediately with at-least-once delivery. The Node.js client `@google-cloud/bigquery-storage` exposes it as `managedwriter`. A `WriterClient` opens a connection, and a `JSONWriter` sends plain objects encoded with a protocol buffer descriptor built from the table's schema.
- **KNN ordering:** `ORDER BY location <-> point` makes PostGIS return rows nearest first by walking the GiST index (`snapshots_location_idx`) instead of sorting.

Current code:

- `db/schema.sql` creates `snapshots` (with `capacity`, which the API returns), its GiST index, and `history (station_id, fetched_at, bikes, ebikes, docks, is_renting, is_returning, PRIMARY KEY (station_id, fetched_at))`. It grants the API `SELECT` on `snapshots`, and the refresh role `SELECT, INSERT, UPDATE` on `snapshots` and `INSERT` on `history`. A person reruns it in each environment by hand (`terraform/README.md`, "Cloud SQL schema").
- `services/refresh-job/src/writers/postgres.ts`: `PostgresSnapshotWriter.write(snapshot): Promise<void>` takes the advisory lock `hashtext('chidock_station_refresh')` and returns early when `snapshots` already holds an equal or newer `fetched_at`. Otherwise it loads a temporary `incoming` table with `jsonb_to_recordset`, runs `INSERT INTO history ... SELECT ... FROM incoming i LEFT JOIN snapshots s USING (station_id) WHERE (s.station_id IS NULL OR i.fetched_at > s.fetched_at) AND (s.station_id IS NULL OR (i.bikes, i.ebikes, i.docks, i.is_renting, i.is_returning) IS DISTINCT FROM (s.bikes, ...))`, then upserts every station with `WHERE s.fetched_at < EXCLUDED.fetched_at`.
- `services/refresh-job/src/writers/types.ts` defines `SnapshotWriter { write(snapshot): Promise<void>; close(): Promise<void> }`.
- `services/refresh-job/src/run.ts`: `runRefresh({ config, writer, fetchImpl, now })` fetches, merges, validates, calls `writer.write`, and wraps a write error as `RefreshError(WRITE_FAILED)`. It returns `{ stationCount, fetchedAt, stats, durationMs }`.
- `services/refresh-job/src/refresh.ts`: `refreshOnce(deps)` loads config (`config.ts`), creates the writer, runs the refresh, logs `snapshot_written` or `refresh_failed`, closes the writer (logging `writer_close_failed` on error), and returns `true` or `false`. `server.ts` answers `204` or `500`, and `main.ts` returns `0` or `1`.
- `services/refresh-job/src/config.ts`: `loadConfig(env)` returns `JobConfig { database, stationInformationUrl, stationStatusUrl, fetchTimeoutMs }` and throws `RefreshError(INVALID_CONFIG)` on bad input.
- Tests: `services/refresh-job/test/{config,run,main,server}.test.ts` and `test/helpers.ts` (`TEST_CONFIG`, `fakeFetch`, `recordingWriter`). `test/integration/postgresWriter.int.test.ts` uses `createTestDatabase` from `@chidock/shared/testing` against Docker PostGIS. `packages/shared/test/integration/schema.int.test.ts` checks grants, the index, and reruns.
- `services/api/src/stations/repository.ts`: `nearbyRows` selects `STATION_COLUMNS` (which includes `ST_Distance(location, ST_MakePoint($1, $2)::geography) AS meters`) and orders by `meters, station_id COLLATE "C"`. The fallback in `selectionCandidates` orders by count, then meters.

Current infrastructure:

- `terraform/modules/environment/main.tf` enables APIs through `module "apis"`, sets `local.refresh_env` (`DATABASE_INSTANCE`, `DATABASE_NAME`, `DATABASE_USER`) on the refresh service through `module "cloud_run"`, and passes `database_deletion_protection` to Cloud SQL. `terraform/dev/main.tf` sets it to `false` and `terraform/prod/main.tf` to `true`. Projects: `chidock-dev-ef32` and `chidock-prod-ef32`.
- `terraform/modules/monitoring/main.tf` declares the `snapshot_written` log metric and the "Refresh failing" and "Station data stale" alerts on `resource.type = "cloud_run_revision"` for `chidock-refresh`.
- Module tests are `terraform/modules/*/tests/*.tftest.hcl` with mocked providers. `terraform/tests/test_roots.py` inspects both roots' planned values. `terraform/tests/test_state_moves.py` applies an earlier configuration and asserts the exact created, updated, and deleted addresses when planning the current one.
- Terraform rules (`docs/agents/TERRAFORM.md`): no comments, one `locals` block per file, no `removed`, `moved`, or `import` blocks, and no on/off toggles.

Relevant decisions: TD-31 (Cloud SQL stores current stations and history), which this plan supersedes; TD-32 (refresh service); and TD-30 (deploy workflows swap images only).

## Plan of Work

**Milestone 1: the writer returns history rows.** In `postgresWriter.int.test.ts`, change each case to assert on the returned rows:

- The first write returns one `HistoryRow` per station, and a repeat of the same data returns `[]`.
- One changed count returns exactly that station.
- A metadata-only change (name, location, capacity, last reported) returns `[]` and still updates `snapshots`.
- An older or equal `fetched_at` returns `[]`.
- When two simultaneous writes carry the same data at different fetch times, together they return one row per station.
- The field-by-field test checks every `HistoryRow` field.
- The rollback test checks only `snapshots`.
- Remove every `counts('history')` assertion.

Red: the tests fail because `write` resolves to `undefined`.

Then add `HistoryRow` to `writers/types.ts` and change `SnapshotWriter.write` to `Promise<HistoryRow[]>`. In `postgres.ts`, replace the `INSERT INTO history` statement with the same `SELECT` of `station_id, fetched_at, bikes, ebikes, docks, is_renting, is_returning` and the same join and condition, run before the upsert. Return the rows mapped to `HistoryRow`, ordered by `station_id COLLATE "C"`, with `fetched_at` as a `Date`. The early return becomes `return []`. `recordingWriter` in `test/helpers.ts` takes an optional `historyRows` that it returns from `write` (default `[]`).

**Milestone 2: schema.** In `schema.int.test.ts`:

- Rename the API test to "allows the API to read snapshots but not write them" and remove its `history` assertions.
- Rename the append-only test to "prevents refresh deletes on snapshots" and remove its `history` assertions.
- Add "drops a leftover history table": as admin, create a `history` table, apply the schema, and expect `to_regclass('history')` to be null.

Red: the new test fails because the schema still creates `history`. Then in `db/schema.sql`, remove the `CREATE TABLE history` block and `GRANT INSERT ON history`, and add `DROP TABLE IF EXISTS history;` after the `snapshots` index. The developer-grant block stays.

**Milestone 3: history writers.** Install the client with `pnpm --filter @chidock/refresh-job add @google-cloud/bigquery-storage@latest` and record the installed version. Write the tests first:

- `test/config.test.ts`: `HISTORY_TABLE` unset gives `historyTable: undefined`. `projects/chidock-dev-ef32/datasets/chidock/tables/history` is accepted. `chidock.history` and `projects/x/datasets/y` fail with `INVALID_CONFIG`.
- `test/history.test.ts` covers `appendHistory`:
  - an empty row list makes no call;
  - success on the first attempt makes one call and no sleep;
  - two failures and then success give three calls, with sleeps of 500 and 2000;
  - three failures give `{ ok: false, error }` after three calls.

  It also checks that `NoopHistoryWriter.append` resolves.
- `test/bigquery.test.ts` uses a fake `HistoryConnection` that records batches:
  - rows become `{ station_id, fetched_at: <epoch microseconds as a number>, bikes, ebikes, docks, is_renting, is_returning }`, and `2026-12-10T12:00:00.123Z` becomes `1796904000123000`;
  - an empty append opens no connection;
  - the connection is opened once across two appends;
  - a connection error rejects `append`;
  - `close` closes an opened connection and does nothing when none was opened.

Red: the modules do not exist, or assertions fail against stubs that throw `not implemented`.

Then implement:

- `config.ts`: add `historyTable?: string` to `JobConfig`, validated by `HISTORY_TABLE_PATTERN = /^projects\/[a-z][a-z0-9-]{4,28}[a-z0-9]\/datasets\/[A-Za-z0-9_]+\/tables\/[A-Za-z0-9_]+$/`.
- `history/types.ts`: the `HistoryWriter` and `HistoryConnection` interfaces.
- `history/noop.ts`: `NoopHistoryWriter`.
- `history/append.ts`: `appendHistory` with `HISTORY_RETRY_DELAYS_MS = [500, 2000]`.
- `history/bigquery.ts`:
  - `BigQueryHistoryWriter` takes a connection factory and opens its connection lazily.
  - `openBigQueryConnection(table)` follows Artifacts and Notes: `WriterClient`, `getWriteStream` with the `FULL` view to read the table schema, `adapt.convertStorageSchemaToProto2Descriptor`, `createStreamConnection` on `managedwriter.DefaultStream`, and `JSONWriter.appendRows(rows).getResult()`.
  - `append` throws `Error('history append failed')` with the original as `cause` when the result has an `error` or any `rowErrors`.
  - `close` closes the writer and the client.

If the installed client's API differs, make the smallest change that keeps this contract and record it in the Decision Log.

**Milestone 4: run order.** Add these cases to `test/server.test.ts` (or a new `test/refresh.test.ts`) using a recording history writer:

- After a successful write, the rows from `write` are appended once, after `write` resolves.
- `snapshot_written` includes `historyRows`.
- Empty rows mean no append.
- A failing snapshot write means no append and `refresh_failed`.
- A history writer that always fails, with an injected `sleep` that resolves at once, makes three append attempts, logs one `history_write_failed` line (`severity: "ERROR"`, `historyRows`, and `message`), still logs `snapshot_written`, and the server answers `204`.
- Both writers are closed, and a history close failure logs `writer_close_failed`.

Red: assertion failures, because nothing is appended yet.

Then:

- `runRefresh` returns `historyRows: HistoryRow[]` in `RefreshResult`.
- `RefreshDeps` gains `createHistoryWriter?: (config: JobConfig) => HistoryWriter | Promise<HistoryWriter>` and `sleep?: (ms: number) => Promise<void>`.
- The default `createHistoryWriter` returns `BigQueryHistoryWriter` when `config.historyTable` is set, and `NoopHistoryWriter` otherwise.
- `refreshOnce` creates both writers and runs the refresh. On success it calls `appendHistory`, logs `history_write_failed` if that fails, logs `snapshot_written` with `historyRows: result.historyRows.length`, closes both writers, and returns `true`.
- Log only counts and error messages, never station rows.

**Milestone 5: API ordering.** Export `nearbySql(mode: SelectionMode): string` from `repository.ts`, returning the SQL text `nearbyRows` runs. In `stationRepository.int.test.ts`, add "orders nearest stations through the location index": in a transaction, run `SET LOCAL enable_seqscan = off`, then `EXPLAIN` `nearbySql('pickup')` with sample parameters, and expect the plan text to contain `Index Scan using snapshots_location_idx` and `Order By`.

Red: the plan shows a `Sort` on `meters`. Then change the `ORDER BY` to `location <-> ST_MakePoint($1, $2)::geography, station_id COLLATE "C"`. The existing tests "enforces freshness and breaks distance ties by station ID" and "ranks and limits nearby results by the same distance it returns" must still pass. If a fixture's order changes because the sphere distance used by `<->` differs from `ST_Distance` in the last digits, record it under Surprises & Discoveries and fix the fixture spacing, not the query.

**Milestone 6: Terraform.** Write the tests first, then the configuration.

- New `terraform/modules/bigquery` with `main.tf`, `variables.tf`, `outputs.tf`, `versions.tf` (copied from `terraform/modules/cloud-sql/versions.tf`), and `tests/bigquery.tftest.hcl`:
  - inputs: `project_id`, `region`, `labels`, `deletion_protection`, and `writer_member`;
  - resources as in Artifacts and Notes;
  - outputs: `dataset_id`, `table_id`, and `table_path = "projects/${var.project_id}/datasets/chidock/tables/history"`;
  - tests assert the dataset ID, location, `delete_contents_on_destroy = false`, the table partition type and field, clustering, deletion protection passed through, the JSON schema's seven `REQUIRED` columns, and exactly one IAM member, `roles/bigquery.dataEditor`, for `writer_member`.
- `terraform/modules/environment`:
  - add `"bigquery.googleapis.com"` and `"bigquerystorage.googleapis.com"` to `module "apis"`;
  - add `module "bigquery"`, with `deletion_protection = var.database_deletion_protection`, `writer_member = "serviceAccount:${local.accounts["refresh"]}"`, and `depends_on = [module.apis]`;
  - add `HISTORY_TABLE = module.bigquery.table_path` to `local.refresh_env`;
  - add `module.bigquery` to `module.cloud_run`'s `depends_on`;
  - add the output `history_table`.
  - In `composition.tftest.hcl`, assert both APIs, the refresh env value, and the table's protection for `database_deletion_protection` `false` and `true`.
- `terraform/dev` and `terraform/prod`: export `history_table` from the environment module.
- `terraform/modules/monitoring`: add `google_logging_metric.history_write_failed`, with filter `resource.type="cloud_run_revision" AND resource.labels.service_name="chidock-refresh" AND jsonPayload.event="history_write_failed"`. Add `google_monitoring_alert_policy.history_write_failed` with display name `History writes failing`, condition `History write failed in the last 5 minutes`, filter `metric.type = "logging.googleapis.com/user/history_write_failed" AND resource.type = "cloud_run_revision"`, `COMPARISON_GT` `0`, duration `0s`, alignment `300s` with `ALIGN_SUM`, `REDUCE_SUM`, and the email channel. Extend `monitoring.tftest.hcl` to match.
- `terraform/modules/cloud-run`: no configuration change is expected, because the refresh environment map already passes through. Edit it only if a test shows otherwise, and record why.
- `terraform/tests/test_roots.py`: for both roots, assert the dataset location `us-central1`, partition `MONTH` on `fetched_at`, clustering `["station_id"]`, table protection (dev `false`, prod `true`), the writer member `serviceAccount:chidock-refresh@<project>.iam.gserviceaccount.com`, and `HISTORY_TABLE` on `chidock-refresh`.
- `terraform/tests/test_state_moves.py`:
  - the created set gains the two `google_project_service` entries, the three `module.environment.module.bigquery` resources, and the new log metric and alert policy;
  - the updated set gains `module.environment.module.cloud_run.google_cloud_run_v2_service.refresh` (new environment variable);
  - if Terraform plans a different action, record it under Surprises & Discoveries and assert the actual action.

**Milestone 7: documents.**

- `docs/TECHNICAL_DECISIONS.md`: set TD-31's status to `Superseded by TD-33`, and add TD-33: "Cloud SQL for PostgreSQL with PostGIS holds only `snapshots`. Each refresh selects changed stations inside its transaction and, after the commit, appends them to the BigQuery table `chidock.history` (us-central1, monthly partitions on `fetched_at`, clustered by `station_id`) through the Storage Write API default stream, with two retries. A failed append is logged and alerted, and the run still succeeds." Rationale: the owner's product spec; history is debugging data that should not grow the database disk; the snapshot transaction stays atomic.
- `docs/ARCHITECTURE.md`:
  - the context diagram adds `BQ[("BigQuery<br/>chidock.history")]` with `Svc -- "append changed stations (Storage Write API)" --> BQ`, and the Cloud SQL label becomes `PostGIS: snapshots`;
  - the component table gains a BigQuery row: it stores the append-only change history (`chidock.history`), and must not be written by any account but `chidock-refresh` or read by the API;
  - the Cloud SQL row and the access paragraph drop `history`, and the refresh sequence moves the history step after the commit;
  - the data model replaces the `history` section with the BigQuery table and the query `SELECT * EXCEPT(rn) FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY station_id ORDER BY fetched_at DESC) AS rn FROM chidock.history WHERE fetched_at <= @at) WHERE rn = 1`;
  - Monitoring adds the "History writes failing" alert and BigQuery's cost (the free tier covers 2 TiB of Storage Write API ingestion and 10 GiB of storage a month);
  - the "move old rows to Cloud Storage" open question is replaced by "decide a BigQuery retention rule after measuring growth".
- `terraform/README.md`: add a "BigQuery history cutover" subsection with the human steps below, and add the new alert to "Refresh schedule and alerts".

## Concrete Steps

All commands run from the repository root.

    git switch main && git pull --ff-only
    git switch -c codex/ep-18-bigquery-history-v2
    pnpm install --frozen-lockfile
    pnpm test && pnpm test:integration                     # baseline, all green (Docker running)

Focused red and green runs:

    pnpm --filter @chidock/refresh-job test:integration     # Milestone 1 red: expected [] / rows, received undefined
    pnpm --filter @chidock/shared test:integration          # Milestone 2 red: to_regclass('history') is not null
    pnpm --filter @chidock/refresh-job exec vitest run test/config.test.ts test/history.test.ts test/bigquery.test.ts
    pnpm --filter @chidock/refresh-job exec vitest run test/server.test.ts
    pnpm --filter @chidock/api test:integration             # Milestone 5 red: plan contains "Sort", not "Index Scan using snapshots_location_idx"

Terraform, editing tests before configuration:

    terraform -chdir=terraform/modules/bigquery init -backend=false -input=false >/dev/null
    terraform -chdir=terraform/modules/bigquery test
    # repeat for terraform/modules/monitoring and terraform/modules/environment
    python3 terraform/tests/test_roots.py
    python3 terraform/tests/test_state_moves.py
    terraform fmt -check -recursive terraform
    sh scripts/ci/terraform-check.sh

Local run against Docker PostGIS (no `HISTORY_TABLE`, so the no-op writer is used):

    pnpm db:up
    pnpm job:run          # logs snapshot_written with historyRows equal to the station count on a fresh database
    pnpm job:run          # historyRows is small, often 0 to a few dozen

**Human steps** (a person with the owner's credentials runs these; agents must not). Do dev completely, then prod. `HIST_ENV` is `dev` or `prod`, and `HIST_PROJECT` is `chidock-dev-ef32` or `chidock-prod-ef32`.

1. Apply the environment. For dev, apply from the branch checkout before merging, because a push to `main` deploys dev:

        terraform/scripts/apply.sh "$HIST_ENV"

   Expect the two APIs, the dataset, the table, the dataset IAM member, the log metric, and the alert policy to be created, and `chidock-refresh` to be updated in place with `HISTORY_TABLE`. The running image ignores the new variable until the next deployment.

2. Deploy the new code. Dev: merge the pull request and wait for **Deploy to development** to pass. Prod: run **Deploy to production**.
3. One refresh interval after the deployment, confirm rows arrive:

        bq query --project_id="$HIST_PROJECT" --use_legacy_sql=false 'SELECT count(*) AS rows FROM chidock.history WHERE fetched_at > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 10 MINUTE)'

   Expect `rows` greater than 0, and no `history_write_failed` entries in the `chidock-refresh` logs.

4. Export the Cloud SQL history. Start the Auth Proxy as in `terraform/README.md` ("Signing in to Cloud SQL as yourself"), then in another terminal:

        psql "host=127.0.0.1 port=6543 dbname=chidock user=jacob.rubin18@gmail.com" -c "\copy (SELECT station_id, to_char(fetched_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS fetched_at, bikes, ebikes, docks, is_renting::text, is_returning::text FROM history ORDER BY fetched_at, station_id) TO 'history.csv' CSV HEADER"
        psql "host=127.0.0.1 port=6543 dbname=chidock user=jacob.rubin18@gmail.com" -c "SELECT count(*), max(fetched_at) FROM history"

   Record the count and the newest `fetched_at`. If the table does not exist, skip to step 6.

5. Load it into BigQuery and compare counts:

        bq load --project_id="$HIST_PROJECT" --source_format=CSV --skip_leading_rows=1 chidock.history history.csv
        bq query --project_id="$HIST_PROJECT" --use_legacy_sql=false 'SELECT count(*) AS rows FROM chidock.history WHERE fetched_at <= TIMESTAMP("<newest fetched_at from step 4>")'

   Expect `rows` to equal the exported count. Delete `history.csv` afterwards.

6. Drop the Cloud SQL table by rerunning the schema as in `terraform/README.md` ("Cloud SQL schema"). Then confirm that `SELECT to_regclass('history');` returns null.
7. Run `terraform/scripts/verify-env.sh "$HIST_ENV"` and expect four `PASS` lines. Run the apply again and expect no changes.

## Validation and Acceptance

These tests must exist and pass. Each must fail first for the reason given in Plan of Work:

- `services/refresh-job/test/integration/postgresWriter.int.test.ts`: returned history rows for the baseline, no change, a count change, a metadata-only change, an older fetch, simultaneous writes, and every field.
- `packages/shared/test/integration/schema.int.test.ts`: "drops a leftover history table", the renamed grant tests, and "can apply the schema repeatedly".
- `services/refresh-job/test/config.test.ts`, `test/history.test.ts`, and `test/bigquery.test.ts`: the cases in Milestone 3.
- `services/refresh-job/test/server.test.ts` (or `test/refresh.test.ts`): the cases in Milestone 4, including three attempts, then `history_write_failed`, then `204`.
- `services/api/test/integration/stationRepository.int.test.ts`: "orders nearest stations through the location index", plus the existing ordering tests unchanged.
- `terraform/modules/bigquery/tests/bigquery.tftest.hcl`, plus the updated monitoring and environment tests, `test_roots.py`, and `test_state_moves.py`.

Repository checks, all passing:

    pnpm lint
    pnpm typecheck
    pnpm test
    pnpm test:integration
    bash scripts/ci/check.sh
    terraform fmt -check -recursive terraform
    python3 terraform/tests/test_roots.py
    python3 terraform/tests/test_state_moves.py

Committed test output and logs contain no station coordinates, and `history_write_failed` carries only a count and an error message.

Live acceptance comes from human steps 3, 5, 6, and 7 in both environments: fresh BigQuery rows, matching baseline counts, no Cloud SQL `history` table, a passing `verify-env.sh`, and no-change plans.

## Idempotence and Recovery

Code, tests, and documents can be rerun freely. `terraform/scripts/apply.sh <env>` can be rerun. `db/schema.sql` can be rerun; `DROP TABLE IF EXISTS` does nothing once the table is gone.

The export in step 4 can be repeated. The load in step 5 is not idempotent: loading twice duplicates the baseline. Before loading again, check the count from step 5. If it is double, a person runs `DELETE FROM chidock.history WHERE fetched_at <= TIMESTAMP("<newest fetched_at from step 4>")` in the BigQuery console and loads once more. Rows streamed in the last 30 minutes cannot be deleted, but they are newer than that time and are not affected. Never run step 6 before step 5's counts match.

If BigQuery appends fail after deployment, snapshots stay fresh and the "History writes failing" alert fires. Check the `history_write_failed` messages. `PERMISSION_DENIED` means the dataset IAM member is missing; `NOT_FOUND` means `HISTORY_TABLE` is wrong or the APIs are not enabled. Fix the cause and reapply. Changes during the gap are not recovered.

To roll back before step 6, revert the merge and redeploy. The old code appends to the Cloud SQL `history` table again, and the BigQuery rows stay for reference. To roll back after step 6, first recreate the table by running the previous schema (`git show <commit before this plan>:db/schema.sql`) as in "Cloud SQL schema", then revert and redeploy. The recreated table starts empty, and the BigQuery copy holds the earlier history.

## Artifacts and Notes

BigQuery resources in `terraform/modules/bigquery/main.tf` (no comments in Terraform files):

    resource "google_bigquery_dataset" "history" {
      project                    = var.project_id
      dataset_id                 = "chidock"
      location                   = var.region
      delete_contents_on_destroy = false
      labels                     = var.labels
    }

    resource "google_bigquery_table" "history" {
      project             = var.project_id
      dataset_id          = google_bigquery_dataset.history.dataset_id
      table_id            = "history"
      deletion_protection = var.deletion_protection
      labels              = var.labels
      clustering          = ["station_id"]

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
      ])
    }

    resource "google_bigquery_dataset_iam_member" "writer" {
      project    = var.project_id
      dataset_id = google_bigquery_dataset.history.dataset_id
      role       = "roles/bigquery.dataEditor"
      member     = var.writer_member
    }

Storage Write API connection in `services/refresh-job/src/history/connection.ts` (as built against 6.4.0, which also needs `view: protos.google.cloud.bigquery.storage.v1.WriteStreamView.FULL`):

    import { adapt, managedwriter } from '@google-cloud/bigquery-storage';

    export async function openBigQueryConnection(table: string): Promise<HistoryConnection> {
      const client = new managedwriter.WriterClient();
      const stream = await client.getWriteStream({
        streamId: `${table}/streams/_default`,
        view: 'FULL',
      });
      const protoDescriptor = adapt.convertStorageSchemaToProto2Descriptor(stream.tableSchema!, 'root');
      const connection = await client.createStreamConnection({
        streamId: managedwriter.DefaultStream,
        destinationTable: table,
      });
      const writer = new managedwriter.JSONWriter({ connection, protoDescriptor });
      return {
        async append(rows) {
          const result = await writer.appendRows(rows).getResult();
          if (result.error || (result.rowErrors?.length ?? 0) > 0) {
            throw new Error('history append failed', { cause: result.error ?? result.rowErrors });
          }
        },
        async close() {
          writer.close();
          client.close();
        },
      };
    }

Expected log lines:

    {"severity":"ERROR","message":"history append failed","event":"history_write_failed","historyRows":37}
    {"severity":"INFO","message":"snapshot written","event":"snapshot_written","stationCount":2088,"fetchedAt":"2026-12-15T15:02:00.412Z","durationMs":3211,"historyRows":37,"stats":{...}}

Evidence from this implementation (2026-12-14):

- Installed `@google-cloud/bigquery-storage` 6.4.0.
- Local acceptance: `sh db/local.sh up` printed `DROP TABLE`. Two `pnpm job:run` calls 1.5 s apart logged `snapshot_written` with `stationCount` 2088, `durationMs` 779 and 728, and `historyRows` 834 and 0. `snapshots` held 2088 rows and `to_regclass('history')` was null.
- `bash scripts/ci/check.sh` exited 0: unit tests e2e 70, shared 123, refresh-job 76, API 253; integration tests shared 7, API 15, refresh-job 6; deployed-e2e, terraform-apply, and verify-env harnesses passed.
- Terraform: bigquery 4, monitoring 6, environment 25, cloud-run 3 module tests; `test_roots.py` 24 and `test_state_moves.py` 5 passed; `sh scripts/ci/terraform-check.sh` validated every root; `terraform fmt -check -recursive terraform` passed.

Record during execution: each red and green result, the installed `@google-cloud/bigquery-storage` version, the Terraform plan summaries from step 1, the counts from steps 3 to 5, and both `verify-env.sh` outputs.

## Interfaces and Dependencies

Code, in `services/refresh-job/src/`:

    // writers/types.ts
    export interface HistoryRow {
      station_id: string;
      fetched_at: Date;
      bikes: number;
      ebikes: number;
      docks: number;
      is_renting: boolean;
      is_returning: boolean;
    }
    export interface SnapshotWriter {
      write(snapshot: Snapshot): Promise<HistoryRow[]>;
      close(): Promise<void>;
    }

    // history/types.ts
    export interface HistoryWriter {
      append(rows: HistoryRow[]): Promise<void>;
      close(): Promise<void>;
    }
    export interface HistoryConnection {
      append(rows: Record<string, unknown>[]): Promise<void>;
      close(): Promise<void>;
    }

    // history/append.ts
    export const HISTORY_RETRY_DELAYS_MS = [500, 2000] as const;
    export type AppendOutcome = { ok: true } | { ok: false; error: unknown };
    export async function appendHistory(
      writer: HistoryWriter,
      rows: HistoryRow[],
      sleep?: (ms: number) => Promise<void>,
    ): Promise<AppendOutcome>;

    // history/noop.ts
    export class NoopHistoryWriter implements HistoryWriter {}

    // history/bigquery.ts
    export class BigQueryHistoryWriter implements HistoryWriter {
      constructor(open: () => Promise<HistoryConnection>);
    }

    // history/connection.ts (loaded with a dynamic import)
    export async function openBigQueryConnection(table: string): Promise<HistoryConnection>;

    // config.ts
    export const HISTORY_TABLE_PATTERN: RegExp;
    export interface JobConfig { /* existing fields */ historyTable?: string }

    // run.ts
    export interface RefreshResult { /* existing fields */ historyRows: HistoryRow[] }

    // refresh.ts
    export interface RefreshDeps {
      /* existing fields */
      createHistoryWriter?: (config: JobConfig) => HistoryWriter | Promise<HistoryWriter>;
      sleep?: (ms: number) => Promise<void>;
    }
    export function createHistoryWriter(config: JobConfig): HistoryWriter;

In `services/api/src/stations/repository.ts`: `export function nearbySql(mode: StationMode): string`. Returned `meters` and radius checks use the sphere (TD-34).

Library: `@google-cloud/bigquery-storage`, the latest release at implementation time, recorded in Artifacts and Notes. It authenticates with Application Default Credentials, which on Cloud Run is `chidock-refresh`.

Environment variables on `chidock-refresh`: the existing ones plus `HISTORY_TABLE=projects/<project>/datasets/chidock/tables/history`.

Log events: `snapshot_written` gains `historyRows`. New: `history_write_failed` (`ERROR`, `historyRows`, `message`).

Database: `db/schema.sql` creates only `snapshots` and its index, drops `history` if present, and grants the API `SELECT` and the refresh role `SELECT, INSERT, UPDATE` on `snapshots`.

Terraform at completion:

- `terraform/modules/bigquery`: inputs `project_id`, `region`, `labels`, `deletion_protection`, and `writer_member`; resources `google_bigquery_dataset.history`, `google_bigquery_table.history`, and `google_bigquery_dataset_iam_member.writer`; outputs `dataset_id`, `table_id`, and `table_path`.
- `terraform/modules/environment`: APIs gain `bigquery.googleapis.com` and `bigquerystorage.googleapis.com`; adds `module.bigquery`; refresh env gains `HISTORY_TABLE`; adds output `history_table`.
- `terraform/modules/monitoring`: adds `google_logging_metric.history_write_failed` and `google_monitoring_alert_policy.history_write_failed` ("History writes failing").
- Google Cloud resources per environment: BigQuery dataset `chidock` and table `chidock.history` in `us-central1`; no Cloud SQL `history` table.

Earlier plans consumed: EP-16 (`PostgresSnapshotWriter`, `db/schema.sql`, the IAM database users, and `createTestDatabase`) and EP-17 (`refreshOnce`, the `chidock-refresh` service, its monitoring, and `verify-env.sh`).
