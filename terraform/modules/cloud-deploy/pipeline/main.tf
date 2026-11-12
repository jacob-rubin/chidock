# Stages name targets the environment roots create, so the pipeline can exist before them.
resource "google_clouddeploy_delivery_pipeline" "this" {
  project     = var.project_id
  location    = var.region
  name        = var.pipeline_name
  description = var.description

  serial_pipeline {
    dynamic "stages" {
      for_each = var.stages
      content {
        target_id = stages.value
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
