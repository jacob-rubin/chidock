output "job_name" {
  description = "Cloud Scheduler job name."
  value       = google_cloud_scheduler_job.refresh.name
}

output "schedule" {
  description = "Cron expression."
  value       = google_cloud_scheduler_job.refresh.schedule
}
