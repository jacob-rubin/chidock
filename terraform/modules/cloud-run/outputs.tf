output "api_url" {
  description = "Cloud Run API URL."
  value       = google_cloud_run_v2_service.api.uri
}

output "api" {
  description = "Deployed API settings that Cloud Deploy parameters must match."
  value = {
    name            = google_cloud_run_v2_service.api.name
    service_account = one(google_cloud_run_v2_service.api.template).service_account
    max_instances   = one(one(google_cloud_run_v2_service.api.template).scaling).max_instance_count
    env             = tomap({ for item in one(one(google_cloud_run_v2_service.api.template).containers).env : item.name => item.value })
  }
}

output "refresh_job_name" {
  description = "Refresh job name."
  value       = google_cloud_run_v2_job.refresh.name
}

output "invokers" {
  description = "Run invoker member for the API service and the refresh job."
  value = {
    api         = google_cloud_run_v2_service_iam_member.public.member
    refresh_job = google_cloud_run_v2_job_iam_member.scheduler.member
  }
}
