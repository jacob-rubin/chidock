mock_provider "google" {}

mock_provider "google-beta" {}

override_data {
  target = data.terraform_remote_state.bootstrap
  values = {
    outputs = {
      ops_project_id  = "chidock-ops-abcd"
      project_ids     = { dev = "chidock-dev-abcd", ops = "chidock-ops-abcd", prod = "chidock-prod-abcd" }
      project_numbers = { dev = "111111111111", ops = "123456789012", prod = "333333333333" }
      region          = "us-central1"
      state_bucket    = "chidock-tfstate-abcd"
    }
  }
}

override_resource {
  target = google_service_account.deployer["dev"]
  values = {
    email = "gha-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-abcd/serviceAccounts/gha-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
  }
}

override_resource {
  target = google_service_account.deployer["prod"]
  values = {
    email = "gha-deploy-prod@chidock-ops-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-abcd/serviceAccounts/gha-deploy-prod@chidock-ops-abcd.iam.gserviceaccount.com"
  }
}

variables {
  state_bucket         = "chidock-tfstate-abcd"
  github_repository_id = "987654321"
  github_owner_id      = "12345678"
}

run "enables_only_the_apis_ops_owns" {
  state_key = "enables_only_the_apis_ops_owns"

  assert {
    condition     = sort(keys(google_project_service.ops)) == sort(["artifactregistry.googleapis.com", "sts.googleapis.com"])
    error_message = "Ops must manage only the APIs bootstrap does not already own."
  }

  assert {
    condition     = alltrue([for api in google_project_service.ops : api.project == "chidock-ops-abcd" && api.disable_on_destroy == false])
    error_message = "Ops APIs must be in the ops project and not disabled on destroy."
  }
}

run "creates_the_registry_with_cleanup_policies" {
  state_key = "creates_the_registry_with_cleanup_policies"

  assert {
    condition = (
      google_artifact_registry_repository.chidock.project == "chidock-ops-abcd" &&
      google_artifact_registry_repository.chidock.location == "us-central1" &&
      google_artifact_registry_repository.chidock.repository_id == "chidock" &&
      google_artifact_registry_repository.chidock.format == "DOCKER"
    )
    error_message = "The registry must be the DOCKER repository chidock in the ops project and region."
  }

  assert {
    condition     = google_artifact_registry_repository.chidock.cleanup_policy_dry_run == false && length(google_artifact_registry_repository.chidock.cleanup_policies) == 2
    error_message = "Exactly two cleanup policies must be enforced."
  }

  assert {
    condition     = try({ for policy in google_artifact_registry_repository.chidock.cleanup_policies : policy.id => policy }["keep-recent"].action, null) == "KEEP" && try(one({ for policy in google_artifact_registry_repository.chidock.cleanup_policies : policy.id => policy }["keep-recent"].most_recent_versions).keep_count, null) == 30
    error_message = "keep-recent must keep the 30 most recent versions."
  }

  assert {
    condition = (
      try({ for policy in google_artifact_registry_repository.chidock.cleanup_policies : policy.id => policy }["delete-old"].action, null) == "DELETE" &&
      try(one({ for policy in google_artifact_registry_repository.chidock.cleanup_policies : policy.id => policy }["delete-old"].condition).tag_state, null) == "ANY" &&
      try(one({ for policy in google_artifact_registry_repository.chidock.cleanup_policies : policy.id => policy }["delete-old"].condition).older_than, null) == "2592000s"
    )
    error_message = "delete-old must delete any version older than 30 days."
  }

  assert {
    condition     = output.artifact_registry_repo == "us-central1-docker.pkg.dev/chidock-ops-abcd/chidock"
    error_message = "artifact_registry_repo must be the image prefix."
  }
}

run "deployers_get_repo_scoped_roles_and_self_token_creator" {
  state_key = "deployers_get_repo_scoped_roles_and_self_token_creator"

  assert {
    condition     = alltrue([for env in ["dev", "prod"] : google_service_account.deployer[env].account_id == "gha-deploy-${env}" && google_service_account.deployer[env].project == "chidock-ops-abcd"])
    error_message = "Deployers must be gha-deploy-dev and gha-deploy-prod in the ops project."
  }

  assert {
    condition = (
      google_artifact_registry_repository_iam_member.deployer["dev"].role == "roles/artifactregistry.writer" &&
      google_artifact_registry_repository_iam_member.deployer["prod"].role == "roles/artifactregistry.reader"
    )
    error_message = "The dev deployer writes images and the prod deployer only reads them."
  }

  assert {
    condition = alltrue([for env in ["dev", "prod"] : (
      google_artifact_registry_repository_iam_member.deployer[env].member == "serviceAccount:${google_service_account.deployer[env].email}" &&
      google_artifact_registry_repository_iam_member.deployer[env].repository == google_artifact_registry_repository.chidock.name &&
      google_artifact_registry_repository_iam_member.deployer[env].project == "chidock-ops-abcd"
    )])
    error_message = "Registry roles must be granted to the matching deployer on the chidock repository only."
  }

  assert {
    condition = length(google_service_account_iam_member.deployer_self_token_creator) == 2 && alltrue([for env in ["dev", "prod"] : (
      google_service_account_iam_member.deployer_self_token_creator[env].service_account_id == google_service_account.deployer[env].name &&
      google_service_account_iam_member.deployer_self_token_creator[env].role == "roles/iam.serviceAccountTokenCreator" &&
      google_service_account_iam_member.deployer_self_token_creator[env].member == "serviceAccount:${google_service_account.deployer[env].email}"
    )])
    error_message = "Each deployer must hold Token Creator on itself only."
  }
}

