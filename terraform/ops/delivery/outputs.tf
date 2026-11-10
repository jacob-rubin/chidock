output "pipeline_name" {
  description = "Cloud Deploy delivery pipeline."
  value       = module.cloud_deploy.pipeline_name
}

output "target_names" {
  description = "Cloud Deploy target for dev and prod."
  value       = tomap({ for env, target in module.cloud_deploy.targets : env => target.name })
}

output "trigger_names" {
  description = "Cloud Build trigger names."
  value       = tomap({ for key, trigger in module.triggers.triggers : key => trigger.name })
}

output "config_bucket" {
  description = "Versioned bucket holding skaffold.yaml and api-service.yaml for new releases."
  value       = module.config_bucket.name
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
  description = "Skaffold configuration published for new releases."
  value       = local.skaffold_config
}

output "api_service_manifest" {
  description = "Cloud Run service manifest published for new releases."
  value       = local.api_service_manifest
}
