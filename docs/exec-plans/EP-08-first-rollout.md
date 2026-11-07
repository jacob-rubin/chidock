# EP-08: First rollout to dev and prod

- **Depends on:** EP-05, EP-07
- **Branch:** `codex/ep-08-first-rollout`
- **Owns:** `terraform/scripts/**`
- **May also edit:** `terraform/README.md` (add "First rollout", "Verify", and "Rollback" sections); the `lifecycle.ignore_changes` lists in `terraform/modules/environment/*.tf` (only fields shown to change during image deployment)
- **Human steps:** Yes. A person applies infrastructure, configures GitHub Actions, runs credentialed checks, and reports results; the agent prepares the runbook and verification script.

## Purpose / Big Picture

Prove that Terraform (EP-06/EP-07), GitHub Actions (EP-05), and the application work together. Dev refreshes Divvy station data every 5 minutes (prod every minute) and serves App Check-protected API requests. A version tag promotes the same API and job image digests to prod, without rebuilding or waiting for approval.

The agent prepares a read-only verification script and the runbook, opens the runbook pull request, and records the person's results and any narrowly scoped drift fixes. The agent never applies infrastructure, configures GitHub settings, pushes release tags, or runs credentialed cloud commands.

## Progress

- [x] (2026-11-06 20:05Z) Created `codex/ep-08-first-rollout` from up-to-date `main` (`c3519c4`). EP-05 and EP-07 are `in progress` only because their remaining items are this plan's human steps; the owner approved proceeding (see Decision Log).
- [x] (2026-11-06 20:20Z) Wrote read-only `terraform/scripts/verify-env.sh` and its credential-free harness `terraform/scripts/test-verify-env.sh`, run by `scripts/ci/check.sh`. Red: 58 of 92 checks failed against an argument-only stub. Green: 92 of 92; shellcheck clean.
- [x] (2026-11-06 20:33Z) Wrote `terraform/README.md` First rollout, Verify (including federation probes), and Rollback sections, plus Troubleshooting entries.
- [x] (2026-11-06 20:35Z) Committed `125971d` with the owner's approval, pushed the branch, and opened [PR #17](https://github.com/jacob-rubin/chidock/pull/17) against `main`; index status `in progress`; human steps handed off in `terraform/README.md` First rollout.
- [ ] (Human) Steps 1–4: login, bootstrap, ops federation/registry, paused environments, Actions variables.
- [x] (2026-11-07 04:14Z) (Human) Step 5: dev deployment from `main` with authenticated smoke passed in [deploy-dev run 42336375962](https://github.com/jacob-rubin/chidock/actions/runs/42336375962) (attempt 2) on `00cf2bd416881eecf51d399d4882de16db669e1a`, after the owner applied both environments and set the signer variables. The README's step 5 image and runtime checks (`/health` version, failing-feed execution, image inspection) are still unrecorded. Evidence is in Artifacts.
- [x] (2026-11-06 21:06Z) Step 5 blocker fixed in [PR #18](https://github.com/jacob-rubin/chidock/pull/18): dev smoke failed `FAIL healthz: expected 200 with ok: true, got 404` because Cloud Run's front end reserves `/healthz`. The API now serves `/health` for clients and smoke, and keeps a hidden `/healthz` for the startup probe. See Decision Log and Artifacts.
- [x] (2026-11-07 03:49Z) Second step 5 blocker fixed on `codex/appcheck-smoke-signer`: dev smoke failed `FAIL app-check-token: token minting failed (app-check/permission-denied)`. Each environment now has an `appcheck-smoke` signer that smoke impersonates. Needs human environment applies, two new repository variables, and a dev rerun. See Decision Log and Artifacts.
- [ ] (Human) Steps 6–8: enable dev refresh, verify, check drift, and test the stale-data alert.
- [ ] (Human) Step 9: verify federation rejection and promotion failure behavior.
- [ ] (Human) Step 10: tag `v0.1.0`, verify identical prod digests, enable prod refresh, verify prod and drift.
- [ ] Record evidence and fixes; set status `done` only when human acceptance passes.

## Surprises & Discoveries

The original three-minute execution check, five-minute snapshot check, and ten-minute alert exercise assumed one-minute dev refreshes. Verification must use the effective EP-07 interval and the fifteen-minute dev absence threshold.

- `scripts/ci/build-image.sh` sets `BUILDER='gcr.io/buildpacks/builder:google-24'`, a mutable tag, although EP-05's Decision Log records pinning `gcr.io/buildpacks/builder@sha256:96afc55c...`. The file belongs to EP-05, so it is unchanged here. The runbook records the digest that `pack` actually pulled (the `Digest: sha256:...` log line) as rollout evidence. Pinning the digest needs a follow-up change in EP-05's paths.
- Prod refreshes every minute and an execution takes several seconds, so the newest execution is often still running when the script reads the list. Treating a running execution as "newest" would fail healthy prod regularly; the script judges the most recently finished execution instead.
- The API service has no Terraform `traffic` block, and `deploy.sh` uses plain `gcloud run deploy`. After a rollback with `update-traffic --to-revisions`, traffic stays pinned, so the next deployment's revision would get no traffic and its smoke test would hit the pinned revision. The Rollback section releases the pin by redeploying the good digest and routing to latest.
- The Codex sandbox cannot write to `.git` (`cannot lock ref ... Operation not permitted`); branch creation ran with approved escalation.
- The first dev smoke run (after the four missing project/app ID variables were set) failed with `FAIL healthz: expected 200 with ok: true, got 404`. A read-only probe of the dev service showed `/healthz` returning Google's HTML 404 page, while `/no-such-route` returned the app's JSON `NOT_FOUND` and `/v1/stations/nearby` the app's 401 `APP_CHECK_REQUIRED`. Google's front end reserves some paths ending in `z` on `run.app` URLs and never forwards them to the container. The startup probe on `/healthz` still passes because probes reach the container directly.
- The next dev run passed `health` and `app-check-required`, then failed `FAIL app-check-token: token minting failed (app-check/permission-denied)`. Read-only checks showed the deployer had every intended grant: `roles/firebaseappcheck.admin` and `roles/run.developer` in dev, and self Token Creator in ops. Dev audit logs held no denials. Firebase Admin 14.5.0 signs the custom token as `serviceAccountId` and calls `exchangeCustomToken` with the same credential. It reports `permission-denied` for a denial in either step. Firebase documents that the exchange accepts only custom tokens signed by a service account in the app's project, and the deployers live in ops. Requests made as an ops account may also be checked against ops, where the App Check API is disabled. The smoke script hides raw server text by design, so which check failed was not observed.

## Decision Log

- Decision: merge the runbook before recording rollout results; use follow-up commits for any proven drift fixes. Rationale: the documented rollout must match the configuration on `main`. Date: 2026-10-13.
- Decision: replace the previous pipeline rollout with GitHub Actions, repository configuration variables, and keyless deployer impersonation. Rationale: owner revised CI/CD on 2026-10-16; implementation remains not started. Date: 2026-10-16.
- Decision: authenticated smoke is required in both environments; remove the earlier unauthenticated-only fallback. Rationale: EP-07 provisions Firebase app IDs before deployment and EP-05 supplies an explicit federated credential adapter. A missing permission is a rollout failure to fix. Date: 2026-10-16.
- Decision: keep Terraform applies manual, and promote version tags without a GitHub environment approval gate. Rationale: owner confirmed these choices. Date: 2026-10-16.
- Decision: verify Google's Buildpacks images built by `pack` on GitHub-hosted runners, including any real build/runtime checks deferred from EP-05 for missing local tools. Record the pinned builder and `pack` versions with the digest evidence. Rationale: owner's 2026-11-01 build-method revision; registry, federation, rollout, promotion, and Terraform resources remain as planned. This is documentation only; no rollout evidence or completed progress is implied. Date: 2026-11-01.

- Decision: align rollout verification with EP-07's five-minute dev schedule and one-minute prod schedule, reading the effective refresh interval and stale threshold from Terraform outputs. Rationale: owner requested lower dev background usage and costs; fixed one-minute assumptions would fail on healthy dev data. EP-07 and the plan index are included in this documentation revision to keep the infrastructure and rollout contracts consistent. Date: 2026-11-06.

- Decision: start EP-08 although EP-05 and EP-07 are `in progress` in the index, and leave their rows unchanged. Rationale: their code is merged and their remaining items (real image builds, GitHub variables, rollout evidence) are EP-08's human steps; the owner explicitly approved overriding PLANS.md rule 1 for this case. Date: 2026-11-06.
- Decision: run `terraform/scripts/test-verify-env.sh` from `scripts/ci/check.sh`, an EP-05 path outside this plan's ownership. Rationale: owner requested it so the cadence and timestamp rules cannot regress unnoticed. Date: 2026-11-06.
- Decision: the execution check ignores executions without `status.completionTime` and judges the one that finished most recently (sorted by completion time); that one must have `Completed=True`. A newer failure still fails even if an older success exists. Rationale: see Surprises; a running execution says nothing about health. Date: 2026-11-06.
- Decision: read the region from the bootstrap `region` output, force `SMOKE_EXPECT_APP_CHECK=true`, and pass the smoke test's own 600-second snapshot limit (the API's stale flag). Rationale: one source of truth for region; an exported shell variable must never downgrade smoke; the stricter cadence limit is already enforced by the Firestore check, and repeating it in smoke would make the result depend on API caching. Date: 2026-11-06.
- Decision: the Firestore token reaches `curl` through `-H @-` on stdin, and the script discards raw `gcloud`/`curl` errors, printing only check names and reasons. Rationale: tokens must never appear in process arguments, and raw SDK errors must not be logged. Date: 2026-11-06.
- Decision: prove "job fails against an unreachable feed" in dev with a one-execution `--update-env-vars` override before the scheduler is enabled, and leave promotion negative cases to the local `test-promotion.sh` harness. Rationale: neither path changes stored configuration or creates permanent release tags. Date: 2026-11-06.
- Decision: serve the public health check at `/health` and keep `/healthz` as a route hidden from OpenAPI, used only by the Terraform startup probe. Rename the smoke check output to `health`. Leave the probe path unchanged. Rationale: `/healthz` is unreachable through Cloud Run's front end (see Surprises). Moving the probe would need a Terraform apply ordered after the image deploy, and it would break rollbacks to older images that only serve `/healthz`. The owner asked for the smoke failure to be fixed, so this edits paths outside EP-08 (`services/api/src/routes/health.ts`, API tests, `services/api/scripts/smoke/checks.ts`, `docs/api/openapi.json`, TD-14, EP-05's smoke contract text, and the `test-verify-env.sh` stub output) on the checked-out branch, per GIT.md. Date: 2026-11-06.
- Decision: add an `appcheck-smoke` service account to each environment project. It gets `roles/firebaseappcheck.admin`, Token Creator for the deployer and for itself, and an `appcheck_smoke_service_account` output. Smoke impersonates it through google-auth-library `Impersonated` (300 s), so signing and the exchange both run as an environment-project account. The workflows read the new `GCP_DEV_APPCHECK_SIGNER_SA` and `GCP_PROD_APPCHECK_SIGNER_SA` variables, and `verify-env.sh` reads the environment output instead of ops. The deployer loses `roles/firebaseappcheck.admin`. Ops is unchanged; the deployer's self Token Creator binding there is now unused and can be removed in a later ops change. Rationale: this covers both plausible causes (see Surprises) without enabling App Check in ops. The owner approved the plan, so edits outside EP-08's paths follow GIT.md: module IAM, outputs, and tests; environment outputs and tests; `test_roots.py`; both workflows; the smoke credential and its tests; and EP-05's contract text. Date: 2026-11-07.
- Decision: clean up after the signer change. Remove ops `deployer_self_token_creator`, which nothing uses since smoke impersonates `appcheck-smoke`, and which let each deployer sign tokens as itself. Raise the signer token lifetime from 300 to 600 seconds: google-auth-library refreshes tokens within five minutes of expiry, so a 300-second token was replaced on every Firebase request. Rationale: owner requested the cleanup; removing a grant tightens least privilege, and the ops change needs a human apply. A Terraform assertion cannot reference a removed resource, so a one-off state check of the mocked ops `terraform test` run served as the red/green check (see Artifacts). Date: 2026-11-07.
- Decision: hardcode `bucket = "chidock-tfstate-ef32"` in `terraform/ops/backend.tf` and drop `-backend-config` from the ops `init` commands; the ops `terraform.tfvars.example` now uses the same bucket for its bootstrap remote-state read. Bootstrap keeps `-backend-config` because it starts with local state before the bucket exists. Rationale: owner request; this matches the environment roots, and `test_roots.py` now checks the ops backend like the environment backends. Edits outside EP-08's paths (`terraform/ops`, `test_roots.py`, EP-06 text) follow GIT.md for owner-requested changes. Date: 2026-11-07.

