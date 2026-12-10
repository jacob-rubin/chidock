mock_provider "google" {
  mock_resource "google_secret_manager_secret_version" {
    defaults = {
      name    = "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/1"
      version = "1"
    }
  }
  mock_resource "google_monitoring_notification_channel" {
    defaults = { name = "projects/chidock-dev-abcd/notificationChannels/1234567890" }
  }
}
mock_provider "google" {
  alias = "ops"
}
mock_provider "google-beta" {
  mock_resource "google_firebase_apple_app" {
    defaults = { app_id = "1:111111111111:ios:abcdef" }
  }
}

override_resource {
  target = module.service_accounts.google_service_account.this["api"]
  values = {
    email = "chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.service_accounts.google_service_account.this["refresh"]
  values = {
    email = "chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.service_accounts.google_service_account.this["scheduler"]
  values = {
    email = "chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.service_accounts.google_service_account.this["appcheck_smoke"]
  values = {
    email = "appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}

variables {
  env                                          = "dev"
  project_id                                   = "chidock-dev-abcd"
  project_number                               = "111111111111"
  ops_project_id                               = "chidock-ops-abcd"
  artifact_registry_repository_id              = "chidock"
  artifact_registry_location                   = "us-central1"
  cloud_deploy_execution_service_account_email = "clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
  deployer_service_account_email               = "github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
  cloud_deploy_target_name                     = "chidock-dev"
  cloud_deploy_artifact_storage                = "gs://chidock-deploy-artifacts-chidock-ops-abcd"
  cloud_deploy_required_parameters             = ["ENV", "API_MAX_INSTANCES", "API_SERVICE_ACCOUNT", "GCP_PROJECT_ID", "MAPS_PROVIDER", "APPLE_MAPS_TEAM_ID", "APPLE_MAPS_KEY_ID", "APPLE_MAPS_KEY_SECRET", "FIREBASE_IOS_APP_ID", "SMOKE_SERVICE_ACCOUNT"]
  cloud_deploy_release_only_parameters         = ["REFRESH_JOB_IMAGE"]
  billing_account_id                           = "000000-000000-000000"
  alert_email                                  = "alerts@example.com"
  appcheck_smoke_owner_email                   = "owner@example.com"
  api_max_instances                            = 2
  firestore_delete_protection                  = false
  apple_maps_private_key_file                  = "../../tests/fixtures/apple-maps-key.txt"
}

run "creates_environment_identities_and_apis" {
  assert {
    condition = module.service_accounts.account_ids == tomap({
      api            = "chidock-api"
      refresh        = "chidock-refresh"
      scheduler      = "chidock-scheduler"
      appcheck_smoke = "appcheck-smoke"
    })
    error_message = "Create the three runtime accounts and the App Check signer in the environment project."
  }
  assert {
    condition     = toset(keys(module.apis.services)) == toset(["run.googleapis.com", "firestore.googleapis.com", "cloudscheduler.googleapis.com", "secretmanager.googleapis.com", "monitoring.googleapis.com", "logging.googleapis.com", "firebase.googleapis.com", "firebaseappcheck.googleapis.com"])
    error_message = "Enable the eight environment APIs without taking ownership of bootstrap APIs."
  }
}

run "grants_only_the_required_environment_roles" {
  assert {
    condition = module.iam.project_members == tomap({
      api_read              = { project = "chidock-dev-abcd", role = "roles/datastore.viewer", member = "serviceAccount:chidock-api@chidock-dev-abcd.iam.gserviceaccount.com" }
      refresh_write         = { project = "chidock-dev-abcd", role = "roles/datastore.user", member = "serviceAccount:chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com" }
      cloud_deploy_run      = { project = "chidock-dev-abcd", role = "roles/run.developer", member = "serviceAccount:clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      cloud_deploy_e2e_read = { project = "chidock-dev-abcd", role = "roles/datastore.viewer", member = "serviceAccount:clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      deployer_run          = { project = "chidock-dev-abcd", role = "roles/run.developer", member = "serviceAccount:github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      deployer_e2e_read     = { project = "chidock-dev-abcd", role = "roles/datastore.viewer", member = "serviceAccount:github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      appcheck_smoke_mint   = { project = "chidock-dev-abcd", role = "roles/firebaseappcheck.admin", member = "serviceAccount:appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com" }
    })
    error_message = "API reads Firestore, only refresh writes it, the execution account and the deployer deploy Run and read Firestore for e2e in dev, and only the signer mints App Check tokens."
  }
  assert {
    condition = module.iam.service_account_members == tomap({
      cloud_deploy_acts_as_api     = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/chidock-api@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountUser", member = "serviceAccount:clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      cloud_deploy_acts_as_refresh = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountUser", member = "serviceAccount:clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      deployer_acts_as_api         = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/chidock-api@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountUser", member = "serviceAccount:github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      deployer_acts_as_refresh     = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountUser", member = "serviceAccount:github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      appcheck_smoke_cloud_deploy  = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountTokenCreator", member = "serviceAccount:clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      appcheck_smoke_deployer      = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountTokenCreator", member = "serviceAccount:github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      appcheck_smoke_self          = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountTokenCreator", member = "serviceAccount:appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com" }
      appcheck_smoke_owner         = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountTokenCreator", member = "user:owner@example.com" }
    })
    error_message = "The execution account and the deployer act only as API and refresh; only they, the signer, and the owner create tokens as the signer."
  }
  assert {
    condition     = length(module.iam.repository_members) == 0
    error_message = "Environment-project IAM grants nothing on repositories."
  }
}

run "grants_only_the_required_ops_roles" {
  assert {
    condition = module.ops_iam.project_members == tomap({
      "roles/clouddeploy.jobRunner" = { project = "chidock-ops-abcd", role = "roles/clouddeploy.jobRunner", member = "serviceAccount:clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      "roles/logging.logWriter"     = { project = "chidock-ops-abcd", role = "roles/logging.logWriter", member = "serviceAccount:clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
    })
    error_message = "The execution account runs Cloud Deploy jobs and writes their logs in ops, and nothing more there."
  }
  assert {
    condition = module.ops_iam.repository_members == tomap({
      cloud_run_agent = { project = "chidock-ops-abcd", location = "us-central1", repository = "chidock", role = "roles/artifactregistry.reader", member = "serviceAccount:service-111111111111@serverless-robot-prod.iam.gserviceaccount.com" }
      cloud_deploy    = { project = "chidock-ops-abcd", location = "us-central1", repository = "chidock", role = "roles/artifactregistry.reader", member = "serviceAccount:clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
    })
    error_message = "Only the Cloud Run service agent and the execution account read the ops image repository."
  }
}

run "scopes_runtime_access" {
  assert {
    condition     = module.apple_maps_key.accessors == tomap({ api = "serviceAccount:chidock-api@chidock-dev-abcd.iam.gserviceaccount.com" })
    error_message = "Only the API reads the Apple Maps secret."
  }
  assert {
    condition     = module.cloud_run.invokers == { api = "allUsers", refresh_job = "serviceAccount:chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com" }
    error_message = "Anyone may invoke the API (App Check gates it); only the scheduler runs the refresh job."
  }
}

run "forwards_outputs" {
  assert {
    condition = (
      output.api_url == module.cloud_run.api_url &&
      output.firebase_ios_app_id == "1:111111111111:ios:abcdef" &&
      output.project_id == "chidock-dev-abcd" &&
      output.api_service_account == "chidock-api@chidock-dev-abcd.iam.gserviceaccount.com" &&
      output.refresh_service_account == "chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com" &&
      output.appcheck_smoke_service_account == "appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com" &&
      output.scheduler_job_name == "station-refresh-every-minute" &&
      output.apple_maps_secret_id == module.apple_maps_key.secret_id &&
      output.region == "us-central1"
    )
    error_message = "Expose the environment outputs that delivery, verification, and runbooks read."
  }
}

run "prod_verification_gets_no_firestore_access" {
  variables {
    env                                          = "prod"
    cloud_deploy_execution_service_account_email = "clouddeploy-prod@chidock-ops-abcd.iam.gserviceaccount.com"
    deployer_service_account_email               = "github-deploy-prod@chidock-ops-abcd.iam.gserviceaccount.com"
    api_max_instances                            = 5
  }
  assert {
    condition     = toset(keys(module.iam.project_members)) == toset(["api_read", "refresh_write", "cloud_deploy_run", "deployer_run", "appcheck_smoke_mint"])
    error_message = "Prod runs no e2e suite, so neither its execution account nor its deployer gets a Firestore grant."
  }
  assert {
    condition     = module.iam.project_members["deployer_run"].member == "serviceAccount:github-deploy-prod@chidock-ops-abcd.iam.gserviceaccount.com"
    error_message = "Prod deploys as the prod deployer."
  }
  assert {
    condition     = module.cloud_run.api.max_instances == 5
    error_message = "Prod allows five API instances."
  }
}
