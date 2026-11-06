# ChiDock Terraform

All ChiDock Google Cloud infrastructure is declared here. A person applies it with their own Google credentials; GitHub Actions only checks formatting and validity and never applies Terraform.

## Overview

ChiDock uses three Google Cloud projects with no parent organization. Each project ID ends in the same random 4-hex-character suffix, for example `chidock-ops-4f2a`.

| Project | Holds |
| --- | --- |
| `chidock-ops-<sfx>` | Terraform state bucket, Artifact Registry images, GitHub Actions deployment identities |
| `chidock-dev-<sfx>` | Dev runtime (EP-07) |
| `chidock-prod-<sfx>` | Prod runtime (EP-07) |

Terraform roots (each has its own state under a prefix in the `chidock-tfstate-<sfx>` bucket):

| Root | State prefix | Creates |
| --- | --- | --- |
| `terraform/bootstrap` | `bootstrap` | The three projects, billing links, base APIs, and the versioned state bucket |
| `terraform/ops` | `ops` | Artifact Registry repository `chidock`, Workload Identity pools `github-dev` and `github-prod`, deployer accounts `gha-deploy-dev` and `gha-deploy-prod` |
| `terraform/envs/dev`, `terraform/envs/prod` | `envs/dev`, `envs/prod` | Runtime resources (EP-07) |

Apply order: **bootstrap → ops → envs/dev and envs/prod**. Later roots read earlier roots' outputs through remote state.

## Prerequisites

- Terraform >= 1.9: `brew install hashicorp/tap/terraform`
- Google Cloud CLI: `brew install --cask google-cloud-sdk`
- GitHub CLI: `brew install gh`
- A Google account that can create projects and link them to a billing account, and its billing account ID (`gcloud billing accounts list`).
- The numeric GitHub repository and owner IDs (see Ops below). Names alone are not enough because GitHub names can be reused; every GitHub user shares the same OIDC issuer.

Credential-free checks, safe to run anywhere:

```sh
terraform fmt -check -recursive terraform
for d in terraform/bootstrap terraform/ops; do
  terraform -chdir=$d init -backend=false -input=false && terraform -chdir=$d validate && terraform -chdir=$d test
done
```

`terraform test` uses mocked Google providers and a fake bootstrap state, so it creates nothing.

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

One apply creates the image registry and both deployment identities. There is no GitHub credential secret, no service-account key, and no external app installation.

```sh
# 2. Read GitHub IDs (requires the person's GitHub CLI login)
gh auth login
gh api repos/jacob-rubin/chidock --jq '{repository_id: (.id | tostring), owner_id: (.owner.id | tostring)}'

# 3. Ops: set state_bucket, github_repository_id, and github_owner_id in the ignored tfvars
cd ../ops
cp terraform.tfvars.example terraform.tfvars
terraform init -backend-config="bucket=$BUCKET"
terraform apply
terraform output artifact_registry_repo
terraform output workload_identity_providers
terraform output deployer_service_accounts
# Copy these outputs into repository variables as described above.
# EP-07 / EP-08 supply project IDs and Firebase app IDs before the first deploy.
```

What ops trusts:

| Pool | Accepts tokens only when | Can impersonate |
| --- | --- | --- |
| `github-dev` | repository and owner IDs match, event is `push`, ref is `refs/heads/main`, workflow is `jacob-rubin/chidock/.github/workflows/deploy-dev.yml@refs/heads/main` | `gha-deploy-dev` only |
| `github-prod` | repository and owner IDs match, event is `push`, ref matches `refs/tags/vMAJOR.MINOR.PATCH`, workflow is `jacob-rubin/chidock/.github/workflows/promote-prod.yml@<that tag ref>` | `gha-deploy-prod` only |

Pull requests, other branches, other workflow files, and other repositories are rejected even if they request an OIDC token. The prod workflow also enforces the exact `vX.Y.Z` tag format before authenticating.

