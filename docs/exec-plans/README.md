# Backend and repository ExecPlans

[Planning rules](PLANS.md) · [Frontend](frontend/README.md) · [Decisions](../TECHNICAL_DECISIONS.md)

PR numbers identify changes on main. The project owner owns pending checks unless indicated. A dash means no outstanding check was recorded. Historical plan instructions may be obsolete. Use current guides and runbooks for operations.

| Plan | Area | Implementation | Remaining verification and gate |
| --- | --- | --- | --- |
| [EP-00](EP-00-monorepo-foundation.md) | Monorepo foundation | merged (#4) | — |
| [EP-01](EP-01-shared-domain.md) | Shared domain package | merged (#5) | — |
| [EP-02](EP-02-refresh-job.md) | Station refresh job | merged (#6) | — |
| [EP-03](EP-03-api-core.md) | API core and station endpoints | merged (#7) | — |
| [EP-04](EP-04-maps-and-trip.md) | Maps providers, place search, and trip | merged (#9) | — |
| [EP-05](EP-05-containers-and-github-actions.md) | Containers and GitHub Actions | merged (#13) | Check image build and runtime evidence before closing image acceptance. |
| [EP-06](EP-06-terraform-bootstrap-and-ops.md) | Terraform bootstrap and ops project | merged (#14) | Confirm bootstrap, ops and repository configuration before signing off infrastructure. |
| [EP-07](EP-07-terraform-environments.md) | Terraform dev and prod environments | merged (#16) | Confirm environment wiring and drift evidence before environment sign-off. |
| [EP-08](EP-08-first-rollout.md) | First rollout to dev and prod | merged (#17) | Confirm refresh, stale alerts, federation and both environments before rollout sign-off. EP-19 replaces tag promotion. |
| [EP-09](EP-09-apple-maps-enablement.md) | Apple Maps enablement | merged (#25) | Blocked on evidence of real Apple Maps behavior in prod before provider acceptance. |
| [EP-10](EP-10-node26-pnpm-install.md) | Node 26 pnpm install compatibility | merged (#8) | — |
| [EP-11](EP-11-postman-collection.md) | Postman collection for local and dev API testing | merged (#22) | Verify dev Postman and environment checks before closing collection acceptance. |
| [EP-12](EP-12-e2e-tests.md) | Dev end-to-end test harness | merged (#26) | Confirm a passing dev end-to-end run in Actions before deployed acceptance. |
| [EP-13](EP-13-cloud-build-deploy.md) | Cloud Build and Cloud Deploy | superseded (#27) | EP-15 replaced Cloud Deploy. Track live delivery under EP-19. |
| [EP-14](EP-14-review-and-cleanup.md) | Backend review, cleanup, and final acceptance | unknown (#48) | The index previously said done. #48 delivered cleanup tooling, but the plan records no completed review. Confirm findings, triage and acceptance before closing the audit. |
| [EP-15](EP-15-github-actions-delivery.md) | GitHub Actions delivery | merged (#38–44) | Confirm settings adoption and retirement of the previous delivery resources before cutover sign-off. EP-19 replaces manual promotion. |
| [EP-16](EP-16-cloud-sql-storage.md) | Cloud SQL storage | merged (#46) | Confirm schema, grants and storage cutover in both environments before database sign-off. |
| [EP-17](EP-17-refresh-service.md) | Refresh as a Cloud Run service | merged (#49, #50, #56) | Verify service rollout, job retirement, stale alerts and one day of billing before cost sign-off. |
| [EP-18](EP-18-bigquery-history.md) | BigQuery station history | merged (#52, #53) | Verify history rows, station names and schema reruns in dev and prod before migration sign-off. |
| [EP-19](EP-19-automatic-prod-delivery.md) | Automatic production delivery | merged (#73, #77) | Record the first linked dev and prod run before delivery sign-off. |
| [EP-20](EP-20-agent-workflow.md) | Simplify agent instructions and planning | active | Review and merge the workflow changes, then check normal delivery before closing EP-20. |
| [EP-21](EP-21-maps-data-compliance.md) | Maps data compliance | active | Device acceptance blocks release |
