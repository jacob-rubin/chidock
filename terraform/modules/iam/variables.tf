variable "project_members" {
  description = "Project-level IAM memberships by key."
  type = map(object({
    project = string
    role    = string
    member  = string
  }))
  default = {}
}

variable "service_account_members" {
  description = "Service-account IAM memberships by key; service_account_id is the account's resource name."
  type = map(object({
    service_account_id = string
    role               = string
    member             = string
  }))
  default = {}
}

variable "repository_members" {
  description = "Artifact Registry repository IAM memberships by key."
  type = map(object({
    project    = string
    location   = string
    repository = string
    role       = string
    member     = string
  }))
  default = {}
}
