# EP-16: Cloud SQL storage

- **Depends on:** EP-15 (done), so the deploy workflows and their dev verification run in GitHub Actions
- **Branch:** `codex/ep-16-cloud-sql-storage`
- **Owns:** `packages/shared/**`; `services/api/src/**`, `services/api/test/**` except `services/api/test/smoke/**`, `services/api/vitest.config.ts`, and `services/api/vitest.integration.config.ts`; `services/refresh-job/**`; `e2e/**`; `db/**` (new); `firebase.json` (deleted); `terraform/modules/cloud-sql/**` (new); `terraform/modules/firestore/**` (deleted); `terraform/modules/environment/**`, `terraform/modules/cloud-run/**`, `terraform/modules/apis/**`, `terraform/modules/monitoring/**`, and `terraform/modules/budget/**`; `terraform/scripts/**`; `AGENTS.md`, `docs/agents/**`, `docs/ARCHITECTURE.md`, `docs/TECHNICAL_DECISIONS.md`, `docs/PRODUCT_SPEC.md`, `docs/DIVVY_API.md`, `docs/README.md`, and `docs/specs/**` (deleted)
- **May also edit:** `.github/workflows/ci.yml` (the `node-checks` job only: drop Java, add the PostGIS service container and `TEST_DATABASE_URL`); root `package.json` (the `test:integration` and new `db:*` scripts, and removing `firebase-tools`); `services/api/package.json` (dependencies and the `dev` and `test:integration` scripts); `terraform/dev/**` and `terraform/prod/**` (environment inputs, outputs, and `removed` blocks); `terraform/tests/**`; `terraform/README.md` (Environments, Verify, Recovery, and a new Cloud SQL section); `docs/api/openapi.json` (regenerated only). EP-15 owns these. The shared `pnpm-lock.yaml` changes only through pnpm commands.
- **Human steps:** Yes (Terraform applies, the `postgres` password, installing the schema-step tools and running `db/schema.sql` once per environment, release tags, and deleting both Firestore databases)

## Purpose / Big Picture

Move ChiDock's station data from Firestore to Cloud SQL for PostgreSQL with PostGIS, as described in the owner's spec `docs/specs/CLOUD_SQL_SPEC.md`, and remove Firestore completely. After this plan, each environment has one small Cloud SQL instance with two tables. `snapshots` holds exactly one row per station with its latest state and a GiST-indexed `geography` point. `history` gains a row only when a station's counts or flags change, and is kept permanently. The refresh job writes both tables in one transaction. The API answers `/v1/trip` and `/v1/stations/nearby` with nearest-station SQL queries that read a few rows instead of a whole snapshot document, and `/v1/stations/{id}` with a primary-key lookup. Each Cloud Run workload signs in to the database as its own IAM database user: the API's user can only read `snapshots`, and only the refresh job's user can write.

PostGIS is PostgreSQL's geography extension; a GiST index lets `ORDER BY location <-> point` walk stations nearest-first without scanning the table. IAM database authentication means a service account signs in with a short-lived Google token instead of a password.

You can see it working when the dev API returns the same kinds of answers as before with a fresh `snapshot.ageSeconds`, when `SELECT count(*) FROM snapshots` in dev returns about 1,900 and `history` grows only by changed stations, when PR checks run integration tests against a PostGIS container with no Java, and when no Firestore code, dependency, emulator configuration, Terraform resource, or IAM grant remains. Firebase App Check stays.

## Progress

- [x] (2026-12-06 16:00Z) Authored this plan, added the owner's spec as `docs/specs/CLOUD_SQL_SPEC.md`, and registered the plan in the index. No code, infrastructure, or cloud operation was part of authoring.
- [x] (2026-12-08 01:34Z) The owner installed Docker Desktop. Observed `docker --version`: `Docker version 29.10.1, build c48360f`; the daemon was not running at the time.
- [ ] Confirm EP-15 is `done`; create `codex/ep-16-cloud-sql-storage` from an up-to-date `main`.
- [ ] Record the local limits before implementation: Docker Desktop is installed on the owner's machine and must be running (`docker info` succeeds) before `pnpm db:up` or integration tests. The agent sandbox blocks port binding, so local integration runs need approved escalation; PR CI is the fallback evidence.
- [ ] Verify the version facts in the Decision Log: Cloud SQL's PostGIS version on `POSTGRES_18`, the matching `postgis/postgis` tag, `db-f1-micro` on PostgreSQL 18, and the tier's connection limit.
- [ ] Milestone 1 (infrastructure): `terraform/modules/cloud-sql`, environment wiring and IAM, additive Cloud Run environment variables, `db/schema.sql`, `db/local.sh`, the shared test database helper, schema and grant integration tests, and the PostGIS service in PR CI. Open the Milestone 1 pull request.
- [ ] (Human) Milestone 1: install `libpq` and `cloud-sql-proxy`, apply Terraform, set the `postgres` password, and run `db/schema.sql` in dev and prod.
- [ ] Milestone 2 (code switch): characterization tests, the shared refactor, the refresh-job writer, the API repository, configuration, the end-to-end suite, `verify-env.sh`, removal of Firestore code, dependencies, emulator, and Java, and the documents. Open the Milestone 2 pull request.
- [ ] (Human) Milestone 2: merge, verify dev, tag, verify prod, check row counts.
- [ ] Milestone 3 (Firestore removal): `removed` blocks, Firestore module, Firestore IAM and API, leftover environment variables; final documents. Open the Milestone 3 pull request.
- [ ] (Human) Milestone 3: apply, delete both Firestore databases, confirm no-change plans.
- [ ] Record evidence and set the index status.

## Surprises & Discoveries

None yet.

## Decision Log

