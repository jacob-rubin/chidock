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
override_resource {
  target = google_monitoring_notification_channel.email
  values = {
    name = "projects/chidock-dev-abcd/notificationChannels/1234567890"
  }
}

run "defaults_keep_production_timing" {
  state_key = "prod_cadence"
  variables { env = "prod" }
  assert {
    condition = (
      google_cloud_scheduler_job.refresh.schedule == "*/1 * * * *" &&
      one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).duration == "300s" &&
      one(one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).aggregations).alignment_period == "300s" &&
      output.refresh_interval_minutes == 1 && output.snapshot_stale_after_seconds == 300
    )
    error_message = "Default production cadence and both monitoring windows must remain unchanged and be exported."
  }
}

run "dev_cadence_and_monitoring" {
  state_key = "dev_cadence"
  variables {
    refresh_interval_minutes       = 5
    snapshot_stale_after_seconds   = 900
    refresh_failure_window_seconds = 1200
  }
  assert {
    condition = (
      google_cloud_scheduler_job.refresh.schedule == "*/5 * * * *" &&
      google_cloud_scheduler_job.refresh.name == "station-refresh-every-minute" &&
      google_cloud_scheduler_job.refresh.paused == true &&
      one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).duration == "900s" &&
      one(one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).aggregations).alignment_period == "1200s" &&
      output.refresh_interval_minutes == 5 && output.snapshot_stale_after_seconds == 900
    )
    error_message = "Dev must refresh every five minutes with 15/20-minute monitoring windows and rollout outputs."
  }
  assert {
    condition = alltrue([
      for failure_age in [0, 300, 600] :
      failure_age < tonumber(trimsuffix(one(one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).aggregations).alignment_period, "s"))
    ])
    error_message = "Three failures five minutes apart must fit inside the dev failure-count window."
  }
}

run "supports_ten_minute_interval" {
  state_key = "ten_minute_cadence"
  variables {
    refresh_interval_minutes       = 10
    snapshot_stale_after_seconds   = 1200
    refresh_failure_window_seconds = 1860
  }
  assert {
    condition = (
      google_cloud_scheduler_job.refresh.schedule == "*/10 * * * *" &&
      one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).duration == "1200s" &&
      one(one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).aggregations).alignment_period == "1860s" &&
      output.refresh_interval_minutes == 10 && output.snapshot_stale_after_seconds == 1200
    )
    error_message = "The supported ten-minute module interval must configure cron, monitoring, and outputs."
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
