mock_provider "google" {}

mock_provider "google" {
  alias = "ops"
}
mock_provider "google-beta" {}

variables {
  env                             = "dev"
  project_id                      = "chidock-dev-abcd"
  project_number                  = "111111111111"
  ops_project_id                  = "chidock-ops-abcd"
  artifact_registry_repository_id = "chidock"
  artifact_registry_location      = "us-central1"
  deployer_service_account_email  = "gha-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
  billing_account_id              = "000000-000000-000000"
  alert_email                     = "alerts@example.com"
  appcheck_smoke_owner_email      = "owner@example.com"
  api_max_instances               = 2
  firestore_delete_protection     = false
  apple_maps_private_key_file     = "../../envs/tests/fixtures/apple-maps-key.txt"
}

run "owns_only_environment_apis" {
  state_key = "apis"
  assert {
    condition     = toset(keys(google_project_service.environment)) == toset(["run.googleapis.com", "firestore.googleapis.com", "cloudscheduler.googleapis.com", "secretmanager.googleapis.com", "monitoring.googleapis.com", "logging.googleapis.com", "firebase.googleapis.com", "firebaseappcheck.googleapis.com"])
    error_message = "Enable all eight environment APIs without taking ownership of bootstrap APIs."
  }
  assert {
    condition = (
      alltrue([for api in google_project_service.environment : api.project == var.project_id &&
      api.disable_on_destroy == false])
    )
    error_message = "Environment APIs must remain enabled on destroy."
  }
}

run "firestore_retention_and_indexes" {
  state_key = "storage"
  assert {
    condition = (
      google_firestore_database.default.project == var.project_id &&
      google_firestore_database.default.name == "(default)" &&
      google_firestore_database.default.location_id == "us-central1" &&
      google_firestore_database.default.type == "FIRESTORE_NATIVE" &&
      google_firestore_database.default.delete_protection_state == "DELETE_PROTECTION_DISABLED" &&
      google_firestore_database.default.deletion_policy == "DELETE"
    )
    error_message = "Dev must use the regional native default database with deletion permitted."
  }
  assert {
    condition = (
      google_firestore_field.snapshot_expiry.collection == "snapshots" &&
      google_firestore_field.snapshot_expiry.field == "expireAt" &&
      google_firestore_field.snapshot_expiry.database == "(default)" &&
      length(google_firestore_field.snapshot_expiry.ttl_config) == 1
    )
    error_message = "Snapshot expiry must enable TTL on snapshots.expireAt."
  }
  assert {
    condition = (
      toset(keys(google_firestore_field.station_arrays)) == toset(["stations", "snapshots"]) &&
      alltrue([for field in google_firestore_field.station_arrays : field.project == var.project_id &&
        field.database == "(default)" &&
        field.field == "stations" &&
        length(field.index_config) == 1 &&
      try(length(one(field.index_config).indexes), -1) == 0])
    )
    error_message = "Disable indexing on both large station arrays."
  }
}

run "protects_production_database" {
  state_key = "prod_storage"
  variables {
    env                         = "prod"
    firestore_delete_protection = true
  }
  assert {
    condition = (
      google_firestore_database.default.delete_protection_state == "DELETE_PROTECTION_ENABLED" &&
      google_firestore_database.default.deletion_policy == "ABANDON"
    )
    error_message = "Protected Firestore must enable deletion protection and abandon rather than delete."
  }
}

run "rejects_unknown_environment" {
  command = plan
  variables { env = "staging" }
  expect_failures = [var.env]
}
run "rejects_unknown_maps_provider" {
  command = plan
  variables { maps_provider = "unknown" }
  expect_failures = [var.maps_provider]
}
override_resource {
  target = google_service_account.runtime["api"]
  values = {
    email = "chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.runtime["refresh"]
  values = {
    email = "chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.runtime["scheduler"]
  values = {
    email = "chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.appcheck_smoke
  values = {
    email = "appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_monitoring_notification_channel.email
  values = {
    name = "projects/chidock-dev-abcd/notificationChannels/1234567890"
  }
}
