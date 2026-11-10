output "emails" {
  description = "Service-account email by key."
  value       = tomap({ for key, account in google_service_account.this : key => account.email })
}

output "names" {
  description = "Service-account resource name by key, for service-account IAM."
  value       = tomap({ for key, account in google_service_account.this : key => account.name })
}

output "ids" {
  description = "Service-account resource ID by key, for Cloud Build triggers."
  value       = tomap({ for key, account in google_service_account.this : key => account.id })
}

output "account_ids" {
  description = "Service-account ID (the part before @) by key."
  value       = tomap({ for key, account in google_service_account.this : key => account.account_id })
}