Ops permissions: `gha-deploy-dev` can write images and `gha-deploy-prod` can only read them, both on the `chidock` repository only. Each deployer can create tokens as itself (for App Check token signing) and as nothing else. Neither deployer has owner or editor roles or access to Terraform state. Their environment-project permissions are granted by EP-07.

## GitHub Actions configuration

Set these under **Settings → Secrets and variables → Actions → Variables** as repository variables. No GitHub environment or approval gate is needed.

| Repository variable | Source |
| --- | --- |
| `GCP_REGION` | `terraform -chdir=terraform/bootstrap output -raw region` |
| `AR_REPO` | `terraform -chdir=terraform/ops output -raw artifact_registry_repo` |
| `GCP_DEV_WIF_PROVIDER` | `workload_identity_providers["dev"]` from ops |
| `GCP_PROD_WIF_PROVIDER` | `workload_identity_providers["prod"]` from ops |
| `GCP_DEV_DEPLOYER_SA` | `deployer_service_accounts["dev"]` from ops |
| `GCP_PROD_DEPLOYER_SA` | `deployer_service_accounts["prod"]` from ops |

The provider values are full resource names such as `projects/123456789012/locations/global/workloadIdentityPools/github-dev/providers/github`. EP-07 adds `GCP_DEV_PROJECT_ID`, `GCP_PROD_PROJECT_ID`, `FIREBASE_DEV_IOS_APP_ID`, and `FIREBASE_PROD_IOS_APP_ID` after it creates those resources.

## Environments

Both roots use `terraform/modules/environment`. Each creates a Firestore database and snapshot TTL/index policies, the API service, refresh job, paused scheduler, three runtime identities, an empty Apple Maps secret, Firebase iOS registration, monitoring alerts, and a monthly $25 budget.

| Setting | dev | prod |
| --- | --- | --- |
| API maximum instances | 2 | 5 |
| Firestore deletion protection | Disabled (`DELETE` on teardown) | Enabled (`ABANDON` on teardown) |
| Cloud Run deletion protection | Disabled | Enabled |
| Initial maps provider | `fake` | `fake` |
| Initial scheduler state | Paused | Paused |
| Refresh interval | 5 minutes (`*/5 * * * *`) | 1 minute (`*/1 * * * *`) |
| Snapshot absence alert | 15 minutes | 5 minutes |
| Refresh failure-count window | 20 minutes | 5 minutes |

The default `google` and `google-beta` providers use each environment as their quota project, matching where Firestore, Cloud Run, Scheduler, Secret Manager, Monitoring, Logging, and Firebase are enabled. A separate `google.ops` provider alias uses ops for Billing Budgets and Artifact Registry IAM, whose APIs are enabled in ops.

### Human steps

Run these commands from the repository root after bootstrap and ops have been applied. Use your own Google credentials and keep the edited `terraform.tfvars` files local; they are ignored by Git. Both environment backends declare the existing bucket `chidock-tfstate-ef32`, with separate `envs/dev` and `envs/prod` prefixes. Set each environment’s `state_bucket` input to the same bucket for its remote-state reads; the examples already contain this value. The local bootstrap and ops directories do not need initialization to run the environments, but their previously applied state must still exist in GCS.

```sh
cp -n terraform/envs/dev/terraform.tfvars.example terraform/envs/dev/terraform.tfvars
cp -n terraform/envs/prod/terraform.tfvars.example terraform/envs/prod/terraform.tfvars
# Edit both terraform.tfvars files: billing_account_id and alert_email.
# Keep state_bucket="chidock-tfstate-ef32" to match backend.tf.
# Leave refresh_schedule_enabled=false and maps_provider="fake".

./terraform-apply.sh
```

