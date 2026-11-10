variable "project_id" {
  description = "Project that owns the bucket."
  type        = string
}

variable "name" {
  description = "Globally unique bucket name."
  type        = string
}

variable "location" {
  description = "Bucket location."
  type        = string
}

variable "versioning" {
  description = "Keep previous object generations."
  type        = bool
  default     = false
}

variable "objects" {
  description = "Objects to publish, by object name."
  type = map(object({
    content      = string
    content_type = string
  }))
  default = {}
}

variable "members" {
  description = "Bucket IAM memberships by key."
  type = map(object({
    role   = string
    member = string
  }))
  default = {}
}
