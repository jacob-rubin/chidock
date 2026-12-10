output "pool_name" {
  description = "Pool resource name, for principalSet members."
  value       = google_iam_workload_identity_pool.this.name
}

output "provider_name" {
  description = "Provider resource name, for the workload_identity_provider input of google-github-actions/auth."
  value       = google_iam_workload_identity_pool_provider.this.name
}