With no arguments, the wrapper checks that both input files exist, then runs plain `terraform init` and `terraform apply -auto-approve` for dev followed by prod. Terraform reads the bucket from each environment’s `backend.tf`; the wrapper never calls the bootstrap root. Both applies proceed without interactive confirmation. A failed dev apply stops the script before prod. Initialization errors also stop execution. Authentication and input-file preparation remain manual; bootstrap and ops keep their separate setup steps above. Terraform prints each environment’s outputs after a successful apply.

To target only one environment:

```sh
./terraform-apply.sh dev
./terraform-apply.sh prod
```

Copy the outputs into **Settings → Secrets and variables → Actions → Variables**, alongside the common region/registry and per-environment provider/deployer variables listed above:

| Repository variable | Source |
| --- | --- |
| `GCP_DEV_PROJECT_ID` | `terraform -chdir=terraform/envs/dev output -raw project_id` |
| `GCP_PROD_PROJECT_ID` | `terraform -chdir=terraform/envs/prod output -raw project_id` |
| `FIREBASE_DEV_IOS_APP_ID` | `terraform -chdir=terraform/envs/dev output -raw firebase_ios_app_id` |
| `FIREBASE_PROD_IOS_APP_ID` | `terraform -chdir=terraform/envs/prod output -raw firebase_ios_app_id` |

No ops input or follow-up ops apply is needed after creating the Firebase apps. Each root exports `refresh_interval_minutes` and `snapshot_stale_after_seconds` for EP-08’s cadence-aware rollout checks, plus `api_service_account`, `refresh_service_account`, `scheduler_job_name`, and `apple_maps_secret_id` for rollout and future Maps setup.

Keep `refresh_schedule_enabled = false` until EP-08 deploys real images, verifies authenticated smoke checks and a successful refresh, and confirms that Terraform reports no drift after deployment. The initial images are Google placeholders. Deployment-triggered refreshes still run immediately. The scheduler keeps the compatibility name `station-refresh-every-minute` in both environments; its cron expression determines the actual cadence. Terraform ignores image, client, and client-version changes so GitHub Actions can deploy images independently. The API always sets `APP_CHECK_ENFORCED=true`; its public invocation permission lets mobile clients reach App Check authentication, and `/healthz` stays unauthenticated.

Cloud Run platform request logs for `chidock-api` are excluded because their request URLs can contain sensitive query parameters. Application logs remain enabled and use sanitized route patterns. Apply Terraform after merging the final PR so this exclusion exists before real API traffic.

The Apple Maps secret initially has no version. With `maps_provider="fake"`, the API does not read it. EP-09 covers adding key material and changing `maps_provider`, `apple_maps_team_id`, and `apple_maps_key_id`. Never put the private key in Terraform variables or state.

The refresh-failure alert fires for more than two failed executions within 20 minutes in dev or 5 minutes in prod. The stale-data alert watches for 15 minutes without a `snapshot_written` event in dev or 5 minutes in prod; it requires prior metric data, so an environment that has never refreshed stays quiet. Both alerts and the budget use the configured email channel; budget alerts also retain the default billing recipients. Budgets send notifications and do not stop spending.

Slower scheduled dev refreshes reduce job executions, snapshot writes, history storage, and TTL deletions. Before retries or deployment runs, dev produces 576 document writes and 288 history copies per day; prod produces 2,880 writes and 1,440 history copies. API-driven Firestore reads are unaffected. The reusable module supports intervals of 1, 5, or 10 minutes and validates that stale/failure windows accommodate the selected interval; the environment roots fix the values shown above.

### Credential-free validation

From the repository root, with Terraform and Python 3 installed:

```sh
terraform fmt -check -recursive terraform
for ROOT in terraform/modules/environment terraform/envs/dev terraform/envs/prod; do
  terraform -chdir="$ROOT" init -backend=false -input=false
  terraform -chdir="$ROOT" validate
done
terraform -chdir=terraform/modules/environment test
python3 terraform/envs/tests/test_roots.py
bash scripts/ci/test-terraform-apply.sh
```

