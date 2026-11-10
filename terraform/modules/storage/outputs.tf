output "name" {
  description = "Bucket name."
  value       = google_storage_bucket.this.name
}

output "settings" {
  description = "Bucket location and protections."
  value = {
    location                    = google_storage_bucket.this.location
    uniform_bucket_level_access = google_storage_bucket.this.uniform_bucket_level_access
    public_access_prevention    = google_storage_bucket.this.public_access_prevention
    versioning                  = one(google_storage_bucket.this.versioning).enabled
  }
}

output "objects" {
  description = "Published object content types, by object name."
  value       = tomap({ for name, object in google_storage_bucket_object.this : name => object.content_type })
}

output "members" {
  description = "Bucket IAM memberships by key."
  value       = tomap({ for key, grant in google_storage_bucket_iam_member.this : key => { role = grant.role, member = grant.member } })
}
