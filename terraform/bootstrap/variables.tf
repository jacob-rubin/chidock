variable "billing_account_id" {
  description = "Billing account linked to every ChiDock project, for example 000000-000000-000000."
  type        = string
}

variable "region" {
  description = "Default region for regional resources."
  type        = string
  default     = "us-central1"
}

variable "project_prefix" {
  description = "Prefix for project IDs; each ID becomes <prefix>-<env>-<suffix>."
  type        = string
  default     = "chidock"
}

variable "environments" {
  description = "Projects to create. The ops project holds Terraform state and shared deployment resources."
  type        = list(string)
  default     = ["ops", "dev", "prod"]

  validation {
    condition     = contains(var.environments, "ops")
    error_message = "environments must include \"ops\", which holds the Terraform state bucket."
  }
}
