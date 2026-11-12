# The dev and prod roots create the targets these stages name, because target parameters come from
# each environment's Terraform outputs.
module "cloud_deploy_pipeline" {
  source = "../modules/cloud-deploy/pipeline"

  project_id        = local.ops_project_id
  region            = var.region
  pipeline_name     = local.pipeline_name
  description       = "ChiDock API and refresh job: dev, then prod"
  stages            = [for env in local.stage_order : local.cloud_deploy_targets[env]]
  predeploy_actions = ["update-refresh-job"]
  releasers         = local.build_members

  depends_on = [module.apis]
}
