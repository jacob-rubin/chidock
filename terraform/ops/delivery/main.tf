# Must match backend.tf, which cannot read locals or variables.
locals {
  state_bucket = "chidock-tfstate-ef32"
}

# Applied after ops, dev, and prod; builds never read Terraform state.
data "terraform_remote_state" "ops" {
  backend = "gcs"
  config = {
    bucket = local.state_bucket
    prefix = "ops"
  }
}

data "terraform_remote_state" "dev" {
  backend = "gcs"
  config = {
    bucket = local.state_bucket
    prefix = "envs/dev"
  }
}

data "terraform_remote_state" "prod" {
  backend = "gcs"
  config = {
    bucket = local.state_bucket
    prefix = "envs/prod"
  }
}

locals {
  ops            = data.terraform_remote_state.ops.outputs
  ops_project_id = local.ops.ops_project_id
  region         = "us-central1"
  registry       = local.ops.artifact_registry_repo
  pipeline_name  = "chidock"

  # Pinned by digest; record changes in docs/exec-plans/EP-13-cloud-build-deploy.md.
  images = {
    node      = "node:24.22.2-slim@sha256:01d566e8d94d8c619591d78652babfccd3c6992a3dffa9ed5ab39e11cf6c70e9"
    cloud_sdk = "gcr.io/google.com/cloudsdktool/cloud-sdk:592.0.0-slim@sha256:08c9cb2c82625689f26172f46f2cefdf30c3449959a71492569a824b537d369f"
    skaffold  = "gcr.io/k8s-skaffold/skaffold:v2.25.0@sha256:a5d912fff7d686358bb733a8069e50201cf418db7509c8a6a421a3620fd3c410"
    builder   = "gcr.io/buildpacks/builder:google-24@sha256:96afc55cce80e7cd6006d19cb7d1a69d9156faf74047a2cd863a992927fbb80d"
  }
  pack = {
    version = "0.40.10"
    sha256  = "687c3616e21824a449b56d4f989613ca68c921c6cce670b4de4459b025233806"
  }
  # Newest Cloud Deploy-supported release on 2026-11-08; support ends 2027-11-16.
  skaffold_version = "2.25.0"

  config_bucket   = "chidock-deploy-config-${local.ops_project_id}"
  source_bucket   = "chidock-deploy-source-${local.ops_project_id}"
  artifact_bucket = "chidock-deploy-artifacts-${local.ops_project_id}"

  stage_order = ["dev", "prod"]
  environment_outputs = {
    dev  = data.terraform_remote_state.dev.outputs
    prod = data.terraform_remote_state.prod.outputs
  }
  targets = {
    for env, outputs in local.environment_outputs : env => {
      name              = "chidock-${env}"
      project_id        = outputs.project_id
      region            = outputs.region
      parameters        = outputs.cloud_deploy_parameters
      execution_account = local.ops.cloud_deploy_execution_service_accounts[env]
    }
  }
  build_accounts = local.ops.cloud_build_service_accounts
}

provider "google" {
  project               = local.ops_project_id
  region                = local.region
  billing_project       = local.ops_project_id
  user_project_override = true
}
