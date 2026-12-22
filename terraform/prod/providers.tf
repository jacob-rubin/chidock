provider "google" {
  project               = local.project_id
  region                = local.region
  user_project_override = true
  billing_project       = local.project_id
}

provider "google" {
  alias                 = "ops"
  project               = local.ops_project_id
  region                = local.region
  user_project_override = true
  billing_project       = local.ops_project_id
}

provider "google-beta" {
  project               = local.project_id
  region                = local.region
  user_project_override = true
  billing_project       = local.project_id
}
