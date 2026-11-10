output "notification_channel" {
  description = "Email notification channel resource name."
  value       = google_monitoring_notification_channel.email.name
}

output "windows" {
  description = "Effective alert windows."
  value = {
    refresh_failed = one(one(one(google_monitoring_alert_policy.refresh_failed.conditions).condition_threshold).aggregations).alignment_period
    station_stale  = one(one(google_monitoring_alert_policy.station_stale.conditions).condition_absent).duration
  }
}
