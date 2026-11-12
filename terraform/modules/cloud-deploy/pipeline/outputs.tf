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

output "releasers" {
  description = "Pipeline releaser members by key."
  value       = tomap({ for key, grant in google_clouddeploy_delivery_pipeline_iam_member.releaser : key => "${grant.role} ${grant.member}" })
}
