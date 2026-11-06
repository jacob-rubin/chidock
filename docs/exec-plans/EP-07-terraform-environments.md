# EP-07: Terraform dev and prod environments

- **Depends on:** EP-06
- **Branch:** `codex/ep-07-terraform-environments`
- **Owns:** `terraform/modules/environment/**`, `terraform/envs/**`
- **May also edit:** `terraform/README.md` (fill in the "Environments" section)
- **Human steps:** Yes (applying Terraform)

## Purpose / Big Picture

This plan declares everything ChiDock needs to run in an environment, as one reusable Terraform module applied twice, for dev and prod:

- Firestore with a 1-day TTL on snapshot history
- the API as a public Cloud Run service guarded by App Check
- the refresh job as a Cloud Run job, triggered every 5 minutes in dev and every minute in prod by Cloud Scheduler
- least-privilege service accounts
- an empty Secret Manager secret for the future Apple Maps key
- Firebase registration (needed for App Check)
- monitoring alerts for failing refreshes and stale data
- a $25 monthly budget

Cloud Run resources start with Google's placeholder images and ignore image changes, so GitHub Actions (EP-05) can deploy real images without Terraform fighting it.

Done means:
- `terraform fmt` and `terraform validate` pass for both environment roots.
- `terraform/README.md` tells a person exactly how to apply them, and which outputs to copy into GitHub Actions repository variables.

## Progress

- [x] (2026-11-06 19:41Z) Fixed live Monitoring/Logging `SERVICE_DISABLED` errors by using environment quota for default providers and an ops alias for Billing Budgets and Artifact Registry IAM. Source regression checks pass for both roots; provider-backed tests could not run after automatic approval review hit its usage limit.

- [x] (2026-11-06 19:03Z) Added the owner-supplied fixed backend bucket to dev/prod and removed wrapper bootstrap discovery. Observed 10 failing wrapper assertions and missing-bucket failures in both roots before implementation; all 22 wrapper checks and the focused backend test now pass.

- [x] (2026-11-06 18:47Z) Revised the root wrapper to discover the existing bootstrap bucket and apply dev/prod by default, with optional single-environment selection. Observed 20 failing assertions before the change; all 28 checks now pass.

- [x] (2026-11-06 18:44Z) Added the requested root-repo init/apply wrapper, documented human commands, and wired its 18 credential-free checks into CI. Observed semantic failures before implementation, then all checks passed. Changes remain uncommitted; no cloud apply ran.

- [x] (2026-11-06 18:23Z) Owner explicitly authorized committing, pushing, and updating PR #16 with the Firebase quota-project repair and its red-green evidence.

- [x] (2026-11-06 18:21Z) Fixed PR #16’s Firebase quota-project review finding in both roots; added source-configuration regression checks and corrected docs. Both roots failed the new check before the fix; all 8 root tests and credential-free validation now pass. Owner authorized publication to PR #16; cloud changes remain unapplied.

- [x] (2026-11-06 17:38Z) Committed cadence/review changes as `c14fb75` and reconciled latest-main conflicts in EP-07/EP-08, retaining the updated dev timing, uniform cron expression, and implementation evidence.

- [x] (2026-11-06 17:37Z) Owner authorized publishing the cadence and uniform-cron follow-ups to existing PR #16; final code checks remain green.

- [x] (2026-11-06 17:34Z) Simplified Scheduler to the uniform step expression per owner review; `*/1`, `*/5`, and `*/10` expectations pass in module/root tests, and rollout docs match.

- [x] (2026-11-06 17:32Z) Implemented the latest main cadence contract: dev 5-minute refresh, 15-minute staleness, 20-minute failure window; prod retains existing timing. Added validated module inputs, two rollout outputs, and observed red-green evidence; all 29 module runs and 6 root tests pass.

