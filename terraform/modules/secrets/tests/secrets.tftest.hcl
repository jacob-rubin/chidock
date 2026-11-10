mock_provider "google" {
  mock_resource "google_secret_manager_secret_version" {
    defaults = {
      name    = "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/1"
      version = "1"
    }
  }
}

variables {
  project_id   = "chidock-dev-abcd"
  secret_id    = "apple-maps-private-key"
  labels       = { app = "chidock", env = "dev" }
  payload_file = "../../tests/fixtures/apple-maps-key.txt"
  accessors    = { api = "serviceAccount:chidock-api@chidock-dev-abcd.iam.gserviceaccount.com" }
}

run "uploads_and_scopes_the_secret" {
  state_key = "rotation"
  assert {
    condition = (
      google_secret_manager_secret.this.project == "chidock-dev-abcd" &&
      google_secret_manager_secret.this.secret_id == "apple-maps-private-key" &&
      length(one(google_secret_manager_secret.this.replication).auto) == 1 &&
      google_secret_manager_secret.this.labels == tomap({ app = "chidock", env = "dev" })
    )
    error_message = "Create the automatically replicated secret in the project."
  }
  assert {
    condition = (
      google_secret_manager_secret_version.this.secret == google_secret_manager_secret.this.id &&
      google_secret_manager_secret_version.this.deletion_policy == "ABANDON" &&
      google_secret_manager_secret_version.this.secret_data == null &&
      terraform_data.payload.triggers_replace == filesha256(var.payload_file) &&
      output.version_name == "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/1"
    )
    error_message = "Upload through the write-only argument, keep old versions, and track contents by fingerprint."
  }
  assert {
    condition = (
      length(google_secret_manager_secret_iam_member.accessor) == 1 &&
      google_secret_manager_secret_iam_member.accessor["api"].secret_id == "apple-maps-private-key" &&
      google_secret_manager_secret_iam_member.accessor["api"].role == "roles/secretmanager.secretAccessor" &&
      google_secret_manager_secret_iam_member.accessor["api"].member == "serviceAccount:chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
    )
    error_message = "Only the listed accessor may read this one secret."
  }
}

run "same_key_at_another_path" {
  state_key = "rotation"
  variables {
    payload_file = "../../tests/fixtures/apple-maps-same-key.txt"
  }
}

run "rotates_to_a_new_version" {
  state_key = "rotation"
  variables {
    payload_file = "../../tests/fixtures/apple-maps-replacement-key.txt"
  }
  override_resource {
    target = google_secret_manager_secret_version.this
    values = {
      name    = "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/2"
      version = "2"
    }
  }
  assert {
    condition     = output.version_name == "projects/chidock-dev-abcd/secrets/apple-maps-private-key/versions/2"
    error_message = "Changed contents must create and expose the replacement version."
  }
}
