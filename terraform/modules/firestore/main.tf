resource "google_firestore_database" "default" {
  project                 = var.project_id
  name                    = "(default)"
  location_id             = var.region
  type                    = "FIRESTORE_NATIVE"
  delete_protection_state = var.delete_protection ? "DELETE_PROTECTION_ENABLED" : "DELETE_PROTECTION_DISABLED"
  deletion_policy         = var.delete_protection ? "ABANDON" : "DELETE"
}

# Snapshot history expires after a day.
resource "google_firestore_field" "snapshot_expiry" {
  project    = var.project_id
  database   = google_firestore_database.default.name
  collection = "snapshots"
  field      = "expireAt"

  ttl_config {}
}

# Station arrays are large and never queried, so indexing them only costs writes.
resource "google_firestore_field" "station_arrays" {
  for_each = toset(["stations", "snapshots"])

  project    = var.project_id
  database   = google_firestore_database.default.name
  collection = each.key
  field      = "stations"

  index_config {}
}
