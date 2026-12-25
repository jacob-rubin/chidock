mock_provider "google" {}

mock_provider "google" {
  alias = "ops"
}
mock_provider "google-beta" {}

variables {
  billing_account_id          = "000000-000000-000000"
  alert_email                 = "alerts@example.com"
  appcheck_smoke_owner_email  = "owner@example.com"
  apple_team_id               = "ABCDE12345"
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

  assert {
    condition = (
      google_monitoring_uptime_check_config.api_health.project == "chidock-prod-ef32" &&
      google_monitoring_uptime_check_config.api_health.period == "300s" &&
      one(google_monitoring_uptime_check_config.api_health.http_check).path == "/health" &&
      one(google_monitoring_uptime_check_config.api_health.http_check).use_ssl &&
      one(google_monitoring_uptime_check_config.api_health.http_check).validate_ssl &&
      one(google_monitoring_uptime_check_config.api_health.monitored_resource).type == "uptime_url" &&
      one(google_monitoring_uptime_check_config.api_health.monitored_resource).labels.host == trimprefix(module.environment.api_url, "https://")
    )
    error_message = "Check the public health endpoint over HTTPS every five minutes."
  }
  assert {
    condition = (
      one(one(google_monitoring_alert_policy.api_unreachable.conditions).condition_threshold).filter == "resource.type = \"uptime_url\" AND metric.type = \"monitoring.googleapis.com/uptime_check/check_passed\" AND metric.labels.check_id = \"${google_monitoring_uptime_check_config.api_health.uptime_check_id}\"" &&
      one(one(google_monitoring_alert_policy.api_unreachable.conditions).condition_threshold).comparison == "COMPARISON_GT" &&
      one(one(google_monitoring_alert_policy.api_unreachable.conditions).condition_threshold).threshold_value == 1 &&
      one(one(google_monitoring_alert_policy.api_unreachable.conditions).condition_threshold).duration == "600s" &&
      one(one(one(google_monitoring_alert_policy.api_unreachable.conditions).condition_threshold).aggregations).per_series_aligner == "ALIGN_NEXT_OLDER" &&
      one(one(one(google_monitoring_alert_policy.api_unreachable.conditions).condition_threshold).aggregations).cross_series_reducer == "REDUCE_COUNT_FALSE"
    )
    error_message = "Alert when at least two locations fail the health check for ten minutes."
  }
  assert {
    condition = [for condition in google_monitoring_alert_policy.api_errors.conditions : one(condition.condition_threshold).filter] == [
      "resource.type = \"cloud_run_revision\" AND resource.labels.service_name = \"chidock-api\" AND metric.type = \"run.googleapis.com/request_count\" AND metric.labels.response_code = one_of(\"500\", \"504\")",
      "resource.type = \"cloud_run_revision\" AND metric.type = \"logging.googleapis.com/user/api_snapshot_read_failed\"",
    ]
    error_message = "Count server errors, timeouts, and failed station reads, but not other 503 responses."
  }
  assert {
    condition = (
      one(one(google_monitoring_alert_policy.api_slow.conditions).condition_threshold).filter == "resource.type = \"cloud_run_revision\" AND metric.type = \"logging.googleapis.com/user/api_slow_request\"" &&
      one(one(google_monitoring_alert_policy.apple_maps_failing.conditions).condition_threshold).filter == "resource.type = \"cloud_run_revision\" AND resource.labels.service_name = \"chidock-api\" AND metric.type = \"run.googleapis.com/request_count\" AND metric.labels.response_code = \"502\"" &&
      one(one(google_monitoring_alert_policy.app_check_rejections.conditions).condition_threshold).filter == "resource.type = \"cloud_run_revision\" AND resource.labels.service_name = \"chidock-api\" AND metric.type = \"run.googleapis.com/request_count\" AND metric.labels.response_code = \"401\""
    )
    error_message = "Each alert reads its own signal from the API service."
  }
  assert {
    condition = alltrue([
      for alert in [
        { policy = google_monitoring_alert_policy.api_errors, more_than = 4, window = "900s" },
        { policy = google_monitoring_alert_policy.api_slow, more_than = 4, window = "1800s" },
        { policy = google_monitoring_alert_policy.apple_maps_failing, more_than = 4, window = "900s" },
        { policy = google_monitoring_alert_policy.app_check_rejections, more_than = 19, window = "900s" },
        ] : alltrue([
          for condition in alert.policy.conditions : (
            one(condition.condition_threshold).comparison == "COMPARISON_GT" &&
            one(condition.condition_threshold).threshold_value == alert.more_than &&
            one(condition.condition_threshold).duration == "0s" &&
            one(one(condition.condition_threshold).aggregations).alignment_period == alert.window &&
            one(one(condition.condition_threshold).aggregations).per_series_aligner == "ALIGN_SUM" &&
            one(one(condition.condition_threshold).aggregations).cross_series_reducer == "REDUCE_SUM"
          )
      ])
    ])
    error_message = "Alert at 5 errors or Maps failures in 15 minutes, 5 slow requests in 30, and 20 rejections in 15, across all revisions."
  }
  assert {
    condition = alltrue([
      for policy in [
        google_monitoring_alert_policy.api_unreachable,
        google_monitoring_alert_policy.api_errors,
        google_monitoring_alert_policy.api_slow,
        google_monitoring_alert_policy.apple_maps_failing,
        google_monitoring_alert_policy.app_check_rejections,
        ] : (
        policy.combiner == "OR" &&
        one(policy.alert_strategy).auto_close == "1800s" &&
        startswith(one(policy.documentation).content, "First steps:")
      )
    ])
    error_message = "Every API alert closes after 30 minutes without data and tells the reader what to do first."
  }
}
run "configured" {
  state_key = "configured"
  variables {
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
