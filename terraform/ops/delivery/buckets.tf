module "config_bucket" {
  source = "../../modules/storage"

  project_id = local.ops_project_id
  name       = local.config_bucket
  location   = local.region
  versioning = true

  objects = {
    "skaffold.yaml"    = { content = local.skaffold_config, content_type = "text/yaml" }
    "api-service.yaml" = { content = local.api_service_manifest, content_type = "text/yaml" }
  }

  members = {
    release_read = { role = "roles/storage.objectViewer", member = "serviceAccount:${local.build_accounts["release"]}" }
  }
}

# Holds the source archives gcloud uploads for each release; never the checkout.
module "source_bucket" {
  source = "../../modules/storage"

  project_id = local.ops_project_id
  name       = local.source_bucket
  location   = local.region

  members = merge(
    {
      # gcloud reads bucket metadata before uploading to an explicit staging directory.
      release_bucket_read = { role = "roles/storage.legacyBucketReader", member = "serviceAccount:${local.build_accounts["release"]}" }
      release_upload      = { role = "roles/storage.objectCreator", member = "serviceAccount:${local.build_accounts["release"]}" }
    },
    { for env, target in local.targets : "${env}_render" => { role = "roles/storage.objectViewer", member = "serviceAccount:${target.execution_account}" } },
  )
}

# Render, hook, deploy, and verify output; an explicit bucket keeps execution accounts away from
# project-wide storage.
module "artifact_bucket" {
  source = "../../modules/storage"

  project_id = local.ops_project_id
  name       = local.artifact_bucket
  location   = local.region

  members = {
    for env, target in local.targets : "${env}_jobs" => { role = "roles/storage.objectUser", member = "serviceAccount:${target.execution_account}" }
  }
}
