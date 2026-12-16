resource "google_bigquery_dataset" "history" {
  project    = var.project_id
  dataset_id = "chidock"
  location   = var.region
  labels     = var.labels
}

resource "google_bigquery_table" "history" {
  project             = var.project_id
  dataset_id          = google_bigquery_dataset.history.dataset_id
  table_id            = "history"
  deletion_protection = false
  labels              = var.labels

  time_partitioning {
    type  = "MONTH"
    field = "fetched_at"
  }

  schema = jsonencode([
    { name = "station_id", type = "STRING", mode = "REQUIRED" },
    { name = "fetched_at", type = "TIMESTAMP", mode = "REQUIRED" },
    { name = "bikes", type = "INT64", mode = "REQUIRED" },
    { name = "ebikes", type = "INT64", mode = "REQUIRED" },
    { name = "docks", type = "INT64", mode = "REQUIRED" },
    { name = "is_renting", type = "BOOL", mode = "REQUIRED" },
    { name = "is_returning", type = "BOOL", mode = "REQUIRED" },
    { name = "name", type = "STRING", mode = "NULLABLE" },
  ])
}

resource "google_bigquery_dataset_iam_member" "writer" {
  project    = var.project_id
  dataset_id = google_bigquery_dataset.history.dataset_id
  role       = "roles/bigquery.dataEditor"
  member     = var.writer_member
}
