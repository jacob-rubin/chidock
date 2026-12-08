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

variable "cloud_deploy_execution_service_account_email" {
  description = "Matching environment Cloud Deploy execution service-account email from ops."
  type        = string
}

variable "deployer_service_account_email" {
  description = "Matching environment GitHub Actions deployer service-account email from ops."
  type        = string
}

variable "cloud_deploy_target_name" {
  description = "Cloud Deploy target name the ops pipeline stage for this environment refers to."
  type        = string
}

variable "cloud_deploy_artifact_storage" {
  description = "gs:// URI of the ops bucket for Cloud Deploy job artifacts."
  type        = string
}

variable "cloud_deploy_required_parameters" {
  description = "Parameter keys the target must set, from the ops release configuration."
  type        = set(string)
}

variable "cloud_deploy_release_only_parameters" {
  description = "Parameter keys that only releases may set, from the ops release configuration."
  type        = set(string)
}

variable "appcheck_smoke_owner_email" {
  description = "Google account allowed to mint App Check tokens as the smoke signer."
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

variable "apple_maps_private_key_file" {
  description = "Required local .p8 path. File contents are used only for validation and the Secret Manager write-only argument."
  type        = string
  nullable    = false
  validation {
    condition = try(
      length(trimspace(sensitive(file(var.apple_maps_private_key_file)))) > 0, false
    )
    error_message = "apple_maps_private_key_file must identify a readable, nonempty file."
  }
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

variable "refresh_interval_minutes" {
  description = "Scheduled refresh cadence in minutes: 1, 5, or 10."
  type        = number
  default     = 1
  validation {
    condition     = contains([1, 5, 10], var.refresh_interval_minutes)
    error_message = "refresh_interval_minutes must be 1, 5, or 10."
  }
}

variable "snapshot_stale_after_seconds" {
  description = "Seconds without a successful snapshot write before alerting."
  type        = number
  default     = 300
  validation {
    condition = (
      var.snapshot_stale_after_seconds > 0 &&
      floor(var.snapshot_stale_after_seconds) == var.snapshot_stale_after_seconds &&
      var.snapshot_stale_after_seconds > var.refresh_interval_minutes * 60
    )
    error_message = "snapshot_stale_after_seconds must be a positive integer greater than refresh_interval_minutes * 60."
  }
}

variable "refresh_failure_window_seconds" {
  description = "Failure-count window in seconds, covering at least three scheduled failures."
  type        = number
  default     = 300
  validation {
    condition = (
      var.refresh_failure_window_seconds % 60 == 0 &&
      var.refresh_failure_window_seconds >= (3 * var.refresh_interval_minutes + 1) * 60
    )
    error_message = "refresh_failure_window_seconds must be a whole multiple of 60 and at least (3 * refresh_interval_minutes + 1) * 60."
  }
}
