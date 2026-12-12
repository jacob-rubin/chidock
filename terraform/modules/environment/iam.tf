resource "google_project_iam_member" "api_cloudsql_client" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${local.accounts["api"]}"

  depends_on = [module.apis]
}

resource "google_project_iam_member" "api_cloudsql_instance_user" {
  project = var.project_id
  role    = "roles/cloudsql.instanceUser"
  member  = "serviceAccount:${local.accounts["api"]}"

  depends_on = [module.apis]
}

resource "google_project_iam_member" "deployer_run_developer" {
  project = var.project_id
  role    = "roles/run.developer"
  member  = local.deployer_member

  depends_on = [module.apis]
}

resource "google_project_iam_member" "refresh_cloudsql_client" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "serviceAccount:${local.accounts["refresh"]}"

  depends_on = [module.apis]
}

resource "google_project_iam_member" "refresh_cloudsql_instance_user" {
  project = var.project_id
  role    = "roles/cloudsql.instanceUser"
  member  = "serviceAccount:${local.accounts["refresh"]}"

  depends_on = [module.apis]
}

resource "google_project_iam_member" "appcheck_signer_admin" {
  project = var.project_id
  role    = "roles/firebaseappcheck.admin"
  member  = "serviceAccount:${local.accounts["appcheck_smoke"]}"

  depends_on = [module.apis]
}

resource "google_project_iam_member" "database_user_cloudsql_client" {
  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = "user:${var.database_user_email}"

  depends_on = [module.apis]
}

resource "google_project_iam_member" "database_user_cloudsql_instance_user" {
  project = var.project_id
  role    = "roles/cloudsql.instanceUser"
  member  = "user:${var.database_user_email}"

  depends_on = [module.apis]
}

resource "google_service_account_iam_member" "deployer_acts_as_api" {
  service_account_id = module.service_accounts.names["api"]
  role               = "roles/iam.serviceAccountUser"
  member             = local.deployer_member

  depends_on = [module.apis]
}

resource "google_service_account_iam_member" "deployer_acts_as_refresh" {
  service_account_id = module.service_accounts.names["refresh"]
  role               = "roles/iam.serviceAccountUser"
  member             = local.deployer_member

  depends_on = [module.apis]
}

resource "google_service_account_iam_member" "deployer_creates_signer_tokens" {
  service_account_id = module.service_accounts.names["appcheck_smoke"]
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = local.deployer_member

  depends_on = [module.apis]
}

resource "google_service_account_iam_member" "signer_creates_own_tokens" {
  service_account_id = module.service_accounts.names["appcheck_smoke"]
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:${local.accounts["appcheck_smoke"]}"

  depends_on = [module.apis]
}

resource "google_service_account_iam_member" "owner_creates_signer_tokens" {
  service_account_id = module.service_accounts.names["appcheck_smoke"]
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "user:${var.appcheck_smoke_owner_email}"

  depends_on = [module.apis]
}

resource "google_artifact_registry_repository_iam_member" "cloud_run_service_agent" {
  provider = google.ops

  project    = var.ops_project_id
  location   = var.artifact_registry_location
  repository = var.artifact_registry_repository_id
  role       = "roles/artifactregistry.reader"
  member     = "serviceAccount:service-${var.project_number}@serverless-robot-prod.iam.gserviceaccount.com"

  depends_on = [module.apis]
}
