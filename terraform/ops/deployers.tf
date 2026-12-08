# GitHub Actions delivery: deploy-dev.yml and promote-prod.yml exchange GitHub OIDC tokens for
# these deployer accounts through one Workload Identity pool per environment. No key exists.
locals {
  deploy_envs       = toset(["dev", "prod"])
  github_repository = "${var.github_owner}/${var.github_repo}"

  # GitHub sends numeric IDs as strings. IDs are matched because names can be reused.
  github_common_condition = join(" && ", [
    "assertion.repository_id == '${var.github_repository_id}'",
    "assertion.repository_owner_id == '${var.github_owner_id}'",
    "assertion.event_name == 'push'",
  ])
  github_conditions = {
    dev = join(" && ", [
      local.github_common_condition,
      "assertion.ref == 'refs/heads/main'",
      "assertion.workflow_ref == '${local.github_repository}/.github/workflows/deploy-dev.yml@refs/heads/main'",
      "assertion.environment == 'development'",
    ])
    prod = join(" && ", [
      local.github_common_condition,
      "assertion.ref.matches('^refs/tags/v[0-9]+[.][0-9]+[.][0-9]+$')",
      "assertion.workflow_ref == '${local.github_repository}/.github/workflows/promote-prod.yml@' + assertion.ref",
      "assertion.environment == 'production'",
    ])
  }

  # Dev builds and pushes; prod only deploys digests that dev already pushed and verified.
  deployer_registry_roles = {
    dev  = "roles/artifactregistry.writer"
    prod = "roles/artifactregistry.reader"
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
  for_each = local.deploy_envs

  project_id          = local.ops_project_id
  pool_id             = "gh-deploy-${each.key}"
  display_name        = "GitHub deploy ${each.key}"
  attribute_condition = local.github_conditions[each.key]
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
    for env in local.deploy_envs : "${env}_workload_identity" => {
      service_account_id = module.github_deployers.names[env]
      role               = "roles/iam.workloadIdentityUser"
      member             = "principalSet://iam.googleapis.com/${module.workload_identity[env].pool_name}/attribute.repository_id/${var.github_repository_id}"
    }
  }

  repository_members = {
    for env in local.deploy_envs : "${env}_registry" => merge(local.registry, {
      role   = local.deployer_registry_roles[env]
      member = "serviceAccount:${module.github_deployers.emails[env]}"
    })
  }
}
