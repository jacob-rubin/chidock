mock_provider "google" {}

variables {
  project_id    = "chidock-dev-abcd"
  region        = "us-central1"
  labels        = { app = "chidock", env = "dev" }
  writer_member = "serviceAccount:chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
}

run "creates_the_history_dataset_and_table" {
  assert {
    condition = (
      google_bigquery_dataset.history.project == "chidock-dev-abcd" &&
      google_bigquery_dataset.history.dataset_id == "chidock" &&
      google_bigquery_dataset.history.location == "us-central1" &&
      google_bigquery_dataset.history.labels == tomap({ app = "chidock", env = "dev" })
    )
    error_message = "The chidock dataset lives in the environment project and region."
  }
  assert {
    condition = (
      google_bigquery_table.history.table_id == "history" &&
      google_bigquery_table.history.deletion_protection == false &&
      try(one(google_bigquery_table.history.time_partitioning).type == "MONTH" &&
      one(google_bigquery_table.history.time_partitioning).field == "fetched_at", false) &&
      google_bigquery_table.history.clustering == null
    )
    error_message = "The history table is partitioned by month on fetched_at, unclustered, and unprotected."
  }
  assert {
    condition = jsondecode(google_bigquery_table.history.schema) == [
      { name = "station_id", type = "STRING", mode = "REQUIRED" },
      { name = "fetched_at", type = "TIMESTAMP", mode = "REQUIRED" },
      { name = "bikes", type = "INT64", mode = "REQUIRED" },
      { name = "ebikes", type = "INT64", mode = "REQUIRED" },
      { name = "docks", type = "INT64", mode = "REQUIRED" },
      { name = "is_renting", type = "BOOL", mode = "REQUIRED" },
      { name = "is_returning", type = "BOOL", mode = "REQUIRED" },
      { name = "name", type = "STRING", mode = "NULLABLE" },
    ]
    error_message = "The table has the seven required history columns, then a nullable station name."
  }
  assert {
    condition = (
      google_bigquery_dataset_iam_member.writer.dataset_id == "chidock" &&
      google_bigquery_dataset_iam_member.writer.role == "roles/bigquery.dataEditor" &&
      google_bigquery_dataset_iam_member.writer.member == var.writer_member
    )
    error_message = "Only the writer member may insert into the dataset."
  }
  assert {
    condition     = output.table_ref == "chidock.history"
    error_message = "The table reference is dataset.table for HISTORY_TABLE."
  }
}
