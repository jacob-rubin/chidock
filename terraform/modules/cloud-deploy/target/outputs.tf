output "target" {
  description = "Target settings."
  value = {
    name              = google_clouddeploy_target.this.name
    project           = google_clouddeploy_target.this.project
    location          = google_clouddeploy_target.this.location
    run_location      = one(google_clouddeploy_target.this.run).location
    require_approval  = google_clouddeploy_target.this.require_approval
    parameters        = google_clouddeploy_target.this.deploy_parameters
    usages            = toset(one(google_clouddeploy_target.this.execution_configs).usages)
    service_account   = one(google_clouddeploy_target.this.execution_configs).service_account
    artifact_storage  = one(google_clouddeploy_target.this.execution_configs).artifact_storage
    execution_timeout = one(google_clouddeploy_target.this.execution_configs).execution_timeout
  }
}
