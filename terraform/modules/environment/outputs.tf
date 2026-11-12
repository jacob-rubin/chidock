output "api_url" {
  description = "Cloud Run API URL."
  value       = module.cloud_run.api_url
}

output "firebase_ios_app_id" {
  description = "Firebase iOS app ID for App Check and deployment verification."
  value       = module.firebase.ios_app_id
}

output "project_id" {
  description = "Environment project ID."
  value       = var.project_id
}

output "api_service_account" {
  description = "API runtime service-account email."
  value       = local.accounts["api"]
}

output "refresh_service_account" {
  description = "Refresh runtime service-account email."
  value       = local.accounts["refresh"]
}

output "appcheck_smoke_service_account" {
  description = "Service-account email that smoke tests impersonate to mint App Check tokens."
  value       = local.accounts["appcheck_smoke"]
}

output "scheduler_job_name" {
  description = "Cloud Scheduler job name."
  value       = module.scheduler.job_name
}

output "apple_maps_secret_id" {
  description = "Apple Maps secret resource ID; key material is never an output."
  value       = module.apple_maps_key.secret_id
}

output "refresh_interval_minutes" {
  description = "Effective scheduled refresh interval in minutes."
  value       = var.refresh_interval_minutes
}

output "snapshot_stale_after_seconds" {
  description = "Effective snapshot absence alert threshold in seconds."
  value       = var.snapshot_stale_after_seconds
}

output "cloud_deploy_parameters" {
  description = "Cloud Deploy target parameters for the API manifest, refresh hook, and verification."
  value       = tomap(local.cloud_deploy_parameters)

  precondition {
    condition = (
      alltrue([for value in values(local.cloud_deploy_parameters) : length(value) <= 512]) &&
      length(setsubtract(var.cloud_deploy_required_parameters, keys(local.cloud_deploy_parameters))) == 0 &&
      length(setintersection(var.cloud_deploy_release_only_parameters, keys(local.cloud_deploy_parameters))) == 0
    )
    error_message = "Cloud Deploy parameters must cover every key the ops release configuration requires, stay within 512 characters, and never set a release-only key such as REFRESH_JOB_IMAGE."
  }
}

output "region" {
  description = "Region of the Cloud Run service and job."
  value       = var.region
}

output "cloud_deploy_target" {
  description = "Cloud Deploy target settings for this environment."
  value       = module.cloud_deploy_target.target
}
