resource "google_monitoring_uptime_check_config" "api_health" {
  project          = local.project_id
  display_name     = "ChiDock API health"
  period           = "300s"
  timeout          = "10s"
  selected_regions = ["USA"]

  http_check {
    path         = "/health"
    port         = 443
    use_ssl      = true
    validate_ssl = true
  }

  monitored_resource {
    type = "uptime_url"
    labels = {
      project_id = local.project_id
      host       = trimprefix(module.environment.api_url, "https://")
    }
  }
}

resource "google_logging_metric" "api_snapshot_read_failed" {
  project = local.project_id
  name    = "api_snapshot_read_failed"
  filter  = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"chidock-api\" AND jsonPayload.event=\"snapshot_read_failed\""

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
  }
}

resource "google_logging_metric" "api_slow_request" {
  project = local.project_id
  name    = "api_slow_request"
  filter  = "resource.type=\"cloud_run_revision\" AND resource.labels.service_name=\"chidock-api\" AND jsonPayload.event=\"request\" AND jsonPayload.route=~\"^/v1/\" AND jsonPayload.latencyMs>=5000"

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
  }
}

resource "google_monitoring_alert_policy" "api_unreachable" {
  project               = local.project_id
  display_name          = "API unreachable"
  combiner              = "OR"
  notification_channels = [module.environment.notification_channel]

  conditions {
    display_name = "Health check fails from at least two locations for 10 minutes"

    condition_threshold {
      filter          = "resource.type = \"uptime_url\" AND metric.type = \"monitoring.googleapis.com/uptime_check/check_passed\" AND metric.labels.check_id = \"${google_monitoring_uptime_check_config.api_health.uptime_check_id}\""
      comparison      = "COMPARISON_GT"
      threshold_value = 1
      duration        = "600s"

      aggregations {
        alignment_period     = "1200s"
        per_series_aligner   = "ALIGN_NEXT_OLDER"
        cross_series_reducer = "REDUCE_COUNT_FALSE"
        group_by_fields      = ["resource.label.host"]
      }
    }
  }

  alert_strategy {
    auto_close = "1800s"
  }

  documentation {
    mime_type = "text/markdown"
    content   = <<-EOT
      First steps:

      1. Open `chidock-api` in Cloud Run and check whether its latest revision is ready.
      2. If a deployment finished just before this started, follow [Rollback](https://github.com/jacob-rubin/chidock/blob/main/terraform/README.md#rollback).
      3. Check the Google Cloud status page for an outage in `us-central1`.
    EOT
  }
}

resource "google_monitoring_alert_policy" "api_errors" {
  project               = local.project_id
  display_name          = "API errors"
  combiner              = "OR"
  notification_channels = [module.environment.notification_channel]

  conditions {
    display_name = "At least 5 server errors or timeouts in 15 minutes"

    condition_threshold {
      filter          = "resource.type = \"cloud_run_revision\" AND resource.labels.service_name = \"chidock-api\" AND metric.type = \"run.googleapis.com/request_count\" AND metric.labels.response_code = one_of(\"500\", \"504\")"
      comparison      = "COMPARISON_GT"
      threshold_value = 4
      duration        = "0s"

      aggregations {
        alignment_period     = "900s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
      }
    }
  }

  conditions {
    display_name = "At least 5 failed station reads in 15 minutes"

    condition_threshold {
      filter          = "resource.type = \"cloud_run_revision\" AND metric.type = \"logging.googleapis.com/user/${google_logging_metric.api_snapshot_read_failed.name}\""
      comparison      = "COMPARISON_GT"
      threshold_value = 4
      duration        = "0s"

      aggregations {
        alignment_period     = "900s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
      }
    }
  }

  alert_strategy {
    auto_close = "1800s"
  }

  documentation {
    mime_type = "text/markdown"
    content   = <<-EOT
      First steps:

      1. If a deployment finished just before this started, follow [Rollback](https://github.com/jacob-rubin/chidock/blob/main/terraform/README.md#rollback).
      2. Look for `unhandled_error` and `snapshot_read_failed` events in the `chidock-api` logs.
      3. If station reads are failing, check that the `chidock-prod` Cloud SQL instance is running.
    EOT
  }
}

resource "google_monitoring_alert_policy" "api_slow" {
  project               = local.project_id
  display_name          = "API slow"
  combiner              = "OR"
  notification_channels = [module.environment.notification_channel]

  conditions {
    display_name = "At least 5 requests take 5 seconds or more in 30 minutes"

    condition_threshold {
      filter          = "resource.type = \"cloud_run_revision\" AND metric.type = \"logging.googleapis.com/user/${google_logging_metric.api_slow_request.name}\""
      comparison      = "COMPARISON_GT"
      threshold_value = 4
      duration        = "0s"

      aggregations {
        alignment_period     = "1800s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
      }
    }
  }

  alert_strategy {
    auto_close = "1800s"
  }

  documentation {
    mime_type = "text/markdown"
    content   = <<-EOT
      First steps:

      1. In the `chidock-api` logs, see which routes have a high `latencyMs`.
      2. If only search, trip, and directions are slow, compare `latencyMs` on the `maps_request` events. Apple Maps may be slow.
      3. If station routes are slow too, check load on the `chidock-prod` Cloud SQL instance.
    EOT
  }
}

resource "google_monitoring_alert_policy" "apple_maps_failing" {
  project               = local.project_id
  display_name          = "Apple Maps failing"
  combiner              = "OR"
  notification_channels = [module.environment.notification_channel]

  conditions {
    display_name = "At least 5 Apple Maps failures in 15 minutes"

    condition_threshold {
      filter          = "resource.type = \"cloud_run_revision\" AND resource.labels.service_name = \"chidock-api\" AND metric.type = \"run.googleapis.com/request_count\" AND metric.labels.response_code = \"502\""
      comparison      = "COMPARISON_GT"
      threshold_value = 4
      duration        = "0s"

      aggregations {
        alignment_period     = "900s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
      }
    }
  }

  alert_strategy {
    auto_close = "1800s"
  }

  documentation {
    mime_type = "text/markdown"
    content   = <<-EOT
      First steps:

      1. Follow the troubleshooting table in the [Apple Maps runbook](https://github.com/jacob-rubin/chidock/blob/main/docs/runbooks/apple-maps.md).
      2. Check whether the Apple Maps daily quota is used up. Dev and prod share it.
      3. If the key or its settings changed recently, check that the Key ID and Team ID match the key.
    EOT
  }
}

resource "google_monitoring_alert_policy" "app_check_rejections" {
  project               = local.project_id
  display_name          = "App Check rejecting requests"
  combiner              = "OR"
  notification_channels = [module.environment.notification_channel]

  conditions {
    display_name = "At least 20 rejected requests in 15 minutes"

    condition_threshold {
      filter          = "resource.type = \"cloud_run_revision\" AND resource.labels.service_name = \"chidock-api\" AND metric.type = \"run.googleapis.com/request_count\" AND metric.labels.response_code = \"401\""
      comparison      = "COMPARISON_GT"
      threshold_value = 19
      duration        = "0s"

      aggregations {
        alignment_period     = "900s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
      }
    }
  }

  alert_strategy {
    auto_close = "1800s"
  }

  documentation {
    mime_type = "text/markdown"
    content   = <<-EOT
      First steps:

      1. Check whether a deployment is running. Its checks send a few requests without a token on purpose.
      2. Check whether other requests succeed. If every request is rejected, check Firebase App Check and its status page.
      3. If only some are rejected, check the latest app release and its App Attest registration.
      4. Keep App Check enforcement on.
    EOT
  }
}
