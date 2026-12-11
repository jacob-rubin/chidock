# GitHub settings the deploy workflows depend on. Every value is public configuration (project IDs,
# service-account emails, and app IDs), so it lives here. If an ops, dev, or prod output changes,
# update the matching value and apply this root.
locals {
  repository = "chidock"

  repository_variables = {
    AR_REPO    = "us-central1-docker.pkg.dev/chidock-ops-ef32/chidock"
    GCP_REGION = "us-central1"
  }

  environment_variables = {
    development = {
      GCP_PROJECT_ID      = "chidock-dev-ef32"
      FIREBASE_IOS_APP_ID = "1:1003446721573:ios:9cfa22a4dc758f4ad9b3cc"
      APPCHECK_SIGNER_SA  = "appcheck-smoke@chidock-dev-ef32.iam.gserviceaccount.com"
      WIF_PROVIDER        = "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-dev/providers/github"
      DEPLOYER_SA         = "github-deploy-dev@chidock-ops-ef32.iam.gserviceaccount.com"
    }
    production = {
      GCP_PROJECT_ID      = "chidock-prod-ef32"
      FIREBASE_IOS_APP_ID = "1:651685054198:ios:e7ce4d5b1c7b482f26ced7"
      APPCHECK_SIGNER_SA  = "appcheck-smoke@chidock-prod-ef32.iam.gserviceaccount.com"
      WIF_PROVIDER        = "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-prod/providers/github"
      DEPLOYER_SA         = "github-deploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
    }
  }
}

# Both environments deploy only from main: dev on every push, prod when someone clicks Run workflow.
resource "github_repository_environment" "deploy" {
  for_each    = local.environment_variables
  repository  = local.repository
  environment = each.key

  deployment_branch_policy {
    protected_branches     = false
    custom_branch_policies = true
  }
}

resource "github_repository_environment_deployment_policy" "main" {
  for_each       = github_repository_environment.deploy
  repository     = local.repository
  environment    = each.value.environment
  branch_pattern = "main"
}

resource "github_actions_variable" "repo" {
  for_each      = local.repository_variables
  repository    = local.repository
  variable_name = each.key
  value         = each.value
}

resource "github_actions_environment_variable" "deploy" {
  # One resource per environment and variable, keyed like "development/GCP_PROJECT_ID".
  for_each = merge([
    for environment, variables in local.environment_variables : {
      for name, value in variables : "${environment}/${name}" => { environment = environment, name = name, value = value }
    }
  ]...)

  repository    = local.repository
  environment   = github_repository_environment.deploy[each.value.environment].environment
  variable_name = each.value.name
  value         = each.value.value
}