## Outcomes & Retrospective

Agent milestone on 2026-11-06: the verification script, its harness (in CI), and the rollout, verification, and rollback runbook are written and checked without credentials. Live rollout has not started; every human checkbox stays unchecked until the owner reports results. No `ignore_changes` additions were made because no drift has been observed yet.

The 2026-11-06 documentation revision aligned verification and alert testing with five-minute dev refreshes.

## Context and Orientation

Expected inputs after dependencies are implemented:

- The API and refresh job build with `scripts/ci/build-image.sh <api|refresh-job> <image-reference> <commit-sha>`, using `pack` and Google's pinned builder on GitHub-hosted runners with a Docker daemon. EP-05 stages the full pnpm workspace, builds compiled shared code, and selects separate service launch commands. The API's full commit SHA is embedded as `APP_VERSION`. There is no Dockerfile or Cloud Build service.
- `.github/workflows/ci.yml` runs `pr-checks`; `deploy-dev.yml` checks, builds, pushes SHA-tagged images, deploys digest references, executes refresh, and smoke-tests; `promote-prod.yml` validates a version tag and a successful dev run for its SHA, then promotes existing digests without rebuilding.
- `terraform/bootstrap` creates the projects and state bucket. `terraform/ops` creates Artifact Registry, separate `github-dev` / `github-prod` WIF pools/providers, and `gha-deploy-dev` / `gha-deploy-prod` service accounts. `terraform/envs/dev` and `terraform/envs/prod` create the runtime resources, Firebase apps, alerts, budgets, and initially paused scheduler.
- `terraform/README.md` documents all four roots. Nothing should be assumed applied until the person confirms it.

