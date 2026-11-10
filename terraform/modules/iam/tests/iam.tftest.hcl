mock_provider "google" {}

variables {
  project_members = {
    api_read = { project = "chidock-dev-abcd", role = "roles/datastore.viewer", member = "serviceAccount:api@example.com" }
  }
  service_account_members = {
    signer = {
      service_account_id = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
      role               = "roles/iam.serviceAccountTokenCreator"
      member             = "user:owner@example.com"
    }
  }
  repository_members = {
    reader = { project = "chidock-ops-abcd", location = "us-central1", repository = "chidock", role = "roles/artifactregistry.reader", member = "serviceAccount:run@example.com" }
  }
}

run "creates_exactly_the_requested_memberships" {
  assert {
    condition = (
      output.project_members == var.project_members &&
      output.service_account_members == var.service_account_members &&
      output.repository_members == var.repository_members
    )
    error_message = "Each map entry must become one membership with the same target, role, and member."
  }
}

run "grants_nothing_by_default" {
  variables {
    project_members         = {}
    service_account_members = {}
    repository_members      = {}
  }
  assert {
    condition     = length(google_project_iam_member.this) + length(google_service_account_iam_member.this) + length(google_artifact_registry_repository_iam_member.this) == 0
    error_message = "Empty maps grant nothing."
  }
}
