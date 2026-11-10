mock_provider "google" {}

variables {
  project_id = "chidock-dev-abcd"
  accounts = {
    api     = { account_id = "chidock-api", display_name = "ChiDock api (dev)" }
    refresh = { account_id = "chidock-refresh", display_name = "ChiDock refresh (dev)" }
  }
}

run "creates_each_account_in_the_project" {
  assert {
    condition = (
      toset(keys(google_service_account.this)) == toset(["api", "refresh"]) &&
      google_service_account.this["api"].account_id == "chidock-api" &&
      google_service_account.this["refresh"].display_name == "ChiDock refresh (dev)" &&
      alltrue([for account in google_service_account.this : account.project == "chidock-dev-abcd"])
    )
    error_message = "Create one account per key with its ID and display name."
  }
  assert {
    condition     = output.account_ids == tomap({ api = "chidock-api", refresh = "chidock-refresh" }) && length(output.emails) == 2
    error_message = "Expose every account by key."
  }
}
