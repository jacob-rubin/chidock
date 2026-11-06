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

- [ ] Create the branch; confirm EP-06 is `done`.
- [ ] Module `terraform/modules/environment`: variables, APIs, Firestore, service accounts and IAM, secret, Cloud Run service, Cloud Run job, Scheduler, Firebase, monitoring, budget, outputs.
- [ ] Roots `terraform/envs/dev` and `terraform/envs/prod` (backend, providers, remote state, module call, outputs, tfvars example).
- [ ] `terraform/README.md` Environments section.
- [ ] `fmt`, `init -backend=false`, `validate`, provider lock files.
- [ ] Index update; pull request.

## Surprises & Discoveries

The original five-minute failure-count window cannot reliably contain three scheduled failures when dev refreshes every five minutes. The revised dev window is twenty minutes; the stale-data absence threshold is fifteen minutes.

## Decision Log

- Decision: environment outputs configure GitHub Actions directly; ops no longer takes Firebase app IDs or needs a follow-up apply. Rationale: owner switched CI/CD on 2026-10-16. Deployer IAM and Terraform image exclusions retain their existing ownership. Implementation remains not started. Date: 2026-10-16.

- Decision: these environment roots grant the deployer service accounts (created in ops by EP-06) their permissions in the env project. That covers `roles/run.developer`, `roles/firebaseappcheck.admin`, and `roles/iam.serviceAccountUser` on the runtime accounts, plus Artifact Registry read access in ops for the env's Cloud Run service agent. Rationale: those principals and resources only exist once this plan is applied. Date: 2026-10-13.
- Decision: indexing is disabled on the large `stations` array fields (`stations/latest` and `snapshots/*`). Rationale: the API never queries inside the array, and indexing about 2,000 nested maps per write wastes write cost and risks index-entry limits. Date: 2026-10-13.
- Decision: the job's placeholder image is `us-docker.pkg.dev/cloudrun/container/job:latest`; the service's is `us-docker.pkg.dev/cloudrun/container/hello`. The scheduler starts paused (`refresh_schedule_enabled = false`) until the first real deploy. Date: 2026-10-13.
- Decision: "`stations/latest` older than 5 minutes" is detected as "no `snapshot_written` log event for 300 seconds" (a log-based metric with an absence alert). Rationale: Cloud Monitoring cannot read Firestore document ages directly; the job logs exactly one such event per successful write. Date: 2026-10-13.

- Decision: use a five-minute dev refresh interval and a one-minute prod interval, with configurable module inputs and matching monitoring windows. Dev uses a fifteen-minute stale-data threshold and a twenty-minute failure-count window; prod retains five minutes for both. Rationale: owner requested lower dev background usage and costs on 2026-11-06. This supersedes the earlier five-minute stale threshold for dev and the blanket every-minute schedule in `docs/PRODUCT_SPEC.md` and `docs/ARCHITECTURE.md`; production behavior and the API's ten-minute stale flag remain unchanged. Update EP-08 and the plan index in this documentation PR so rollout checks use the same contract. Date: 2026-11-06.

## Outcomes & Retrospective

Implementation not started. The 2026-11-06 documentation revision fixes separate dev/prod refresh and monitoring settings; this revision applies no infrastructure and implementation checkboxes remain unchecked.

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
- `name = "station-refresh-every-minute"`, `region = var.region`, `schedule = var.refresh_interval_minutes == 1 ? "* * * * *" : "*/${var.refresh_interval_minutes} * * * *"`, `time_zone = "America/Chicago"`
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
- `backend.tf`: `backend "gcs" { prefix = "envs/dev" }` or `"envs/prod"`.
- `main.tf`:
  - remote state for `bootstrap` and `ops`
  - providers `google` and `google-beta` with `project = <env project id>`, `region`, `user_project_override = true`, `billing_project = <ops project id>`
  - `module "environment" { source = "../../modules/environment", ... }`
- Variables: `state_bucket`, `billing_account_id`, `alert_email`, `refresh_schedule_enabled` (default `false`), `maps_provider` (default `fake`), `apple_maps_team_id` and `apple_maps_key_id` (default `""`).
- `outputs.tf` re-exporting the module outputs, and `terraform.tfvars.example`.

