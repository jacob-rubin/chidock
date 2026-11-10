terraform {
  required_version = ">= 1.11"

  backend "gcs" {
    bucket = "chidock-tfstate-ef32"
    prefix = "ops"
  }

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 7.0"
    }
    google-beta = {
      source  = "hashicorp/google-beta"
      version = "~> 7.0"
    }
  }
}

# Every ops resource bills its API quota to ops itself.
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
