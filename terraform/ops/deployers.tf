# GitHub Actions delivery: deploy-dev.yml and promote-prod.yml exchange GitHub OIDC tokens for
# these deployer accounts through one Workload Identity pool per environment. No key exists.
locals {
  github_repository = "${var.github_owner}/${var.github_repo}"

  # Each deployer accepts only its own workflow, run from main, in its own GitHub environment.
  # Dev builds and pushes images; prod only deploys images that dev already verified.
  deployers = {
    dev = {
      workflow      = "deploy-dev.yml"
      event         = "push"
      environment   = "development"
      registry_role = "roles/artifactregistry.writer"
    }
    prod = {
      workflow      = "promote-prod.yml"
      event         = "workflow_dispatch"
      environment   = "production"
      registry_role = "roles/artifactregistry.reader"
    }
  }
}

module "github_deployers" {
  source = "../modules/service-accounts"

  project_id = local.ops_project_id
  accounts = {
    dev  = { account_id = "github-deploy-dev", display_name = "GitHub Actions dev deployer" }
    prod = { account_id = "github-deploy-prod", display_name = "GitHub Actions prod deployer" }
  }
}

module "workload_identity" {
  source   = "../modules/workload-identity"
  for_each = local.deployers

  project_id   = local.ops_project_id
  pool_id      = "gh-deploy-${each.key}"
  display_name = "GitHub deploy ${each.key}"
  # GitHub sends numeric IDs as strings. IDs are matched because names can be reused.
  attribute_condition = join(" && ", [
    "assertion.repository_id == '${var.github_repository_id}'",
    "assertion.repository_owner_id == '${var.github_owner_id}'",
    "assertion.ref == 'refs/heads/main'",
    "assertion.event_name == '${each.value.event}'",
    "assertion.workflow_ref == '${local.github_repository}/.github/workflows/${each.value.workflow}@refs/heads/main'",
    "assertion.environment == '${each.value.environment}'",
  ])
  attribute_mapping = {
    "google.subject"                = "assertion.sub"
    "attribute.repository_id"       = "assertion.repository_id"
    "attribute.repository_owner_id" = "assertion.repository_owner_id"
  }

  depends_on = [module.apis]
}

module "deployer_iam" {
  source = "../modules/iam"

  service_account_members = {
    for env, deployer in local.deployers : "${env}_workload_identity" => {
      service_account_id = module.github_deployers.names[env]
      role               = "roles/iam.workloadIdentityUser"
      member             = "principalSet://iam.googleapis.com/${module.workload_identity[env].pool_name}/attribute.repository_id/${var.github_repository_id}"
    }
  }

  repository_members = {
    for env, deployer in local.deployers : "${env}_registry" => merge(local.registry, {
      role   = deployer.registry_role
      member = "serviceAccount:${module.github_deployers.emails[env]}"
    })
  }
}
