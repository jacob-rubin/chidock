# EP-19: Automatic production delivery

- **Depends on:** EP-15 (merged; this plan replaces its manual production promotion) and EP-17 (merged)
- **Branch:** `codex/ep-19-automatic-prod-delivery`
- **Owns:** `.github/workflows/deploy-dev.yml`, `.github/workflows/promote-prod.yml`, `scripts/ci/prod-release.sh`, `scripts/ci/test-prod-release.sh`
- **May also edit:** `scripts/ci/check.sh`, `scripts/ci/test-deploy-triggers.sh`, `scripts/ci/test-deploy-dev.sh`, and `scripts/deploy-dev.sh` (retired `verified` tag references); `terraform/ops/deployers.tf` and `terraform/tests/test_roots.py` (prod sign-in condition); `terraform/README.md`, `docs/ARCHITECTURE.md`, `docs/TECHNICAL_DECISIONS.md`, `docs/agents/GUARDRAILS.md`, and `docs/runbooks/ios-release.md` (delivery and rollback wording)
- **Human steps:** Yes (one ops apply just before merging, then watching the first run)

## Purpose / Big Picture

A backend merge that passes in dev reaches production without a manual step. If the production deployment fails, production returns to the versions that were serving before it started, and the merge's GitHub Actions run turns red.

To see it working, merge a backend change and open its **Deploy backend** run. The checks, dev, and prod jobs run in that order, and both production services end up on images tagged with the merged commit.

## Progress

- [x] (2026-12-22 00:56Z) Created the branch from `main` at `e28f832`.
- [x] (2026-12-22 00:57Z) Red: observed the three failures listed under Artifacts and Notes.
- [x] (2026-12-22 00:57Z) Green: added `prod-release.sh`, linked the workflows, and changed the prod sign-in condition.
- [x] (2026-12-22 00:59Z) Updated the delivery, rollback, and decision documents.
- [x] (2026-12-22 01:01Z) Ran every command under Validation and Acceptance; all passed.
- [x] (2026-12-22 01:02Z) Opened the pull request.
- [x] (2026-12-22 01:17Z) (Human) Applied `terraform/ops`. A read-only check shows the live `gh-deploy-prod` condition accepts only `push` runs of `deploy-dev.yml` on `main` in the `production` environment.
- [ ] (Human) Merge, watch the first linked run, and record the live results here.

## Surprises & Discoveries

- The previous workflow sent traffic to the new refresh service before smoke ran and had no step to restore it. Smoke accepts station data up to 600 seconds old, so it could pass on data the old refresh service had saved.
- A failed candidate can be the newest ready revision. The restore must therefore read the serving revision from `status.traffic`, never `latestReadyRevisionName`.
- `gcloud`'s `--remove-tags` filters the tag list, so removing a tag that is already gone is not an error (`googlecloudsdk/api_lib/run/traffic.py`, `UpdateTags`). The restore can run after a partial deployment.

## Decision Log

- Decision: run dev and prod in one workflow run. `deploy-dev.yml` calls `promote-prod.yml` the way it calls `ci.yml`. Rationale: owner request; a prod failure then shows on the merge's run, with no separate notification. Date: 2026-12-22.
- Decision: change the prod sign-in condition to a `push` run of `deploy-dev.yml`. Rationale: GitHub's token names the calling workflow, so the old condition rejects a linked prod job. The `production` environment claim still separates prod from dev. Date: 2026-12-22.
- Decision: remove the manual start and the `verified` image tags. Prod deploys the images tagged with the run's commit. Rationale: owner choice; rerunning the failed job covers retries, and a commit tag cannot move to a newer merge's images. Date: 2026-12-22.
- Decision: deploy to prod even when a merge includes schema or Terraform changes. Rationale: owner choice; the owner readies prod before merging. Date: 2026-12-22.
- Decision: require fresh station data from the new refresh service within five minutes, and ignore failed history writes. Rationale: owner choice; it protects what riders see and needs no new permission. A Divvy, database, or scheduler outage that lasts the whole wait also rolls back a good release. Date: 2026-12-22.
- Decision: count data as fresh only if it was fetched at least 60 seconds after the switch. Rationale: refresh requests can run for 50 seconds, so an earlier snapshot may come from the previous version. Date: 2026-12-22.
- Decision: smoke-test the API before touching refresh, and move API traffic last. Rationale: a smoke failure then changes nothing that serves riders, and refresh is the only service that is live before the deployment passes. Date: 2026-12-22.
- Decision: record each service just before changing it, and restore only recorded services. Rationale: restoring pins traffic, so an untouched service should stay unpinned. Date: 2026-12-22.
- Decision: run the restore as a workflow step with `failure() || cancelled()` instead of a shell trap. Rationale: a cancelled step's process is killed within seconds, while later steps still run. Date: 2026-12-22.
- Decision: give prod its own concurrency group. Rationale: GitHub keeps one pending job per group, so in a shared group a waiting prod job could cancel a newer dev deployment. Date: 2026-12-22.
- Decision: no dev rollback and no monitoring after a deployment. Rationale: owner choice; a dev failure already stops prod. Date: 2026-12-22.
- Decision: prove the rollback with automated tests only, with no rehearsal. Rationale: owner choice. The restore commands first run against Google Cloud at the first real failure. Date: 2026-12-22.

## Outcomes & Retrospective

