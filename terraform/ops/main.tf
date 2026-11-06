data "terraform_remote_state" "bootstrap" {
  backend = "gcs"

  config = {
    bucket = var.state_bucket
    prefix = "bootstrap"
  }
}

locals {
  ops_project_id     = data.terraform_remote_state.bootstrap.outputs.ops_project_id
  ops_project_number = data.terraform_remote_state.bootstrap.outputs.project_numbers["ops"]
  environments       = toset(["dev", "prod"])

  # The GitHub OIDC issuer is shared by every GitHub user, so trust is pinned to numeric IDs that cannot be reused.
  repository_condition = join(" && ", [
    "assertion.repository_id == '${var.github_repository_id}'",
    "assertion.repository_owner_id == '${var.github_owner_id}'",
    "assertion.event_name == 'push'",
  ])

  workflows = "${var.github_owner}/${var.github_repo}/.github/workflows"

  # These refs and workflow paths are the contract with EP-05's deploy-dev.yml and promote-prod.yml.
  environment_conditions = {
    dev  = "assertion.ref == 'refs/heads/main' && assertion.workflow_ref == '${local.workflows}/deploy-dev.yml@refs/heads/main'"
    prod = "assertion.ref.matches('^refs/tags/v[0-9]+[.][0-9]+[.][0-9]+$') && assertion.workflow_ref == '${local.workflows}/promote-prod.yml@' + assertion.ref"
  }

  registry_roles = {
    dev  = "roles/artifactregistry.writer"
    prod = "roles/artifactregistry.reader"
  }
}

provider "google" {
  project               = local.ops_project_id
  region                = var.region
  billing_project       = local.ops_project_id
  user_project_override = true
}

provider "google-beta" {
  project               = local.ops_project_id
  region                = var.region
  billing_project       = local.ops_project_id
  user_project_override = true
}

# Bootstrap already enables iam and iamcredentials here; ops manages only the APIs it adds.
resource "google_project_service" "ops" {
  for_each = toset([
    "artifactregistry.googleapis.com",
    "sts.googleapis.com",
  ])

  project            = local.ops_project_id
  service            = each.key
  disable_on_destroy = false
}

resource "google_artifact_registry_repository" "chidock" {
  project       = local.ops_project_id
  location      = var.region
  repository_id = "chidock"
  description   = "ChiDock container images"
  format        = "DOCKER"

  labels = {
    app = "chidock"
  }

  # Promotion fails if a tested commit's images were cleaned up; EP-05 rebuilds through dev before retrying.
  cleanup_policy_dry_run = false

  cleanup_policies {
    id     = "keep-recent"
    action = "KEEP"

    most_recent_versions {
      keep_count = 30
    }
  }

  cleanup_policies {
    id     = "delete-old"
    action = "DELETE"

    condition {
      tag_state  = "ANY"
      older_than = "2592000s"
    }
  }

  depends_on = [google_project_service.ops["artifactregistry.googleapis.com"]]
}

resource "google_service_account" "deployer" {
  for_each = local.environments

  project      = local.ops_project_id
  account_id   = "gha-deploy-${each.key}"
  display_name = "GitHub Actions ${each.key} deployer"
}

resource "google_artifact_registry_repository_iam_member" "deployer" {
  for_each = local.registry_roles

  project    = google_artifact_registry_repository.chidock.project
  location   = google_artifact_registry_repository.chidock.location
  repository = google_artifact_registry_repository.chidock.name
  role       = each.value
  member     = "serviceAccount:${google_service_account.deployer[each.key].email}"
}

# App Check token minting signs remotely as the deployer itself.
resource "google_service_account_iam_member" "deployer_self_token_creator" {
  for_each = local.environments

  service_account_id = google_service_account.deployer[each.key].name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:${google_service_account.deployer[each.key].email}"
}

# Separate pools keep one environment's provider from impersonating the other environment's deployer.
resource "google_iam_workload_identity_pool" "github" {
  for_each = local.environments

  project                   = local.ops_project_id
  workload_identity_pool_id = "github-${each.key}"
  display_name              = "GitHub ${each.key}"
  description               = "GitHub Actions deployments to ${each.key}"

  depends_on = [google_project_service.ops["sts.googleapis.com"]]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  for_each = local.environments

  project                            = local.ops_project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.github[each.key].workload_identity_pool_id
  workload_identity_pool_provider_id = "github"
  display_name                       = "GitHub Actions"
  attribute_condition                = "${local.repository_condition} && ${local.environment_conditions[each.key]}"

  attribute_mapping = {
    "google.subject"                = "assertion.sub"
    "attribute.repository_id"       = "assertion.repository_id"
    "attribute.repository_owner_id" = "assertion.repository_owner_id"
  }

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account_iam_member" "deployer_workload_identity" {
  for_each = local.environments

  service_account_id = google_service_account.deployer[each.key].name
  role               = "roles/iam.workloadIdentityUser"
  # Referencing the matching provider waits for its trust condition before the binding exists.
  member = "principalSet://iam.googleapis.com/projects/${local.ops_project_number}/locations/global/workloadIdentityPools/${google_iam_workload_identity_pool_provider.github[each.key].workload_identity_pool_id}/attribute.repository_id/${var.github_repository_id}"
}
