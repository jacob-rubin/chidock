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
  appcheck_smoke_owner_email      = "owner@example.com"
  api_max_instances               = 2
  firestore_delete_protection     = false
  apple_maps_private_key_file     = "../../envs/tests/fixtures/apple-maps-key.txt"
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
override_resource {
  target = google_service_account.appcheck_smoke
  values = {
    email = "appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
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
      toset(keys(google_project_iam_member.environment)) == toset(["api_read", "refresh_write", "deployer_run", "appcheck_smoke_mint"]) &&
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
      google_project_iam_member.environment["deployer_run"].member == "serviceAccount:${var.deployer_service_account_email}", false)
    )
    error_message = "Only this environment's deployer receives Run administration."
  }
  assert {
    condition = (
      try(google_project_iam_member.environment["appcheck_smoke_mint"].role == "roles/firebaseappcheck.admin" &&
      google_project_iam_member.environment["appcheck_smoke_mint"].member == "serviceAccount:${google_service_account.appcheck_smoke.email}", false)
    )
    error_message = "Only the environment's App Check smoke signer may mint App Check tokens."
  }
}
run "scopes_appcheck_smoke_signer" {
  state_key = "appcheck_smoke"
  assert {
    condition = (
      google_service_account.appcheck_smoke.project == var.project_id &&
      google_service_account.appcheck_smoke.account_id == "appcheck-smoke"
    )
    error_message = "Create the App Check smoke signer in the environment project."
  }
  assert {
    condition = (
      toset(keys(google_service_account_iam_member.appcheck_smoke_token_creator)) == toset(["deployer", "self"]) &&
      alltrue([for grant in google_service_account_iam_member.appcheck_smoke_token_creator : grant.role == "roles/iam.serviceAccountTokenCreator" &&
      grant.service_account_id == google_service_account.appcheck_smoke.name]) &&
      google_service_account_iam_member.appcheck_smoke_token_creator["deployer"].member == "serviceAccount:${var.deployer_service_account_email}" &&
      google_service_account_iam_member.appcheck_smoke_token_creator["self"].member == "serviceAccount:${google_service_account.appcheck_smoke.email}"
    )
    error_message = "Only the deployer and the signer itself may create tokens as the signer."
  }
  assert {
    condition = (
      google_service_account_iam_member.appcheck_smoke_owner_token_creator.service_account_id == google_service_account.appcheck_smoke.name &&
      google_service_account_iam_member.appcheck_smoke_owner_token_creator.role == "roles/iam.serviceAccountTokenCreator" &&
      google_service_account_iam_member.appcheck_smoke_owner_token_creator.member == "user:${var.appcheck_smoke_owner_email}"
    )
    error_message = "Only the owner may impersonate the signer as a person."
  }
  assert {
    condition     = output.appcheck_smoke_service_account == "appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
    error_message = "Expose the signer email for Actions variables and verify-env."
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
