variable "cloud_build_triggers_enabled" {
  description = "Enable the main and tag triggers only after ops, dev, prod, and delivery have been applied."
  type        = bool
  default     = false
}
