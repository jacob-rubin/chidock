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
      pool_id             = "gh-deploy-dev"
      display_name        = "GitHub deploy dev"
      attribute_condition = "assertion.repository_id == '${var.github_repository_id}' && assertion.repository_owner_id == '${var.github_owner_id}' && assertion.ref == 'refs/heads/main' && assertion.event_name == 'push' && assertion.workflow_ref == '${local.github_repository}/.github/workflows/deploy-dev.yml@refs/heads/main' && assertion.environment == 'development'"
    }
    prod = {
      pool_id             = "gh-deploy-prod"
      display_name        = "GitHub deploy prod"
      attribute_condition = "assertion.repository_id == '${var.github_repository_id}' && assertion.repository_owner_id == '${var.github_owner_id}' && assertion.ref == 'refs/heads/main' && assertion.event_name == 'workflow_dispatch' && assertion.workflow_ref == '${local.github_repository}/.github/workflows/promote-prod.yml@refs/heads/main' && assertion.environment == 'production'"
    }
  }

  project_id          = local.ops_project_id
  pool_id             = each.value.pool_id
  display_name        = each.value.display_name
  attribute_condition = each.value.attribute_condition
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
    dev_workload_identity = {
      service_account_id = module.github_deployers.names["dev"]
      role               = "roles/iam.workloadIdentityUser"
      member             = "principalSet://iam.googleapis.com/${module.workload_identity["dev"].pool_name}/attribute.repository_id/${var.github_repository_id}"
    }
    prod_workload_identity = {
      service_account_id = module.github_deployers.names["prod"]
      role               = "roles/iam.workloadIdentityUser"
      member             = "principalSet://iam.googleapis.com/${module.workload_identity["prod"].pool_name}/attribute.repository_id/${var.github_repository_id}"
    }
  }

  repository_members = {
    dev_registry = {
      project    = local.ops_project_id
      location   = var.region
      repository = "chidock"
      role       = "roles/artifactregistry.writer"
      member     = "serviceAccount:${module.github_deployers.emails["dev"]}"
    }
    prod_registry = {
      project    = local.ops_project_id
      location   = var.region
      repository = "chidock"
      role       = "roles/artifactregistry.reader"
      member     = "serviceAccount:${module.github_deployers.emails["prod"]}"
    }
  }
}
