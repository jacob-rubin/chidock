locals {
  ops_project_id = "chidock-ops-ef32"
}

module "apis" {
  source = "../modules/apis"

  project_id = local.ops_project_id
  services = [
    "artifactregistry.googleapis.com",
    "sts.googleapis.com",
  ]
}

module "artifact_registry" {
  source = "../modules/artifact-registry"

  project_id    = local.ops_project_id
  location      = var.region
  repository_id = "chidock"
  description   = "ChiDock container images"
  labels        = { app = "chidock" }

  depends_on = [module.apis]
}
