resource "google_secret_manager_secret" "apple_maps_private_key" {
  project   = var.project_id
  secret_id = "apple-maps-private-key"

  replication {
    auto {}
  }

  labels = { app = "chidock", env = var.env }

  depends_on = [google_project_service.environment["secretmanager.googleapis.com"]]
}

resource "terraform_data" "apple_maps_private_key" {
  triggers_replace = filesha256(var.apple_maps_private_key_file)
}

resource "google_secret_manager_secret_version" "apple_maps_private_key" {
  secret          = google_secret_manager_secret.apple_maps_private_key.id
  secret_data_wo  = sensitive(file(var.apple_maps_private_key_file))
  deletion_policy = "ABANDON"

  lifecycle {
    create_before_destroy = true
    replace_triggered_by  = [terraform_data.apple_maps_private_key]
  }
}

resource "google_secret_manager_secret_iam_member" "api" {
  project   = var.project_id
  secret_id = google_secret_manager_secret.apple_maps_private_key.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.runtime["api"].email}"
}
