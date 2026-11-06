resource "google_cloud_scheduler_job" "refresh" {
  project          = var.project_id
  name             = "station-refresh-every-minute"
  region           = var.region
  schedule         = "*/${var.refresh_interval_minutes} * * * *"
  time_zone        = "America/Chicago"
  paused           = !var.refresh_schedule_enabled
  attempt_deadline = "30s"

  retry_config {
    retry_count = 0
  }

  http_target {
    http_method = "POST"
    uri         = "https://run.googleapis.com/v2/projects/${var.project_id}/locations/${var.region}/jobs/${google_cloud_run_v2_job.refresh.name}:run"

    oauth_token {
      service_account_email = google_service_account.runtime["scheduler"].email
      scope                 = "https://www.googleapis.com/auth/cloud-platform"
    }
  }

  depends_on = [
    google_project_service.environment["cloudscheduler.googleapis.com"],
    google_cloud_run_v2_job_iam_member.scheduler,
  ]
}
