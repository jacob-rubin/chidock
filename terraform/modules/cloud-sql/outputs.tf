output "connection_name" {
  description = "Cloud SQL instance connection name."
  value       = google_sql_database_instance.this.connection_name
}

output "instance_name" {
  description = "Cloud SQL instance name."
  value       = google_sql_database_instance.this.name
}

output "database_name" {
  description = "Application database name."
  value       = google_sql_database.this.name
}

output "iam_user_names" {
  description = "IAM database user names by runtime key."
  value       = { for key, user in google_sql_user.iam : key => user.name }
}
