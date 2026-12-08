variable "project_id" {
  description = "Project that owns the pool."
  type        = string
}

variable "pool_id" {
  description = "Workload Identity pool ID; deleted IDs stay reserved for 30 days."
  type        = string
}

variable "display_name" {
  description = "Pool display name."
  type        = string
}

variable "attribute_condition" {
  description = "CEL condition every GitHub OIDC token must satisfy before Google exchanges it."
  type        = string

  validation {
    condition     = length(trimspace(var.attribute_condition)) > 0
    error_message = "attribute_condition must not be empty; without it any GitHub repository could use the pool."
  }
}

variable "attribute_mapping" {
  description = "Google attributes mapped from GitHub OIDC claims."
  type        = map(string)
}
