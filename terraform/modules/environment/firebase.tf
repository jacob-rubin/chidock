resource "google_firebase_project" "this" {
  provider = google-beta
  project  = var.project_id

  depends_on = [google_project_service.environment["firebase.googleapis.com"]]
}

resource "google_firebase_apple_app" "ios" {
  provider     = google-beta
  project      = google_firebase_project.this.project
  display_name = "ChiDock iOS (${var.env})"
  bundle_id    = var.ios_bundle_id
}
