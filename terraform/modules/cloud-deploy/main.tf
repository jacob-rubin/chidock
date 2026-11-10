resource "google_clouddeploy_target" "this" {
  for_each = var.targets

  project           = var.project_id
  location          = var.region
  name              = each.value.name
  description       = each.value.description
  require_approval  = false
  deploy_parameters = each.value.parameters

  run {
    location = each.value.run_location
  }

  # One explicit configuration so no job falls back to a default account.
  execution_configs {
    usages            = ["RENDER", "PREDEPLOY", "DEPLOY", "VERIFY"]
    service_account   = each.value.execution_account
    artifact_storage  = each.value.artifact_storage
    execution_timeout = "3600s"
  }

  lifecycle {
    precondition {
      condition = (
        length(setsubtract(var.required_parameters, toset(keys(each.value.parameters)))) == 0 &&
        length(setintersection(var.release_only_parameters, toset(keys(each.value.parameters)))) == 0 &&
        alltrue([for value in values(each.value.parameters) : length(value) <= 512])
      )
      error_message = "Target parameters must cover every required key, stay within 512 characters, and never set a release-only key."
    }
  }
}

resource "google_clouddeploy_delivery_pipeline" "this" {
  project     = var.project_id
  location    = var.region
  name        = var.pipeline_name
  description = var.description

  serial_pipeline {
    dynamic "stages" {
      for_each = var.stages
      content {
        target_id = google_clouddeploy_target.this[stages.value].name
        profiles  = []

        strategy {
          standard {
            verify = true
            predeploy {
              actions = var.predeploy_actions
            }
          }
        }
      }
    }
  }
}

resource "google_clouddeploy_delivery_pipeline_iam_member" "releaser" {
  for_each = var.releasers

  project  = var.project_id
  location = var.region
  name     = google_clouddeploy_delivery_pipeline.this.name
  role     = "roles/clouddeploy.releaser"
  member   = each.value
}
