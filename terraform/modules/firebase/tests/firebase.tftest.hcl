mock_provider "google" {}
mock_provider "google-beta" {}

variables {
  project_id    = "chidock-dev-abcd"
  env           = "dev"
  ios_bundle_id = "com.jacobrubin.chidock"
}

run "registers_the_project_and_ios_app" {
  assert {
    condition = (
      google_firebase_project.this.project == "chidock-dev-abcd" &&
      google_firebase_apple_app.ios.project == "chidock-dev-abcd" &&
      google_firebase_apple_app.ios.display_name == "ChiDock iOS (dev)" &&
      google_firebase_apple_app.ios.bundle_id == "com.jacobrubin.chidock" &&
      output.ios_app_id == google_firebase_apple_app.ios.app_id
    )
    error_message = "Register the project with Firebase and create the iOS app."
  }
}
