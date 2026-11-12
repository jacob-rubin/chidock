variable "project_id" {
  description = "Project that owns the pipeline."
  type        = string
}

variable "region" {
  description = "Pipeline region."
  type        = string
}

variable "pipeline_name" {
  description = "Delivery pipeline name."
  type        = string
}

variable "description" {
  description = "Delivery pipeline description."
  type        = string
}

variable "stages" {
  description = "Target names in promotion order."
  type        = list(string)
}

variable "predeploy_actions" {
  description = "Skaffold custom actions every stage runs before deploying."
  type        = list(string)
}

variable "releasers" {
  description = "Members allowed to create releases and rollouts on this pipeline, by key."
  type        = map(string)
  default     = {}
}
