resource "google_service_account" "runtime" {
  for_each = toset(["api", "refresh", "scheduler"])

  project      = var.project_id
  account_id   = "chidock-${each.key}"
  display_name = "ChiDock ${each.key} (${var.env})"
}

# App Check exchanges custom tokens only from an account in the app's project.
resource "google_service_account" "appcheck_smoke" {
  project      = var.project_id
  account_id   = "appcheck-smoke"
  display_name = "App Check smoke-test signer"
}

locals {
  project_grants = {
    api_read = {
      role   = "roles/datastore.viewer"
      member = "serviceAccount:${google_service_account.runtime["api"].email}"
    }
    refresh_write = {
      role   = "roles/datastore.user"
      member = "serviceAccount:${google_service_account.runtime["refresh"].email}"
    }
    deployer_run = {
      role   = "roles/run.developer"
      member = "serviceAccount:${var.deployer_service_account_email}"
    }
    appcheck_smoke_mint = {
      role   = "roles/firebaseappcheck.admin"
      member = "serviceAccount:${google_service_account.appcheck_smoke.email}"
    }
  }
}

resource "google_project_iam_member" "environment" {
  for_each = local.project_grants

  project = var.project_id
  role    = each.value.role
  member  = each.value.member

  depends_on = [google_project_service.environment]
}

resource "google_service_account_iam_member" "deployer_runtime" {
  for_each = toset(["api", "refresh"])

  service_account_id = google_service_account.runtime[each.key].name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${var.deployer_service_account_email}"
}

# The deployer impersonates the signer; Firebase Admin then signs through signBlob as the signer itself.
resource "google_service_account_iam_member" "appcheck_smoke_token_creator" {
  for_each = {
    deployer = var.deployer_service_account_email
    self     = google_service_account.appcheck_smoke.email
  }

  service_account_id = google_service_account.appcheck_smoke.name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:${each.value}"
}

# Lets the owner mint App Check tokens locally (Postman, verify-env.sh smoke).
resource "google_service_account_iam_member" "appcheck_smoke_owner_token_creator" {
  service_account_id = google_service_account.appcheck_smoke.name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "user:${var.appcheck_smoke_owner_email}"
}

resource "google_artifact_registry_repository_iam_member" "cloud_run" {
  provider   = google.ops
  project    = var.ops_project_id
  location   = var.artifact_registry_location
  repository = var.artifact_registry_repository_id
  role       = "roles/artifactregistry.reader"
  member     = "serviceAccount:service-${var.project_number}@serverless-robot-prod.iam.gserviceaccount.com"

  depends_on = [google_project_service.environment["run.googleapis.com"]]
}
