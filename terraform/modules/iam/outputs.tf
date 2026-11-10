output "project_members" {
  description = "Project memberships by key."
  value = tomap({ for key, grant in google_project_iam_member.this : key => {
    project = grant.project
    role    = grant.role
    member  = grant.member
  } })
}

output "service_account_members" {
  description = "Service-account memberships by key."
  value = tomap({ for key, grant in google_service_account_iam_member.this : key => {
    service_account_id = grant.service_account_id
    role               = grant.role
    member             = grant.member
  } })
}

output "repository_members" {
  description = "Repository memberships by key."
  value = tomap({ for key, grant in google_artifact_registry_repository_iam_member.this : key => {
    project    = grant.project
    location   = grant.location
    repository = grant.repository
    role       = grant.role
    member     = grant.member
  } })
}
