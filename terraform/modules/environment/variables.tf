variable "env" {
  description = "Environment name: dev or prod."
  type        = string
  validation {
    condition     = contains(["dev", "prod"], var.env)
    error_message = "env must be dev or prod."
  }
}

variable "project_id" {
  description = "Environment Google Cloud project ID."
  type        = string
}

variable "project_number" {
  description = "Environment Google Cloud project number."
  type        = string
}

variable "region" {
  description = "Region for runtime resources and Firestore."
  type        = string
  default     = "us-central1"
}

variable "ops_project_id" {
  description = "Project containing Artifact Registry and deployment identities."
  type        = string
}

variable "artifact_registry_repository_id" {
  description = "Ops Artifact Registry repository ID."
  type        = string
}

variable "artifact_registry_location" {
  description = "Ops Artifact Registry repository location."
  type        = string
}

variable "deployer_service_account_email" {
  description = "Matching environment deployer service-account email from ops."
  type        = string
}

variable "billing_account_id" {
  description = "Billing account that owns the environment budget."
  type        = string
}

variable "alert_email" {
  description = "Recipient for monitoring and budget notifications."
  type        = string
}

variable "budget_amount_usd" {
  description = "Monthly budget in whole US dollars."
  type        = number
  default     = 25
}

variable "api_max_instances" {
  description = "Maximum number of API instances."
  type        = number
}

variable "firestore_delete_protection" {
  description = "Protect the database and abandon it on removal from state."
  type        = bool
}

variable "refresh_schedule_enabled" {
  description = "Enable only after real images and authenticated smoke checks pass."
  type        = bool
  default     = false
}

variable "maps_provider" {
  description = "Maps implementation: fake initially, apple after EP-09 setup."
  type        = string
  default     = "fake"
  validation {
    condition     = contains(["fake", "apple"], var.maps_provider)
    error_message = "maps_provider must be fake or apple."
  }
}

variable "apple_maps_team_id" {
  description = "Apple developer team ID; unused with fake maps."
  type        = string
  default     = ""
}

variable "apple_maps_key_id" {
  description = "Apple Maps signing key ID; unused with fake maps."
  type        = string
  default     = ""
}

variable "ios_bundle_id" {
  description = "Bundle ID registered with Firebase for the iOS app."
  type        = string
  default     = "com.jacobrubin.chidock"
}

variable "api_placeholder_image" {
  description = "Initial API image; subsequent image changes belong to CI/CD."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

variable "job_placeholder_image" {
  description = "Initial refresh image; subsequent image changes belong to CI/CD."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/job:latest"
}
