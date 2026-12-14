mock_provider "google" {}

variables {
  project_id            = "chidock-dev-abcd"
  region                = "us-central1"
  interval_minutes      = 5
  target_url            = "https://chidock-refresh-abcd.run.app"
  service_account_email = "chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
}

run "running_authenticated_schedule" {
  assert {
    condition = (
      google_cloud_scheduler_job.refresh.project == "chidock-dev-abcd" &&
      google_cloud_scheduler_job.refresh.name == "station-refresh-every-minute" &&
      google_cloud_scheduler_job.refresh.region == "us-central1" &&
      google_cloud_scheduler_job.refresh.schedule == "*/5 * * * *" &&
      google_cloud_scheduler_job.refresh.time_zone == "America/Chicago" &&
      google_cloud_scheduler_job.refresh.paused == false &&
      google_cloud_scheduler_job.refresh.attempt_deadline == "60s" &&
      try(one(google_cloud_scheduler_job.refresh.retry_config).retry_count, -1) == 0
    )
    error_message = "The schedule always runs at the interval, with a 60s deadline and no retries."
  }
  assert {
    condition = (
      try(one(google_cloud_scheduler_job.refresh.http_target).http_method == "POST" &&
        one(google_cloud_scheduler_job.refresh.http_target).uri == "${var.target_url}/refresh" &&
        one(one(google_cloud_scheduler_job.refresh.http_target).oidc_token).service_account_email == var.service_account_email &&
      one(one(google_cloud_scheduler_job.refresh.http_target).oidc_token).audience == var.target_url, false)
    )
    error_message = "The scheduler POSTs to /refresh with an OIDC token whose audience is the service URL."
  }
}