**OIDC / WIF** means GitHub issues a short-lived job identity that Google checks before allowing service-account impersonation. The provider condition is restricted to numeric repository/owner IDs and the workflow/event/ref contract in EP-06. Identity resources are global; application resources use `us-central1`.

`api_url`, `project_id`, `firebase_ios_app_id`, `refresh_interval_minutes`, and `snapshot_stale_after_seconds` are environment outputs. The last two describe the effective EP-07 cadence and stale-alert settings; they are not additional GitHub Actions variables. Ops outputs `artifact_registry_repo`, `workload_identity_providers`, and `deployer_service_accounts`; bootstrap outputs `region`. These populate repository-level Actions variables. No stored Google key or GitHub token is part of deployment configuration; workflow GitHub API reads use the built-in `GITHUB_TOKEN`.

## Plan of Work

1. **`terraform/scripts/verify-env.sh <dev|prod>`**, bash with `set -euo pipefail`, accepts only those two arguments and performs read-only checks with the person's credentials. Read project ID, API URL, Firebase app ID, scheduler name, `refresh_interval_minutes`, `snapshot_stale_after_seconds`, and the App Check signer `appcheck_smoke_service_account` from the chosen env root. Print only PASS/FAIL names, counts, and ages:
   - Scheduler (using the `scheduler_job_name` output, currently `station-refresh-every-minute`) is `ENABLED` and its cron matches the interval output: `*/5 * * * *` in dev and `*/1 * * * *` in prod. The legacy resource name does not determine its cadence.
   - The newest job execution completed successfully less than `refresh_interval_minutes * 60 + 120` seconds ago (7 minutes in dev, 3 minutes in prod) (`gcloud run jobs executions list --job=station-refresh --region=us-central1 --project=<project> --limit=5`).
   - A masked Firestore REST get of `stations/latest` returns `stationCount >= 1500` and `fetchedAt` younger than `refresh_interval_minutes * 60 + 240` seconds (9 minutes in dev, 5 minutes in prod). Request only `stationCount` and `fetchedAt`; never print coordinates or full response bodies.
   - A read-only list of `snapshots` returns at least one document; mask content so station coordinates are not printed.
   - Run `API_URL=... GCP_PROJECT_ID=... FIREBASE_IOS_APP_ID=... SMOKE_SERVICE_ACCOUNT=<appcheck-smoke email> pnpm --filter @chidock/api smoke`. The script uses the EP-05 credential adapter, impersonates the signer, and performs authenticated checks. The operator's ADC must have Token Creator on the environment's `appcheck-smoke` account, in addition to the read permissions above. Document this prerequisite; if absent, the owner must arrange a narrowly scoped Terraform-managed grant before running local verification. Never silently downgrade the smoke checks.

   Exit non-zero if any check fails. API requests must not log full URLs, coordinates, search text, raw SDK errors, or tokens. Define parsing of returned timestamps and missing values explicitly in the script; missing data is FAIL rather than a success with empty output. Reject invalid interval/stale-threshold outputs and future timestamps. Require the stale threshold to be at least the snapshot verification age limit; defaults are 900 seconds in dev and 300 seconds in prod, with a strict younger-than comparison. Verify timestamp boundaries with credential-free command stubs: healthy dev data six minutes old passes, data at or beyond each execution/snapshot age limit fails, the newest failed execution fails even if an older success exists, and a mismatched scheduler cron fails. Observe focused failures before implementing the script, then passing checks afterward.

