mock_provider "google" {}

mock_provider "google-beta" {}

variables {
  billing_account_id = "000000-000000-000000"
}

run "creates_suffixed_projects_without_a_parent" {
  state_key = "creates_suffixed_projects_without_a_parent"

  assert {
    condition     = sort(keys(google_project.this)) == sort(["dev", "ops", "prod"])
    error_message = "Expected one project per environment."
  }

  assert {
    condition     = length(random_id.suffix.hex) == 4
    error_message = "The project suffix must be 4 hex characters."
  }

  assert {
    condition     = alltrue([for env, project in google_project.this : project.project_id == "chidock-${env}-${random_id.suffix.hex}"])
    error_message = "Project IDs must be chidock-<env>-<suffix>."
  }

  assert {
    condition     = google_project.this["ops"].name == "ChiDock Ops" && google_project.this["prod"].name == "ChiDock Prod"
    error_message = "Project names must be ChiDock <Env>."
  }

  assert {
    condition     = alltrue([for project in google_project.this : project.org_id == null && project.folder_id == null])
    error_message = "Projects must have no organization or folder parent."
  }

  assert {
    condition     = alltrue([for project in google_project.this : project.billing_account == "000000-000000-000000"])
    error_message = "Every project must be linked to the billing account."
  }

  assert {
    condition     = alltrue([for project in google_project.this : project.deletion_policy == "PREVENT"])
    error_message = "Projects must use deletion_policy PREVENT."
  }

  assert {
    condition     = alltrue([for env, project in google_project.this : try(project.labels.app, null) == "chidock" && try(project.labels.env, null) == env])
    error_message = "Projects must carry app and env labels."
  }
}

run "enables_base_apis_everywhere_and_state_apis_on_ops" {
  state_key = "enables_base_apis_everywhere_and_state_apis_on_ops"

  assert {
    condition = sort(keys(google_project_service.this)) == sort([
      "dev/cloudbilling.googleapis.com",
      "dev/cloudresourcemanager.googleapis.com",
      "dev/iam.googleapis.com",
      "dev/iamcredentials.googleapis.com",
      "dev/serviceusage.googleapis.com",
      "ops/billingbudgets.googleapis.com",
      "ops/cloudbilling.googleapis.com",
      "ops/cloudresourcemanager.googleapis.com",
      "ops/iam.googleapis.com",
      "ops/iamcredentials.googleapis.com",
      "ops/serviceusage.googleapis.com",
      "ops/storage.googleapis.com",
      "prod/cloudbilling.googleapis.com",
      "prod/cloudresourcemanager.googleapis.com",
      "prod/iam.googleapis.com",
      "prod/iamcredentials.googleapis.com",
      "prod/serviceusage.googleapis.com",
    ])
    error_message = "Unexpected set of project APIs."
  }

  assert {
    condition     = alltrue([for key, api in google_project_service.this : api.project == google_project.this[split("/", key)[0]].project_id && api.service == split("/", key)[1]])
    error_message = "Each API must be enabled on the project named in its key."
  }

  assert {
    condition     = alltrue([for api in google_project_service.this : api.disable_on_destroy == false])
    error_message = "APIs must not be disabled on destroy."
  }
}

run "creates_a_versioned_private_state_bucket_in_ops" {
  state_key = "creates_a_versioned_private_state_bucket_in_ops"

  assert {
    condition     = google_storage_bucket.tfstate.name == "chidock-tfstate-${random_id.suffix.hex}"
    error_message = "The state bucket must be chidock-tfstate-<suffix>."
  }

  assert {
    condition     = google_storage_bucket.tfstate.project == google_project.this["ops"].project_id && google_storage_bucket.tfstate.location == "US-CENTRAL1"
    error_message = "The state bucket must live in the ops project in US-CENTRAL1."
  }

  assert {
    condition     = google_storage_bucket.tfstate.uniform_bucket_level_access == true && google_storage_bucket.tfstate.public_access_prevention == "enforced"
    error_message = "The state bucket must use uniform access and enforce public access prevention."
  }

  assert {
    condition     = google_storage_bucket.tfstate.force_destroy == false && google_storage_bucket.tfstate.versioning[0].enabled == true
    error_message = "The state bucket must be versioned and not force-destroyable."
  }

  assert {
    condition = (
      length(google_storage_bucket.tfstate.lifecycle_rule) == 1 &&
      one(google_storage_bucket.tfstate.lifecycle_rule[0].action).type == "Delete" &&
      one(google_storage_bucket.tfstate.lifecycle_rule[0].condition).num_newer_versions == 20 &&
      one(google_storage_bucket.tfstate.lifecycle_rule[0].condition).with_state == "ARCHIVED"
    )
    error_message = "Noncurrent state versions beyond 20 newer versions must be deleted."
  }
}

run "exposes_outputs_for_later_roots" {
  state_key = "exposes_outputs_for_later_roots"

  assert {
    condition     = output.suffix == random_id.suffix.hex && output.region == "us-central1"
    error_message = "suffix and region outputs are wrong."
  }

  assert {
    condition     = alltrue([for env in ["dev", "ops", "prod"] : output.project_ids[env] == google_project.this[env].project_id && output.project_numbers[env] == google_project.this[env].number])
    error_message = "project_ids and project_numbers must map each environment to its project."
  }

  assert {
    condition     = output.ops_project_id == google_project.this["ops"].project_id && output.state_bucket == google_storage_bucket.tfstate.name
    error_message = "ops_project_id and state_bucket outputs are wrong."
  }
}

run "requires_an_ops_environment" {
  state_key = "requires_an_ops_environment"

  command = plan

  variables {
    environments = ["dev", "prod"]
  }

  expect_failures = [var.environments]
}
