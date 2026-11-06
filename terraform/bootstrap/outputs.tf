output "suffix" {
  description = "Random 4-hex-character suffix shared by the project IDs and the state bucket."
  value       = random_id.suffix.hex
}

output "project_ids" {
  description = "Project ID for each environment."
  value       = { for env, project in google_project.this : env => project.project_id }
}

output "project_numbers" {
  description = "Project number for each environment."
  value       = { for env, project in google_project.this : env => project.number }
}

output "ops_project_id" {
  description = "Project that holds Terraform state, Artifact Registry, and deployment identities."
  value       = google_project.this["ops"].project_id
}

output "state_bucket" {
  description = "GCS bucket holding Terraform state for every root."
  value       = google_storage_bucket.tfstate.name
}

output "region" {
  description = "Default region for regional resources."
  value       = var.region
}
