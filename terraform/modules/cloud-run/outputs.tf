output "api_url" {
  description = "Cloud Run API URL."
  value       = google_cloud_run_v2_service.api.uri
}

output "api" {
  description = "Deployed API settings."
  value = {
    name            = google_cloud_run_v2_service.api.name
    service_account = one(google_cloud_run_v2_service.api.template).service_account
    min_instances   = one(one(google_cloud_run_v2_service.api.template).scaling).min_instance_count
    max_instances   = one(one(google_cloud_run_v2_service.api.template).scaling).max_instance_count
    env             = tomap({ for item in one(one(google_cloud_run_v2_service.api.template).containers).env : item.name => item.value })
  }
}

output "refresh_name" {
  description = "Refresh service name."
  value       = google_cloud_run_v2_service.refresh.name
}

output "refresh_url" {
  description = "Refresh service URL, with no trailing slash."
  value       = google_cloud_run_v2_service.refresh.uri
}

output "invokers" {
  description = "Run invoker member for the API service and the refresh service."
  value = {
    api     = google_cloud_run_v2_service_iam_member.public.member
    refresh = google_cloud_run_v2_service_iam_member.refresh_invoker.member
  }
}
