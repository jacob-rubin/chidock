output "pipeline_name" {
  description = "Delivery pipeline name."
  value       = google_clouddeploy_delivery_pipeline.this.name
}

output "stages" {
  description = "Stages in promotion order."
  value = [for stage in one(google_clouddeploy_delivery_pipeline.this.serial_pipeline).stages : {
    target_id = stage.target_id
    verify    = one(one(stage.strategy).standard).verify
    predeploy = one(one(one(stage.strategy).standard).predeploy).actions
  }]
}

output "targets" {
  description = "Target settings by key."
  value = { for key, target in google_clouddeploy_target.this : key => {
    name              = target.name
    run_location      = one(target.run).location
    require_approval  = target.require_approval
    parameters        = target.deploy_parameters
    usages            = toset(one(target.execution_configs).usages)
    service_account   = one(target.execution_configs).service_account
    artifact_storage  = one(target.execution_configs).artifact_storage
    execution_timeout = one(target.execution_configs).execution_timeout
  } }
}

output "releasers" {
  description = "Pipeline releaser members by key."
  value       = tomap({ for key, grant in google_clouddeploy_delivery_pipeline_iam_member.releaser : key => "${grant.role} ${grant.member}" })
}

output "parameter_rules" {
  description = "Parameter keys every target must set and keys only releases may set."
  value = {
    required     = var.required_parameters
    release_only = var.release_only_parameters
  }
}
