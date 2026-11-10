variable "project_id" {
  description = "Project that owns the pipeline and targets."
  type        = string
}

variable "region" {
  description = "Pipeline and target region."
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
  description = "Target keys in promotion order."
  type        = list(string)
}

variable "targets" {
  description = "Cloud Run targets by key."
  type = map(object({
    name              = string
    description       = string
    run_location      = string
    parameters        = map(string)
    execution_account = string
    artifact_storage  = string
  }))
}

variable "predeploy_actions" {
  description = "Skaffold custom actions every stage runs before deploying."
  type        = list(string)
}

variable "required_parameters" {
  description = "Parameter keys every target must set: manifest placeholders and verification inputs."
  type        = set(string)
}

variable "release_only_parameters" {
  description = "Parameter keys that only releases may set; Cloud Deploy rejects one key at two levels."
  type        = set(string)
  default     = []
}

variable "releasers" {
  description = "Members allowed to create releases and rollouts on this pipeline, by key."
  type        = map(string)
  default     = {}
}
