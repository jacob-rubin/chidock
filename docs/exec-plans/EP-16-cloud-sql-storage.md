# EP-16: Cloud SQL storage

- **Depends on:** EP-15 (implementation merged; live adoption still listed as pending), for GitHub Actions deploy and verification
- **Branch:** `codex/ep-16-cloud-sql-storage`
- **Owns:** `packages/shared/**`; `services/api/src/**`, `services/api/test/**` except `services/api/test/smoke/**`, `services/api/vitest.config.ts`, and `services/api/vitest.integration.config.ts`; `services/refresh-job/**`; `e2e/**`; `db/**` (new); `firebase.json` (deleted); `terraform/modules/cloud-sql/**` (new); `terraform/modules/firestore/**` (deleted); `terraform/modules/environment/**`, `terraform/modules/cloud-run/**`, `terraform/modules/apis/**`, `terraform/modules/monitoring/**`, and `terraform/modules/budget/**`; `terraform/scripts/**`; `AGENTS.md`, `docs/agents/**`, `docs/ARCHITECTURE.md`, `docs/TECHNICAL_DECISIONS.md`, `docs/PRODUCT_SPEC.md`, `docs/DIVVY_API.md`, `docs/README.md`, and `docs/specs/**` (deleted)
- **May also edit:** `.github/workflows/ci.yml` (the `node-checks` job only: drop Java, add the PostGIS service container and `TEST_DATABASE_URL`); `.github/workflows/deploy-dev.yml` and `.github/workflows/promote-prod.yml` (update the refresh job image without executing it); root `package.json` (the `test:integration` and new `db:*` scripts, and removing `firebase-tools`); `services/api/package.json` (dependencies and the `dev` and `test:integration` scripts); `services/api/postman/README.md` (local startup instructions); `terraform/dev/**` and `terraform/prod/**` (environment inputs and outputs); `terraform/tests/**`; `terraform/README.md` (Environments, GitHub Actions delivery, Verify, Recovery, and a new Cloud SQL section); `docs/api/openapi.json` (regenerated only). EP-15 owns these. The shared `pnpm-lock.yaml` changes only through pnpm commands.
- **Human steps:** Yes (Terraform applies, the `postgres` password, installing the schema-step tools and running `db/schema.sql` once per environment, manual production promotion, and verifying retirement of both Firestore databases)

## Purpose / Big Picture

Move ChiDock's station data from Firestore to Cloud SQL for PostgreSQL with PostGIS, as described in [the architecture](../ARCHITECTURE.md), and remove Firestore completely. After this plan, each environment has one small Cloud SQL instance with two tables. `snapshots` holds exactly one row per station with its latest state and a GiST-indexed `geography` point. `history` gains a row only when a station's counts or flags change, and is kept permanently. The refresh job writes both tables in one transaction. The API answers `/v1/trip` and `/v1/stations/nearby` with nearest-station SQL queries that read a few rows instead of a whole snapshot document, and `/v1/stations/{id}` with a primary-key lookup. Each Cloud Run workload signs in to the database as its own IAM database user: the API's user can only read `snapshots`, and only the refresh job's user can write.

PostGIS is PostgreSQL's geography extension; a GiST index lets `ST_DWithin` radius checks find nearby stations without scanning the table. IAM database authentication means a service account signs in with a short-lived Google token instead of a password.

You can see it working when the dev API returns the same kinds of answers as before with a fresh `snapshot.ageSeconds`, when the count of current `snapshots` rows in dev matches the merged feed (about 2,000) and `history` grows only by changed stations, when PR checks run integration tests against a PostGIS container with no Java, and when no first-party Firestore code, direct dependency, emulator configuration, Terraform resource, or IAM grant remains. Firebase App Check stays.

## Progress

