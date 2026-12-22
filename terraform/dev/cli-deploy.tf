locals {
  cli_deploy_member = "serviceAccount:${module.cli_service_accounts.emails["cli_deploy"]}"
  cli_deploy_labels = { app = "chidock", env = local.env }
}

module "cli_apis" {
  source = "../modules/apis"

  project_id = local.project_id
  services = [
    "cloudbuild.googleapis.com",
    "artifactregistry.googleapis.com",
    "storage.googleapis.com",
  ]
}

module "cli_service_accounts" {
  source = "../modules/service-accounts"

  project_id = local.project_id
  accounts = {
    cli_deploy = { account_id = "cli-deploy-dev", display_name = "ChiDock CLI dev deployer" }
  }
}

module "artifact_registry" {
  source = "../modules/artifact-registry"

  project_id    = local.project_id
  location      = local.region
  repository_id = "dev-cli"
  description   = "ChiDock dev CLI container images"
  labels        = local.cli_deploy_labels

  depends_on = [module.cli_apis]
}

resource "google_storage_bucket" "cli_build" {
  name                        = "chidock-dev-cli-build-ef32"
  project                     = local.project_id
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = true
  labels                      = local.cli_deploy_labels

  lifecycle_rule {
    condition {
      age = 7
    }

    action {
      type = "Delete"
    }
  }

  depends_on = [module.cli_apis]
}

resource "google_storage_bucket_iam_member" "cli_build_object_admin" {
  bucket = google_storage_bucket.cli_build.name
  role   = "roles/storage.objectAdmin"
  member = local.cli_deploy_member
}

resource "google_storage_bucket_iam_member" "cli_build_bucket_reader" {
  bucket = google_storage_bucket.cli_build.name
  role   = "roles/storage.legacyBucketReader"
  member = local.cli_deploy_member
}

resource "google_project_iam_member" "cli_deploy" {
  for_each = toset([
    "roles/run.developer",
    "roles/cloudbuild.builds.editor",
    "roles/logging.logWriter",
  ])

  project = local.project_id
  role    = each.key
  member  = local.cli_deploy_member

  depends_on = [module.cli_apis, module.environment]
}

resource "google_service_account_iam_member" "owner_impersonates_cli_deploy" {
  service_account_id = module.cli_service_accounts.names["cli_deploy"]
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "user:${var.appcheck_smoke_owner_email}"
}

resource "google_service_account_iam_member" "cli_deploy_acts_as" {
  for_each = {
    self    = module.cli_service_accounts.names["cli_deploy"]
    api     = module.environment.runtime_account_names.api
    refresh = module.environment.runtime_account_names.refresh
  }

  service_account_id = each.value
  role               = "roles/iam.serviceAccountUser"
  member             = local.cli_deploy_member
}

resource "google_artifact_registry_repository_iam_member" "cli_deploy_registry_writer" {
  project    = local.project_id
  location   = local.region
  repository = module.artifact_registry.repository_id
  role       = "roles/artifactregistry.writer"
  member     = local.cli_deploy_member
}

resource "google_artifact_registry_repository_iam_member" "dev_cloud_run_cli_registry_reader" {
  project    = local.project_id
  location   = local.region
  repository = module.artifact_registry.repository_id
  role       = "roles/artifactregistry.reader"
  member     = "serviceAccount:service-${local.project_number}@serverless-robot-prod.iam.gserviceaccount.com"

  depends_on = [module.environment]
}
