# The name predates configurable cadence; the cron expression sets the real interval.
resource "google_cloud_scheduler_job" "refresh" {
  project          = var.project_id
  name             = "station-refresh-every-minute"
  region           = var.region
  schedule         = "*/${var.interval_minutes} * * * *"
  time_zone        = "America/Chicago"
  paused           = !var.enabled
  attempt_deadline = "30s"

  retry_config {
    retry_count = 0
  }

  http_target {
    http_method = "POST"
    uri         = "https://run.googleapis.com/v2/projects/${var.project_id}/locations/${var.region}/jobs/${var.job_name}:run"

    oauth_token {
      service_account_email = var.service_account_email
      scope                 = "https://www.googleapis.com/auth/cloud-platform"
    }
  }
}
