variable "project_id" {
  description = "Environment project ID."
  type        = string
}

variable "env" {
  description = "Environment name shown in the app's display name."
  type        = string
}

variable "ios_bundle_id" {
  description = "Bundle ID registered for the iOS app."
  type        = string
}