run "pools_trust_only_their_deploy_workflow" {
  state_key = "pools_trust_only_their_deploy_workflow"

  assert {
    condition     = alltrue([for env in ["dev", "prod"] : google_iam_workload_identity_pool.github[env].workload_identity_pool_id == "github-${env}" && google_iam_workload_identity_pool.github[env].project == "chidock-ops-abcd"])
    error_message = "Pools must be github-dev and github-prod in the ops project."
  }

  assert {
    condition = alltrue([for env in ["dev", "prod"] : (
      google_iam_workload_identity_pool_provider.github[env].workload_identity_pool_id == "github-${env}" &&
      google_iam_workload_identity_pool_provider.github[env].workload_identity_pool_provider_id == "github" &&
      google_iam_workload_identity_pool_provider.github[env].project == "chidock-ops-abcd" &&
      one(google_iam_workload_identity_pool_provider.github[env].oidc).issuer_uri == "https://token.actions.githubusercontent.com" &&
      try(length(one(google_iam_workload_identity_pool_provider.github[env].oidc).allowed_audiences), 0) == 0
    )])
    error_message = "Each pool needs a github provider using GitHub's issuer and the default audience."
  }

  assert {
    condition = alltrue([for env in ["dev", "prod"] : (
      try(google_iam_workload_identity_pool_provider.github[env].attribute_mapping["google.subject"], null) == "assertion.sub" &&
      try(google_iam_workload_identity_pool_provider.github[env].attribute_mapping["attribute.repository_id"], null) == "assertion.repository_id" &&
      try(google_iam_workload_identity_pool_provider.github[env].attribute_mapping["attribute.repository_owner_id"], null) == "assertion.repository_owner_id" &&
      try(length(google_iam_workload_identity_pool_provider.github[env].attribute_mapping), 0) == 3
    )])
    error_message = "Providers must map subject, repository_id, and repository_owner_id only."
  }

  assert {
    condition     = google_iam_workload_identity_pool_provider.github["dev"].attribute_condition == "assertion.repository_id == '987654321' && assertion.repository_owner_id == '12345678' && assertion.event_name == 'push' && assertion.ref == 'refs/heads/main' && assertion.workflow_ref == 'jacob-rubin/chidock/.github/workflows/deploy-dev.yml@refs/heads/main'"
    error_message = "The dev provider must accept only deploy-dev.yml pushes to main from this repository."
  }

  assert {
    condition     = google_iam_workload_identity_pool_provider.github["prod"].attribute_condition == "assertion.repository_id == '987654321' && assertion.repository_owner_id == '12345678' && assertion.event_name == 'push' && assertion.ref.matches('^refs/tags/v[0-9]+[.][0-9]+[.][0-9]+$') && assertion.workflow_ref == 'jacob-rubin/chidock/.github/workflows/promote-prod.yml@' + assertion.ref"
    error_message = "The prod provider must accept only promote-prod.yml pushes of vMAJOR.MINOR.PATCH tags from this repository."
  }
}

run "each_pool_can_impersonate_only_its_own_deployer" {
  state_key = "each_pool_can_impersonate_only_its_own_deployer"

  assert {
    condition = length(google_service_account_iam_member.deployer_workload_identity) == 2 && alltrue([for env in ["dev", "prod"] : (
      google_service_account_iam_member.deployer_workload_identity[env].service_account_id == google_service_account.deployer[env].name &&
      google_service_account_iam_member.deployer_workload_identity[env].role == "roles/iam.workloadIdentityUser" &&
      google_service_account_iam_member.deployer_workload_identity[env].member == "principalSet://iam.googleapis.com/projects/123456789012/locations/global/workloadIdentityPools/github-${env}/attribute.repository_id/987654321"
    )])
    error_message = "Each deployer must be impersonable only from its own pool, filtered to this repository."
  }
}

run "exposes_outputs_for_workflows_and_environments" {
  state_key = "exposes_outputs_for_workflows_and_environments"

  assert {
    condition = (
      output.ops_project_id == "chidock-ops-abcd" &&
      output.artifact_registry_repository_id == "chidock" &&
      output.artifact_registry_location == "us-central1"
    )
    error_message = "ops_project_id and registry outputs are wrong."
  }

  assert {
    condition = alltrue([for env in ["dev", "prod"] : (
      output.deployer_service_accounts[env] == google_service_account.deployer[env].email &&
      output.workload_identity_providers[env] == google_iam_workload_identity_pool_provider.github[env].name
    )])
    error_message = "deployer_service_accounts and workload_identity_providers must map dev and prod."
  }
}

run "rejects_non_numeric_github_ids" {
  state_key = "rejects_non_numeric_github_ids"
  command   = plan

  variables {
    github_repository_id = "jacob-rubin/chidock"
    github_owner_id      = ""
  }

  expect_failures = [var.github_repository_id, var.github_owner_id]
}

run "rejects_names_that_could_break_the_trust_condition" {
  state_key = "rejects_names_that_could_break_the_trust_condition"
  command   = plan

  variables {
    github_owner = "jacob-rubin' || true || '"
    github_repo  = "chi dock"
  }

  expect_failures = [var.github_owner, var.github_repo]
}
