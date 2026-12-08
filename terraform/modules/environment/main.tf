locals {
  labels              = { app = "chidock", env = var.env }
  accounts            = module.service_accounts.emails
  cloud_deploy_member = "serviceAccount:${var.cloud_deploy_execution_service_account_email}"
  deployer_member     = "serviceAccount:${var.deployer_service_account_email}"

  # Cloud Deploy replaces the whole service on every rollout, so the release manifest reads these
  # same values through deploy parameters; any mismatch would show up as Terraform drift.
  api_env = {
    GCP_PROJECT_ID        = var.project_id
    APP_CHECK_ENFORCED    = "true"
    SNAPSHOT_STORE        = "firestore"
    MAPS_PROVIDER         = var.maps_provider
    APPLE_MAPS_TEAM_ID    = var.apple_maps_team_id
    APPLE_MAPS_KEY_ID     = var.apple_maps_key_id
    APPLE_MAPS_KEY_SECRET = module.apple_maps_key.version_name
  }

  # APP_CHECK_ENFORCED and SNAPSHOT_STORE are fixed in the manifest. REFRESH_JOB_IMAGE never
  # appears here: it travels with each release.
  cloud_deploy_parameters = {
    ENV                   = var.env
    GCP_PROJECT_ID        = local.api_env.GCP_PROJECT_ID
    API_SERVICE_ACCOUNT   = local.accounts["api"]
    API_MAX_INSTANCES     = tostring(var.api_max_instances)
    MAPS_PROVIDER         = local.api_env.MAPS_PROVIDER
    APPLE_MAPS_TEAM_ID    = local.api_env.APPLE_MAPS_TEAM_ID
    APPLE_MAPS_KEY_ID     = local.api_env.APPLE_MAPS_KEY_ID
    APPLE_MAPS_KEY_SECRET = local.api_env.APPLE_MAPS_KEY_SECRET
    FIREBASE_IOS_APP_ID   = module.firebase.ios_app_id
    SMOKE_SERVICE_ACCOUNT = local.accounts["appcheck_smoke"]
  }
}

module "apis" {
  source = "../apis"

  project_id = var.project_id
  services = [
    "run.googleapis.com",
    "firestore.googleapis.com",
    "cloudscheduler.googleapis.com",
    "secretmanager.googleapis.com",
    "monitoring.googleapis.com",
    "logging.googleapis.com",
    "firebase.googleapis.com",
    "firebaseappcheck.googleapis.com",
  ]
}

module "service_accounts" {
  source = "../service-accounts"

  project_id = var.project_id
  accounts = {
    api       = { account_id = "chidock-api", display_name = "ChiDock api (${var.env})" }
    refresh   = { account_id = "chidock-refresh", display_name = "ChiDock refresh (${var.env})" }
    scheduler = { account_id = "chidock-scheduler", display_name = "ChiDock scheduler (${var.env})" }
    # App Check exchanges custom tokens only from an account in the app's project.
    appcheck_smoke = { account_id = "appcheck-smoke", display_name = "App Check smoke-test signer" }
  }
}

module "iam" {
  source = "../iam"

  project_members = merge(
    {
      api_read            = { project = var.project_id, role = "roles/datastore.viewer", member = "serviceAccount:${local.accounts["api"]}" }
      refresh_write       = { project = var.project_id, role = "roles/datastore.user", member = "serviceAccount:${local.accounts["refresh"]}" }
      cloud_deploy_run    = { project = var.project_id, role = "roles/run.developer", member = local.cloud_deploy_member }
      deployer_run        = { project = var.project_id, role = "roles/run.developer", member = local.deployer_member }
      appcheck_smoke_mint = { project = var.project_id, role = "roles/firebaseappcheck.admin", member = "serviceAccount:${local.accounts["appcheck_smoke"]}" }
    },
    # EP-12's e2e suite reads snapshots during dev verification only, until EP-16 removes the read.
    var.env == "dev" ? {
      cloud_deploy_e2e_read = { project = var.project_id, role = "roles/datastore.viewer", member = local.cloud_deploy_member }
      deployer_e2e_read     = { project = var.project_id, role = "roles/datastore.viewer", member = local.deployer_member }
    } : {},
  )