2. **`terraform/README.md`**: include the concrete steps below; variable sources; GitHub workflow URLs/run IDs and rerun commands; and troubleshooting for federation, API enablement, self-signing, App Check, and missing images. Include a human-only negative trust probe procedure as described in step 9. Explain that merges before infrastructure/variables exist may have failed deployment runs; after setup, rerun the appropriate existing `main` run.

3. **Rollback**: show how to list prior API revisions and job digests; move API traffic to the previous revision with `gcloud run services update-traffic chidock-api --to-revisions=<REVISION>=100`; update `station-refresh` to the recorded previous digest. Include region and project on every command. A failed smoke does not automatically restore either resource, and a partly completed deployment may have changed one or both. Pause refresh through `refresh_schedule_enabled = false` and a manual Terraform apply. Do not move/re-push release tags. To stop new deployments, the owner can disable the relevant WIF provider through Terraform; existing short-lived tokens may remain valid until expiry.

4. **Evidence and drift fixes**: record the person's results, commit SHA, both digests, workflow run IDs, dev image manifest, pinned Google builder digest, `pack` version, actual Buildpacks/runtime checks deferred from EP-05, alert timing, and Terraform no-change output here. Add only fields proven to drift to the allowed `ignore_changes` lists, with a reason; never exclude whole templates or runtime environment variables.

