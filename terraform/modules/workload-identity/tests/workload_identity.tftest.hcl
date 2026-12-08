mock_provider "google" {
  mock_resource "google_iam_workload_identity_pool" {
    defaults = { name = "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-dev" }
  }
  mock_resource "google_iam_workload_identity_pool_provider" {
    defaults = { name = "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-dev/providers/github" }
  }
}

variables {
  project_id          = "chidock-ops-abcd"
  pool_id             = "gh-deploy-dev"
  display_name        = "GitHub deploy dev"
  attribute_condition = "assertion.repository_id == '123' && assertion.ref == 'refs/heads/main'"
  attribute_mapping = {
    "google.subject"                = "assertion.sub"
    "attribute.repository_id"       = "assertion.repository_id"
    "attribute.repository_owner_id" = "assertion.repository_owner_id"
  }
}

run "creates_one_github_pool_and_provider" {
  assert {
    condition = (
      google_iam_workload_identity_pool.this.project == "chidock-ops-abcd" &&
      google_iam_workload_identity_pool.this.workload_identity_pool_id == "gh-deploy-dev" &&
      google_iam_workload_identity_pool.this.display_name == "GitHub deploy dev"
    )
    error_message = "Create the named pool in the given project."
  }
  assert {
    condition = (
      google_iam_workload_identity_pool_provider.this.project == "chidock-ops-abcd" &&
      google_iam_workload_identity_pool_provider.this.workload_identity_pool_id == "gh-deploy-dev" &&
      google_iam_workload_identity_pool_provider.this.workload_identity_pool_provider_id == "github" &&
      one(google_iam_workload_identity_pool_provider.this.oidc).issuer_uri == "https://token.actions.githubusercontent.com"
    )
    error_message = "The pool's only provider is github and trusts GitHub's OIDC issuer."
  }
  assert {
    condition = (
      google_iam_workload_identity_pool_provider.this.attribute_condition == "assertion.repository_id == '123' && assertion.ref == 'refs/heads/main'" &&
      google_iam_workload_identity_pool_provider.this.attribute_mapping == tomap({
        "google.subject"                = "assertion.sub"
        "attribute.repository_id"       = "assertion.repository_id"
        "attribute.repository_owner_id" = "assertion.repository_owner_id"
      })
    )
    error_message = "The provider applies exactly the given condition and mapping."
  }
  assert {
    condition = (
      output.pool_name == "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-dev" &&
      output.provider_name == "projects/352437610726/locations/global/workloadIdentityPools/gh-deploy-dev/providers/github"
    )
    error_message = "Expose the pool name for principalSet members and the provider name for the auth action."
  }
}

run "rejects_an_empty_condition" {
  command = plan
  variables {
    attribute_condition = " "
  }
  expect_failures = [var.attribute_condition]
}
