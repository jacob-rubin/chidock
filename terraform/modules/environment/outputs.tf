output "api_url" {
  description = "Cloud Run API URL."
  value       = google_cloud_run_v2_service.api.uri
}

output "firebase_ios_app_id" {
  description = "Firebase iOS app ID for App Check and Actions smoke tests."
  value       = google_firebase_apple_app.ios.app_id
}

output "project_id" {
  description = "Environment project ID."
  value       = var.project_id
}

output "api_service_account" {
  description = "API runtime service-account email."
  value       = google_service_account.runtime["api"].email
}

output "refresh_service_account" {
  description = "Refresh runtime service-account email."
  value       = google_service_account.runtime["refresh"].email
}

output "appcheck_smoke_service_account" {
  description = "Service-account email that smoke tests impersonate to mint App Check tokens."
  value       = google_service_account.appcheck_smoke.email
}

output "scheduler_job_name" {
  description = "Cloud Scheduler job name."
  value       = google_cloud_scheduler_job.refresh.name
}

output "apple_maps_secret_id" {
  description = "Apple Maps secret resource ID; key material is never an output."
  value       = google_secret_manager_secret.apple_maps_private_key.id
}

output "refresh_interval_minutes" {
  description = "Effective scheduled refresh interval in minutes."
  value       = var.refresh_interval_minutes
}

output "snapshot_stale_after_seconds" {
  description = "Effective snapshot absence alert threshold in seconds."
  value       = var.snapshot_stale_after_seconds
}
