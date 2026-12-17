# EP-17: Refresh as a Cloud Run service

- **Depends on:** EP-16 (implementation merged; its `db/schema.sql` human step must be done in an environment before that environment's acceptance)
- **Branch:** `codex/ep-17-refresh-service`
- **Owns:** `services/refresh-job/**`; `terraform/modules/cloud-run/**`, `terraform/modules/scheduler/**`, `terraform/modules/monitoring/**`, and `terraform/modules/environment/**`; `terraform/tests/**`; `terraform/scripts/verify-env.sh` and `terraform/scripts/test-verify-env.sh`
- **May also edit:** `.github/workflows/deploy-dev.yml` and `.github/workflows/promote-prod.yml` (the refresh image entrypoint and the refresh deploy step only); `terraform/dev/**` and `terraform/prod/**` (only if an environment input or output name changes); `terraform/README.md` (Environments, GitHub Actions delivery, Refresh schedule and alerts, Verify, Rollback, Troubleshooting); `AGENTS.md` (the `services/refresh-job/` layout row, the `pnpm job:run` row, and the boundary rule's wording); `docs/agents/GUARDRAILS.md` and `docs/agents/TESTING.md` (refresh wording only); `docs/ARCHITECTURE.md`, `docs/TECHNICAL_DECISIONS.md`, `docs/PRODUCT_SPEC.md`, and `docs/DIVVY_API.md` (refresh descriptions only)
- **Human steps:** Yes (dev and prod Terraform applies, deleting the protected prod job, production promotion, live verification, and the cost check)

## Purpose / Big Picture

Station data reaches the database through a Cloud Run job named `station-refresh`. Cloud Scheduler starts the job every minute in prod and every five minutes in dev. Each run does about one second of work, but Cloud Run bills every job task for at least one minute of 1 vCPU and 512 MiB. In prod the job therefore costs the same as an instance that never stops: about $44 a month after the free tier, while the whole environment's budget is $25. Dev adds about $10.

After this plan, the same refresh code runs inside a private Cloud Run service named `chidock-refresh`. Cloud Scheduler calls `POST /` on it with a Google-signed identity token on the same schedule. The service runs one refresh per request and answers `204` when the refresh succeeds or `500` when it fails. Cloud Run bills only the seconds a request is running, so refreshes in both environments fit inside the free tier, which is about $0–3 a month in total. Data freshness, the database writes, the log events, the alerts, and the deployment workflow's checks behave as they do today.

To see it working: in dev, the Cloud Run **Services** page lists `chidock-refresh` with one request every five minutes. The `station-refresh` job no longer exists. `terraform/scripts/verify-env.sh dev` passes, and `SELECT now() - max(fetched_at) FROM snapshots` in Cloud SQL Studio stays under five minutes. A day after the prod rollout, Cloud Monitoring shows under 10,000 billable instance seconds per day for `chidock-refresh` in prod. The job's minimum billing comes to 86,400 seconds a day.

## Progress

- [x] (2026-12-14 02:51Z) Confirmed EP-16's implementation is on `main` (`509cb48`) and that `main` at `8763ce6` is `8426c22` plus this plan. No refresh gate, release record, or `WriteOutcome`. Created `codex/ep-17-refresh-service` from that `main`.
- [x] (2026-12-14 02:51Z) Refresh-job unit tests passed as the baseline (47). Extracted `refreshOnce`; the same tests passed with no test edits.
- [x] (2026-12-14 02:52Z) Added a `501` stub and `test/server.test.ts`. All seven assertions failed (`expected 501 to be 204`, `500`, `405`, and `404`).
- [x] (2026-12-14 02:52Z) Implemented the HTTP server. `test/server.test.ts` (7) and `test/main.test.ts` (10) pass. `start` is `node dist/server.js`, and `serve:local` is added.
- [x] (2026-12-14 02:56Z) Module tests failed against the job configuration, then passed after the service, scheduler, monitoring, and environment changes. Cloud Run 3, scheduler 1, monitoring 5, environment 25.
- [x] (2026-12-14 02:57Z) `test_roots.py` failed with `KeyError` for `google_cloud_run_v2_job.refresh`, then passed (23). `test_state_moves.py` failed on the old update set, then passed (5). The scheduler, log metric, and both alerts update in place.
- [x] (2026-12-14 02:58Z) `test-verify-env.sh` failed 24 checks against the execution check, then passed every check after `verify-env.sh` read `snapshot_written` logs.
- [x] (2026-12-14 02:59Z) Both workflows deploy `chidock-refresh` and the refresh image starts `dist/server.js`.
- [x] (2026-12-14 03:00Z) Updated the documents listed under **May also edit**. `docs/agents/TESTING.md` had no refresh-job wording to change. `cadence.tftest.hcl` already asserted the unchanged scheduler name and cron.
- [x] (2026-12-14 03:04Z) Ran Validation and Acceptance, recorded the evidence below, and set the index row to `in progress`. The pull request is this commit.
- [x] (2026-12-14 21:50Z) Compared the refresh service with the owner's updated product spec. The service matches it on ingress, invoker, OIDC token, timeout, retries, scaling, concurrency, overlap handling, and shared merge code.
- [x] (2026-12-14 21:50Z) Replaced `docs/PRODUCT_SPEC.md` with the owner's updated spec, with four edits listed in the Decision Log.
- [x] (2026-12-15 00:15Z) Owner asked to simplify the refresh service before merge (Decision Log, 2026-12-14 rework). Added the Functions Framework 5.0.5 and Supertest 7.3.2.
- [x] (2026-12-15 00:15Z) Handler: `test/handler.test.ts` failed 5 of 5 against a `501` stub, then passed after `createRefreshHandler` answered `POST /`.
- [x] (2026-12-15 00:15Z) `refreshOnce`: `test/refresh.test.ts` failed 5 of 5 on the old `reason` field, the `writeSnapshot` integration tests failed 9 of 9 against a stub that wrote nothing, and the PostGIS `refreshOnce` test failed on the missing `changedCount`. All passed after the rewrite.
- [x] (2026-12-15 00:15Z) Feeds: `test/feeds.test.ts` failed 3 of 12 (user agent and parse-error wording), then passed with plain errors.
- [x] (2026-12-15 00:15Z) Scheduler target: `scheduler.tftest.hcl` failed on the `/refresh` URI, then passed with `${var.target_url}/`.
- [x] (2026-12-15 00:15Z) Local runs of `serve:local` and of the production entrypoint answered `POST /` with `204` against Docker PostGIS and live Divvy feeds.
- [x] (2026-12-15 00:15Z) Updated TD-32, `docs/ARCHITECTURE.md`, `terraform/README.md`, and this plan for the rework.
- [x] (2026-12-15 00:28Z) Owner asked to drop the injected `fetchImpl` and `env` and to extract the station-count check. Tests first moved to `vi.stubEnv` and `vi.stubGlobal('fetch', …)` and stayed green against the old code (27 unit, 10 integration); the parameters were then removed and `checkStationCount` extracted with the same tests green.
- [x] (2026-12-15 00:31Z) Owner asked to call `refresh()` directly in `src/index.ts` and to rename `refreshOnce` to `refresh`. The rename and the switch of `handler.test.ts` to `vi.mock('../src/refresh.js')` with `getTestServer('refresh')` passed against the old handler (27 unit), then the call was hardcoded with the same tests green; integration 10 passed.
- [x] (2026-12-16 00:25Z) Owner asked to fold the one-line `src/main.ts` into `src/index.ts` and to replace the exit-code handling with a try/catch around the call. Baseline 27 unit passed. `refresh.test.ts` (expects a throw and no log line) failed 5 of 5 with `expected the promise to reject`, and `handler.test.ts` (a rejecting `refresh` must give an empty `500` and one `refresh_failed` line) failed 3 of 5; the framework's own error path answered `500` with the error message as the body. All 27 passed after the change. `pnpm job:run` exited 1 and printed the error with its cause; the built entrypoint printed nothing at startup and answered a failing `POST /` with an empty `500` and one `refresh_failed` line. Integration tests not run: Docker was not running.
- [x] (2026-12-16 00:45Z) Owner asked to log `snapshot_written` inside the write's `try` so `changed` is a `const`. 27 unit passed before and after; integration tests not run because Docker was not running.
- [x] (2026-12-16 01:05Z) Owner asked for a small shared logger. Baseline unit: shared 123, api 253, refresh 27. Moved `Severity` and `log` to `@chidock/shared/log`, moved the API's severity-name test there and added a line-format test; the API's startup `logError` now calls `log`. After: shared 125, api 252, refresh 27; typecheck and build clean. The built refresh entrypoint answered a failing `POST /` with an empty `500` and one `refresh_failed` line.
- [x] (2026-12-16 01:30Z) Owner asked for one try/catch in `fetchFeeds`. Updated `feeds.test.ts`, `refresh.test.ts`, and `handler.test.ts` to the `could not load <feed>: <reason>` messages; 9 failed against the old code, then all 27 passed.
- [x] (2026-12-17 03:24Z) Owner reported a **Station data stale** email after each dev deployment. `monitoring.tftest.hcl` now requires the stale condition to sum across revisions grouped by `resource.label.service_name`; `detects_absent_snapshot_writes` failed (`cross_series_reducer` and `group_by_fields` were null), then all 5 passed after the change. `modules/environment` 25 and `test_roots.py` 24 passed.
- [ ] (Human) Apply dev and prod again to update `station_stale`, and close any open stale incidents for old revisions.
- [ ] (Human) Apply dev from the branch, merge, and verify dev.
- [ ] (Human) Delete the prod job, apply prod, promote, and verify prod.
- [ ] (Human) After one day, record prod billable instance time and set the index row to `done`.

## Surprises & Discoveries

- `pnpm --filter @chidock/refresh-job test -- test/server.test.ts` still ran the whole package (Vitest treated the extra `--` as its own). The seven server assertions failed against the `501` stub exactly as specified (`expected 501 to be 204` and the other status codes). Re-running `vitest run test/server.test.ts` after the implementation passed those seven tests.
- The delivery-baseline state plan updates the scheduler job, the `snapshot_written` metric, and both alert policies in place. It does not replace them. The job and its invoker binding are deletes; the refresh service and its invoker binding are creates.
- `pnpm db:psql` runs `docker exec -it`, which fails when stdin is not a terminal. The same query through `docker exec -i chidock-db psql` returned the snapshot count.

- The Functions Framework 5.0.5 CLI accepts `--source` (also `FUNCTION_SOURCE`) and imports the file as an ES module because the package has `"type": "module"`. Its catch-all route matches `/`, it answers `/favicon.ico` and `/robots.txt` with `404` itself, and with `NODE_ENV=production` it prints nothing at startup.
- Without the advisory lock, two identical simultaneous writes collide on the `history` primary key. `ON CONFLICT DO NOTHING` on the history insert lets both succeed with one history row, and the integration test covers it.
- The shared GBFS parser's errors already name the feed (`station_status feed has unsupported GBFS version 1.1; …`), so the refresh passes them through unchanged.
- (2026-12-16) The dev apply failed to update `station_stale` with `Error 400: The supplied filter does not specify a valid combination of metric and monitored resource descriptors`. The `snapshot_written` metric has existed since 2026-11-06 and has only counted `cloud_run_job` logs, and `chidock-refresh` still ran the placeholder image, so Monitoring would not accept `resource.type = "cloud_run_revision"`. Dropping the resource type failed too: `must specify a restriction on "resource.type" in the filter`. Evidence: `gcloud logging metrics describe snapshot_written` showed the new filter (updated 2026-12-16 01:18Z), and `gcloud run services describe chidock-refresh` showed `us-docker.pkg.dev/cloudrun/container/hello`.
- (2026-12-17) Every dev deployment produced a **Station data stale** email about 15 minutes later while refreshes kept succeeding. The `cloud_run_revision` resource carries `revision_name`, so each deployment starts a new `snapshot_written` time series and the old revision's series stops. A metric-absence condition evaluates each time series on its own, so the old revision's series counts as absent after the stale threshold. The job's `cloud_run_job` series never changed labels between runs, which is why this did not happen before.

## Decision Log

- Decision: run the refresh as a Cloud Run service with request-based billing that Cloud Scheduler calls over HTTP. Rejected: keeping the job (it pays a 60-second minimum per run) and an always-on service with a timer loop (it bills every second at 1 vCPU, the same as the job, and Cloud Run allows less than 1 vCPU only with request-based billing, which throttles CPU outside requests). Rationale: measured on 2026-12-13 in dev, a refresh takes 0.5–1.2 seconds (`durationMs` 503, 646, 708, 1193). Billing about 3 seconds per call instead of 60 cuts the cost from about $54 a month for both environments to the free tier. Date: 2026-12-13.
- Decision: keep the folder `services/refresh-job`, the package name `@chidock/refresh-job`, the Artifact Registry image name `refresh-job` (and its `verified` tag), the `pnpm job:run` command, and the Scheduler job name `station-refresh-every-minute`. Rationale: renaming them touches the workspace filters, both workflows, and many documents without changing behavior. "job" in these names is historical. Date: 2026-12-13.
- Decision: name the service `chidock-refresh`, matching `chidock-api` and the `chidock-refresh` service account. Date: 2026-12-13.
- Superseded by the 2026-12-14 rework below. Decision: build the server with `node:http` instead of Fastify. Rationale: it has one route with no body, no query, and no validation. TD-09's Fastify and Zod stack serves the public API's typed endpoints. Avoiding the dependency keeps the image and startup small. Date: 2026-12-13.
- Superseded in part by the 2026-12-14 rework below (the writer is now one function). Decision: each request loads configuration, creates a writer (a new connection pool), refreshes, and closes the writer, which is exactly what one job run does today. Rationale: with request-based billing, Cloud Run throttles CPU between requests. A pool kept open between requests would hold idle Cloud SQL connections and connector timers that cannot run reliably. Opening a connection costs a fraction of a second per call. Loading configuration per request keeps today's `refresh_failed` / `INVALID_CONFIG` log and alert behavior instead of a crash loop. Date: 2026-12-13.
- Superseded by the 2026-12-14 rework below. Decision: the HTTP contract is `POST /refresh` → `204` with an empty body when the refresh succeeded; `500` with an empty body when it failed; `405` with `Allow: POST` for any other method on `/refresh`; `404` for any other path. Only the path name is matched; a query string is ignored. Rationale: Cloud Scheduler reads only the status code; empty bodies keep station data off the wire. Date: 2026-12-13.
- Decision: ingress `INGRESS_TRAFFIC_INTERNAL_ONLY`, no `allUsers` binding, and `roles/run.invoker` for `chidock-scheduler` only. Rationale: Cloud Run treats Cloud Scheduler requests from the same project as internal traffic (https://cloud.google.com/run/docs/securing/ingress), so nothing outside the project can reach the URL. The IAM check additionally requires the scheduler's identity token. Date: 2026-12-13.
- Decision: service limits are 1 vCPU, 512 MiB, `cpu_idle = true` (request-based billing), `startup_cpu_boost = true`, minimum 0 and maximum 1 instance, concurrency 1, and a 50-second request timeout. Rationale: these are the job's limits; one instance serving one request at a time serializes refreshes, and the writer's advisory lock still guards against overlap. Date: 2026-12-13.
- Decision (target path superseded by the 2026-12-14 rework below): the Scheduler job keeps its schedule, time zone, and name; its target becomes `POST <service URL>/refresh` with an OIDC token for `chidock-scheduler` whose audience is the service URL, an attempt deadline of `60s`, and `retry_count = 0`. Rationale: the deadline must exceed the 50-second request timeout. A failed refresh is retried by the next scheduled call, so each scheduled run stays exactly one request and the failure alert keeps its meaning. This removes the job's single in-run retry. Date: 2026-12-13.
- Decision: the "Refresh job failing" alert becomes "Refresh failing" and counts `run.googleapis.com/request_count` with `response_code_class = "5xx"` for `chidock-refresh`, with the same threshold (more than two) and windows. The `snapshot_written` log metric and the stale alert move from `resource.type = "cloud_run_job"` to `"cloud_run_revision"` with `service_name = "chidock-refresh"`. Rationale: 5xx covers refresh failures, crashes, and timeouts (Cloud Run answers `504`), which matches the job's failed-execution count. Date: 2026-12-13.
- Decision: the deployment workflows swap only the refresh image, as they do today. Neither workflow calls the service or waits for a refresh, and smoke and end-to-end tests keep using the current snapshot (TD-30). The deployers need no new permissions: `roles/run.developer` and acting as `chidock-refresh` already cover deploying a service. Date: 2026-12-13.
- Decision: the prod job is deleted by a person with `gcloud run jobs delete` before the prod apply. Rationale: prod sets `deletion_protection = true` on the job, a Terraform-side setting, so Terraform refuses to destroy it, and the repository forbids `removed` blocks. After the deletion, the apply's refresh finds the job gone and drops it and its IAM binding from state. Dev has no protection and Terraform destroys its job. Date: 2026-12-13.
- Decision: the new service starts from the placeholder image `us-docker.pkg.dev/cloudrun/container/hello`, set by the environment variable `refresh_placeholder_image`, which replaces `job_placeholder_image`. Until the first deployment, the placeholder answers Scheduler with `200` and no snapshot is written, so the stale alert may fire. Rationale: Terraform must create the service before a workflow can deploy to it. Prod has no users (EP-16 Decision Log), and the gap ends with the next deployment. Date: 2026-12-13.
- Decision: start implementation while the EP-16 index row is still `in progress`. Rationale: its implementation is merged (`509cb48`), and this plan's dependency line says the `db/schema.sql` human step is required only before an environment's acceptance. `main` at `8763ce6` adds only this plan on top of `8426c22`. Date: 2026-12-14.
- Decision: leave `terraform/modules/environment/tests/cadence.tftest.hcl` unchanged. Rationale: it asserts the scheduler job name and cron, which this plan keeps. `composition.tftest.hcl` asserts the renamed invoker map `{ api, refresh }`. Date: 2026-12-14.
- Decision: leave `docs/agents/TESTING.md` unchanged. Rationale: its only refresh sentence already says "scheduled refreshes" and does not call the refresh a Cloud Run job. Date: 2026-12-14.
- Decision: replace `docs/PRODUCT_SPEC.md` with the owner's updated product spec (dated Sep 27, 2026, saved 2026-12-14), copied word for word except for four edits: the diagram caption says "refresh service"; the Backend and Monitoring bullets note dev's five-minute cadence and 15-minute stale alert; the Security bullet names `chidock-refresh` as the only account that can write BigQuery history; and the `snapshots` row lists `capacity`, which the API returns and history does not track (EP-16 Decision Log). Rationale: the owner asked for this branch to match the spec. The whole-file replacement goes beyond this plan's "refresh descriptions only" edit scope, so it is recorded here as an owner-requested change, as `docs/agents/GIT.md` requires. The Markdown keeps the repository's compact table style; `pnpm lint` checks only code and configuration files. Date: 2026-12-14.
- Decision: keep dev on a five-minute cadence with a 15-minute stale threshold, and record it in the spec as the one exception to "every minute". Rationale: owner choice. Prod refreshes every minute, as the spec says. Date: 2026-12-14.
- Decision: the spec now describes station history in BigQuery, while this branch still appends history to Cloud SQL. Rationale: the owner wants the spec to state the target design. Moving history to BigQuery, and the spec's index-backed nearest-station sort, are EP-18 on the separate branch `codex/ep-18-bigquery-history`, so this branch holds only the scheduler and refresh-service design. `docs/ARCHITECTURE.md` and `docs/TECHNICAL_DECISIONS.md` keep describing Cloud SQL history here. Date: 2026-12-14.

- Decision (2026-12-14 rework): the service answers only `POST /`: `204` with an empty body when the refresh succeeded, `500` with an empty body when it failed, `405` with `Allow: POST` for any other method on `/`, and `404` for any other path. The query string is ignored and nothing about the request is logged. Cloud Scheduler's target becomes `${var.target_url}/`, and the OIDC audience stays the service URL. Rationale: owner request; Cloud Scheduler is the only caller. Date: 2026-12-14.
- Decision (2026-12-14 rework): Google's Functions Framework (`@google-cloud/functions-framework@^5`) replaces the hand-written `node:http` server. `src/index.ts` registers one HTTP function, `refresh`, and the image starts the framework's CLI. Rationale: owner choice; it handles the port, request parsing, and shutdown, and ships `getTestServer` for tests. `LOG_EXECUTION_ID` stays unset so the framework adds no log lines. Date: 2026-12-14.
- Decision (2026-12-14 rework): replace the `SnapshotWriter` interface, `PostgresSnapshotWriter`, the injected `createWriter`, `run.ts`, the `RefreshReason` enum, and the logger factory with plain functions. `writeSnapshot(pool, snapshot)` runs one SQL statement: it computes the changed stations against the previous snapshot, upserts every station with the newer-fetch guard, inserts the changed stations into `history` (`ON CONFLICT DO NOTHING`), and returns them. The temporary table, explicit transaction, advisory lock, and `max(fetched_at)` pre-check are gone. Rationale: owner request; one statement commits atomically, and the upsert guard already keeps the newer fetch. Two different fetches can overlap only while a deployment overlaps revisions or during a local run, and then may add an extra history row. Date: 2026-12-14.
- Decision (2026-12-14 rework): each request still opens and closes its own one-connection pool, for the throttled-CPU reason above. Date: 2026-12-14.
- Decision (2026-12-14 rework): each run logs exactly one line: `snapshot_written` with `stationCount`, `changedCount`, and `durationMs`, or `refresh_failed` with the error message. Merge stats, `fetchedAt`, and failure reason codes are dropped; no alert, metric, or script reads them. Rationale: owner chose a changed-station count over per-station debug lines. Date: 2026-12-14.
- Decision (2026-12-14 rework): station history stays in Cloud SQL on this branch. `writeSnapshot` returns `HistoryRow` values in EP-18's shape, so EP-18 rebases onto it, drops the `recorded` history insert, and appends the returned rows to BigQuery after the statement. Rationale: owner chose to keep EP-18's BigQuery plan. Date: 2026-12-14.

- Decision (2026-12-14 rework): `refreshOnce`, `fetchFeeds`, and `loadConfig` take no `env` or `fetchImpl` arguments and read `process.env` and the global `fetch`. Tests stub both, and both Vitest configs set `unstubEnvs` and `unstubGlobals` so stubs reset after every test. The station-count check is the private helper `checkStationCount`. Rationale: owner request; the injection existed only for tests. Date: 2026-12-14.

- Decision (2026-12-14 rework): `src/index.ts` registers the HTTP function inline and calls `refresh()` directly; the one-refresh function is named `refresh`. Tests replace it with `vi.mock`. Rationale: owner request; the injectable handler factory existed only for tests. Date: 2026-12-14.
- Decision: `refresh()` throws on failure and logs only `snapshot_written`. The function in `src/index.ts` wraps the call in a try/catch that logs `refresh_failed` with the error message and answers `500`. `src/main.ts` is gone: `start:local` (and so `pnpm job:run`) runs `src/index.ts`, which calls `refresh()` when `import.meta.main` is true; an uncaught failure exits with code 1 and prints the error and its cause. The Functions Framework imports the file, so `import.meta.main` is false in Cloud Run. `log` and `Severity` move to `src/log.ts` for both files. Rationale: owner request; one entry file and no exit-code bookkeeping. Date: 2026-12-15.
- Decision: `Severity` (all six Cloud Logging names) and the one-line `log(severity, message, fields)` live in `@chidock/shared/log`, a subpath like `@chidock/shared/db` so the mobile app's imports never reach `process.stdout`. The refresh service and the API's startup errors (`config_invalid`, `startup_failed`) use it, and the API's Fastify logger uses its `Severity`. This edits `packages/shared/**` and `services/api/src/{logging,server}.ts` outside this plan's paths at the owner's request. Nothing larger is shared: Fastify keeps its own request logger, and the e2e reporter and Postman runner print plain text. Date: 2026-12-15.
- Decision: each feed's fetch, status check, JSON read, and parse share one try/catch, and every failure becomes `could not load <feed>: <reason>` with the original error's message as the reason (for example `HTTP 503`, `fetch failed`, `The operation was aborted due to timeout`, or the parser's own message). The per-step messages, the body cancel on an HTTP error, and the separate text read are gone. A non-JSON body's reason quotes its first few characters; that is public Divvy feed data. Rationale: owner request; one code path is easier to follow than a message per step. Date: 2026-12-15.
- Decision: keep `resource.type = "cloud_run_revision"` in the stale condition and apply each environment twice: the first apply updates everything but that policy, and a second apply after the deployed service writes its first snapshot updates it. Rejected: dropping the resource type (Monitoring requires it) and renaming the metric to get a fresh descriptor (it would probably work, since the original policy was created before any job had run, but it discards the metric's history for a one-time ordering problem). Date: 2026-12-15.
- Decision: the stale condition sums `snapshot_written` across series with `cross_series_reducer = "REDUCE_SUM"` and `group_by_fields = ["resource.label.service_name"]`, so all `chidock-refresh` revisions form one series and the alert fires only when no revision writes a snapshot. Rationale: a deployment replaces the revision and must not look like stale data (Surprises & Discoveries, 2026-12-17). The owner reported the alert; the change stays inside `terraform/modules/monitoring/**`. Date: 2026-12-17.

## Outcomes & Retrospective

The refresh code serves `POST /` through Google's Functions Framework and writes each snapshot in one SQL statement. Terraform declares `chidock-refresh` instead of the `station-refresh` job, both workflows deploy that service, and `verify-env.sh` checks the `snapshot_written` log. Live dev and prod acceptance, including the one-day billable-instance check, still belong to the human steps. `cadence.tftest.hcl` and `docs/agents/TESTING.md` needed no edits.

The refresh service matches the owner's updated product spec except for dev's documented five-minute cadence. The spec's BigQuery history and index-backed nearest sort belong to EP-18 on `codex/ep-18-bigquery-history`.

## Context and Orientation

This section describes `main` at commit `8426c22` (EP-16 merged, followed by the EP-14 cleanup merge). If `main` has since gained a refresh gate in the deploy workflow, a release record in place of the `verified` tags, or a `WriteOutcome` from the refresh writer, stop and update this plan before implementing (PLANS.md rule 7).

ChiDock helps Chicago riders find a Divvy bike and an open dock. Divvy publishes station data through GBFS (General Bikeshare Feed Specification) feeds. A refresh fetches two feeds, merges them, and writes one row per station into the PostgreSQL table `snapshots`, appending changed rows to `history`, in one transaction. The API service `chidock-api` only reads those tables. Only the refresh code calls Divvy or writes station data (`docs/agents/GUARDRAILS.md`).

Terms used here:

- **Cloud Run job:** a container that runs to completion when started. Each task is billed for its container's lifetime, with a one-minute minimum.
- **Cloud Run service:** a container that listens for HTTP requests. With **request-based billing** (`cpu_idle = true`), CPU is allocated and billed only while a request is in progress, in 100 ms units, and an idle instance costs nothing. A **revision** is one immutable deployment of a service; each image change creates a new revision.
- **Ingress:** which networks may reach a service URL. **Internal only** admits the project's own VPC and same-project Google sources such as Cloud Scheduler.
- **OIDC token:** a Google-signed identity token. Cloud Scheduler attaches one for a service account, and Cloud Run checks that the account has `roles/run.invoker`. Cloud Scheduler's service agent can mint these tokens for service accounts in its project automatically.
- **Cloud Scheduler:** Google's cron service. The job `station-refresh-every-minute` runs on `*/1 * * * *` in prod and `*/5 * * * *` in dev (America/Chicago).

Current refresh code in `services/refresh-job/src/`:

- `main.ts` exports `main(deps: MainDeps): Promise<number>`. It loads configuration (`config.ts`), creates a `PostgresSnapshotWriter` through `createWriter`, calls `runRefresh` (`run.ts`), and logs one JSON line through `log.ts`. On success that line is `snapshot_written` with `stationCount`, `fetchedAt`, `durationMs`, and `stats`; on failure it is `refresh_failed` with a `reason` from `errors.ts`. It always closes the writer and returns `0` or `1`. `isEntryPoint(moduleUrl, argv1)` runs `main` when the file is started with Node.
- `writers/types.ts` defines `SnapshotWriter { write(snapshot): Promise<void>; close(): Promise<void> }`. `writers/postgres.ts` takes an advisory lock, returns without writing when `snapshots` already holds an equal or newer `fetched_at`, and otherwise writes both tables.
- `loadDatabaseSettings` in `packages/shared/src/db.ts` rejects `DATABASE_URL` on Cloud Run by checking `K_SERVICE` or `CLOUD_RUN_JOB`, so it already handles a service. The service gets the same `DATABASE_INSTANCE`, `DATABASE_NAME`, and `DATABASE_USER` variables as the job.
- Tests: `test/main.test.ts`, `test/run.test.ts`, `test/helpers.ts` (`fakeFetch`, `recordingWriter`, `TEST_CONFIG`), and integration tests under `test/integration/`.
- `package.json`: `start` runs `node dist/main.js`; `start:local` runs `src/main.ts` once against the local database, and the root `pnpm job:run` calls it.

Current infrastructure:

- `terraform/modules/cloud-run/main.tf` declares `google_cloud_run_v2_service.api`, `google_cloud_run_v2_job.refresh` (`station-refresh`, 1 vCPU, 512 MiB, 50-second timeout, one retry), and `google_cloud_run_v2_job_iam_member.scheduler` (`roles/run.invoker` for the scheduler account). Inputs are `refresh_job` and `refresh_job_invoker`, and outputs are `refresh_job_name` and `invokers = { api, refresh_job }`.
- `terraform/modules/scheduler/main.tf` declares `google_cloud_scheduler_job.refresh`. It POSTs to the Cloud Run Admin API's `jobs/station-refresh:run` with an OAuth token for `chidock-scheduler`, with a `30s` deadline and no retries. Its inputs include `job_name`.
- `terraform/modules/monitoring/main.tf` declares the `snapshot_written` log metric and the "Station data stale" alert, both on `resource.type = "cloud_run_job"`. It also declares the "Refresh job failing" alert on `run.googleapis.com/job/completed_execution_count`.
- `terraform/modules/environment/main.tf` wires those modules. `variables.tf` holds `job_placeholder_image` (default `us-docker.pkg.dev/cloudrun/container/job:latest`) and the cadence inputs. `iam.tf` grants the deployer `roles/run.developer` and lets it act as the API and refresh accounts.
- Tests: `terraform/modules/*/tests/*.tftest.hcl` (mocked providers); `terraform/tests/test_roots.py` (inspects both roots' planned state); `terraform/tests/test_state_moves.py` (applies an earlier configuration and plans the current one against it, asserting the exact created, updated, and deleted addresses).

Current delivery:

- `.github/workflows/deploy-dev.yml` builds the refresh image with `GOOGLE_ENTRYPOINT=env NODE_ENV=production node services/refresh-job/dist/main.js`. Its step "Update the scheduled refresh job" runs `gcloud run jobs update station-refresh --image="$REFRESH_IMAGE" --quiet`. Smoke and the end-to-end suite then run against the current snapshot, and "Mark the images as verified" moves the `api:verified` and `refresh-job:verified` tags.
- `.github/workflows/promote-prod.yml` sets `REFRESH_IMAGE` to `refresh-job:verified` and runs the same `gcloud run jobs update` command after deploying the API candidate.
- `terraform/scripts/verify-env.sh` has four checks: `scheduler`, `execution` (the newest finished job execution succeeded within interval + 2 minutes), `database`, and `smoke`. `terraform/scripts/test-verify-env.sh` checks it with stubs, and `scripts/ci/check.sh` runs that test.

Pricing, as listed on https://cloud.google.com/run/pricing on 2026-12-13 (Tier 1 regions such as `us-central1`):

- Instance-based billing, which jobs use: $0.000018 per vCPU-second and $0.000002 per GiB-second, with a one-minute minimum per job task. The free tier is 240,000 vCPU-seconds and 450,000 GiB-seconds a month.
- Request-based billing: $0.000024 per vCPU-second, $0.0000025 per GiB-second, and $0.40 per million requests. The free tier is 180,000 vCPU-seconds, 360,000 GiB-seconds, and 2 million requests a month.

Free tiers are shared by the billing account. At about 3 billable seconds per call, prod uses about 130,000 and dev about 26,000 vCPU-seconds a month.

Observed on 2026-12-13: dev's refreshes failed until its schema was applied at about 19:28Z. Prod still failed with `relation "snapshots" does not exist` on every run, so prod needs EP-16's schema step before this plan's prod acceptance can pass.

## Plan of Work

**Milestone 1: refresh code.** This milestone describes the 2026-12-14 rework, which replaced the first implementation's `node:http` server and writer class. Add `@google-cloud/functions-framework@^5` as a dependency and `supertest` with `@types/supertest` as dev dependencies. Write `test/handler.test.ts` against a stub function in `src/index.ts` that answers `501`, and watch its assertions fail. Then implement it: `src/index.ts` registers `functions.http('refresh', …)`, and for the path `/`, `POST` awaits `refresh()` from `src/refresh.ts` inside a try/catch and answers `204`, or logs `refresh_failed` and answers `500`, with no body; any other method gets `405` with `Allow: POST`; any other path gets `404`. Nothing about the request is logged.

Next, write `test/refresh.test.ts` and the PostGIS tests `test/integration/snapshots.int.test.ts` and `test/integration/refresh.int.test.ts` (cases under Validation and Acceptance), and watch them fail. Rewrite `src/refresh.ts`: `refresh()` reads `process.env` and the global `fetch` directly (tests stub them with `vi.stubEnv` and `vi.stubGlobal`). It loads the configuration, fetches both feeds, merges them, checks the station count with the `checkStationCount` helper (fail when no station merged or fewer than half the `station_information` stations have a status), opens a one-connection pool, calls `writeSnapshot` from `src/snapshots.ts`, closes the pool, and logs `snapshot_written`; any failure throws. Rename `fetchFeeds.ts` to `feeds.ts` and make it and `config.ts` throw plain `Error`s. Delete `server.ts`, `run.ts`, `writers/`, `errors.ts`, `main.ts`, and their tests, and log through `Severity` and `log` from `@chidock/shared/log`. `src/index.ts` ends with `if (import.meta.main) await refresh();` so `pnpm job:run` still runs one refresh. In `package.json`, `start:local` runs `src/index.ts`, `start` runs `functions-framework --target=refresh --source=dist/index.js` and `serve:local` runs the framework on `src/index.ts` with `tsx`.

**Milestone 2: Terraform.** Update each module's `.tftest.hcl` first and observe the failures, then change the configuration.

- `terraform/modules/cloud-run`: replace `google_cloud_run_v2_job.refresh` and `google_cloud_run_v2_job_iam_member.scheduler` with `google_cloud_run_v2_service.refresh` and `google_cloud_run_v2_service_iam_member.refresh_invoker` exactly as in Artifacts and Notes. Rename the input `refresh_job` to `refresh` (same object type) and `refresh_job_invoker` to `refresh_invoker`. Replace the output `refresh_job_name` with `refresh_name` and `refresh_url`, and change `invokers` to `{ api, refresh }`. The deletion-protection test now covers both services.
- `terraform/modules/scheduler`: replace the input `job_name` with `target_url` (the service URL, no trailing slash). The `http_target` becomes `POST "${var.target_url}/"` with `oidc_token { service_account_email = var.service_account_email, audience = var.target_url }`. `attempt_deadline` becomes `"60s"` and `retry_count` stays `0`. Name, schedule, time zone, and `paused = false` are unchanged.
- `terraform/modules/monitoring`: the log metric filter becomes `resource.type="cloud_run_revision" AND resource.labels.service_name="chidock-refresh" AND jsonPayload.event="snapshot_written"`. The stale condition's filter becomes `metric.type = "logging.googleapis.com/user/snapshot_written" AND resource.type = "cloud_run_revision"`. Rename the failure policy's display name to `Refresh failing`, set its condition name to `More than two failed refresh requests in N minutes`, and set its filter to `resource.type = "cloud_run_revision" AND resource.labels.service_name = "chidock-refresh" AND metric.type = "run.googleapis.com/request_count" AND metric.labels.response_code_class = "5xx"`. Keep the threshold, aligners, reducer, and windows.
- `terraform/modules/environment`: rename `job_placeholder_image` to `refresh_placeholder_image` with default `us-docker.pkg.dev/cloudrun/container/hello`. Pass `refresh` and `refresh_invoker = "serviceAccount:${local.accounts["scheduler"]}"` to the cloud-run module, and `target_url = module.cloud_run.refresh_url` to the scheduler module. Update `composition.tftest.hcl` and `cadence.tftest.hcl` for the renamed module outputs and the new invoker map. The environment outputs keep their names, and `iam.tf` is unchanged.
- `terraform/tests/test_roots.py`: read `google_cloud_run_v2_service.refresh` in place of the job, assert its ingress, scaling, concurrency, timeout, environment, and placeholder image, and assert the scheduler's OIDC target.
- `terraform/tests/test_state_moves.py`: in `test_environments_retire_delivery_and_switch_storage`, the deleted set gains `module.environment.module.cloud_run.google_cloud_run_v2_job.refresh` and `module.environment.module.cloud_run.google_cloud_run_v2_job_iam_member.scheduler`. Remove the job from the updated set. The created set gains the refresh service and its invoker binding. The updated set gains the scheduler job, the log metric, and both alert policies. If Terraform plans a replacement instead of an update for any of these, record it under Surprises & Discoveries and assert the actual action.

**Milestone 3: delivery and verification.** In `deploy-dev.yml`, the refresh image's entrypoint becomes `env NODE_ENV=production services/refresh-job/node_modules/.bin/functions-framework --target=refresh --source=services/refresh-job/dist/index.js`. Replace the step "Update the scheduled refresh job" with "Deploy the refresh service", which runs `gcloud run deploy chidock-refresh --image="$REFRESH_IMAGE" --quiet` and then `gcloud run services update-traffic chidock-refresh --to-latest --quiet`. In `promote-prod.yml`, replace the job update with the same step. Nothing else in either workflow changes.

Update `terraform/scripts/test-verify-env.sh` first, then `verify-env.sh`. The `execution` check becomes `refresh`. It runs `gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="chidock-refresh" AND jsonPayload.event="snapshot_written"' --project=<project> --freshness=1h --limit=1 --format=json` and passes when the newest entry's `timestamp` is less than interval + 2 minutes old. Keep `CHECK_COUNT=4`, the future-timestamp failure, and the rule to print only names, counts, and ages. The person running the script already has log access as project owner.

**Milestone 4: documents.** `docs/TECHNICAL_DECISIONS.md` gains TD-32 for the refresh service: request-based billing, internal ingress, scheduler-only invoker, one instance with concurrency 1, a 50-second timeout, and no retry within a run. The rationale is the cost measurements above. Update TD-16 so `chidock-scheduler` invokes the refresh service, and TD-30 so the workflows deploy the refresh service's image. `docs/ARCHITECTURE.md` changes the context diagram, the component table row ("Refresh service": runs one refresh per scheduled request; must not accept requests from outside the project or from any identity but the scheduler, run longer than 50 seconds, or retry within a run), the Cloud Scheduler row, the refresh sequence (`Sched->>Svc: POST / (OIDC)`), the paragraph after it, Monitoring (with the new cost), Local development (`serve:local`), and Delivery. Update `docs/PRODUCT_SPEC.md` and `docs/DIVVY_API.md` wherever they say "Cloud Run job". In `AGENTS.md`, change the layout row to `services/refresh-job/   Station refresh service (Cloud Run service called by Cloud Scheduler)`, keep `pnpm job:run` described as "Run one refresh locally", and say "refresh service" in the boundary rule. Make the same boundary wording change in `docs/agents/GUARDRAILS.md`. In `terraform/README.md`, update the Environments text, the GitHub Actions delivery table, the stale-alert log query, the Verify table's `refresh` row, Rollback (`gcloud run services update-traffic chidock-refresh --to-revisions=<previous>=100`), and the Troubleshooting entries that mention executions.

## Concrete Steps

All commands run from the repository root.

    git switch main && git pull --ff-only
    git switch -c codex/ep-17-refresh-service
    pnpm install --frozen-lockfile
    pnpm --filter @chidock/refresh-job test                 # baseline: all tests pass

After adding the stub handler and `test/handler.test.ts` (run from `services/refresh-job`; Supertest opens a localhost port):

    npx vitest run test/handler.test.ts
    # expected red: "expected 501 to be 204"; no import or syntax errors
    npx vitest run test/refresh.test.ts
    npx vitest run --config vitest.integration.config.ts   # needs Docker PostGIS

After implementing the handler, `refresh.ts`, and `snapshots.ts`, the same commands pass. Terraform, one module at a time, editing tests before configuration:

    terraform -chdir=terraform/modules/cloud-run init -backend=false -input=false >/dev/null
    terraform -chdir=terraform/modules/cloud-run test        # red, then green
    # repeat for terraform/modules/scheduler, terraform/modules/monitoring, terraform/modules/environment
    python3 terraform/tests/test_roots.py                     # red, then green
    python3 terraform/tests/test_state_moves.py               # red, then green
    terraform fmt -check -recursive terraform
    sh scripts/ci/terraform-check.sh

Verification script:

    bash terraform/scripts/test-verify-env.sh                 # red against the old check, then green

Local run against Docker PostGIS:

    pnpm db:up
    pnpm --filter @chidock/refresh-job serve:local            # "Serving function..." on port 8080
    curl -sS -o /dev/null -w '%{http_code}\n' -X POST http://localhost:8080/   # 204, logs snapshot_written
    curl -sS -o /dev/null -w '%{http_code}\n' http://localhost:8080/           # 405
    pnpm db:psql   # then: SELECT count(*), max(fetched_at) FROM snapshots;  about 2,000 rows, fetched seconds ago

**Human steps** (a person with the owner's credentials runs these; agents must not):

1. Confirm both environments have EP-16's schema: in Cloud SQL Studio, sign in to `chidock` with IAM database authentication as `jacob.rubin18@gmail.com` and run `SELECT count(*) FROM snapshots;`. If prod reports `relation "snapshots" does not exist`, run the EP-16 schema step from `terraform/README.md` ("Cloud SQL schema") first.
2. Apply dev from the branch checkout before merging, because a push to `main` deploys dev:

        terraform/scripts/apply.sh dev

   Review the plan before approving. Expect to create `chidock-refresh` and its invoker binding; to destroy `station-refresh` and its invoker binding; and to update the Scheduler job, the `snapshot_written` metric, and both alert policies. The `Station data stale` update then fails with `Error 400: The supplied filter does not specify a valid combination of metric and monitored resource descriptors`, because the metric has not yet counted a log from a Cloud Run service. Everything else applies; leave that policy for step 4.

3. Merge the pull request. In the `Deploy to development` run, "Deploy the refresh service" deploys the image, and smoke and the end-to-end tests pass.
4. About seven minutes after the deployment finishes, run `terraform/scripts/verify-env.sh dev` and expect four `PASS` lines. Then rerun `terraform/scripts/apply.sh dev`; expect one in-place update to `station_stale` (`cloud_run_job` to `cloud_run_revision`), which now succeeds.
5. Delete the protected prod job, then apply prod:

        gcloud run jobs delete station-refresh --region=us-central1 --project=chidock-prod-ef32 --quiet
        terraform/scripts/apply.sh prod

   The `Station data stale` update fails with the same `Error 400` as in dev; everything else applies.

6. Run **Deploy to production** on `main` from the Actions tab. About three minutes after it finishes, run `terraform/scripts/verify-env.sh prod`, then rerun `terraform/scripts/apply.sh prod` to update `station_stale`. Until then it still watches the deleted job and may send one `Station data stale` email.
7. A day later, open Metrics Explorer in `chidock-prod-ef32`. Select `Cloud Run Revision > Container > Billable instance time` and filter to `service_name = chidock-refresh`. Use a 1-day sum and record the value in Artifacts and Notes.

## Validation and Acceptance

`services/refresh-job/test/handler.test.ts` mocks `src/refresh.js` with `vi.mock`, imports `src/index.ts`, calls `getTestServer('refresh')`, and sends requests with Supertest:

- `POST /` answers `204` with an empty body and calls `refresh` once.
- When `refresh` throws, `POST /` answers `500` with an empty body and logs exactly one `refresh_failed` line with only `severity`, `message`, and `event`.
- `GET /` answers `405` with `Allow: POST` and does not call `refresh`.
- `POST /refresh` answers `404` and does not call `refresh`.
- `POST /?lat=41.88&q=home` answers `204`, and captured stdout contains neither `41.88` nor `home`.

`services/refresh-job/test/refresh.test.ts` checks that `refresh` throws with the expected message and logs nothing in these cases: the database settings are missing; `station_status` answers HTTP 503 (message `could not load station_status: HTTP 503`); no station merged; only 3 of 7 stations have a status; and the database refuses connections. The feed and merge failures happen before any write.

`services/refresh-job/test/integration/snapshots.int.test.ts` checks `writeSnapshot` against PostGIS: the first write returns every station and records each in `history`; unchanged counts at a later fetch return `[]`; one changed count returns one row; a name or capacity change updates the snapshot and returns `[]`; an older fetch changes nothing; a station that leaves the feed keeps its older fetch; a failing statement rolls back both tables; two simultaneous identical writes both succeed with one history row; and every field lands in its own column.

`services/refresh-job/test/integration/refresh.int.test.ts` runs `refresh` twice with fake feeds against a test database. The first run logs `snapshot_written` with `stationCount` 6 and `changedCount` 6, and the second logs `changedCount` 0.

`terraform/scripts/test-verify-env.sh` replaces its execution cases with `refresh` cases. A dev entry six minutes old passes and eight minutes old fails; a prod entry two minutes old passes and four minutes old fails. A future timestamp fails, no entries fail, and the filter names `chidock-refresh` and `snapshot_written` with the right `--project`.

The module tests must assert the values in Artifacts and Notes: ingress, scaling, concurrency, timeout, `cpu_idle`, the image placeholder, the invoker member, the OIDC target and audience, the attempt deadline, the retry count, and the monitoring filters.

Repository checks, all passing:

    pnpm lint
    pnpm typecheck
    pnpm test
    pnpm test:integration
    bash scripts/ci/check.sh
    terraform fmt -check -recursive terraform
    python3 terraform/tests/test_roots.py
    python3 terraform/tests/test_state_moves.py

Live acceptance comes from human steps 3, 4, 6, and 7. The deploy workflows pass, and `verify-env.sh` passes in both environments. The `station-refresh` job no longer exists in either project (`gcloud run jobs list` is empty). Prod's billable instance time for `chidock-refresh` is under 10,000 seconds for a full day.

## Idempotence and Recovery

Code, tests, and documents can be edited and rerun freely. `terraform/scripts/apply.sh <env>` can be rerun. If an apply stops partway, for example after creating the service but before updating Scheduler, rerunning it finishes the change. Deleting the prod job is safe to repeat: if the job is already gone, `gcloud` reports `NOT_FOUND`.

If `verify-env.sh` reports `FAIL refresh` after the switch, read the service's logs in the console (`chidock-refresh` > Logs) for `refresh_failed` and its message, and the Scheduler job's last result on the Cloud Scheduler page. If Scheduler reports `PERMISSION_DENIED` or `403`, check that the invoker binding names `chidock-scheduler` and that the OIDC audience equals the service URL with no path. If Scheduler reports `404`, check that its target is the service URL followed by `/`, and check the ingress setting. Record any such fix under Surprises & Discoveries.

To roll back the whole change, revert the merge commit and re-apply each environment. Terraform recreates `station-refresh` from the placeholder job image and destroys the service. In prod, first remove the protected service by deleting it with `gcloud run services delete chidock-refresh --region=us-central1 --project=chidock-prod-ef32 --quiet`. Then restore the real job image with `gcloud run jobs update station-refresh --image=<refresh-job image built before this change>`; the reverted workflows also do this on their next run. To roll back only the refresh image, pin the previous revision with `gcloud run services update-traffic chidock-refresh --to-revisions=<previous-revision>=100`. The next deployment's `--to-latest` releases the pin.

## Artifacts and Notes

Cloud Run service in `terraform/modules/cloud-run/main.tf` (no comments in Terraform files):

    resource "google_cloud_run_v2_service" "refresh" {
      project             = var.project_id
      name                = "chidock-refresh"
      location            = var.region
      ingress             = "INGRESS_TRAFFIC_INTERNAL_ONLY"
      deletion_protection = var.deletion_protection
      labels              = var.labels

      template {
        service_account                  = var.refresh.service_account
        max_instance_request_concurrency = 1
        timeout                          = "50s"

        scaling {
          min_instance_count = 0
          max_instance_count = 1
        }

        containers {
          image = var.refresh.image

          ports {
            container_port = 8080
          }

          resources {
            limits            = { cpu = "1", memory = "512Mi" }
            cpu_idle          = true
            startup_cpu_boost = true
          }

          dynamic "env" {
            for_each = var.refresh.env
            content {
              name  = env.key
              value = env.value
            }
          }
        }
      }

      lifecycle {
        ignore_changes = [template[0].containers[0].image, client, client_version]
      }
    }

    resource "google_cloud_run_v2_service_iam_member" "refresh_invoker" {
      project  = var.project_id
      location = var.region
      name     = google_cloud_run_v2_service.refresh.name
      role     = "roles/run.invoker"
      member   = var.refresh_invoker
    }

Scheduler target in `terraform/modules/scheduler/main.tf`:

    attempt_deadline = "60s"

    retry_config {
      retry_count = 0
    }

    http_target {
      http_method = "POST"
      uri         = "${var.target_url}/"

      oidc_token {
        service_account_email = var.service_account_email
        audience              = var.target_url
      }
    }

Refresh step in both workflows:

    - name: Deploy the refresh service
      run: |
        gcloud run deploy chidock-refresh --image="$REFRESH_IMAGE" --quiet
        gcloud run services update-traffic chidock-refresh --to-latest --quiet

Each refresh logs exactly one line. The first is from the local run on 2026-12-15 against live Divvy feeds:

    {"severity":"INFO","message":"snapshot written","event":"snapshot_written","stationCount":2088,"changedCount":547,"durationMs":713}
    {"severity":"ERROR","message":"could not load station_status: HTTP 503","event":"refresh_failed"}

Measurements behind this plan (dev, 2026-12-13): the four successful runs logged `durationMs` 1193, 708, 646, and 503. Their executions took 24–100 seconds from start to completion, mostly before the container started. The container exited about 0.05 seconds after logging `snapshot_written`.

Record during execution: the red and green output for each test step, the Terraform plan summaries from human steps 2 and 5, both `verify-env.sh` outputs, and the one-day billable instance time.

Red and green evidence from this implementation (2026-12-14):

- Baseline `pnpm --filter @chidock/refresh-job test`: 6 files, 47 tests passed. After `refreshOnce`, the same command passed with no test edits.
- Server red: 7 failed, including `expected 501 to be 204`, `expected 501 to be 500`, `expected 501 to be 405`, and `expected 501 to be 404`. Green: `test/server.test.ts` 7 passed and `test/main.test.ts` 10 passed.
- Cloud Run tests failed first with `No value for required variable` `refresh_job` (and `refresh_job_invoker`). Green: 3 passed. Scheduler failed the same way on `job_name`, then 1 passed. Monitoring failed the filter and display-name assertions (still `cloud_run_job` / `Refresh job failing`), then 5 passed. The environment module failed to load with `An argument named "refresh_job" is not expected here` (and `refresh_job_invoker`, `job_name`). Green: 25 passed.
- `test_roots.py` red: `KeyError: 'module.environment.module.cloud_run.google_cloud_run_v2_job.refresh'` (8 errors). Green: 23 passed. `test_state_moves.py` red: the update set had gained the scheduler, the log metric, and both alert policies, and had lost the job. Green: 5 passed, with those four resources updating in place.
- `test-verify-env.sh` red: 24 checks failed, including `healthy dev reports PASS refresh` and `dev reads chidock-refresh snapshot_written logs`. Green: `all verify-env checks passed`. Dev at 360s passes and 480s fails; prod at 120s passes and 240s fails; a future timestamp fails; no log entries fail.
- `sh scripts/ci/terraform-check.sh` validated bootstrap, ops, dev, prod, and github. `terraform fmt -check -recursive terraform` passed.
- `bash scripts/ci/check.sh` exited 0. It includes lint, typecheck, unit tests, integration tests, and the deployed-e2e, terraform-apply, and verify-env harnesses. Refresh-job unit tests: 54 passed across 7 files, including the 7 server tests.
- Local acceptance against Docker PostGIS: `pnpm db:up` applied the existing schema. `serve:local` logged `server_started` on port 8080. `POST /refresh` answered `204` with an empty body and logged `snapshot_written` (`stationCount` 2088, `durationMs` 758, `fetchedAt` `2026-12-14T03:03:19.037Z`). `GET /refresh` answered `405` with `Allow: POST` and an empty body. `SELECT count(*), max(fetched_at) FROM snapshots` returned 2088 rows at that same timestamp.

Red and green evidence from the 2026-12-14 rework (functions-framework 5.0.5, supertest 7.3.2, @types/supertest 7.2.1):

- Handler red: 5 failed (`expected 501 to be 204`, `500`, `405`, `404`, and `204`). Green: 5 passed.
- `refresh.test.ts` red: 5 failed, each `expected [ { severity: 'ERROR', …(3) } ] to deeply equal [ { severity: 'ERROR', …(2) } ]` because of the old `reason` field. Green after the rewrite.
- `snapshots.int.test.ts` red: 9 failed against the stub, for example `expected [] to deeply equal [ 'station-a', 'station-b' ]`. Green: 9 passed. `refresh.int.test.ts` red: `expected [ { severity: 'INFO', …(6) } ] to deeply equal [ { severity: 'INFO', …(5) } ]`. Green after the rewrite.
- `feeds.test.ts` red: 3 failed (`expected 'chidock-refresh-job' to be 'chidock-refresh'` and the parse-error wording). Green: 12 passed.
- `scheduler.tftest.hcl` red: `Test assertion failed` on the URI. Green: 1 passed, and the environment module's 25 tests still pass.
- Package totals: 27 unit tests passed across 4 files, and 10 integration tests across 2 files.
- Final checks: `bash scripts/ci/check.sh` exited 0 (lint, typecheck, unit and integration tests in every package, and the CI harnesses). `terraform fmt -check -recursive terraform` passed, `test_roots.py` ran 23 tests OK, `test_state_moves.py` ran 5 OK, and `test-verify-env.sh` reported `all verify-env checks passed`.
- Local `serve:local`: `POST /` answered `204` with an empty body and logged `stationCount` 2088, `changedCount` 547, and `durationMs` 713. An immediate second call logged `changedCount` 0. `GET /` answered `405` with `Allow: POST`, `POST /refresh` answered `404`, and `snapshots` held 2088 rows. The production entrypoint (`NODE_ENV=production` and the CLI on `dist/index.js`, started from the repository root) printed nothing at startup, answered `POST /?lat=41.88&q=home` with `204`, and logged only `snapshot_written`.

Human steps 2, 5, 6, and 7 still need their plan summaries, `verify-env.sh` output, and the one-day billable instance time.

## Interfaces and Dependencies

Code, in `services/refresh-job/src/`:

    // index.ts
    // registers functions.http('refresh', …), which calls refresh() for POST / and logs refresh_failed if it throws
    if (import.meta.main) await refresh();   // pnpm job:run

    // log.ts is gone; index.ts and refresh.ts import Severity and log from @chidock/shared/log

    // refresh.ts
    export const MIN_MATCHED_RATIO = 0.5;
    function checkStationCount(snapshot: Snapshot, stats: MergeStats): void;   // module-private
    /** Runs one refresh and logs snapshot_written; throws if any step fails. */
    export async function refresh(): Promise<void>;

    // snapshots.ts
    export interface HistoryRow {
      station_id: string;
      fetched_at: Date;
      bikes: number;
      ebikes: number;
      docks: number;
      is_renting: boolean;
      is_returning: boolean;
    }
    export async function writeSnapshot(pool: pg.Pool, snapshot: Snapshot): Promise<HistoryRow[]>;

    // feeds.ts
    export async function fetchFeeds(config: RefreshConfig): Promise<{ info; status }>;   // global fetch

    // config.ts
    export function loadConfig(): RefreshConfig;   // process.env

Libraries: `@google-cloud/functions-framework` 5.0.5 (dependency); `supertest` 7.3.2 and `@types/supertest` 7.2.1 (dev). Environment variables are unchanged (`DATABASE_INSTANCE`, `DATABASE_NAME`, `DATABASE_USER`, optional `GBFS_STATION_INFORMATION_URL`, `GBFS_STATION_STATUS_URL`, `FETCH_TIMEOUT_MS`), plus `PORT` (set by Cloud Run, default 8080, read by the framework). `LOG_EXECUTION_ID` stays unset.

Package scripts in `services/refresh-job/package.json`: `start` = `functions-framework --target=refresh --source=dist/index.js`; `start:local` runs one refresh through `src/index.ts`; `serve:local` = `sh -c 'DATABASE_URL=${DATABASE_URL:-postgres://chidock_refresh:dev@localhost:5432/chidock}; export DATABASE_URL; NODE_OPTIONS="--conditions=@chidock/source --import tsx" functions-framework --target=refresh --source=src/index.ts'`.

Image entrypoint (`deploy-dev.yml`): `GOOGLE_ENTRYPOINT=env NODE_ENV=production services/refresh-job/node_modules/.bin/functions-framework --target=refresh --source=services/refresh-job/dist/index.js`.

Terraform at completion:

- `terraform/modules/cloud-run`: resources `google_cloud_run_v2_service.api`, `google_cloud_run_v2_service.refresh`, `google_cloud_run_v2_service_iam_member.public`, and `google_cloud_run_v2_service_iam_member.refresh_invoker`. Inputs: `project_id`, `region`, `labels`, `deletion_protection`, `api`, `refresh` (`{ service_account, image, env }`), and `refresh_invoker`. Outputs: `api_url`, `api`, `refresh_name`, `refresh_url`, and `invokers = { api, refresh }`.
- `terraform/modules/scheduler`: inputs `project_id`, `region`, `interval_minutes`, `target_url`, and `service_account_email`. Outputs `job_name` and `schedule` are unchanged.
- `terraform/modules/monitoring`: same resources, inputs, and outputs, with the filters and names above.
- `terraform/modules/environment`: variable `refresh_placeholder_image` replaces `job_placeholder_image`. Outputs and IAM are unchanged.
- Google Cloud resources per environment: Cloud Run service `chidock-refresh` in `us-central1`; Scheduler job `station-refresh-every-minute`; no Cloud Run job.

Scripts: `terraform/scripts/verify-env.sh` checks `scheduler`, `refresh`, `database`, and `smoke`.

Earlier plans consumed: EP-16 (`PostgresSnapshotWriter`, `loadDatabaseSettings`, the Cloud SQL IAM users, and `db/schema.sql`) and EP-15 (GitHub Actions deployers, federation, both workflows, and the `verified` image tags).
