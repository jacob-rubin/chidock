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

run "routes_alerts_to_email" {
  state_key = "email"
  assert {
    condition = (
      google_monitoring_notification_channel.email.project == var.project_id &&
      google_monitoring_notification_channel.email.type == "email" &&
      google_monitoring_notification_channel.email.labels == tomap({ email_address = var.alert_email })
    )
    error_message = "Create an email notification channel in the environment project."
  }
  assert {
    condition = (
      alltrue([for policy in [google_monitoring_alert_policy.refresh_failed, google_monitoring_alert_policy.station_stale] : policy.project == var.project_id &&
        policy.combiner == "OR" &&
      policy.notification_channels == tolist([google_monitoring_notification_channel.email.name])])
    )
    error_message = "Both alert policies must notify the email channel."
  }
}
run "detects_failed_refreshes" {
  state_key = "failed_refresh"
  assert {
    condition = (
      google_monitoring_alert_policy.refresh_failed.display_name == "Refresh job failing" &&
      try(one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).filter == "resource.type = \"cloud_run_job\" AND resource.labels.job_name = \"station-refresh\" AND metric.type = \"run.googleapis.com/job/completed_execution_count\" AND metric.labels.result = \"failed\"" &&
        one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).comparison == "COMPARISON_GT" &&
        one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).threshold_value == 2 &&
        one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).duration == "0s" &&
        one(one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).aggregations).alignment_period == "300s" &&
        one(one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).aggregations).per_series_aligner == "ALIGN_SUM" &&
      one(one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).aggregations).cross_series_reducer == "REDUCE_SUM", false)
    )
    error_message = "Alert when more than two refresh executions fail within five minutes."
  }
}
run "detects_absent_snapshot_writes" {
  state_key = "stale"
  assert {
    condition = (
      google_logging_metric.snapshot_written.project == var.project_id &&
      google_logging_metric.snapshot_written.name == "snapshot_written" &&
      google_logging_metric.snapshot_written.filter == "resource.type=\"cloud_run_job\" AND resource.labels.job_name=\"station-refresh\" AND jsonPayload.event=\"snapshot_written\"" &&
      try(one(google_logging_metric.snapshot_written.metric_descriptor).metric_kind == "DELTA" &&
      one(google_logging_metric.snapshot_written.metric_descriptor).value_type == "INT64", false)
    )
    error_message = "Count only successful station-refresh snapshot writes."
  }
  assert {
    condition = (
      google_monitoring_alert_policy.station_stale.display_name == "Station data stale" &&
      try(one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).filter == "metric.type = \"logging.googleapis.com/user/snapshot_written\" AND resource.type = \"cloud_run_job\"" &&
        one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).duration == "300s" &&
        one(one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).aggregations).alignment_period == "60s" &&
      one(one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).aggregations).per_series_aligner == "ALIGN_SUM", false)
    )
    error_message = "Alert after five minutes without snapshot-written events."
  }
}
run "excludes_api_platform_request_logs" {
  state_key = "request_log_exclusion"
  assert {
    condition = (
      google_logging_project_exclusion.api_requests.project == var.project_id &&
      google_logging_project_exclusion.api_requests.name == "chidock-api-platform-requests" &&
      google_logging_project_exclusion.api_requests.disabled == false &&
      google_logging_project_exclusion.api_requests.filter == "resource.type = \"cloud_run_revision\" AND resource.labels.service_name = \"chidock-api\" AND log_id(\"run.googleapis.com/requests\")"
    )
    error_message = "Exclude Cloud Run platform request logs for the API because their URLs contain sensitive query parameters."
  }
}
run "sets_the_environment_budget" {
  state_key = "budget"
  assert {
    condition = (
      google_billing_budget.env.billing_account == var.billing_account_id &&
      google_billing_budget.env.display_name == "chidock-dev" &&
      one(google_billing_budget.env.budget_filter).calendar_period == "MONTH" &&
      try(one(google_billing_budget.env.budget_filter).projects == toset(["projects/${var.project_number}"]) &&
        one(one(google_billing_budget.env.amount).specified_amount).currency_code == "USD" &&
      one(one(google_billing_budget.env.amount).specified_amount).units == "25", false)
    )
    error_message = "Budget must be USD25 and filter only this environment project number."
  }
  assert {
    condition = (
      toset([for rule in google_billing_budget.env.threshold_rules : rule.threshold_percent]) == toset([0.5, 0.9, 1.0]) &&
      try(one(google_billing_budget.env.all_updates_rule).monitoring_notification_channels == tolist([google_monitoring_notification_channel.email.name]) &&
      one(google_billing_budget.env.all_updates_rule).disable_default_iam_recipients == false, false)
    )
    error_message = "Budget alerts must use 50/90/100%, the email channel, and default billing recipients."
  }
}
