variable "billing_account_id" {
  description = "Billing account that owns the budget."
  type        = string
}

variable "display_name" {
  description = "Budget name."
  type        = string
}

variable "project_number" {
  description = "Project number the budget watches."
  type        = string
}

variable "amount_usd" {
  description = "Monthly budget in whole US dollars."
  type        = number
}

variable "notification_channel" {
  description = "Monitoring channel that receives budget alerts."
  type        = string
}
