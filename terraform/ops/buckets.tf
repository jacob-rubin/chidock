# Release configuration now comes from deploy/release in each commit. Forget the old config bucket
# without destroying it; a person deletes it (see EP-13), then this block can go.
removed {
  from = module.config_bucket

  lifecycle {
    destroy = false
  }
}

# Holds the source archives gcloud uploads for each release; never the checkout.
module "source_bucket" {
  source = "../modules/storage"

  project_id = local.ops_project_id
  name       = local.source_bucket
  location   = var.region

  members = merge(
    {
      # gcloud reads bucket metadata before uploading to an explicit staging directory.
      release_bucket_read = { role = "roles/storage.legacyBucketReader", member = "serviceAccount:${module.cloud_build_accounts.emails["release"]}" }
      release_upload      = { role = "roles/storage.objectCreator", member = "serviceAccount:${module.cloud_build_accounts.emails["release"]}" }
    },
    { for env, email in module.cloud_deploy_accounts.emails : "${env}_render" => { role = "roles/storage.objectViewer", member = "serviceAccount:${email}" } },
  )
}

# Render, hook, deploy, and verify output; an explicit bucket keeps execution accounts away from
# project-wide storage.
module "artifact_bucket" {
  source = "../modules/storage"

  project_id = local.ops_project_id
  name       = local.artifact_bucket
  location   = var.region

  members = {
    for env, email in module.cloud_deploy_accounts.emails : "${env}_jobs" => { role = "roles/storage.objectUser", member = "serviceAccount:${email}" }
  }
}
