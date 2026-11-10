variable "project_id" {
  description = "Environment project ID."
  type        = string
}

variable "region" {
  description = "Database location."
  type        = string
}

variable "delete_protection" {
  description = "Protect the database and abandon it on removal from state."
  type        = bool
}
