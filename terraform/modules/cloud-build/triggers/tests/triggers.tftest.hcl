mock_provider "google" {}

variables {
  project_id    = "chidock-ops-abcd"
  region        = "us-central1"
  repository_id = "projects/chidock-ops-abcd/locations/us-central1/connections/chidock-github/repositories/chidock"
  enabled       = false
  build_timeout = "2400s"
  triggers = {
    main = {
      name            = "chidock-main"
      description     = "main"
      service_account = "projects/chidock-ops-abcd/serviceAccounts/cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com"
      branch          = "^main$"
      substitutions   = { _REGION = "us-central1" }
      steps = [{
        id         = "stage"
        name       = "node:24"
        entrypoint = "bash"
        args       = ["stage.sh", "$_REGION"]
        env        = []
        wait_for   = ["-"]
        timeout    = "300s"
        volumes    = [{ name = "build-context", path = "/build-context" }]
      }]
    }
    tag = {
      name            = "chidock-prod-tag"
      description     = "tag"
      service_account = "projects/chidock-ops-abcd/serviceAccounts/cloudbuild-promote@chidock-ops-abcd.iam.gserviceaccount.com"
      tag             = "^v[0-9]+[.][0-9]+[.][0-9]+$"
      substitutions   = {}
      steps = [{
        id         = "promote"
        name       = "cloud-sdk"
        entrypoint = "bash"
        args       = ["promote.sh"]
        env        = ["TAG_NAME=$TAG_NAME"]
        wait_for   = ["-"]
        timeout    = "2100s"
        volumes    = []
      }]
    }
  }
}

run "defines_disabled_inline_triggers" {
  assert {
    condition     = alltrue([for trigger in google_cloudbuild_trigger.this : trigger.project == "chidock-ops-abcd" && trigger.location == "us-central1"])
    error_message = "Triggers live in the given project and region."
  }
  assert {
    condition = (
      output.triggers["main"].disabled && output.triggers["tag"].disabled &&
      output.triggers["main"].inline_build && output.triggers["main"].timeout == "2400s" &&
      output.triggers["main"].logging == "CLOUD_LOGGING_ONLY" &&
      output.triggers["main"].repository == var.repository_id &&
      output.triggers["main"].branch == "^main$" && output.triggers["tag"].tag == "^v[0-9]+[.][0-9]+[.][0-9]+$" &&
      output.triggers["main"].substitutions == tomap({ _REGION = "us-central1" })
    )
    error_message = "Triggers start disabled, watch the linked repository on the given refs, and build inline."
  }
  assert {
    condition = (
      output.triggers["main"].step_ids == ["stage"] &&
      output.triggers["main"].steps["stage"].volumes == ["build-context:/build-context"] &&
      output.triggers["main"].steps["stage"].args == tolist(["stage.sh", "$_REGION"]) &&
      output.triggers["tag"].steps["promote"].env == tolist(["TAG_NAME=$TAG_NAME"])
    )
    error_message = "Each step keeps its arguments, environment, and volumes."
  }
}

run "enables_on_request" {
  variables {
    enabled = true
  }
  assert {
    condition     = alltrue([for trigger in google_cloudbuild_trigger.this : trigger.disabled == false])
    error_message = "enabled turns every trigger on."
  }
}
