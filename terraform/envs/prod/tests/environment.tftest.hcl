# ../tests/test_roots.py checks the resources and outputs from these mocked states.
mock_provider "google" {}

mock_provider "google" {
  alias = "ops"
}
mock_provider "google-beta" {}

override_data {
  target = data.terraform_remote_state.bootstrap
  values = {
    outputs = {
      project_ids     = { dev = "chidock-dev-abcd", prod = "chidock-prod-abcd", ops = "chidock-ops-abcd" }
      project_numbers = { dev = "111111111111", prod = "333333333333", ops = "123456789012" }
      ops_project_id  = "chidock-ops-abcd"
      region          = "us-central1"
    }
  }
}
override_data {
  target = data.terraform_remote_state.ops
  values = {
    outputs = {
      artifact_registry_repository_id = "chidock"
      artifact_registry_location      = "us-central1"
      deployer_service_accounts       = { dev = "gha-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com", prod = "gha-deploy-prod@chidock-ops-abcd.iam.gserviceaccount.com" }
    }
  }
}
variables {
  state_bucket                = "chidock-tfstate-abcd"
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
  target = module.environment.google_service_account.runtime["api"]
  values = {
    email = "chidock-api@chidock-prod-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-prod-abcd/serviceAccounts/chidock-api@chidock-prod-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.environment.google_service_account.runtime["refresh"]
  values = {
    email = "chidock-refresh@chidock-prod-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-prod-abcd/serviceAccounts/chidock-refresh@chidock-prod-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.environment.google_service_account.runtime["scheduler"]
  values = {
    email = "chidock-scheduler@chidock-prod-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-prod-abcd/serviceAccounts/chidock-scheduler@chidock-prod-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.environment.google_service_account.appcheck_smoke
  values = {
    email = "appcheck-smoke@chidock-prod-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-prod-abcd/serviceAccounts/appcheck-smoke@chidock-prod-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.environment.google_monitoring_notification_channel.email
  values = { name = "projects/chidock-prod-abcd/notificationChannels/1234567890" }
}

run "defaults" {
  state_key = "defaults"
}
run "configured" {
  state_key = "configured"
  override_data {
    target = data.terraform_remote_state.bootstrap
    values = {
      outputs = {
        project_ids     = { dev = "chidock-dev-abcd", prod = "chidock-prod-abcd", ops = "chidock-ops-abcd" }
        project_numbers = { dev = "111111111111", prod = "333333333333", ops = "123456789012" }
        ops_project_id  = "chidock-ops-abcd"
        region          = "us-east1"
      }
    }
  }
  override_data {
    target = data.terraform_remote_state.ops
    values = {
      outputs = {
        artifact_registry_repository_id = "alternate-registry"
        artifact_registry_location      = "us-west1"
        deployer_service_accounts       = { dev = "gha-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com", prod = "gha-deploy-prod@chidock-ops-abcd.iam.gserviceaccount.com" }
      }
    }
  }
  variables {
    state_bucket                = "chidock-alternate-state"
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
