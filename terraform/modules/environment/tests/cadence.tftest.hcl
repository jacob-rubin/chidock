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

run "defaults_keep_production_timing" {
  variables { env = "prod" }
  assert {
    condition = (
      module.scheduler.schedule == "*/1 * * * *" &&
      module.monitoring.windows == { refresh_failed = "300s", station_stale = "300s" } &&
      output.refresh_interval_minutes == 1 && output.snapshot_stale_after_seconds == 300
    )
    error_message = "Default production cadence and both monitoring windows stay unchanged and are exported."
  }
}

run "dev_cadence_and_monitoring" {
  variables {
    refresh_interval_minutes       = 5
    snapshot_stale_after_seconds   = 900
    refresh_failure_window_seconds = 1200
  }
  assert {
    condition = (
      module.scheduler.schedule == "*/5 * * * *" &&
      module.scheduler.job_name == "station-refresh-every-minute" &&
      module.monitoring.windows == { refresh_failed = "1200s", station_stale = "900s" } &&
      output.refresh_interval_minutes == 5 && output.snapshot_stale_after_seconds == 900
    )
    error_message = "Dev refreshes every five minutes with 15- and 20-minute monitoring windows."
  }
  assert {
    condition     = alltrue([for failure_age in [0, 300, 600] : failure_age < tonumber(trimsuffix(module.monitoring.windows.refresh_failed, "s"))])
    error_message = "Three failures five minutes apart fit inside the dev failure-count window."
  }
}

run "supports_ten_minute_interval" {
  variables {
    refresh_interval_minutes       = 10
    snapshot_stale_after_seconds   = 1200
    refresh_failure_window_seconds = 1860
  }
  assert {
    condition = (
      module.scheduler.schedule == "*/10 * * * *" &&
      module.monitoring.windows == { refresh_failed = "1860s", station_stale = "1200s" } &&
      output.refresh_interval_minutes == 10 && output.snapshot_stale_after_seconds == 1200
    )
    error_message = "The ten-minute interval configures cron, monitoring, and outputs."
  }
}

run "rejects_unsupported_interval" {
  command = plan
  variables {
    refresh_interval_minutes       = 2
    refresh_failure_window_seconds = 600
  }
  expect_failures = [var.refresh_interval_minutes]
}
run "rejects_stale_threshold_equal_to_interval" {
  command = plan
  variables {
    refresh_interval_minutes       = 5
    snapshot_stale_after_seconds   = 300
    refresh_failure_window_seconds = 1200
  }
  expect_failures = [var.snapshot_stale_after_seconds]
}
run "rejects_stale_threshold_below_interval" {
  command = plan
  variables {
    refresh_interval_minutes       = 5
    snapshot_stale_after_seconds   = 299
    refresh_failure_window_seconds = 1200
  }
  expect_failures = [var.snapshot_stale_after_seconds]
}
run "rejects_nonpositive_stale_threshold" {
  command = plan
  variables { snapshot_stale_after_seconds = 0 }
  expect_failures = [var.snapshot_stale_after_seconds]
}
run "rejects_fractional_stale_threshold" {
  command = plan
  variables { snapshot_stale_after_seconds = 300.5 }
  expect_failures = [var.snapshot_stale_after_seconds]
}
run "rejects_undersized_failure_window" {
  command = plan
  variables {
    refresh_interval_minutes       = 5
    snapshot_stale_after_seconds   = 900
    refresh_failure_window_seconds = 900
  }
  expect_failures = [var.refresh_failure_window_seconds]
}
run "rejects_nonminute_failure_window" {
  command = plan
  variables { refresh_failure_window_seconds = 301 }
  expect_failures = [var.refresh_failure_window_seconds]
}
run "rejects_fractional_failure_window" {
  command = plan
  variables { refresh_failure_window_seconds = 300.5 }
  expect_failures = [var.refresh_failure_window_seconds]
}
run "rejects_unknown_environment" {
  command = plan
  variables { env = "staging" }
  expect_failures = [var.env]
}
run "rejects_unknown_maps_provider" {
  command = plan
  variables { maps_provider = "unknown" }
  expect_failures = [var.maps_provider]
}
