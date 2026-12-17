mock_provider "google" {
  mock_resource "google_monitoring_notification_channel" {
    defaults = { name = "projects/chidock-dev-abcd/notificationChannels/1234567890" }
  }
}

variables {
  project_id                     = "chidock-dev-abcd"
  env                            = "dev"
  alert_email                    = "alerts@example.com"
  refresh_failure_window_seconds = 300
  snapshot_stale_after_seconds   = 300
}

run "routes_alerts_to_email" {
  assert {
    condition = (
      google_monitoring_notification_channel.email.project == "chidock-dev-abcd" &&
      google_monitoring_notification_channel.email.type == "email" &&
      google_monitoring_notification_channel.email.labels == tomap({ email_address = "alerts@example.com" }) &&
      output.notification_channel == "projects/chidock-dev-abcd/notificationChannels/1234567890"
    )
    error_message = "Create an email notification channel in the environment project."
  }
  assert {
    condition = alltrue([for policy in [google_monitoring_alert_policy.refresh_failed, google_monitoring_alert_policy.station_stale] : (
      policy.project == "chidock-dev-abcd" && policy.combiner == "OR" &&
      policy.notification_channels == tolist([google_monitoring_notification_channel.email.name])
    )])
    error_message = "Both alert policies notify the email channel."
  }
}

run "detects_failed_refreshes" {
  assert {
    condition = (
      google_monitoring_alert_policy.refresh_failed.display_name == "Refresh failing" &&
      one(google_monitoring_alert_policy.refresh_failed.conditions).display_name == "More than two failed refresh requests in 5 minutes" &&
      try(one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).filter == "resource.type = \"cloud_run_revision\" AND resource.labels.service_name = \"chidock-refresh\" AND metric.type = \"run.googleapis.com/request_count\" AND metric.labels.response_code_class = \"5xx\"" &&
        one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).comparison == "COMPARISON_GT" &&
        one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).threshold_value == 2 &&
        one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).duration == "0s" &&
        one(one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).aggregations).per_series_aligner == "ALIGN_SUM" &&
      one(one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).aggregations).cross_series_reducer == "REDUCE_SUM", false) &&
      output.windows.refresh_failed == "300s"
    )
    error_message = "Alert when more than two refresh requests fail within the window."
  }
}

run "detects_absent_snapshot_writes" {
  assert {
    condition = (
      google_logging_metric.snapshot_written.name == "snapshot_written" &&
      google_logging_metric.snapshot_written.filter == "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"chidock-refresh\" AND jsonPayload.event=\"snapshot_written\"" &&
      try(one(google_logging_metric.snapshot_written.metric_descriptor).metric_kind == "DELTA" &&
      one(google_logging_metric.snapshot_written.metric_descriptor).value_type == "INT64", false)
    )
    error_message = "Count only successful chidock-refresh snapshot writes."
  }
  assert {
    condition = (
      google_monitoring_alert_policy.station_stale.display_name == "Station data stale" &&
      try(one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).filter == "metric.type = \"logging.googleapis.com/user/snapshot_written\" AND resource.type = \"cloud_run_revision\"" &&
        one(one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).aggregations).alignment_period == "60s" &&
        one(one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).aggregations).per_series_aligner == "ALIGN_SUM" &&
        one(one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).aggregations).cross_series_reducer == "REDUCE_SUM" &&
      one(one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).aggregations).group_by_fields == tolist(["resource.label.service_name"]), false) &&
      output.windows.station_stale == "300s"
    )
    error_message = "Alert after the stale threshold without snapshot-written events from any chidock-refresh revision."
  }
}

run "excludes_api_platform_request_logs" {
  assert {
    condition = (
      google_logging_project_exclusion.api_requests.name == "chidock-api-platform-requests" &&
      google_logging_project_exclusion.api_requests.disabled == false &&
      google_logging_project_exclusion.api_requests.filter == "resource.type = \"cloud_run_revision\" AND resource.labels.service_name = \"chidock-api\" AND log_id(\"run.googleapis.com/requests\")"
    )
    error_message = "Exclude API platform request logs because their URLs contain sensitive query parameters."
  }
}

run "uses_dev_windows" {
  variables {
    refresh_failure_window_seconds = 1200
    snapshot_stale_after_seconds   = 900
  }
  assert {
    condition     = output.windows == { refresh_failed = "1200s", station_stale = "900s" }
    error_message = "Both windows follow their inputs."
  }
}
