variable "project_id" {
  description = "Environment project ID."
  type        = string
}

variable "region" {
  description = "Cloud Run region."
  type        = string
}

variable "labels" {
  description = "Labels on the service and the job."
  type        = map(string)
}

variable "deletion_protection" {
  description = "Protect the service and job from deletion."
  type        = bool
}

variable "api" {
  description = "API service settings; GitHub Actions changes only the image afterwards."
  type = object({
    service_account = string
    max_instances   = number
    image           = string
    env             = map(string)
  })
}

variable "refresh_job" {
  description = "Refresh job settings; GitHub Actions changes only the image afterwards."
  type = object({
    service_account = string
    image           = string
    env             = map(string)
  })
}

variable "refresh_job_invoker" {
  description = "Member allowed to run the refresh job, normally the scheduler's account."
  type        = string
}