- [x] (2026-11-06 17:04Z) Created `codex/ep-07-terraform-environments` from refreshed `origin/main`; owner confirmed EP-06 is complete.
- [x] (2026-11-06 17:08Z) APIs, Firestore TTL/index/deletion policies, IAM, and empty secret implemented after semantic red assertions.
- [x] (2026-11-06 17:13Z) Completed runtime, Scheduler, Firebase, monitoring, budget, and seven outputs; all 18 module test runs pass after observed semantic red assertions.
- [x] (2026-11-06 17:17Z) Added dev/prod roots, backends, provider wiring, example inputs, and output forwarding; root acceptance checks pass for default and configured scenarios.
- [x] (2026-11-06 17:21Z) Completed the README Environments section with human apply/output/GitHub-variable steps, validation, schedule activation gate, and recovery notes.
- [x] (2026-11-06 17:21Z) Formatting and backend-disabled initialization/validation pass; dev/prod and standalone module test locks verified for `darwin_arm64` and `linux_amd64`; all module/root and EP-06 regression checks pass.
- [x] (2026-11-06 17:21Z) Index row set to `in progress`; local implementation and review complete.
- [x] (2026-11-06 19:58Z) Owner confirmed the dev/prod Terraform applies completed successfully after quota-project and billing-input corrections.
- [ ] Copy project/Firebase outputs into GitHub Actions variables and record rollout/drift evidence in EP-08; reapply after merge to create the final API request-log exclusion.
- [x] (2026-11-06 17:24Z) Owner explicitly authorized committing, pushing, and opening the EP-07 pull request.
- [x] (2026-11-06 17:26Z) Committed implementation as `bb14ddb`, pushed the feature branch, and opened [PR #16](https://github.com/jacob-rubin/chidock/pull/16) against `main` with Summary, Changes, and Testing evidence.

## Surprises & Discoveries

Provider initialization needs network access, and provider processes run outside the sandbox (as in EP-06). All init commands disable the backend; tests use mocked providers and require no cloud credentials.

The original five-minute failure-count window cannot reliably contain three scheduled failures when dev refreshes every five minutes. The revised dev window is twenty minutes; the stale-data absence threshold is fifteen minutes.

## Decision Log

- Decision: add `google_logging_project_exclusion.api_requests` for Cloud Run `run.googleapis.com/requests` logs on `chidock-api`. Rationale: PR #16’s unresolved privacy review correctly identified that platform request URLs persist sensitive query parameters; excluding only those platform logs retains the application’s sanitized logs. The owner’s successful apply predates this final resource, so a follow-up apply is required before real API traffic. Date: 2026-11-06.
- Decision: use the environment project for both default providers’ quota and introduce a `google.ops` alias for the two cross-project resources: Billing Budgets and Artifact Registry IAM. Rationale: the owner’s live apply produced `SERVICE_DISABLED` for Monitoring and Logging in ops, proving the default Google provider needed the same environment-quota treatment as Firebase. Moving every resource to environment quota would break Artifact Registry IAM in ops, so the alias preserves the correct API-enabled quota project per resource. Date: 2026-11-06.
- Decision: pass `-auto-approve` to both environment applies in `terraform-apply.sh`. Rationale: owner explicitly requested automatic approval for dev and prod; update wrapper assertions and human documentation accordingly. Date: 2026-11-06.

- Decision: declare `bucket = "chidock-tfstate-ef32"` directly in both environment backends, preserving the `envs/dev` and `envs/prod` prefixes, and use plain init in the wrapper. Remove its bootstrap-output lookup and align tfvars examples/local placeholder bucket values. Rationale: owner explicitly requested literal backend configuration and supplied the existing bucket name; local bootstrap initialization must not be required to initialize environments. Existing bootstrap/ops remote state remains an environment dependency. This supersedes the wrapper’s bootstrap-based discovery decision. Date: 2026-11-06.

- Decision: explicitly include `terraform/envs/dev/terraform.tfvars` and `terraform/envs/prod/terraform.tfvars` in `.worktreeinclude`, preserving their Git ignore rules. Rationale: owner requested these local input files be copied into new worktrees; `.worktreeinclude` is outside EP-07’s original paths and is edited on the current branch at the owner’s request. Date: 2026-11-06.

- Decision: remove the bucket argument from `terraform-apply.sh` and apply dev then prod when no environment is specified; retain optional `dev`/`prod` selection. Read the existing bucket through `terraform -chdir=terraform/bootstrap output -raw state_bucket`, preflight all selected tfvars files before any init/apply, and stop on any failure or declined apply. Rationale: owner explicitly requested automatic bucket discovery and both environments by default, superseding the initial two-argument wrapper interface. Bootstrap must already be initialized against its existing state. Date: 2026-11-06.

- Decision: add executable `terraform-apply.sh <dev|prod> <state-bucket>` at the repository root, plus `scripts/ci/test-terraform-apply.sh` and its invocation in `scripts/ci/check.sh`. These paths are outside EP-07’s original ownership and are added on the existing branch at the owner’s request for a simple root-repo init/apply script. Rationale: wrap environment backend initialization and interactive apply without changing credentials, local inputs, or bootstrap/ops setup; validate behavior only with a fake Terraform executable. Date: 2026-11-06.

- Decision: point the dev/prod `google-beta` providers’ `billing_project` at their environment project; keep the regular `google` provider on ops. Rationale: owner approved the PR review fix after explanation; Firebase Management is enabled only in the environment, while Billing Budgets is enabled in ops. This supersedes EP-06’s blanket env-provider quota guidance for `google-beta`. Add source-configuration checks because mocked providers do not enforce quota-project API enablement; correct the README’s Troubleshooting guidance as part of the approved docs update. Date: 2026-11-06.

- Decision: commit the cadence/review follow-ups, reconcile latest-main documentation conflicts, and update existing PR #16. Rationale: owner explicitly requested “commit, push, update the pr”; GitHub reported the existing PR conflicts with main after the documentation revision. Preserve all implementation progress and the updated main design. Date: 2026-11-06.

- Decision: always render the cron minute field as `*/${var.refresh_interval_minutes}`, including `*/1` for one-minute refreshes. Rationale: owner’s scheduler diff comment requested the simpler expression; synchronize the Terraform tests, README, and EP-08 cron expectation with that representation. Date: 2026-11-06.

- Decision: implement the updated cadence contract from `origin/main` (`9fb3694`) on the existing EP-07 branch, importing the upstream EP-07/EP-08/index documentation while retaining implementation progress and validation history. Rationale: owner requested the latest main design; the implementation initially remained uncommitted on the existing branch; the owner subsequently authorized publication to PR #16. Date: 2026-11-06.

- Decision: publish the implementation on its existing feature branch, targeting `main`. Rationale: owner explicitly requested “Commit, push, open a PR” on 2026-11-06, superseding the earlier instruction to leave changes uncommitted. Date: 2026-11-06.

- Decision: set `budget_filter.calendar_period = "MONTH"` explicitly. Rationale: the agreed budget is monthly; the focused assertion failed when this field was omitted from the mocked configuration and passed after setting it. Date: 2026-11-06.
- Decision: keep a provider lock in the standalone environment module as well as both environment roots. Rationale: direct module tests run as their own root; verified locks keep all three test entrypoints reproducible on macOS ARM64 and Linux AMD64. Date: 2026-11-06.

- Decision: supplement the roots’ two mocked Terraform scenarios with `terraform/envs/tests/test_roots.py`, using Python’s standard library to inspect `terraform test -json -verbose` state. Rationale: Terraform test assertions cannot directly reference private resources inside a child module; state inspection verifies actual root wiring without adding public debug outputs or contacting Google. Date: 2026-11-06.

- Decision: proceed on the owner’s confirmation that EP-06 is already done, despite its stale `in progress` index entry; leave EP-06 documents unchanged. Rationale: explicit owner clarification during EP-07 planning. Date: 2026-11-06.
- Decision: add credential-free native Terraform tests with mocked Google providers, realistic service-account overrides, and fake bootstrap/ops state. Use behavior assertions against schema-valid scaffolding for red evidence. Rationale: the infrastructure testing rule requires observed semantic failures before implementation. Date: 2026-11-06.

- Decision: environment outputs configure GitHub Actions directly; ops no longer takes Firebase app IDs or needs a follow-up apply. Rationale: owner switched CI/CD on 2026-10-16. Deployer IAM and Terraform image exclusions retain their existing ownership. Implementation remains not started. Date: 2026-10-16.

- Decision: these environment roots grant the deployer service accounts (created in ops by EP-06) their permissions in the env project. That covers `roles/run.developer`, `roles/firebaseappcheck.admin`, and `roles/iam.serviceAccountUser` on the runtime accounts, plus Artifact Registry read access in ops for the env's Cloud Run service agent. Rationale: those principals and resources only exist once this plan is applied. Date: 2026-10-13.
- Decision: indexing is disabled on the large `stations` array fields (`stations/latest` and `snapshots/*`). Rationale: the API never queries inside the array, and indexing about 2,000 nested maps per write wastes write cost and risks index-entry limits. Date: 2026-10-13.
- Decision: the job's placeholder image is `us-docker.pkg.dev/cloudrun/container/job:latest`; the service's is `us-docker.pkg.dev/cloudrun/container/hello`. The scheduler starts paused (`refresh_schedule_enabled = false`) until the first real deploy. Date: 2026-10-13.
- Decision: "`stations/latest` older than 5 minutes" is detected as "no `snapshot_written` log event for 300 seconds" (a log-based metric with an absence alert). Rationale: Cloud Monitoring cannot read Firestore document ages directly; the job logs exactly one such event per successful write. Date: 2026-10-13.

- Decision: use a five-minute dev refresh interval and a one-minute prod interval, with configurable module inputs and matching monitoring windows. Dev uses a fifteen-minute stale-data threshold and a twenty-minute failure-count window; prod retains five minutes for both. Rationale: owner requested lower dev background usage and costs on 2026-11-06. This supersedes the earlier five-minute stale threshold for dev and the blanket every-minute schedule in `docs/PRODUCT_SPEC.md` and `docs/ARCHITECTURE.md`; production behavior and the API's ten-minute stale flag remain unchanged. Update EP-08 and the plan index in this documentation PR so rollout checks use the same contract. Date: 2026-11-06.

## Outcomes & Retrospective

Live apply milestone on 2026-11-06: the owner confirmed Terraform applied successfully after the quota and billing-input fixes. Final PR preparation also adds the platform API request-log exclusion required by the privacy review; that resource needs one follow-up apply before real traffic. GitHub variable handoff and rollout/drift verification belong to EP-08.

Root wrapper follow-up on 2026-11-06: `./terraform-apply.sh` runs plain init and interactive apply for dev then prod, using the existing `chidock-tfstate-ef32` bucket declared in each environment backend. Optional `dev` or `prod` arguments target one environment. The helper preflights selected local input files and stops on initialization or apply errors; it makes no bootstrap command calls. CI exercises all behavior against a fake Terraform executable; live init/apply remains a human step.

Firebase quota-project follow-up on 2026-11-06: both environment roots use the environment project for `google-beta` Firebase quota, while `google` retains ops quota for Billing Budgets. New configuration checks catch the API-disabled quota-project mismatch that mocked provider requests cannot observe. Root acceptance now has 8 passing test methods. The owner authorized committing and publishing the review fix in PR #16; live provisioning remains a human step.

Cadence follow-up on 2026-11-06: implemented the owner’s main-branch design (`9fb3694`). Dev now schedules every five minutes with 15/20-minute stale/failure windows; prod keeps one-minute refreshes and five-minute windows. The module validates supported intervals and window relationships, and both roots expose nine outputs, including the two values EP-08 reads. All 29 module runs and 6 root test methods pass. The owner authorized committing and pushing these follow-up changes to PR #16; cloud changes remain unapplied.

Local implementation complete on 2026-11-06. The reusable environment module and dev/prod roots are written, documented, and validated without cloud credentials. All 18 module runs and 5 root acceptance tests pass; bootstrap/ops retain their 13 passing tests. Provider locks cover macOS ARM64 and Linux AMD64. Published with the owner’s explicit approval in [PR #16](https://github.com/jacob-rubin/chidock/pull/16); implementation commit `bb14ddb`. Human applies and live rollout/drift verification remain outstanding, so the index stays `in progress`.

Mocked provider tests catch configuration and wiring errors without provisioning resources, but cannot establish live Google API acceptance. The root-state checks make private module wiring observable without exposing private module resources through public debug outputs.

## Context and Orientation

Read `docs/ARCHITECTURE.md` sections 1, 2, 4, 7, and 8, and `docs/TECHNICAL_DECISIONS.md` TD-04 to TD-06, TD-14 to TD-17.

What exists after EP-06:

- Remote state in bucket `var.state_bucket`:
  - Prefix `bootstrap` has outputs `project_ids`, `project_numbers`, `ops_project_id`, and `region`.
  - Prefix `ops` has outputs `artifact_registry_repo`, `artifact_registry_repository_id` (`chidock`), `artifact_registry_location`, and `deployer_service_accounts` (`{ dev = <email>, prod = <email> }`).
- The env projects exist with the base APIs enabled.
- `terraform/README.md` documents bootstrap and ops.

Runtime contracts from the application plans:

- **API container** (EP-03, EP-04):
  - listens on `PORT` (Cloud Run sets 8080)
  - environment variables `GCP_PROJECT_ID`, `APP_CHECK_ENFORCED`, `MAPS_PROVIDER`, `SNAPSHOT_STORE`, `APPLE_MAPS_TEAM_ID`, `APPLE_MAPS_KEY_ID`, `APPLE_MAPS_KEY_SECRET`
  - `/healthz` is unauthenticated
- **Job container** (EP-02): `SNAPSHOT_WRITER=firestore`, `GCP_PROJECT_ID`; exit code 0 or 1; logs `jsonPayload.event = "snapshot_written"` on success.
- **Names** (EP-05): service `chidock-api`, job `station-refresh`.

Terms:

- **Cloud Run service vs job:** a service serves HTTP and scales with traffic; a job runs a container to completion.
- **Cloud Scheduler:** cron in Google Cloud. Here it calls the Cloud Run Admin API `POST https://run.googleapis.com/v2/projects/<project>/locations/us-central1/jobs/station-refresh:run` with an OAuth token for the scheduler service account.
- **Firestore TTL policy:** set on a field (`snapshots.expireAt`); documents are deleted some time after that timestamp passes.
- **Firebase project / Apple app:** App Check needs the Google Cloud project registered as a Firebase project, with an iOS app (bundle ID) whose app ID is used for tokens. App Attest configuration happens later, with the iOS app.

## Plan of Work

### Module `terraform/modules/environment`

**`variables.tf`:**

| Variable | Type / default | Notes |
| --- | --- | --- |
| `env` | string | Validated: `dev` or `prod` |
| `project_id`, `project_number` | string | |
| `region` | `us-central1` | |
| `ops_project_id` | string | |
| `artifact_registry_repository_id` | string | |
| `artifact_registry_location` | string | |
| `deployer_service_account_email` | string | |
| `billing_account_id` | string | |
| `alert_email` | string | |
| `budget_amount_usd` | 25 | |
| `api_max_instances` | number | |
| `firestore_delete_protection` | bool | |
| `refresh_schedule_enabled` | `false` | |
| `refresh_interval_minutes` | number / `1` | Allowed values: `1`, `5`, `10` |
| `snapshot_stale_after_seconds` | number / `300` | Positive integer, greater than `refresh_interval_minutes * 60` |
| `refresh_failure_window_seconds` | number / `300` | Whole multiple of 60, at least `(3 * refresh_interval_minutes + 1) * 60` |
| `maps_provider` | `fake` | Validated: `fake` or `apple` |
| `apple_maps_team_id`, `apple_maps_key_id` | `""` | |
| `ios_bundle_id` | `com.jacobrubin.chidock` | |
| `api_placeholder_image` | `us-docker.pkg.dev/cloudrun/container/hello` | |
| `job_placeholder_image` | `us-docker.pkg.dev/cloudrun/container/job:latest` | |

**APIs** (`google_project_service`, `disable_on_destroy = false`): `run`, `firestore`, `cloudscheduler`, `secretmanager`, `monitoring`, `logging`, `firebase`, `firebaseappcheck`.

**Firestore:**
- `google_firestore_database.default`:
  - `name = "(default)"`, `location_id = var.region`, `type = "FIRESTORE_NATIVE"`
  - `delete_protection_state`: `DELETE_PROTECTION_ENABLED` if `firestore_delete_protection`, else `DELETE_PROTECTION_DISABLED`
  - `deletion_policy`: `ABANDON` if protected, else `DELETE`
- `google_firestore_field` resources:
  - `snapshots.expireAt` with `ttl_config {}`
  - `snapshots.stations` with `index_config {}` (empty block means no indexes)
  - `stations.stations` with `index_config {}`

**Service accounts** (in the env project):
- `chidock-api`: Firestore read.
- `chidock-refresh`: Firestore write.
- `chidock-scheduler`: runs the refresh job.

**IAM:**
- `chidock-api`: project `roles/datastore.viewer`; `roles/secretmanager.secretAccessor` on the `apple-maps-private-key` secret only.
- `chidock-refresh`: project `roles/datastore.user`.
- `chidock-scheduler`: `roles/run.invoker` on the `station-refresh` job (`google_cloud_run_v2_job_iam_member`).
- Deployer (`deployer_service_account_email`): project `roles/run.developer` and `roles/firebaseappcheck.admin`; `roles/iam.serviceAccountUser` on `chidock-api` and `chidock-refresh` (`google_service_account_iam_member`).
- Cloud Run service agent `service-${project_number}@serverless-robot-prod.iam.gserviceaccount.com`: `roles/artifactregistry.reader` on the ops repository (`google_artifact_registry_repository_iam_member` with `project = var.ops_project_id`). It `depends_on` the `run` API.

**Secret:** `google_secret_manager_secret.apple_maps_private_key` (`secret_id = "apple-maps-private-key"`, `replication { auto {} }`), with no version.

**Cloud Run service** (`google_cloud_run_v2_service.api`):
- `name = "chidock-api"`, `location = var.region`, `ingress = "INGRESS_TRAFFIC_ALL"`, `deletion_protection = var.env == "prod"`
- `template`:
  - `service_account = chidock-api`
  - `scaling { min_instance_count = 0, max_instance_count = var.api_max_instances }`
  - `max_instance_request_concurrency = 80`, `timeout = "30s"`
  - `containers`:
    - `image = var.api_placeholder_image`, `ports { container_port = 8080 }`
    - `resources { limits = { cpu = "1", memory = "512Mi" }, cpu_idle = true, startup_cpu_boost = true }`
    - env:

      | Variable | Value |
      | --- | --- |
      | `GCP_PROJECT_ID` | `var.project_id` |
      | `APP_CHECK_ENFORCED` | `"true"` |
      | `SNAPSHOT_STORE` | `"firestore"` |
      | `MAPS_PROVIDER` | `var.maps_provider` |
      | `APPLE_MAPS_TEAM_ID` | `var.apple_maps_team_id` |
      | `APPLE_MAPS_KEY_ID` | `var.apple_maps_key_id` |
      | `APPLE_MAPS_KEY_SECRET` | `"${secret.id}/versions/latest"` |

    - a startup probe on HTTP `/healthz`
- `lifecycle { ignore_changes = [template[0].containers[0].image, client, client_version] }`. If EP-08 finds other fields that `gcloud run deploy` changes, add them there (EP-08 may edit this list).
- `google_cloud_run_v2_service_iam_member` for `allUsers` with `roles/run.invoker` (TD-15).

**Cloud Run job** (`google_cloud_run_v2_job.refresh`):
- `name = "station-refresh"`, `location = var.region`, `deletion_protection = var.env == "prod"`
- `template { task_count = 1, parallelism = 1, template { ... } }` where the inner template has:
  - `service_account = chidock-refresh`, `timeout = "50s"`, `max_retries = 1`
  - `containers { image = var.job_placeholder_image, resources { limits = { cpu = "1", memory = "512Mi" } }, env GCP_PROJECT_ID = var.project_id, env SNAPSHOT_WRITER = "firestore" }`
- The same `ignore_changes` pattern, for `template[0].template[0].containers[0].image`, `client`, and `client_version`.

**Scheduler** (`google_cloud_scheduler_job.refresh`):
- `name = "station-refresh-every-minute"`, `region = var.region`, `schedule = "*/${var.refresh_interval_minutes} * * * *"`, `time_zone = "America/Chicago"`
- Keep the existing name `station-refresh-every-minute` in both environments for compatibility with rollout commands; the cron expression defines the actual cadence.
- `paused = !var.refresh_schedule_enabled`, `attempt_deadline = "30s"`, `retry_config { retry_count = 0 }`
- `http_target`:
  - `http_method = "POST"`
  - `uri = "https://run.googleapis.com/v2/projects/${var.project_id}/locations/${var.region}/jobs/${google_cloud_run_v2_job.refresh.name}:run"`
  - `oauth_token { service_account_email = chidock-scheduler, scope = "https://www.googleapis.com/auth/cloud-platform" }`

**Firebase** (google-beta):
- `google_firebase_project.this` (`project = var.project_id`, depends on the `firebase` API).
- `google_firebase_apple_app.ios`: `display_name = "ChiDock iOS (${var.env})"`, `bundle_id = var.ios_bundle_id`, depends on the Firebase project.

**Monitoring:**
- `google_monitoring_notification_channel.email` (type `email`, `labels = { email_address = var.alert_email }`).
- Alert "Refresh job failing":
  - filter: `resource.type = "cloud_run_job" AND resource.labels.job_name = "station-refresh" AND metric.type = "run.googleapis.com/job/completed_execution_count" AND metric.labels.result = "failed"`
  - aggregation: `alignment_period = "${var.refresh_failure_window_seconds}s"`, `per_series_aligner = "ALIGN_SUM"`, `cross_series_reducer = "REDUCE_SUM"`
  - `comparison = "COMPARISON_GT"`, `threshold_value = 2`, `duration = "0s"`
  - notification channel: the email channel
- `google_logging_metric.snapshot_written`:
  - `name = "snapshot_written"`
  - filter: `resource.type="cloud_run_job" AND resource.labels.job_name="station-refresh" AND jsonPayload.event="snapshot_written"`
  - `metric_descriptor { metric_kind = "DELTA", value_type = "INT64" }`
- Alert "Station data stale": `condition_absent` on `metric.type = "logging.googleapis.com/user/snapshot_written" AND resource.type = "cloud_run_job"`, `duration = "${var.snapshot_stale_after_seconds}s"`, aggregation `60s` with `ALIGN_SUM`, same notification channel. Absence alerts fire only after the metric has had data at least once, so a never-deployed environment is quiet.
- Optional `google_logging_metric.maps_requests` (`jsonPayload.event="maps_request"`, labels `provider` and `outcome`) for tracking quota usage.

**Budget** (`google_billing_budget.env`):
- `billing_account = var.billing_account_id`, `display_name = "chidock-${var.env}"`
- `budget_filter { projects = ["projects/${var.project_number}"] }`
- `amount { specified_amount { currency_code = "USD", units = tostring(var.budget_amount_usd) } }`
- `threshold_rules` at 0.5, 0.9, and 1.0
- `all_updates_rule { monitoring_notification_channels = [email channel id], disable_default_iam_recipients = false }`

**`outputs.tf`:** `refresh_interval_minutes`, `snapshot_stale_after_seconds` (the effective module inputs, consumed by EP-08 verification), `api_url` (`google_cloud_run_v2_service.api.uri`), `firebase_ios_app_id` (`google_firebase_apple_app.ios.app_id`), `project_id`, `api_service_account`, `refresh_service_account`, `scheduler_job_name`, `apple_maps_secret_id`.

### Roots `terraform/envs/dev` and `terraform/envs/prod`

Each root has:
- `versions.tf` (same constraints as EP-06).
- `backend.tf`: GCS backend with literal `bucket = "chidock-tfstate-ef32"` and prefix `"envs/dev"` or `"envs/prod"`.
- `main.tf`:
  - remote state for `bootstrap` and `ops`
  - default providers `google` and `google-beta` with `project = <env project id>`, `region`, `user_project_override = true`, and `billing_project = <env project id>`; a `google.ops` alias uses the ops project for Billing Budgets and Artifact Registry IAM
  - `module "environment" { source = "../../modules/environment", ... }`
- Variables: `state_bucket`, `billing_account_id`, `alert_email`, `refresh_schedule_enabled` (default `false`), `maps_provider` (default `fake`), `apple_maps_team_id` and `apple_maps_key_id` (default `""`).
- `outputs.tf` re-exporting the module outputs, and `terraform.tfvars.example`.

Fixed values per environment:

| Setting | dev | prod |
| --- | --- | --- |
| `refresh_interval_minutes` | `5` (`*/5 * * * *`) | `1` (`*/1 * * * *`) |
| `snapshot_stale_after_seconds` | `900` (15 minutes) | `300` (5 minutes) |
| `refresh_failure_window_seconds` | `1200` (20 minutes) | `300` (5 minutes) |
| `api_max_instances` | 2 | 5 |
| `firestore_delete_protection` | `false` | `true` |

Pass these fixed cadence and alert values from each root into the reusable module. Validate their relationships in the module so a slower interval cannot silently use an alert window intended for one-minute refreshes.

### `terraform/README.md` "Environments" section

Add the human commands under Concrete Steps. Map each environment's `project_id` to `GCP_DEV_PROJECT_ID` / `GCP_PROD_PROJECT_ID` and `firebase_ios_app_id` to `FIREBASE_DEV_IOS_APP_ID` / `FIREBASE_PROD_IOS_APP_ID` in GitHub Actions repository variables. Combine these with EP-06's common region/registry and environment-specific provider/deployer variables. No ops input or re-apply is needed after creating the Firebase apps. Keep the scheduler paused until EP-08 verifies a real image and authenticated smoke checks. Document the cadence and alert table above, and that deployment-triggered refreshes still run immediately. Slower scheduled refreshes reduce job executions, snapshot writes, history storage, and TTL deletions; they do not reduce API-driven Firestore reads. Each successful run writes two documents, so scheduled dev runs produce 576 writes and 288 history copies per day, versus 2,880 writes and 1,440 copies in prod (before retries or deployment runs).

## Concrete Steps

Agent (from the repository root; no cloud credentials):

```sh
git switch main
git pull --ff-only
git switch -c codex/ep-07-terraform-environments
# Add focused tests and schema-valid scaffolding; observe semantic red assertions.
# Implement each resource group and rerun its checks to green.
terraform fmt -recursive terraform
for ROOT in terraform/modules/environment terraform/envs/dev terraform/envs/prod; do
  terraform -chdir="$ROOT" init -backend=false -input=false
  terraform -chdir="$ROOT" validate
  terraform -chdir="$ROOT" providers lock -platform=darwin_arm64 -platform=linux_amd64
done
terraform -chdir=terraform/modules/environment test
python3 terraform/envs/tests/test_roots.py
sh scripts/ci/terraform-check.sh
terraform -chdir=terraform/bootstrap test
terraform -chdir=terraform/ops test
```

**Human steps** (also in `terraform/README.md`; the agent must not run them):

```sh
cp -n terraform/envs/dev/terraform.tfvars.example terraform/envs/dev/terraform.tfvars
cp -n terraform/envs/prod/terraform.tfvars.example terraform/envs/prod/terraform.tfvars
# Edit both terraform.tfvars files: billing_account_id and alert_email.
# Keep state_bucket="chidock-tfstate-ef32" to match backend.tf.
# Leave refresh_schedule_enabled=false and maps_provider="fake".

./terraform-apply.sh
# Optional single-environment applies: ./terraform-apply.sh dev or ./terraform-apply.sh prod
# Copy both environment project IDs and Firebase app IDs into GitHub Actions
# repository variables as mapped above. No ops re-apply is needed.
```

## Validation and Acceptance

Documentation-only revisions require no failing test. Validate Markdown structure, relative links, unchanged implementation statuses, and consistency of EP-07/EP-08 settings; record those checks below. The following checks apply when implementing this plan.

1. `terraform fmt -check -recursive terraform` exits 0; `terraform validate` succeeds for `terraform/envs/dev` and `terraform/envs/prod`. The EP-06 roots still validate.
2. Static review recorded in the pull request:
   - Only `chidock-refresh` can write Firestore; `chidock-api` is read-only.
   - Only the API account can read the Apple Maps secret.
   - The job has `timeout = "50s"` and `max_retries = 1`.
   - The scheduler has `retry_count = 0` and `paused` tied to `refresh_schedule_enabled`.
   - Image fields are in `ignore_changes`.
   - `APP_CHECK_ENFORCED = "true"` is hard-coded.
   - The TTL is on `snapshots.expireAt`, with indexing disabled on both `stations` array fields.
   - The budget is $25 at 50/90/100%.
   - Both alerts are wired to the email channel.
   - No `roles/owner` or `roles/editor` anywhere.
3. `terraform/README.md` explains the apply order, the project/Firebase ID handoff to GitHub Actions, and that `refresh_schedule_enabled` stays `false` until the first deploy (EP-08).
4. Use credential-free mocked-provider Terraform tests to assert dev/prod cron expressions, monitoring durations, and exported interval/stale-threshold values. Prove focused assertions fail before implementing these settings, then pass afterward. Include rejection cases for unsupported intervals, a stale threshold at or below the interval, and an undersized failure window. A synthetic series with three failures five minutes apart must fit the dev window. The current suite must pass all 30 module runs and 11 root test methods, including source checks for fixed backend buckets/prefixes, Firebase/environment quota, and Google/ops quota in both roots.
5. (Recorded later, in EP-08, after a human applies.) `terraform plan` shows no changes after a GitHub Actions deploy.
6. `bash scripts/ci/test-terraform-apply.sh` passes all 22 checks without Google credentials; `bash -n terraform-apply.sh scripts/ci/test-terraform-apply.sh scripts/ci/check.sh` succeeds.

## Idempotence and Recovery

`terraform apply` is repeatable. Some Google APIs need a minute after enabling; if an apply fails with "API not enabled" or "service agent does not exist", wait one or two minutes and re-apply. Firestore databases cannot be recreated with the same name immediately after deletion; dev's `deletion_policy = "DELETE"` is only for full teardown. Prod resources have deletion protection; removing them requires turning protection off first.

## Artifacts and Notes

Final live-apply/privacy milestone (2026-11-06): the owner reported “Terraform has been successfully applied,” covering the environment resources after the earlier corrections. The final privacy review adds a Logging exclusion for `chidock-api` platform request logs (`run.googleapis.com/requests`), which can contain query-string coordinates. The source privacy check failed before the resource existed and passed afterward; a native mocked Terraform assertion also covers its project, name, filter, and enabled state. A follow-up apply is required to create this exclusion.

Monitoring/Logging quota repair (2026-11-06): the owner’s live apply failed with `SERVICE_DISABLED` for `monitoring.googleapis.com` and `logging.googleapis.com` because their requests used ops as the quota project. Source regression checks failed for both roots before the fix, then passed after setting default Google quota to the environment and routing Billing Budgets through `google.ops`. A second focused check caught Artifact Registry IAM still needing the ops alias; adding `provider = google.ops` there made all three provider-configuration test methods pass. The module and both root test fixtures now mock the ops provider alias. The 22 wrapper checks, recursive formatting, shell syntax, and whitespace checks pass.

Provider-backed module/root tests and backend-disabled validation were attempted outside the sandbox, but automatic approval review rejected execution because its usage limit was reached; in-sandbox execution failed at the known provider plugin handshake. No passing result is claimed for those checks and no cloud apply was run. The next live `./terraform-apply.sh` is the remaining verification.

Fixed backend bucket follow-up (2026-11-06): the owner supplied `chidock-tfstate-ef32` after local metadata and a read-only project lookup did not identify a live bucket. Added the literal bucket regression check first: it failed in both roots because `backend.tf` only declared a prefix. Updated wrapper expectations also produced 10 assertion failures because it still tried to query bootstrap and supply a bucket argument. Adding both backend literals and using plain init restored all 22 wrapper assertions and the focused backend check. Wrapper fixtures deliberately contain no bootstrap directory; only a fake Terraform executable runs. Full root acceptance now reports `Ran 9 tests ... OK`; `sh scripts/ci/terraform-check.sh` passes formatting and backend-disabled init/validate for all four roots. No real backend initialization, migration, or apply was performed.

Automatic-bucket/default-both wrapper revision (2026-11-06): updated the fixture tests first; the old two-argument wrapper failed 20 assertions on default execution, bucket discovery, single-environment selection, preflight, and failure handling. The revised wrapper passes all 28 checks. Fixtures verify discovery occurs once, its returned bucket is used even when changed, default order is dev then prod, all selected input files are checked before discovery/init/apply, and bootstrap/empty-output/dev-init/dev-apply errors stop subsequent changes. Apply calls have no extra flags, preserving normal confirmation. `bash -n` passes for the wrapper, CI test, and CI runner. All execution remains stubbed; no cloud backend initialization or apply was run.

Root-repo apply wrapper follow-up (2026-11-06): `bash scripts/ci/test-terraform-apply.sh` initially reported 11 failed assertions against a valid no-op script scaffold, including missing init/apply calls, invalid-input rejection, and error propagation. Implementing the wrapper made all 18 assertions pass. Checks use a temporary fixture repository with spaces in its path, fake tfvars, and a fake Terraform executable selected through PATH. They assert the correct environment/backend arguments, no extra apply flags, rejected invalid environments/arguments, required local inputs, and init/apply failure propagation. The CI runner invokes this test. `bash -n` succeeds for the wrapper, test, and CI runner. The real init/apply wrapper was not executed against Google Cloud.

Firebase quota-project review follow-up (2026-11-06): verified `origin` is `jacob-rubin/chidock`, the checked-out branch is `codex/ep-07-terraform-environments`, and HEAD matches PR #16’s `bbec321` before editing.

- Red: `python3 terraform/envs/tests/test_roots.py ProviderQuotaProjectsTest` failed in dev and prod because `google-beta.billing_project` was `local.ops_project_id`; the regular Google provider’s ops-quota check passed.
- Green: changing only the two beta-provider billing project values to `local.project_id` made both new regression methods pass. `python3 terraform/envs/tests/test_roots.py` reports `Ran 8 tests ... OK`, including all existing mocked resource/state assertions.
- `terraform fmt -check -recursive terraform`, `git diff --check`, and `sh scripts/ci/terraform-check.sh` (shared provider cache, backend disabled): exit 0. All four roots validate.
- These source checks verify quota configuration directly because mocked providers neither send real Firebase requests nor enforce quota-project API enablement. No cloud resources were read or modified; live provisioning remains unverified.

Uniform cron review follow-up (2026-11-06): changed expected one-minute cron to `*/1 * * * *` before implementation. The focused cadence/runtime module suites reported `14 passed, 2 failed`; root tests failed in both prod scenarios because the actual cron was still `* * * * *`. Replacing the conditional with `"*/${var.refresh_interval_minutes} * * * *"` restored all 29 module runs and 6 root tests. Formatting, whitespace checks, and backend-disabled validation of all four roots pass. No cloud apply was run.

Cadence follow-up validation (2026-11-06):

- `terraform -chdir=terraform/modules/environment test -no-color -filter=tests/cadence.tftest.hcl`: initial configuration/output assertions and unsupported-interval validation failed (`0 passed, 4 failed, 7 skipped`). After adding the cadence settings and interval validation, stale-threshold validation failed (`4 passed, 1 failed, 6 skipped`); after adding that rule, the undersized failure-window validation failed (`8 passed, 1 failed, 2 skipped`). Adding the final rule made all 11 cadence runs pass. Coverage includes 1/5/10-minute intervals, dev/prod windows, stable job name/pause state, rollout outputs, three failures five minutes apart, and invalid stale/failure thresholds.
- `python3 terraform/envs/tests/test_roots.py`: before implementation, the new cadence and expanded-output assertions failed across 8 scenario subtests. After implementation, all 6 test methods pass across default/configured dev/prod mocked states.
- Complete module suite: `Success! 29 passed, 0 failed.`
- `sh scripts/ci/terraform-check.sh` with the shared provider cache: exit 0, formatting plus backend-disabled initialization/validation pass for all four roots. Standalone module validation also reports `Success! The configuration is valid.`
- Documentation imports preserve the upstream EP-08 design and the index revision, plus this branch’s actual implementation progress. No live state or cloud resources were accessed or changed.

Original implementation evidence follows; its test counts describe the pre-cadence suite.

Terraform 1.17.1; `hashicorp/google` and `hashicorp/google-beta` 7.46.2 (same provider release as EP-06).

Observed red-green evidence:

- `terraform -chdir=terraform/modules/environment test -no-color -filter=tests/storage.tftest.hcl`: observed assertion failures for API ownership, TTL/index policies, and prod deletion protection; observed missing expected validation failures for invalid env/maps values. After implementation: all 5 runs pass.
- `terraform -chdir=terraform/modules/environment test -no-color -filter=tests/iam.tftest.hcl`: observed 4 failing runs for runtime identities, project grants, scoped secret/impersonation access, and cross-project registry access before implementation. After implementation: all 4 runs pass.
- `terraform -chdir=terraform/modules/environment test -no-color -filter=tests/runtime.tftest.hcl`: all 5 runs failed on missing runtime/schedule/Firebase/output behavior, then passed. Includes prod protections, explicit schedule activation, Apple Maps settings, custom bundle, and image overrides.
- `terraform -chdir=terraform/modules/environment test -no-color -filter=tests/monitoring.tftest.hcl`: all 4 runs failed on notification routing, failure/staleness detection, and budget policy, then passed.
- `python3 terraform/envs/tests/test_roots.py`: all 5 test methods failed across 20 scenario subtests against schema-valid stub wiring, then all 5 passed after implementation. Assertions inspect actual mocked Terraform state for both roots, including alternate state bucket, bootstrap region, and registry location/ID.
- Explicit monthly budget assertion: monitoring suite reported `3 passed, 1 failed` with `calendar_period` omitted; setting `MONTH` restored all 4 passing runs.
- Combined module suite: `Success! 18 passed, 0 failed.`

Final validation:

- `terraform fmt -check -recursive terraform`: exit 0.
- `sh scripts/ci/terraform-check.sh` (with `TF_PLUGIN_CACHE_DIR=/private/tmp/tf-plugin-cache`): exit 0; backend-disabled init and validate succeed for bootstrap, ops, dev, and prod.
- `terraform -chdir=terraform/modules/environment validate`: `Success! The configuration is valid.`
- `terraform -chdir=terraform/bootstrap test`: `Success! 5 passed, 0 failed.`
- `terraform -chdir=terraform/ops test`: `Success! 8 passed, 0 failed.`
- `python3 terraform/envs/tests/test_roots.py`: `Ran 5 tests ... OK` (four mocked states: dev/prod, defaults/configured).
- `terraform -chdir=<root> providers lock -platform=darwin_arm64 -platform=linux_amd64` for dev, prod, and the standalone module: signed Google/Google Beta 7.46.2 packages retrieved and all platform checksums verified.
- `git diff --check`: exit 0.

Static review: the only runtime Firestore writer grant belongs to refresh; API uses `datastore.viewer`. Secret access is scoped to the API account on the empty Apple Maps secret. Deployer impersonation covers API/refresh only, scheduler invocation covers its job only, and registry read access covers the matching Cloud Run service agent on the ops repository. Both image fields plus client metadata are ignored, App Check is hard-coded true, job timeout/retries and scheduler deadline/retries match the plan, TTL/index policies match the application documents, and both alerts and the monthly 25 USD budget notify email. No owner/editor grants or secret-version resources exist in the Terraform configuration.

Illustrative output shape only (no live outputs were read):

```text
project_id = "chidock-dev-<suffix>"
firebase_ios_app_id = "1:<project-number>:ios:<app-id>"
```

These tests mock Google providers; they do not verify live API acceptance or read real remote state.

## Interfaces and Dependencies

- **Depends on:**
  - EP-06 (remote-state outputs, deployer service accounts, Artifact Registry repo).
  - Contracts from EP-02, EP-03, EP-04, and EP-05 (environment variable names, resource names `chidock-api` and `station-refresh`, the log event `snapshot_written`).
- **Provides to EP-08:**
  - outputs `project_id`, `api_url`, and `firebase_ios_app_id`, including the GitHub Actions variable mapping
  - the paused scheduler, toggled by `refresh_schedule_enabled`, with a five-minute dev interval and one-minute prod interval
  - outputs `refresh_interval_minutes` and `snapshot_stale_after_seconds` for cadence-aware verification
  - the empty secret `apple-maps-private-key`
  - variables `maps_provider`, `apple_maps_team_id`, `apple_maps_key_id` (used in EP-09)
- **Resource names other plans rely on:**

  | Kind | Names |
  | --- | --- |
  | Cloud Run | service `chidock-api`, job `station-refresh` |
  | Scheduler job | `station-refresh-every-minute` |
  | Secret | `apple-maps-private-key` |
  | Service accounts | `chidock-api`, `chidock-refresh`, `chidock-scheduler` |
  | Log metric | `snapshot_written` |
