mock_provider "google" {}

variables {
  project_id            = "chidock-dev-abcd"
  region                = "us-central1"
  interval_minutes      = 5
  enabled               = false
  job_name              = "station-refresh"
  service_account_email = "chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
}

run "paused_authenticated_schedule" {
  assert {
    condition = (
      google_cloud_scheduler_job.refresh.project == "chidock-dev-abcd" &&
      google_cloud_scheduler_job.refresh.name == "station-refresh-every-minute" &&
      google_cloud_scheduler_job.refresh.region == "us-central1" &&
      google_cloud_scheduler_job.refresh.schedule == "*/5 * * * *" &&
      google_cloud_scheduler_job.refresh.time_zone == "America/Chicago" &&
      google_cloud_scheduler_job.refresh.paused == true &&
      google_cloud_scheduler_job.refresh.attempt_deadline == "30s" &&
      try(one(google_cloud_scheduler_job.refresh.retry_config).retry_count, -1) == 0
    )
    error_message = "The schedule follows the interval, starts paused, and has a 30s deadline and no retries."
  }
  assert {
    condition = (
      try(one(google_cloud_scheduler_job.refresh.http_target).http_method == "POST" &&
        one(google_cloud_scheduler_job.refresh.http_target).uri == "https://run.googleapis.com/v2/projects/chidock-dev-abcd/locations/us-central1/jobs/station-refresh:run" &&
        one(one(google_cloud_scheduler_job.refresh.http_target).oauth_token).service_account_email == var.service_account_email &&
      one(one(google_cloud_scheduler_job.refresh.http_target).oauth_token).scope == "https://www.googleapis.com/auth/cloud-platform", false)
    )
    error_message = "The scheduler POSTs to Run's job API with its own OAuth identity."
  }
}

run "runs_when_enabled" {
  variables {
    enabled          = true
    interval_minutes = 1
  }
  assert {
    condition     = google_cloud_scheduler_job.refresh.paused == false && google_cloud_scheduler_job.refresh.schedule == "*/1 * * * *"
    error_message = "Enabling resumes the schedule at the configured cadence."
  }
}