  service_account_members = merge(
    {
      for pair in setproduct(["cloud_deploy", "deployer"], ["api", "refresh"]) : "${pair[0]}_acts_as_${pair[1]}" => {
        service_account_id = module.service_accounts.names[pair[1]]
        role               = "roles/iam.serviceAccountUser"
        member             = pair[0] == "deployer" ? local.deployer_member : local.cloud_deploy_member
      }
    },
    # Verification impersonates the signer, Firebase Admin signs through signBlob as the signer
    # itself, and the owner mints tokens locally for Postman and verify-env.sh.
    {
      for key, member in {
        appcheck_smoke_cloud_deploy = local.cloud_deploy_member
        appcheck_smoke_deployer     = local.deployer_member
        appcheck_smoke_self         = "serviceAccount:${local.accounts["appcheck_smoke"]}"
        appcheck_smoke_owner        = "user:${var.appcheck_smoke_owner_email}"
        } : key => {
        service_account_id = module.service_accounts.names["appcheck_smoke"]
        role               = "roles/iam.serviceAccountTokenCreator"
        member             = member
      }
    },
  )

  depends_on = [module.apis]
}

# Grants in ops: Cloud Run pulls images, and Cloud Deploy runs hook and verify containers.
module "ops_iam" {
  source = "../iam"
  providers = {
    google = google.ops
  }

  project_members = {
    for role in ["roles/clouddeploy.jobRunner", "roles/logging.logWriter"] : role => {
      project = var.ops_project_id
      role    = role
      member  = local.cloud_deploy_member
    }
  }

  repository_members = {
    for key, member in {
      cloud_run_agent = "serviceAccount:service-${var.project_number}@serverless-robot-prod.iam.gserviceaccount.com"
      cloud_deploy    = local.cloud_deploy_member
      } : key => {
      project    = var.ops_project_id
      location   = var.artifact_registry_location
      repository = var.artifact_registry_repository_id
      role       = "roles/artifactregistry.reader"
      member     = member
    }
  }

  depends_on = [module.apis]
}

# The target lives in ops beside the pipeline, but its parameters come from this environment, so the
# environment root creates it and ops never reads environment state.
module "cloud_deploy_target" {
  source = "../cloud-deploy/target"
  providers = {
    google = google.ops
  }

  project_id        = var.ops_project_id
  region            = var.region
  name              = var.cloud_deploy_target_name
  description       = "ChiDock ${var.env} Cloud Run service"
  run_location      = "projects/${var.project_id}/locations/${var.region}"
  parameters        = local.cloud_deploy_parameters
  execution_account = var.cloud_deploy_execution_service_account_email
  artifact_storage  = var.cloud_deploy_artifact_storage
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

  depends_on = [module.apis]
}

module "firestore" {
  source = "../firestore"

  project_id        = var.project_id
  region            = var.region
  delete_protection = var.firestore_delete_protection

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
    max_instances   = var.api_max_instances
    image           = var.api_placeholder_image
    env             = local.api_env
  }

  refresh_job = {
    service_account = local.accounts["refresh"]
    image           = var.job_placeholder_image
    env             = { GCP_PROJECT_ID = var.project_id, SNAPSHOT_WRITER = "firestore" }
  }

  refresh_job_invoker = "serviceAccount:${local.accounts["scheduler"]}"

  depends_on = [module.apis, module.iam, module.ops_iam, module.apple_maps_key, module.firebase, module.firestore]
}

module "scheduler" {
  source = "../scheduler"

  project_id            = var.project_id
  region                = var.region
  interval_minutes      = var.refresh_interval_minutes
  job_name              = module.cloud_run.refresh_job_name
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

# Billing Budgets is enabled in ops, so the budget uses the ops quota project.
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
