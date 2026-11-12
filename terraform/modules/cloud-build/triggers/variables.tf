variable "project_id" {
  description = "Project that owns the triggers."
  type        = string
}

variable "region" {
  description = "Trigger region."
  type        = string
}

variable "repository_id" {
  description = "Linked Cloud Build repository the triggers watch."
  type        = string
}

variable "triggers" {
  description = "Triggers by key, each running a Cloud Build config file at a repository-relative path."
  type = map(object({
    name            = string
    description     = string
    service_account = string
    branch          = optional(string)
    tag             = optional(string)
    filename        = string
    substitutions   = map(string)
  }))
}
