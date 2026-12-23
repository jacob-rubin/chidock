# Deployment

Read this before deploying anything. Agents may deploy to dev on their own. Agents never deploy to prod.

| Environment | Project | Who deploys | How |
| --- | --- | --- | --- |
| dev | `chidock-dev-ef32` | Agents, people, and GitHub Actions | `pnpm deploy:dev <api\|refresh\|all>`, or a merge to `main` |
| prod | `chidock-prod-ef32` | GitHub Actions only | The **Deploy Prod** job in `deploy-dev.yml`, after dev passes on a merge to `main` |

For missing or failed runs use [read-only deployment diagnostics](../../.agents/skills/debug-deployment/SKILL.md).

## Dev

Run `pnpm deploy:dev <api|refresh|all>` whenever it helps you build or debug a backend change. You do not need to ask first. Always use this script: it impersonates `cli-deploy-dev@chidock-dev-ef32.iam.gserviceaccount.com`, which has no access to `chidock-ops-ef32` or `chidock-prod-ef32`. Do not run `gcloud run deploy` with the signed-in user's credentials, even against dev.

## Prod

The signed-in Google or GitHub account may have enough access to change prod. That access is not permission to use it. Never do any of these:

- Deploy to a prod service, change its settings, or move its traffic, whether with `gcloud`, the console, or another tool.
- Impersonate `github-deploy-prod` or any other account that can change prod.
- Run `terraform apply` or `terraform/scripts/apply.sh`. With no argument, the script applies prod too.
- Merge to `main`, push to it, or rerun a **Deploy backend** job. Each of these can start a prod deployment.

To get a change to prod, open a pull request and let a person merge it. If prod needs a rollback or an urgent fix, give the person the commands from [Rollback](../../terraform/README.md#rollback) to run.

Read-only checks of prod are allowed, as described in [GUARDRAILS.md](GUARDRAILS.md#cloud-credentials).
