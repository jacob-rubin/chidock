resource "google_secret_manager_secret" "this" {
  project   = var.project_id
  secret_id = var.secret_id
  labels    = var.labels

  replication {
    auto {}
  }
}

# A content fingerprint replaces the version only when the file's bytes change, not its path.
resource "terraform_data" "payload" {
  triggers_replace = filesha256(var.payload_file)
}

resource "google_secret_manager_secret_version" "this" {
  secret          = google_secret_manager_secret.this.id
  secret_data_wo  = sensitive(file(var.payload_file))
  deletion_policy = "ABANDON"

  lifecycle {
    create_before_destroy = true
    replace_triggered_by  = [terraform_data.payload]
  }
}

resource "google_secret_manager_secret_iam_member" "accessor" {
  for_each = var.accessors

  project   = var.project_id
  secret_id = google_secret_manager_secret.this.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = each.value
}