Fixed values per environment:

| Setting | dev | prod |
| --- | --- | --- |
| `refresh_interval_minutes` | `5` (`*/5 * * * *`) | `1` (`* * * * *`) |
| `snapshot_stale_after_seconds` | `900` (15 minutes) | `300` (5 minutes) |
| `refresh_failure_window_seconds` | `1200` (20 minutes) | `300` (5 minutes) |
| `api_max_instances` | 2 | 5 |
| `firestore_delete_protection` | `false` | `true` |

Pass these fixed cadence and alert values from each root into the reusable module. Validate their relationships in the module so a slower interval cannot silently use an alert window intended for one-minute refreshes.

### `terraform/README.md` "Environments" section

Add the human commands under Concrete Steps. Map each environment's `project_id` to `GCP_DEV_PROJECT_ID` / `GCP_PROD_PROJECT_ID` and `firebase_ios_app_id` to `FIREBASE_DEV_IOS_APP_ID` / `FIREBASE_PROD_IOS_APP_ID` in GitHub Actions repository variables. Combine these with EP-06's common region/registry and environment-specific provider/deployer variables. No ops input or re-apply is needed after creating the Firebase apps. Keep the scheduler paused until EP-08 verifies a real image and authenticated smoke checks. Document the cadence and alert table above, and that deployment-triggered refreshes still run immediately. Slower scheduled refreshes reduce job executions, snapshot writes, history storage, and TTL deletions; they do not reduce API-driven Firestore reads. Each successful run writes two documents, so scheduled dev runs produce 576 writes and 288 history copies per day, versus 2,880 writes and 1,440 copies in prod (before retries or deployment runs).

## Concrete Steps

Agent:

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-07-terraform-environments
# write files
terraform fmt -recursive terraform
for d in terraform/envs/dev terraform/envs/prod; do
  terraform -chdir=$d init -backend=false -input=false && terraform -chdir=$d validate
  terraform -chdir=$d providers lock -platform=darwin_arm64 -platform=linux_amd64
done
```

**Human steps** (written into `terraform/README.md`; the agent must not run them):

```sh
BUCKET=<state bucket from bootstrap>
for ENV in dev prod; do
  cd terraform/envs/$ENV
  cp terraform.tfvars.example terraform.tfvars   # set state_bucket, billing_account_id, alert_email
  terraform init -backend-config="bucket=$BUCKET"
  terraform apply
  terraform output -raw project_id
  terraform output -raw firebase_ios_app_id
  cd -
done
# From the repo root, copy both project IDs and app IDs into GitHub Actions
# repository variables as mapped above (Settings > Secrets and variables > Actions > Variables).
# No ops Terraform re-apply is needed for these outputs.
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
4. Use credential-free mocked-provider Terraform tests to assert dev/prod cron expressions, monitoring durations, and exported interval/stale-threshold values. Prove focused assertions fail before implementing these settings, then pass afterward. Include rejection cases for unsupported intervals, a stale threshold at or below the interval, and an undersized failure window. A synthetic series with three failures five minutes apart must fit the dev window.
5. (Recorded later, in EP-08, after a human applies.) `terraform plan` shows no changes after a GitHub Actions deploy.

## Idempotence and Recovery

`terraform apply` is repeatable. Some Google APIs need a minute after enabling; if an apply fails with "API not enabled" or "service agent does not exist", wait one or two minutes and re-apply. Firestore databases cannot be recreated with the same name immediately after deletion; dev's `deletion_policy = "DELETE"` is only for full teardown. Prod resources have deletion protection; removing them requires turning protection off first.

## Artifacts and Notes

2026-11-06 design revision validation: `git diff --check` and a local Python documentation check pass: all 11 plans retain twelve required sections, 18 relative Markdown links resolve, four shell examples parse after placeholder substitution, implementation progress/status is preserved, and shared cadence/output/monitoring contracts agree. No red-green test is required for documentation-only changes. Terraform/module tests and live monitoring evidence remain future implementation work.

Record Terraform and provider versions, and example `terraform output` values (with real IDs redacted to their suffix), here.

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