## Concrete Steps

Agent, from the repo root:

```sh
git switch main && git pull --ff-only
git switch -c codex/ep-08-first-rollout
# Write the verification script and terraform/README.md sections.
bash -n terraform/scripts/verify-env.sh
# If installed, shellcheck must pass:
shellcheck terraform/scripts/verify-env.sh
```

Merge the runbook PR, then hand the following **Human steps** to the owner. All commands run from the repo root unless explicitly stated. Do not repeat applies already completed; inspect their outputs instead.

```sh
# 1. Tools and login
brew install hashicorp/tap/terraform gh
brew install --cask google-cloud-sdk
# Java 21 is needed only for local integration tests; Actions installs it separately.
gcloud auth login
gcloud auth application-default login
gh auth login

# 2. Follow terraform/README.md Bootstrap: create projects/state bucket, migrate state, set quota project.
# 3. Follow Ops: obtain numeric GitHub IDs; apply registry, WIF, deployers.
#    Follow Environments: apply dev and prod with refresh_schedule_enabled = false.

# 4. Set all ten repository variables from Terraform outputs (no secret values).
#    Each command is a human action; agents must not execute it.
gh variable set GCP_REGION --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/bootstrap output -raw region)"
gh variable set AR_REPO --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/ops output -raw artifact_registry_repo)"
for ROLL_ENV in dev prod; do
  ROLL_PREFIX=$(printf '%s' "$ROLL_ENV" | tr '[:lower:]' '[:upper:]')
  gh variable set "GCP_${ROLL_PREFIX}_PROJECT_ID" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/envs/$ROLL_ENV output -raw project_id)"
  gh variable set "GCP_${ROLL_PREFIX}_WIF_PROVIDER" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/ops output -json workload_identity_providers | jq -r --arg env "$ROLL_ENV" '.[$env]')"
  gh variable set "GCP_${ROLL_PREFIX}_DEPLOYER_SA" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/ops output -json deployer_service_accounts | jq -r --arg env "$ROLL_ENV" '.[$env]')"
  gh variable set "FIREBASE_${ROLL_PREFIX}_IOS_APP_ID" --repo jacob-rubin/chidock --body "$(terraform -chdir=terraform/envs/$ROLL_ENV output -raw firebase_ios_app_id)"
done
gh variable list --repo jacob-rubin/chidock

# 5. Check PR checks and run dev by merging a PR to main, or rerun an existing failed main run.
gh workflow list --repo jacob-rubin/chidock
gh run list --repo jacob-rubin/chidock --workflow ci.yml --event pull_request --limit 5
gh run list --repo jacob-rubin/chidock --workflow deploy-dev.yml --branch main --event push --limit 5
# Replace DEV_RUN_ID with the chosen main push run ID; rerun only if needed:
gh run rerun DEV_RUN_ID --repo jacob-rubin/chidock
gh run watch DEV_RUN_ID --repo jacob-rubin/chidock --exit-status
gh run view DEV_RUN_ID --repo jacob-rubin/chidock
# Record head SHA, builder digest, pack version, both deployed digests, and authenticated smoke.
# Confirm any actual Buildpacks/runtime acceptance deferred from EP-05 before promotion.

# 6. Set refresh_schedule_enabled = true in ignored terraform/envs/dev/terraform.tfvars.
terraform -chdir=terraform/envs/dev apply
# Wait at least 7 minutes so a five-minute scheduled run can finish, then:
terraform/scripts/verify-env.sh dev

# 7. Drift check: must report No changes.
terraform -chdir=terraform/envs/dev plan

# 8. Alert test (dev only): record the last successful snapshot_written timestamp.
# Pause refresh; expect Station data stale email about 15-20 minutes after that success,
# allowing for metric ingestion and notification delay (not 15-20 minutes after pausing).
gcloud scheduler jobs pause station-refresh-every-minute --location=us-central1 --project=<dev-project>
terraform -chdir=terraform/envs/dev apply  # Run after receiving the email; resumes paused=false.

# 9. Follow the negative trust and promotion checks below; remove the temporary probe branch.

# 10. Tag the exact full SHA of the successful dev run; no rebuild/approval gate.
git tag v0.1.0 <successful-dev-commit-sha>
git push origin v0.1.0
gh run list --repo jacob-rubin/chidock --workflow promote-prod.yml --limit 5
gh run watch PROD_RUN_ID --repo jacob-rubin/chidock --exit-status
# Compare recorded dev digests with prod (example API command; also inspect the job):
gcloud run services describe chidock-api --region=us-central1 --project=<prod-project> --format='value(spec.template.spec.containers[0].image)'
gcloud run jobs describe station-refresh --region=us-central1 --project=<prod-project> --format='value(spec.template.spec.containers[0].image)'
# Set refresh_schedule_enabled = true in ignored terraform/envs/prod/terraform.tfvars.
terraform -chdir=terraform/envs/prod apply
# Wait at least 3 minutes, then:
terraform/scripts/verify-env.sh prod
terraform -chdir=terraform/envs/prod plan
```

