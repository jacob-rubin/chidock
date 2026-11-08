variable "state_bucket" {
  description = "Existing GCS state bucket used by bootstrap, ops, and this root."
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

variable "appcheck_smoke_owner_email" {
  description = "Google account allowed to mint App Check tokens as the smoke signer."
  type        = string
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
  description = "Required local .p8 path, absolute or relative to this environment root."
  type        = string
  nullable    = false
  validation {
    condition = try(
      fileexists(pathexpand(var.apple_maps_private_key_file)), false
    )
    error_message = "apple_maps_private_key_file must identify an existing file."
  }
}
