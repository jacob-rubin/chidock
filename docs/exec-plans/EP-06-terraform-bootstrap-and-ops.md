# EP-06: Terraform bootstrap and ops project

- **Depends on:** EP-00
- **Branch:** `codex/ep-06-terraform-bootstrap-and-ops`
- **Owns:** `terraform/bootstrap/**`, `terraform/ops/**`, `terraform/README.md`
- **May also edit:** nothing else
- **Human steps:** Yes (applying Terraform, looking up numeric GitHub repository/owner IDs, configuring GitHub Actions variables)

## Purpose / Big Picture

ChiDock's infrastructure lives in three Google Cloud projects managed entirely by Terraform:

- **ops:** deployment identity federation, the image registry, and Terraform state
- **dev**
- **prod**

This plan writes two Terraform roots:

- `terraform/bootstrap` creates the three projects (with random suffixes so IDs are globally unique), links billing, enables the base APIs, and creates the versioned bucket that holds all Terraform state.
- `terraform/ops` sets up the ops project: the Artifact Registry repository for images, separate dev/prod Workload Identity Federation pools and providers for GitHub Actions, and narrowly scoped deployer service accounts.

The agent writes and validates the code. A person applies it (the commands are in `terraform/README.md`), because applying needs the owner's Google credentials and billing account. Done means `terraform fmt` and `terraform validate` pass for both roots, and a person could follow `terraform/README.md` to create everything without guessing.

## Progress

- [x] (2026-11-06 15:33Z) Created the branch from `origin/main` (`4448065`); confirmed EP-00 is `done`; installed Terraform 1.17.1.
- [x] (2026-11-06 15:33Z) Renamed every `infra/` reference to `terraform/` across the exec plans, `AGENTS.md`, TD-10, `.prettierignore`, and `eslint.config.js` (owner request; see Decision Log).
- [x] (2026-11-06 15:33Z) `terraform/bootstrap`: versions, variables, projects, APIs, state bucket, outputs, backend file, tfvars example, and `tests/bootstrap.tftest.hcl` (red, then green).
- [x] (2026-11-06 15:33Z) `terraform/ops`: versions, backend, remote state, APIs, Artifact Registry, WIF pools/providers, deployer service accounts and IAM, outputs, tfvars example, and `tests/ops.tftest.hcl` (red, then green).
- [x] (2026-11-06 15:33Z) `terraform/README.md` with exact human commands for both roots.
- [x] (2026-11-06 15:33Z) `terraform fmt`, `init -backend=false`, `validate`, and `test` pass for both roots; `.terraform.lock.hcl` generated for `darwin_arm64` and `linux_amd64` in both.
- [x] (2026-11-06 15:33Z) Index row set to `in progress` (human applies remain).
- [x] (2026-11-06 15:42Z) Committed with the owner's approval, merged the latest `main` (resolving a `PLANS.md` conflict and renaming the new `docs/agents/GUARDRAILS.md` reference), pushed, and opened [PR #14](https://github.com/jacob-rubin/chidock/pull/14).
- [ ] Human steps in `terraform/README.md`: apply bootstrap and ops, configure GitHub repository variables (recorded later in EP-08).

## Surprises & Discoveries

- Terraform provider plugins cannot start inside the coding agent's sandbox (`Failed to read any lines from plugin's stdout ... failed to negotiate the initial go-plugin protocol handshake`). `fmt` runs in the sandbox; `validate`, `test`, `providers schema`, and `providers lock` were run outside it with approval. None use cloud credentials.
- In `terraform test`, an evaluation error (such as `Invalid index`) or a `Missing expected failure` skips every later run in the file, while a plain assertion failure does not. Each run uses its own `state_key`, and lookups that can be missing in a stub are wrapped in `try()`, so red runs fail on assertions.
- Mocked `google_service_account` returns a random `name`, which the provider rejects as `service_account_id` (`doesn't match regexp "projects/..."`). The ops test uses instance-level `override_resource` blocks to give `gha-deploy-dev` and `gha-deploy-prod` realistic, distinct names and emails, which also lets the isolation assertions tell the two apart.
- `google_project.deletion_policy` is computed in provider 7.x, so the mocked value only equals `PREVENT` when the configuration sets it explicitly; `org_id` and `folder_id` are optional and not computed, so they stay null.

