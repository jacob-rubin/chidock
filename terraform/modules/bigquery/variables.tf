variable "project_id" {
  description = "Environment project ID."
  type        = string
}

variable "region" {
  description = "Dataset location."
  type        = string
}

variable "labels" {
  description = "Labels applied to the dataset and table."
  type        = map(string)
}

variable "writer_member" {
  description = "IAM member that inserts history rows."
  type        = string
}
