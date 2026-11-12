mock_provider "google" {}

variables {
  project_id        = "chidock-ops-abcd"
  region            = "us-central1"
  pipeline_name     = "chidock"
  description       = "dev, then prod"
  stages            = ["chidock-dev", "chidock-prod"]
  predeploy_actions = ["update-refresh-job"]
  releasers         = { release = "serviceAccount:cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com" }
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
    condition     = output.releasers == tomap({ release = "roles/clouddeploy.releaser serviceAccount:cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com" })
    error_message = "Only listed members may release on the pipeline."
  }
}
