provider "google" {
  region = var.region
}

provider "google-beta" {
  region = var.region
}

locals {
  project_apis = {
    "dev/serviceusage.googleapis.com"          = { env = "dev", api = "serviceusage.googleapis.com" }
    "dev/cloudresourcemanager.googleapis.com"  = { env = "dev", api = "cloudresourcemanager.googleapis.com" }
    "dev/cloudbilling.googleapis.com"          = { env = "dev", api = "cloudbilling.googleapis.com" }
    "dev/iam.googleapis.com"                   = { env = "dev", api = "iam.googleapis.com" }
    "dev/iamcredentials.googleapis.com"        = { env = "dev", api = "iamcredentials.googleapis.com" }
    "ops/serviceusage.googleapis.com"          = { env = "ops", api = "serviceusage.googleapis.com" }
    "ops/cloudresourcemanager.googleapis.com"  = { env = "ops", api = "cloudresourcemanager.googleapis.com" }
    "ops/cloudbilling.googleapis.com"          = { env = "ops", api = "cloudbilling.googleapis.com" }
    "ops/iam.googleapis.com"                   = { env = "ops", api = "iam.googleapis.com" }
    "ops/iamcredentials.googleapis.com"        = { env = "ops", api = "iamcredentials.googleapis.com" }
    "ops/storage.googleapis.com"               = { env = "ops", api = "storage.googleapis.com" }
    "ops/billingbudgets.googleapis.com"        = { env = "ops", api = "billingbudgets.googleapis.com" }
    "prod/serviceusage.googleapis.com"         = { env = "prod", api = "serviceusage.googleapis.com" }
    "prod/cloudresourcemanager.googleapis.com" = { env = "prod", api = "cloudresourcemanager.googleapis.com" }
    "prod/cloudbilling.googleapis.com"         = { env = "prod", api = "cloudbilling.googleapis.com" }
    "prod/iam.googleapis.com"                  = { env = "prod", api = "iam.googleapis.com" }
    "prod/iamcredentials.googleapis.com"       = { env = "prod", api = "iamcredentials.googleapis.com" }
  }
}

resource "random_id" "suffix" {
  byte_length = 2
}

resource "google_project" "this" {
  for_each = toset(var.environments)

  project_id      = "${var.project_prefix}-${each.key}-${random_id.suffix.hex}"
  name            = "ChiDock ${title(each.key)}"
  billing_account = var.billing_account_id
  deletion_policy = "PREVENT"

  labels = {
    app = "chidock"
    env = each.key
  }
}

resource "google_project_service" "this" {
  for_each = local.project_apis

  project            = google_project.this[each.value.env].project_id
  service            = each.value.api
  disable_on_destroy = false
}

resource "google_storage_bucket" "tfstate" {
  name                        = "chidock-tfstate-${random_id.suffix.hex}"
  project                     = google_project.this["ops"].project_id
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  labels = {
    app = "chidock"
  }

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      num_newer_versions = 20
      with_state         = "ARCHIVED"
    }

    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.this["ops/storage.googleapis.com"]]
}
