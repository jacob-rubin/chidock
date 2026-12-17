resource "google_firebase_project" "this" {
  provider = google-beta
  project  = var.project_id
}

resource "google_firebase_apple_app" "ios" {
  provider     = google-beta
  project      = google_firebase_project.this.project
  display_name = "ChiDock iOS (${var.env})"
  bundle_id    = var.ios_bundle_id
  team_id      = var.apple_team_id
}

resource "google_firebase_app_check_app_attest_config" "ios" {
  provider  = google-beta
  project   = google_firebase_project.this.project
  app_id    = google_firebase_apple_app.ios.app_id
  token_ttl = "3600s"
}
