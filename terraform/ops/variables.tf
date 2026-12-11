variable "region" {
  description = "Region for Artifact Registry."
  type        = string
  default     = "us-central1"
}

variable "github_owner" {
  description = "GitHub owner of the repository the deployers federate to."
  type        = string
  default     = "jacob-rubin"

  validation {
    condition     = can(regex("^[A-Za-z0-9][A-Za-z0-9-]{0,38}$", var.github_owner))
    error_message = "github_owner must be a GitHub user or organization name (letters, digits, and hyphens)."
  }
}

variable "github_repo" {
  description = "GitHub repository name the deployers federate to."
  type        = string
  default     = "chidock"

  validation {
    condition     = can(regex("^[A-Za-z0-9._-]{1,100}$", var.github_repo))
    error_message = "github_repo must be a GitHub repository name (letters, digits, '.', '_', and '-')."
  }
}

variable "github_repository_id" {
  description = "Numeric GitHub repository ID (gh api repos/<owner>/<repo> --jq .id). Federation matches IDs because a deleted repository's name can be reused."
  type        = number

  validation {
    condition     = var.github_repository_id > 0 && floor(var.github_repository_id) == var.github_repository_id
    error_message = "github_repository_id must be the positive numeric repository ID."
  }
}

variable "github_owner_id" {
  description = "Numeric GitHub owner ID (gh api repos/<owner>/<repo> --jq .owner.id)."
  type        = number

  validation {
    condition     = var.github_owner_id > 0 && floor(var.github_owner_id) == var.github_owner_id
    error_message = "github_owner_id must be the positive numeric owner ID."
  }
}