Module tests use mocked Google providers. The Python checks verify backend bucket/prefix declarations and provider quota-project settings, then run both roots’ mocked Terraform scenarios to inspect the resulting resources, output forwarding, project/deployer selection, limits, protections, and option propagation. Bootstrap and ops state is replaced with fixtures, so these checks use no cloud credentials and create no resources. The wrapper’s CI test uses a temporary fixture repository and a fake Terraform executable to check routing, automatic approval arguments, and failure handling.

### Recovery and teardown

Reapplying is safe after a partial apply. Newly enabled APIs and service agents can take one or two minutes to propagate; wait and rerun the same apply if Google reports an API or service-agent error. Do not enable resources outside Terraform to work around propagation.

Dev’s Firestore `DELETE` policy is for full teardown; a deleted database name cannot be reused immediately. Prod enables Firestore and Cloud Run deletion protection. A deliberate configuration change and apply must disable protection before removal; Firestore’s protected policy abandons the database instead of deleting it from Google Cloud. Record live apply results and post-deployment drift checks in EP-08.

## Troubleshooting

Never paste or log raw OIDC tokens, access tokens, or credential files while debugging.

- **`unauthorized_client` or "attribute condition" errors in a workflow:** the token's claims did not satisfy the provider condition. Check that the run was a `push` (not a pull request or manual dispatch), the ref is `refs/heads/main` for dev or a `v*` tag for prod, and the workflow file is exactly `deploy-dev.yml` or `promote-prod.yml`. A renamed workflow or a reusable deploy workflow changes `workflow_ref` and is rejected.
- **Wrong numeric IDs:** rerun the `gh api` command, update `github_repository_id` and `github_owner_id` in `terraform/ops/terraform.tfvars`, and apply ops again. A transferred or recreated repository gets a new ID.
- **Audience errors:** the providers use Google's default audience. The workflow must pass the full provider resource name (`GCP_*_WIF_PROVIDER`) to `google-github-actions/auth` and must not set a custom audience.
- **`iam.serviceAccounts.getAccessToken` permission denied:** the pool is bound to the wrong deployer, or the workflow uses the other environment's provider or service account. Dev must pair `GCP_DEV_WIF_PROVIDER` with `GCP_DEV_DEPLOYER_SA`, and prod likewise.
- **Fails right after an apply:** IAM changes can take several minutes to propagate. Wait, then rerun the workflow.
- **API not enabled (`SERVICE_DISABLED`):** first confirm Terraform enables the API in the required resource/quota project. A newly enabled API can then take a few minutes to propagate; rerun `terraform apply`. Do not enable APIs by hand, or Terraform and the project will disagree.
- **Project ID already exists:** before anything else depends on the suffix, run `terraform apply -replace=random_id.suffix` in `terraform/bootstrap` to pick a new one.
- **Quota project errors with user credentials:** run `gcloud auth application-default set-quota-project <ops project id>`. The ops root and the environment roots’ `google.ops` provider alias use ops through `billing_project`; their default `google` and `google-beta` providers explicitly use the environment project. Billing Budgets and Artifact Registry IAM use the ops alias. An explicit provider setting takes precedence over the ADC quota project. For environment-resource `SERVICE_DISABLED` errors, check that the default provider’s quota project is the environment where the API is enabled; for Billing Budgets or Artifact Registry errors, check the ops alias; retrying does not enable an API missing from the configured quota project.
- **Firebase App Check signing errors:** the smoke test signs as the deployer named in `SMOKE_SERVICE_ACCOUNT`. Check that it names the same deployer the workflow authenticated as and that its self Token Creator binding exists. Never add a service-account private key as a workaround.
- **Stopping federated deployments:** set `disabled = true` on the affected `google_iam_workload_identity_pool_provider` in `terraform/ops/main.tf` and apply ops. Tokens already issued stay valid until they expire; images and running services are unaffected. Remove the setting and apply again once trust or IAM is fixed.
