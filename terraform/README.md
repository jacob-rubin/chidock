# ChiDock Terraform

All ChiDock Google Cloud infrastructure is declared here, including the GitHub Actions deployer identities and, until EP-15 Milestone 2 removes them, the Cloud Build triggers and Cloud Deploy pipeline. A person applies it with their own Google credentials. GitHub Actions checks formatting and validity on pull requests and deploys images by digest, but never reads or applies Terraform; Cloud Build never does either.

## Overview

ChiDock uses three Google Cloud projects with no parent organization. Each project ID ends in the same random 4-hex-character suffix, for example `chidock-ops-4f2a`.

| Project | Holds |
| --- | --- |
| `chidock-ops-<sfx>` | Terraform state bucket, Artifact Registry images, the GitHub Actions Workload Identity pools and deployer accounts, Cloud Build triggers, the Cloud Deploy pipeline, and the deployment identities |
| `chidock-dev-<sfx>` | Dev runtime (EP-07) |
| `chidock-prod-<sfx>` | Prod runtime (EP-07) |

Terraform roots (each has its own state under a prefix in the `chidock-tfstate-<sfx>` bucket):

| Root | State prefix | Creates |
| --- | --- | --- |
| `terraform/bootstrap` | `bootstrap` | The three projects, billing links, base APIs, and the versioned state bucket |
| `terraform/ops` | `ops` | Artifact Registry repository `chidock`; GitHub Actions deployers `github-deploy-dev` and `github-deploy-prod` with Workload Identity pools `gh-deploy-dev` and `gh-deploy-prod` (EP-15); the `chidock-github` Cloud Build connection and repository link, build accounts `cloudbuild-release` and `cloudbuild-promote`, execution accounts `clouddeploy-dev` and `clouddeploy-prod`, and delivery: the Cloud Deploy pipeline, Cloud Build triggers, and the source and artifact buckets (EP-13) |
| `terraform/dev`, `terraform/prod` | `envs/dev`, `envs/prod` | Runtime resources (EP-07), the deployer's and the execution account's environment grants, and the environment's Cloud Deploy target in ops |

Apply order: **bootstrap → ops → dev and prod**. `./terraform-apply.sh` applies ops, dev, and prod in that order. Bootstrap is the record of how the projects and the state bucket were first created; no other root reads its state. Ops, dev, and prod name their project IDs, project numbers, and region directly in a `locals` block. Dev and prod read ops outputs through remote state; ops reads no other root's state. The dev and prod roots keep their original `envs/dev` and `envs/prod` state prefixes.

### Layout

Each root is a short composition of small modules, one per Google Cloud resource type. Every module has its own mocked tests under `tests/`.

```text
terraform/
  bootstrap/               root: projects, billing links, base APIs, state bucket
  ops/                     root: APIs, Artifact Registry, GitHub Actions deployers and Workload Identity
                           pools, GitHub connection, build and deploy identities, Cloud Deploy pipeline,
                           Cloud Build triggers, release buckets
  dev/  prod/              roots: one call to modules/environment each, including the Cloud Deploy target
  tests/                   root-wiring and state-move checks, shared fixtures
  scripts/                 verify-env.sh and its test
  modules/
    environment/           composes the per-type modules below for one environment
    apis/  service-accounts/  iam/
    secrets/  firestore/  firebase/  cloud-run/  scheduler/  monitoring/  budget/
    artifact-registry/  storage/  cloud-deploy/pipeline/  cloud-deploy/target/
    cloud-build/connection/  cloud-build/triggers/  workload-identity/
```

A module owns the IAM on resources it creates, such as a secret's accessors or a bucket's members. Grants on projects, service accounts, and repositories created elsewhere go through `modules/iam`. `moved` blocks in `modules/environment/moved.tf` carry the already-applied environment resources into their modules; `python3 terraform/tests/test_state_moves.py` proves, with mocked providers, that each of them plans as a no-op move. Ops has already been applied after the split, so it needs none.


## Prerequisites

- Terraform >= 1.11 for environment roots and write-only Apple key uploads (bootstrap and ops require >= 1.9): `brew install hashicorp/tap/terraform`
- Google Cloud CLI: `brew install --cask google-cloud-sdk`
- GitHub CLI: `brew install gh`
- A Google account that can create projects and link them to a billing account, and its billing account ID (`gcloud billing accounts list`).
- Admin access to `jacob-rubin/chidock` to create GitHub environments and Actions variables, and, until EP-15 Milestone 2, to install the Cloud Build GitHub App and hold a classic GitHub personal access token for Cloud Build (see Ops below).

Credential-free checks, safe to run anywhere:

```sh
terraform fmt -check -recursive terraform
for d in terraform/bootstrap terraform/ops; do
  terraform -chdir=$d init -backend=false -input=false && terraform -chdir=$d validate && terraform -chdir=$d test
done
```

`terraform test` uses mocked Google providers and fake upstream state, so it creates nothing.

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

Ops holds the image registry, the two GitHub Actions deployers and their Workload Identity pools, the Cloud Build GitHub connection and its token secret, and the four Cloud Build and Cloud Deploy identities. There is no service-account key in Terraform, and the GitHub token never reaches Terraform plan or state.

**Prepare GitHub once.** Terraform creates the connection and the pools, but three steps happen in GitHub:

