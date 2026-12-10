locals {
  # Created once by terraform/bootstrap. Hardcoded so no root reads bootstrap state.
  ops_project_id     = "chidock-ops-ef32"
  ops_project_number = "352437610726"

  cloud_build_agent  = "serviceAccount:service-${local.ops_project_number}@gcp-sa-cloudbuild.iam.gserviceaccount.com"
  cloud_deploy_agent = "serviceAccount:service-${local.ops_project_number}@gcp-sa-clouddeploy.iam.gserviceaccount.com"
  build_members      = { for key, email in module.cloud_build_accounts.emails : key => "serviceAccount:${email}" }
  registry = {
    project    = local.ops_project_id
    location   = module.artifact_registry.location
    repository = module.artifact_registry.repository_id
  }

  # Release builds push images; promotion builds only read them.
  registry_roles = {
    release = "roles/artifactregistry.writer"
    promote = "roles/artifactregistry.reader"
  }

  # Creating a release renders for every target and starts the dev rollout; promotion creates
  # only prod rollouts. Cloud Deploy requires callers to act as the account each job uses.
  build_acts_as = {
    release_dev  = { build = "release", env = "dev" }
    release_prod = { build = "release", env = "prod" }
    promote_prod = { build = "promote", env = "prod" }
  }
}

# Delivery: the Cloud Deploy pipeline, release buckets, and Cloud Build triggers.
locals {
  registry_prefix = module.artifact_registry.image_prefix
  pipeline_name   = "chidock"

  source_bucket   = "chidock-deploy-source-${local.ops_project_id}"
  artifact_bucket = "chidock-deploy-artifacts-${local.ops_project_id}"

  # The environment roots create these targets; the pipeline stages and environments both read this map.
  stage_order          = ["dev", "prod"]
  cloud_deploy_targets = { for env in local.stage_order : env => "chidock-${env}" }

  # Keys every target must set (manifest placeholders and verification inputs) and keys only releases set.
  cloud_deploy_parameter_rules = {
    required     = setunion(local.manifest_parameters, toset(local.runtime_parameters))
    release_only = toset(["REFRESH_JOB_IMAGE"])
  }
}

# Bootstrap already enables iam and iamcredentials here; ops manages only the APIs it adds. STS
# exchanges GitHub OIDC tokens for the deployer accounts.
module "apis" {
  source = "../modules/apis"

  project_id = local.ops_project_id
  services = [
    "artifactregistry.googleapis.com",
    "cloudbuild.googleapis.com",
    "clouddeploy.googleapis.com",
    "secretmanager.googleapis.com",
    "sts.googleapis.com",
  ]
}

module "artifact_registry" {
  source = "../modules/artifact-registry"

  project_id    = local.ops_project_id
  location      = var.region
  repository_id = "chidock"
  description   = "ChiDock container images"
  labels        = { app = "chidock" }

  depends_on = [module.apis]
}

# A classic personal access token authorizes the connection. Terraform uploads it from a local file
# through a write-only argument, so the token never reaches plan or state.
module "github_token" {
  source = "../modules/secrets"

  project_id   = local.ops_project_id
  secret_id    = "cloud-build-github-token"
  labels       = { app = "chidock" }
  payload_file = abspath(pathexpand(var.github_token_file))
  accessors    = { cloud_build = local.cloud_build_agent }

  depends_on = [module.apis]
}

module "github_connection" {
  source = "../modules/cloud-build/connection"

  project_id                 = local.ops_project_id
  region                     = var.region
  connection_name            = "chidock-github"
  app_installation_id        = var.github_app_installation_id
  oauth_token_secret_version = module.github_token.version_name
  repository_name            = var.github_repo
  remote_uri                 = "https://github.com/${var.github_owner}/${var.github_repo}.git"

  # Cloud Build reads the token when it creates the connection.
  depends_on = [module.apis, module.github_token]
}

module "cloud_build_accounts" {
  source = "../modules/service-accounts"

  project_id = local.ops_project_id
  accounts = {
    release = { account_id = "cloudbuild-release", display_name = "Cloud Build release" }
    promote = { account_id = "cloudbuild-promote", display_name = "Cloud Build promote" }
  }
}

module "cloud_deploy_accounts" {
  source = "../modules/service-accounts"

  project_id = local.ops_project_id
  accounts = {
    dev  = { account_id = "clouddeploy-dev", display_name = "Cloud Deploy dev execution" }
    prod = { account_id = "clouddeploy-prod", display_name = "Cloud Deploy prod execution" }
  }
}

# Builds log only to Cloud Logging, so no storage grant is needed for build logs. The pipeline
# releaser grant still denies listing releases, so builds also read Cloud Deploy project-wide.
module "iam" {
  source = "../modules/iam"

  project_members = merge(
    {
      for key, member in local.build_members : "${key}_logs" => {
        project = local.ops_project_id
        role    = "roles/logging.logWriter"
        member  = member
      }
    },
    {
      for key, member in local.build_members : "${key}_deploy_read" => {
        project = local.ops_project_id
        role    = "roles/clouddeploy.viewer"
        member  = member
      }
    },
  )

  repository_members = {
    for key, member in local.build_members : "${key}_registry" => merge(local.registry, {
      role   = local.registry_roles[key]
      member = member
    })
  }

  service_account_members = merge(
    {
      for key, name in module.cloud_build_accounts.names : "cloud_build_agent_${key}" => {
        service_account_id = name
        role               = "roles/iam.serviceAccountTokenCreator"
        member             = local.cloud_build_agent
      }
    },
    {
      for env, name in module.cloud_deploy_accounts.names : "cloud_deploy_agent_${env}" => {
        service_account_id = name
        role               = "roles/iam.serviceAccountUser"
        member             = local.cloud_deploy_agent
      }
    },
    {
      for key, binding in local.build_acts_as : key => {
        service_account_id = module.cloud_deploy_accounts.names[binding.env]
        role               = "roles/iam.serviceAccountUser"
        member             = local.build_members[binding.build]
      }
    },
  )
}
