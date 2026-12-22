locals {
  labels          = { app = "chidock", env = var.env }
  accounts        = module.service_accounts.emails
  deployer_member = "serviceAccount:${var.deployer_service_account_email}"
  owner_email     = "jacob.rubin18@gmail.com"

  api_env = {
    GCP_PROJECT_ID        = var.project_id
    APP_CHECK_ENFORCED    = "true"
    DATABASE_INSTANCE     = module.cloud_sql.connection_name
    DATABASE_NAME         = module.cloud_sql.database_name
    DATABASE_USER         = module.cloud_sql.iam_user_names["api"]
    MAPS_PROVIDER         = var.maps_provider
    APPLE_MAPS_TEAM_ID    = var.apple_maps_team_id
    APPLE_MAPS_KEY_ID     = var.apple_maps_key_id
    APPLE_MAPS_KEY_SECRET = module.apple_maps_key.version_name
  }

  refresh_env = {
    DATABASE_INSTANCE = module.cloud_sql.connection_name
    DATABASE_NAME     = module.cloud_sql.database_name
    DATABASE_USER     = module.cloud_sql.iam_user_names["refresh"]
    HISTORY_TABLE     = module.bigquery.table_ref
  }
}

module "apis" {
  source = "../apis"

  project_id = var.project_id
  services = [
    "run.googleapis.com",
    "sqladmin.googleapis.com",
    "cloudscheduler.googleapis.com",
    "secretmanager.googleapis.com",
    "monitoring.googleapis.com",
    "logging.googleapis.com",
    "firebase.googleapis.com",
    "firebaseappcheck.googleapis.com",
    "bigquery.googleapis.com",
  ]
}

module "service_accounts" {
  source = "../service-accounts"

  project_id = var.project_id
  accounts = {
    api            = { account_id = "chidock-api", display_name = "ChiDock api (${var.env})" }
    refresh        = { account_id = "chidock-refresh", display_name = "ChiDock refresh (${var.env})" }
    scheduler      = { account_id = "chidock-scheduler", display_name = "ChiDock scheduler (${var.env})" }
    appcheck_smoke = { account_id = "appcheck-smoke", display_name = "App Check smoke-test signer" }
  }
}

module "apple_maps_key" {
  source = "../secrets"

  project_id   = var.project_id
  secret_id    = "apple-maps-private-key"
  labels       = local.labels
  payload_file = var.apple_maps_private_key_file
  accessors    = { api = "serviceAccount:${local.accounts["api"]}" }

  depends_on = [module.apis]
}

module "firebase" {
  source = "../firebase"

  project_id    = var.project_id
  env           = var.env
  ios_bundle_id = var.ios_bundle_id
  apple_team_id = var.apple_team_id

  depends_on = [module.apis]
}

module "cloud_sql" {
  source = "../cloud-sql"

  project_id          = var.project_id
  region              = var.region
  instance_name       = "chidock-${var.env}"
  deletion_protection = var.database_deletion_protection
  labels              = local.labels
  iam_service_accounts = {
    api     = local.accounts["api"]
    refresh = local.accounts["refresh"]
  }
  owner_email = local.owner_email

  depends_on = [module.apis]
}

module "bigquery" {
  source = "../bigquery"

  project_id    = var.project_id
  region        = var.region
  labels        = local.labels
  writer_member = "serviceAccount:${local.accounts["refresh"]}"

  depends_on = [module.apis]
}

module "cloud_run" {
  source = "../cloud-run"

  project_id          = var.project_id
  region              = var.region
  labels              = local.labels
  deletion_protection = var.env == "prod"

  api = {
    service_account = local.accounts["api"]
    min_instances   = var.api_min_instances
    max_instances   = var.api_max_instances
    image           = var.api_placeholder_image
    env             = local.api_env
  }

  refresh = {
    service_account = local.accounts["refresh"]
    image           = var.refresh_placeholder_image
    env             = local.refresh_env
  }

  refresh_invoker = "serviceAccount:${local.accounts["scheduler"]}"

  depends_on = [
    module.apis,
    google_project_iam_member.api_cloudsql_client,
    google_project_iam_member.api_cloudsql_instance_user,
    google_project_iam_member.refresh_cloudsql_client,
    google_project_iam_member.refresh_cloudsql_instance_user,
    google_project_iam_member.deployer_run_developer,
    google_project_iam_member.appcheck_signer_admin,
    google_service_account_iam_member.deployer_acts_as_api,
    google_service_account_iam_member.deployer_acts_as_refresh,
    google_service_account_iam_member.deployer_creates_signer_tokens,
    google_service_account_iam_member.signer_creates_own_tokens,
    google_service_account_iam_member.owner_creates_signer_tokens,
    google_artifact_registry_repository_iam_member.cloud_run_service_agent,
    module.apple_maps_key,
    module.firebase,
    module.cloud_sql,
  ]
}

module "scheduler" {
  source = "../scheduler"

  project_id            = var.project_id
  region                = var.region
  interval_minutes      = var.refresh_interval_minutes
  target_url            = module.cloud_run.refresh_url
  service_account_email = local.accounts["scheduler"]

  depends_on = [module.apis, module.cloud_run]
}

module "monitoring" {
  source = "../monitoring"

  project_id                     = var.project_id
  env                            = var.env
  alert_email                    = var.alert_email
  refresh_failure_window_seconds = var.refresh_failure_window_seconds
  snapshot_stale_after_seconds   = var.snapshot_stale_after_seconds

  depends_on = [module.apis]
}

module "budget" {
  source = "../budget"
  providers = {
    google = google.ops
  }

  billing_account_id   = var.billing_account_id
  display_name         = "chidock-${var.env}"
  project_number       = var.project_number
  amount_usd           = var.budget_amount_usd
  notification_channel = module.monitoring.notification_channel
}