- [x] (2026-12-06 16:00Z) Authored this plan, added the owner's spec as `docs/specs/CLOUD_SQL_SPEC.md`, and registered the plan in the index. No code, infrastructure, or cloud operation was part of authoring.
- [x] (2026-12-08 01:34Z) The owner installed Docker Desktop. Observed `docker --version`: `Docker version 29.10.1, build c48360f`; the daemon was not running at the time.
- [x] (2026-12-11 21:44Z) Confirmed the EP-15 implementation is on `main` (including the delivery removal in #44) and started the EP-16 branch from the local `main`, which matched the local `origin/main` ref at `e257ac5`.
- [x] (2026-12-11 21:44Z) Confirmed Docker requires loopback and daemon access outside the agent sandbox. Ran the PostGIS integration suites against the local container.
- [x] (2026-12-11 21:44Z) Verified Cloud SQL PostgreSQL 18, PostGIS 3.6.0, the `18-3.6` Docker tag, and the documented shared-core connection default.
- [x] (2026-12-11 21:44Z) Implemented Cloud SQL, IAM, schema, local tooling, the application switch, CI and e2e verification, and retirement of the old resources in one branch.
- [x] (2026-12-11 21:49Z) Passed the local CI script, build, Terraform validation and mocked environment checks, and the local live-feed API smoke. Regenerated OpenAPI with no diff.
- [x] (2026-12-12 04:51Z) Removed deployment-triggered runs in both environments. Verified that smoke and dev e2e can use the latest scheduled snapshot.
- [x] (2026-12-12 06:20Z) Removed the per-run history count from the writer result and log. Kept the `snapshot_written` event for the stale-data alert.
- [x] (2026-12-12 14:33Z) Added a root `.env.example` with the backend database settings.
- [x] (2026-12-12 20:49Z) Moved the writer's and repository's transaction handling into `withTransaction` in `@chidock/shared/db`. New `withTransaction` unit tests failed before the helper existed, and the repository error characterization tests and both PostGIS integration suites passed before and after.
- [x] (2026-12-12 21:25Z) Correction: the 14:33Z entry above was wrong; the root `.env.example` was not in the tree. Added it with the API and refresh roles, `TEST_DATABASE_URL`, and the Cloud Run settings.
- [x] (2026-12-12 21:25Z) Applied review fixes: the integration test checks against values recorded from the old selection functions; the nearby query sorts by spheroid distance directly; `selectTrip` returns a plain `TripPlan` and `routeTrip` makes the directions calls; `SelectionCandidates` carries one `lowAvailability` station; the in-memory test repository is `InMemoryStationRepository`; bad database settings fail as `config_invalid` through `loadDatabaseConfig`.
- [x] (2026-12-12 21:52Z) Committed the change and opened draft pull request #46 at the owner's request.
- [x] (2026-12-12 21:57Z) Fixed the PR #46 `node-checks` failure: the shared schema integration suite hit an unhandled `57P01` error when the test database was force-dropped. `createTestDatabase().drop()` now retries a plain drop while connections close and forces it only after five seconds.
- [x] (2026-12-12 22:38Z) Added an IAM database user for the owner's Google account in both environments, in `cloudsqlsuperuser`, with `roles/cloudsql.client` and `roles/cloudsql.instanceUser`. The dev and prod roots hardcode the email as the environment module's `database_user_email` input.
- [x] (2026-12-13 00:24Z) Made `jacob.rubin18@gmail.com` the only human IAM superuser. The environment module hardcodes `owner_email`; dev and prod no longer pass it. `db/schema.sql` grants that account current and future tables when the role exists, and the separate `cloudsqlsuperuser` grant step is gone.
- [x] (2026-12-13 17:45Z) Applied the owner's structural review fixes: the writer loads named JSON rows with `jsonb_to_recordset`; `selectionCandidates` always returns both candidates, so `chooseSelection` alone ranks them; `MAX_PLACES` lives on the maps contract; `ApiConfig` encodes the App Check and Apple Maps requirements as discriminated unions; `readStationData` moved from the repository to `services/stationData.ts`; the stations route reuses `ThresholdParamSchema`; the unused `SHARED_PACKAGE_NAME` and refresh-job `log` exports are gone.
- [ ] (Human) Apply dev Terraform from the cutover configuration and initialize the schema, then deploy and verify dev.
- [ ] (Human) Apply prod Terraform, initialize the schema, promote the verified images, verify prod, and confirm retirement of the old databases and no-change plans.

## Surprises & Discoveries

- The repo index still lists EP-15 live adoption as pending. Main contains the merged delivery implementation and the branch has everything needed for local development. Check the live delivery prerequisites as part of the human cutover.
- PostgreSQL orders geography `<->` results on a sphere. On two almost-equidistant stations, that put the farther WGS 84 spheroid result first. A PostGIS integration test reproduced this and now verifies distance order and the one-result limit. The nearby query now sorts by `ST_Distance` directly (see the Decision Log).
- The 2026-12-11 characterization test compared the SQL with an in-memory reader written in the same change, which hardcoded the radii and broke ties with `localeCompare` instead of `compareIds`. With the old functions deleted, it could not catch a mistake both shared. The test now uses values recorded from the `HEAD` versions of `selectStation`, `nearbyStations`, and `checkServiceArea`.
- PR #46's first CI run failed in `packages/shared` integration tests with `terminating connection due to administrator command` (`57P01`) as an unhandled Vitest error, although every test passed. `pg`'s `Pool.end()` resolves before its sockets close, so `DROP DATABASE ... WITH (FORCE)` in the test helper could kill a still-closing connection. It passed locally because the race usually goes the other way. A new integration test (`testDatabase.int.test.ts`) holds a connection open for 200 ms during `drop()`; it failed with the `57P01` error before the fix and passes after.
- Removing first-party storage dependencies leaves Firestore entries in the lockfile through the Firebase SDKs used for App Check. No application code imports those packages.
- The old dev database used a Terraform deletion policy of `DELETE`. The old prod database used `ABANDON` with Google Cloud deletion protection, so an apply can remove it from Terraform state while leaving the protected database in Google Cloud.

## Decision Log

- Decision: run this plan after EP-15. Rationale: the owner recommended GitHub Actions first so the database plan wires into the new pipeline once. The owner then chose to apply the schema by hand, so there is no migration step to wire; the order still holds because this plan removes the end-to-end suite's Firestore read and the deployer's dev Firestore grant, which EP-15 moves from Cloud Deploy to GitHub Actions. Doing it after EP-15 changes them once. Confirmed. Date: 2026-12-06.
- Decision: connect with Google's Node.js Cloud SQL connector (`@google-cloud/cloud-sql-connector`, major 1) and node-postgres (`pg`, major 8), using automatic IAM database authentication over the instance's public IP, which has no authorized networks. Do not use Cloud Run's built-in Cloud SQL connection. Rationale: the built-in Unix-socket connection does not support automatic IAM authentication, and the owner said it is not required; the connector adds encryption and IAM sign-in in-process with no sidecar or password. Check the connector's `getOptions` arguments (`instanceConnectionName`, `ipType`, `authType`) against its documentation before use. Date: 2026-12-06.
- Decision: PostgreSQL 18 (`POSTGRES_18`), the newest major version and Cloud SQL's default, per the owner. Locally, use the `postgis/postgis` tag whose PostGIS version matches Cloud SQL's (expected `18-3.6`; Docker Hub marks 3.6 tags as no longer updated and recommends `18-3.7`, so matching Cloud SQL wins). Confirm the tag and that `db-f1-micro` is offered on PostgreSQL 18 before the first apply; if not, use the smallest shared-core tier that is and record it. Date: 2026-12-06.
- Decision: no migration runner or migration job. One idempotent file, `db/schema.sql`, creates the extension, tables, index, and grants. A person runs it once per environment as the built-in `postgres` user. Local development and integration tests load it automatically. A later schema change edits `db/schema.sql` (or adds a numbered follow-up file) and lists running it as a human step in the plan that makes the change. Rationale: owner choice for simplicity. Dev and prod can drift if someone skips a step. `db/schema.sql` uses `IF NOT EXISTS` so rerunning it is safe. Date: 2026-12-06.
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
- Decision: load a temporary `incoming` table (`ON COMMIT DROP`) with one `INSERT ... SELECT FROM unnest(...)`, append `history` rows, and run the guarded upsert in one transaction. Delete `MAX_SNAPSHOT_BYTES` and the `bytes` log field. Rationale: bulk loading sends the whole snapshot in one statement, and the byte limit came from Firestore's 1 MiB document limit. Date: 2026-12-06. The `unnest` load was superseded on 2026-12-13 by the `jsonb_to_recordset` decision below.
- Decision: the built-in `postgres` user owns the tables and applies the schema. A person sets its password interactively with `gcloud sql users set-password --prompt-for-password` and keeps it outside Terraform and the repository. They run `db/schema.sql` through the Cloud SQL Auth Proxy and pass the two workload IAM user names as `psql` variables. Rationale: the spec names `postgres` for schema work. Setting the password interactively lets Terraform manage the instance without handling the password. Date: 2026-12-06.
- Decision: one instance per environment, `chidock-dev` and `chidock-prod`, in `us-central1`; Enterprise edition, `db-f1-micro`, 10 GB SSD with automatic storage increase, daily automated backups, point-in-time recovery off, deletion protection off in dev and on in prod, IAM authentication flag on, public IP with no authorized networks, and encrypted connections only. Rationale: the spec's choices. Point-in-time recovery was an open question in the spec; daily backups cost less and the data can be rebuilt from the feed, so recovery is off. Deletion protection picks a value per environment, so it is a setting, not a toggle (`docs/agents/GUARDRAILS.md`). Date: 2026-12-06.
- Decision: deliver the storage switch and legacy resource removal in a single change. Prepare each database and apply the workload settings before deploying its new images. Use ordinary Terraform resource removal under the existing deletion policies and manually retire a protected database if it remains. Rationale: the owner confirmed production has no users and waived the staged rollout and waiting period. The repository prohibits state-preservation blocks. The owner asked to keep the branch uncommitted and defer the PR. Date: 2026-12-11.
- Decision: use the indexed spherical nearest search as an upper bound, then recheck candidates within that bound with spheroid geography and sort by the distance reported to clients. Rationale: a near tie can have different rankings under the two metrics. Date: 2026-12-11. Superseded on 2026-12-12 by the next decision.
- Decision: the nearby and nearest-candidate query filters the current usable rows and sorts them by `ST_Distance` and `station_id COLLATE "C"`, with no index ordering or upper-bound search. The GiST index still serves the `ST_DWithin` fallback and service-area checks. Rationale: `snapshots` holds about 2,000 current rows, so sorting them costs a few milliseconds, and ranking by the same spheroid distance clients see needs no workaround. Date: 2026-12-12.
- Decision: `selectTrip(endpoints, reader)` returns a plain `TripPlan` (`outside`, `walk`, or `ride` with the presented stations and warnings) inside the read transaction, and `routeTrip(plan, maps)` is the only function that requests directions. Rationale: the transaction boundary becomes data crossing a function boundary, so callers do not handle a deferred function. Date: 2026-12-12.
- Decision: `SelectionCandidates` is `{ nearest: NearbyStation | null; lowAvailability: NearbyStation | null }`, and `selectionCandidates` takes a `SelectionQuery` without `limit`. Rationale: the fallback is always one station, and `chooseSelection` reads only that one. Date: 2026-12-12.
- Decision: the PostGIS characterization test asserts station IDs, warnings, service-area results, and distances (within 0.5 percent) recorded from the old haversine functions at four points in both modes, including one 3 km north that covers far warnings and a point outside the service area. `readerForSnapshot` remains only as a unit-test fixture and uses `compareIds` and the radius constants. Rationale: the plan required recorded expectations, and two implementations written together cannot check each other. Date: 2026-12-12.
- Decision: the API reads database settings through `loadDatabaseConfig` in `src/config.ts`, which wraps `loadDatabaseSettings` and throws `ConfigError`, and `server.ts` calls it next to `loadConfig`. `loadConfig` stays free of database settings. Rationale: a bad `DATABASE_*` setting now logs `config_invalid` like other configuration errors, as the refresh job reports it as invalid configuration, without placeholder database URLs in every `loadConfig` caller and the OpenAPI generator. Date: 2026-12-12.
- Decision: serialize the writer with a transaction-scoped advisory lock and ignore entire stale or repeated fetches. Rationale: comparing and appending history before the upsert would otherwise race between jobs. Date: 2026-12-11.
- Decision: drop `historyRows` from the log and make `SnapshotWriter.write` return `Promise<void>`. Rationale: the per-run insert count was diagnostic. The stale-data alert depends on the `snapshot_written` event. Date: 2026-12-12.
- Decision: add the root `.env.example` and allow it through `.gitignore`. Rationale: the owner requested database login examples. The root example documents the separate API and refresh roles, the integration test URL, and the IAM settings Terraform supplies on Cloud Run. Date: 2026-12-12.
- Decision: run every transaction through `withTransaction(pool, mode, work)` in `@chidock/shared/db`, with a `TransactionMode` enum for the two `BEGIN` statements. It commits on success, rolls back on failure, and closes a connection whose rollback fails. Connect, `BEGIN`, and `COMMIT` failures throw `TransactionError`, which the API maps to `StationRepositoryError` so it still returns 503. Rationale: the owner asked to replace the duplicated `discard` flag logic in the writer and the repository with something more readable. Date: 2026-12-12.
- Decision: close the read transaction before requesting directions. Rationale: the database snapshot only needs to cover station queries, and holding a client through maps requests could exhaust the three-connection API pool. Date: 2026-12-11.
- Decision: update the Postman README setup commands along with the local development scripts. Rationale: the previous commands referenced environment variables removed by this plan. Date: 2026-12-11.
- Decision: the end-to-end suite reads station data only through the API. Delete `e2e/src/firestore.ts` and its test, the `FIRESTORE_READ_FAILED` code, and the Firestore document validators, and move `vitest` and `vite` to development dependencies. Rationale: GitHub runs the suite on the runner, and it needs no database access. Date: 2026-12-06.
- Decision: dev deployment and prod promotion update the refresh job image and leave job execution to Cloud Scheduler. Remove D1 and its three-minute threshold. The nearby check already requires a nonempty response and a snapshot no more than ten minutes old. Rationale: the owner requested scheduled refreshes only, and healthy dev data can be nearly five minutes old. Deployment verifies current data and scheduled-run monitoring covers writer failures. An empty database needs its first scheduled refresh before checks can pass. Date: 2026-12-11.
- Decision: `terraform/scripts/verify-env.sh` replaces its Firestore `snapshot` and `history` checks with one `database` check: `gcloud sql instances describe` reports `RUNNABLE`. Snapshot freshness stays covered by the `execution` check and by smoke's 600-second limit. Rationale: a person's credentials can describe the instance read-only; querying the database would need a proxy and a database login. Date: 2026-12-06.
- Decision: no change to the budget or monitoring modules. The budget stays $25 a month per environment (TD-17); the spec estimates the database at about $10 a month per environment, which still leaves room, and the 50 percent alert may fire sooner in dev. Snapshot age is still measured from the `snapshot_written` log event, which the job writes after the transaction commits, so the stale-data alert keeps its meaning. Rationale: neither assumption changed enough to need new resources. Date: 2026-12-06.
- Decision: integration tests run against PostGIS. Each test file creates its own database from `TEST_DATABASE_URL` (default `postgres://postgres:dev@localhost:5432/postgres`, the local container), applies `db/schema.sql` with two local login roles that mirror the IAM users, and drops the database afterwards. PR CI runs the same image as a service container in `ci.yml`'s `node-checks` job, without Java. Rationale: owner requirement; per-file databases keep the two packages' suites independent. Date: 2026-12-06.
- Decision: fold `docs/specs/CLOUD_SQL_SPEC.md` into `docs/ARCHITECTURE.md` (data model, flows, access, cost, local development), `docs/TECHNICAL_DECISIONS.md` (TD-31), and `docs/PRODUCT_SPEC.md`, then delete it and the empty `docs/specs/` folder. Its remaining open questions (history retention after the first week, logging renames or moves) become Open Questions in `docs/ARCHITECTURE.md`. Rationale: owner request. Date: 2026-12-06.
- Decision: the owner signs in to Cloud SQL in dev and prod as a `CLOUD_IAM_USER` named by the environment module's `database_user_email` input, which the dev and prod roots hardcode to `jacob.rubin18@gmail.com`, with `database_roles = ["cloudsqlsuperuser"]` on the `google_sql_user` and the two Cloud SQL project roles in `modules/environment/iam.tf`. Because `cloudsqlsuperuser` does not bypass table privileges and `postgres` owns the tables, a one-time human step run as `postgres` grants that role all table privileges and default privileges on later tables. `db/schema.sql` stays unchanged because the local container has no `cloudsqlsuperuser` role. The owner approved committing the email, so it is a root literal like the deployer emails instead of a tfvars value. Rationale: the owner asked to authenticate through IAM as their Google account and chose admin access in both environments. This changes the owned cloud-sql and environment modules plus the dev and prod roots, which the owner requested. Date: 2026-12-12. Superseded on 2026-12-13 by the next decision.
- Decision: `jacob.rubin18@gmail.com` is the only human IAM database superuser, in both environments. `owner_email` is a local in `terraform/modules/environment/main.tf`, not a module input, and `google_sql_user.owner` is the only Cloud SQL user with `database_roles = ["cloudsqlsuperuser"]`. The API and refresh users get no database roles. `db/schema.sql` grants that email `ALL` on current tables and default privileges on later tables created by `postgres`, inside a block that runs only when the role exists, so local Postgres and the integration tests stay unchanged when the role is absent. The separate grant step is removed. The built-in `postgres` user still owns the tables and remains Cloud SQL's built-in member of `cloudsqlsuperuser`. Rationale: the developer is the only person who should have superuser permissions, so the address is not a per-environment setting, and the table grant belongs in the schema file that is rerun. Date: 2026-12-13.
- Decision: the writer loads `incoming` from one JSON array of named `IncomingRow` objects with `jsonb_to_recordset`, and passes `fetched_at` once. The temp table, history insert, and upsert are unchanged. Rationale: owner-requested review fix. Twelve parallel `unnest` arrays were paired by position, so a missed or reordered `.map` could shift one column into the next. Named fields make a missing field a compile error in `toIncomingRow` and a `NOT NULL` failure in SQL. Date: 2026-12-13.
- Decision: `selectionCandidates` always runs both queries and returns `{ nearest, lowAvailability }`; the early return for a qualifying station within 400 m is removed from the repository and from the `readerForSnapshot` test fixture. The SQL filters, `MODE_COLUMNS`, and `ST_Distance` ordering stay. Rationale: owner-requested review fix, so `chooseSelection` is the only code that ranks candidates. The cost is one extra indexed `ST_DWithin` query per selection when the nearest station is close. Date: 2026-12-13.
- Decision: keep the nearest-station query ordered by `ST_Distance` and do not switch it to `ORDER BY location <-> point` to use `snapshots_location_idx`, as the review suggested. Rationale: Surprises & Discoveries records that geography `<->` orders on a sphere and ranked the farther of two nearly tied stations first; the integration test that ranks nearby results by the distance it returns guards that. With about 2,000 current rows the sort is cheap. Date: 2026-12-13.
- Decision: `MAX_PLACES` (8) moves from `maps/fake.ts` to `maps/types.ts` next to `MapsProvider`; `readStationData` moves from `stations/repository.ts` to `services/stationData.ts`, so the repository no longer imports `ApiError` or Fastify types and still throws `StationRepositoryError`; the stations route uses `ThresholdParamSchema`; `SHARED_PACKAGE_NAME` and the refresh job's unused module-level `log` are deleted. Rationale: owner-requested review fixes. The Apple client no longer loads the fake provider and its fixtures, and HTTP error translation sits with the services. Date: 2026-12-13.
- Decision: `ApiConfig` is `BaseEnv.and(AppCheckEnv).and(MapsEnv)` after a `z.preprocess` that fills the `APP_CHECK_ENFORCED` and `MAPS_PROVIDER` defaults. The enforced App Check variant requires `GCP_PROJECT_ID`, and the Apple variant requires the team ID, key ID, and key secret. `createMapsProvider` drops its repeated `ConfigError` check, and `FirebaseAppCheckVerifier` takes `projectId: string`. Error messages still name variables and never values, and the Cloud Run guard is unchanged. Rationale: owner-requested review fix, following `loadSmokeConfig`. Date: 2026-12-13.
- Decision: leave these review items unchanged: the e2e shape checks stay handwritten predicates with their `as unknown as` casts and no Zod dependency; the e2e suite and API smoke checks stay separate deploy gates; the dev and prod Terraform roots keep their repeated provider blocks and explicit IAM resources; `history` keeps no retention policy. Rationale: the owner did not answer the e2e Zod question, so the recommended default applied. The other items follow `docs/agents/TERRAFORM.md`, keep separate failure text for the two gates, and match the deferral recorded in `docs/ARCHITECTURE.md`. Date: 2026-12-13.

## Outcomes & Retrospective

The full storage cutover is implemented locally in one change. The first local refresh with live Divvy data wrote 2,088 current station rows and the same number of baseline history rows. The cloud apply, schema setup, deployment and live acceptance remain human steps.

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

### Database infrastructure and test setup

1. **`terraform/modules/cloud-sql`.** One module for the Cloud SQL resource type: `google_sql_database_instance`, its `google_sql_database`, and one `google_sql_user` per IAM service account (type `CLOUD_IAM_SERVICE_ACCOUNT`, name = the email without `.gserviceaccount.com`). Inputs: `project_id`, `region`, `instance_name`, `database_version` (`POSTGRES_18`), `tier` (`db-f1-micro`), `disk_size_gb` (10), `deletion_protection`, `database_name` (`chidock`), `iam_service_accounts` (map of key to email), `labels`. Fixed settings: Enterprise edition, `PD_SSD`, `disk_autoresize = true`, backups enabled at `08:00` UTC with point-in-time recovery off, `ipv4_enabled = true` with no authorized networks, `ssl_mode = "ENCRYPTED_ONLY"`, flag `cloudsql.iam_authentication = on`. Outputs: `connection_name`, `instance_name`, `database_name`, `iam_user_names` (map). A mocked `terraform test` asserts each setting, red first against placeholder values.
2. **Environment wiring.** In `terraform/modules/environment`, add `sqladmin.googleapis.com` to the APIs; call the module with instance name `chidock-dev` or `chidock-prod` (built from `var.env`) and the API and refresh accounts; add the variable `database_deletion_protection` (dev `false`, prod `true`); grant both runtime accounts `roles/cloudsql.client` and `roles/cloudsql.instanceUser`; add `DATABASE_INSTANCE`, `DATABASE_NAME`, and `DATABASE_USER` to the API and job environment maps (each workload gets its own user); and output `database_connection_name`, `database_name`, and `database_users` (keys `api`, `refresh`). The running images ignore the new variables. Re-export the outputs from both roots; extend `test_roots.py`.
3. **`db/schema.sql`.** The spec's SQL with `capacity`, written to be rerun: `CREATE EXTENSION IF NOT EXISTS postgis`, `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, and grants to `:"api_user"` and `:"refresh_user"` (`psql` variables). See Artifacts.
4. **Local database.** Add `db/local.sh` with `up` (start `chidock-db` from the pinned `postgis/postgis` image on port 5432 with password `dev`, wait for `pg_isready`, create database `chidock`, create login roles `chidock_api` and `chidock_refresh` with password `dev` if missing, and apply `db/schema.sql` through `docker exec ... psql` with those role names), `down`, and `psql`. Add root scripts `db:up`, `db:down`, and `db:psql`. The local password is for a throwaway container and is not a secret.
5. **Test database helper.** Add `packages/shared/src/testing/database.ts`, exported from `@chidock/shared/testing`: `createTestDatabase()` creates `chidock_test_<random>` from `TEST_DATABASE_URL`, creates the two roles if missing, applies `db/schema.sql` (substituting the two `psql` variables with quoted role names), and returns `{ adminUrl, apiUrl, refreshUrl, drop() }`. It throws a clear error if the server is unreachable; tests never skip silently.
6. **Schema tests.** Add `packages/shared/test/integration/schema.int.test.ts` and a `test:integration` script and config for `@chidock/shared`: as the API role, `INSERT` into `snapshots` and any access to `history` fail; as the refresh role, `DELETE` and `UPDATE` on `history` and `DELETE` on `snapshots` fail; the GiST index exists; rerunning the schema changes nothing. Red: run against a schema file without the grants and see the permission assertions fail.
7. **PR CI.** In `ci.yml`'s `node-checks` job add a `postgis` service with the pinned image, `POSTGRES_PASSWORD`, port `5432:5432`, and a `pg_isready` health check, and set `TEST_DATABASE_URL`.

### Application switch

Work in red-green-refactor order. Characterize first, so the switch keeps behavior.

1. **Characterize selection.** Add an integration test that loads a fixture of stations (from `@chidock/shared/testing`'s station builders, placed well away from the 400 m and 1.5 km boundaries) into a test database and, for a grid of points and both modes, compares today's `selectStation`, `nearbyStations`, and `checkServiceArea` with the new repository plus `chooseSelection`: same station IDs and warnings, distances within 0.5 percent. It fails until the repository exists. Delete the old scanning functions only after it passes, and keep the test against expected values recorded from them.
2. **Shared package.** Add `chooseSelection(mode, candidates)` with unit tests moved from `selectStation`'s cases. Reduce `Snapshot` to `{ fetchedAt: Date; stations: CompactStation[] }` (`mergeFeeds` returns it; `schemaVersion`, `feedLastUpdated`, and `stationCount` go), change `snapshotAgeSeconds` and `isSnapshotStale` to take `fetchedAt`, delete the JSON and document helpers, and add the `./db` export (`loadDatabaseSettings`, `createPool`) with `pg` and the connector as dependencies of `@chidock/shared`. Unit-test `loadDatabaseSettings` for each rule in the Decision Log.
3. **Refresh job.** Add `src/writers/postgres.ts` (`PostgresSnapshotWriter`) implementing the spec's transaction. `SnapshotWriter.write` returns `Promise<void>`. Integration tests (`test/integration/postgresWriter.int.test.ts`) check the stored rows. The first run inserts every station into both tables. A second identical run appends no history, and a changed count appends exactly one row. A metadata-only change updates `snapshots` without appending history. An older `fetched_at` never overwrites a newer one, a failed transaction preserves both tables, and a station that leaves the feed keeps its row with the older `fetched_at`. `main.ts` creates a pool of 1 from `loadDatabaseSettings`, logs `snapshot_written` on success, and closes the pool. Delete the Firestore and file writers, `MAX_SNAPSHOT_BYTES`, `SnapshotWriterKind`, and the Firestore dependency. The `start:local` script sets `DATABASE_URL=postgres://chidock_refresh:dev@localhost:5432/chidock` when it is unset.
4. **API.** Add `src/stations/repository.ts` with the `StationRepository` interface and `PostgresStationRepository` (queries in Artifacts), and replace `SnapshotStore` and `requireSnapshot` in the services, routes, `app.ts`, `openapi.ts`, and `server.ts`. An empty table or any database error becomes 503 `SNAPSHOT_UNAVAILABLE` with a `snapshot_read_failed` log that carries only the error class and SQLSTATE code; never log SQL parameters, which hold coordinates. `planTrip` takes the repository's reader instead of a snapshot. Replace the store fakes in tests with an in-memory `StationRepository` in `test/helpers.ts`. Integration tests (`test/integration/stationRepository.int.test.ts`) cover each query, the current-rows rule, the 60-minute cutoff, ties ordered by station ID, and that the API role cannot write. Delete `src/snapshot/`, `SnapshotStoreKind`, `SNAPSHOT_STORE`, `SNAPSHOT_FILE`, and the Firestore dependency; `GCP_PROJECT_ID` stays required when App Check is enforced. The `dev` script sets `DATABASE_URL=postgres://chidock_api:dev@localhost:5432/chidock` when it is unset. Regenerate `docs/api/openapi.json`; it must not change except descriptions that mention storage.
5. **Integration tooling.** Each package's `test:integration` becomes `vitest run --config vitest.integration.config.ts`; delete `firebase.json`, `firebase-tools`, the emulator scripts, the `@opentelemetry/api` workarounds that existed only for the Firestore SDK (keep any still needed by `firebase-admin`, verified by tests), and the Java step in `ci.yml`.
6. **Delivery and end-to-end suite.** Update the job image in both workflows and let Cloud Scheduler run it. Remove D1, the Firestore helper, its test, codes, and validators. The nearby scenario checks freshness through the API. Move runtime dependencies to development dependencies. The helper unit tests still run in `pnpm test`.
7. **Verification script.** Change `verify-env.sh` and `test-verify-env.sh` as in the Decision Log: stub `gcloud sql instances describe` and require `RUNNABLE`; remove the Firestore token and `curl` calls.
8. **Documents.** `docs/ARCHITECTURE.md`: replace Firestore in the context diagram, component table, request and refresh sequences, data model (both tables, the change-detection table, and the point-in-time query), security, monitoring, and the "possible optimization" note; add Cloud SQL access, cost, and local development from the spec, and the spec's remaining open questions. `docs/TECHNICAL_DECISIONS.md`: add TD-31 (Cloud SQL for PostgreSQL 18 with PostGIS, two tables, SQL selection, IAM database users through the connector; replaces the Firestore storage design), and update TD-06 (region list), TD-16 (`chidock-api` reads `snapshots`, `chidock-refresh` writes both tables), and TD-17 (note the database cost). `docs/PRODUCT_SPEC.md`: the storage, security, region, refresh, and station-read paragraphs. `AGENTS.md`: the layout (`db/`, integration tests against PostGIS), the commands table (`pnpm db:up`, `pnpm test:integration` needs Docker, not Java), and the boundary rule reworded as "The API service only reads the database and never calls Divvy; only the refresh job writes station data or calls Divvy." `docs/agents/GUARDRAILS.md` (same rule; deployment identities have no database access), `docs/agents/TESTING.md` (integration layer), `docs/agents/STYLE.md` ("the database" in place of "Firestore"), `docs/DIVVY_API.md` (drop the document-limit note), `docs/README.md` (drop the spec link), and `terraform/README.md` (Cloud SQL setup, schema step, Verify table). Delete `docs/specs/CLOUD_SQL_SPEC.md`. Note in this plan's index row that Docker replaces Java as a local prerequisite.

### Legacy storage removal

Delete the obsolete module, IAM grants, managed API entry, and environment variables in the same change. The Terraform checks verify the resource transition without any state-preservation blocks. See the human steps for the existing production deletion policy.

## Concrete Steps

Run these commands from the repository root. Integration and local API checks require Docker Desktop and loopback access. The Terraform checks below use local mocked providers.

```sh
pnpm db:up
bash scripts/ci/check.sh
pnpm build
pnpm openapi
git diff --exit-code -- docs/api/openapi.json
pnpm job:run
APP_CHECK_ENFORCED=false pnpm dev:api
```

```sh
sh scripts/ci/terraform-check.sh
terraform -chdir=terraform/modules/cloud-sql init -backend=false -input=false
terraform -chdir=terraform/modules/cloud-sql test
terraform -chdir=terraform/modules/environment init -backend=false -input=false
terraform -chdir=terraform/modules/environment test
python3 terraform/tests/test_roots.py
python3 terraform/tests/test_state_moves.py
git diff --check
```

### Human steps: apply and deploy

1. Install `libpq` and `cloud-sql-proxy` (`brew install libpq cloud-sql-proxy`). Verify the EP-15 delivery configuration is live before merging. Review the dev Terraform plan from the EP-16 checkout and apply it there before merging, since a push to main automatically deploys dev. The plan should add Cloud SQL, its two workload users and the owner's IAM user, the four workload grants and two owner grants, update the Cloud Run environment, and retire legacy storage resources and grants. Station requests may fail until the new images and schema are in place. Use the same steps for prod before manual promotion. There is no required wait between the environments.

```sh
ROLL_ENV=dev
terraform -chdir="terraform/$ROLL_ENV" init
terraform -chdir="terraform/$ROLL_ENV" plan
terraform -chdir="terraform/$ROLL_ENV" apply
```

2. Set the built-in `postgres` password interactively, then apply the schema. Start the proxy in a separate terminal and stop it after `psql` completes. The password stays outside the repo and Terraform.

```sh
ROLL_PROJECT=$(terraform -chdir="terraform/$ROLL_ENV" output -raw project_id)
ROLL_CONNECTION=$(terraform -chdir="terraform/$ROLL_ENV" output -raw database_connection_name)
gcloud sql users set-password postgres --instance="chidock-$ROLL_ENV" --project="$ROLL_PROJECT" --prompt-for-password
gcloud sql instances describe "chidock-$ROLL_ENV" --project="$ROLL_PROJECT" --format='value(state,databaseVersion,settings.tier)'
cloud-sql-proxy --port 6543 "$ROLL_CONNECTION"
```

With the same `ROLL_ENV` set in the schema terminal:

```sh
"$(brew --prefix libpq)/bin/psql" "host=127.0.0.1 port=6543 dbname=chidock user=postgres" -v ON_ERROR_STOP=1 \
  -v api_user="$(terraform -chdir="terraform/$ROLL_ENV" output -json database_users | jq -r .api)" \
  -v refresh_user="$(terraform -chdir="terraform/$ROLL_ENV" output -json database_users | jq -r .refresh)" \
  -f db/schema.sql
```

`db/schema.sql` grants `jacob.rubin18@gmail.com` table access when that role exists, including tables `postgres` creates later. Sign-in steps are in [terraform/README.md](../../terraform/README.md#signing-in-to-cloud-sql-as-yourself).

3. After dev's schema is installed, merge the release and watch `deploy-dev`. Review and apply the prod configuration and schema with `ROLL_ENV=prod`, then launch `promote-prod.yml` on main with the verified images. If either workflow reaches smoke before the first scheduled refresh has filled the database, wait for a successful scheduled refresh and rerun that workflow. Run `terraform/scripts/verify-env.sh <dev|prod>` after each successful deployment.
4. Through the proxy, record `SHOW max_connections;`, the current count from `SELECT count(*) FROM snapshots WHERE fetched_at = (SELECT max(fetched_at) FROM snapshots);`, and `SELECT count(*), pg_size_pretty(pg_total_relation_size('history')) FROM history;`. Confirm the instance reports `RUNNABLE POSTGRES_18 db-f1-micro`.
5. Confirm the legacy Firestore database is gone in dev. The old prod policy leaves a protected database behind. After prod smoke succeeds, check whether the database still exists, and if so, disable protection and delete it. Then confirm no-change Terraform plans for the environment roots.

```sh
ROLL_PROJECT=$(terraform -chdir=terraform/prod output -raw project_id)
gcloud firestore databases describe --database='(default)' --project="$ROLL_PROJECT"
gcloud firestore databases update --database='(default)' --no-delete-protection --project="$ROLL_PROJECT"
gcloud firestore databases delete --database='(default)' --project="$ROLL_PROJECT"
```

## Validation and Acceptance

Every behavior change starts with a focused test that fails on an assertion; an import, connection, or setup error does not count (`docs/agents/TESTING.md`). Integration tests that cannot reach a database fail, they never skip.

1. **Terraform.** The cloud-sql module test fails on placeholder values, then passes for every fixed setting and both IAM users with the right names. Environment and root tests show the instance per environment, the two Cloud SQL roles on exactly the two runtime accounts, the database variables on each workload with its own user, and the planned retirement of the old storage resources, grants, and variables.
2. **Schema and grants.** The shared schema tests prove every grant in the spec and that rerunning the schema is harmless.
3. **Writer.** The refresh-job integration tests in Plan of Work step 3 pass. The unit test checks the exact `snapshot_written` payload.
4. **Reads.** The characterization test matches the old selection for the fixture grid; repository integration tests pass; API unit tests pass with the in-memory repository; `docs/api/openapi.json` is unchanged apart from storage wording. A trip, nearby, and station request against a local API with data from `pnpm job:run` returns 200.
5. **Tooling.** `bash scripts/ci/check.sh` passes locally with the container and in PR CI with the service container; `ci.yml` has no Java step; `rg -n 'firebase-tools|emulators|setup-java'` finds nothing outside plans.
6. **Live (human evidence).** Dev and prod deploy with passing verification. Record row counts and history size, confirm both Firestore databases are gone, and verify no-change Terraform plans.

## Idempotence and Recovery

`db/schema.sql` can be rerun at any time. Terraform applies are repeatable; the instance has deletion protection in prod. Each refresh rewrites every station, so a lost or emptied `snapshots` table heals on the next run; `history` restarts its baseline the same way, and daily backups cover accidental loss.

The single cutover retires the old database wiring. An image-only rollback across the storage boundary will not work. Roll forward if the first deployment fails after the cutover. Use the existing image rollback process only for revisions that already use Cloud SQL.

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

Read queries (`$1` longitude, `$2` latitude; `current` is the newest `fetched_at`, read first in the same transaction). The nearest query sorts the current usable rows by spheroid distance and station ID:

```sql
SELECT max(fetched_at) AS current FROM snapshots;

-- nearby, and the "nearest qualifying" selection candidate with LIMIT 1 (pickup shown;
-- dropoff uses is_returning and docks)
SELECT station_id, name, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng,
       capacity, bikes, ebikes, docks, is_renting, is_returning, last_reported,
       ST_Distance(location, ST_MakePoint($1, $2)::geography) AS meters
FROM snapshots
WHERE fetched_at = $3 AND is_renting AND bikes >= $4 AND last_reported >= $5
ORDER BY meters, station_id COLLATE "C"
LIMIT $6;

-- low-availability fallback: the usable station within 400 m with the most bikes or docks
... WHERE fetched_at = $3 AND is_renting AND bikes >= 1 AND last_reported >= $4
      AND ST_DWithin(location, ST_MakePoint($1, $2)::geography, 400)
    ORDER BY bikes DESC, meters, station_id COLLATE "C" LIMIT 1

-- service area: any current station within 1.5 km
SELECT EXISTS (SELECT 1 FROM snapshots
  WHERE fetched_at = $3 AND ST_DWithin(location, ST_MakePoint($1, $2)::geography, 1500));

-- one station
SELECT ... FROM snapshots WHERE station_id = $1 AND fetched_at = $2;
```

Cloud Run environment after the cutover (values from Terraform):

| Variable | API | Refresh job |
| --- | --- | --- |
| `DATABASE_INSTANCE` | `chidock-<env>-ef32:us-central1:chidock-<env>` | same |
| `DATABASE_NAME` | `chidock` | `chidock` |
| `DATABASE_USER` | `chidock-api@chidock-<env>-ef32.iam` | `chidock-refresh@chidock-<env>-ef32.iam` |
| `GCP_PROJECT_ID` | the environment project (App Check) | removed |

The `snapshot_written` log includes `event`, `stationCount`, `fetchedAt`, `durationMs`, and `stats`. Coordinates, SQL text, and parameters never appear in logs.

Cost (spec, per environment per month): instance about $7.67, 10 GB SSD about $1.70, backups under $0.50, same-region traffic free; each extra GB of history about $0.17. `db-f1-micro` has no SLA; `db-g1-small` is about $26.

Google documents PostgreSQL 18 with PostGIS 3.6.0 and a default of 25 connections for the smallest memory class. The local `postgis/postgis:18-3.6` image reported PostgreSQL 18.6 and PostGIS 3.6.4. Installed `pg` and `@types/pg` are 8.23.1, and the Node.js Cloud SQL connector is 1.12.1. [Extensions](https://docs.cloud.google.com/sql/docs/postgres/extensions), [instance settings](https://docs.cloud.google.com/sql/docs/postgres/instance-settings), [connection limit defaults](https://docs.cloud.google.com/sql/docs/postgres/flags), [Node.js connector](https://github.com/GoogleCloudPlatform/cloud-sql-nodejs-connector).

Local validation on 2026-12-11:

- The Cloud SQL Terraform tests failed on the placeholder version, tier, and IAM users, then passed both scenarios. All 25 environment module checks, 23 root checks, and 5 state-transition and style checks passed. All five Terraform roots validated without a backend.
- The API distance-order test failed with the two nearly tied station IDs reversed, then passed after using the reported distance for ranking. The idle connection error test failed with an uncaught pool event, then passed after registering an error handler. The schema grants, writer, and original selection cases have passing integration evidence. A pre-implementation assertion failure was not observed for every case.
- `bash scripts/ci/check.sh` passed lint, typecheck, 753 unit tests, 15 PostGIS integration tests, and the shell fixture checks. The final API integration rerun passed with assertion coverage for the 60-minute boundary and 0.5 percent distance tolerance. `pnpm build` passed, and regenerating OpenAPI produced no change.
- The first local `pnpm job:run` wrote 2,088 station rows and 2,088 baseline history rows. A second live-feed run wrote 2,088 current rows and 123 history rows. Local nearby, station lookup, and trip calls each returned 200 with a snapshot age of 1 second.
- For scheduled refresh delivery, a credential-free workflow check first failed because dev still executed the job. It then passed for both workflows and confirmed the job update and smoke gates remain in place. Both workflows passed `actionlint`. The 70 e2e unit tests cover acceptance at 300 and 600 seconds and rejection at 601 seconds. The safe e2e wrapper checks passed.

On 2026-12-12, the focused log test failed because the event still included `historyRows`, and the focused writer test failed because `write()` still returned an object. After the change, all 47 refresh-job unit tests, all five local PostGIS writer tests, and the package type check passed.

On 2026-12-12, for the owner's IAM database user, the cloud-sql module test failed first on the missing `google_sql_user.person` and then on its null `database_roles`, and the environment composition test failed on the two missing owner grants. After the email moved into the roots, the root wiring test failed on the placeholder member before the change. Afterwards, both cloud-sql runs, all 25 environment module checks, the dev and prod root tests, and the 28 root-wiring and state-transition Python tests passed.

On 2026-12-13, the composition test failed while `database_user_email` was still `database-user@example.com` and the expected member was `user:jacob.rubin18@gmail.com`. The schema integration test failed with `expected false to be true` for `has_table_privilege` before `db/schema.sql` granted that account. After `owner_email` became a local, both cloud-sql runs, all 25 environment checks, the 23 root-wiring tests, and the 5 state-move tests passed. The schema file's five integration tests passed, including full access for `jacob.rubin18@gmail.com` on current tables and on a table created afterward.

On 2026-12-12 the root `.env.example` was added; it matches the local script and test defaults. `git check-ignore -v .env.example` matches only the `!/.env.example` exception, and `.env` is still ignored.

Review fixes on 2026-12-12:

- The recorded integration grid (8 cases) passed against the old upper-bound SQL, then again with the 5 other repository tests after the query changed to sort by `ST_Distance` (13 passed both times).
- Red: three new `selectTrip` tests failed with `expected [AsyncFunction] to deeply equal { kind: 'outside', … }` (and the walk and ride equivalents); `loadDatabaseConfig` failed with `expected Error: DATABASE_URL is not allowed on Clo… to be an instance of ConfigError`; the server test failed because the log event was `startup_failed`, not `config_invalid`; the shared entry-point test failed with `expected undefined to be defined` for `compareIds`. All passed after the change.

Structural review fixes on 2026-12-13:

- Writer: a new characterization test writes one station with a different value in every column and checks the full `snapshots` and `history` rows. It passed against the `unnest` writer (6 of 6 writer integration tests) and again after the `jsonb_to_recordset` change.
- Red: the new repository test failed with `expected undefined to be 'a3b81c4e-…'` for `lowAvailability` at LOOP in dropoff mode; it passed after the early return was removed, with all 14 API integration tests, including the 8 recorded selection cases.
- Red: `pnpm --filter @chidock/api typecheck` failed with `Expected: string, Actual: undefined` for `GCP_PROJECT_ID` and the three Apple fields in the new `expectTypeOf` test; it passed after the discriminated-union schema. The new test that an unknown `MAPS_PROVIDER` is named without its value passed before and after.
- Final: `pnpm lint` and `pnpm typecheck` passed; `pnpm test` passed 493 unit tests (the Postman collection test needs a loopback listener outside the agent sandbox); `pnpm test:integration` passed 26 PostGIS tests; `pnpm openapi` produced no diff.

Record the deployed evidence here after the human rollout: plan summaries, instance state, row counts, history size, workflow run IDs, and no-change plans.

## Interfaces and Dependencies

- **Earlier plans:** EP-15 (`deploy-dev.yml`, `promote-prod.yml`, deployer grants, `run-deployed-e2e.sh`), EP-12 (`@chidock/e2e`), EP-08 (`verify-env.sh`), EP-07 and EP-13 (environment module and roots), EP-01 to EP-04 (shared domain, job, API).
- **Shared (`@chidock/shared`):** `interface Snapshot { fetchedAt: Date; stations: CompactStation[] }`; `snapshotAgeSeconds(fetchedAt: Date, now: Date): number`; `isSnapshotStale(fetchedAt: Date, now: Date): boolean`; `interface SelectionCandidates { nearest: NearbyStation | null; lowAvailability: NearbyStation | null }`; `chooseSelection(mode: StationMode, candidates: SelectionCandidates): Selection | null`; `compareIds` exported; `availableCount` and `isUsable` unchanged. `@chidock/shared/db`: `enum DatabaseAuth { Iam = 'iam', Password = 'password' }`; `loadDatabaseSettings(env): DatabaseSettings`; `createPool(settings: DatabaseSettings, options: { max: number }): Promise<DatabasePool>` with `interface DatabasePool { pool: pg.Pool; close(): Promise<void> }`. `@chidock/shared/testing`: `createTestDatabase(): Promise<TestDatabase>`. `@chidock/shared/mobile` unchanged.
- **API:** `interface SelectionQuery { point: LatLng; mode: StationMode; min: number; now: Date }` and `interface NearbyQuery extends SelectionQuery { limit: number }`; `interface StationReader { nearby(query: NearbyQuery): Promise<NearbyStation[]>; selectionCandidates(query: SelectionQuery): Promise<SelectionCandidates>; inServiceArea(point: LatLng): Promise<boolean>; byId(id: string): Promise<CompactStation | null> }`; `interface StationRepository { read<T>(work: (reader: StationReader, fetchedAt: Date) => Promise<T>): Promise<T> }`; `PostgresStationRepository`; `enum TripPlanKind { Outside = 'outside', Walk = 'walk', Ride = 'ride' }`, `type TripPlan`, `selectTrip(endpoints, reader): Promise<TripPlan>`, and `routeTrip(plan, maps): Promise<TripResult>`; `loadDatabaseConfig(env): DatabaseSettings` in `src/config.ts`. Test helpers export `InMemoryStationRepository`, and `buildTestApp` takes `stationRepository`. Error code `SNAPSHOT_UNAVAILABLE` and response shapes unchanged.
- **Refresh job:** `interface SnapshotWriter { write(snapshot: Snapshot): Promise<void>; close(): Promise<void> }` and its implementation, `PostgresSnapshotWriter`.
- **Environment variables:** `DATABASE_INSTANCE`, `DATABASE_USER`, `DATABASE_NAME`, or locally `DATABASE_URL`; `TEST_DATABASE_URL` for integration tests. Removed: `SNAPSHOT_STORE`, `SNAPSHOT_WRITER`, `SNAPSHOT_FILE`, and the job's `GCP_PROJECT_ID`.
- **Database:** instance `chidock-<env>` (`POSTGRES_18`, `db-f1-micro`, `us-central1`), database `chidock`, tables `snapshots` and `history`, index `snapshots_location_idx`, IAM users `chidock-api@<project>.iam` and `chidock-refresh@<project>.iam`, admin `postgres`. File `db/schema.sql`; script `db/local.sh up|down|psql`; root scripts `db:up`, `db:down`, `db:psql`.
- **Terraform:** module `terraform/modules/cloud-sql` (outputs `connection_name`, `instance_name`, `database_name`, `iam_user_names`); environment variable `database_deletion_protection`; environment and root outputs `database_connection_name`, `database_name`, `database_users`. Runtime roles `roles/cloudsql.client` and `roles/cloudsql.instanceUser`. Removed: `terraform/modules/firestore`, `firestore_delete_protection`, the `datastore` grants, and `firestore.googleapis.com` from the managed list.
- **Libraries:** `pg@^8`, `@types/pg@^8` (development), `@google-cloud/cloud-sql-connector@^1`. Removed: `@google-cloud/firestore`, `firebase-tools`. Kept: `firebase-admin` (App Check).
- **Local tools:** Docker, `postgis/postgis:18-3.6` (or the tag matching Cloud SQL), and for human schema steps `cloud-sql-proxy` and `psql` (Homebrew `libpq`).
