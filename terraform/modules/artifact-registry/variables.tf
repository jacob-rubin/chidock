variable "project_id" {
  description = "Project that owns the repository."
  type        = string
}

variable "location" {
  description = "Repository region."
  type        = string
}

variable "repository_id" {
  description = "Docker repository ID."
  type        = string
}

variable "description" {
  description = "Repository description."
  type        = string
}

variable "labels" {
  description = "Repository labels."
  type        = map(string)
  default     = {}
}
