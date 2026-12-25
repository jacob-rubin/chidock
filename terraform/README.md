# ChiDock Terraform

All ChiDock Google Cloud infrastructure is declared here, including the GitHub Actions deployer identities. A person applies it with their own Google credentials. GitHub Actions checks formatting and validity on pull requests and deploys images by digest, but never reads or applies Terraform.

## Overview

ChiDock uses three Google Cloud projects with no parent organization. Each project ID ends in the same random 4-hex-character suffix, for example `chidock-ops-4f2a`.

| Project | Holds |
| --- | --- |
| `chidock-ops-<sfx>` | Terraform state bucket, Artifact Registry images, and the GitHub Actions Workload Identity pools and deployer accounts |
| `chidock-dev-<sfx>` | Dev runtime (EP-07) |
| `chidock-prod-<sfx>` | Prod runtime (EP-07) |

Terraform roots (each has its own state under a prefix in the `chidock-tfstate-<sfx>` bucket):

| Root | State prefix | Creates |
| --- | --- | --- |
| `terraform/bootstrap` | `bootstrap` | The three projects, billing links, base APIs, and the versioned state bucket |
| `terraform/ops` | `ops` | Artifact Registry repository `chidock`; GitHub Actions deployers `github-deploy-dev` and `github-deploy-prod` with Workload Identity pools `gh-deploy-dev` and `gh-deploy-prod` |
| `terraform/dev`, `terraform/prod` | `envs/dev`, `envs/prod` | Runtime resources (EP-07) and that environment's deployer grants |
| `terraform/github` | `github` | GitHub deployment environments, branch rules, and Actions variables |

Apply order is **bootstrap → ops → dev and prod → GitHub**. `terraform/scripts/apply.sh` applies ops, dev, prod, and GitHub in that order. Bootstrap is the record of how the projects and the state bucket were first created; no other root reads its state. Ops, dev, and prod name their project IDs, project numbers, and region directly in a `locals` block. Dev and prod hardcode the registry id, its location, and the deployer email. No root reads another root's state. The dev and prod roots keep their original `envs/dev` and `envs/prod` state prefixes.

### Layout

Dev and prod share the runtime in `modules/environment`. Compare their `main.tf` files to see the project settings, scaling limits, database protection, refresh interval, and alert windows. Only dev has CLI deployment resources.

```text
terraform/
  bootstrap/             projects, base APIs, billing links, state bucket
  ops/                   registry, GitHub federation and deployer permissions
  dev/  prod/            environment settings and shared runtime
  dev/cli-deploy.tf      CLI APIs, deployer, build bucket, registry and grants
  github/                deployment environments, branch rules and variables
  modules/
    environment/         runtime APIs, accounts and service configuration
      iam.tf             runtime, database and deployment grants
      scheduler.tf       authenticated refresh schedule
      budget.tf          monthly budget using the ops provider
    apis/  service-accounts/  artifact-registry/
    bigquery/  cloud-run/  cloud-sql/  firebase/
    monitoring/  secrets/  workload-identity/
  tests/                 root wiring, historical state checks and fixtures
  scripts/               apply and verification scripts and their tests
```

Keep a module when multiple callers use it or it groups resources that benefit from their own tests. Declare simple resources and IAM grants with their caller. See [Terraform conventions](AGENTS.md).

### Human steps for existing deployments after the layout change

**Review each live plan before applying.** The routine apply wrapper auto-approves changes. Use interactive Terraform for this rollout. The following counts compare the old and new configurations using mocked providers. Each address refers to an existing resource under a new Terraform name.

| Root | Addresses that change | What to check |
| --- | --- | --- |
| Ops | 4 | Two federation grants and the dev writer and prod reader move from `module.deployer_iam` to direct grants. |
| Dev and prod | 13 each | The scheduler and budget move into `module.environment`. Six Cloud SQL grants, two deployer impersonation grants and three signer grants now use keyed resources. |
| Dev CLI | 10 more if already applied | Three APIs and the deployer move out of the shared module. Three project roles and three impersonation grants now use keyed resources. |
| Bootstrap and GitHub | 0 | Keep existing projects, state storage, GitHub variable keys and values. |

1. Pause deployments during the change. From the repo root, run `terraform -chdir=terraform/ops init` and `terraform -chdir=terraform/ops plan`. Review ops first, then repeat for dev and finally prod. If the dev CLI was never applied, expect new CLI resources there.
2. Match each old address to its replacement by project, name and permissions. Terraform can schedule deletion and creation of the same named job, account or grant in either order. Resolve conflicting operations before applying. Stop on unexpected changes to databases, history, secrets, Cloud Run services or backend storage.
3. Run an interactive `terraform -chdir=terraform/ops apply` for the reviewed root, substituting `dev` or `prod` as appropriate. Recheck the proposed changes at the prompt. Recreating grants can interrupt database access or deployments. Recreating the job or budget can delay refreshes or alerts.
4. Run a fresh plan after each apply and verify the grants still exist. Check the budget recipients and thresholds. After one refresh interval plus two minutes, run `terraform/scripts/verify-env.sh dev` before moving to prod. Repeat with `prod` after its rollout.

## Prerequisites

