# Resources applied before the module split (EP-13). Removing these blocks once every
# environment has been applied with them is safe; keeping them costs nothing.
moved {
  from = google_project_service.environment["run.googleapis.com"]
  to   = module.apis.google_project_service.this["run.googleapis.com"]
}

moved {
  from = google_project_service.environment["firestore.googleapis.com"]
  to   = module.apis.google_project_service.this["firestore.googleapis.com"]
}

moved {
  from = google_project_service.environment["cloudscheduler.googleapis.com"]
  to   = module.apis.google_project_service.this["cloudscheduler.googleapis.com"]
}

moved {
  from = google_project_service.environment["secretmanager.googleapis.com"]
  to   = module.apis.google_project_service.this["secretmanager.googleapis.com"]
}

moved {
  from = google_project_service.environment["monitoring.googleapis.com"]
  to   = module.apis.google_project_service.this["monitoring.googleapis.com"]
}

moved {
  from = google_project_service.environment["logging.googleapis.com"]
  to   = module.apis.google_project_service.this["logging.googleapis.com"]
}

moved {
  from = google_project_service.environment["firebase.googleapis.com"]
  to   = module.apis.google_project_service.this["firebase.googleapis.com"]
}

moved {
  from = google_project_service.environment["firebaseappcheck.googleapis.com"]
  to   = module.apis.google_project_service.this["firebaseappcheck.googleapis.com"]
}

moved {
  from = google_service_account.runtime["api"]
  to   = module.service_accounts.google_service_account.this["api"]
}

moved {
  from = google_service_account.runtime["refresh"]
  to   = module.service_accounts.google_service_account.this["refresh"]
}

moved {
  from = google_service_account.runtime["scheduler"]
  to   = module.service_accounts.google_service_account.this["scheduler"]
}

moved {
  from = google_service_account.appcheck_smoke
  to   = module.service_accounts.google_service_account.this["appcheck_smoke"]
}

moved {
  from = google_project_iam_member.environment["api_read"]
  to   = module.iam.google_project_iam_member.this["api_read"]
}

moved {
  from = google_project_iam_member.environment["refresh_write"]
  to   = module.iam.google_project_iam_member.this["refresh_write"]
}

moved {
  from = google_project_iam_member.environment["appcheck_smoke_mint"]
  to   = module.iam.google_project_iam_member.this["appcheck_smoke_mint"]
}

moved {
  from = google_service_account_iam_member.appcheck_smoke_token_creator["self"]
  to   = module.iam.google_service_account_iam_member.this["appcheck_smoke_self"]
}

moved {
  from = google_service_account_iam_member.appcheck_smoke_owner_token_creator
  to   = module.iam.google_service_account_iam_member.this["appcheck_smoke_owner"]
}

moved {
  from = google_artifact_registry_repository_iam_member.cloud_run
  to   = module.ops_iam.google_artifact_registry_repository_iam_member.this["cloud_run_agent"]
}

moved {
  from = google_secret_manager_secret.apple_maps_private_key
  to   = module.apple_maps_key.google_secret_manager_secret.this
}

moved {
  from = terraform_data.apple_maps_private_key
  to   = module.apple_maps_key.terraform_data.payload
}

moved {
  from = google_secret_manager_secret_version.apple_maps_private_key
  to   = module.apple_maps_key.google_secret_manager_secret_version.this
}

moved {
  from = google_secret_manager_secret_iam_member.api
  to   = module.apple_maps_key.google_secret_manager_secret_iam_member.accessor["api"]
}

moved {
  from = google_firebase_project.this
  to   = module.firebase.google_firebase_project.this
}

moved {
  from = google_firebase_apple_app.ios
  to   = module.firebase.google_firebase_apple_app.ios
}

moved {
  from = google_firestore_database.default
  to   = module.firestore.google_firestore_database.default
}

moved {
  from = google_firestore_field.snapshot_expiry
  to   = module.firestore.google_firestore_field.snapshot_expiry
}

moved {
  from = google_firestore_field.station_arrays
  to   = module.firestore.google_firestore_field.station_arrays
}

moved {
  from = google_cloud_run_v2_service.api
  to   = module.cloud_run.google_cloud_run_v2_service.api
}

moved {
  from = google_cloud_run_v2_service_iam_member.public
  to   = module.cloud_run.google_cloud_run_v2_service_iam_member.public
}

moved {
  from = google_cloud_run_v2_job.refresh
  to   = module.cloud_run.google_cloud_run_v2_job.refresh
}

moved {
  from = google_cloud_run_v2_job_iam_member.scheduler
  to   = module.cloud_run.google_cloud_run_v2_job_iam_member.scheduler
}

moved {
  from = google_cloud_scheduler_job.refresh
  to   = module.scheduler.google_cloud_scheduler_job.refresh
}

moved {
  from = google_monitoring_notification_channel.email
  to   = module.monitoring.google_monitoring_notification_channel.email
}

moved {
  from = google_logging_metric.snapshot_written
  to   = module.monitoring.google_logging_metric.snapshot_written
}

moved {
  from = google_logging_project_exclusion.api_requests
  to   = module.monitoring.google_logging_project_exclusion.api_requests
}

moved {
  from = google_monitoring_alert_policy.refresh_failed
  to   = module.monitoring.google_monitoring_alert_policy.refresh_failed
}

moved {
  from = google_monitoring_alert_policy.station_stale
  to   = module.monitoring.google_monitoring_alert_policy.station_stale
}

moved {
  from = google_billing_budget.env
  to   = module.budget.google_billing_budget.this
}
