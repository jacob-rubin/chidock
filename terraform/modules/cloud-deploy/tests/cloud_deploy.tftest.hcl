mock_provider "google" {}

variables {
  project_id    = "chidock-ops-abcd"
  region        = "us-central1"
  pipeline_name = "chidock"
  description   = "dev, then prod"
  stages        = ["dev", "prod"]
  targets = {
    dev = {
      name              = "chidock-dev"
      description       = "dev"
      run_location      = "projects/chidock-dev-abcd/locations/us-central1"
      parameters        = { ENV = "dev", GCP_PROJECT_ID = "chidock-dev-abcd" }
      execution_account = "clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
      artifact_storage  = "gs://artifacts"
    }
    prod = {
      name              = "chidock-prod"
      description       = "prod"
      run_location      = "projects/chidock-prod-abcd/locations/us-central1"
      parameters        = { ENV = "prod", GCP_PROJECT_ID = "chidock-prod-abcd" }
      execution_account = "clouddeploy-prod@chidock-ops-abcd.iam.gserviceaccount.com"
      artifact_storage  = "gs://artifacts"
    }
  }
  predeploy_actions       = ["update-refresh-job"]
  required_parameters     = ["ENV", "GCP_PROJECT_ID"]
  release_only_parameters = ["REFRESH_JOB_IMAGE"]
  releasers               = { release = "serviceAccount:cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com" }
}

run "promotes_in_order_with_hook_and_verification" {
  assert {
    condition = (
      google_clouddeploy_delivery_pipeline.this.project == "chidock-ops-abcd" &&
      google_clouddeploy_delivery_pipeline.this.location == "us-central1" &&
      output.pipeline_name == "chidock" &&
      output.stages == [
        { target_id = "chidock-dev", verify = true, predeploy = tolist(["update-refresh-job"]) },
        { target_id = "chidock-prod", verify = true, predeploy = tolist(["update-refresh-job"]) },
      ]
    )
    error_message = "Stages follow the given order, each running the predeploy action and verification."
  }
  assert {
    condition = output.targets["dev"] == {
      name              = "chidock-dev"
      run_location      = "projects/chidock-dev-abcd/locations/us-central1"
      require_approval  = false
      parameters        = tomap({ ENV = "dev", GCP_PROJECT_ID = "chidock-dev-abcd" })
      usages            = toset(["RENDER", "PREDEPLOY", "DEPLOY", "VERIFY"])
      service_account   = "clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
      artifact_storage  = "gs://artifacts"
      execution_timeout = "3600s"
    }
    error_message = "Each target runs every job type as its own execution account, without approval."
  }
  assert {
    condition     = output.releasers == tomap({ release = "roles/clouddeploy.releaser serviceAccount:cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com" })
    error_message = "Only listed members may release on the pipeline."
  }
}

run "rejects_a_missing_required_parameter" {
  command = plan
  variables {
    required_parameters = ["ENV", "GCP_PROJECT_ID", "API_SERVICE_ACCOUNT"]
  }
  expect_failures = [google_clouddeploy_target.this["dev"], google_clouddeploy_target.this["prod"]]
}

run "rejects_a_release_only_parameter_on_a_target" {
  command = plan
  variables {
    release_only_parameters = ["ENV"]
  }
  expect_failures = [google_clouddeploy_target.this["dev"], google_clouddeploy_target.this["prod"]]
}
