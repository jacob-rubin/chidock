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

variable "apple_team_id" {
  description = "Ten-character Apple Developer Team ID for App Attest."
  type        = string
  validation {
    condition     = can(regex("^[A-Z0-9]{10}$", var.apple_team_id))
    error_message = "apple_team_id must be 10 uppercase letters or digits."
  }
}