## Decision Log

- Decision: the Terraform folder is `terraform/`, not `infra/`. Every folder path and command in EP-00, EP-05 to EP-09, `PLANS.md`, and the index was renamed, as were the `AGENTS.md` layout (which now also lists `scripts/`), TD-10 in `docs/TECHNICAL_DECISIONS.md`, `docs/agents/GUARDRAILS.md` (added on `main` while this branch was open), `.prettierignore`, and the `eslint.config.js` ignore list. These files are outside EP-06's owned paths; the edits are path-only and were made on this branch at the owner's request. The index records a 2026-11-06 design revision. Rationale: owner request on 2026-11-06. Date: 2026-11-06.
- Decision: add credential-free `terraform test` suites under `terraform/bootstrap/tests/` and `terraform/ops/tests/`, using mocked `google`/`google-beta` providers and `override_data` for the bootstrap remote state. Rationale: `AGENTS.md` requires red-green evidence for infrastructure changes, and `validate` alone cannot check trust conditions or IAM isolation. Date: 2026-11-06.
- Decision: `github_owner` and `github_repo` are validated to GitHub-safe characters. Rationale: both are interpolated into CEL string literals in the provider conditions, so a quote could otherwise widen trust. Date: 2026-11-06.
- Decision: `environments` in bootstrap must contain `ops`. Rationale: the state bucket and ops-only APIs index the ops project. Date: 2026-11-06.
- Decision: the ops root does not declare `dev_project_id` and `prod_project_id` locals. Rationale: no ops resource uses them; EP-07 reads project IDs from bootstrap state directly. Date: 2026-11-06.
- Decision: each workload identity binding references its own provider's `workload_identity_pool_id` instead of using `depends_on`. Rationale: `depends_on` cannot target one `for_each` instance; the reference creates the per-environment dependency the plan requires and yields the same principalSet path. Date: 2026-11-06.
- Decision: the bucket lifecycle rule uses `num_newer_versions = 20` with `with_state = "ARCHIVED"`. Rationale: limits deletion to noncurrent versions so the live state object is never matched. Date: 2026-11-06.
- Decision: cross-project permissions for the deployer service accounts (`run.developer`, `firebaseappcheck.admin`, `iam.serviceAccountUser` on runtime accounts) and the env projects' read access to Artifact Registry are granted in the environment roots (EP-07), not here. Rationale: the runtime service accounts and Cloud Run service agents do not exist until EP-07 is applied, and EP-07 runs after ops. Date: 2026-10-13.
- Decision: replace the prior CI connection design with GitHub Actions federation in a single ops apply, using separate pools for dev and prod. Rationale: owner revised CI/CD on 2026-10-16; separate pools prevent one provider from impersonating the other environment's deployer. Implementation remains not started. Date: 2026-10-16.
- Decision: the bootstrap root's providers do not set `billing_project`, while ops and env roots set `billing_project` to the ops project with `user_project_override = true`. Rationale: the ops project does not exist when bootstrap first runs; later roots need a quota project for APIs such as Billing Budgets when using user credentials. Date: 2026-10-13.
- Decision: the bootstrap root's first apply uses local state through a git-ignored `backend_override.tf`, then migrates to the GCS bucket it created. Date: 2026-10-13.
- Decision: the prod trust condition matches `^refs/tags/v[0-9]+[.][0-9]+[.][0-9]+$` instead of a `v` prefix. Rationale: TD-12 defines promotion tags as `vMAJOR.MINOR.PATCH`, and a bare prefix let tags like `vfoo` assume the prod deployer (found in code review). Date: 2026-11-06.

