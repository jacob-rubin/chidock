# APIs stay enabled when removed from configuration, so other resources never lose them.
resource "google_project_service" "this" {
  for_each = var.services

  project            = var.project_id
  service            = each.key
  disable_on_destroy = false
}
