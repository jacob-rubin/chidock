output "ops_project_id" {
  description = "Project that holds Artifact Registry, Cloud Build, Cloud Deploy, and the deployment identities."
  value       = local.ops_project_id
}

output "artifact_registry_repo" {
  description = "Image prefix, for example us-central1-docker.pkg.dev/<ops project>/chidock."
  value       = module.artifact_registry.image_prefix
}

output "artifact_registry_repository_id" {
  description = "Artifact Registry repository ID."
  value       = module.artifact_registry.repository_id
}

output "artifact_registry_location" {
  description = "Artifact Registry location."
  value       = module.artifact_registry.location
}

output "cloud_build_repository_id" {
  description = "Cloud Build repository resource linked through the GitHub App connection."
  value       = module.github_connection.repository_id
}

output "cloud_build_service_accounts" {
  description = "Build service-account emails for release and promote triggers."
  value       = module.cloud_build_accounts.emails
}

output "cloud_build_service_account_ids" {
  description = "Build service-account resource IDs that triggers run as."
  value       = module.cloud_build_accounts.ids
}

output "cloud_deploy_execution_service_accounts" {
  description = "Cloud Deploy execution service-account email for dev and prod."
  value       = module.cloud_deploy_accounts.emails
}
