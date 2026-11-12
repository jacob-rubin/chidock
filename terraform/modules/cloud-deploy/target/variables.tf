variable "project_id" {
  description = "Project that owns the target; the pipeline's project."
  type        = string
}

variable "region" {
  description = "Target region; the pipeline's region."
  type        = string
}

variable "name" {
  description = "Target name the pipeline stage refers to."
  type        = string
}

variable "description" {
  description = "Target description."
  type        = string
}

variable "run_location" {
  description = "Cloud Run location, as projects/<project>/locations/<region>."
  type        = string
}

variable "parameters" {
  description = "Deploy parameters the release configuration reads; the caller validates their keys."
  type        = map(string)
}

variable "execution_account" {
  description = "Service-account email every Cloud Deploy job for this target runs as."
  type        = string
}

variable "artifact_storage" {
  description = "gs:// URI for render, hook, deploy, and verify artifacts."
  type        = string
}