1. Install the [Cloud Build GitHub App](https://github.com/apps/google-cloud-build) on your account with access to `jacob-rubin/chidock` only. The number at the end of the installation's settings URL, `github.com/settings/installations/<id>`, is `github_app_installation_id`.
2. Create a classic personal access token with the `repo` and `read:user` scopes (Cloud Build does not accept fine-grained tokens) and save it alone in `secrets/github-cloud-build-token.txt` at the repository root. Git ignores `/secrets/`.
3. Read the numeric repository and owner IDs with `gh api repos/jacob-rubin/chidock --jq '.id, .owner.id'` and set them as `github_repository_id` and `github_owner_id`. The federation conditions match these IDs because a deleted repository's or account's name can be reused by someone else.

```sh
# Ops: set github_repository_id, github_owner_id, github_app_installation_id, and github_token_file
cd terraform/ops
cp terraform.tfvars.example terraform.tfvars
terraform init   # backend.tf names chidock-tfstate-ef32
terraform apply
```

Terraform uploads the file into the `cloud-build-github-token` secret through a write-only argument, lets only Cloud Build's service agent read it, and creates the `chidock-github` connection and the repository link. The token belongs to your GitHub user. If it expires or is revoked, builds stop reading the repository until you put a new token in the file and apply ops again; Terraform then creates a new secret version and points the connection at it. Keep the file for future applies, never put the token itself in tfvars, and leave Terraform debug logging off.

| Identity | Can do |
| --- | --- |
| `github-deploy-dev` | Runs the `deploy-dev` job of `deploy-dev.yml` on `main` in the `development` GitHub environment: pushes images to `chidock` and tags them `verified-<sha>` after dev passes, is Cloud Run developer in dev, acts as the dev API and refresh accounts, mints App Check tokens as dev `appcheck-smoke`, and reads dev Firestore for the e2e suite |
| `github-deploy-prod` | Runs the `deploy-prod` job of `promote-prod.yml` for `vX.Y.Z` tags in the `production` GitHub environment: only reads images, and has the same prod grants without any Firestore access |
| `cloudbuild-release` | Runs `chidock-main` builds: pushes images to `chidock`, writes build logs, reads Cloud Deploy in ops, creates releases on the `chidock` pipeline, uploads release source, and acts as both execution accounts so release creation can render every target |
| `cloudbuild-promote` | Runs `chidock-prod-tag` builds: reads images, writes build logs, reads Cloud Deploy in ops, promotes on the `chidock` pipeline, and acts only as `clouddeploy-prod` |
| `clouddeploy-dev` | Runs dev render, predeploy, deploy, and verify jobs: Cloud Run developer in dev, acts as the dev API and refresh accounts, mints App Check tokens as dev `appcheck-smoke`, and reads dev Firestore for the e2e suite |
| `clouddeploy-prod` | The same for prod, without any Firestore access because prod runs no e2e suite |

Each GitHub deployer is bound only to its own pool, `gh-deploy-dev` or `gh-deploy-prod`, through `roles/iam.workloadIdentityUser` on `principalSet://.../attribute.repository_id/<github_repository_id>`. Each pool has one provider, `github`, whose condition accepts only `push` tokens from this repository and owner, from its own workflow file and ref, in its own GitHub environment (see `terraform/ops/deployers.tf`). Separate pools mean a dev token can never match the prod binding. Cloud Build's service agent can mint tokens only for the two build accounts and read only the connection's secret. Cloud Deploy's service agent can act only as the two execution accounts. No deployment identity has owner or editor roles, Terraform state access, or an exported key. The deployers' and execution accounts' environment-project grants live in `terraform/modules/environment`; registry, bucket, and pipeline grants live in `terraform/ops`.

Artifact Registry keeps mutable tags with three cleanup policies: untagged versions older than 14 days are deleted, the 20 most recent versions of each image are always kept, and other tagged versions older than 30 days are deleted. A serving Cloud Run revision keeps running after its image is deleted, but a deleted image cannot be promoted or redeployed.

### Delivery

Ops also defines delivery, all in ops and `us-central1`:

- the `chidock` Cloud Deploy pipeline with stages `chidock-dev` then `chidock-prod`. Each stage runs the `update-refresh-job` predeploy action, deploys the `chidock-api` service, and runs verification;
- `chidock-deploy-source-<ops>` for release source uploads and `chidock-deploy-artifacts-<ops>` for Cloud Deploy job artifacts;
- the Cloud Build triggers `chidock-main` (branch `^main$`, runs `deploy/cloudbuild/release.yaml`) and `chidock-prod-tag` (tag `^v[0-9]+[.][0-9]+[.][0-9]+$`, runs `deploy/cloudbuild/promote.yaml`). Terraform sets each trigger's account, ref filter, and substitutions; the steps live in the build file in the pushed commit, and an ops output precondition fails the plan if a build file reads a substitution its trigger does not define, or the reverse.

Each new release uploads `deploy/release/skaffold.yaml` and `deploy/release/api-service.yaml` from its commit. Ops reads both files only to check them against the targets' deploy parameters. The old `chidock-deploy-config-<ops>` bucket is forgotten by a `removed` block; delete it once with `gcloud storage rm --recursive --all-versions gs://chidock-deploy-config-<ops>` after that apply, then drop the block.

The two targets live in ops beside the pipeline, but the dev and prod roots create them, because their deploy parameters come from each environment's `cloud_deploy_parameters` output (for example the Firebase app ID and the Apple Maps secret version). Ops reads no environment state, so it can apply first, and each target picks up new parameters in the same apply that changes them. Ops tells each environment its target name, the artifact bucket, and the parameter keys the release configuration requires; an environment plan fails if its parameters miss a required key or set the release-only `REFRESH_JOB_IMAGE`. Each target has one explicit execution configuration for `RENDER`, `PREDEPLOY`, `DEPLOY`, and `VERIFY`, using that environment's execution account. The pipeline can exist before its targets; releases can be created only after dev and prod have applied.

Both triggers are always enabled; Terraform sets `disabled = false`, so an ops apply also re-enables a trigger someone turned off in the console.

A push to `main` builds any missing image for that commit with Google Buildpacks, creates release `chidock-<full-sha>` with image aliases `api` and `verify` (both the API digest) and release parameter `REFRESH_JOB_IMAGE` (the refresh-job digest), and waits for the dev rollout. Dev verification executes `station-refresh`, runs the authenticated smoke checks, and then runs the EP-12 e2e suite. A `vX.Y.Z` tag promotes that same release to prod only when its newest dev rollout succeeded; prod verification runs refresh and smoke only. Rerunning a build reuses the release and its images and creates a new rollout.

Changing the config objects affects only releases created afterwards; each release keeps the configuration it was created with.

## Environments

Both roots use `terraform/modules/environment`. Each creates a Firestore database and snapshot TTL/index policies, the API service, refresh job, refresh scheduler, three runtime identities, the `appcheck-smoke` App Check signer, an Apple Maps secret and its key version, Firebase iOS registration, monitoring alerts, and a monthly $25 budget.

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

Run these commands from the repository root after preparing `terraform/ops/terraform.tfvars` as described under Ops; the wrapper applies ops first. Use your own Google credentials and keep the edited `terraform.tfvars` files local; they are ignored by Git. Both environment backends declare the existing bucket `chidock-tfstate-ef32`, with separate `envs/dev` and `envs/prod` prefixes. Each root reads other roots' state from the same bucket through a `state_bucket` local in its `main.tf`; if the bucket ever changes, update that local and `backend.tf` together in every root. The local ops directory does not need initialization to run the environments, but its applied state must exist in GCS.

```sh
cp -n terraform/dev/terraform.tfvars.example terraform/dev/terraform.tfvars
cp -n terraform/prod/terraform.tfvars.example terraform/prod/terraform.tfvars
# Edit both terraform.tfvars files: billing_account_id, alert_email, and the required apple_maps_private_key_file.
# Leave maps_provider="fake" until the Apple Maps runbook.

./terraform-apply.sh
```

With no arguments, the wrapper checks that the ops, dev, and prod input files all exist, then runs plain `terraform init` and `terraform apply -auto-approve` for ops, then dev, then prod. Ops goes first because both environments read its outputs. Terraform reads the bucket from each root's `backend.tf`; the wrapper never calls the bootstrap root. Every apply proceeds without interactive confirmation, so use it for routine applies, not for the cutover plans you need to review first. A failed init or apply stops the script before the next root. Authentication and input-file preparation remain manual. Terraform prints each root's outputs after a successful apply.

To apply only one root (a single environment does not need the ops input file):

```sh
./terraform-apply.sh ops
./terraform-apply.sh dev
./terraform-apply.sh prod
```

No ops input or follow-up ops apply is needed after creating the Firebase apps; each environment sets the new values on its own Cloud Deploy target. Each root exports `cloud_deploy_parameters`, `cloud_deploy_target_name`, and `region`, `refresh_interval_minutes` and `snapshot_stale_after_seconds` for EP-08’s cadence-aware rollout checks, plus `api_service_account`, `refresh_service_account`, `scheduler_job_name`, and `apple_maps_secret_id` for rollout and future Maps setup.

The refresh scheduler always runs. Until an environment's first Cloud Deploy rollout, its job runs Google's placeholder image, which writes no snapshot, so the stale-data alert can fire until that rollout. Deployment-triggered refreshes still run immediately. The scheduler keeps the compatibility name `station-refresh-every-minute` in both environments; its cron expression determines the actual cadence. Terraform ignores image, client, and client-version changes so Cloud Deploy can change images independently; every other service setting comes from the same Terraform values through deploy parameters, so a rollout leaves no drift. The API always sets `APP_CHECK_ENFORCED=true`; its public invocation permission lets mobile clients reach App Check authentication, and `/health` stays unauthenticated.

Cloud Run platform request logs for `chidock-api` are excluded because their request URLs can contain sensitive query parameters. Application logs remain enabled and use sanitized route patterns. Apply Terraform after merging the final PR so this exclusion exists before real API traffic.

Each environment manages one Apple Maps secret version through Terraform, even while `maps_provider="fake"` (the fake API does not read the key). Set the required `apple_maps_private_key_file` to a local file path, for example `../../secrets/AuthKey_YOURKEYID.p8`, relative to the environment root, in the ignored environment tfvars. The module reads the file directly into `secret_data_wo`, keeping the payload out of Terraform plan/state. A SHA-256 fingerprint in a singleton built-in `terraform_data` resource detects changed contents automatically and triggers secret-version replacement; no count or rotation counter is required. The API revision always references the immutable managed version, keeping its Key ID and private key paired during rotation. Old versions are retained for rollback. The secret, its version, and its accessor live in `terraform/modules/secrets`. Follow the [Apple Maps runbook](../docs/runbooks/apple-maps.md) for the human apply, dev-before-prod verification, rotation, and recovery. Store only the file path in tfvars, never the private-key contents. Keep the file available for future Terraform operations and leave Terraform/provider debug logging disabled.

The refresh-failure alert fires for more than two failed executions within 20 minutes in dev or 5 minutes in prod. The stale-data alert watches for 15 minutes without a `snapshot_written` event in dev or 5 minutes in prod; it requires prior metric data, so an environment that has never refreshed stays quiet. Both alerts and the budget use the configured email channel; budget alerts also retain the default billing recipients. Budgets send notifications and do not stop spending.

Slower scheduled dev refreshes reduce job executions, snapshot writes, history storage, and TTL deletions. Before retries or deployment runs, dev produces 576 document writes and 288 history copies per day; prod produces 2,880 writes and 1,440 history copies. API-driven Firestore reads are unaffected. The reusable module supports intervals of 1, 5, or 10 minutes and validates that stale/failure windows accommodate the selected interval; the environment roots fix the values shown above.

### Credential-free validation

From the repository root, with Terraform, Python 3, and optionally Skaffold installed:

```sh
terraform fmt -check -recursive terraform
sh scripts/ci/terraform-check.sh   # init -backend=false and validate every root
for ROOT in $(find terraform -name '*.tftest.hcl' -not -path '*/.terraform/*' | xargs -n1 dirname | xargs -n1 dirname | sort -u); do
  terraform -chdir="$ROOT" init -backend=false -input=false >/dev/null && terraform -chdir="$ROOT" test
done
python3 terraform/tests/test_roots.py
python3 terraform/tests/test_state_moves.py
python3 terraform/ops/tests/test_release_config.py   # checks deploy/cloudbuild pins; runs skaffold diagnose and render when installed
bash scripts/ci/test-terraform-apply.sh
```

Module and root tests use mocked Google providers. Each per-type module tests its own resources; `modules/environment` and the roots test their wiring through module outputs. The root Python checks verify backend bucket and prefix declarations and provider quota-project settings, then run both environment roots’ mocked scenarios and inspect the full nested state. The state-move check applies the configuration at the pre-split commit and plans the current one against the same mocked state, so a missing or wrong `moved` block fails before anyone plans against real state. Upstream state is replaced with fixtures, so these checks use no cloud credentials and create no resources. The wrapper’s CI test uses a temporary fixture repository and a fake Terraform executable to check routing, automatic approval arguments, and failure handling.

### Recovery and teardown

Reapplying is safe after a partial apply. Newly enabled APIs and service agents can take one or two minutes to propagate; wait and rerun the same apply if Google reports an API or service-agent error. Do not enable resources outside Terraform to work around propagation.

Dev’s Firestore `DELETE` policy is for full teardown; a deleted database name cannot be reused immediately. Prod enables Firestore and Cloud Run deletion protection. A deliberate configuration change and apply must disable protection before removal; Firestore’s protected policy abandons the database instead of deleting it from Google Cloud. Record live apply results and post-deployment drift checks in EP-13.

## GitHub Actions delivery

EP-15 moves image builds, dev deployment, dev verification, and prod promotion to GitHub Actions. Milestone 1 adds this path beside Cloud Build and Cloud Deploy; Milestone 2 removes those after one prod deployment succeeds here. Terraform stays manually applied and owns every Cloud Run setting except images and traffic.

| Workflow | Runs on | What it does |
| --- | --- | --- |
| `deploy-dev.yml` (`deploy-dev`) | push to `main` | Reruns the `pr-checks` jobs from `ci.yml`, then the `deploy-dev` job in the `development` environment: installs `pack` 0.40.10 with the official `setup-pack` action, signs in as `github-deploy-dev`, builds both images from the repository root with `pack build --publish` (the root `project.toml` limits what enters them) straight to their commit tags in Artifact Registry, deploys `chidock-api` with all traffic (dev has no users to protect), updates and runs `station-refresh`, runs smoke and the dev-only e2e suite against the service URL, and only if they pass tags both images `verified-<sha>` |
| `promote-prod.yml` (`promote-prod`) | push of a `v*` tag | One `deploy-prod` job in the `production` environment: requires a `vX.Y.Z` tag, signs in as `github-deploy-prod`, deploys the tagged commit's `api:verified-<sha>` image as a no-traffic candidate (failing before any change if dev never verified it), updates and runs `station-refresh` with `refresh-job:verified-<sha>`, smoke-tests the candidate, and moves traffic. It never builds, pushes, or runs the e2e suite |

GitHub configuration, all set by a person:

| Setting | Value |
| --- | --- |
| Environment `development` | deployments limited to branch `main` |
| Environment `production` | deployments limited to tags matching `v*` |
| Repository variables | `GCP_REGION` (`us-central1`), `AR_REPO` (ops output `artifact_registry_repo`) |
| Variables in each environment | `GCP_PROJECT_ID`, `WIF_PROVIDER`, `DEPLOYER_SA`, `FIREBASE_IOS_APP_ID`, `APPCHECK_SIGNER_SA` |

Environments on a private repository need a paid GitHub plan. The federation conditions require `assertion.environment`, so without environments neither deploy job can sign in.

### Human steps: cutover to GitHub Actions

A person runs these with their own Google and GitHub credentials; agents never do. Record the results in `docs/exec-plans/EP-15-github-actions-delivery.md`. Run every command from the repository root.

**1. Before merging Milestone 1.** Record the numeric IDs in the ignored `terraform/ops/terraform.tfvars` as `github_repository_id` and `github_owner_id`, create both environments, and delete the old config bucket. If `gh api` reports that environments are unavailable for this repository, stop and tell the agent.

```sh
gh api repos/jacob-rubin/chidock --jq '.id, .owner.id'
gh api --method PUT repos/jacob-rubin/chidock/environments/development \
  -F 'deployment_branch_policy[protected_branches]=false' -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api --method POST repos/jacob-rubin/chidock/environments/development/deployment-branch-policies -f name=main -f type=branch
gh api --method PUT repos/jacob-rubin/chidock/environments/production \
  -F 'deployment_branch_policy[protected_branches]=false' -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api --method POST repos/jacob-rubin/chidock/environments/production/deployment-branch-policies -f name='v*' -f type=tag
gcloud storage rm --recursive --all-versions gs://chidock-deploy-config-chidock-ops-ef32
```

**2. Record the current images, then disable the Cloud Build triggers.** Keep this output for rollback. Disable `chidock-main` and `chidock-prod-tag` on the Cloud Build triggers page so the merge does not also start a Cloud Deploy release; images built from this commit no longer carry the Cloud Deploy verify code.

```sh
for ROLL_ENV in dev prod; do
  ROLL_PROJECT=$(terraform -chdir=terraform/$ROLL_ENV output -raw project_id)
  gcloud run services describe chidock-api --region=us-central1 --project="$ROLL_PROJECT" --format='value(spec.template.spec.containers[0].image)'
  gcloud run jobs describe station-refresh --region=us-central1 --project="$ROLL_PROJECT" --format='value(spec.template.spec.template.spec.containers[0].image)'
done
```

**3. Merge, apply, and configure.** The `deploy-dev` run the merge starts fails at its configuration or sign-in step, before it changes anything. Review the plans: ops adds the STS API, two pools and providers, two deployer accounts, their Workload Identity and registry grants, and changes the registry cleanup policies; dev and prod add only the deployer grants. Applying ops re-enables both Cloud Build triggers, so disable them again on the triggers page before anything else merges. Then set the variables and delete the obsolete EP-05 variables, which nothing reads.

```sh
./terraform-apply.sh
gh variable set GCP_REGION --repo jacob-rubin/chidock --body us-central1
gh variable set AR_REPO --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/ops output -raw artifact_registry_repo)"
for ROLL_ENV in dev prod; do
  case "$ROLL_ENV" in dev) ROLL_GH_ENV=development ;; prod) ROLL_GH_ENV=production ;; esac
  gh variable set GCP_PROJECT_ID --env "$ROLL_GH_ENV" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/$ROLL_ENV output -raw project_id)"
  gh variable set FIREBASE_IOS_APP_ID --env "$ROLL_GH_ENV" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/$ROLL_ENV output -raw firebase_ios_app_id)"
  gh variable set APPCHECK_SIGNER_SA --env "$ROLL_GH_ENV" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/$ROLL_ENV output -raw appcheck_smoke_service_account)"
  gh variable set WIF_PROVIDER --env "$ROLL_GH_ENV" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/ops output -json workload_identity_providers | jq -r --arg env "$ROLL_ENV" '.[$env]')"
  gh variable set DEPLOYER_SA --env "$ROLL_GH_ENV" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/ops output -json deployer_service_accounts | jq -r --arg env "$ROLL_ENV" '.[$env]')"
done
for NAME in GCP_DEV_PROJECT_ID GCP_PROD_PROJECT_ID GCP_DEV_WIF_PROVIDER GCP_PROD_WIF_PROVIDER GCP_DEV_DEPLOYER_SA \
  GCP_PROD_DEPLOYER_SA FIREBASE_DEV_IOS_APP_ID FIREBASE_PROD_IOS_APP_ID GCP_DEV_APPCHECK_SIGNER_SA GCP_PROD_APPCHECK_SIGNER_SA; do
  gh variable delete "$NAME" --repo jacob-rubin/chidock
done
```

**4. Deploy dev.** Rerun the failed run and watch it. Require the two builds and pushes, the smoke `PASS` lines, and every e2e `PASS` line, and confirm both images are tagged `verified-<sha>` with the last command below. Then verify dev and require `No changes.` from its plan. If the plan shows a change only in the `chidock-api` `traffic` block, stop and send the diff; EP-15 then adds that field to the service's `ignore_changes`.

```sh
gh run list --repo jacob-rubin/chidock --workflow deploy-dev.yml --branch main --event push --limit 3
gh run rerun <dev-run-id> --repo jacob-rubin/chidock
gh run watch <dev-run-id> --repo jacob-rubin/chidock --exit-status
terraform/scripts/verify-env.sh dev
terraform -chdir=terraform/dev plan
gcloud artifacts docker images list "$(terraform -chdir=terraform/ops output -raw artifact_registry_repo)" --include-tags --filter='tags:verified-<sha>'
```

**5. Rerun dev once more.** The rerun pushes both commit tags again, which may replace their digests. It must pass every check, leave all traffic on its new revision, and move both `verified-<sha>` tags to the images it just pushed.

**6. Promote to prod.** Tag the exact commit of the successful dev run with the next unused version. Never move, delete, or re-push a release tag. Require prod's new revision and `station-refresh` to run the `verified-<sha>` images, refresh and smoke `PASS` lines, no e2e lines, and `No changes.` from every root.

```sh
git tag <next-version> <dev-verified-sha>
git push origin <next-version>
gh run list --repo jacob-rubin/chidock --workflow promote-prod.yml --limit 3
gh run watch <prod-run-id> --repo jacob-rubin/chidock --exit-status
terraform/scripts/verify-env.sh prod
for ROLL_ROOT in ops dev prod; do terraform -chdir=terraform/$ROLL_ROOT plan; done
```

**7. Prove the federation rejects other refs.** On a throwaway branch, add a temporary workflow with one job per environment (`environment: development` and `environment: production`, `permissions: id-token: write`) whose only step is `google-github-actions/auth@v3.0.0` with that environment's `WIF_PROVIDER`, `DEPLOYER_SA`, and `token_format: access_token`. Both jobs must fail to get a token. Delete the branch afterwards.

**What to send back for EP-15:** run IDs, the commit SHA, both digests, the `PASS` lines, the rerun result, the probe failures with tokens removed, `verify-env.sh` output, and every `No changes.` confirmation. Remove tokens and URLs with query strings first.


## Cutover to Cloud Build and Cloud Deploy

EP-15's GitHub Actions delivery above supersedes this cutover; it stays here until Milestone 2 removes Cloud Build and Cloud Deploy. Do not rerun it, and skip its step 6: `GCP_REGION` and `AR_REPO` are read again.

These are **human steps**. They use the owner's Google and GitHub credentials, so coding agents never run them; agents prepare this runbook and record the results in `docs/exec-plans/EP-13-cloud-build-deploy.md`. Run every command from the repository root. Every Terraform step is safe to repeat.

**1. Before merging EP-13.** Prepare GitHub as described under Ops (install the Cloud Build GitHub App and save a classic token file), set `github_app_installation_id` and `github_token_file` in `terraform/ops/terraform.tfvars`, and remove the obsolete `github_repository_id` and `github_owner_id` lines there. Record the current images for a first-release rollback:

```sh
for ROLL_ENV in dev prod; do
  ROLL_PROJECT=$(terraform -chdir=terraform/$ROLL_ENV output -raw project_id)
  gcloud run services describe chidock-api --region=us-central1 --project="$ROLL_PROJECT" --format='value(spec.template.spec.containers[0].image)'
  gcloud run jobs describe station-refresh --region=us-central1 --project="$ROLL_PROJECT" --format='value(spec.template.spec.template.spec.containers[0].image)'
done
```

**2. After merging, apply in order.** The old deployment workflows are already gone from `main`. The triggers are enabled as soon as ops applies, but no build starts until the next push or a manual run, and dev and prod create their targets in the same `./terraform-apply.sh` run. The dev and prod roots moved folders, so initialize each once; their backends and state prefixes are unchanged. Review every plan first. Ops should only add the delivery resources (three buckets, two configuration objects, their bucket grants, the pipeline, two releaser grants, and two enabled triggers). Dev and prod should list existing resources as moved into modules, add their Cloud Deploy target, and destroy nothing except the retired deployer grants.

```sh
for ROLL_ROOT in ops dev prod; do
  terraform -chdir=terraform/$ROLL_ROOT init
  terraform -chdir=terraform/$ROLL_ROOT plan
done
./terraform-apply.sh
```

Applying ops removes the Workload Identity pools and the `gha-deploy-*` accounts, if an earlier ops apply has not already.

**3. Deploy dev.** The merge commit was pushed before the triggers existed, so start the first build by hand:

```sh
ROLL_OPS=chidock-ops-ef32
gcloud builds triggers run chidock-main --branch=main --region=us-central1 --project="$ROLL_OPS"
gcloud builds list --region=us-central1 --project="$ROLL_OPS" --limit=3
gcloud deploy rollouts list --release=chidock-<merged-sha> --delivery-pipeline=chidock --region=us-central1 --project="$ROLL_OPS"
```

Require release `chidock-<merged-sha>`, a `SUCCEEDED` dev rollout, and verification logs showing `PASS refresh`, the smoke `PASS` lines, and EP-12's scenario `PASS` lines. Confirm `station-refresh` runs the release's `REFRESH_JOB_IMAGE` digest. Then run `terraform/scripts/verify-env.sh dev` and require `terraform -chdir=terraform/dev plan` to report `No changes.`

**4. Rerun.** Run the same trigger again. It must reuse the release and both digests, push nothing, create a new `dev-<sha12>-<build8>` rollout, and pass verification. The rejection of a release whose newest dev rollout failed is proven by `bash scripts/ci/test-cloud-release.sh`; do not damage dev to produce a live failure.

**5. Promote to prod.** Tag the exact commit of the successful dev rollout. There is no rebuild and no approval gate. Never move, delete, or re-push a release tag.

```sh
git tag vX.Y.Z <dev-verified-sha>
git push origin vX.Y.Z
gcloud deploy rollouts list --release=chidock-<sha> --delivery-pipeline=chidock --region=us-central1 --project="$ROLL_OPS"
ROLL_PROJECT=$(terraform -chdir=terraform/prod output -raw project_id)
gcloud run services describe chidock-api --region=us-central1 --project="$ROLL_PROJECT" --format='value(spec.template.spec.containers[0].image)'
gcloud run jobs describe station-refresh --region=us-central1 --project="$ROLL_PROJECT" --format='value(spec.template.spec.template.spec.containers[0].image)'
```

The prod digests must equal the release's `api` image and `REFRESH_JOB_IMAGE`. Prod verification must show refresh and smoke and no e2e lines. Run `terraform/scripts/verify-env.sh prod` and require `No changes.` from every root's `terraform plan`.

**6. Clean up GitHub.** Delete the obsolete Actions repository variables, which are no longer read:

```sh
gh variable list --repo jacob-rubin/chidock
for NAME in GCP_REGION AR_REPO GCP_DEV_PROJECT_ID GCP_PROD_PROJECT_ID GCP_DEV_WIF_PROVIDER GCP_PROD_WIF_PROVIDER \
  GCP_DEV_DEPLOYER_SA GCP_PROD_DEPLOYER_SA FIREBASE_DEV_IOS_APP_ID FIREBASE_PROD_IOS_APP_ID \
  GCP_DEV_APPCHECK_SIGNER_SA GCP_PROD_APPCHECK_SIGNER_SA; do
  gh variable delete "$NAME" --repo jacob-rubin/chidock
done
```

**What to send back for EP-13:** build and rollout IDs, the commit SHA, both digests, config-object generations, verification `PASS` lines, the rerun result, `verify-env.sh` output for each environment, and every `No changes.` confirmation. Remove tokens, URLs, and file paths first.

### Refresh schedule and alerts

The scheduler always runs; Terraform has no switch for it. After an environment's first Cloud Deploy rollout passes, run `terraform/scripts/verify-env.sh <env>` after one interval plus two minutes. To test the dev stale-data alert, note the last `snapshot_written` log time, pause the scheduler, and wait for the **Station data stale** email about 15–20 minutes after that write; then apply dev again to restore the schedule.

```sh
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="station-refresh" AND jsonPayload.event="snapshot_written"' \
  --project="$ROLL_PROJECT" --freshness=1h --limit=1 --format='value(timestamp)'
gcloud scheduler jobs pause station-refresh-every-minute --location=us-central1 --project="$ROLL_PROJECT"
```

## Verify

`terraform/scripts/verify-env.sh <dev|prod>` is read-only and exits 0 only when all five checks pass. It reads the project, API URL, Firebase app ID, scheduler name, refresh interval, and stale threshold, and App Check signer (`appcheck_smoke_service_account`), and region from the chosen environment's outputs. Invalid or missing outputs fail before any Google call. It prints check names, counts, and ages only.

| Check | Passes when | dev | prod |
| --- | --- | --- | --- |
| `scheduler` | the job named by `scheduler_job_name` is `ENABLED` with cron `*/<interval> * * * *` | `*/5 * * * *` | `*/1 * * * *` |
| `execution` | the most recently finished of the newest five `station-refresh` executions succeeded less than interval + 2 minutes ago; running executions are skipped | < 7 min | < 3 min |
| `snapshot` | `stations/latest` has `stationCount >= 1500` and `fetchedAt` younger than interval + 4 minutes; only those two fields are requested | < 9 min | < 5 min |
| `history` | the `snapshots` collection has at least one document, masked to `stationCount` | same | same |
| `smoke` | `pnpm --filter @chidock/api smoke` passes with App Check required, signing through your ADC as that environment's `appcheck-smoke` | same | same |

Future timestamps fail, as does a stale threshold shorter than the snapshot limit (dev uses 900 seconds, prod 300).

Credentials: your `gcloud auth login` user needs read access to Cloud Scheduler, Cloud Run, and Firestore in the environment project. The smoke check impersonates the environment's `appcheck-smoke` account through your ADC, so your ADC principal also needs Token Creator (`iam.serviceAccounts.getAccessToken`) on that account; project Owner does not include it. The owner is granted it in both environments through `google_service_account_iam_member.appcheck_smoke_owner_token_creator`, whose member comes from the `appcheck_smoke_owner_email` variable set in each environment's `terraform.tfvars`; anyone else sets that variable to their own account. If smoke fails with `FAIL app-check-token`, check that your ADC belongs to a granted account and that the environment root is applied. Never grant it by hand, use a key file, or skip the smoke check.

The script's own credential-free tests also run in CI: `bash terraform/scripts/test-verify-env.sh`.

To review deployment isolation, read the IAM policies of the ops accounts and the federation conditions, and confirm the bindings in the Ops table. Each deployer's policy must list only `roles/iam.workloadIdentityUser` for its own pool's `principalSet`, and each provider's condition must name its own workflow, ref rule, and environment:

```sh
for ROLL_SA in github-deploy-dev github-deploy-prod cloudbuild-release cloudbuild-promote clouddeploy-dev clouddeploy-prod; do
  gcloud iam service-accounts get-iam-policy "$ROLL_SA@$ROLL_OPS.iam.gserviceaccount.com" --project="$ROLL_OPS"
done
for ROLL_ENV in dev prod; do
  gcloud iam workload-identity-pools providers describe github --workload-identity-pool="gh-deploy-$ROLL_ENV" \
    --location=global --project="$ROLL_OPS" --format='value(attributeCondition)'
done
```

## Rollback

### GitHub Actions path

To roll prod back, rerun the `promote-prod` run of the previous release (`gh run rerun <run-id>`, possible for 30 days); it redeploys that release's `verified-<sha>` images through the same candidate and smoke checks.

If prod's smoke check fails, prod's traffic stays on the previous revision, but `station-refresh` already runs the new image; restore it by rerunning the previous release's `promote-prod` run. Dev deploys with traffic, so a failed dev check leaves dev serving the new revision; no `verified-<sha>` tag is added, so it can never reach prod. Merge a fix, or roll dev back by hand. To undo a deployment by hand, find the previous revision and the previous commit's images:

```sh
ROLL_PROJECT=$(terraform -chdir=terraform/prod output -raw project_id)   # or terraform/dev
gcloud run revisions list --service=chidock-api --region=us-central1 --project="$ROLL_PROJECT" --limit=5
gcloud run services update-traffic chidock-api --to-revisions=<previous-revision>=100 --region=us-central1 --project="$ROLL_PROJECT"
gcloud run jobs update station-refresh --image=<AR_REPO>/refresh-job:verified-<previous-sha> --region=us-central1 --project="$ROLL_PROJECT" --quiet
```

The next successful deployment's `--to-latest` releases the traffic pin. A previous refresh image can be restored only while the registry still holds it. Then run `terraform/scripts/verify-env.sh <env>`.

**Retry.** Rerun the failed `deploy-dev` or `promote-prod` run (`gh run rerun <run-id>`). A dev rerun builds, pushes, and deploys again, and moves `verified-<sha>` only if every check passes; a prod rerun deploys whatever `verified-<sha>` points to. If a commit's verified images were cleaned up, merge or tag a newer verified commit.

**Stop deployments.** `gh workflow disable deploy-dev.yml --repo jacob-rubin/chidock` (or `promote-prod.yml`); enable it again the same way. To cut one environment's federation off completely, disable its `github` provider in the console; the next ops apply restores it.

Until Milestone 2, the Cloud Deploy rollback below still works for releases Cloud Deploy created, but do not re-enable the Cloud Build triggers.

### Cloud Deploy path

After at least one successful Cloud Deploy release, roll a target back to a known-good release. Cloud Deploy reruns that release's predeploy action, so the refresh job returns to the release's digest too:

```sh
gcloud deploy targets rollback chidock-prod --delivery-pipeline=chidock --region=us-central1 \
  --project="$ROLL_OPS" --release=chidock-<known-good-sha>   # or chidock-dev
```

Then run `terraform/scripts/verify-env.sh <env>`. A failed verification restores nothing: the API, the job, or both may already run the new digests. Cloud Deploy does not roll back automatically.

During the first migration, before any Cloud Deploy release has succeeded, restore the digests recorded in cutover step 1:

```sh
gcloud run deploy chidock-api --image=PREVIOUS_API_DIGEST_REF --region=us-central1 --project="$ROLL_PROJECT" --quiet
gcloud run jobs update station-refresh --image=PREVIOUS_JOB_DIGEST_REF --region=us-central1 --project="$ROLL_PROJECT" --quiet
```

**Pause refresh.** Pause `station-refresh-every-minute` with `gcloud scheduler jobs pause station-refresh-every-minute --location=us-central1 --project=<env-project>` or in the console. The next apply of that environment resumes it.

**Retry.** Rerun the failed build with `gcloud builds triggers run` or from the Cloud Build history page; it reuses the release and creates a new rollout. Never move, delete, or re-push a release tag. If a release's images were cleaned up, push a new commit; an existing release is never rebuilt.

**Stop deployments.** Disable `chidock-main` and `chidock-prod-tag` on the Cloud Build triggers page. Running builds and rollouts finish; cancel them in the console if needed. The next ops apply re-enables both triggers.

**Configuration.** To return to an earlier Skaffold or service configuration for new releases, revert the change to `deploy/release/` and merge; the next release uses it. Existing releases keep their own copy.

## Troubleshooting

Never paste or log access tokens, OAuth tokens, or credential files while debugging.

- **A step fails on an empty value (for example `google-github-actions/auth` reports a missing `workload_identity_provider`, or smoke reports invalid or missing configuration):** a GitHub variable is unset. Set it (cutover step 3) and rerun. Environment variables apply only to jobs that name the environment. A missing `APPCHECK_SIGNER_SA` or `FIREBASE_IOS_APP_ID` fails only at smoke, after the deploy; see Rollback.
- **`google-github-actions/auth` fails with `unauthorized_client` or a rejected attribute condition:** the token did not match the pool's condition. Check that the job runs in the right GitHub environment, from `deploy-dev.yml` on `main` or `promote-prod.yml` on a `vX.Y.Z` tag, and that `github_repository_id` and `github_owner_id` in the ops tfvars are the numeric IDs.
- **`promote-prod`'s candidate deploy fails with an image not found error:** dev never passed for the tagged commit, or registry cleanup removed its `verified-<sha>` images. Rerun `deploy-dev` for it and let it succeed, then push a new tag, or tag a newer verified commit.
- **Prod smoke reports invalid or missing `API_URL`:** the candidate deploy did not create the `candidate` tag; check the step's `gcloud run deploy` output and rerun.
- **Trigger never starts:** confirm ops has been applied (it re-enables a trigger disabled in the console), the ref matches `^main$` or `^vX.Y.Z$` exactly, and the `chidock-github` connection is installed with access to `jacob-rubin/chidock`.
- **Connection or build cannot read the repository:** confirm the Cloud Build GitHub App is installed with access to `jacob-rubin/chidock`, that `github_app_installation_id` matches that installation, and that the token file holds an unexpired classic token with `repo` and `read:user` scopes. Replace the file and apply ops again to rotate it.
- **`could not read release` or image errors in `plan`:** the release build account lacks registry or pipeline access. Apply ops again; IAM changes can take several minutes to propagate.
- **`iam.serviceAccounts.actAs` denied during release or promotion:** `cloudbuild-release` must act as both execution accounts and `cloudbuild-promote` as `clouddeploy-prod`. Check the `build_acts_as` bindings in ops.
- **`clouddeploy.releases.list` denied, then `could not list releases`:** the pipeline's releaser grant alone does not let builds list releases or rollouts. Both build accounts need `roles/clouddeploy.viewer` on the ops project (the `*_deploy_read` grants). Apply ops, wait a few minutes, then rerun the build.
- **`a rollout on chidock-<env> is still active`:** another rollout held the target for the whole wait. Let it finish, then rerun the build.
- **`images for release ... were cleaned up`:** the release's images aged out of the registry. Push a new commit; existing releases are never rebuilt.
- **`newest dev rollout ... is not SUCCEEDED`:** dev verification failed or is still running for the tagged commit. Fix dev and tag a commit whose dev rollout succeeded with a new version.
- **Predeploy fails with `REFRESH_JOB_IMAGE must be a refresh-job digest`:** the release was created outside the `chidock-main` build. Create releases only through the trigger.
- **Verification prints `FAIL config`:** a target parameter is missing. Check the environment's `cloud_deploy_parameters` output and apply that environment again.
- **Release creation reports a missing target:** `chidock-dev` or `chidock-prod` does not exist yet. Apply the matching environment root, which creates its target in ops.
- **Fails right after an apply:** IAM changes can take several minutes to propagate. Wait, then rerun the build.
- **API not enabled (`SERVICE_DISABLED`):** first confirm Terraform enables the API in the required resource/quota project. A newly enabled API can then take a few minutes to propagate; rerun `terraform apply`. Do not enable APIs by hand, or Terraform and the project will disagree.
- **Project ID already exists:** before anything else depends on the suffix, run `terraform apply -replace=random_id.suffix` in `terraform/bootstrap` to pick a new one.
- **Quota project errors with user credentials:** run `gcloud auth application-default set-quota-project <ops project id>`. The ops root and the environment roots’ `google.ops` provider alias use ops through `billing_project`; the environment roots' default `google` and `google-beta` providers explicitly use the environment project. Billing Budgets, Artifact Registry IAM, the execution accounts' ops grants, and each environment's Cloud Deploy target use the ops alias. An explicit provider setting takes precedence over the ADC quota project.
- **Firebase App Check signing errors:** verification impersonates the account in `SMOKE_SERVICE_ACCOUNT`, which must be the environment's `appcheck-smoke` account. An ops account fails with `app-check/permission-denied`. Check that the environment root is applied, so the signer exists with `roles/firebaseappcheck.admin` and Token Creator for both the execution account and itself. Never add a service-account private key as a workaround.
- **`verify-env.sh` prints `FAIL config`:** an output could not be read or is invalid. Initialize the named root, confirm your login can read the state bucket, and check that the environment exports `refresh_interval_minutes` and `snapshot_stale_after_seconds`. No Google checks run until the configuration is valid.
- **`FAIL app-check-token` locally but not in Cloud Deploy:** your ADC principal cannot impersonate the environment's `appcheck-smoke` account. See Verify; do not grant it by hand or skip smoke.
- **`FAIL execution` right after a deployment:** the newest finished execution failed. Wait one refresh interval plus two minutes for a scheduled success and run the script again; if it persists, inspect `gcloud run jobs executions list --job=station-refresh`.
