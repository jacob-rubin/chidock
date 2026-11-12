resource "google_clouddeploy_target" "this" {
  project           = var.project_id
  location          = var.region
  name              = var.name
  description       = var.description
  require_approval  = false
  deploy_parameters = var.parameters

  run {
    location = var.run_location
  }

  # One explicit configuration so no job falls back to a default account.
  execution_configs {
    usages            = ["RENDER", "PREDEPLOY", "DEPLOY", "VERIFY"]
    service_account   = var.execution_account
    artifact_storage  = var.artifact_storage
    execution_timeout = "3600s"
  }
}
