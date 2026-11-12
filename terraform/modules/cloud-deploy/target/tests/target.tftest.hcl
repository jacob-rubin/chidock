mock_provider "google" {}

variables {
  project_id        = "chidock-ops-abcd"
  region            = "us-central1"
  name              = "chidock-dev"
  description       = "dev"
  run_location      = "projects/chidock-dev-abcd/locations/us-central1"
  parameters        = { ENV = "dev", GCP_PROJECT_ID = "chidock-dev-abcd" }
  execution_account = "clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
  artifact_storage  = "gs://artifacts"
}

run "runs_every_job_as_its_execution_account" {
  assert {
    condition = output.target == {
      name              = "chidock-dev"
      project           = "chidock-ops-abcd"
      location          = "us-central1"
      run_location      = "projects/chidock-dev-abcd/locations/us-central1"
      require_approval  = false
      parameters        = tomap({ ENV = "dev", GCP_PROJECT_ID = "chidock-dev-abcd" })
      usages            = toset(["RENDER", "PREDEPLOY", "DEPLOY", "VERIFY"])
      service_account   = "clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
      artifact_storage  = "gs://artifacts"
      execution_timeout = "3600s"
    }
    error_message = "The target runs every job type as its own execution account, without approval."
  }
}