## Outcomes & Retrospective

Milestone 2026-11-06: both roots and `terraform/README.md` are written. `fmt`, `validate`, and 13 mocked `terraform test` runs pass (5 bootstrap, 8 ops), each observed failing first. Pull request: [#14](https://github.com/jacob-rubin/chidock/pull/14). Not yet done: the human applies. Lesson: `terraform test` with instance-level overrides can verify federation trust strings and IAM isolation without credentials, but it cannot prove that Google accepts the conditions; EP-08 validates real workflow authentication and denied refs.

## Context and Orientation

Read `docs/TECHNICAL_DECISIONS.md` TD-02 to TD-06, TD-11, TD-12, TD-16, and TD-17.

Terms:

- **Terraform root:** a directory you run `terraform init/plan/apply` in, with its own state.
- **State bucket:** a GCS (Cloud Storage) bucket holding each root's state file under a prefix. Versioning keeps old copies for recovery.
- **ADC (Application Default Credentials):** the credentials Terraform uses on a laptop, created with `gcloud auth application-default login`.
- **Quota project:** the project billed for API calls made with user credentials. Set it with `gcloud auth application-default set-quota-project <ops-project>` or the provider's `billing_project`.
- **OIDC / Workload Identity Federation (WIF):** GitHub issues a short-lived identity token to a deployment job. Google checks its audience and claims against a Terraform-managed provider, then permits impersonation of the matching deployer account. The issuer is shared by all GitHub users, so numeric owner/repository IDs and event/ref/workflow restrictions are required.
- **Claims / attribute condition:** token fields describe the repository, workflow, event, and ref. A provider's Common Expression Language (CEL) condition must accept only the intended deployment job. A service-account IAM binding then grants that pool permission to impersonate one deployer.
- **Service agent:** a Google-managed service account that a Google service uses inside your project.

Facts:

- The owner has a personal Google account with no organization, so projects have no parent.
- Billing account ID and alert email are inputs.
- The GitHub repo is `jacob-rubin/chidock` (remote `https://github.com/jacob-rubin/chidock.git`).
- EP-05 defines `.github/workflows/ci.yml`, `.github/workflows/deploy-dev.yml`, and `.github/workflows/promote-prod.yml`. Only the latter two request Google credentials. Those paths and the `push` event/ref claims below are an interface contract; do not change them independently.
- Numeric GitHub IDs are required string inputs, obtained by a person. Names alone are insufficient because names can be reused.
- `.gitignore` (EP-00) already ignores `.terraform/`, `*.tfstate*`, `*.tfvars` (except `*.tfvars.example`), and `*_override.tf`.

## Plan of Work

**Common to both roots:**
- `versions.tf`: `required_version = ">= 1.9"`; `hashicorp/google` and `hashicorp/google-beta` `~> 7.0`; `hashicorp/random` `~> 3.6` (bootstrap only).
- All files formatted with `terraform fmt`.
- Every `google_project_service` has `disable_on_destroy = false`.
- Labels `app = "chidock"` where supported.

### `terraform/bootstrap`

- **`variables.tf`:** `billing_account_id` (string, required), `region` (default `us-central1`), `project_prefix` (default `chidock`), `environments` (default `["ops", "dev", "prod"]`).
- **`main.tf`:**
  - `random_id.suffix` (`byte_length = 2`).
  - `google_project.this` for each environment:
    - `project_id = "${var.project_prefix}-${each.key}-${random_id.suffix.hex}"`
    - `name = "ChiDock ${title(each.key)}"`
    - `billing_account = var.billing_account_id`
    - `labels = { app = "chidock", env = each.key }`
    - `deletion_policy = "PREVENT"`
    - no `org_id` or `folder_id`
  - Base APIs on every project: `serviceusage`, `cloudresourcemanager`, `cloudbilling`, `iam`, `iamcredentials` (`*.googleapis.com`). On ops only: `storage` and `billingbudgets`.
  - `google_storage_bucket.tfstate`:
    - `name = "chidock-tfstate-${random_id.suffix.hex}"`, in the ops project
    - `location = "US-CENTRAL1"`
    - `uniform_bucket_level_access = true`, `public_access_prevention = "enforced"`, `versioning { enabled = true }`
    - a lifecycle rule deleting noncurrent versions beyond 20 newer versions
    - `force_destroy = false`
- **`outputs.tf`:** `suffix`, `project_ids` (map env → id), `project_numbers` (map env → number), `ops_project_id`, `state_bucket`, `region`.
- **`backend.tf`:** `terraform { backend "gcs" { prefix = "bootstrap" } }` (the bucket is supplied with `-backend-config`).
- **`terraform.tfvars.example`:** `billing_account_id = "000000-000000-000000"`.

### `terraform/ops`

- **`backend.tf`:** `backend "gcs" { bucket = "chidock-tfstate-ef32", prefix = "ops" }`. (Revised 2026-11-07 in EP-08: the owner hardcoded the existing bucket, matching the environment roots; `init` no longer needs `-backend-config`.)
- **`variables.tf`:**

  | Variable | Default |
  | --- | --- |
  | `state_bucket` | required |
  | `region` | `us-central1` |
  | `github_owner` | `jacob-rubin` |
  | `github_repo` | `chidock` |
  | `github_repository_id` | required string, validated as nonempty decimal digits |
  | `github_owner_id` | required string, validated as nonempty decimal digits |

- **`main.tf`:**
  - `data "terraform_remote_state" "bootstrap"` (backend `gcs`, `bucket = var.state_bucket`, `prefix = "bootstrap"`). Locals: `ops_project_id`, `ops_project_number`, `dev_project_id`, `prod_project_id`.
  - Providers `google` and `google-beta`: `project = local.ops_project_id`, `region = var.region`, `user_project_override = true`, `billing_project = local.ops_project_id`.
  - APIs in ops: `artifactregistry`, `iam`, `iamcredentials`, `sts` (`*.googleapis.com`). Bootstrap already enables IAM and IAM Credentials; do not manage the same project/API pair in two roots. Ops owns only the additional API resources. Neither an ops secret nor a Google-managed build service agent is needed.
  - `google_artifact_registry_repository.chidock`:
    - `repository_id = "chidock"`, `format = "DOCKER"`, `location = var.region`
    - cleanup policies: `keep-recent` (`KEEP`, `most_recent_versions { keep_count = 30 }`) and `delete-old` (`DELETE`, `condition { tag_state = "ANY", older_than = "2592000s" }`)
    - `cleanup_policy_dry_run = false`. Promotion fails if old commit images have been cleaned up; EP-05 describes rebuilding through dev before retrying.
  - Service accounts in ops: `gha-deploy-dev` and `gha-deploy-prod`. CI checks have no Google service account.
  - IAM in ops:
    - Dev deployer: `roles/artifactregistry.writer` on this repository only.
    - Prod deployer: `roles/artifactregistry.reader` on this repository only.
    - Each deployer: no Token Creator on itself or on the other deployer. (Revised 2026-11-07 in EP-08: App Check smoke signing moved to each environment's `appcheck-smoke` account, so the original self grant was removed.)
    - No build log-writer role or Terraform state access is granted to either deployer.
  - `google_iam_workload_identity_pool.github` with `for_each` over `dev` and `prod`: `project = local.ops_project_id`, `workload_identity_pool_id = "github-${each.key}"`. Resources are global; keep them enabled for rollout.
  - `google_iam_workload_identity_pool_provider.github` in each matching pool: `workload_identity_pool_provider_id = "github"`, `oidc { issuer_uri = "https://token.actions.githubusercontent.com" }`. Leave `allowed_audiences` at the Google default; the auth action requests the provider's canonical audience. Map `google.subject = "assertion.sub"`, `attribute.repository_id = "assertion.repository_id"`, and `attribute.repository_owner_id = "assertion.repository_owner_id"`.
  - Both provider conditions require `assertion.repository_id == var.github_repository_id`, `assertion.repository_owner_id == var.github_owner_id`, and `assertion.event_name == 'push'`, with interpolated inputs quoted as CEL string literals. Append the environment-specific checks:

    | Pool | Ref condition | Workflow condition |
    | --- | --- | --- |
    | `github-dev` | `assertion.ref == 'refs/heads/main'` | `assertion.workflow_ref == '${var.github_owner}/${var.github_repo}/.github/workflows/deploy-dev.yml@refs/heads/main'` |
    | `github-prod` | `assertion.ref.matches('^refs/tags/v[0-9]+[.][0-9]+[.][0-9]+$')` | `assertion.workflow_ref == '${var.github_owner}/${var.github_repo}/.github/workflows/promote-prod.yml@' + assertion.ref` |

    GitHub claim names and comparison values are strings. The prod workflow additionally enforces the exact version regex before its authenticated job runs (EP-05). Reject PRs, other branches, other workflow paths, and other repositories even if they request an OIDC token. Do not base trust only on an environment `sub` claim.
  - A `google_service_account_iam_member` on each deployer grants `roles/iam.workloadIdentityUser` to `principalSet://iam.googleapis.com/projects/${local.ops_project_number}/locations/global/workloadIdentityPools/github-${each.key}/attribute.repository_id/${var.github_repository_id}`. Bind dev's pool only to dev's account, and prod's pool only to prod's account. Depend on the matching provider being created; do not grant a pool-wide wildcard principal or cross-environment impersonation.

- **`outputs.tf`:** preserve `ops_project_id`, `artifact_registry_repo` (the image prefix), `artifact_registry_repository_id` (`chidock`), `artifact_registry_location`, and `deployer_service_accounts` (map `dev`/`prod` to email). Add `workload_identity_providers` (map `dev`/`prod` to each provider's full `.name`, including the ops project number). No CI account or connection-enabled output remains.
- **`terraform.tfvars.example`:** `state_bucket`, `github_owner = "jacob-rubin"`, `github_repo = "chidock"`, and commented numeric string examples for the two required IDs. Real Firebase app IDs are not ops Terraform inputs.

### `terraform/README.md`

Include these sections:

1. Overview: three projects, roots, and apply order bootstrap → ops → envs/dev and envs/prod.
2. Prerequisites: Terraform, gcloud, GitHub CLI (`gh`), human login, billing account ID, numeric repository/owner ID lookup.
3. Bootstrap: local first apply and state migration.
4. Ops: one apply creates the registry and deployment identities; no GitHub credential secret or external app installation.
5. GitHub Actions configuration: common repository variables `GCP_REGION` from bootstrap `region` and `AR_REPO` from ops `artifact_registry_repo`; map `workload_identity_providers` to `GCP_DEV_WIF_PROVIDER` / `GCP_PROD_WIF_PROVIDER` and `deployer_service_accounts` to `GCP_DEV_DEPLOYER_SA` / `GCP_PROD_DEPLOYER_SA`. EP-07 adds target project and Firebase app variables after creating those resources. Use repository variables under Settings → Secrets and variables → Actions → Variables; no GitHub environment approval gate is required.
6. Environments placeholder for EP-07.
7. Troubleshooting: wrong numeric IDs, provider audience, event/ref/workflow claim mismatch, pool bound to wrong deployer, IAM propagation delay, API enablement, project collision, quota project errors. Do not log raw OIDC/access tokens. For a Firebase signing error, check the explicit signer and self Token Creator binding; never add a private key as a workaround.

Use the exact human commands below. All GitHub configuration changes remain human steps.

## Concrete Steps

Agent (no credentials needed; `init -backend=false` only downloads providers):

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-06-terraform-bootstrap-and-ops
terraform version                      # >= 1.9
# write files
terraform fmt -recursive terraform
for d in terraform/bootstrap terraform/ops; do
  terraform -chdir=$d init -backend=false -input=false && terraform -chdir=$d validate
done
for d in terraform/bootstrap terraform/ops; do
  terraform -chdir=$d providers lock -platform=darwin_arm64 -platform=linux_amd64
done
```

Expected: `Success! The configuration is valid.` for both roots. Commit `.terraform.lock.hcl` in both. If the sandbox has no network for provider downloads, request it; if still unavailable, mark the plan `blocked` with that reason.

**Human steps** (record them verbatim in `terraform/README.md`; the agent must not run them):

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

# 2. Read GitHub IDs (requires the person's GitHub CLI login)
gh auth login
gh api repos/jacob-rubin/chidock --jq '{repository_id: (.id | tostring), owner_id: (.owner.id | tostring)}'

# 3. Ops: set state_bucket, github_repository_id, and github_owner_id in the ignored tfvars
cd ../ops
cp terraform.tfvars.example terraform.tfvars
terraform init
terraform apply
terraform output artifact_registry_repo
terraform output workload_identity_providers
terraform output deployer_service_accounts
# Copy these outputs into repository variables as described above.
# EP-07 / EP-08 supply project IDs and Firebase app IDs before the first deploy.
```

## Validation and Acceptance

1. `terraform fmt -check -recursive terraform` exits 0.
2. `terraform validate` succeeds in `terraform/bootstrap` and `terraform/ops` (after `init -backend=false`).
3. Static review recorded in the pull request:
   - No `org_id` or `folder_id`; project IDs use the random suffix; the bucket has versioning and uniform access.
   - Numeric repository/owner IDs are required; both provider conditions include those IDs and the push event.
   - Dev accepts only its workflow on `main`; prod accepts only its workflow on version-tag refs. Conditions and workflow paths agree with EP-05.
   - The two pools and deployer bindings are isolated; no PR identity or other pool can impersonate a deployer.
   - Registry access is repo-scoped: dev writer, prod reader. Self Token Creator bindings have no cross-account grant.
   - Neither deployer has owner/editor, Terraform/state, or a CI logging role. No legacy build resource, connection secret, or duplicate API ownership remains.
4. `terraform/README.md` contains every human command above, the complete variable handoff, and the numeric ID lookup.
5. After a human applies (recorded later in EP-08): three projects exist, the bucket holds bootstrap and ops state, the registry exists, and both providers and deployers exist. Workflow authentication and denied-ref scenarios are validated in EP-08.

## Idempotence and Recovery

- `terraform apply` is repeatable.
- If bootstrap fails mid-way, re-run `terraform apply`; the local state (before migration) tracks what was created.
- Never delete `terraform.tfstate` before the migration completes.
- If a project ID is taken, `terraform apply -replace=random_id.suffix` picks a new suffix (only before anything else depends on it).
- Projects use `deletion_policy = "PREVENT"`; deleting one requires changing that deliberately.
- To stop new federated deployments, a person sets the affected provider's `disabled = true` in Terraform and applies ops. Existing short-lived tokens can remain valid until expiry; images and running workloads are unaffected. Restore the provider after correcting trust or IAM. Account for IAM propagation before retrying a workflow.

## Artifacts and Notes

Expected outputs after a human applies bootstrap (example values):

```text
ops_project_id = "chidock-ops-4f2a"
project_ids = { dev = "chidock-dev-4f2a", ops = "chidock-ops-4f2a", prod = "chidock-prod-4f2a" }
state_bucket = "chidock-tfstate-4f2a"
```

Versions (2026-11-06): Terraform 1.17.1 (darwin_arm64); `hashicorp/google` 7.46.2, `hashicorp/google-beta` 7.46.2, `hashicorp/random` 3.9.1. Lock files carry `darwin_arm64` and `linux_amd64` hashes.

Red (before implementation), from `terraform -chdir=terraform/<root> test`:

```text
bootstrap (stub main.tf/outputs.tf):
  run "creates_suffixed_projects_without_a_parent"... fail   (5 of 8 assertions)
  run "enables_base_apis_everywhere_and_state_apis_on_ops"... fail
  run "creates_a_versioned_private_state_bucket_in_ops"... fail
  run "exposes_outputs_for_later_roots"... fail
  run "requires_an_ops_environment"... fail   (validation temporarily removed: Missing expected failure)
ops (stub resources, no validations):
  7 runs fail on assertions or "Missing expected failure"; after implementing everything except the owner/repo validation:
  run "rejects_names_that_could_break_the_trust_condition"... fail
    The checkable object, var.github_owner, was expected to report an error but did not.
```

Green:

```text
$ terraform fmt -check -recursive terraform        # exit 0
$ terraform -chdir=terraform/bootstrap validate    # Success! The configuration is valid.
$ terraform -chdir=terraform/ops validate          # Success! The configuration is valid.
$ terraform -chdir=terraform/bootstrap test        # Success! 5 passed, 0 failed.
$ terraform -chdir=terraform/ops test              # Success! 8 passed, 0 failed.
```

Rename checks: `git grep -n -w infra -- . ':!pnpm-lock.yaml'` matches only the notes that record the rename (the index's 2026-11-06 revision and this plan's Progress, Decision Log, and Artifacts); all 11 plans keep 12 required sections; 72 relative Markdown links resolve after merging the latest `main`; `pnpm lint` passes.

Static review (Validation item 3):

- No `org_id` or `folder_id`; project IDs and the bucket use `random_id.suffix`; the bucket has versioning, uniform access, enforced public access prevention, and `force_destroy = false`.
- `github_repository_id` and `github_owner_id` are required and digits-only; both provider conditions start with those IDs and `assertion.event_name == 'push'` (asserted as exact strings in `tests/ops.tftest.hcl`).
- Dev accepts only `jacob-rubin/chidock/.github/workflows/deploy-dev.yml@refs/heads/main` on `refs/heads/main`; prod accepts only `promote-prod.yml@` plus a `refs/tags/vMAJOR.MINOR.PATCH` ref, matching EP-05.
- Pools `github-dev` and `github-prod` each bind `roles/iam.workloadIdentityUser` only on their own deployer, through a principalSet filtered by `attribute.repository_id`; no wildcard principal exists.
- Registry roles are repository-scoped (dev writer, prod reader). Deployers hold no Token Creator grants in ops; each environment grants its deployer Token Creator on that environment's `appcheck-smoke` signer (EP-08).
- No owner/editor, project-level IAM, bucket IAM, logging, or build roles; no secret, connection, or build resources; ops does not manage `iam` or `iamcredentials` APIs.
- `terraform/README.md` contains all 28 human command lines verbatim (checked line by line) and maps all six GitHub repository variables.

## Interfaces and Dependencies

- **Depends on:** EP-00 ignore rules. It does not depend on EP-05 workflow files existing; provider conditions reference their intended paths.
- **Provides to EP-07 via remote state:** bootstrap `project_ids`, `project_numbers`, `ops_project_id`, `state_bucket`, `region`; ops `artifact_registry_repo`, `artifact_registry_repository_id`, `artifact_registry_location`, `deployer_service_accounts`.
- **Provides to EP-05 / EP-08:** `workload_identity_providers` and deployer emails, plus the exact event/ref/workflow trust conditions and GitHub variable mappings above. Workflows own their triggers; Terraform owns Google Cloud trust and IAM.
- **Human inputs:** billing account ID and numeric GitHub repository/owner IDs. Environment outputs provide target project IDs and Firebase app IDs later; these are GitHub variables rather than ops Terraform inputs.
- **Implementation references:** [Google federation setup](https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines) and [Google GitHub auth action](https://github.com/google-github-actions/auth). Verify the installed provider supports the planned fields and document any compatible adjustments.
