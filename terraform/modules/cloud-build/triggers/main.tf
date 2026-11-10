resource "google_cloudbuild_trigger" "this" {
  for_each = var.triggers

  project         = var.project_id
  location        = var.region
  name            = each.value.name
  description     = each.value.description
  service_account = each.value.service_account
  disabled        = !var.enabled
  substitutions   = each.value.substitutions

  repository_event_config {
    repository = var.repository_id

    push {
      branch = each.value.branch
      tag    = each.value.tag
    }
  }

  build {
    timeout = var.build_timeout

    # Builds run as a user-managed account, which requires Cloud Logging-only logs.
    options {
      logging = "CLOUD_LOGGING_ONLY"
    }

    dynamic "step" {
      for_each = each.value.steps
      content {
        id         = step.value.id
        name       = step.value.name
        entrypoint = step.value.entrypoint
        args       = step.value.args
        env        = step.value.env
        wait_for   = step.value.wait_for
        timeout    = step.value.timeout

        dynamic "volumes" {
          for_each = step.value.volumes
          content {
            name = volumes.value.name
            path = volumes.value.path
          }
        }
      }
    }
  }
}
