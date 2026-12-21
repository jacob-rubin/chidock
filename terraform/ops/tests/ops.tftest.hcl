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
    condition = (
      toset(keys(google_service_account_iam_member.github)) == toset(["dev", "prod"]) &&
      alltrue([for env, grant in google_service_account_iam_member.github :
        grant.service_account_id == "projects/chidock-ops-ef32/serviceAccounts/github-deploy-${env}@chidock-ops-ef32.iam.gserviceaccount.com" &&
        grant.role == "roles/iam.workloadIdentityUser" &&
        grant.member == "principalSet://iam.googleapis.com/projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-${env}/attribute.repository_id/111111111"
      ])
    )
    error_message = "Each deployer accepts tokens only from its own environment's pool, for this repository."
  }
  assert {
    condition = (
      google_artifact_registry_repository_iam_member.dev_writer.role == "roles/artifactregistry.writer" &&
      google_artifact_registry_repository_iam_member.dev_writer.member == "serviceAccount:github-deploy-dev@chidock-ops-ef32.iam.gserviceaccount.com" &&
      google_artifact_registry_repository_iam_member.prod_reader.role == "roles/artifactregistry.reader" &&
      google_artifact_registry_repository_iam_member.prod_reader.member == "serviceAccount:github-deploy-prod@chidock-ops-ef32.iam.gserviceaccount.com" &&
      alltrue([for grant in [
        google_artifact_registry_repository_iam_member.dev_writer,
        google_artifact_registry_repository_iam_member.prod_reader,
      ] : grant.project == "chidock-ops-ef32" && grant.location == "us-central1" && grant.repository == "chidock"])
    )
    error_message = "The dev deployer pushes images and the prod deployer only reads them."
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
