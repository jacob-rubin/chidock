mock_provider "google" {
  mock_resource "google_secret_manager_secret_version" {
    defaults = {
      name    = "projects/352437610726/secrets/cloud-build-github-token/versions/1"
      version = "1"
    }
  }
}

mock_provider "google-beta" {}

override_resource {
  target = module.cloud_build_accounts.google_service_account.this["release"]
  values = {
    email = "cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com"
    id    = "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.cloud_build_accounts.google_service_account.this["promote"]
  values = {
    email = "cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com"
    id    = "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.cloud_deploy_accounts.google_service_account.this["dev"]
  values = {
    email = "clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com"
    id    = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.cloud_deploy_accounts.google_service_account.this["prod"]
  values = {
    email = "clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
    id    = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}

override_resource {
  target = module.github_connection.google_cloudbuildv2_repository.this
  values = {
    id = "projects/chidock-ops-ef32/locations/us-central1/connections/chidock-github/repositories/chidock"
  }
}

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
  github_app_installation_id = 12345678
  github_token_file          = "../tests/fixtures/github-token.txt"
  github_repository_id       = 111111111
  github_owner_id            = 222222222
}

run "enables_only_the_apis_ops_owns" {
  assert {
    condition     = toset(keys(module.apis.services)) == toset(["artifactregistry.googleapis.com", "cloudbuild.googleapis.com", "clouddeploy.googleapis.com", "secretmanager.googleapis.com", "sts.googleapis.com"]) && alltrue([for project in values(module.apis.services) : project == "chidock-ops-ef32"])
    error_message = "Ops manages only the APIs bootstrap does not already own."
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

run "connects_github_through_the_cloud_build_app" {
  assert {
    condition = (
      module.github_connection.connection.name == "chidock-github" &&
      module.github_connection.connection.location == "us-central1" &&
      module.github_connection.connection.app_installation_id == 12345678 &&
      module.github_connection.repository.remote_uri == "https://github.com/jacob-rubin/chidock.git"
    )
    error_message = "chidock-github links only jacob-rubin/chidock through the Cloud Build GitHub App installation."
  }
  assert {
    condition = (
      module.github_token.version_name == "projects/352437610726/secrets/cloud-build-github-token/versions/1" &&
      module.github_connection.connection.oauth_token_secret_version == module.github_token.version_name
    )
    error_message = "The connection authenticates with the Terraform-managed token version."
  }
  assert {
    condition     = module.github_token.accessors == tomap({ cloud_build = "serviceAccount:service-352437610726@gcp-sa-cloudbuild.iam.gserviceaccount.com" })
    error_message = "Only Cloud Build's service agent may read the GitHub token."
  }
}

run "build_and_deploy_identities_are_isolated" {
  assert {
    condition = (
      module.cloud_build_accounts.account_ids == tomap({ release = "cloudbuild-release", promote = "cloudbuild-promote" }) &&
      module.cloud_deploy_accounts.account_ids == tomap({ dev = "clouddeploy-dev", prod = "clouddeploy-prod" })
    )
    error_message = "Builds and rollouts each run as their own ops accounts."
  }
  assert {
    condition = module.iam.project_members == tomap({
      release_logs        = { project = "chidock-ops-ef32", role = "roles/logging.logWriter", member = "serviceAccount:cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com" }
      promote_logs        = { project = "chidock-ops-ef32", role = "roles/logging.logWriter", member = "serviceAccount:cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com" }
      release_deploy_read = { project = "chidock-ops-ef32", role = "roles/clouddeploy.viewer", member = "serviceAccount:cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com" }
      promote_deploy_read = { project = "chidock-ops-ef32", role = "roles/clouddeploy.viewer", member = "serviceAccount:cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com" }
    })
    error_message = "Build accounts may only write build logs and read Cloud Deploy at project level."
  }
  assert {
    condition = module.iam.repository_members == tomap({
      release_registry = { project = "chidock-ops-ef32", location = "us-central1", repository = "chidock", role = "roles/artifactregistry.writer", member = "serviceAccount:cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com" }
      promote_registry = { project = "chidock-ops-ef32", location = "us-central1", repository = "chidock", role = "roles/artifactregistry.reader", member = "serviceAccount:cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com" }
    })
    error_message = "Release builds push to chidock; promotion builds only read it."
  }
  assert {
    condition = module.iam.service_account_members == tomap({
      cloud_build_agent_release = { service_account_id = "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com", role = "roles/iam.serviceAccountTokenCreator", member = "serviceAccount:service-352437610726@gcp-sa-cloudbuild.iam.gserviceaccount.com" }
      cloud_build_agent_promote = { service_account_id = "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com", role = "roles/iam.serviceAccountTokenCreator", member = "serviceAccount:service-352437610726@gcp-sa-cloudbuild.iam.gserviceaccount.com" }
      cloud_deploy_agent_dev    = { service_account_id = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com", role = "roles/iam.serviceAccountUser", member = "serviceAccount:service-352437610726@gcp-sa-clouddeploy.iam.gserviceaccount.com" }
      cloud_deploy_agent_prod   = { service_account_id = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com", role = "roles/iam.serviceAccountUser", member = "serviceAccount:service-352437610726@gcp-sa-clouddeploy.iam.gserviceaccount.com" }
      release_dev               = { service_account_id = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com", role = "roles/iam.serviceAccountUser", member = "serviceAccount:cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com" }
      release_prod              = { service_account_id = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com", role = "roles/iam.serviceAccountUser", member = "serviceAccount:cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com" }
      promote_prod              = { service_account_id = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com", role = "roles/iam.serviceAccountUser", member = "serviceAccount:cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com" }
    })
    error_message = "Service agents act only for their own builds and rollouts; release builds act as both execution accounts and promotion builds as prod only."
  }
}

run "exposes_outputs_for_environments_and_delivery" {
  assert {
    condition = (
      output.ops_project_id == "chidock-ops-ef32" &&
      output.artifact_registry_repo == "us-central1-docker.pkg.dev/chidock-ops-ef32/chidock" &&
      output.artifact_registry_repository_id == "chidock" &&
      output.artifact_registry_location == "us-central1" &&
      output.cloud_build_repository_id == "projects/chidock-ops-ef32/locations/us-central1/connections/chidock-github/repositories/chidock"
    )
    error_message = "Registry and repository outputs are wrong."
  }
  assert {
    condition = (
      output.cloud_deploy_execution_service_accounts == tomap({ dev = "clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com", prod = "clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com" }) &&
      output.cloud_build_service_accounts == tomap({ release = "cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com", promote = "cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com" }) &&
      output.cloud_build_service_account_ids == tomap({ release = "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com", promote = "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com" })
    )
    error_message = "Delivery and environments need the execution and build account outputs."
  }
}

run "rejects_malformed_connection_inputs" {
  command = plan
  variables {
    github_app_installation_id = 0
    github_token_file          = "../tests/fixtures/missing-github-token.txt"
  }
  expect_failures = [var.github_app_installation_id, var.github_token_file]
}

run "rejects_names_that_could_break_the_repository_uri" {
  command = plan
  variables {
    github_owner = "jacob-rubin/../other"
    github_repo  = "chi dock"
  }
  expect_failures = [var.github_owner, var.github_repo]
}

run "rejects_an_empty_token_file" {
  command = plan
  variables {
    github_token_file = "../tests/fixtures/apple-maps-empty-key.txt"
  }
  expect_failures = [var.github_token_file]
}