- Terraform >= 1.11 for environment roots and write-only Apple key uploads (bootstrap and ops require >= 1.9): `brew install hashicorp/tap/terraform`
- Google Cloud CLI: `brew install --cask google-cloud-sdk`
- GitHub CLI: `brew install gh`
- A Google account that can create projects and link them to a billing account, and its billing account ID (`gcloud billing accounts list`).
- Admin access to `jacob-rubin/chidock` to create GitHub environments and Actions variables.

For local checks without cloud credentials, follow [Credential-free validation](#credential-free-validation).

## Bootstrap

The bootstrap root creates the bucket that stores its own state, so its first apply uses local state through a git-ignored `backend_override.tf`, then migrates into the bucket.

```sh
# 0. One-time login
gcloud auth login
gcloud auth application-default login
gcloud billing accounts list                     # copy the ACCOUNT_ID

# 1. Bootstrap with local state, then migrate it into the new bucket
cd terraform/bootstrap
cp terraform.tfvars.example terraform.tfvars     # set billing_account_id
printf 'terraform {\n  backend "local" {}\n}\n' > backend_override.tf
terraform init
terraform apply
BUCKET=$(terraform output -raw state_bucket)
OPS=$(terraform output -raw ops_project_id)
rm backend_override.tf
terraform init -migrate-state -backend-config="bucket=$BUCKET"   # answer "yes"
gcloud auth application-default set-quota-project "$OPS"
```

Expected outputs (example values):

```text
ops_project_id = "chidock-ops-4f2a"
project_ids = { dev = "chidock-dev-4f2a", ops = "chidock-ops-4f2a", prod = "chidock-prod-4f2a" }
state_bucket = "chidock-tfstate-4f2a"
```

Keep the local `terraform.tfstate` until the migration finishes. If the apply stops partway, run `terraform apply` again. Projects use `deletion_policy = "PREVENT"`, so deleting one takes a deliberate config change.

## Ops

Ops holds the image registry and the two GitHub Actions deployers and their Workload Identity pools. There is no service-account key.

**Prepare the federation IDs once.** Terraform creates the pools. Read the numeric repository and owner IDs and set them as the ops variables. The federation conditions match these IDs because a deleted repository's or account's name can be reused by someone else.

```sh
# Ops: set github_repository_id and github_owner_id
cd terraform/ops
cp terraform.tfvars.example terraform.tfvars
terraform init   # backend.tf names chidock-tfstate-ef32
terraform apply
```


| Identity | Can do |
| --- | --- |
| `github-deploy-dev` | Runs the dev job in `deploy-dev.yml` on `main`, pushes images, deploys Cloud Run, acts as the dev runtime accounts, and mints App Check smoke tokens; it has no database access |
| `github-deploy-prod` | Runs the prod job that `deploy-dev.yml` calls after dev passes, with the equivalent prod grants and no database access |

Each GitHub deployer is bound only to its own pool, `gh-deploy-dev` or `gh-deploy-prod`, through `roles/iam.workloadIdentityUser` on `principalSet://.../attribute.repository_id/<github_repository_id>`. Each pool has one provider, `github`, whose condition checks the numeric repository and owner IDs, a push run of `deploy-dev.yml` on `main`, and the matching GitHub environment (see `terraform/ops/deployers.tf`). Both deploy jobs are in `deploy-dev.yml`; the environment tells the two apart. Separate pools mean a dev token can never match the prod binding. No deployment identity has owner or editor roles, Terraform state access, or an exported key. The deployers' environment-project grants live in the environment module; registry grants live in the ops root.

Artifact Registry keeps mutable tags with three cleanup policies: untagged versions older than 14 days are deleted, the 20 most recent versions of each image are always kept, and other tagged versions older than 30 days are deleted. A serving Cloud Run revision keeps running after its image is deleted, but a deleted image cannot be redeployed.

## Environments

Both roots use `terraform/modules/environment`. Each creates a Cloud SQL for PostgreSQL instance and database, IAM database users for the two workloads and for the owner's Google account, the API service, refresh service, scheduler, runtime identities, App Check signer, Apple Maps secret, Firebase registration, monitoring alerts, and a monthly $25 budget.

| Setting | dev | prod |
| --- | --- | --- |
| API maximum instances | 2 | 5 |
| Cloud SQL deletion protection | Disabled | Enabled |
| Cloud Run deletion protection | Disabled | Enabled |
| Initial maps provider | `fake` | `fake` |
| Scheduler state | Enabled | Enabled |
| Refresh interval | 5 minutes (`*/5 * * * *`) | 1 minute (`*/1 * * * *`) |
| Snapshot absence alert | 15 minutes | 5 minutes |
| Refresh failure-count window | 20 minutes | 5 minutes |

The default `google` and `google-beta` providers use each environment as their quota project, matching where Cloud SQL, Cloud Run, Scheduler, Secret Manager, Monitoring, Logging, and Firebase are enabled. A separate `google.ops` provider alias uses ops for Billing Budgets and Artifact Registry IAM.

Each environment also registers the iOS app in Firebase with `apple_team_id` and enables Firebase App Check via Apple App Attest (`token_ttl = "3600s"`).

### Human steps

Run these commands from the repository root after preparing `terraform/ops/terraform.tfvars` as described under Ops; the wrapper applies ops first. Use your own Google credentials and keep the edited `terraform.tfvars` files local; they are ignored by Git. Both environment backends declare the existing bucket `chidock-tfstate-ef32`, with separate `envs/dev` and `envs/prod` prefixes. The bucket name lives in each root's `backend.tf`. Apply ops before dev and prod so the deployer accounts exist before the grants that name them.

```sh
cp -n terraform/dev/terraform.tfvars.example terraform/dev/terraform.tfvars
cp -n terraform/prod/terraform.tfvars.example terraform/prod/terraform.tfvars
# Edit both terraform.tfvars files: billing_account_id, alert_email, apple_team_id, and the required apple_maps_private_key_file.
# Leave maps_provider="fake" until the Apple Maps runbook.

terraform/scripts/apply.sh
```

With no arguments, the wrapper checks that the ops, dev, and prod input files exist, reads a GitHub token with `gh auth token` when `GITHUB_TOKEN` is unset, and keeps a token you already exported. It then runs plain `terraform init` and `terraform apply -auto-approve` for ops, then dev, then prod, then GitHub. Ops goes first because it creates the environment deployer identities and registry, and GitHub goes last because its variables name the deployers and projects the others create. The GitHub root has no input file; its values are locals in `terraform/github/main.tf`. Terraform reads the bucket from each root's `backend.tf`; the wrapper never calls the bootstrap root. Every apply proceeds without interactive confirmation, so use it for routine applies, not for a plan you still need to review. A failed init or apply stops the script before the next root, as does a failed or empty `gh auth token`. Run `gh auth login` first. Authentication and input-file preparation remain manual. Terraform prints each root's outputs after a successful apply.

To apply only one root (a single environment does not need the ops input file; `github` gets its token from `gh auth token` unless `GITHUB_TOKEN` is already set):

```sh
terraform/scripts/apply.sh ops
terraform/scripts/apply.sh dev
terraform/scripts/apply.sh prod
terraform/scripts/apply.sh github
```

No follow-up ops apply is needed after creating the Firebase apps. Each root exports region, the refresh interval, and the stale threshold, plus the API, refresh, and smoke service accounts, the scheduler job name, the Apple Maps secret id, and the database connection name, name, and IAM users.

The refresh scheduler always runs. The first successful scheduled call after deploying the refresh image writes the initial snapshot. It calls `POST /` on `chidock-refresh` every five minutes in dev and every minute in prod under the compatibility name `station-refresh-every-minute`. Terraform ignores image, client, and client-version changes so GitHub Actions can change images independently; every other service setting comes from Terraform, so a deployment leaves no drift. The API always sets `APP_CHECK_ENFORCED=true`; its public invocation permission lets mobile clients reach App Check authentication, and `/health` stays unauthenticated. The refresh service allows only internal traffic, and only the scheduler's identity may invoke it.

Cloud Run platform request logs for `chidock-api` are excluded because their request URLs can contain sensitive query parameters. Application logs remain enabled and use sanitized route patterns. Apply Terraform after merging the final PR so this exclusion exists before real API traffic.

Each environment manages one Apple Maps secret version through Terraform, even while `maps_provider="fake"` (the fake API does not read the key). Set the required `apple_maps_private_key_file` to a local file path, for example `../../secrets/AuthKey_YOURKEYID.p8`, relative to the environment root, in the ignored environment tfvars. The module reads the file directly into `secret_data_wo`, keeping the payload out of Terraform plan/state. A SHA-256 fingerprint in a singleton built-in `terraform_data` resource detects changed contents automatically and triggers secret-version replacement; no count or rotation counter is required. The API revision always references the immutable managed version, keeping its Key ID and private key paired during rotation. Old versions are retained for rollback. The secret, its version, and its accessor live in `terraform/modules/secrets`. Follow the [Apple Maps runbook](../docs/runbooks/apple-maps.md) for the human apply, dev-before-prod verification, rotation, and recovery. Store only the file path in tfvars, never the private-key contents. Keep the file available for future Terraform operations and leave Terraform/provider debug logging disabled.

The refresh-failure alert fires for more than two failed refresh requests within 20 minutes in dev or 5 minutes in prod. The stale-data alert watches for 15 minutes without a `snapshot_written` event in dev or 5 minutes in prod; it requires prior metric data, so an environment that has never refreshed stays quiet. It sums events across all `chidock-refresh` revisions, so a deployment that replaces the revision does not trigger it. Both alerts and the budget use the configured email channel; budget alerts also retain the default billing recipients. Budgets send notifications and do not stop spending.

Slower scheduled dev refreshes reduce refresh requests and database writes. BigQuery history grows only when station counts or flags change. The reusable module supports intervals of 1, 5, or 10 minutes and validates that stale/failure windows accommodate the selected interval.

### Cloud SQL schema

Install the human schema tools with `brew install libpq cloud-sql-proxy`. Apply the environment Terraform, then set the built-in `postgres` password interactively. Keep the password outside the repo and Terraform.

```sh
ROLL_ENV=dev
ROLL_PROJECT=$(terraform -chdir="terraform/$ROLL_ENV" output -raw project_id)
ROLL_CONNECTION=$(terraform -chdir="terraform/$ROLL_ENV" output -raw database_connection_name)
gcloud sql users set-password postgres --instance="chidock-$ROLL_ENV" --project="$ROLL_PROJECT" --prompt-for-password
cloud-sql-proxy --port 6543 "$ROLL_CONNECTION"
```

Run the schema from another terminal with the same `ROLL_ENV`. Stop the proxy afterward.

```sh
"$(brew --prefix libpq)/bin/psql" "host=127.0.0.1 port=6543 dbname=chidock user=postgres" -v ON_ERROR_STOP=1 \
  -v api_user="$(terraform -chdir="terraform/$ROLL_ENV" output -json database_users | jq -r .api)" \
  -v refresh_user="$(terraform -chdir="terraform/$ROLL_ENV" output -json database_users | jq -r .refresh)" \
  -f db/schema.sql
```

Use `ROLL_ENV=prod` for production. Install the schema before deploying the images that use Cloud SQL. For the first cutover, follow the [EP-16 human steps](../docs/exec-plans/EP-16-cloud-sql-storage.md#human-steps-apply-and-deploy) for rollout order, row counts, and legacy database retirement.

### BigQuery history cutover

Each environment has a BigQuery dataset `chidock` with one table, `history`, partitioned by month on `fetched_at`. Only `chidock-refresh` can write to it, and the refresh service receives `HISTORY_TABLE=chidock.history`. After each snapshot write, the service inserts the changed stations once. A failed insert logs a `history_write_failed` warning, and the refresh still succeeds; there is no alert.

The first apply after EP-18 moves history out of Cloud SQL. Apply both environments before merging, because one merge deploys dev and then prod. The old Cloud SQL rows are not copied.

1. Apply the environment with `terraform/scripts/apply.sh dev`. For dev, apply from the branch before merging, because a push to `main` deploys dev. Expect the BigQuery API, dataset, table, and dataset IAM member to be created, and `chidock-refresh` to be updated in place with `HISTORY_TABLE`.
2. Deploy the new image by merging. **Deploy backend** deploys dev and then prod, so apply step 1 to both environments before merging.
3. One refresh interval later, confirm rows arrive:

   ```sh
   bq query --project_id=chidock-dev-ef32 --use_legacy_sql=false 'SELECT count(*) AS rows FROM chidock.history WHERE fetched_at > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 10 MINUTE)'
   ```

4. Only after step 2, rerun the schema as in "Cloud SQL schema". It drops the Cloud SQL `history` table, which the old image still writes to. Confirm `SELECT to_regclass('history');` returns null.
5. Run `terraform/scripts/verify-env.sh dev`, then apply again and expect no changes.

For prod, use `prod` and `chidock-prod-ef32`. If inserts fail, a `403` in the warning means the dataset IAM member is missing, and a `404` means `HISTORY_TABLE` is wrong or the API is not enabled.

The history table also has a nullable `name` column, the station's name when each row was added. When adding it to an existing table, apply before deploying, because the new image sends `name` and BigQuery rejects rows with a column the table lacks. The plan must show `chidock.history` updated in place. If it shows the table being replaced, stop: replacement deletes the history rows, and the table has no deletion protection. Rows written before the column existed have a null name.

### Signing in to Cloud SQL as yourself

`terraform/modules/environment/main.tf` sets `owner_email` to `jacob.rubin18@gmail.com` for both dev and prod. That account is the only human IAM database superuser. Terraform creates one `CLOUD_IAM_USER` with that name, adds it to `cloudsqlsuperuser`, and grants it `roles/cloudsql.client` and `roles/cloudsql.instanceUser`. The API and refresh users are not members of `cloudsqlsuperuser`. The built-in `postgres` user still owns the tables and stays Cloud SQL's built-in member of that role.

`cloudsqlsuperuser` does not bypass table privileges. `db/schema.sql` grants `jacob.rubin18@gmail.com` full access to existing tables, and default privileges on tables `postgres` creates later, when that role already exists. Local Postgres has no such role, so the grant does nothing there. Apply Terraform before the schema so the role exists; rerunning `db/schema.sql` applies the grant if the first run happened too early. To change the account, edit `owner_email` and the same address in `db/schema.sql`.

To sign in, have Application Default Credentials use your account and start the proxy with automatic IAM authentication. Your database user name is your full email address, and no password is needed.

```sh
gcloud auth application-default login
ROLL_ENV=dev
ROLL_CONNECTION=$(terraform -chdir="terraform/$ROLL_ENV" output -raw database_connection_name)
cloud-sql-proxy --auto-iam-authn --port 6543 "$ROLL_CONNECTION"
```

From another terminal:

```sh
"$(brew --prefix libpq)/bin/psql" "host=127.0.0.1 port=6543 dbname=chidock user=jacob.rubin18@gmail.com"
```

### Credential-free validation

Run `pnpm run doctor terraform` for prerequisites and `pnpm check terraform` for the Terraform suite. To run individual steps, use the repository root with Terraform, Python 3 and rsync. Provider downloads need network access. The shared check uses a clean temporary copy without cached backends, variable files, state or overrides. It runs formatting, the style rules, backend-disabled initialization, root validation, mocked root and module tests and the Python root checks.

```sh
bash scripts/ci/test-terraform-check.sh
sh scripts/ci/terraform-check.sh
bash terraform/scripts/test-apply.sh
bash terraform/scripts/test-verify-env.sh
bash scripts/ci/test-deploy-dev.sh
```

The shell tests stub external commands.

### Recovery and teardown

Reapplying is safe after a partial apply. Newly enabled APIs and service agents can take one or two minutes to propagate; wait and rerun the same apply if Google reports an API or service-agent error. Do not enable resources outside Terraform to work around propagation.

Prod enables Cloud SQL and Cloud Run deletion protection. A deliberate configuration change and apply must disable protection before removal. The next refresh rebuilds current rows after an empty database; BigQuery history is unaffected. Daily backups cover accidental loss.

## GitHub Actions delivery

Image builds, dev deployment, dev verification, and prod deployment run in one GitHub Actions workflow, **Deploy backend**. Terraform stays manually applied and owns every Cloud Run setting except images and traffic.

| Workflow | Runs on | What it does |
| --- | --- | --- |
| `deploy-dev.yml`, **Deploy Dev** job | Push to `main` (backend/shared paths) | Runs after the checks pass. Builds and deploys both images to dev, then runs smoke and dev e2e. Frontend-only changes deploy via `codemagic.yaml` instead. |
| `deploy-dev.yml`, **Deploy Prod** job | After the **Deploy Dev** job passes; it has no manual start | Deploys the two images that just passed dev, without rebuilding. If a step fails or the run is cancelled, it puts the old refresh service back; the API has not changed yet. |

The prod job changes production in this order:

1. Deploy the new API with no traffic, tagged `candidate`, and run smoke against its own address.
2. Save the current refresh revision, then deploy the new refresh service and send it traffic.
3. Wait up to five minutes for station data fetched at least 60 seconds after that switch. Earlier data could come from a request the previous version was still running. This is the smoke test with `SMOKE_WAIT_FOR_NEW_DATA_SECONDS` set.
4. Send traffic to the new API.

If a step fails or someone cancels the run, the last step puts the old refresh revision back, and the merge's run turns red. The API needs no undo step, because it gets traffic only after everything else passes. A failed `chidock.history` write does not fail the deployment. Each environment has its own concurrency group, so a waiting prod job never cancels a newer dev deployment.

**Database and Terraform changes.** A merge deploys to prod even when it includes these changes, and rollback restores images only. Before merging, apply what the new images need to prod as well as dev, and make sure the old images still work with it. Apply changes that would break the old images, such as dropping a table, after the new images are live in prod.

Smoke and dev e2e use the existing snapshot and require station data no more than ten minutes old. If the first deployment against an empty database reaches smoke before the scheduler has populated it, wait for the first successful scheduled refresh and rerun the workflow.

`terraform/github` owns the `development` and `production` environments and allows only `main` in both. It sets the repository variables `GCP_REGION` and `AR_REPO` and, in each environment, `GCP_PROJECT_ID`, `FIREBASE_IOS_APP_ID`, `APPCHECK_SIGNER_SA`, `WIF_PROVIDER`, and `DEPLOYER_SA`. These are public configuration values written as locals in `terraform/github/main.tf`, with no tfvars file or remote state. If one of the matching ops, dev, or prod outputs changes, update the local and apply this root. A private repository needs a GitHub plan that supports environment branch policies.

Each environment also registers the iOS app in Firebase with `apple_team_id` and enables Firebase App Check via Apple App Attest (`token_ttl = "3600s"`).

### Dev CLI deployments

For fast backend iteration against dev without pushing a PR to `main`, `terraform/dev/cli-deploy.tf` declares the CLI deployment resources inside `chidock-dev-ef32`:

- `module.cli_apis` enables `cloudbuild.googleapis.com`, `artifactregistry.googleapis.com`, and `storage.googleapis.com`.
- `module.cli_service_accounts` creates `cli_deploy` (`cli-deploy-dev@chidock-dev-ef32.iam.gserviceaccount.com`, no exported keys; impersonated via `gcloud`).
- Artifact Registry repository `dev-cli` (`us-central1-docker.pkg.dev/chidock-dev-ef32/dev-cli`) with `roles/artifactregistry.writer` for `cli-deploy-dev` and `roles/artifactregistry.reader` for dev's Cloud Run service agent.
- Cloud Build staging and logs bucket `chidock-dev-cli-build-ef32` (`US-CENTRAL1`, uniform bucket-level access, public access prevention enforced, 7-day deletion lifecycle rule).
- Least-privilege dev IAM: `roles/run.developer`, `roles/cloudbuild.builds.editor`, and `roles/logging.logWriter` on `chidock-dev-ef32`; `roles/iam.serviceAccountTokenCreator` for the configured owner; and `roles/iam.serviceAccountUser` for `cli-deploy-dev` on itself, `chidock-api`, and `chidock-refresh`.

The CLI deployer has no access to `chidock-ops-ef32` or `chidock-prod-ef32`, so it cannot change the images that reach production. Production deploys only images from `chidock-ops-ef32/chidock` that passed dev in the same workflow run.

For a first CLI deployment, complete the [layout review](#human-steps-for-existing-deployments-after-the-layout-change) first. Once the dev plan has been reviewed, a person can use the wrapper for routine updates.

```sh
terraform/scripts/apply.sh dev
```

After that, deploy from a local branch or dirty tree (never prints full service URLs or tokens):

```sh
pnpm deploy:dev api      # buildpacks on Cloud Build, deploy chidock-api, --to-latest, run API smoke
pnpm deploy:dev refresh  # buildpacks on Cloud Build, deploy chidock-refresh, --to-latest
pnpm deploy:dev all      # deploy both and run API smoke
```

Pass `--skip-smoke` to skip the API smoke check or `--skip-checks` to skip local `pnpm` typechecks. Source uploads respect `.gcloudignore`, which excludes secrets, `.env*`, `*.tfvars`, `*.p8`, `node_modules/`, and unrelated directories. Because images are deployed with `--image=...` and Terraform ignores Cloud Run image changes, CLI deployments leave zero Terraform drift.

### Human steps for adopting the GitHub settings

Use your Google credentials for the state bucket and run `gh auth login` first. The import and plan commands call Terraform directly, so export `GITHUB_TOKEN` for them, for example from `gh auth token`. `terraform/scripts/apply.sh` runs `gh auth token` itself when `GITHUB_TOKEN` is unset, and keeps one you already exported. A repository-scoped fine-grained token also works if it has **Administration**, **Environments**, and **Variables** write access. For the policy lookup, use a GitHub CLI login with **Actions** read access. Review the ops plan before applying. The production provider should accept only push runs of `deploy-dev.yml` on `main` in the `production` environment.

```sh
terraform -chdir=terraform/ops plan
terraform -chdir=terraform/ops apply
terraform -chdir=terraform/github init
```

For this repository, adopt the existing GitHub resources. On a fresh repository, skip the imports and review the creation plan. From the repository root, run the imports once. If interrupted, use `terraform -chdir=terraform/github state list` and resume with the missing addresses.

```sh
(
  set -eu
  for NAME in GCP_REGION AR_REPO; do
    terraform -chdir=terraform/github import "github_actions_variable.repo[\"$NAME\"]" "chidock:$NAME"
  done

  for ENVIRONMENT in development production; do
    terraform -chdir=terraform/github import "github_repository_environment.deploy[\"$ENVIRONMENT\"]" "chidock:$ENVIRONMENT"
    POLICY_ID=$(gh api "repos/jacob-rubin/chidock/environments/$ENVIRONMENT/deployment-branch-policies" \
      --jq '.branch_policies[] | select((.type == "branch" and .name == "main") or (.type == "tag" and .name == "v*")) | .id')
    terraform -chdir=terraform/github import "github_repository_environment_deployment_policy.main[\"$ENVIRONMENT\"]" "chidock:$ENVIRONMENT:$POLICY_ID"

    for NAME in GCP_PROJECT_ID FIREBASE_IOS_APP_ID APPCHECK_SIGNER_SA WIF_PROVIDER DEPLOYER_SA; do
      terraform -chdir=terraform/github import "github_actions_environment_variable.deploy[\"$ENVIRONMENT/$NAME\"]" "chidock:$ENVIRONMENT:$NAME"
    done
  done
)
terraform -chdir=terraform/github plan
```

Review the plan. It should replace the production `v*` rule with the `main` branch rule and keep the environments and variables in place. Apply it with `terraform/scripts/apply.sh github`, then require a no-change plan. From then on, a plain `terraform/scripts/apply.sh` includes GitHub. Existing Git release tags remain in repository history.

### Human steps: link prod to the dev workflow (EP-19)

Do this once, just before merging EP-19. The apply changes only the prod provider's condition. From then on the old manual prod workflow cannot sign in.

```sh
terraform -chdir=terraform/ops init
terraform -chdir=terraform/ops plan    # expect one in-place change: the gh-deploy-prod provider's attribute_condition
terraform/scripts/apply.sh ops
```

If the merge happens first, the prod job fails at sign-in and changes nothing. Apply ops, then rerun the failed job.

### Human deployment verification

1. Watch the **Deploy backend** run for a merge. Confirm the checks, dev, and prod jobs pass in that order without a manual step.
2. Confirm both prod services run images tagged with the merged commit.
3. Run `terraform/scripts/verify-env.sh dev` and `terraform/scripts/verify-env.sh prod`. Record the run ID and results in EP-19.

```sh
for ROLL_SERVICE in chidock-api chidock-refresh; do
  gcloud run services describe "$ROLL_SERVICE" --region=us-central1 --project=chidock-prod-ef32 \
    --format='value(spec.template.spec.containers[0].image)'
done
```

### Refresh schedule and alerts

The scheduler always runs; Terraform has no switch for it. After an environment's first successful deployment, run `terraform/scripts/verify-env.sh <env>` after one interval plus two minutes. To test the dev stale-data alert, note the last `snapshot_written` log time, pause the scheduler, and wait for the **Station data stale** email about 15–20 minutes after that write; then apply dev again to restore the schedule.

```sh
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="chidock-refresh" AND jsonPayload.event="snapshot_written"' \
  --project="$ROLL_PROJECT" --freshness=1h --limit=1 --format='value(timestamp)'
gcloud scheduler jobs pause station-refresh-every-minute --location=us-central1 --project="$ROLL_PROJECT"
```

### Production API alerts

`terraform/prod/monitoring.tf` declares five alerts for the API. Dev has none of them. They use the same email channel as the refresh alerts, and each email lists the first steps to take.

| Alert | Fires when | Reads |
| --- | --- | --- |
| API unreachable | `/health` fails from at least two locations for 10 minutes | Uptime check, every 5 minutes |
| API errors | 5 responses with status 500 or 504, or 5 failed station reads, in 15 minutes | Cloud Run request count, and `snapshot_read_failed` logs |
| API slow | 5 `/v1` requests take 5 seconds or more in 30 minutes | `request` logs |
| Apple Maps failing | 5 responses with status 502 in 15 minutes | Cloud Run request count |
| App Check rejecting requests | 20 responses with status 401 in 15 minutes | Cloud Run request count |

The two API error counts are separate, so 3 of one and 3 of the other do not fire the alert. Status 503 is left out because the API also returns it when no usable station is near a trip.

**Human steps: first apply**

1. Confirm that prod uses Apple Maps, following the [Apple Maps runbook](../docs/runbooks/apple-maps.md). With the fake provider, the Apple Maps alert has nothing to watch.
2. Run `terraform/scripts/apply.sh prod` and review the plan before approving it. This change creates one uptime check, two log metrics and five alert policies. Investigate anything else in the plan.
3. If Google rejects **API errors** or **API slow** because it cannot find the new log metric, wait 10 minutes and apply again.
4. In Cloud Monitoring, check that all five policies are enabled in prod and that dev has none of them.

Nothing tests these alerts on purpose, so a quiet alert has not been proven to work. Two weeks after the App Store launch, compare the emails received with the request and error charts in Cloud Monitoring. Adjust limits that were too high or too low, and decide whether to add an alert for the Apple Maps daily quota.

## Verify

`terraform/scripts/verify-env.sh <dev|prod>` is read-only and exits 0 only when all five checks pass. It reads environment outputs and fails invalid or missing outputs before any Google call. It prints check names, counts, and ages only.

| Check | Passes when | dev | prod |
| --- | --- | --- | --- |
| `scheduler` | the job named by `scheduler_job_name` is `ENABLED` with cron `*/<interval> * * * *` | `*/5 * * * *` | `*/1 * * * *` |
| `refresh` | the newest `snapshot_written` log from `chidock-refresh` is less than interval + 2 minutes old | < 7 min | < 3 min |
| `database` | `gcloud sql instances describe` reports `RUNNABLE` | same | same |
| `api-startup` | The deployed API uses the default TCP startup probe on port 8080 and has the expected minimum instance count | 0 | 1 |
| `smoke` | `pnpm --filter @chidock/api smoke` passes with App Check required, signing through your ADC as that environment's `appcheck-smoke` | same | same |

The API declares [Cloud Run’s TCP startup defaults](https://cloud.google.com/run/docs/configuring/healthchecks) explicitly. The [Google provider](https://github.com/hashicorp/terraform-provider-google/blob/v7.46.2/google/services/cloudrunv2/resource_cloud_run_v2_service.go#L480-L484) can retain the existing HTTP probe if the block is omitted. Cloud Run allows one TCP check up to 240 seconds to connect. It can serve requests as soon as the port opens. The smoke tests still use `/health`.

**Human steps for switching from HTTP to TCP**

Review the dev and prod plans for an in-place API update. Expect the HTTP probe to be replaced by TCP, with the minimums shown above. The apply script auto-approves all changes in the selected environment. Verify dev before applying prod.

```sh
terraform/scripts/apply.sh dev
terraform/scripts/verify-env.sh dev
terraform/scripts/apply.sh prod
terraform/scripts/verify-env.sh prod
```

Future refresh timestamps fail. The stale alert threshold must exceed the refresh interval (dev uses 900 seconds, prod 300).

Credentials: your `gcloud auth login` user needs read access to Cloud Scheduler, Cloud Logging, Cloud Run, and Cloud SQL in the environment project. The project owner already has log access. The smoke check impersonates the environment's `appcheck-smoke` account through your ADC, so your ADC principal also needs Token Creator on that account. The owner receives it through Terraform. If smoke fails with `FAIL app-check-token`, check that your ADC belongs to the configured owner and the environment root is applied.

The script's own credential-free tests also run in CI: `bash terraform/scripts/test-verify-env.sh`.

To review deployment isolation, read the IAM policies of the ops accounts and the federation conditions, and confirm the bindings in the Ops table. Each deployer's policy must list only `roles/iam.workloadIdentityUser` for its own pool's `principalSet`, and each provider's condition must name its own workflow, ref rule, and environment:

```sh
for ROLL_SA in github-deploy-dev github-deploy-prod; do
  gcloud iam service-accounts get-iam-policy "$ROLL_SA@$ROLL_OPS.iam.gserviceaccount.com" --project="$ROLL_OPS"
done
for ROLL_ENV in dev prod; do
  gcloud iam workload-identity-pools providers describe github --workload-identity-pool="gh-deploy-$ROLL_ENV" \
    --location=global --project="$ROLL_OPS" --format='value(attributeCondition)'
done
```

## Rollback

### GitHub Actions path

**Automatic.** If a prod deployment fails or is cancelled, the API stays on its old revision, and the **Put the old refresh service back** step restores refresh if its deployment had started. Rollback does not undo database or Terraform changes. If that step itself fails, use the manual commands below.

After a failed deployment, traffic stays pinned to the old revisions until the next successful deployment. A Terraform apply that changes a pinned service creates a revision that receives no traffic until then.

**Dev.** Dev is not rolled back. A failed dev check leaves dev serving the new revision, and prod does not start. Merge a fix.

**Manual.** For a problem found after a deployment passed, find the previous revisions and restore them:

```sh
ROLL_PROJECT=$(terraform -chdir=terraform/prod output -raw project_id)   # or terraform/dev
gcloud run revisions list --service=chidock-api --region=us-central1 --project="$ROLL_PROJECT" --limit=5
gcloud run revisions list --service=chidock-refresh --region=us-central1 --project="$ROLL_PROJECT" --limit=5
gcloud run services update-traffic chidock-api --to-revisions=<previous-revision>=100 --region=us-central1 --project="$ROLL_PROJECT"
gcloud run services update-traffic chidock-refresh --to-revisions=<previous>=100 --region=us-central1 --project="$ROLL_PROJECT"
```

The next successful deployment's `--to-latest` releases both traffic pins, so revert or fix the problem before merging anything else. A previous refresh image can be restored only while the registry still holds it. Then run `terraform/scripts/verify-env.sh <env>`.

**Retry.** Open the merge's run and choose **Re-run failed jobs**, or run `gh run rerun <run-id> --failed`. If only prod failed, this deploys the same images to prod again without touching dev. Rerun only the newest run: rerunning the prod job of an older run puts its older images back in prod.

**Stop deployments.** `gh workflow disable deploy-dev.yml --repo jacob-rubin/chidock` stops both dev and prod; enable it again the same way. To stop only prod, disable the `github` provider of `gh-deploy-prod` in the console. The prod job then fails at sign-in without changing anything, and the next ops apply restores the provider.

**Pause refresh.** Pause station-refresh-every-minute in the console or with gcloud scheduler jobs pause. The next apply of that environment resumes it.

## Troubleshooting

Never paste or log access tokens, OAuth tokens, or credential files while debugging.

- **A step fails on an empty value (for example `google-github-actions/auth` reports a missing `workload_identity_provider`, or smoke reports invalid or missing configuration):** a GitHub variable is unset. Review and apply `terraform/github`, then rerun. Environment variables apply only to jobs that name the environment. A missing `APPCHECK_SIGNER_SA` or `FIREBASE_IOS_APP_ID` fails only at smoke, after the deploy; see Rollback.
- **`google-github-actions/auth` fails with `unauthorized_client` or a rejected attribute condition:** the token did not match the pool's condition. Check that the job runs in the right GitHub environment, from a push run of `deploy-dev.yml` on `main`, and that `github_repository_id` and `github_owner_id` in the ops tfvars are the numeric IDs.
- **Production's candidate deploy fails with an image not found error:** the registry no longer holds that commit's images, usually because the run is old. Merge a new change instead of rerunning it.
- **The prod job reports no fresh station data:** the new refresh service saved nothing within five minutes, and the previous version was restored. Check the `chidock-refresh` logs for `refresh_failed`. If Divvy, the database, or the scheduler was down, rerun the failed job once it recovers. If prod is missing a schema or Terraform change, apply it and rerun.
- **API not enabled (`SERVICE_DISABLED`):** first confirm Terraform enables the API in the required resource/quota project. A newly enabled API can then take a few minutes to propagate; rerun `terraform apply`. Do not enable APIs by hand, or Terraform and the project will disagree.
- **Project ID already exists:** before anything else depends on the suffix, run `terraform apply -replace=random_id.suffix` in `terraform/bootstrap` to pick a new one.
- **Quota project errors with user credentials:** run `gcloud auth application-default set-quota-project <ops project id>`. The ops root and the environment roots’ `google.ops` provider alias use ops through `billing_project`; the environment roots' default `google` and `google-beta` providers explicitly use the environment project. Billing Budgets and Artifact Registry IAM use the ops alias. An explicit provider setting takes precedence over the ADC quota project.
- **Firebase App Check signing errors:** verification impersonates the account in `SMOKE_SERVICE_ACCOUNT`, which must be the environment's `appcheck-smoke` account. An ops account fails with `app-check/permission-denied`. Check that the environment root is applied, so the signer exists with `roles/firebaseappcheck.admin` and Token Creator for the deployer and for itself. Never add a service-account private key as a workaround.
- **`verify-env.sh` prints `FAIL config`:** an output could not be read or is invalid. Initialize the named root, confirm your login can read the state bucket, and check that the environment exports `refresh_interval_minutes` and `snapshot_stale_after_seconds`. No Google checks run until the configuration is valid.
- **`FAIL app-check-token` locally but not in a deployment:** your ADC principal cannot impersonate the environment's `appcheck-smoke` account. See Verify; do not grant it by hand or skip smoke.
- **`FAIL refresh` right after a deployment:** no fresh `snapshot_written` log has arrived. Wait one refresh interval plus two minutes and run the script again. If it persists, open `chidock-refresh` logs for `refresh_failed` and its message, and check the scheduler job's last result. `PERMISSION_DENIED` or `403` means the invoker binding or the OIDC audience (the service URL, with no path) is wrong. `404` means the scheduler target is not the service URL followed by `/`, or the internal-only ingress is wrong.
- **`Error 400` updating `Station data stale` ("does not specify a valid combination of metric and monitored resource descriptors"):** the `snapshot_written` metric has not yet counted a log from the resource type in the filter. Deploy the refresh service, wait until `verify-env.sh` passes, and rerun the apply.
