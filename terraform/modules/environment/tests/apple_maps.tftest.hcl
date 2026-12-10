mock_provider "google" {
  mock_resource "google_secret_manager_secret_version" {
    defaults = {
      name    = "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/1"
      version = "1"
    }
  }
  mock_resource "google_monitoring_notification_channel" {
    defaults = { name = "projects/chidock-dev-abcd/notificationChannels/1234567890" }
  }
}
mock_provider "google" {
  alias = "ops"
}
mock_provider "google-beta" {
  mock_resource "google_firebase_apple_app" {
    defaults = { app_id = "1:111111111111:ios:abcdef" }
  }
}

override_resource {
  target = module.service_accounts.google_service_account.this["api"]
  values = {
    email = "chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.service_accounts.google_service_account.this["refresh"]
  values = {
    email = "chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.service_accounts.google_service_account.this["scheduler"]
  values = {
    email = "chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.service_accounts.google_service_account.this["appcheck_smoke"]
  values = {
    email = "appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}

variables {
  env                                          = "dev"
  project_id                                   = "chidock-dev-abcd"
  project_number                               = "111111111111"
  ops_project_id                               = "chidock-ops-abcd"
  artifact_registry_repository_id              = "chidock"
  artifact_registry_location                   = "us-central1"
  cloud_deploy_execution_service_account_email = "clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
  deployer_service_account_email               = "github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
  cloud_deploy_target_name                     = "chidock-dev"
  cloud_deploy_artifact_storage                = "gs://chidock-deploy-artifacts-chidock-ops-abcd"
  cloud_deploy_required_parameters             = ["ENV", "API_MAX_INSTANCES", "API_SERVICE_ACCOUNT", "GCP_PROJECT_ID", "MAPS_PROVIDER", "APPLE_MAPS_TEAM_ID", "APPLE_MAPS_KEY_ID", "APPLE_MAPS_KEY_SECRET", "FIREBASE_IOS_APP_ID", "SMOKE_SERVICE_ACCOUNT"]
  cloud_deploy_release_only_parameters         = ["REFRESH_JOB_IMAGE"]
  billing_account_id                           = "000000-000000-000000"
  alert_email                                  = "alerts@example.com"
  appcheck_smoke_owner_email                   = "owner@example.com"
  api_max_instances                            = 2
  firestore_delete_protection                  = false
  apple_maps_private_key_file                  = "../../tests/fixtures/apple-maps-key.txt"
}

run "rejects_blank_key_path" {
  command = plan
  variables {
    apple_maps_private_key_file = ""
  }
  expect_failures = [var.apple_maps_private_key_file]
}

run "uploads_and_pins_matching_key_version" {
  state_key = "rotation"
  variables {
    maps_provider               = "apple"
    apple_maps_team_id          = "TEAM123456"
    apple_maps_key_id           = "KEY1234567"
    apple_maps_private_key_file = "../../tests/fixtures/apple-maps-key.txt"
  }
  assert {
    condition = (
      module.cloud_run.api.env["APPLE_MAPS_KEY_SECRET"] == "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/1" &&
      output.cloud_deploy_parameters["APPLE_MAPS_KEY_SECRET"] == module.cloud_run.api.env["APPLE_MAPS_KEY_SECRET"]
    )
    error_message = "The API and its deploy parameter pin the matching immutable secret version."
  }
}

run "same_key_at_another_path" {
  state_key = "rotation"
  variables {
    maps_provider               = "apple"
    apple_maps_team_id          = "TEAM123456"
    apple_maps_key_id           = "KEY1234567"
    apple_maps_private_key_file = "../../tests/fixtures/apple-maps-same-key.txt"
  }
}

run "rotates_and_repoints_the_api" {
  state_key = "rotation"
  variables {
    maps_provider               = "apple"
    apple_maps_team_id          = "TEAM123456"
    apple_maps_key_id           = "NEW1234567"
    apple_maps_private_key_file = "../../tests/fixtures/apple-maps-replacement-key.txt"
  }
  override_resource {
    target = module.apple_maps_key.google_secret_manager_secret_version.this
    values = {
      name    = "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/2"
      version = "2"
    }
  }
  assert {
    condition = (
      module.cloud_run.api.env["APPLE_MAPS_KEY_SECRET"] == "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/2" &&
      output.cloud_deploy_parameters["APPLE_MAPS_KEY_SECRET"] == module.cloud_run.api.env["APPLE_MAPS_KEY_SECRET"]
    )
    error_message = "A changed key creates and pins the replacement version."
  }
}

run "rejects_missing_key_file" {
  command = plan
  variables {
    apple_maps_private_key_file = "../../tests/fixtures/missing-key.txt"
  }
  expect_failures = [var.apple_maps_private_key_file]
}

run "rejects_empty_key_file" {
  command = plan
  variables {
    apple_maps_private_key_file = "../../tests/fixtures/apple-maps-empty-key.txt"
  }
  expect_failures = [var.apple_maps_private_key_file]
}
