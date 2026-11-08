data "terraform_remote_state" "bootstrap" {
  backend = "gcs"
  config = {
    bucket = var.state_bucket
    prefix = "bootstrap"
  }
}

data "terraform_remote_state" "ops" {
  backend = "gcs"
  config = {
    bucket = var.state_bucket
    prefix = "ops"
  }
}

locals {
  env            = "dev"
  project_id     = data.terraform_remote_state.bootstrap.outputs.project_ids[local.env]
  project_number = data.terraform_remote_state.bootstrap.outputs.project_numbers[local.env]
  ops_project_id = data.terraform_remote_state.bootstrap.outputs.ops_project_id
  region         = data.terraform_remote_state.bootstrap.outputs.region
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
  source = "../../modules/environment"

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
  artifact_registry_repository_id = data.terraform_remote_state.ops.outputs.artifact_registry_repository_id
  artifact_registry_location      = data.terraform_remote_state.ops.outputs.artifact_registry_location
  deployer_service_account_email  = data.terraform_remote_state.ops.outputs.deployer_service_accounts[local.env]
  billing_account_id              = var.billing_account_id
  alert_email                     = var.alert_email
  appcheck_smoke_owner_email      = var.appcheck_smoke_owner_email
  api_max_instances               = 2
  firestore_delete_protection     = false
  refresh_schedule_enabled        = var.refresh_schedule_enabled
  refresh_interval_minutes        = 5
  snapshot_stale_after_seconds    = 900
  refresh_failure_window_seconds  = 1200
  maps_provider                   = var.maps_provider
  apple_maps_team_id              = var.apple_maps_team_id
  apple_maps_key_id               = var.apple_maps_key_id
  apple_maps_private_key_file = abspath(
    pathexpand(var.apple_maps_private_key_file)
  )
}
