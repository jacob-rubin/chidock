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
  value       = google_cloud_scheduler_job.refresh.name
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

output "region" {
  description = "Region of the Cloud Run service and job."
  value       = var.region
}

output "notification_channel" {
  description = "Email notification channel for alerts declared outside this module."
  value       = module.monitoring.notification_channel
}

output "database_connection_name" {
  description = "Cloud SQL instance connection name."
  value       = module.cloud_sql.connection_name
}

output "database_name" {
  description = "Application database name."
  value       = module.cloud_sql.database_name
}

output "database_users" {
  description = "IAM database users for API and refresh."
  value       = module.cloud_sql.iam_user_names
}

output "runtime_account_names" {
  description = "Service account resource names for deployer impersonation."
  value = {
    api     = module.service_accounts.names["api"]
    refresh = module.service_accounts.names["refresh"]
  }
}
