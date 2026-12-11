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

variables {
  github_repository_id = 111111111
  github_owner_id      = 222222222
}

run "creates_a_provider_for_each_environment" {
  assert {
    condition = (
      module.workload_identity["dev"].provider_name != "" &&
      module.workload_identity["prod"].provider_name != ""
    )
    error_message = "Each environment has a GitHub Workload Identity provider."
  }
}
