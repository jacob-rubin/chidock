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

output "workload_identity_providers" {
  description = "Workload Identity provider resource name by environment, for the WIF_PROVIDER GitHub variable."
  value       = { for env, pool in module.workload_identity : env => pool.provider_name }
}

output "deployer_service_accounts" {
  description = "GitHub Actions deployer service-account email by environment, for the DEPLOYER_SA GitHub variable."
  value       = module.github_deployers.emails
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

output "cloud_deploy_target_names" {
  description = "Cloud Deploy target each environment root creates for its pipeline stage."
  value       = local.cloud_deploy_targets
}

output "cloud_deploy_artifact_storage" {
  description = "gs:// URI each environment's target stores Cloud Deploy job artifacts in."
  value       = "gs://${module.artifact_bucket.name}"
}

output "cloud_deploy_parameter_rules" {
  description = "Parameter keys every target must set and keys only releases may set."
  value       = local.cloud_deploy_parameter_rules
}

output "pipeline_name" {
  description = "Cloud Deploy delivery pipeline."
  value       = module.cloud_deploy_pipeline.pipeline_name
}

output "trigger_names" {
  description = "Cloud Build trigger names."
  value       = tomap({ for key, trigger in module.triggers.triggers : key => trigger.name })
}

output "cloud_build_files" {
  description = "Build config file each trigger runs, relative to the repository root."
  value       = { for key, trigger in local.triggers : key => trigger.filename }

  precondition {
    condition     = alltrue([for key, trigger in local.triggers : local.build_file_substitutions[key] == toset(keys(trigger.substitutions))])
    error_message = "Each Cloud Build file must read exactly the _SUBSTITUTIONS its trigger defines."
  }
}

output "source_bucket" {
  description = "Bucket holding each release's uploaded configuration source."
  value       = module.source_bucket.name
}

output "artifact_bucket" {
  description = "Bucket holding Cloud Deploy render, hook, deploy, and verify artifacts."
  value       = module.artifact_bucket.name
}

output "skaffold_config" {
  description = "Skaffold configuration in deploy/release that new releases upload."
  value       = local.skaffold_config
}

output "api_service_manifest" {
  description = "Cloud Run service manifest in deploy/release that new releases upload."
  value       = local.api_service_manifest
}
