variable "project_id" {
  description = "Environment project ID."
  type        = string
}

variable "region" {
  description = "Scheduler and refresh service region."
  type        = string
}

variable "interval_minutes" {
  description = "Refresh cadence in minutes."
  type        = number
}

variable "target_url" {
  description = "Refresh service URL, with no trailing slash."
  type        = string
}

variable "service_account_email" {
  description = "Identity whose OIDC token calls the refresh service."
  type        = string
}
