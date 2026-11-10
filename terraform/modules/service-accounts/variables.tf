variable "project_id" {
  description = "Project that owns the service accounts."
  type        = string
}

variable "accounts" {
  description = "Service accounts by key."
  type = map(object({
    account_id   = string
    display_name = string
  }))
}