The runbook must list `jq` as a prerequisite for these output-to-variable commands (`brew install jq` if absent). The owner can instead copy the same values through GitHub's Variables UI. Do not print or copy ADC files or OIDC tokens.

**Human negative checks (step 9):** include a disposable branch procedure in the runbook, with a minimal temporary workflow that grants `contents: read` / `id-token: write`, checks out the branch, and invokes the same pinned auth action with provider and service account inputs. It must contain no build/push/deploy commands. Trigger it only on pushes to the probe branch. Require token creation via `token_format: access_token` so a mere credential-file write is not mistaken for successful federation. Probe the dev provider/dev account and prod provider/prod account in independent jobs; both must fail to exchange credentials because the ref/workflow is unauthorized. Review the service-account IAM bindings separately to confirm that each pool can impersonate only its matching deployer; a denied branch probe alone does not prove cross-account isolation. Never print token outputs. Delete the branch when done; do not merge the probe. For other-repository/owner IDs and PR events, review the explicit rejection conditions without weakening production trust to manufacture a successful token. Record actual denial messages with tokens and credential paths removed.

Verify invalid version strings and the missing-image path using EP-05's `scripts/ci/test-promotion.sh` harness with mocked registry/GitHub responses; do not delete deployed images or change production variables just to force a failure. Also verify that a version-tag promotion whose SHA has no successful dev run is rejected before authentication. These negative checks must stop before deployment; capture the failure evidence and indicate whether it was local or live.

## Validation and Acceptance

Documentation-only revisions require no failing test. Validate Markdown structure, relative links, unchanged implementation statuses, and the shared EP-07/EP-08 cadence contract; record those checks below. Implementation must also run the credential-free verification-script cases described above.

Dev evidence, supplied by the person:

1. A PR runs `pr-checks` without cloud credentials, including EP-05's stubbed Buildpacks helper checks. The `main` push workflow builds both images with Google's pinned builder through `pack`, then succeeds through image deployment, refresh execution, and all authenticated smoke checks. Record the builder digest and `pack` version. Complete any real image-build/runtime acceptance deferred from EP-05: both images use a non-root user, compiled shared imports resolve after production pruning, the API reports its full commit SHA, and the job fails against an unreachable feed. Image inspection confirms excluded credentials and development tooling are absent; do not treat stubbed helper checks as real image evidence.
2. `verify-env.sh dev` passes: enabled scheduler with `*/5 * * * *` cron, newest execution successful and younger than 7 minutes, `stationCount >= 1500`, snapshot younger than 9 minutes, snapshot history present, authenticated endpoint checks. The successful dev run uploads its exact image pair manifest.
3. Terraform dev plan reports `No changes.` after GitHub Actions deployment.
4. Healthy five-minute refreshes do not trigger the fifteen-minute absence alert. Pausing refresh produces the stale-data alert about 15–20 minutes after the last successful snapshot write, allowing for ingestion/notification delay; record actual elapsed time. Applying Terraform resumes refresh; verify the next scheduled success and alert recovery.
5. Live unauthorized-branch/workflow federation probes fail; separate pool-to-account bindings and repository/owner/PR restrictions are reviewed. Invalid tags, missing images, mismatched digests, missing/expired manifests, and absent successful dev runs fail before deployment. Distinguish mocked validation from real cloud-denial evidence.

Prod evidence:

6. `promote-prod` for `v0.1.0` succeeds without building or pushing images and with no approval gate. The API and job digest references both match those recorded from that SHA's successful dev deployment (dev may have advanced since).
7. `verify-env.sh prod` passes with one-minute cron, newest execution successful and younger than 3 minutes, and snapshot younger than 5 minutes. The prod stale-data absence threshold remains 300 seconds. Terraform prod plan reports `No changes.`.
8. Dev/prod budgets are visible in Billing → Budgets & alerts. Record workflow run links, image digests, and results here without secrets or user request data.

## Idempotence and Recovery

