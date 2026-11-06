resource "google_firestore_database" "default" {
  project                 = var.project_id
  name                    = "(default)"
  location_id             = var.region
  type                    = "FIRESTORE_NATIVE"
  delete_protection_state = var.firestore_delete_protection ? "DELETE_PROTECTION_ENABLED" : "DELETE_PROTECTION_DISABLED"
  deletion_policy         = var.firestore_delete_protection ? "ABANDON" : "DELETE"

  depends_on = [google_project_service.environment["firestore.googleapis.com"]]
}

resource "google_firestore_field" "snapshot_expiry" {
  project    = var.project_id
  database   = google_firestore_database.default.name
  collection = "snapshots"
  field      = "expireAt"

  ttl_config {}
}

resource "google_firestore_field" "station_arrays" {
  for_each = toset(["stations", "snapshots"])

  project    = var.project_id
  database   = google_firestore_database.default.name
  collection = each.key
  field      = "stations"

  index_config {}
}
