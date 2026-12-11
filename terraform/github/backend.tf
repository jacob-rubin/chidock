terraform {
  required_version = ">= 1.11"

  backend "gcs" {
    bucket = "chidock-tfstate-ef32"
    prefix = "github"
  }

  required_providers {
    github = {
      source  = "integrations/github"
      version = "~> 6.13.0"
    }
  }
}

provider "github" {
  owner = "jacob-rubin"
}
