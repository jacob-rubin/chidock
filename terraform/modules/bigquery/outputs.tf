output "table_ref" {
  description = "History table as dataset.table, for HISTORY_TABLE."
  value       = "${google_bigquery_dataset.history.dataset_id}.${google_bigquery_table.history.table_id}"
}
