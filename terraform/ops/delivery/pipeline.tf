module "cloud_deploy" {
  source = "../../modules/cloud-deploy"

  project_id    = local.ops_project_id
  region        = local.region
  pipeline_name = local.pipeline_name
  description   = "ChiDock API and refresh job: dev, then prod"
  stages        = local.stage_order

  targets = {
    for env, target in local.targets : env => {
      name              = target.name
      description       = "ChiDock ${env} Cloud Run service"
      run_location      = "projects/${target.project_id}/locations/${target.region}"
      parameters        = target.parameters
      execution_account = target.execution_account
      artifact_storage  = "gs://${module.artifact_bucket.name}"
    }
  }

  predeploy_actions       = ["update-refresh-job"]
  required_parameters     = setunion(local.manifest_parameters, toset(local.runtime_parameters))
  release_only_parameters = ["REFRESH_JOB_IMAGE"]
  releasers               = { for key, email in local.build_accounts : key => "serviceAccount:${email}" }
}
