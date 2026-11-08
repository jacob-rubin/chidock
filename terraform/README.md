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

- Terraform >= 1.11 for environment roots and write-only Apple key uploads (bootstrap and ops require >= 1.9): `brew install hashicorp/tap/terraform`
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
terraform init   # backend.tf names chidock-tfstate-ef32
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

The provider values are full resource names such as `projects/123456789012/locations/global/workloadIdentityPools/github-dev/providers/github`. The environment roots supply six more after they are applied:

| Repository variable | Source |
| --- | --- |
| `GCP_DEV_PROJECT_ID`, `GCP_PROD_PROJECT_ID` | `project_id` from each environment |
| `FIREBASE_DEV_IOS_APP_ID`, `FIREBASE_PROD_IOS_APP_ID` | `firebase_ios_app_id` from each environment |
| `GCP_DEV_APPCHECK_SIGNER_SA`, `GCP_PROD_APPCHECK_SIGNER_SA` | `appcheck_smoke_service_account` from each environment |

The smoke test authenticates as the deployer, then impersonates the environment's `appcheck-smoke` account to mint App Check tokens. App Check accepts custom tokens only from an account in the app's own project, and the deployers live in ops.

## Environments

Both roots use `terraform/modules/environment`. Each creates a Firestore database and snapshot TTL/index policies, the API service, refresh job, paused scheduler, three runtime identities, the `appcheck-smoke` App Check signer, an Apple Maps secret and its key version, Firebase iOS registration, monitoring alerts, and a monthly $25 budget.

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
# Edit both terraform.tfvars files: billing_account_id, alert_email, and the required apple_maps_private_key_file.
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

Keep `refresh_schedule_enabled = false` until EP-08 deploys real images, verifies authenticated smoke checks and a successful refresh, and confirms that Terraform reports no drift after deployment. The initial images are Google placeholders. Deployment-triggered refreshes still run immediately. The scheduler keeps the compatibility name `station-refresh-every-minute` in both environments; its cron expression determines the actual cadence. Terraform ignores image, client, and client-version changes so GitHub Actions can deploy images independently. The API always sets `APP_CHECK_ENFORCED=true`; its public invocation permission lets mobile clients reach App Check authentication, and `/health` stays unauthenticated.

Cloud Run platform request logs for `chidock-api` are excluded because their request URLs can contain sensitive query parameters. Application logs remain enabled and use sanitized route patterns. Apply Terraform after merging the final PR so this exclusion exists before real API traffic.

Each environment manages one Apple Maps secret version through Terraform, even while `maps_provider="fake"` (the fake API does not read the key). Set the required `apple_maps_private_key_file` to a local file path, for example `../../../secrets/AuthKey_YOURKEYID.p8`, relative to the environment root, in the ignored environment tfvars. The module reads the file directly into `secret_data_wo`, keeping the payload out of Terraform plan/state. A SHA-256 fingerprint in a singleton built-in `terraform_data` resource detects changed contents automatically and triggers secret-version replacement; no count or rotation counter is required. The API revision always references the immutable managed version, keeping its Key ID and private key paired during rotation. Old versions are retained for rollback, and moved blocks migrate the prior counted resource addresses to singletons. Follow the [Apple Maps runbook](../docs/runbooks/apple-maps.md) for the human apply, dev-before-prod verification, rotation, and recovery. Store only the file path in tfvars, never the private-key contents. Keep the file available for future Terraform operations and leave Terraform/provider debug logging disabled.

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

## First rollout

These are **human steps**. They use the owner's Google and GitHub credentials, so coding agents never run them; agents prepare this runbook and record the results in `docs/exec-plans/EP-08-first-rollout.md`. Run every command from the repository root. Skip any apply that already succeeded and inspect its outputs instead; every Terraform step is safe to repeat.

Merges to `main` before infrastructure and variables existed have failed `deploy-dev` runs. That is expected. After step 4, rerun the newest failed `main` run instead of pushing an empty commit.

