locals {
  github_repository = "${var.github_owner}/${var.github_repo}"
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
  source = "../modules/workload-identity"
  for_each = {
    dev = {
      event       = "push"
      workflow    = "deploy-dev.yml"
      environment = "development"
    }
    prod = {
      event       = "workflow_dispatch"
      workflow    = "promote-prod.yml"
      environment = "production"
    }
  }

  project_id   = local.ops_project_id
  pool_id      = "gh-deploy-${each.key}"
  display_name = "GitHub deploy ${each.key}"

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

resource "google_service_account_iam_member" "github" {
  for_each = module.workload_identity

  service_account_id = module.github_deployers.names[each.key]
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${each.value.pool_name}/attribute.repository_id/${var.github_repository_id}"
}

resource "google_artifact_registry_repository_iam_member" "dev_writer" {
  project    = local.ops_project_id
  location   = module.artifact_registry.location
  repository = module.artifact_registry.repository_id
  role       = "roles/artifactregistry.writer"
  member     = "serviceAccount:${module.github_deployers.emails["dev"]}"
}

resource "google_artifact_registry_repository_iam_member" "prod_reader" {
  project    = local.ops_project_id
  location   = module.artifact_registry.location
  repository = module.artifact_registry.repository_id
  role       = "roles/artifactregistry.reader"
  member     = "serviceAccount:${module.github_deployers.emails["prod"]}"
}
