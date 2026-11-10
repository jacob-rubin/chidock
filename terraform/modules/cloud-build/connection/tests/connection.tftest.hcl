mock_provider "google" {}

override_resource {
  target = google_cloudbuildv2_repository.this
  values = {
    id = "projects/chidock-ops-abcd/locations/us-central1/connections/chidock-github/repositories/chidock"
  }
}

variables {
  project_id                 = "chidock-ops-abcd"
  region                     = "us-central1"
  connection_name            = "chidock-github"
  app_installation_id        = 12345678
  oauth_token_secret_version = "projects/chidock-ops-abcd/secrets/chidock-github-github-oauthtoken-1a2b3c/versions/1"
  repository_name            = "chidock"
  remote_uri                 = "https://github.com/jacob-rubin/chidock.git"
}

run "connects_one_repository_through_the_github_app" {
  assert {
    condition = (
      google_cloudbuildv2_connection.this.project == "chidock-ops-abcd" &&
      output.connection == {
        name                       = "chidock-github"
        location                   = "us-central1"
        app_installation_id        = 12345678
        oauth_token_secret_version = "projects/chidock-ops-abcd/secrets/chidock-github-github-oauthtoken-1a2b3c/versions/1"
      }
    )
    error_message = "The connection uses the GitHub App installation and its OAuth secret version."
  }
  assert {
    condition = (
      google_cloudbuildv2_repository.this.project == "chidock-ops-abcd" &&
      google_cloudbuildv2_repository.this.location == "us-central1" &&
      output.repository == { name = "chidock", parent_connection = "chidock-github", remote_uri = "https://github.com/jacob-rubin/chidock.git" } &&
      output.repository_id == "projects/chidock-ops-abcd/locations/us-central1/connections/chidock-github/repositories/chidock"
    )
    error_message = "Only the one repository is linked to the connection."
  }
}
