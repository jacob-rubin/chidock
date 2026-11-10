# The caller grants Cloud Build's service agent access to the token secret before this module runs.
resource "google_cloudbuildv2_connection" "this" {
  project  = var.project_id
  location = var.region
  name     = var.connection_name

  github_config {
    app_installation_id = var.app_installation_id

    authorizer_credential {
      oauth_token_secret_version = var.oauth_token_secret_version
    }
  }
}

resource "google_cloudbuildv2_repository" "this" {
  project           = var.project_id
  location          = var.region
  name              = var.repository_name
  parent_connection = google_cloudbuildv2_connection.this.name
  remote_uri        = var.remote_uri
}
