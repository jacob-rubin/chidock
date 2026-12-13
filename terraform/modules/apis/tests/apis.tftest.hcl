mock_provider "google" {}

variables {
  project_id = "chidock-dev-abcd"
  services   = ["run.googleapis.com", "sqladmin.googleapis.com"]
}

run "enables_each_service_without_disabling_on_destroy" {
  assert {
    condition = (
      toset(keys(google_project_service.this)) == toset(["run.googleapis.com", "sqladmin.googleapis.com"]) &&
      alltrue([for api in google_project_service.this : api.project == "chidock-dev-abcd" && api.disable_on_destroy == false])
    )
    error_message = "Enable exactly the requested services in the project and keep them on destroy."
  }
}
