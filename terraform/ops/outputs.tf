output "ops_project_id" {
  description = "Project that holds Artifact Registry and the GitHub Actions deployment identities."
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

output "workload_identity_providers" {
  description = "Workload Identity provider resource name by environment, for the WIF_PROVIDER GitHub variable."
  value       = { for env, pool in module.workload_identity : env => pool.provider_name }
}

output "deployer_service_accounts" {
  description = "GitHub Actions deployer service-account email by environment, for the DEPLOYER_SA GitHub variable."
  value       = module.github_deployers.emails
}
