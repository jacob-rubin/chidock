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

Filled in by EP-07 (`terraform/envs/dev` and `terraform/envs/prod`).

## Troubleshooting

Never paste or log raw OIDC tokens, access tokens, or credential files while debugging.

- **`unauthorized_client` or "attribute condition" errors in a workflow:** the token's claims did not satisfy the provider condition. Check that the run was a `push` (not a pull request or manual dispatch), the ref is `refs/heads/main` for dev or a `v*` tag for prod, and the workflow file is exactly `deploy-dev.yml` or `promote-prod.yml`. A renamed workflow or a reusable deploy workflow changes `workflow_ref` and is rejected.
- **Wrong numeric IDs:** rerun the `gh api` command, update `github_repository_id` and `github_owner_id` in `terraform/ops/terraform.tfvars`, and apply ops again. A transferred or recreated repository gets a new ID.
- **Audience errors:** the providers use Google's default audience. The workflow must pass the full provider resource name (`GCP_*_WIF_PROVIDER`) to `google-github-actions/auth` and must not set a custom audience.
- **`iam.serviceAccounts.getAccessToken` permission denied:** the pool is bound to the wrong deployer, or the workflow uses the other environment's provider or service account. Dev must pair `GCP_DEV_WIF_PROVIDER` with `GCP_DEV_DEPLOYER_SA`, and prod likewise.
- **Fails right after an apply:** IAM changes can take several minutes to propagate. Wait, then rerun the workflow.
- **API not enabled (`SERVICE_DISABLED`):** a newly enabled API can take a few minutes. Rerun `terraform apply`; do not enable APIs by hand, or Terraform and the project will disagree.
- **Project ID already exists:** before anything else depends on the suffix, run `terraform apply -replace=random_id.suffix` in `terraform/bootstrap` to pick a new one.
- **Quota project errors with user credentials:** run `gcloud auth application-default set-quota-project <ops project id>`. The ops and environment roots also bill API calls to the ops project through `billing_project`.
- **Firebase App Check signing errors:** the smoke test signs as the deployer named in `SMOKE_SERVICE_ACCOUNT`. Check that it names the same deployer the workflow authenticated as and that its self Token Creator binding exists. Never add a service-account private key as a workaround.
- **Stopping federated deployments:** set `disabled = true` on the affected `google_iam_workload_identity_pool_provider` in `terraform/ops/main.tf` and apply ops. Tokens already issued stay valid until they expire; images and running services are unaffected. Remove the setting and apply again once trust or IAM is fixed.
