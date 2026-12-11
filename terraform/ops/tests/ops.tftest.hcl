mock_provider "google" {}

mock_provider "google-beta" {}

override_resource {
  target = module.github_deployers.google_service_account.this["dev"]
  values = {
    email = "github-deploy-dev@chidock-ops-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-ef32/serviceAccounts/github-deploy-dev@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.github_deployers.google_service_account.this["prod"]
  values = {
    email = "github-deploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-ef32/serviceAccounts/github-deploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}
override_module {
  target = module.workload_identity["dev"]
  outputs = {
    pool_name     = "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-dev"
    provider_name = "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-dev/providers/github"
  }
}
override_module {
  target = module.workload_identity["prod"]
  outputs = {
    pool_name     = "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-prod"
    provider_name = "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-prod/providers/github"
  }
}

variables {
  github_repository_id = 111111111
  github_owner_id      = 222222222
}

run "enables_only_the_apis_ops_owns" {
  assert {
    condition     = toset(keys(module.apis.services)) == toset(["artifactregistry.googleapis.com", "sts.googleapis.com"]) && alltrue([for project in values(module.apis.services) : project == "chidock-ops-ef32"])
    error_message = "Ops manages only the registry and token-exchange APIs that bootstrap does not already own."
  }
}

run "github_deployers_are_federated_per_environment" {
  assert {
    condition     = module.github_deployers.account_ids == tomap({ dev = "github-deploy-dev", prod = "github-deploy-prod" })
    error_message = "Each environment deploys as its own ops account."
  }
  assert {
    condition = module.deployer_iam.service_account_members == tomap({
      dev_workload_identity  = { service_account_id = "projects/chidock-ops-ef32/serviceAccounts/github-deploy-dev@chidock-ops-ef32.iam.gserviceaccount.com", role = "roles/iam.workloadIdentityUser", member = "principalSet://iam.googleapis.com/projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-dev/attribute.repository_id/111111111" }
      prod_workload_identity = { service_account_id = "projects/chidock-ops-ef32/serviceAccounts/github-deploy-prod@chidock-ops-ef32.iam.gserviceaccount.com", role = "roles/iam.workloadIdentityUser", member = "principalSet://iam.googleapis.com/projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-prod/attribute.repository_id/111111111" }
    })
    error_message = "Each deployer accepts tokens only from its own environment's pool, for this repository."
  }
  assert {
    condition = module.deployer_iam.repository_members == tomap({
      dev_registry  = { project = "chidock-ops-ef32", location = "us-central1", repository = "chidock", role = "roles/artifactregistry.writer", member = "serviceAccount:github-deploy-dev@chidock-ops-ef32.iam.gserviceaccount.com" }
      prod_registry = { project = "chidock-ops-ef32", location = "us-central1", repository = "chidock", role = "roles/artifactregistry.reader", member = "serviceAccount:github-deploy-prod@chidock-ops-ef32.iam.gserviceaccount.com" }
    })
    error_message = "The dev deployer pushes images; the prod deployer only reads them."
  }
  assert {
    condition     = length(module.deployer_iam.project_members) == 0
    error_message = "Deployers get no project-wide role in ops."
  }
  assert {
    condition = (
      output.workload_identity_providers == {
        dev  = "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-dev/providers/github"
        prod = "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-prod/providers/github"
      } &&
      output.deployer_service_accounts == tomap({ dev = "github-deploy-dev@chidock-ops-ef32.iam.gserviceaccount.com", prod = "github-deploy-prod@chidock-ops-ef32.iam.gserviceaccount.com" })
    )
    error_message = "Environments and GitHub variables read the provider and deployer for each environment."
  }
}

run "rejects_malformed_github_ids" {
  command = plan
  variables {
    github_repository_id = 0
    github_owner_id      = 1.5
  }
  expect_failures = [var.github_repository_id, var.github_owner_id]
}

run "rejects_names_that_could_break_the_repository_uri" {
  command = plan
  variables {
    github_owner = "jacob-rubin/../other"
    github_repo  = "chi dock"
  }
  expect_failures = [var.github_owner, var.github_repo]
}
