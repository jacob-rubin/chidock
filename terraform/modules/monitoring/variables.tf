variable "project_id" {
  description = "Environment project ID."
  type        = string
}

variable "env" {
  description = "Environment name shown in the notification channel."
  type        = string
}

variable "alert_email" {
  description = "Recipient for alert notifications."
  type        = string
}

variable "refresh_failure_window_seconds" {
  description = "Failure-count window in seconds."
  type        = number
}

variable "snapshot_stale_after_seconds" {
  description = "Seconds without a snapshot write before alerting."
  type        = number
}
