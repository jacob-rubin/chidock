locals {
  database_members = {
    api     = "serviceAccount:${local.accounts["api"]}"
    refresh = "serviceAccount:${local.accounts["refresh"]}"
    owner   = "user:${local.owner_email}"
  }
}

resource "google_project_iam_member" "cloudsql_client" {
  for_each = local.database_members

  project = var.project_id
  role    = "roles/cloudsql.client"
  member  = each.value

  depends_on = [module.apis]
}

resource "google_project_iam_member" "cloudsql_instance_user" {
  for_each = local.database_members

  project = var.project_id
  role    = "roles/cloudsql.instanceUser"
  member  = each.value

  depends_on = [module.apis]
}

resource "google_project_iam_member" "deployer_run_developer" {
  project = var.project_id
  role    = "roles/run.developer"
  member  = local.deployer_member

  depends_on = [module.apis]
}

resource "google_project_iam_member" "appcheck_signer_admin" {
  project = var.project_id
  role    = "roles/firebaseappcheck.admin"
  member  = "serviceAccount:${local.accounts["appcheck_smoke"]}"

  depends_on = [module.apis]
}

resource "google_service_account_iam_member" "deployer_acts_as" {
  for_each = toset(["api", "refresh"])

  service_account_id = module.service_accounts.names[each.key]
  role               = "roles/iam.serviceAccountUser"
  member             = local.deployer_member

  depends_on = [module.apis]
}

resource "google_service_account_iam_member" "signer_token_creator" {
  for_each = {
    deployer = local.deployer_member
    signer   = "serviceAccount:${local.accounts["appcheck_smoke"]}"
    owner    = "user:${var.appcheck_smoke_owner_email}"
  }

  service_account_id = module.service_accounts.names["appcheck_smoke"]
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = each.value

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
