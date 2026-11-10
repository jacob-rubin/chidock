variable "project_id" {
  description = "Project whose APIs this module enables."
  type        = string
}

variable "services" {
  description = "Service names to enable, for example run.googleapis.com."
  type        = set(string)
}
