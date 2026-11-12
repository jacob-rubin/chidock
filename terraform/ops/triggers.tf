# Each trigger runs a Cloud Build config file from the pushed commit, so a build always matches the
# code it builds. Terraform owns the trigger, its account, its ref filter, and its substitutions.
locals {
  triggers = {
    main = {
      name            = "chidock-main"
      description     = "Build missing images, create the commit release, and verify it in dev"
      service_account = module.cloud_build_accounts.ids["release"]
      branch          = "^main$"
      filename        = "deploy/cloudbuild/release.yaml"
      substitutions = {
        _OPS_PROJECT   = local.ops_project_id
        _REGION        = var.region
        _PIPELINE      = local.pipeline_name
        _REGISTRY      = local.registry_prefix
        _SOURCE_BUCKET = module.source_bucket.name
      }
    }
    prod_tag = {
      name            = "chidock-prod-tag"
      description     = "Promote the dev-verified release for a vX.Y.Z tag to prod"
      service_account = module.cloud_build_accounts.ids["promote"]
      tag             = "^v[0-9]+[.][0-9]+[.][0-9]+$"
      filename        = "deploy/cloudbuild/promote.yaml"
      substitutions = {
        _OPS_PROJECT = local.ops_project_id
        _REGION      = var.region
        _PIPELINE    = local.pipeline_name
      }
    }
  }

  # Cloud Build rejects a build that reads an undefined substitution or is given an unused one.
  build_file_substitutions = {
    for key, trigger in local.triggers : key => toset(flatten(
      regexall("\\$\\{?(_[A-Z0-9_]+)", file("${path.module}/../../${trigger.filename}"))
    ))
  }
}

module "triggers" {
  source = "../modules/cloud-build/triggers"

  project_id    = local.ops_project_id
  region        = var.region
  repository_id = module.github_connection.repository_id
  triggers      = local.triggers
}