All Terraform steps are repeatable. Re-running an existing workflow uses the same commit, with existing images reused. Successful dev reruns publish a fresh tested-image manifest; prod must match it. Expired or mismatched evidence requires a successful dev rerun. Missing variables, propagation delays, or federation/signing failures require fixing configuration/IAM and rerunning the failed workflow, never skipping smoke. Use `gh run view <id> --log-failed` and `gh run rerun <id>` as human troubleshooting commands; avoid copying raw SDK request details into the repo.

If the first deploy fails, keep the scheduler paused until refresh and smoke pass. For a failed later deployment, inspect both API and job; either may already have changed. Restore prior API traffic and job digest separately using the runbook. Rerun the original release workflow or create a new version tag for another commit; never delete/re-push release tags. If images were cleaned up, restore and validate them through dev before retrying prod.

## Artifacts and Notes

2026-11-06 design revision validation: `git diff --check` and a local Python documentation check pass: all 11 plans retain twelve required sections, 18 relative Markdown links resolve, four shell examples parse after placeholder substitution, implementation progress/status is preserved, and shared cadence/output/monitoring contracts agree. No red-green test is required for documentation-only changes. Verification-script stub tests and live rollout/alert evidence remain future implementation work.

Verification script evidence (2026-11-06, macOS, bash 3.2.57, jq 1.7.1, curl 8.7.1, ShellCheck 0.11.0 from `/tmp/ep05-tools`):

```text
# Red: stub that validates arguments and exits 1 with "not implemented"
$ bash terraform/scripts/test-verify-env.sh
not ok - healthy dev data six minutes old passes
not ok - dev execution 420s old fails
not ok - newest failed execution fails despite an older success
...
58 check(s) failed

# Green
$ bash terraform/scripts/test-verify-env.sh
all verify-env checks passed          # 92 ok lines
$ shellcheck -x terraform/scripts/verify-env.sh terraform/scripts/test-verify-env.sh   # no findings
$ bash -n terraform/scripts/verify-env.sh   # exit 0
```

The harness stubs `terraform`, `gcloud`, `curl`, `pnpm`, and `date`. It covers: argument rejection with no calls; healthy dev (6 minutes old, `*/5`) and prod (2 minutes old, `*/1`); fractional-second timestamps; execution and snapshot boundaries at 419/420 s and 539/540 s in dev and 179/180 s and 299/300 s in prod; future timestamps; a newest failure over an older success; a skipped running execution; no or only running executions; mismatched cron and paused scheduler; `stationCount` 1499/1500; missing or malformed fields; an empty history; token failure; smoke failure; invalid interval/threshold outputs and missing app ID or deployer failing before any `gcloud` call; the token absent from arguments and output; coordinates and API URL absent from output; and smoke receiving the matching environment's deployer, app ID, project, URL, and `SMOKE_EXPECT_APP_CHECK=true` even when the caller exported `false`.

The real `pnpm --dir <repo> --silent --filter @chidock/api smoke` form was exercised locally against a closed port with App Check off: it printed `FAIL healthz: request failed (TypeError)` and exited 1. No Google or GitHub command ran.

Record the project suffix/region, both provider identifiers and deployer emails, ten variable names (not credential contents), PR/dev/prod run links and full commit SHAs, Google builder digest and `pack` version, actual Buildpacks/runtime results, both image digests and the successful-dev manifest, authenticated smoke and verification results, negative-case evidence, Terraform no-change confirmations, alert arrival time, and any precise `ignore_changes` additions with reasons.

This documentation revision does not count as a completed rollout; all human progress checkboxes stay unchecked until verified.

Health path fix (2026-11-06, local, no cloud writes):

```text
# Red: tests updated to expect /health (and /healthz still 200), smoke to call /health
$ pnpm --filter @chidock/api exec vitest run
      Tests  22 failed | 187 passed (209)   # /health 404; smoke still requested /healthz

# Green, after the route and smoke change and `pnpm openapi` (one-line path change)
$ pnpm --filter @chidock/api exec vitest run
      Tests  209 passed (209)
```

App Check signer fix (2026-11-07, local, no cloud writes; Terraform tests use mock providers):

