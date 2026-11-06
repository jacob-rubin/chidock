# Guardrails

These rules protect user privacy, cloud accounts, and the service boundaries. They apply to code, tests, scripts, and anything committed to the repo.

## Privacy

Never log coordinates, search queries, destinations, or full request URLs, in code or in test output committed to the repo. Request logs carry only method, route pattern, status code, and latency.

## Cloud credentials

Never run commands that need Google Cloud, GitHub, Apple, or billing credentials: `terraform apply`, `terraform init` against the GCS backend, `gcloud` commands that call Google APIs, secret changes, or `gh` commands that change GitHub state other than opening your own pull request. Write such commands into a clearly marked **Human steps** block in the ExecPlan (and in `terraform/README.md` where relevant) for a person to run.

## Secrets

Never commit secrets, `.env` files, Terraform state, or `*.tfvars` files with real values (`*.tfvars.example` is fine).

## Service boundaries

The API service never writes Firestore and never calls Divvy; only the refresh job does. See [ARCHITECTURE.md](../ARCHITECTURE.md).
