locals {
  repository = "chidock"

  repository_variables = {
    AR_REPO    = "us-central1-docker.pkg.dev/chidock-ops-ef32/chidock"
    GCP_REGION = "us-central1"
  }

  environment_variables = {
    "development/GCP_PROJECT_ID"      = "chidock-dev-ef32"
    "development/FIREBASE_IOS_APP_ID" = "1:1003446721573:ios:9cfa22a4dc758f4ad9b3cc"
    "development/APPCHECK_SIGNER_SA"  = "appcheck-smoke@chidock-dev-ef32.iam.gserviceaccount.com"
    "development/WIF_PROVIDER"        = "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-dev/providers/github"
    "development/DEPLOYER_SA"         = "github-deploy-dev@chidock-ops-ef32.iam.gserviceaccount.com"

    "production/GCP_PROJECT_ID"      = "chidock-prod-ef32"
    "production/FIREBASE_IOS_APP_ID" = "1:651685054198:ios:e7ce4d5b1c7b482f26ced7"
    "production/APPCHECK_SIGNER_SA"  = "appcheck-smoke@chidock-prod-ef32.iam.gserviceaccount.com"
    "production/WIF_PROVIDER"        = "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-prod/providers/github"
    "production/DEPLOYER_SA"         = "github-deploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}

resource "github_repository_environment" "deploy" {
  for_each    = toset(["development", "production"])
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
  for_each = local.environment_variables

  repository    = local.repository
  environment   = github_repository_environment.deploy[split("/", each.key)[0]].environment
  variable_name = split("/", each.key)[1]
  value         = each.value
}
