mock_provider "google" {}
mock_provider "google-beta" {}

variables {
  project_id    = "chidock-dev-abcd"
  env           = "dev"
  ios_bundle_id = "com.jacobrubin.chidock"
  apple_team_id = "ABCDE12345"
}

run "registers_the_project_and_ios_app" {
  assert {
    condition = (
      google_firebase_project.this.project == "chidock-dev-abcd" &&
      google_firebase_apple_app.ios.project == "chidock-dev-abcd" &&
      google_firebase_apple_app.ios.display_name == "ChiDock iOS (dev)" &&
      google_firebase_apple_app.ios.bundle_id == "com.jacobrubin.chidock" &&
      google_firebase_apple_app.ios.team_id == "ABCDE12345" &&
      google_firebase_app_check_app_attest_config.ios.project == "chidock-dev-abcd" &&
      google_firebase_app_check_app_attest_config.ios.app_id == google_firebase_apple_app.ios.app_id &&
      google_firebase_app_check_app_attest_config.ios.token_ttl == "3600s" &&
      output.ios_app_id == google_firebase_apple_app.ios.app_id
    )
    error_message = "Register the project with Firebase, create the iOS app with Team ID, and configure App Attest."
  }
}

run "rejects_invalid_apple_team_id" {
  command = plan
  variables {
    apple_team_id = "short"
  }
  expect_failures = [var.apple_team_id]
}
