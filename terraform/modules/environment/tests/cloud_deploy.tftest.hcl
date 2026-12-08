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
  maps_provider                                = "apple"
  apple_maps_team_id                           = "TEAM123456"
  apple_maps_key_id                            = "KEY1234567"
}

run "exports_runtime_values_as_deploy_parameters" {
  assert {
    condition = output.cloud_deploy_parameters == tomap({
      ENV                   = "dev"
      GCP_PROJECT_ID        = "chidock-dev-abcd"
      API_SERVICE_ACCOUNT   = "chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
      API_MAX_INSTANCES     = "2"
      MAPS_PROVIDER         = "apple"
      APPLE_MAPS_TEAM_ID    = "TEAM123456"
      APPLE_MAPS_KEY_ID     = "KEY1234567"
      APPLE_MAPS_KEY_SECRET = "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/1"
      FIREBASE_IOS_APP_ID   = "1:111111111111:ios:abcdef"
      SMOKE_SERVICE_ACCOUNT = "appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
    })
    error_message = "Cloud Deploy parameters carry exactly the API runtime values and the verification inputs."
  }
}

run "parameters_match_the_terraform_runtime" {
  assert {
    condition = (
      module.cloud_run.api.env == tomap({
        GCP_PROJECT_ID        = output.cloud_deploy_parameters["GCP_PROJECT_ID"]
        APP_CHECK_ENFORCED    = "true"
        SNAPSHOT_STORE        = "firestore"
        MAPS_PROVIDER         = output.cloud_deploy_parameters["MAPS_PROVIDER"]
        APPLE_MAPS_TEAM_ID    = output.cloud_deploy_parameters["APPLE_MAPS_TEAM_ID"]
        APPLE_MAPS_KEY_ID     = output.cloud_deploy_parameters["APPLE_MAPS_KEY_ID"]
        APPLE_MAPS_KEY_SECRET = output.cloud_deploy_parameters["APPLE_MAPS_KEY_SECRET"]
      }) &&
      module.cloud_run.api.service_account == output.cloud_deploy_parameters["API_SERVICE_ACCOUNT"] &&
      tostring(module.cloud_run.api.max_instances) == output.cloud_deploy_parameters["API_MAX_INSTANCES"]
    )
    error_message = "Every shared API setting has the same value in Cloud Run and in Cloud Deploy."
  }
}

run "rejects_values_over_the_cloud_deploy_limit" {
  command = plan
  variables {
    apple_maps_team_id = join("", [for i in range(513) : "T"])
  }
  expect_failures = [output.cloud_deploy_parameters]
}

run "creates_its_target_in_ops_with_its_own_parameters" {
  assert {
    condition = output.cloud_deploy_target == {
      name              = "chidock-dev"
      project           = "chidock-ops-abcd"
      location          = "us-central1"
      run_location      = "projects/chidock-dev-abcd/locations/us-central1"
      require_approval  = false
      parameters        = output.cloud_deploy_parameters
      usages            = toset(["RENDER", "PREDEPLOY", "DEPLOY", "VERIFY"])
      service_account   = "clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
      artifact_storage  = "gs://chidock-deploy-artifacts-chidock-ops-abcd"
      execution_timeout = "3600s"
    }
    error_message = "The environment's target deploys to its own Cloud Run location with exactly its Terraform parameters."
  }
}

run "rejects_a_parameter_set_that_misses_a_required_key" {
  command = plan
  variables {
    cloud_deploy_required_parameters = ["ENV", "NOT_AN_ENVIRONMENT_PARAMETER"]
  }
  expect_failures = [output.cloud_deploy_parameters]
}

run "rejects_a_release_only_key_on_the_target" {
  command = plan
  variables {
    cloud_deploy_release_only_parameters = ["ENV"]
  }
  expect_failures = [output.cloud_deploy_parameters]
}
