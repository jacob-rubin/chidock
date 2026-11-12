mock_provider "google" {}

variables {
  project_id    = "chidock-ops-abcd"
  region        = "us-central1"
  repository_id = "projects/chidock-ops-abcd/locations/us-central1/connections/chidock-github/repositories/chidock"
  triggers = {
    main = {
      name            = "chidock-main"
      description     = "main"
      service_account = "projects/chidock-ops-abcd/serviceAccounts/cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com"
      branch          = "^main$"
      filename        = "deploy/cloudbuild/release.yaml"
      substitutions   = { _REGION = "us-central1" }
    }
    tag = {
      name            = "chidock-prod-tag"
      description     = "tag"
      service_account = "projects/chidock-ops-abcd/serviceAccounts/cloudbuild-promote@chidock-ops-abcd.iam.gserviceaccount.com"
      tag             = "^v[0-9]+[.][0-9]+[.][0-9]+$"
      filename        = "deploy/cloudbuild/promote.yaml"
      substitutions   = {}
    }
  }
}

run "defines_enabled_triggers_that_build_from_repository_files" {
  assert {
    condition     = alltrue([for trigger in google_cloudbuild_trigger.this : trigger.project == "chidock-ops-abcd" && trigger.location == "us-central1"])
    error_message = "Triggers live in the given project and region."
  }
  assert {
    condition = (
      !output.triggers["main"].disabled && !output.triggers["tag"].disabled &&
      output.triggers["main"].repository == var.repository_id &&
      output.triggers["main"].branch == "^main$" && output.triggers["tag"].tag == "^v[0-9]+[.][0-9]+[.][0-9]+$" &&
      output.triggers["main"].substitutions == tomap({ _REGION = "us-central1" })
    )
    error_message = "Triggers are always enabled and watch the linked repository on the given refs."
  }
  assert {
    condition = (
      output.triggers["main"].filename == "deploy/cloudbuild/release.yaml" &&
      output.triggers["tag"].filename == "deploy/cloudbuild/promote.yaml" &&
      alltrue([for trigger in google_cloudbuild_trigger.this : length(trigger.build) == 0])
    )
    error_message = "Each trigger runs the build file it names and defines no inline build."
  }
}
