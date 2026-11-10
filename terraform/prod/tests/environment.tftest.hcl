# ../tests/test_roots.py checks the resources and outputs from these mocked states.
mock_provider "google" {}

mock_provider "google" {
  alias = "ops"
}
mock_provider "google-beta" {}

override_data {
  target = data.terraform_remote_state.ops
  values = {
    outputs = {
      artifact_registry_repository_id         = "chidock"
      artifact_registry_location              = "us-central1"
      cloud_deploy_execution_service_accounts = { dev = "clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com", prod = "clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com" }
    }
  }
}
variables {
  billing_account_id          = "000000-000000-000000"
  alert_email                 = "alerts@example.com"
  appcheck_smoke_owner_email  = "owner@example.com"
  refresh_schedule_enabled    = false
  maps_provider               = "fake"
  apple_maps_team_id          = ""
  apple_maps_key_id           = ""
  apple_maps_private_key_file = "../tests/fixtures/apple-maps-key.txt"
}
override_resource {
  target = module.environment.module.service_accounts.google_service_account.this["api"]
  values = {
    email = "chidock-api@chidock-prod-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-prod-ef32/serviceAccounts/chidock-api@chidock-prod-ef32.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.environment.module.service_accounts.google_service_account.this["refresh"]
  values = {
    email = "chidock-refresh@chidock-prod-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-prod-ef32/serviceAccounts/chidock-refresh@chidock-prod-ef32.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.environment.module.service_accounts.google_service_account.this["scheduler"]
  values = {
    email = "chidock-scheduler@chidock-prod-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-prod-ef32/serviceAccounts/chidock-scheduler@chidock-prod-ef32.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.environment.module.service_accounts.google_service_account.this["appcheck_smoke"]
  values = {
    email = "appcheck-smoke@chidock-prod-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-prod-ef32/serviceAccounts/appcheck-smoke@chidock-prod-ef32.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.environment.module.monitoring.google_monitoring_notification_channel.email
  values = { name = "projects/chidock-prod-ef32/notificationChannels/1234567890" }
}

run "defaults" {
  state_key = "defaults"
}
run "configured" {
  state_key = "configured"
  override_data {
    target = data.terraform_remote_state.ops
    values = {
      outputs = {
        artifact_registry_repository_id         = "alternate-registry"
        artifact_registry_location              = "us-west1"
        cloud_deploy_execution_service_accounts = { dev = "clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com", prod = "clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com" }
      }
    }
  }
  variables {
    refresh_schedule_enabled    = true
    maps_provider               = "apple"
    apple_maps_team_id          = "TEAM123456"
    apple_maps_key_id           = "KEY1234567"
    apple_maps_private_key_file = "../tests/fixtures/apple-maps-key.txt"
  }
}

run "configured_plan" {
  command = plan
  variables {
    maps_provider               = "apple"
    apple_maps_team_id          = "TEAM123456"
    apple_maps_key_id           = "KEY1234567"
    apple_maps_private_key_file = "../tests/fixtures/apple-maps-key.txt"
  }
}

run "rejects_missing_key_file" {
  command = plan
  variables {
    apple_maps_private_key_file = "../tests/fixtures/does-not-exist.txt"
  }
  expect_failures = [var.apple_maps_private_key_file]
}
