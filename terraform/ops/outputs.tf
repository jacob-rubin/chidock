output "ops_project_id" {
  description = "Project that holds Artifact Registry and the deployment identities."
  value       = local.ops_project_id
}

output "artifact_registry_repo" {
  description = "Image prefix, for example us-central1-docker.pkg.dev/<ops project>/chidock."
  value       = "${google_artifact_registry_repository.chidock.location}-docker.pkg.dev/${google_artifact_registry_repository.chidock.project}/${google_artifact_registry_repository.chidock.repository_id}"
}

output "artifact_registry_repository_id" {
  description = "Artifact Registry repository ID."
  value       = google_artifact_registry_repository.chidock.repository_id
}

output "artifact_registry_location" {
  description = "Artifact Registry location."
  value       = google_artifact_registry_repository.chidock.location
}

output "deployer_service_accounts" {
  description = "Deployer service account email for dev and prod."
  value       = { for env, account in google_service_account.deployer : env => account.email }
}

output "workload_identity_providers" {
  description = "Full Workload Identity provider resource name for dev and prod."
  value       = { for env, provider in google_iam_workload_identity_pool_provider.github : env => provider.name }
}
