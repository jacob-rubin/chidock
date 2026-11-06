variable "state_bucket" {
  description = "Terraform state bucket created by the bootstrap root."
  type        = string
}

variable "region" {
  description = "Region for Artifact Registry."
  type        = string
  default     = "us-central1"
}

variable "github_owner" {
  description = "GitHub owner of the repository; used in the workflow_ref trust condition."
  type        = string
  default     = "jacob-rubin"

  # Interpolated into CEL string literals, so quotes and spaces must be impossible.
  validation {
    condition     = can(regex("^[A-Za-z0-9][A-Za-z0-9-]{0,38}$", var.github_owner))
    error_message = "github_owner must be a GitHub user or organization name (letters, digits, and hyphens)."
  }
}

variable "github_repo" {
  description = "GitHub repository name; used in the workflow_ref trust condition."
  type        = string
  default     = "chidock"

  validation {
    condition     = can(regex("^[A-Za-z0-9._-]{1,100}$", var.github_repo))
    error_message = "github_repo must be a GitHub repository name (letters, digits, '.', '_', and '-')."
  }
}

variable "github_repository_id" {
  description = "Numeric GitHub repository ID, as a string."
  type        = string

  validation {
    condition     = can(regex("^[0-9]+$", var.github_repository_id))
    error_message = "github_repository_id must be the numeric repository ID, for example \"123456789\"."
  }
}

variable "github_owner_id" {
  description = "Numeric GitHub owner ID, as a string."
  type        = string

  validation {
    condition     = can(regex("^[0-9]+$", var.github_owner_id))
    error_message = "github_owner_id must be the numeric owner ID, for example \"12345678\"."
  }
}
