output "api_url" {
  description = "Cloud Run API URL."
  value       = module.environment.api_url
}

output "firebase_ios_app_id" {
  description = "Firebase iOS app ID for App Check and deployment verification."
  value       = module.environment.firebase_ios_app_id
}

output "project_id" {
  description = "Environment project ID."
  value       = module.environment.project_id
}

output "api_service_account" {
  description = "API runtime service-account email."
  value       = module.environment.api_service_account
}

output "refresh_service_account" {
  description = "Refresh runtime service-account email."
  value       = module.environment.refresh_service_account
}

output "appcheck_smoke_service_account" {
  description = "Service-account email that smoke tests impersonate to mint App Check tokens."
  value       = module.environment.appcheck_smoke_service_account
}

output "scheduler_job_name" {
  description = "Cloud Scheduler job name."
  value       = module.environment.scheduler_job_name
}

output "apple_maps_secret_id" {
  description = "Apple Maps secret resource ID; key material is never an output."
  value       = module.environment.apple_maps_secret_id
}

output "refresh_interval_minutes" {
  description = "Effective scheduled refresh interval in minutes."
  value       = module.environment.refresh_interval_minutes
}

output "snapshot_stale_after_seconds" {
  description = "Effective snapshot absence alert threshold in seconds."
  value       = module.environment.snapshot_stale_after_seconds
}

output "region" {
  description = "Region of the Cloud Run service and job."
  value       = module.environment.region
}

output "database_connection_name" {
  description = "Cloud SQL instance connection name."
  value       = module.environment.database_connection_name
}

output "database_name" {
  description = "Application database name."
  value       = module.environment.database_name
}

output "database_users" {
  description = "IAM database users for API and refresh."
  value       = module.environment.database_users
}