- Decision: run this plan after EP-15. Rationale: the owner recommended GitHub Actions first so the database plan wires into the new pipeline once. The owner then chose to apply the schema by hand, so there is no migration step to wire; the order still holds because this plan removes the end-to-end suite's Firestore read and the deployer's dev Firestore grant, which EP-15 moves from Cloud Deploy to GitHub Actions. Doing it after EP-15 changes them once. Confirmed. Date: 2026-12-06.
- Decision: connect with Google's Node.js Cloud SQL connector (`@google-cloud/cloud-sql-connector`, major 1) and node-postgres (`pg`, major 8), using automatic IAM database authentication over the instance's public IP, which has no authorized networks. Do not use Cloud Run's built-in Cloud SQL connection. Rationale: the built-in Unix-socket connection does not support automatic IAM authentication, and the owner said it is not required; the connector adds encryption and IAM sign-in in-process with no sidecar or password. Check the connector's `getOptions` arguments (`instanceConnectionName`, `ipType`, `authType`) against its documentation before use. Date: 2026-12-06.
- Decision: PostgreSQL 18 (`POSTGRES_18`), the newest major version and Cloud SQL's default, per the owner. Locally, use the `postgis/postgis` tag whose PostGIS version matches Cloud SQL's (expected `18-3.6`; Docker Hub marks 3.6 tags as no longer updated and recommends `18-3.7`, so matching Cloud SQL wins). Confirm the tag and that `db-f1-micro` is offered on PostgreSQL 18 before the first apply; if not, use the smallest shared-core tier that is and record it. Date: 2026-12-06.
- Decision: no migration runner or migration job. One idempotent file, `db/schema.sql`, creates the extension, tables, index, and grants. A person runs it once per environment as the built-in `postgres` user; local development and integration tests load it automatically. A later schema change edits `db/schema.sql` (or adds a numbered follow-up file) and lists running it as a human step in the plan that makes the change. Rationale: owner choice for simplicity. The cost is that dev and prod can drift if someone skips a step; `db/schema.sql` uses `IF NOT EXISTS` so rerunning it is safe. Date: 2026-12-06.
- Decision: start with a blank database; no Firestore backfill. Rationale: the refresh job rewrites every station on every run (every five minutes in dev, every minute in prod), so `snapshots` is complete after the first run. Firestore's history is one day of debugging data and is not carried over; the first run writes the full `history` baseline, as the spec describes. Owner confirmed. Date: 2026-12-06.
- Decision: add `capacity integer NOT NULL` to `snapshots`. It does not count as a change and is not copied to `history`. Rationale: the public `Station` contract (`services/api/src/schemas.ts`, `docs/api/openapi.json`, and the iOS app) returns `capacity`, and the spec's table omits it. Dropping it would break the API contract. The folded documentation records this deviation from the spec. Date: 2026-12-06.
- Decision: reads consider only "current" rows, whose `fetched_at` equals the newest `fetched_at` in `snapshots`. Rationale: the spec gives the refresh job no `DELETE`, so a station that leaves the feed keeps its last row forever. Today such a station disappears from `stations/latest`: `/v1/stations/{id}` returns 404 and selection never sees it. Filtering on the newest fetch keeps that behavior without a delete grant. Every station in a run gets that run's `fetched_at`, and the upsert's guard keeps the newest fetch. Date: 2026-12-06.
- Decision: the "recently reported" cutoff (`$4` in the spec's query) stays 60 minutes (`FRESHNESS_SECONDS = 3600`), computed from the API's clock. Rationale: current behavior; the owner did not ask to change it. Date: 2026-12-06.
- Decision: SQL does all spatial filtering and ordering; `packages/shared` keeps the product rules. Keep the constants (`FRESHNESS_SECONDS`, `NEAR_RADIUS_METERS`, `SERVICE_AREA_RADIUS_METERS`, thresholds), the enums, `availableCount`, `isUsable` (for `meetsThreshold` on a returned station), and a new pure `chooseSelection` that applies today's warning order to the candidates SQL returns. Delete `selectStation`'s full-list scan, `nearbyStations`, `checkServiceArea`, and the snapshot document code (`SnapshotJsonSchema`, `serializeSnapshot`, `parseSnapshot`, `snapshotDocumentId`, `defaultSnapshotFilePath`). Keep `geo.ts` (`haversineMeters`), which the directions limit and the app still use. Rationale: the owner moved selection into SQL; the warning rules are product logic that are clearer and easier to test in TypeScript, and only small candidate sets cross the wire. Date: 2026-12-06.
- Decision: `ST_Distance` on `geography` (WGS 84 spheroid) becomes the single source of distances, and `ST_DWithin` applies the 400 m and 1.5 km radii. Rationale: the spec requires `ST_Distance`. It differs from today's spherical haversine by under 0.5 percent, so `distanceMeters` values can move by a few meters and a station within a few meters of a radius can change sides. Characterization tests avoid those boundaries. Date: 2026-12-06.
- Decision: each API request runs its queries in one `BEGIN READ ONLY ISOLATION LEVEL REPEATABLE READ` transaction. Rationale: `/v1/trip` runs several queries, and a refresh can commit between them; one transaction gives one consistent refresh, as one Firestore document did. Date: 2026-12-06.
- Decision: remove the file snapshot writer and store and the `SNAPSHOT_STORE`, `SNAPSHOT_WRITER`, and `SNAPSHOT_FILE` settings. Local development runs against the PostGIS container. Rationale: a file store would need its own copy of the selection logic that just moved into SQL. Docker becomes a local prerequisite; the owner installed Docker Desktop on 2026-12-07. Date: 2026-12-06.
- Decision: connection settings come from environment variables. On Cloud Run, `DATABASE_INSTANCE` (the instance connection name), `DATABASE_USER` (the IAM user), and `DATABASE_NAME` (default `chidock`) select the connector with IAM. Locally, `DATABASE_URL` selects a password connection. Configuration fails when neither or both are set, and refuses `DATABASE_URL` when `K_SERVICE` or `CLOUD_RUN_JOB` is set, the same way the API refuses to start with App Check off on Cloud Run. Pool size: API 3 connections per instance, refresh job 1. Rationale: the spec asks for the same code locally and in production; `db-f1-micro` allows about 25 connections, and prod runs up to 5 API instances. Confirm the tier's `max_connections` during implementation. Date: 2026-12-06.
- Decision: put the pool factory and settings loader in a new `@chidock/shared/db` subpath export, not in the package index or `@chidock/shared/mobile`. Rationale: the API and job share it, and the app must never import `pg`. Date: 2026-12-06.
- Decision: the write path follows the spec: a temporary `incoming` table (`ON COMMIT DROP`) filled with one `INSERT ... SELECT FROM unnest(...)`, the `history` insert, then the guarded upsert, in one transaction. The writer returns the number of `history` rows it appended, and the job logs it as `historyRows` in its existing `snapshot_written` event. Delete `MAX_SNAPSHOT_BYTES` and the `bytes` log field, which existed for Firestore's 1 MiB document limit. Rationale: one round trip for 1,900 rows; the log shows history growth without a database query. Date: 2026-12-06.
- Decision: the admin is the built-in `postgres` user, which owns the tables. A person sets its password with `gcloud sql users set-password --prompt-for-password`; it never enters Terraform state or the repository. They run `db/schema.sql` through the Cloud SQL Auth Proxy and `psql`, which pass the two IAM user names as `psql` variables. Rationale: the spec names `postgres` for schema work, and a write-only password argument would tie this plan to a provider feature not yet checked. Date: 2026-12-06.
- Decision: one instance per environment, `chidock-dev` and `chidock-prod`, in `us-central1`; Enterprise edition, `db-f1-micro`, 10 GB SSD with automatic storage increase, daily automated backups, point-in-time recovery off, deletion protection off in dev and on in prod, IAM authentication flag on, public IP with no authorized networks, and encrypted connections only. Rationale: the spec's choices. Point-in-time recovery was an open question in the spec; daily backups cost less and the data can be rebuilt from the feed, so recovery is off. Deletion protection picks a value per environment, so it is a setting, not a toggle (`docs/agents/GUARDRAILS.md`). Date: 2026-12-06.
- Decision: deliver in three milestones, each its own pull request from this branch restarted from `main`. Milestone 1 adds the instance, IAM, schema, and test harness without changing application code. Milestone 2 switches the code and is deployed to dev and then prod. Milestone 3 removes Firestore. Rationale: the code switch needs the schema in place before its first deploy, and Firestore must stay until prod runs the new code, so an image rollback still works. Each Terraform apply then happens from `main`. Date: 2026-12-06.
- Decision: the end-to-end suite reads station data only through the API. D1 becomes "a refresh just happened": after the workflow's refresh, the nearby response has at least one station and `snapshot.ageSeconds` of at most 180. Delete `e2e/src/firestore.ts` and its test, the `FIRESTORE_READ_FAILED` code, and the Firestore document validators, and move `vitest`, `vite`, and the rest of the package's runtime dependencies to development dependencies, since EP-15 runs the suite on the runner. Rationale: the owner wants this simple; the deployer then needs no database access. Date: 2026-12-06.
- Decision: `terraform/scripts/verify-env.sh` replaces its Firestore `snapshot` and `history` checks with one `database` check: `gcloud sql instances describe` reports `RUNNABLE`. Snapshot freshness stays covered by the `execution` check and by smoke's 600-second limit. Rationale: a person's credentials can describe the instance read-only; querying the database would need a proxy and a database login. Date: 2026-12-06.
- Decision: no change to the budget or monitoring modules. The budget stays $25 a month per environment (TD-17); the spec estimates the database at about $10 a month per environment, which still leaves room, and the 50 percent alert may fire sooner in dev. Snapshot age is still measured from the `snapshot_written` log event, which the job writes after the transaction commits, so the stale-data alert keeps its meaning. Rationale: neither assumption changed enough to need new resources. Date: 2026-12-06.
- Decision: integration tests run against PostGIS. Each test file creates its own database from `TEST_DATABASE_URL` (default `postgres://postgres:dev@localhost:5432/postgres`, the local container), applies `db/schema.sql` with two local login roles that mirror the IAM users, and drops the database afterwards. PR CI runs the same image as a service container in `ci.yml`'s `node-checks` job, without Java. Rationale: owner requirement; per-file databases keep the two packages' suites independent. Date: 2026-12-06.
- Decision: fold `docs/specs/CLOUD_SQL_SPEC.md` into `docs/ARCHITECTURE.md` (data model, flows, access, cost, local development), `docs/TECHNICAL_DECISIONS.md` (TD-31), and `docs/PRODUCT_SPEC.md`, then delete it and the empty `docs/specs/` folder. Its remaining open questions (history retention after the first week, logging renames or moves) become Open Questions in `docs/ARCHITECTURE.md`. Rationale: owner request. Date: 2026-12-06.

## Outcomes & Retrospective

Not started.

## Context and Orientation

Today the refresh job (`services/refresh-job`) fetches Divvy's `station_information` and `station_status`, merges them with `mergeFeeds` from `packages/shared`, and writes one Firestore document `stations/latest` plus a copy `snapshots/<fetch time>` that a TTL policy deletes after a day. The API (`services/api`) reads the whole `stations/latest` document (a few hundred KB) on every station request and selects stations in memory. Read the spec `docs/specs/CLOUD_SQL_SPEC.md`, `docs/ARCHITECTURE.md` sections 2, 4, 6, and 8, and `docs/TECHNICAL_DECISIONS.md` TD-06, TD-16, TD-17, and TD-30 (added by EP-15). No TD records the original Firestore choice; it lives in the architecture and product spec.

Every Firestore touchpoint, as of 2026-12-06:

- **Shared:** `packages/shared/src/snapshot.ts` (the `Snapshot` document shape with `schemaVersion`, `feedLastUpdated`, `stationCount`, and `stations`; JSON schema, serialize and parse, `snapshotDocumentId`, `defaultSnapshotFilePath`, and a comment about Firestore readers passing a `Date`) and `packages/shared/src/selection.ts` (`isUsable`, `selectStation`, `nearbyStations`, `checkServiceArea`, all scanning the full station list with `haversineMeters`), with tests in `packages/shared/test/snapshot.test.ts` and `selection.test.ts`. `packages/shared/src/mobile.ts` re-exports constants and enums to the app and must keep doing so.
- **API:** `services/api/src/snapshot/store.ts` (`SnapshotStore`, `requireSnapshot`), `firestoreStore.ts`, `fileStore.ts`; `src/server.ts` (creates the store); `src/config.ts` (`SnapshotStoreKind`, `SNAPSHOT_STORE`, `SNAPSHOT_FILE`, and `GCP_PROJECT_ID` required for Firestore or App Check); `src/services/stationService.ts`, `src/services/tripService.ts`, `src/trip/planTrip.ts`, `src/presenters.ts`, `src/app.ts`, `src/openapi.ts`, and `src/routes/v1/{index,stations,trip}.ts` (pass the store); tests `test/integration/firestoreStore.int.test.ts`, `test/snapshot.test.ts`, `test/helpers.ts`, and the store fakes in `test/stations.test.ts`, `test/services/*.test.ts`, `test/appCheck.test.ts`, `test/logging.test.ts`, and `test/config.test.ts`; `vitest.config.ts` (an `@opentelemetry/api` workaround for the Firestore SDK); `package.json` (`@google-cloud/firestore`, the emulator `test:integration` script).
- **Refresh job:** `services/refresh-job/src/writers/{types,firestore,file}.ts`, `src/main.ts` (creates the writer, logs `snapshot_written` with `bytes`), `src/run.ts` (`MAX_SNAPSHOT_BYTES`), `src/config.ts` (`SnapshotWriterKind`, `SNAPSHOT_WRITER`, `SNAPSHOT_FILE`, `GCP_PROJECT_ID`); tests `test/integration/firestore.int.test.ts`, `test/writers.test.ts`, `test/main.test.ts`, `test/config.test.ts`, `test/run.test.ts`; `vitest.config.ts`; `package.json`.
- **End-to-end:** `e2e/src/firestore.ts`, `e2e/test/unit/firestore.test.ts`, `e2e/test/deployed/snapshot.test.ts` (D1 reads `stations/latest` and its history copy), `e2e/src/shapes.ts` and `failure.ts` (Firestore validators and codes), `e2e/package.json`, and the Vitest configs' Firestore workaround.
- **Tooling:** `firebase.json` (emulator configuration), root `package.json` (`firebase-tools`; serial `test:integration`), `.github/workflows/ci.yml` (Temurin Java 21 for the emulator), and the Java line in the index's prerequisites.
- **Terraform:** `terraform/modules/firestore` (database, TTL field, unindexed station arrays); `terraform/modules/environment/main.tf` (the `firestore.googleapis.com` API, `module "firestore"`, and `SNAPSHOT_STORE` and `SNAPSHOT_WRITER` in the Cloud Run environment); `terraform/modules/environment/iam.tf` (`google_project_iam_member.api_datastore_viewer`, `google_project_iam_member.refresh_datastore_user`, and the dev-only `google_project_iam_member.deployer_e2e_firestore_viewer`); `variables.tf` (`firestore_delete_protection`); `moved.tf`; `terraform/dev/main.tf` and `terraform/prod/main.tf` (`firestore_delete_protection`); tests in `modules/environment/tests/*.tftest.hcl`, `modules/firestore/tests`, `modules/apis/tests`, `modules/cloud-run/tests`, `terraform/tests/test_roots.py`, and `test_state_moves.py`. `modules/service-accounts` is generic: the account display names do not mention Firestore. The Firestore roles are named resources in `iam.tf`.
- **Scripts and docs:** `terraform/scripts/verify-env.sh` and its test (Firestore REST reads), `terraform/README.md`, `AGENTS.md` (layout and the "only the refresh job writes Firestore" rule), `docs/agents/GUARDRAILS.md`, `docs/agents/TESTING.md`, `docs/agents/STYLE.md` (enum values in "Firestore"), `docs/ARCHITECTURE.md`, `docs/PRODUCT_SPEC.md` (storage, security, region, refresh, and reads), and `docs/DIVVY_API.md` (the 1 MiB document note).

Firebase App Check is separate from Firestore and stays: the Firebase project, the iOS app, `firebaseappcheck.googleapis.com`, `firebase-admin` in the API, the `appcheck-smoke` signer, and `GCP_PROJECT_ID` on the API.

Selection rules the SQL must reproduce (`packages/shared/src/selection.ts`): a station is usable for pickup when `is_renting` and for dropoff when `is_returning`, and only if it reported within 60 minutes. Nearby lists usable stations with at least `min` bikes or docks, nearest first, ties by station ID. Trip selection takes the nearest usable station with at least `min`; if it is within 400 m it wins with no warning; otherwise the usable station within 400 m with the most bikes or docks (at least one) wins with a low-availability warning; otherwise the nearest qualifying station wins with a far warning; otherwise there is none (503 `NO_USABLE_STATION`). A point is in the service area when any current station, usable or not, is within 1.5 km.

## Plan of Work

### Milestone 1: add the database (no application change)

1. **`terraform/modules/cloud-sql`.** One module for the Cloud SQL resource type: `google_sql_database_instance`, its `google_sql_database`, and one `google_sql_user` per IAM service account (type `CLOUD_IAM_SERVICE_ACCOUNT`, name = the email without `.gserviceaccount.com`). Inputs: `project_id`, `region`, `instance_name`, `database_version` (`POSTGRES_18`), `tier` (`db-f1-micro`), `disk_size_gb` (10), `deletion_protection`, `database_name` (`chidock`), `iam_service_accounts` (map of key to email), `labels`. Fixed settings: Enterprise edition, `PD_SSD`, `disk_autoresize = true`, backups enabled at `08:00` UTC with point-in-time recovery off, `ipv4_enabled = true` with no authorized networks, `ssl_mode = "ENCRYPTED_ONLY"`, flag `cloudsql.iam_authentication = on`. Outputs: `connection_name`, `instance_name`, `database_name`, `iam_user_names` (map). A mocked `terraform test` asserts each setting, red first against placeholder values.
2. **Environment wiring.** In `terraform/modules/environment`, add `sqladmin.googleapis.com` to the APIs; call the module with instance name `chidock-dev` or `chidock-prod` (built from `var.env`) and the API and refresh accounts; add the variable `database_deletion_protection` (dev `false`, prod `true`); grant both runtime accounts `roles/cloudsql.client` and `roles/cloudsql.instanceUser`; add `DATABASE_INSTANCE`, `DATABASE_NAME`, and `DATABASE_USER` to the API and job environment maps (each workload gets its own user); and output `database_connection_name`, `database_name`, and `database_users` (keys `api`, `refresh`). The running images ignore the new variables. Re-export the outputs from both roots; extend `test_roots.py`.
3. **`db/schema.sql`.** The spec's SQL with `capacity`, written to be rerun: `CREATE EXTENSION IF NOT EXISTS postgis`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, and grants to `:"api_user"` and `:"refresh_user"` (`psql` variables). See Artifacts.
4. **Local database.** Add `db/local.sh` with `up` (start `chidock-db` from the pinned `postgis/postgis` image on port 5432 with password `dev`, wait for `pg_isready`, create database `chidock`, create login roles `chidock_api` and `chidock_refresh` with password `dev` if missing, and apply `db/schema.sql` through `docker exec ... psql` with those role names), `down`, and `psql`. Add root scripts `db:up`, `db:down`, and `db:psql`. The local password is for a throwaway container and is not a secret.
5. **Test database helper.** Add `packages/shared/src/testing/database.ts`, exported from `@chidock/shared/testing`: `createTestDatabase()` creates `chidock_test_<random>` from `TEST_DATABASE_URL`, creates the two roles if missing, applies `db/schema.sql` (substituting the two `psql` variables with quoted role names), and returns `{ adminUrl, apiUrl, refreshUrl, drop() }`. It throws a clear error if the server is unreachable; tests never skip silently.
6. **Schema tests.** Add `packages/shared/test/integration/schema.int.test.ts` and a `test:integration` script and config for `@chidock/shared`: as the API role, `INSERT` into `snapshots` and any access to `history` fail; as the refresh role, `DELETE` and `UPDATE` on `history` and `DELETE` on `snapshots` fail; the GiST index exists; rerunning the schema changes nothing. Red: run against a schema file without the grants and see the permission assertions fail.
7. **PR CI.** In `ci.yml`'s `node-checks` job add a `postgis` service with the pinned image, `POSTGRES_PASSWORD`, port `5432:5432`, and a `pg_isready` health check, and set `TEST_DATABASE_URL`. Keep Java until Milestone 2 removes the emulator tests.

### Milestone 2: switch the code

Work in red-green-refactor order. Characterize first, so the switch keeps behavior.

1. **Characterize selection.** Add an integration test that loads a fixture of stations (from `@chidock/shared/testing`'s station builders, placed well away from the 400 m and 1.5 km boundaries) into a test database and, for a grid of points and both modes, compares today's `selectStation`, `nearbyStations`, and `checkServiceArea` with the new repository plus `chooseSelection`: same station IDs and warnings, distances within 0.5 percent. It fails until the repository exists. Delete the old scanning functions only after it passes, and keep the test against expected values recorded from them.
2. **Shared package.** Add `chooseSelection(mode, candidates)` with unit tests moved from `selectStation`'s cases. Reduce `Snapshot` to `{ fetchedAt: Date; stations: CompactStation[] }` (`mergeFeeds` returns it; `schemaVersion`, `feedLastUpdated`, and `stationCount` go), change `snapshotAgeSeconds` and `isSnapshotStale` to take `fetchedAt`, delete the JSON and document helpers, and add the `./db` export (`loadDatabaseSettings`, `createPool`) with `pg` and the connector as dependencies of `@chidock/shared`. Unit-test `loadDatabaseSettings` for each rule in the Decision Log.
3. **Refresh job.** Add `src/writers/postgres.ts` (`PostgresSnapshotWriter`) implementing the spec's transaction. `SnapshotWriter.write` returns `{ historyRows: number }`. Integration tests (`test/integration/postgresWriter.int.test.ts`) prove: the first run inserts every station into both tables; a second identical run appends no history; a changed count appends exactly one row; a change only to `last_reported`, `name`, `location`, or `capacity` appends none but updates `snapshots`; an older `fetched_at` never overwrites a newer one; a failure mid-transaction leaves both tables unchanged; a station that leaves the feed keeps its row with the older `fetched_at`. `main.ts` creates a pool of 1 from `loadDatabaseSettings`, closes it, and logs `historyRows` instead of `bytes`. Delete the Firestore and file writers, `MAX_SNAPSHOT_BYTES`, `SnapshotWriterKind`, and the Firestore dependency. The `start:local` script sets `DATABASE_URL=postgres://chidock_refresh:dev@localhost:5432/chidock` when it is unset.
4. **API.** Add `src/stations/repository.ts` with the `StationRepository` interface and `PostgresStationRepository` (queries in Artifacts), and replace `SnapshotStore` and `requireSnapshot` in the services, routes, `app.ts`, `openapi.ts`, and `server.ts`. An empty table or any database error becomes 503 `SNAPSHOT_UNAVAILABLE` with a `snapshot_read_failed` log that carries only the error class and SQLSTATE code; never log SQL parameters, which hold coordinates. `planTrip` takes the repository's reader instead of a snapshot. Replace the store fakes in tests with an in-memory `StationRepository` in `test/helpers.ts`. Integration tests (`test/integration/stationRepository.int.test.ts`) cover each query, the current-rows rule, the 60-minute cutoff, ties ordered by station ID, and that the API role cannot write. Delete `src/snapshot/`, `SnapshotStoreKind`, `SNAPSHOT_STORE`, `SNAPSHOT_FILE`, and the Firestore dependency; `GCP_PROJECT_ID` stays required when App Check is enforced. The `dev` script sets `DATABASE_URL=postgres://chidock_api:dev@localhost:5432/chidock` when it is unset. Regenerate `docs/api/openapi.json`; it must not change except descriptions that mention storage.
5. **Integration tooling.** Each package's `test:integration` becomes `vitest run --config vitest.integration.config.ts`; delete `firebase.json`, `firebase-tools`, the emulator scripts, the `@opentelemetry/api` workarounds that existed only for the Firestore SDK (keep any still needed by `firebase-admin`, verified by tests), and the Java step in `ci.yml`.
6. **End-to-end suite.** Rewrite D1 as in the Decision Log, delete the Firestore helper, test, codes, and validators, and move runtime dependencies to development dependencies. The helper unit tests still run in `pnpm test`.
7. **Verification script.** Change `verify-env.sh` and `test-verify-env.sh` as in the Decision Log: stub `gcloud sql instances describe` and require `RUNNABLE`; remove the Firestore token and `curl` calls.
8. **Documents.** `docs/ARCHITECTURE.md`: replace Firestore in the context diagram, component table, request and refresh sequences, data model (both tables, the change-detection table, and the point-in-time query), security, monitoring, and the "possible optimization" note; add Cloud SQL access, cost, and local development from the spec, and the spec's remaining open questions. `docs/TECHNICAL_DECISIONS.md`: add TD-31 (Cloud SQL for PostgreSQL 18 with PostGIS, two tables, SQL selection, IAM database users through the connector; replaces the Firestore storage design), and update TD-06 (region list), TD-16 (`chidock-api` reads `snapshots`, `chidock-refresh` writes both tables), and TD-17 (note the database cost). `docs/PRODUCT_SPEC.md`: the storage, security, region, refresh, and station-read paragraphs. `AGENTS.md`: the layout (`db/`, integration tests against PostGIS), the commands table (`pnpm db:up`, `pnpm test:integration` needs Docker, not Java), and the boundary rule reworded as "The API service only reads the database and never calls Divvy; only the refresh job writes station data or calls Divvy." `docs/agents/GUARDRAILS.md` (same rule; deployment identities have no database access), `docs/agents/TESTING.md` (integration layer), `docs/agents/STYLE.md` ("the database" in place of "Firestore"), `docs/DIVVY_API.md` (drop the document-limit note), `docs/README.md` (drop the spec link), and `terraform/README.md` (Cloud SQL setup, schema step, Verify table). Delete `docs/specs/CLOUD_SQL_SPEC.md`. Note in this plan's index row that Docker replaces Java as a local prerequisite.

### Milestone 3: remove Firestore

Start only after prod has run Milestone 2's images for at least one day without a rollback.

1. In `terraform/dev/main.tf` and `terraform/prod/main.tf` add `removed { from = module.environment.module.firestore lifecycle { destroy = false } }`. Delete `terraform/modules/firestore`, the `firestore` module call, `firestore_delete_protection`, the `api_datastore_viewer`, `refresh_datastore_user`, and dev-only `deployer_e2e_firestore_viewer` grants in `iam.tf`, `firestore.googleapis.com` from the API list (the module never disables APIs), `SNAPSHOT_STORE` and `SNAPSHOT_WRITER` from the Cloud Run environment, and `GCP_PROJECT_ID` from the job's environment. Delete the obsolete `moved` entries for Firestore addresses. Update every Terraform test, `test_roots.py`, and `test_state_moves.py`; the state-move test must show the Firestore addresses forgotten, never destroyed.
2. Finish the documents: no `rg -i firestore` match outside `docs/exec-plans/`, and `terraform/README.md` records the deletion steps below.

## Concrete Steps

Agent commands run from the repository root without cloud credentials. Integration tests need a running PostGIS container (`pnpm db:up`) and approved escalation for the local port.

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-16-cloud-sql-storage

# Milestone 1
terraform -chdir=terraform/modules/cloud-sql test        # red against placeholders, then green
terraform -chdir=terraform/modules/environment test
python3 terraform/tests/test_roots.py
pnpm db:up
pnpm --filter @chidock/shared run test:integration       # schema and grant tests
bash scripts/ci/check.sh
sh scripts/ci/terraform-check.sh

# Milestone 2
pnpm --filter @chidock/shared add pg@^8 @google-cloud/cloud-sql-connector@^1
pnpm --filter @chidock/shared add -D @types/pg@^8
pnpm --filter @chidock/api remove @google-cloud/firestore
pnpm --filter @chidock/refresh-job remove @google-cloud/firestore
pnpm --filter @chidock/e2e remove @google-cloud/firestore
pnpm remove -w firebase-tools
pnpm test
pnpm test:integration
pnpm job:run
bash terraform/scripts/test-verify-env.sh
pnpm openapi && git diff --exit-code docs/api/openapi.json

# Milestone 3
terraform -chdir=terraform/modules/environment test
python3 terraform/tests/test_state_moves.py
rg -n -i firestore --glob '!docs/exec-plans/**' --glob '!pnpm-lock.yaml'

# Every milestone
bash scripts/ci/check.sh
pnpm build
sh scripts/ci/terraform-check.sh
git diff --check
```

### Human steps: Milestone 1

1. Install the tools for the schema step. Docker Desktop is already installed; start it before running `pnpm db:up` or the integration tests.

```sh
brew install libpq cloud-sql-proxy
```

2. After Milestone 1 merges, apply Terraform. Review the plans first: each environment adds one instance, one database, two users, four project grants, and new Cloud Run environment variables, and destroys nothing.

```sh
for ROLL_ROOT in ops dev prod; do terraform -chdir=terraform/$ROLL_ROOT plan; done
terraform/scripts/apply.sh
```

3. For each environment, dev first, set the `postgres` password (prompted, never stored in the repository) and run the schema through the Auth Proxy. `psql` prompts for the password.

```sh
ROLL_ENV=dev
ROLL_PROJECT=$(terraform -chdir=terraform/$ROLL_ENV output -raw project_id)
ROLL_CONNECTION=$(terraform -chdir=terraform/$ROLL_ENV output -raw database_connection_name)
gcloud sql users set-password postgres --instance="chidock-$ROLL_ENV" --project="$ROLL_PROJECT" --prompt-for-password
cloud-sql-proxy --port 6543 "$ROLL_CONNECTION" &
"$(brew --prefix libpq)/bin/psql" "host=127.0.0.1 port=6543 dbname=chidock user=postgres" -v ON_ERROR_STOP=1 \
  -v api_user="$(terraform -chdir=terraform/$ROLL_ENV output -json database_users | jq -r .api)" \
  -v refresh_user="$(terraform -chdir=terraform/$ROLL_ENV output -json database_users | jq -r .refresh)" \
  -f db/schema.sql
kill %1
gcloud sql instances describe "chidock-$ROLL_ENV" --project="$ROLL_PROJECT" --format='value(state,databaseVersion,settings.tier)'
```

Repeat with `ROLL_ENV=prod`. Require `RUNNABLE POSTGRES_18 db-f1-micro` (or the tier recorded in the Decision Log).

### Human steps: Milestone 2

1. Merge Milestone 2. The `deploy-dev` run must pass refresh, smoke, and every end-to-end scenario. Then check the data and run the usual verification:

```sh
terraform/scripts/verify-env.sh dev
terraform -chdir=terraform/dev plan
```

Through the Auth Proxy as in Milestone 1, run `SELECT count(*) FROM snapshots;` (about 1,900), `SELECT count(*) FROM history;` (the baseline plus changes), and `SELECT pg_size_pretty(pg_total_relation_size('history'));`, and record the numbers.

2. Tag the verified commit and watch `promote-prod`; then `terraform/scripts/verify-env.sh prod`, the same row counts in prod, and no-change plans for every root. Wait at least one day before Milestone 3.

### Human steps: Milestone 3

After Milestone 3 merges, apply, confirm Terraform forgot both Firestore databases without destroying them, then delete them. Prod's database has delete protection, which must be turned off first.

```sh
terraform/scripts/apply.sh
for ROLL_ENV in dev prod; do
  ROLL_PROJECT=$(terraform -chdir=terraform/$ROLL_ENV output -raw project_id)
  gcloud firestore databases update --database='(default)' --no-delete-protection --project="$ROLL_PROJECT"
  gcloud firestore databases delete --database='(default)' --project="$ROLL_PROJECT" --quiet
done
for ROLL_ROOT in ops dev prod; do terraform -chdir=terraform/$ROLL_ROOT plan; done
```

## Validation and Acceptance

Every behavior change starts with a focused test that fails on an assertion; an import, connection, or setup error does not count (`docs/agents/TESTING.md`). Integration tests that cannot reach a database fail, they never skip.

1. **Terraform.** The cloud-sql module test fails on placeholder values, then passes for every fixed setting and both IAM users with the right names. Environment and root tests show the instance per environment, the two Cloud SQL roles on exactly the two runtime accounts, the database variables on each workload with its own user, and, after Milestone 3, no Firestore resource, grant, API, or variable, with the `removed` blocks forgetting rather than destroying.
2. **Schema and grants.** The shared schema tests prove every grant in the spec and that rerunning the schema is harmless.
3. **Writer.** The refresh-job integration tests in Plan of Work step 3 pass; the unit tests prove `historyRows` reaches the `snapshot_written` log and no `bytes` field remains.
4. **Reads.** The characterization test matches the old selection for the fixture grid; repository integration tests pass; API unit tests pass with the in-memory repository; `docs/api/openapi.json` is unchanged apart from storage wording. A trip, nearby, and station request against a local API with data from `pnpm job:run` returns 200.
5. **Tooling.** `bash scripts/ci/check.sh` passes locally with the container and in PR CI with the service container; `ci.yml` has no Java step; `rg -n 'firebase-tools|emulators|setup-java'` finds nothing outside plans.
6. **Live (human evidence).** Dev and prod deploy Milestone 2 with passing verification; row counts and history size are recorded; prod keeps serving through Milestone 3; both Firestore databases are deleted; every `terraform plan` reports `No changes.`.

## Idempotence and Recovery

`db/schema.sql` can be rerun at any time. Terraform applies are repeatable; the instance has deletion protection in prod. Each refresh rewrites every station, so a lost or emptied `snapshots` table heals on the next run; `history` restarts its baseline the same way, and daily backups cover accidental loss.

Before Milestone 3, rolling back to the previous images (`docs/exec-plans/EP-15-github-actions-delivery.md`, Idempotence and Recovery) returns that environment to Firestore, which still exists with its grants and environment defaults; the old refresh image refills it within one interval. After Milestone 3, images older than Milestone 2 cannot run, so roll forward instead. If a Milestone 2 deployment fails in dev, the API's traffic stays on the previous revision; fix forward or restore the job image from the run summary.

If the schema step fails partway, rerun it. If the `postgres` password is lost, set a new one with the same command. If Terraform shows drift on the instance after Google changes a default, record it and set the value explicitly rather than ignoring the field.

## Artifacts and Notes

`db/schema.sql` differs from the spec only in `capacity`, `IF NOT EXISTS`, and the grant targets:

```sql
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS snapshots (
  station_id    text PRIMARY KEY,
  name          text NOT NULL,
  location      geography(Point, 4326) NOT NULL,
  capacity      integer NOT NULL,
  bikes         integer NOT NULL,
  ebikes        integer NOT NULL,
  docks         integer NOT NULL,
  is_renting    boolean NOT NULL,
  is_returning  boolean NOT NULL,
  last_reported timestamptz,
  fetched_at    timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS snapshots_location_idx ON snapshots USING GIST (location);
-- history exactly as in the spec, with IF NOT EXISTS
GRANT SELECT ON snapshots TO :"api_user";
GRANT SELECT, INSERT, UPDATE ON snapshots TO :"refresh_user";
GRANT INSERT ON history TO :"refresh_user";
```

Read queries (`$1` longitude, `$2` latitude; points are always built longitude first; `current` is the newest `fetched_at`, read first in the same transaction):

```sql
SELECT max(fetched_at) AS current FROM snapshots;

-- nearby, and the "nearest qualifying" selection candidate with LIMIT 1 (pickup shown;
-- dropoff uses is_returning and docks)
SELECT station_id, name, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng,
       capacity, bikes, ebikes, docks, is_renting, is_returning, last_reported,
       ST_Distance(location, ST_MakePoint($1, $2)::geography) AS meters
FROM snapshots
WHERE fetched_at = $3 AND is_renting AND bikes >= $4 AND last_reported >= $5
ORDER BY location <-> ST_MakePoint($1, $2)::geography, station_id
LIMIT $6;

-- low-availability fallbacks: usable within 400 m with at least one bike or dock
... WHERE fetched_at = $3 AND is_renting AND bikes >= 1 AND last_reported >= $4
      AND ST_DWithin(location, ST_MakePoint($1, $2)::geography, 400)

-- service area: any current station within 1.5 km
SELECT EXISTS (SELECT 1 FROM snapshots
  WHERE fetched_at = $3 AND ST_DWithin(location, ST_MakePoint($1, $2)::geography, 1500));

-- one station
SELECT ... FROM snapshots WHERE station_id = $1 AND fetched_at = $2;
```

Cloud Run environment after Milestone 3 (values from Terraform):

| Variable | API | Refresh job |
| --- | --- | --- |
| `DATABASE_INSTANCE` | `chidock-<env>-ef32:us-central1:chidock-<env>` | same |
| `DATABASE_NAME` | `chidock` | `chidock` |
| `DATABASE_USER` | `chidock-api@chidock-<env>-ef32.iam` | `chidock-refresh@chidock-<env>-ef32.iam` |
| `GCP_PROJECT_ID` | the environment project (App Check) | removed |

Expected `snapshot_written` log fields: `event`, `stationCount`, `historyRows`, `fetchedAt`, `durationMs`, `stats`. Coordinates, SQL text, and parameters never appear in logs.

Cost (spec, per environment per month): instance about $7.67, 10 GB SSD about $1.70, backups under $0.50, same-region traffic free; each extra GB of history about $0.17. `db-f1-micro` has no SLA; `db-g1-small` is about $26.

References to check during implementation: [Cloud SQL IAM authentication](https://docs.cloud.google.com/sql/docs/postgres/iam-authentication), [Node.js connector](https://github.com/GoogleCloudPlatform/cloud-sql-nodejs-connector), [Cloud SQL database versions](https://docs.cloud.google.com/sql/docs/postgres/db-versions), [PostGIS image tags](https://hub.docker.com/r/postgis/postgis/), [GitHub Actions service containers](https://docs.github.com/en/actions/tutorials/use-containerized-services/create-postgresql-service-containers).

Authoring validation (2026-12-06) is recorded in the plan index revision note. During implementation, record red and green output, installed versions (`pg`, the connector, the PostGIS image tag, Cloud SQL's PostGIS version), and the human evidence: plan summaries, instance state, row counts, history size, run IDs, and no-change plans. Never record passwords, tokens, coordinates, or search text.

## Interfaces and Dependencies

- **Earlier plans:** EP-15 (`deploy-dev.yml`, `promote-prod.yml`, deployer grants, `run-deployed-e2e.sh`), EP-12 (`@chidock/e2e`), EP-08 (`verify-env.sh`), EP-07 and EP-13 (environment module and roots), EP-01 to EP-04 (shared domain, job, API).
- **Shared (`@chidock/shared`):** `interface Snapshot { fetchedAt: Date; stations: CompactStation[] }`; `snapshotAgeSeconds(fetchedAt: Date, now: Date): number`; `isSnapshotStale(fetchedAt: Date, now: Date): boolean`; `interface SelectionCandidates { nearest: NearbyStation | null; nearby: NearbyStation[] }`; `chooseSelection(mode: StationMode, candidates: SelectionCandidates): Selection | null`; `availableCount` and `isUsable` unchanged. `@chidock/shared/db`: `enum DatabaseAuth { Iam = 'iam', Password = 'password' }`; `loadDatabaseSettings(env): DatabaseSettings`; `createPool(settings: DatabaseSettings, options: { max: number }): Promise<DatabasePool>` with `interface DatabasePool { pool: pg.Pool; close(): Promise<void> }`. `@chidock/shared/testing`: `createTestDatabase(): Promise<TestDatabase>`. `@chidock/shared/mobile` unchanged.
- **API:** `interface StationReader { nearby(query): Promise<NearbyStation[]>; selectionCandidates(query): Promise<SelectionCandidates>; inServiceArea(point: LatLng): Promise<boolean>; byId(id: string): Promise<CompactStation | null> }`; `interface StationRepository { read<T>(work: (reader: StationReader, fetchedAt: Date) => Promise<T>): Promise<T> }`; `PostgresStationRepository`. Error code `SNAPSHOT_UNAVAILABLE` and response shapes unchanged.
- **Refresh job:** `interface SnapshotWriter { write(snapshot: Snapshot): Promise<{ historyRows: number }>; close(): Promise<void> }`; `PostgresSnapshotWriter`.
- **Environment variables:** `DATABASE_INSTANCE`, `DATABASE_USER`, `DATABASE_NAME`, or locally `DATABASE_URL`; `TEST_DATABASE_URL` for integration tests. Removed: `SNAPSHOT_STORE`, `SNAPSHOT_WRITER`, `SNAPSHOT_FILE`, and the job's `GCP_PROJECT_ID`.
- **Database:** instance `chidock-<env>` (`POSTGRES_18`, `db-f1-micro`, `us-central1`), database `chidock`, tables `snapshots` and `history`, index `snapshots_location_idx`, IAM users `chidock-api@<project>.iam` and `chidock-refresh@<project>.iam`, admin `postgres`. File `db/schema.sql`; script `db/local.sh up|down|psql`; root scripts `db:up`, `db:down`, `db:psql`.
- **Terraform:** module `terraform/modules/cloud-sql` (outputs `connection_name`, `instance_name`, `database_name`, `iam_user_names`); environment variable `database_deletion_protection`; environment and root outputs `database_connection_name`, `database_name`, `database_users`. Runtime roles `roles/cloudsql.client` and `roles/cloudsql.instanceUser`. Removed: `terraform/modules/firestore`, `firestore_delete_protection`, the `datastore` grants, and `firestore.googleapis.com` from the managed list.
- **Libraries:** `pg@^8`, `@types/pg@^8` (development), `@google-cloud/cloud-sql-connector@^1`. Removed: `@google-cloud/firestore`, `firebase-tools`. Kept: `firebase-admin` (App Check).
- **Local tools:** Docker, `postgis/postgis:18-3.6` (or the tag matching Cloud SQL), and for human schema steps `cloud-sql-proxy` and `psql` (Homebrew `libpq`).
