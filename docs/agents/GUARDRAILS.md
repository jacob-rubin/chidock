# Guardrails

These rules protect user privacy, cloud accounts, and the service boundaries. They apply to code, tests, scripts, and anything committed to the repo.

## Privacy

Never log coordinates, search queries, destinations, or full request URLs, in code or in test output committed to the repo. Request logs carry only method, route pattern, status code, and latency.

## Cloud credentials

Never run commands that need Google Cloud, GitHub, Apple, or billing credentials to create, change, or delete anything: `terraform apply`, `terraform init` against the GCS backend, `gcloud` commands that create, update, delete, or set IAM, secret changes, pushing release tags, or `gh` commands that change GitHub state other than opening your own pull request. Write such commands into a clearly marked **Human steps** block in the plan or handoff (and in `terraform/README.md` where relevant) for a person to run.

**Exception for dev CLI deployments:** Coding agents may run `pnpm deploy:dev <api|refresh|all>` without asking. Prod deployments, `terraform apply`, IAM/secret changes, and all other mutating `gcloud` or `gh` commands remain forbidden, even when the signed-in account has permission to run them. See [DEPLOYMENT.md](DEPLOYMENT.md).

Read-only inspection is allowed: `gcloud` `describe`, `list`, and `get-iam-policy` commands, and `gh` `view`/`list` commands. Use them to verify applied infrastructure. Never read secret values (for example `gcloud secrets versions access`).

## Terraform toggles

Do not add on/off switches to Terraform: no boolean `*_enabled` inputs, no `count = var.x ? 1 : 0`, and no `paused` or `disabled` arguments driven by a variable. Everything Terraform declares is always enabled. To stop something temporarily, a person pauses or disables it in the console, and the next apply restores it. Inputs that pick a value, such as deletion protection, a provider, or a cadence, are settings, not toggles.

## Secrets

Never commit secrets, `.env` files, Terraform state, or `*.tfvars` files with real values (`*.tfvars.example` is fine).

### Fresh worktrees

Start with tracked files and `pnpm install`. Use `.env.example`, `mobile/.env.example` and the relevant Terraform root's `terraform.tfvars.example` for setup. A person supplies any required private values locally. Leave automatic copying disabled in `.worktreeinclude`. Never transfer another checkout's environment, variable files or secrets.

## Service boundaries

The API service only reads the database and never calls Divvy; only the refresh service writes station data or calls Divvy. See [ARCHITECTURE.md](../ARCHITECTURE.md).

Deployment identities follow the same boundary: the GitHub Actions deployers have no database access and never call Divvy.
