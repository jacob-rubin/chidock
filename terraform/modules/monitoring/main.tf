resource "google_monitoring_notification_channel" "email" {
  project      = var.project_id
  display_name = "ChiDock ${var.env} alerts"
  type         = "email"
  labels       = { email_address = var.alert_email }
}

resource "google_logging_metric" "snapshot_written" {
  project = var.project_id
  name    = "snapshot_written"
  filter  = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"chidock-refresh\" AND jsonPayload.event=\"snapshot_written\""

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
  }
}

resource "google_logging_project_exclusion" "api_requests" {
  project     = var.project_id
  name        = "chidock-api-platform-requests"
  description = "Exclude API platform request URLs containing sensitive query parameters."
  filter      = "resource.type = \"cloud_run_revision\" AND resource.labels.service_name = \"chidock-api\" AND log_id(\"run.googleapis.com/requests\")"
  disabled    = false
}

resource "google_monitoring_alert_policy" "refresh_failed" {
  project               = var.project_id
  display_name          = "Refresh failing"
  combiner              = "OR"
  notification_channels = [google_monitoring_notification_channel.email.name]

  conditions {
    display_name = "More than two failed refresh requests in ${var.refresh_failure_window_seconds / 60} minutes"

    condition_threshold {
      filter          = "resource.type = \"cloud_run_revision\" AND resource.labels.service_name = \"chidock-refresh\" AND metric.type = \"run.googleapis.com/request_count\" AND metric.labels.response_code_class = \"5xx\""
      comparison      = "COMPARISON_GT"
      threshold_value = 2
      duration        = "0s"

      aggregations {
        alignment_period     = "${var.refresh_failure_window_seconds}s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
      }
    }
  }
}

resource "google_monitoring_alert_policy" "station_stale" {
  project               = var.project_id
  display_name          = "Station data stale"
  combiner              = "OR"
  notification_channels = [google_monitoring_notification_channel.email.name]

  conditions {
    display_name = "No snapshot written for ${var.snapshot_stale_after_seconds} seconds"

    condition_absent {
      filter   = "metric.type = \"logging.googleapis.com/user/${google_logging_metric.snapshot_written.name}\" AND resource.type = \"cloud_run_revision\""
      duration = "${var.snapshot_stale_after_seconds}s"

      aggregations {
        alignment_period     = "60s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
        group_by_fields      = ["resource.label.service_name"]
      }
    }
  }
}
