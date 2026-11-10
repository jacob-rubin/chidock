variable "project_id" {
  description = "Environment project ID."
  type        = string
}

variable "region" {
  description = "Scheduler and job region."
  type        = string
}

variable "interval_minutes" {
  description = "Refresh cadence in minutes."
  type        = number
}

variable "enabled" {
  description = "Run on schedule; false keeps the job paused."
  type        = bool
}

variable "job_name" {
  description = "Cloud Run job to execute."
  type        = string
}

variable "service_account_email" {
  description = "Identity whose OAuth token calls the Cloud Run Admin API."
  type        = string
}