```text
# Red
$ pnpm --filter @chidock/api exec vitest run test/smoke
      Tests  2 failed | 31 passed (33)   # createSignerCredential missing; minting ignored the config's signer
$ terraform -chdir=terraform/modules/environment test -filter=tests/iam.tftest.hcl
Failure! 1 passed, 1 failed, 3 skipped.   # project grants still deployer_appcheck; no signer
$ python3 terraform/envs/tests/test_roots.py
FAIL test_all_outputs, test_deployer_and_registry_wiring   # all four dev/prod scenarios
$ bash terraform/scripts/test-verify-env.sh
53 check(s) failed   # script still read ops deployer_service_accounts

# Green
$ pnpm test            # shared 155, refresh-job 64, api 210 passed
$ pnpm lint && pnpm typecheck   # clean
$ terraform -chdir=terraform/modules/environment test
Success! 31 passed, 0 failed.
$ python3 terraform/envs/tests/test_roots.py   # from a copy without local terraform.tfvars
Ran 11 tests ... OK
$ bash terraform/scripts/test-verify-env.sh
all verify-env checks passed   # 94 ok lines
$ sh scripts/ci/terraform-check.sh   # fmt clean; bootstrap, ops, dev, prod valid
$ bash scripts/ci/test-{buildpacks,promotion,deploy,terraform-apply}.sh   # all passed
$ actionlint .github/workflows/*.yml; shellcheck -x terraform/scripts/*.sh   # no findings
```

The owner's ignored `terraform/envs/{dev,prod}/terraform.tfvars` set `refresh_schedule_enabled = true`, and `terraform test` loads them. In the repository checkout, two `defaults` assertions in `test_roots.py` therefore fail for reasons unrelated to this change; CI has no tfvars. `pnpm test:integration` was not run, because it needs the Firestore emulator and this change does not touch Firestore code. Live acceptance is pending human steps: apply both environments, set the two signer variables, rerun `deploy-dev`, and run `verify-env.sh dev`.

Live dev evidence (2026-11-07, read from the run log by the agent):

```text
deploy-dev run 42336375962, attempt 2, head 00cf2bd416881eecf51d399d4882de16db669e1a
pack 0.40.10; builder gcr.io/buildpacks/builder Digest: sha256:96afc55cce80e7cd6006d19cb7d1a69d9156faf74047a2cd863a992927fbb80d (matches the EP-05 pin)
api_image:     us-central1-docker.pkg.dev/chidock-ops-ef32/chidock/api@sha256:7dd8961449b91940200dd6cb5b5c6f9098e01d5e17267ede5a843645b7ca790e
refresh_image: us-central1-docker.pkg.dev/chidock-ops-ef32/chidock/refresh-job@sha256:11412ab8b9faf2608486bb272c35b499f52919b38732bca95d5a7ef8357386d7
PASS health
PASS app-check-required
PASS nearby (stations=5, snapshotAge=15s)
PASS trip (outcome=ok)
PASS places-search
```

Signer cleanup (2026-11-07, local, mock providers):

```text
# Red
$ python3 /tmp/chidock-ops-token-creator-check.py   # lists Token Creator grants in the mocked ops test states
Token Creator grants: ['...deployer_self_token_creator["dev"]', '...deployer_self_token_creator["prod"]']   # exit 1
$ pnpm --filter @chidock/api exec vitest run test/smoke/appCheck.test.ts
      Tests  1 failed | 8 passed (9)   # expected lifetime 600, got 300

# Green
$ python3 /tmp/chidock-ops-token-creator-check.py
ops test exit 0; 6 mocked states; Token Creator grants: none
$ terraform -chdir=terraform/ops test
Success! 8 passed, 0 failed.
$ pnpm --filter @chidock/api exec vitest run test/smoke
      Tests  33 passed (33)
```

## Interfaces and Dependencies

- **Depends on:** EP-05 (Google Buildpacks helper and images, three workflows, shared checks, smoke credential adapter); EP-07 (environments, paused schedulers); transitively EP-00 to EP-04 and EP-06.
- **Script:** `terraform/scripts/verify-env.sh <dev|prod>` is read-only and exits 0/1. It uses environment and bootstrap Terraform outputs plus the person's Google credentials, including the App Check signer (`appcheck_smoke_service_account`) and EP-07's `scheduler_job_name`, `refresh_interval_minutes`, and `snapshot_stale_after_seconds` for cadence-aware checks.
- **GitHub configuration:** repository variables `GCP_REGION`, `AR_REPO`, `GCP_DEV_PROJECT_ID`, `GCP_PROD_PROJECT_ID`, `GCP_DEV_WIF_PROVIDER`, `GCP_PROD_WIF_PROVIDER`, `GCP_DEV_DEPLOYER_SA`, `GCP_PROD_DEPLOYER_SA`, `FIREBASE_DEV_IOS_APP_ID`, `FIREBASE_PROD_IOS_APP_ID`, `GCP_DEV_APPCHECK_SIGNER_SA`, `GCP_PROD_APPCHECK_SIGNER_SA`. EP-06/EP-07 define their sources; the signer variables come from each environment's `appcheck_smoke_service_account` output. No environment approval configuration is needed.
- **Hands to EP-09:** working dev/prod on `MAPS_PROVIDER=fake`, the empty `apple-maps-private-key` secret, verified Actions deployment, and the rollback path.
