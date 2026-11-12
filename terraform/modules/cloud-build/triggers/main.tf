resource "google_cloudbuild_trigger" "this" {
  for_each = var.triggers

  project         = var.project_id
  location        = var.region
  name            = each.value.name
  description     = each.value.description
  service_account = each.value.service_account
  disabled        = false
  substitutions   = each.value.substitutions
  filename        = each.value.filename

  repository_event_config {
    repository = var.repository_id

    push {
      branch = each.value.branch
      tag    = each.value.tag
    }
  }
}
