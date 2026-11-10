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

variable "enabled" {
  description = "Run builds on matching pushes; false keeps every trigger disabled."
  type        = bool
}

variable "build_timeout" {
  description = "Whole-build timeout."
  type        = string
}

variable "triggers" {
  description = "Triggers by key, each with a complete inline build."
  type = map(object({
    name            = string
    description     = string
    service_account = string
    branch          = optional(string)
    tag             = optional(string)
    substitutions   = map(string)
    steps = list(object({
      id         = string
      name       = string
      entrypoint = string
      args       = list(string)
      env        = list(string)
      wait_for   = list(string)
      timeout    = string
      volumes = list(object({
        name = string
        path = string
      }))
    }))
  }))
}