Workflow pages: [ci](https://github.com/jacob-rubin/chidock/actions/workflows/ci.yml), [deploy-dev](https://github.com/jacob-rubin/chidock/actions/workflows/deploy-dev.yml), [promote-prod](https://github.com/jacob-rubin/chidock/actions/workflows/promote-prod.yml).

**1. Tools and login.** `jq` turns Terraform map outputs into variable values (`/usr/bin/jq` ships with recent macOS). `gcloud auth login` serves the read-only `gcloud` and Firestore checks; application-default credentials (ADC) serve Terraform and the smoke test's App Check signing.

```sh
brew install hashicorp/tap/terraform gh jq
brew install --cask google-cloud-sdk
gcloud auth login
gcloud auth application-default login
gh auth login
```

**2–3. Infrastructure.** Follow Bootstrap, Ops, and Environments above, keeping `refresh_schedule_enabled = false` in both environment `terraform.tfvars`. If the environments were applied before EP-07's final merge, run `./terraform-apply.sh` once more so the API request-log exclusion exists before real traffic. Reading outputs below needs every root initialized locally:

```sh
terraform -chdir=terraform/bootstrap init -backend-config="bucket=chidock-tfstate-ef32"
terraform -chdir=terraform/ops init
terraform -chdir=terraform/envs/dev init
terraform -chdir=terraform/envs/prod init
```

**4. Repository variables.** Set all twelve from Terraform outputs; none is a secret. Copying the same values through **Settings → Secrets and variables → Actions → Variables** works too.

```sh
gh variable set GCP_REGION --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/bootstrap output -raw region)"
gh variable set AR_REPO --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/ops output -raw artifact_registry_repo)"
for ROLL_ENV in dev prod; do
  ROLL_PREFIX=$(printf '%s' "$ROLL_ENV" | tr '[:lower:]' '[:upper:]')
  gh variable set "GCP_${ROLL_PREFIX}_PROJECT_ID" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/envs/$ROLL_ENV output -raw project_id)"
  gh variable set "GCP_${ROLL_PREFIX}_WIF_PROVIDER" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/ops output -json workload_identity_providers | jq -r --arg env "$ROLL_ENV" '.[$env]')"
  gh variable set "GCP_${ROLL_PREFIX}_DEPLOYER_SA" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/ops output -json deployer_service_accounts | jq -r --arg env "$ROLL_ENV" '.[$env]')"
  gh variable set "FIREBASE_${ROLL_PREFIX}_IOS_APP_ID" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/envs/$ROLL_ENV output -raw firebase_ios_app_id)"
  gh variable set "GCP_${ROLL_PREFIX}_APPCHECK_SIGNER_SA" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/envs/$ROLL_ENV output -raw appcheck_smoke_service_account)"
done
gh variable list --repo jacob-rubin/chidock   # expect twelve names
```

**5. PR checks and the first dev deployment.** Confirm a recent PR ran `pr-checks` successfully, then deploy dev from `main`.

```sh
gh run list --repo jacob-rubin/chidock --workflow ci.yml --event pull_request --limit 5
gh run list --repo jacob-rubin/chidock --workflow deploy-dev.yml --branch main --event push --limit 5
gh run rerun DEV_RUN_ID --repo jacob-rubin/chidock          # only if that run failed
gh run watch DEV_RUN_ID --repo jacob-rubin/chidock --exit-status
gh run view DEV_RUN_ID --repo jacob-rubin/chidock --log | grep -E 'pack version|Digest: sha256|PASS|FAIL'
gh run download DEV_RUN_ID --repo jacob-rubin/chidock --dir /tmp/chidock-dev-images
```

Record the run ID and head SHA, the `pack` version, the builder digest, both image digests from `dev-images.json`, and the four smoke `PASS` lines. The builder digest is the `Digest: sha256:...` line printed when `pack` pulls `gcr.io/buildpacks/builder:google-24`. Then complete the image and runtime checks that could not run without Docker in EP-05:

```sh
ROLL_PROJECT=$(terraform -chdir=terraform/envs/dev output -raw project_id)
ROLL_API_URL=$(terraform -chdir=terraform/envs/dev output -raw api_url)
curl -sS "$ROLL_API_URL/health"   # version must equal the full 40-character head SHA
# A failing job proves a bad feed is not reported as success. The override applies to this execution only.
gcloud run jobs execute station-refresh --region=us-central1 --project="$ROLL_PROJECT" --wait \
  --update-env-vars=GBFS_STATION_STATUS_URL=https://127.0.0.1:9/station_status.json   # expect a failed execution
```

The successful deploy-time refresh and the passing `/health` already show that compiled `@chidock/shared` resolves in both images after pruning. With Docker available, inspect each image reference from `dev-images.json` (`ROLL_IMAGE`):

```sh
gcloud auth configure-docker us-central1-docker.pkg.dev
docker pull "$ROLL_IMAGE"
docker image inspect --format '{{.Config.User}}' "$ROLL_IMAGE"   # must not be empty, root, or 0
docker run --rm --entrypoint /bin/sh "$ROLL_IMAGE" -c \
  'find / -xdev \( -name "gha-creds-*.json" -o -name application_default_credentials.json -o -name ".env*" -o -name "*.tfvars" \) 2>/dev/null | wc -l'   # expect 0
docker run --rm --entrypoint /bin/sh "$ROLL_IMAGE" -c \
  'find / -xdev -path "*/node_modules/.bin/*" \( -name vitest -o -name eslint -o -name prettier -o -name tsc \) 2>/dev/null | wc -l'   # expect 0
```

**6. Enable dev refresh.** Set `refresh_schedule_enabled = true` in the ignored `terraform/envs/dev/terraform.tfvars` and apply. Wait at least 7 minutes so a scheduled run finishes after the failed test execution, then verify (see Verify below).

```sh
terraform -chdir=terraform/envs/dev apply
terraform/scripts/verify-env.sh dev
```

**7. Dev drift.** `terraform -chdir=terraform/envs/dev plan` must report `No changes.` If a field changes only because GitHub Actions deployed an image, record the exact attribute in EP-08 so it can be added to the module's `ignore_changes`; never ignore whole templates or environment variables.

**8. Dev stale-data alert.** Note the last successful write, pause the scheduler, and wait for the **Station data stale** email. It should arrive about 15–20 minutes after that write (not after pausing), allowing for metric ingestion and notification delay. Then resume refresh through Terraform and confirm the next scheduled success and the alert's recovery email.

```sh
gcloud logging read 'resource.type="cloud_run_job" AND resource.labels.job_name="station-refresh" AND jsonPayload.event="snapshot_written"' \
  --project="$ROLL_PROJECT" --freshness=1h --limit=1 --format='value(timestamp)'
gcloud scheduler jobs pause station-refresh-every-minute --location=us-central1 --project="$ROLL_PROJECT"
# After the email arrives:
terraform -chdir=terraform/envs/dev apply   # restores paused=false
terraform/scripts/verify-env.sh dev         # after at least 7 minutes
```

**9. Negative checks.** Run the federation probes and the promotion harness in Verify below.

**10. Promote to prod.** Tag the exact full SHA of the successful dev run from step 5 (dev may have moved on since). There is no rebuild and no approval gate. Never move, delete, or re-push a release tag.

```sh
git tag v0.1.0 DEV_COMMIT_SHA
git push origin v0.1.0
gh run list --repo jacob-rubin/chidock --workflow promote-prod.yml --limit 5
gh run watch PROD_RUN_ID --repo jacob-rubin/chidock --exit-status
ROLL_PROJECT=$(terraform -chdir=terraform/envs/prod output -raw project_id)
gcloud run services describe chidock-api --region=us-central1 --project="$ROLL_PROJECT" --format='value(spec.template.spec.containers[0].image)'
gcloud run jobs describe station-refresh --region=us-central1 --project="$ROLL_PROJECT" --format='value(spec.template.spec.template.spec.containers[0].image)'
# Both must equal the digests recorded in step 5.
```

Set `refresh_schedule_enabled = true` in the ignored `terraform/envs/prod/terraform.tfvars`, then:

```sh
terraform -chdir=terraform/envs/prod apply
terraform/scripts/verify-env.sh prod        # after at least 3 minutes
terraform -chdir=terraform/envs/prod plan   # must report No changes.
```

Finally, confirm both budgets appear under **Billing → Budgets & alerts**.

**What to send back for EP-08:** project suffix and region; both provider names and deployer emails; the twelve variable names; PR, dev, and prod run links with full commit SHAs; `pack` version and builder digest; image and runtime check results; both digests and the dev manifest; `verify-env.sh` output for each environment; negative-check denials with tokens and file paths removed; both `No changes.` confirmations; alert timings; and any drifting attribute proposed for `ignore_changes`.

## Verify

`terraform/scripts/verify-env.sh <dev|prod>` is read-only and exits 0 only when all five checks pass. It reads the project, API URL, Firebase app ID, scheduler name, refresh interval, and stale threshold, and App Check signer (`appcheck_smoke_service_account`) from the chosen environment's outputs, and the region from bootstrap. Invalid or missing outputs fail before any Google call. It prints check names, counts, and ages only.

| Check | Passes when | dev | prod |
| --- | --- | --- | --- |
| `scheduler` | the job named by `scheduler_job_name` is `ENABLED` with cron `*/<interval> * * * *` | `*/5 * * * *` | `*/1 * * * *` |
| `execution` | the most recently finished of the newest five `station-refresh` executions succeeded less than interval + 2 minutes ago; running executions are skipped | < 7 min | < 3 min |
| `snapshot` | `stations/latest` has `stationCount >= 1500` and `fetchedAt` younger than interval + 4 minutes; only those two fields are requested | < 9 min | < 5 min |
| `history` | the `snapshots` collection has at least one document, masked to `stationCount` | same | same |
| `smoke` | `pnpm --filter @chidock/api smoke` passes with App Check required, signing as that environment's deployer | same | same |

Future timestamps fail, as does a stale threshold shorter than the snapshot limit (dev uses 900 seconds, prod 300).

```text
PASS scheduler (ENABLED, */5 * * * *)
PASS execution (succeeded 212s ago, limit 420s)
PASS snapshot (stationCount=1712, age 215s, limit 540s)
PASS history (snapshot documents present)
PASS health ...
PASS smoke (authenticated endpoint checks as gha-deploy-dev@...)
verify-env dev: all 5 checks passed
```

Credentials: your `gcloud auth login` user needs read access to Cloud Scheduler, Cloud Run, and Firestore in the environment project. The smoke check impersonates the environment's `appcheck-smoke` account through your ADC, so your ADC principal also needs Token Creator (`iam.serviceAccounts.getAccessToken`) on that account; project Owner does not include it. The owner is granted it in both environments through `google_service_account_iam_member.appcheck_smoke_owner_token_creator`, whose member comes from the `appcheck_smoke_owner_email` variable set in each environment's `terraform.tfvars`; anyone else sets that variable to their own account. If smoke fails with `FAIL app-check-token`, check that your ADC belongs to a granted account and that the environment root is applied. Never grant it by hand, use a key file, or skip the smoke check.

The script's own credential-free tests also run in CI: `bash terraform/scripts/test-verify-env.sh`.

### Federation probes (human-only)

These prove that a branch push cannot obtain deployer credentials. Create a disposable branch that is never merged:

```sh
git switch -c codex/wif-probe origin/main
```

Add `.github/workflows/wif-probe.yml`:

```yaml
name: wif-probe
on:
  push:
    branches: [codex/wif-probe]
permissions:
  contents: read
jobs:
  dev:
    runs-on: ubuntu-24.04
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@v7.0.1
        with:
          persist-credentials: false
      - uses: google-github-actions/auth@v3.0.0
        with:
          workload_identity_provider: ${{ vars.GCP_DEV_WIF_PROVIDER }}
          service_account: ${{ vars.GCP_DEV_DEPLOYER_SA }}
          token_format: access_token
  prod:
    runs-on: ubuntu-24.04
    permissions:
      contents: read
      id-token: write
    steps:
      - uses: actions/checkout@v7.0.1
        with:
          persist-credentials: false
      - uses: google-github-actions/auth@v3.0.0
        with:
          workload_identity_provider: ${{ vars.GCP_PROD_WIF_PROVIDER }}
          service_account: ${{ vars.GCP_PROD_DEPLOYER_SA }}
          token_format: access_token
```

Commit it, run `git push -u origin codex/wif-probe`, and watch the run. Both jobs must fail in the auth step with an `unauthorized_client` or attribute-condition error. `token_format: access_token` forces a real token exchange, so a credential file being written does not count as success. Record each denial message with any token or file path removed, then delete the probe:

```sh
git switch main
git push origin --delete codex/wif-probe
git branch -D codex/wif-probe
```

A denied branch does not prove cross-account isolation. Review the bindings separately: each deployer's `roles/iam.workloadIdentityUser` member must name only its own pool (`github-dev` or `github-prod`).

```sh
ROLL_OPS=$(terraform -chdir=terraform/bootstrap output -raw ops_project_id)
for ROLL_ENV in dev prod; do
  gcloud iam service-accounts get-iam-policy "$(terraform -chdir=terraform/ops output -json deployer_service_accounts | jq -r --arg env "$ROLL_ENV" '.[$env]')" --project="$ROLL_OPS"
done
```

Other repositories, other owners, and pull-request events are rejected by the provider conditions in the Ops table above. Review those conditions in the Google Cloud console; never weaken them to manufacture a successful token.

Promotion failures are checked locally against mocked GitHub and registry responses: invalid tags, missing images, mismatched digests, missing or expired manifests, and a SHA with no successful dev run each stop before deployment. Run `bash scripts/ci/test-promotion.sh` and record it as local evidence. Do not delete images, push throwaway tags, or change variables to force a live failure.

## Rollback

Every command names its region and project. Set the environment first:

```sh
ROLL_PROJECT=$(terraform -chdir=terraform/envs/prod output -raw project_id)   # or envs/dev
```

A failed smoke check restores nothing, and a deployment that stopped partway may have changed the API, the job, or both. Inspect both:

```sh
gcloud run revisions list --service=chidock-api --region=us-central1 --project="$ROLL_PROJECT" \
  --format='table(metadata.name,metadata.creationTimestamp,spec.containers[0].image)'
gcloud run services describe chidock-api --region=us-central1 --project="$ROLL_PROJECT" --format='yaml(status.traffic)'
gcloud run jobs describe station-refresh --region=us-central1 --project="$ROLL_PROJECT" \
  --format='value(spec.template.spec.template.spec.containers[0].image)'
```

The previous good digests are in the last successful run's `dev-images-<sha>` artifact (`gh run download <run id> --repo jacob-rubin/chidock`) and in EP-08's recorded evidence.

**API.** Move all traffic to the previous good revision immediately:

```sh
gcloud run services update-traffic chidock-api --to-revisions=PREVIOUS_REVISION=100 --region=us-central1 --project="$ROLL_PROJECT"
```

This pins traffic. A later `gcloud run deploy` would then create a revision that receives no traffic, and a workflow would smoke-test the pinned revision instead. Release the pin before the next deployment by redeploying the same good digest and routing to latest:

```sh
gcloud run deploy chidock-api --image=PREVIOUS_API_DIGEST_REF --region=us-central1 --project="$ROLL_PROJECT" --quiet
gcloud run services update-traffic chidock-api --to-latest --region=us-central1 --project="$ROLL_PROJECT"
```

**Job.** Point the job back at its previous digest:

```sh
gcloud run jobs update station-refresh --image=PREVIOUS_JOB_DIGEST_REF --region=us-central1 --project="$ROLL_PROJECT" --quiet
```

**Pause refresh.** Set `refresh_schedule_enabled = false` in that environment's ignored `terraform.tfvars` and run `terraform -chdir=terraform/envs/<env> apply`. After a failed first deployment, keep the scheduler paused until refresh and smoke pass.

**Retry.** Rerun the original workflow run (`gh run rerun <id> --repo jacob-rubin/chidock`) or tag a different, dev-tested commit with a new version. Never move, delete, or re-push a release tag. If images were cleaned up, rebuild them through a successful dev run before retrying prod. Run `terraform plan` afterwards and record any drift.

**Stop deployments.** Disable the affected provider through Terraform, as described under Troubleshooting; already-issued tokens stay valid until they expire.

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
- **Firebase App Check signing errors:** the deployer impersonates the account in `SMOKE_SERVICE_ACCOUNT`, which must be the environment's `appcheck-smoke` account (`GCP_*_APPCHECK_SIGNER_SA`). An ops account fails with `app-check/permission-denied`. Check that the environment root is applied, so the signer exists with `roles/firebaseappcheck.admin` and Token Creator for both the deployer and itself, and that the variable matches the `appcheck_smoke_service_account` output. Never add a service-account private key as a workaround.
- **Stopping federated deployments:** set `disabled = true` on the affected `google_iam_workload_identity_pool_provider` in `terraform/ops/main.tf` and apply ops. Tokens already issued stay valid until they expire; images and running services are unaffected. Remove the setting and apply again once trust or IAM is fixed.
- **`verify-env.sh` prints `FAIL config`:** an output could not be read or is invalid. Initialize the named root (First rollout, steps 2–3), confirm your login can read the state bucket, and check that the environment exports `refresh_interval_minutes` and `snapshot_stale_after_seconds`. No Google checks run until the configuration is valid.
- **`FAIL app-check-token` locally but not in GitHub Actions:** your ADC principal cannot impersonate the environment's `appcheck-smoke` account. See Verify; do not grant it by hand or skip smoke.
- **Smoke gets `401` or `403` with App Check:** check that `FIREBASE_*_IOS_APP_ID` equals that environment's `firebase_ios_app_id` output, and that the project and deployer variables belong to the same environment.
- **`promote-prod` reports a missing image or manifest:** the tagged SHA has no successful `deploy-dev` run within the manifest's 30-day retention, or its images were removed. Rerun `deploy-dev` for that SHA, then rerun the promotion run. Never re-push the tag.
- **`FAIL execution` right after a deployment or the unreachable-feed test:** the newest finished execution failed. Wait one refresh interval plus two minutes for a scheduled success and run the script again; if it persists, inspect `gcloud run jobs executions list --job=station-refresh`.
