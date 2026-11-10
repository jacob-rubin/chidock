resource "google_storage_bucket" "this" {
  project                     = var.project_id
  name                        = var.name
  location                    = var.location
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = var.versioning
  }
}

resource "google_storage_bucket_object" "this" {
  for_each = var.objects

  bucket       = google_storage_bucket.this.name
  name         = each.key
  content      = each.value.content
  content_type = each.value.content_type
}

resource "google_storage_bucket_iam_member" "this" {
  for_each = var.members

  bucket = google_storage_bucket.this.name
  role   = each.value.role
  member = each.value.member
}
