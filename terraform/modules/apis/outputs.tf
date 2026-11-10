output "services" {
  description = "Enabled service name to project."
  value       = tomap({ for service, api in google_project_service.this : service => api.project })
}
