provider "google" {
  region = var.region
}

provider "google-beta" {
  region = var.region
}

locals {
  base_apis = [
    "serviceusage.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "cloudbilling.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
  ]

  # The state bucket and billing budgets are managed from the ops project only.
  ops_only_apis = [
    "storage.googleapis.com",
    "billingbudgets.googleapis.com",
  ]

  project_apis = merge(
    { for pair in setproduct(var.environments, local.base_apis) : "${pair[0]}/${pair[1]}" => { env = pair[0], api = pair[1] } },
    { for api in local.ops_only_apis : "ops/${api}" => { env = "ops", api = api } },
  )
}

resource "random_id" "suffix" {
  byte_length = 2
}

# The owner's personal account has no organization, so projects have no parent.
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
