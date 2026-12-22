locals {
  env            = "prod"
  project_id     = "chidock-prod-ef32"
  project_number = "651685054198"
  ops_project_id = "chidock-ops-ef32"
  region         = "us-central1"
}

provider "google" {
  project               = local.project_id
  region                = local.region
  user_project_override = true
  billing_project       = local.project_id
}

provider "google" {
  alias                 = "ops"
  project               = local.ops_project_id
  region                = local.region
  user_project_override = true
  billing_project       = local.ops_project_id
}

provider "google-beta" {
  project               = local.project_id
  region                = local.region
  user_project_override = true
  billing_project       = local.project_id
}

module "environment" {
  source = "../modules/environment"

  providers = {
    google      = google
    google.ops  = google.ops
    google-beta = google-beta
  }

  env                             = local.env
  project_id                      = local.project_id
  project_number                  = local.project_number
  region                          = local.region
  ops_project_id                  = local.ops_project_id
  artifact_registry_repository_id = "chidock"
  artifact_registry_location      = local.region
  deployer_service_account_email  = "github-deploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
  billing_account_id              = var.billing_account_id
  alert_email                     = var.alert_email
  appcheck_smoke_owner_email      = var.appcheck_smoke_owner_email
  api_min_instances               = 1
  api_max_instances               = 5
  database_deletion_protection    = true
  refresh_interval_minutes        = 1
  snapshot_stale_after_seconds    = 300
  refresh_failure_window_seconds  = 300
  maps_provider                   = var.maps_provider
  apple_team_id                   = var.apple_team_id
  apple_maps_team_id              = var.apple_maps_team_id
  apple_maps_key_id               = var.apple_maps_key_id
  apple_maps_private_key_file = abspath(
    pathexpand(var.apple_maps_private_key_file)
  )
}
