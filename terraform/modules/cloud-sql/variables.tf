variable "project_id" {
  description = "Environment Google Cloud project ID."
  type        = string
}

variable "region" {
  description = "Cloud SQL region."
  type        = string
}

variable "instance_name" {
  description = "Cloud SQL instance name."
  type        = string
}

variable "database_version" {
  description = "Cloud SQL PostgreSQL major version."
  type        = string
  default     = "POSTGRES_18"
}

variable "tier" {
  description = "Cloud SQL machine tier."
  type        = string
  default     = "db-f1-micro"
}

variable "disk_size_gb" {
  description = "Initial SSD size in GB."
  type        = number
  default     = 10
}

variable "deletion_protection" {
  description = "Protect the instance from deletion."
  type        = bool
}

variable "database_name" {
  description = "Application database name."
  type        = string
  default     = "chidock"
}

variable "iam_service_accounts" {
  description = "Runtime keys and service-account emails."
  type        = map(string)
}

variable "iam_user_email" {
  description = "Google account email that signs in as an admin IAM database user."
  type        = string
}

variable "labels" {
  description = "Instance labels."
  type        = map(string)
}
