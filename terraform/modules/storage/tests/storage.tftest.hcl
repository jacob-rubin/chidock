mock_provider "google" {}

variables {
  project_id = "chidock-ops-abcd"
  name       = "chidock-deploy-config-chidock-ops-abcd"
  location   = "us-central1"
  versioning = true
  objects = {
    "skaffold.yaml" = { content = "apiVersion: skaffold/v4beta13\n", content_type = "text/yaml" }
  }
  members = {
    reader = { role = "roles/storage.objectViewer", member = "serviceAccount:reader@example.com" }
  }
}

run "creates_a_private_bucket_with_objects_and_members" {
  assert {
    condition = (
      google_storage_bucket.this.project == "chidock-ops-abcd" &&
      google_storage_bucket.this.force_destroy == false &&
      output.settings == { location = "us-central1", uniform_bucket_level_access = true, public_access_prevention = "enforced", versioning = true }
    )
    error_message = "Buckets are private, uniform-access, protected from forced deletion, and versioned on request."
  }
  assert {
    condition = (
      google_storage_bucket_object.this["skaffold.yaml"].content == "apiVersion: skaffold/v4beta13\n" &&
      google_storage_bucket_object.this["skaffold.yaml"].bucket == "chidock-deploy-config-chidock-ops-abcd" &&
      output.objects == tomap({ "skaffold.yaml" = "text/yaml" })
    )
    error_message = "Each object is published with its content and type."
  }
  assert {
    condition = (
      google_storage_bucket_iam_member.this["reader"].bucket == "chidock-deploy-config-chidock-ops-abcd" &&
      output.members == tomap({ reader = { role = "roles/storage.objectViewer", member = "serviceAccount:reader@example.com" } })
    )
    error_message = "Members are granted on this bucket only."
  }
}

run "defaults_to_unversioned_and_empty" {
  variables {
    versioning = false
    objects    = {}
    members    = {}
  }
  assert {
    condition     = output.settings.versioning == false && length(output.objects) == 0 && length(output.members) == 0
    error_message = "Versioning, objects, and members are opt-in."
  }
}
