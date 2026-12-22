resource "google_cloud_scheduler_job" "refresh" {
  project          = var.project_id
  name             = "station-refresh-every-minute"
  region           = var.region
  schedule         = "*/${var.refresh_interval_minutes} * * * *"
  time_zone        = "America/Chicago"
  paused           = false
  attempt_deadline = "60s"

  retry_config {
    retry_count = 0
  }

  http_target {
    http_method = "POST"
    uri         = "${module.cloud_run.refresh_url}/"

    oidc_token {
      service_account_email = local.accounts["scheduler"]
      audience              = module.cloud_run.refresh_url
    }
  }

  depends_on = [module.cloud_run]
}
