mock_provider "google" {}

variables {
  project_id        = "chidock-dev-abcd"
  region            = "us-central1"
  delete_protection = false
}

run "retention_and_indexes" {
  assert {
    condition = (
      google_firestore_database.default.project == "chidock-dev-abcd" &&
      google_firestore_database.default.name == "(default)" &&
      google_firestore_database.default.location_id == "us-central1" &&
      google_firestore_database.default.type == "FIRESTORE_NATIVE" &&
      google_firestore_database.default.delete_protection_state == "DELETE_PROTECTION_DISABLED" &&
      google_firestore_database.default.deletion_policy == "DELETE"
    )
    error_message = "Unprotected Firestore is the regional native default database with deletion permitted."
  }
  assert {
    condition = (
      google_firestore_field.snapshot_expiry.collection == "snapshots" &&
      google_firestore_field.snapshot_expiry.field == "expireAt" &&
      google_firestore_field.snapshot_expiry.database == "(default)" &&
      length(google_firestore_field.snapshot_expiry.ttl_config) == 1
    )
    error_message = "Snapshot expiry enables TTL on snapshots.expireAt."
  }
  assert {
    condition = (
      toset(keys(google_firestore_field.station_arrays)) == toset(["stations", "snapshots"]) &&
      alltrue([for field in google_firestore_field.station_arrays : field.database == "(default)" &&
        field.field == "stations" &&
        length(field.index_config) == 1 &&
      try(length(one(field.index_config).indexes), -1) == 0])
    )
    error_message = "Disable indexing on both large station arrays."
  }
}

run "protects_the_database" {
  variables {
    delete_protection = true
  }
  assert {
    condition = (
      google_firestore_database.default.delete_protection_state == "DELETE_PROTECTION_ENABLED" &&
      google_firestore_database.default.deletion_policy == "ABANDON"
    )
    error_message = "Protected Firestore enables deletion protection and abandons rather than deletes."
  }
}
