mock_provider "google" {
  mock_resource "google_secret_manager_secret_version" {
    defaults = {
      name    = "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/1"
      version = "1"
    }
  }
}
mock_provider "google" {
  alias = "ops"
}
mock_provider "google-beta" {}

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
    apple_maps_private_key_file = "../../envs/tests/fixtures/apple-maps-key.txt"
  }
  assert {
    condition = (
      google_secret_manager_secret_version.apple_maps_private_key.secret == google_secret_manager_secret.apple_maps_private_key.id &&
      google_secret_manager_secret_version.apple_maps_private_key.deletion_policy == "ABANDON" &&
      terraform_data.apple_maps_private_key.triggers_replace == filesha256(var.apple_maps_private_key_file)
    )
    error_message = "Upload the key to this environment's secret and track its contents by fingerprint."
  }
  assert {
    condition = one([
      for setting in google_cloud_run_v2_service.api.template[0].containers[0].env : setting.value
      if setting.name == "APPLE_MAPS_KEY_SECRET"
    ]) == "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/1"
    error_message = "The API must use the matching immutable secret version."
  }
}

run "same_key_at_another_path" {
  state_key = "rotation"
  variables {
    maps_provider               = "apple"
    apple_maps_team_id          = "TEAM123456"
    apple_maps_key_id           = "KEY1234567"
    apple_maps_private_key_file = "../../envs/tests/fixtures/apple-maps-same-key.txt"
  }
}

run "rotates_and_repoints_the_api" {
  state_key = "rotation"
  variables {
    maps_provider               = "apple"
    apple_maps_team_id          = "TEAM123456"
    apple_maps_key_id           = "NEW1234567"
    apple_maps_private_key_file = "../../envs/tests/fixtures/apple-maps-replacement-key.txt"
  }
  override_resource {
    target = google_secret_manager_secret_version.apple_maps_private_key
    values = {
      name    = "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/2"
      version = "2"
    }
  }
  assert {
    condition = one([
      for setting in google_cloud_run_v2_service.api.template[0].containers[0].env : setting.value
      if setting.name == "APPLE_MAPS_KEY_SECRET"
    ]) == "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/2"
    error_message = "A changed key must automatically create and pin the replacement version."
  }
}

run "rejects_missing_key_file" {
  command = plan
  variables {
    apple_maps_private_key_file = "../../envs/tests/fixtures/missing-key.txt"
  }
  expect_failures = [var.apple_maps_private_key_file]
}

run "rejects_empty_key_file" {
  command = plan
  variables {
    apple_maps_private_key_file = "../../envs/tests/fixtures/apple-maps-empty-key.txt"
  }
  expect_failures = [var.apple_maps_private_key_file]
}
