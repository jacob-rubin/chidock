# Grants on projects, service accounts, and repositories owned elsewhere. Resources that a module
# creates itself, such as a secret or a bucket, carry their own IAM in that module.
resource "google_project_iam_member" "this" {
  for_each = var.project_members

  project = each.value.project
  role    = each.value.role
  member  = each.value.member
}

resource "google_service_account_iam_member" "this" {
  for_each = var.service_account_members

  service_account_id = each.value.service_account_id
  role               = each.value.role
  member             = each.value.member
}

resource "google_artifact_registry_repository_iam_member" "this" {
  for_each = var.repository_members

  project    = each.value.project
  location   = each.value.location
  repository = each.value.repository
  role       = each.value.role
  member     = each.value.member
}
