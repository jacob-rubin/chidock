mock_provider "google" {}

mock_provider "google" {
  alias = "ops"
}
mock_provider "google-beta" {}

variables {
  env                             = "dev"
  project_id                      = "chidock-dev-abcd"
  project_number                  = "111111111111"
  ops_project_id                  = "chidock-ops-abcd"
  artifact_registry_repository_id = "chidock"
  artifact_registry_location      = "us-central1"
  deployer_service_account_email  = "gha-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
  billing_account_id              = "000000-000000-000000"
  alert_email                     = "alerts@example.com"
  api_max_instances               = 2
  firestore_delete_protection     = false
}
override_resource {
  target = google_service_account.runtime["api"]
  values = {
    email = "chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.runtime["refresh"]
  values = {
    email = "chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.runtime["scheduler"]
  values = {
    email = "chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}

run "separates_runtime_identities" {
  state_key = "identities"
  assert {
    condition = (
      toset(keys(google_service_account.runtime)) == toset(["api", "refresh", "scheduler"]) &&
      alltrue([for key, account in google_service_account.runtime : account.project == var.project_id &&
      account.account_id == "chidock-${key}"])
    )
    error_message = "Create three distinct runtime accounts in the environment project."
  }
}
run "grants_only_the_required_project_roles" {
  state_key = "project_roles"
  assert {
    condition = (
      toset(keys(google_project_iam_member.environment)) == toset(["api_read", "refresh_write", "deployer_run", "deployer_appcheck"]) &&
      alltrue([for grant in google_project_iam_member.environment : grant.project == var.project_id])
    )
    error_message = "Grant exactly the four required environment-project memberships."
  }
  assert {
    condition = (
      try(google_project_iam_member.environment["api_read"].role == "roles/datastore.viewer" &&
        google_project_iam_member.environment["api_read"].member == "serviceAccount:${google_service_account.runtime["api"].email}" &&
        google_project_iam_member.environment["refresh_write"].role == "roles/datastore.user" &&
      google_project_iam_member.environment["refresh_write"].member == "serviceAccount:${google_service_account.runtime["refresh"].email}", false)
    )
    error_message = "API reads Firestore; only refresh writes it."
  }
  assert {
    condition = (
      try(google_project_iam_member.environment["deployer_run"].role == "roles/run.developer" &&
        google_project_iam_member.environment["deployer_appcheck"].role == "roles/firebaseappcheck.admin" &&
      alltrue([for key in ["deployer_run", "deployer_appcheck"] : google_project_iam_member.environment[key].member == "serviceAccount:${var.deployer_service_account_email}"]), false)
    )
    error_message = "Only this environment's deployer receives Run and App Check administration."
  }
}
run "scopes_secret_and_impersonation_access" {
  state_key = "scoped_access"
  assert {
    condition = (
      google_secret_manager_secret.apple_maps_private_key.project == var.project_id &&
      google_secret_manager_secret.apple_maps_private_key.secret_id == "apple-maps-private-key" &&
      length(one(google_secret_manager_secret.apple_maps_private_key.replication).auto) == 1
    )
    error_message = "Create the empty, automatically replicated Apple Maps secret."
  }
  assert {
    condition = (
      google_secret_manager_secret_iam_member.api.secret_id == google_secret_manager_secret.apple_maps_private_key.secret_id &&
      google_secret_manager_secret_iam_member.api.project == var.project_id &&
      google_secret_manager_secret_iam_member.api.role == "roles/secretmanager.secretAccessor" &&
      google_secret_manager_secret_iam_member.api.member == "serviceAccount:${google_service_account.runtime["api"].email}"
    )
    error_message = "Only API may access the Apple Maps secret, scoped to that secret."
  }
  assert {
    condition = (
      toset(keys(google_service_account_iam_member.deployer_runtime)) == toset(["api", "refresh"]) &&
      alltrue([for key, grant in google_service_account_iam_member.deployer_runtime : grant.role == "roles/iam.serviceAccountUser" &&
        grant.member == "serviceAccount:${var.deployer_service_account_email}" &&
      grant.service_account_id == google_service_account.runtime[key].name])
    )
    error_message = "The deployer may act as API and refresh only."
  }
}
run "scopes_cross_project_image_access" {
  state_key = "registry_access"
  assert {
    condition = (
      google_artifact_registry_repository_iam_member.cloud_run.project == var.ops_project_id &&
      google_artifact_registry_repository_iam_member.cloud_run.location == var.artifact_registry_location &&
      google_artifact_registry_repository_iam_member.cloud_run.repository == var.artifact_registry_repository_id &&
      google_artifact_registry_repository_iam_member.cloud_run.role == "roles/artifactregistry.reader" &&
      google_artifact_registry_repository_iam_member.cloud_run.member == "serviceAccount:service-${var.project_number}@serverless-robot-prod.iam.gserviceaccount.com"
    )
    error_message = "Only the environment Cloud Run service agent receives read access to the ops image repository."
  }
}
override_resource {
  target = google_monitoring_notification_channel.email
  values = {
    name = "projects/chidock-dev-abcd/notificationChannels/1234567890"
  }
}