The workflow, rollback, sign-in rule, tests, and documents are implemented, and the ops apply is done. The first live run remains.

## Context and Orientation

ChiDock's backend is two Cloud Run services. `chidock-api` serves the app. `chidock-refresh` copies Divvy station data into Cloud SQL when Cloud Scheduler calls it, every minute in prod. It accepts internal traffic only, so a workflow cannot call it. A *revision* is one deployed version of a service; Cloud Run can move traffic between revisions without rebuilding.

- `.github/workflows/deploy-dev.yml` runs on pushes to `main` that touch backend paths. It calls `ci.yml` for checks, builds both images, deploys dev, and runs smoke and end-to-end tests.
- `.github/workflows/promote-prod.yml` deploys prod. Before this plan a person started it.
- `services/api/scripts/smoke/` is the smoke test. It checks the age of the station data the API returns against `SMOKE_MAX_SNAPSHOT_AGE_SECONDS`.
- `terraform/ops/deployers.tf` sets which GitHub runs may sign in to Google Cloud through Workload Identity Federation, which exchanges a GitHub token for short-lived Google credentials.

TD-35 in `docs/TECHNICAL_DECISIONS.md` records the design and supersedes TD-30.

## Plan of Work

1. Add `scripts/ci/test-prod-release.sh` with stand-ins for `gcloud`, `pnpm`, `date`, and `sleep`, then `scripts/ci/prod-release.sh` with `record`, `wait-for-fresh-data`, and `restore`.
2. Extend `scripts/ci/test-deploy-triggers.sh` to require the link, the removed manual start, commit-tagged images, separate concurrency groups, the step order, and the restore condition. Then change both workflows.
3. Change the expected prod condition in `terraform/tests/test_roots.py`, then `terraform/ops/deployers.tf`.
4. Update the documents and remove references to the `verified` tags.

## Concrete Steps

From the repository root:

```sh
bash scripts/ci/test-prod-release.sh       # all prod-release checks passed
bash scripts/ci/test-deploy-triggers.sh    # PASS deploy-triggers
python3 terraform/tests/test_roots.py      # OK
```

### Human steps

Follow [link prod to the dev workflow](../../terraform/README.md#human-steps-link-prod-to-the-dev-workflow-ep-19). Apply ops just before merging, because the merge itself starts the first automatic prod deployment. Then follow [Human deployment verification](../../terraform/README.md#human-deployment-verification).

## Validation and Acceptance

```sh
bash scripts/ci/check.sh
sh scripts/ci/terraform-check.sh
python3 terraform/tests/test_roots.py
terraform -chdir=terraform/ops test
actionlint .github/workflows/*.yml
shellcheck -x scripts/ci/prod-release.sh scripts/ci/test-prod-release.sh
git diff --check
```

`test-prod-release.sh` must prove that:

- the restore uses the serving revision even when a newer candidate exists, keeps a traffic split, and removes the `candidate` tag;
- a smoke failure leaves refresh alone, and a later failure restores both services;
- the restore retries temporary errors, and still restores the API when refresh cannot be restored;
- data from before the switch, or that an old request could have written, fails within five minutes.

Live acceptance: the first merge goes through checks, dev, and prod in one run without a manual step, both prod services run that commit's images, and `terraform/scripts/verify-env.sh prod` passes.

## Idempotence and Recovery

Rerunning a failed prod job is safe: it uses the same images and records the serving revisions again. Rerun only the newest run, because an older run puts its older images back. `restore` can run repeatedly. If it fails, use the manual commands under Rollback in `terraform/README.md`. To return to manual promotion, revert the pull request and apply ops.

If the merge happens before the ops apply, the prod job fails at sign-in and changes nothing. Apply ops and rerun the failed job.

## Artifacts and Notes

Red, before implementation:

- `test-prod-release.sh` against an empty script: `14 check(s) failed`, including `not ok - restore uses the serving API revision, not the newest` and `not ok - data from before the switch fails`.
- `test-deploy-triggers.sh`: `AssertionError: deploy-dev.yml paths must include .github/workflows/promote-prod.yml`.
- `test_roots.py OpsFederationTest`: the `prod` condition still had `workflow_dispatch` where the test expects `push`.

Green, on 2026-12-22:

- `check.sh` passed, including 27 `prod-release` checks, `PASS deploy-triggers`, 987 unit tests, and 33 integration tests against local PostGIS.
- `test_roots.py`: 27 tests, `OK`. `terraform -chdir=terraform/ops test`: 5 passed, 0 failed.
- `terraform-check.sh`, `actionlint`, `shellcheck`, and `git diff --check` reported no problems.

On a fresh worktree, `test_roots.py` first needs `terraform -chdir=terraform/modules/environment init -backend=false`.

## Interfaces and Dependencies

- `scripts/ci/prod-release.sh record <service>` writes `<revision>=<percent>` pairs to `$RUNNER_TEMP/serving-traffic/<service>`.
- `scripts/ci/prod-release.sh wait-for-fresh-data` reads `API_URL` and the smoke variables, and fails after 300 seconds.
- `scripts/ci/prod-release.sh restore` exits 0 when every recorded service is restored, or when nothing was recorded.
- `promote-prod.yml` has only a `workflow_call` trigger and takes no inputs. It reads the `production` environment's variables.
- No library, Google Cloud permission, or application code changes.
