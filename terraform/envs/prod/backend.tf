terraform {
  backend "gcs" {
    bucket = "chidock-tfstate-ef32"
    prefix = "envs/prod"
  }
}
