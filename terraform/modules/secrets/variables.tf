variable "project_id" {
  description = "Project that owns the secret."
  type        = string
}

variable "secret_id" {
  description = "Secret Manager secret ID."
  type        = string
}

variable "labels" {
  description = "Secret labels."
  type        = map(string)
  default     = {}
}

variable "payload_file" {
  description = "Local file whose contents become the secret version; read only into a write-only argument."
  type        = string
}

variable "accessors" {
  description = "Members allowed to read the secret, by key."
  type        = map(string)
  default     = {}
}
