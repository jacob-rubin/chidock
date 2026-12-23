---
name: debug-deployment
description: Investigate missing or failed ChiDock GitHub Actions backend deployments, dev CLI deploy failures and Codemagic TestFlight builds. Use for read-only diagnosis and handoff.
---

# Diagnose delivery without changing it

Read [deployment](../../../docs/agents/DEPLOYMENT.md) and [guardrails](../../../docs/agents/GUARDRAILS.md). Diagnosis is read-only. Do not trigger or rerun jobs, redeploy, change traffic, impersonate identities, merge, apply Terraform or access secrets. Never dump logs, credentials, request URLs or rider data.

Identify the commit, environment, pipeline and first failed step. Check the prerequisite of any skipped job. For Actions, use filtered metadata from the repo root.

```sh
gh run list --workflow deploy-dev.yml --branch main --limit 10 --json databaseId,headSha,status,conclusion
gh run view <run-id> --json jobs --jq '.jobs[] | {name,conclusion,failed:[.steps[] | select(.conclusion=="failure") | .name]}'
```

- **No run.** Compare changed paths with [backend triggers](../../../.github/workflows/deploy-dev.yml) and [Codemagic filters](../../../codemagic.yaml). A feature PR runs checks. A qualifying push to main starts delivery. A local dev CLI deploy has no Actions run.
- **Checks or builds.** Reproduce Node failures with `pnpm check --changed` on the relevant branch or `pnpm check` for the full local suite. Use `pnpm check terraform` for mocked infrastructure failures. Check image build context and entrypoint. Never run deployed end-to-end tests locally.
- **Identity or configuration.** Compare the job event, workflow, branch and environment to [provider conditions](../../../terraform/ops/deployers.tf). Dev CLI uses the isolated dev account. Distinguish missing settings from rejected federation and App Check signing. People handle IAM and credentials.
- **Smoke, freshness or traffic.** Use a permitted `gcloud run services describe` with the explicit project, region and a narrow `--format` for revision names and traffic percentages. A ready candidate may have no traffic. Check the refresh update, five-minute freshness wait, API switch and restore step separately. Confirm rollback from observed traffic before claiming recovery. Hand off [rollback](../../../terraform/README.md#rollback) or [troubleshooting](../../../terraform/README.md#troubleshooting) to the owner.
- **TestFlight.** Separate build, signing, upload and on-device App Attest failures. Follow the [release runbook](../../../docs/runbooks/ios-release.md#troubleshooting) using sanitized evidence. Leave account and signing work to the owner.

Report the commit and stage, confirmed impact, evidence, remaining uncertainty and next safe action. Flag human steps explicitly.
