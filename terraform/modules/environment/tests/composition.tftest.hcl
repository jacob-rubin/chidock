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
  env                             = "dev"
  project_id                      = "chidock-dev-abcd"
  project_number                  = "111111111111"
  ops_project_id                  = "chidock-ops-abcd"
  artifact_registry_repository_id = "chidock"
  artifact_registry_location      = "us-central1"
  deployer_service_account_email  = "github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
  billing_account_id              = "000000-000000-000000"
  alert_email                     = "alerts@example.com"
  appcheck_smoke_owner_email      = "owner@example.com"
  apple_team_id                   = "ABCDE12345"
  api_max_instances               = 2
  database_deletion_protection    = false
  apple_maps_private_key_file     = "../../tests/fixtures/apple-maps-key.txt"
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
    condition     = toset(keys(module.apis.services)) == toset(["run.googleapis.com", "sqladmin.googleapis.com", "cloudscheduler.googleapis.com", "secretmanager.googleapis.com", "monitoring.googleapis.com", "logging.googleapis.com", "firebase.googleapis.com", "firebaseappcheck.googleapis.com", "bigquery.googleapis.com"])
    error_message = "Enable the nine environment APIs without taking ownership of bootstrap APIs."
  }
}

run "grants_only_the_required_environment_roles" {
  assert {
    condition = {
      api_cloudsql_client = {
        project = google_project_iam_member.api_cloudsql_client.project
        role    = google_project_iam_member.api_cloudsql_client.role
        member  = google_project_iam_member.api_cloudsql_client.member
      }
      api_cloudsql_instance_user = {
        project = google_project_iam_member.api_cloudsql_instance_user.project
        role    = google_project_iam_member.api_cloudsql_instance_user.role
        member  = google_project_iam_member.api_cloudsql_instance_user.member
      }
      refresh_cloudsql_client = {
        project = google_project_iam_member.refresh_cloudsql_client.project
        role    = google_project_iam_member.refresh_cloudsql_client.role
        member  = google_project_iam_member.refresh_cloudsql_client.member
      }
      refresh_cloudsql_instance_user = {
        project = google_project_iam_member.refresh_cloudsql_instance_user.project
        role    = google_project_iam_member.refresh_cloudsql_instance_user.role
        member  = google_project_iam_member.refresh_cloudsql_instance_user.member
      }
      appcheck_signer_admin = {
        project = google_project_iam_member.appcheck_signer_admin.project
        role    = google_project_iam_member.appcheck_signer_admin.role
        member  = google_project_iam_member.appcheck_signer_admin.member
      }
      owner_cloudsql_client = {
        project = google_project_iam_member.owner_cloudsql_client.project
        role    = google_project_iam_member.owner_cloudsql_client.role
        member  = google_project_iam_member.owner_cloudsql_client.member
      }
      owner_cloudsql_instance_user = {
        project = google_project_iam_member.owner_cloudsql_instance_user.project
        role    = google_project_iam_member.owner_cloudsql_instance_user.role
        member  = google_project_iam_member.owner_cloudsql_instance_user.member
      }
      } == {
      api_cloudsql_client            = { project = "chidock-dev-abcd", role = "roles/cloudsql.client", member = "serviceAccount:chidock-api@chidock-dev-abcd.iam.gserviceaccount.com" }
      api_cloudsql_instance_user     = { project = "chidock-dev-abcd", role = "roles/cloudsql.instanceUser", member = "serviceAccount:chidock-api@chidock-dev-abcd.iam.gserviceaccount.com" }
      refresh_cloudsql_client        = { project = "chidock-dev-abcd", role = "roles/cloudsql.client", member = "serviceAccount:chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com" }
      refresh_cloudsql_instance_user = { project = "chidock-dev-abcd", role = "roles/cloudsql.instanceUser", member = "serviceAccount:chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com" }
      appcheck_signer_admin          = { project = "chidock-dev-abcd", role = "roles/firebaseappcheck.admin", member = "serviceAccount:appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com" }
      owner_cloudsql_client          = { project = "chidock-dev-abcd", role = "roles/cloudsql.client", member = "user:jacob.rubin18@gmail.com" }
      owner_cloudsql_instance_user   = { project = "chidock-dev-abcd", role = "roles/cloudsql.instanceUser", member = "user:jacob.rubin18@gmail.com" }
    }
    error_message = "Only the API, the refresh service, and jacob.rubin18@gmail.com can connect as IAM database users."
  }
  assert {
    condition = {
      deployer_acts_as_api = {
        service_account_id = google_service_account_iam_member.deployer_acts_as_api.service_account_id
        role               = google_service_account_iam_member.deployer_acts_as_api.role
        member             = google_service_account_iam_member.deployer_acts_as_api.member
      }
      deployer_acts_as_refresh = {
        service_account_id = google_service_account_iam_member.deployer_acts_as_refresh.service_account_id
        role               = google_service_account_iam_member.deployer_acts_as_refresh.role
        member             = google_service_account_iam_member.deployer_acts_as_refresh.member
      }
      deployer_creates_signer_tokens = {
        service_account_id = google_service_account_iam_member.deployer_creates_signer_tokens.service_account_id
        role               = google_service_account_iam_member.deployer_creates_signer_tokens.role
        member             = google_service_account_iam_member.deployer_creates_signer_tokens.member
      }
      signer_creates_own_tokens = {
        service_account_id = google_service_account_iam_member.signer_creates_own_tokens.service_account_id
        role               = google_service_account_iam_member.signer_creates_own_tokens.role
        member             = google_service_account_iam_member.signer_creates_own_tokens.member
      }
      owner_creates_signer_tokens = {
        service_account_id = google_service_account_iam_member.owner_creates_signer_tokens.service_account_id
        role               = google_service_account_iam_member.owner_creates_signer_tokens.role
        member             = google_service_account_iam_member.owner_creates_signer_tokens.member
      }
      } == {
      deployer_acts_as_api           = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/chidock-api@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountUser", member = "serviceAccount:github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      deployer_acts_as_refresh       = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountUser", member = "serviceAccount:github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      deployer_creates_signer_tokens = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountTokenCreator", member = "serviceAccount:github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      signer_creates_own_tokens      = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountTokenCreator", member = "serviceAccount:appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com" }
      owner_creates_signer_tokens    = { service_account_id = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com", role = "roles/iam.serviceAccountTokenCreator", member = "user:owner@example.com" }
    }
    error_message = "The deployer acts only as API and refresh; only it, the signer, and the owner create tokens as the signer."
  }
}

run "grants_only_the_required_ops_roles" {
  assert {
    condition = (
      google_artifact_registry_repository_iam_member.cloud_run_service_agent.project == "chidock-ops-abcd" &&
      google_artifact_registry_repository_iam_member.cloud_run_service_agent.location == "us-central1" &&
      google_artifact_registry_repository_iam_member.cloud_run_service_agent.repository == "chidock" &&
      google_artifact_registry_repository_iam_member.cloud_run_service_agent.role == "roles/artifactregistry.reader" &&
      google_artifact_registry_repository_iam_member.cloud_run_service_agent.member == "serviceAccount:service-111111111111@serverless-robot-prod.iam.gserviceaccount.com"
    )
    error_message = "Only the Cloud Run service agent reads the ops image repository from an environment."
  }
}

run "scopes_runtime_access" {
  assert {
    condition     = module.apple_maps_key.accessors == tomap({ api = "serviceAccount:chidock-api@chidock-dev-abcd.iam.gserviceaccount.com" })
    error_message = "Only the API reads the Apple Maps secret."
  }
  assert {
    condition     = module.cloud_run.invokers == { api = "allUsers", refresh = "serviceAccount:chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com" }
    error_message = "Anyone may invoke the API (App Check gates it); only the scheduler invokes the refresh service."
  }
  assert {
    condition     = module.bigquery.table_ref == "chidock.history"
    error_message = "The refresh service writes history to chidock.history."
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
      output.region == "us-central1" &&
      output.database_connection_name == module.cloud_sql.connection_name &&
      output.database_name == "chidock" &&
      output.database_users == { api = "chidock-api@chidock-dev-abcd.iam", refresh = "chidock-refresh@chidock-dev-abcd.iam" }
    )
    error_message = "Expose the environment outputs that delivery, verification, and runbooks read."
  }
}

run "prod_database_is_protected" {
  variables {
    env                            = "prod"
    deployer_service_account_email = "github-deploy-prod@chidock-ops-abcd.iam.gserviceaccount.com"
    api_min_instances              = 1
    api_max_instances              = 5
    database_deletion_protection   = true
  }
  assert {
    condition = (
      module.cloud_sql.instance_name == "chidock-prod" &&
      google_project_iam_member.appcheck_signer_admin.role == "roles/firebaseappcheck.admin" &&
      google_project_iam_member.deployer_run_developer.role == "roles/run.developer" &&
      google_project_iam_member.deployer_run_developer.member == "serviceAccount:github-deploy-prod@chidock-ops-abcd.iam.gserviceaccount.com" &&
      google_project_iam_member.owner_cloudsql_client.member == "user:jacob.rubin18@gmail.com" &&
      google_project_iam_member.owner_cloudsql_instance_user.member == "user:jacob.rubin18@gmail.com"
    )
    error_message = "Prod retains separate database access and deploys as the prod deployer."
  }
  assert {
    condition     = module.cloud_run.api.min_instances == 1 && module.cloud_run.api.max_instances == 5
    error_message = "Prod keeps one warm API instance and allows five."
  }
}
