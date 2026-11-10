output "repository_id" {
  description = "Linked repository resource ID that triggers watch."
  value       = google_cloudbuildv2_repository.this.id
}

output "connection" {
  description = "Connection settings."
  value = {
    name                       = google_cloudbuildv2_connection.this.name
    location                   = google_cloudbuildv2_connection.this.location
    app_installation_id        = one(google_cloudbuildv2_connection.this.github_config).app_installation_id
    oauth_token_secret_version = one(one(google_cloudbuildv2_connection.this.github_config).authorizer_credential).oauth_token_secret_version
  }
}

output "repository" {
  description = "Linked repository settings."
  value = {
    name              = google_cloudbuildv2_repository.this.name
    parent_connection = google_cloudbuildv2_repository.this.parent_connection
    remote_uri        = google_cloudbuildv2_repository.this.remote_uri
  }
}
