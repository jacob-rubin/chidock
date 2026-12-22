variable "project_id" {
  description = "Environment project ID."
  type        = string
}

variable "region" {
  description = "Cloud Run region."
  type        = string
}

variable "labels" {
  description = "Labels on the services."
  type        = map(string)
}

variable "deletion_protection" {
  description = "Protect the services from deletion."
  type        = bool
}

variable "api" {
  description = "API service settings; GitHub Actions changes only the image afterwards."
  type = object({
    service_account = string
    min_instances   = number
    max_instances   = number
    image           = string
    env             = map(string)
  })
}

variable "refresh" {
  description = "Refresh service settings; GitHub Actions changes only the image afterwards."
  type = object({
    service_account = string
    image           = string
    env             = map(string)
  })
}

variable "refresh_invoker" {
  description = "Member allowed to invoke the refresh service, normally the scheduler's account."
  type        = string
}
