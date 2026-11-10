output "secret_id" {
  description = "Secret resource ID; the payload is never an output."
  value       = google_secret_manager_secret.this.id
}

output "version_name" {
  description = "Immutable version resource name that consumers pin."
  value       = google_secret_manager_secret_version.this.name
}

output "accessors" {
  description = "Members with secret access, by key."
  value       = tomap({ for key, grant in google_secret_manager_secret_iam_member.accessor : key => grant.member })
}
