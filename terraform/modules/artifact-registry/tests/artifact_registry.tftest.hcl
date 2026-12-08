mock_provider "google" {}

variables {
  project_id    = "chidock-ops-abcd"
  location      = "us-central1"
  repository_id = "chidock"
  description   = "ChiDock container images"
  labels        = { app = "chidock" }
}

run "creates_the_registry_with_cleanup_policies" {
  assert {
    condition = (
      google_artifact_registry_repository.this.project == "chidock-ops-abcd" &&
      google_artifact_registry_repository.this.location == "us-central1" &&
      google_artifact_registry_repository.this.repository_id == "chidock" &&
      google_artifact_registry_repository.this.format == "DOCKER"
    )
    error_message = "The registry is the DOCKER repository in the given project and region."
  }
  assert {
    condition     = google_artifact_registry_repository.this.cleanup_policy_dry_run == false && length(google_artifact_registry_repository.this.cleanup_policies) == 3
    error_message = "Exactly three cleanup policies are enforced."
  }
  assert {
    condition = (
      try({ for policy in google_artifact_registry_repository.this.cleanup_policies : policy.id => policy }["delete-untagged"].action, null) == "DELETE" &&
      try(one({ for policy in google_artifact_registry_repository.this.cleanup_policies : policy.id => policy }["delete-untagged"].condition).tag_state, null) == "UNTAGGED" &&
      try(one({ for policy in google_artifact_registry_repository.this.cleanup_policies : policy.id => policy }["delete-untagged"].condition).older_than, null) == "1209600s"
    )
    error_message = "delete-untagged deletes untagged versions older than 14 days."
  }
  assert {
    condition     = try({ for policy in google_artifact_registry_repository.this.cleanup_policies : policy.id => policy }["keep-recent"].action, null) == "KEEP" && try(one({ for policy in google_artifact_registry_repository.this.cleanup_policies : policy.id => policy }["keep-recent"].most_recent_versions).keep_count, null) == 20
    error_message = "keep-recent keeps the 20 most recent versions of each image."
  }
  assert {
    condition = (
      try({ for policy in google_artifact_registry_repository.this.cleanup_policies : policy.id => policy }["delete-old"].action, null) == "DELETE" &&
      try(one({ for policy in google_artifact_registry_repository.this.cleanup_policies : policy.id => policy }["delete-old"].condition).tag_state, null) == "TAGGED" &&
      try(one({ for policy in google_artifact_registry_repository.this.cleanup_policies : policy.id => policy }["delete-old"].condition).older_than, null) == "2592000s"
    )
    error_message = "delete-old deletes tagged versions older than 30 days."
  }
  assert {
    condition     = output.image_prefix == "us-central1-docker.pkg.dev/chidock-ops-abcd/chidock"
    error_message = "image_prefix is the registry path builds push to."
  }
}
