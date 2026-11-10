variable "project_id" {
  description = "Project that owns the connection."
  type        = string
}

variable "region" {
  description = "Connection region."
  type        = string
}

variable "connection_name" {
  description = "Connection name."
  type        = string
}

variable "app_installation_id" {
  description = "Cloud Build GitHub App installation ID."
  type        = number
}

variable "oauth_token_secret_version" {
  description = "Secret Manager version resource name holding the connection's OAuth token."
  type        = string
}

variable "repository_name" {
  description = "Name of the linked repository resource."
  type        = string
}

variable "remote_uri" {
  description = "HTTPS clone URL of the GitHub repository."
  type        = string
}
