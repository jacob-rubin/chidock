resource "google_cloud_run_v2_service" "api" {
  project             = var.project_id
  name                = "chidock-api"
  location            = var.region
  ingress             = "INGRESS_TRAFFIC_ALL"
  deletion_protection = var.env == "prod"
  labels              = { app = "chidock", env = var.env }

  template {
    service_account                  = google_service_account.runtime["api"].email
    max_instance_request_concurrency = 80
    timeout                          = "30s"

    scaling {
      min_instance_count = 0
      max_instance_count = var.api_max_instances
    }

    containers {
      image = var.api_placeholder_image

      ports {
        container_port = 8080
      }

      resources {
        limits            = { cpu = "1", memory = "512Mi" }
        cpu_idle          = true
        startup_cpu_boost = true
      }

      dynamic "env" {
        for_each = {
          GCP_PROJECT_ID        = var.project_id
          APP_CHECK_ENFORCED    = "true"
          SNAPSHOT_STORE        = "firestore"
          MAPS_PROVIDER         = var.maps_provider
          APPLE_MAPS_TEAM_ID    = var.apple_maps_team_id
          APPLE_MAPS_KEY_ID     = var.apple_maps_key_id
          APPLE_MAPS_KEY_SECRET = "${google_secret_manager_secret.apple_maps_private_key.id}/versions/latest"
        }
        content {
          name  = env.key
          value = env.value
        }
      }

      startup_probe {
        http_get {
          path = "/healthz"
          port = 8080
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].containers[0].image, client, client_version]
  }

  depends_on = [
    google_project_service.environment["run.googleapis.com"],
    google_project_iam_member.environment,
    google_secret_manager_secret_iam_member.api,
    google_artifact_registry_repository_iam_member.cloud_run,
    google_firebase_apple_app.ios,
  ]
}

resource "google_cloud_run_v2_service_iam_member" "public" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_service.api.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

resource "google_cloud_run_v2_job" "refresh" {
  project             = var.project_id
  name                = "station-refresh"
  location            = var.region
  deletion_protection = var.env == "prod"
  labels              = { app = "chidock", env = var.env }

  template {
    task_count  = 1
    parallelism = 1

    template {
      service_account = google_service_account.runtime["refresh"].email
      timeout         = "50s"
      max_retries     = 1

      containers {
        image = var.job_placeholder_image

        resources {
          limits = { cpu = "1", memory = "512Mi" }
        }

        env {
          name  = "GCP_PROJECT_ID"
          value = var.project_id
        }
        env {
          name  = "SNAPSHOT_WRITER"
          value = "firestore"
        }
      }
    }
  }

  lifecycle {
    ignore_changes = [template[0].template[0].containers[0].image, client, client_version]
  }

  depends_on = [
    google_project_service.environment["run.googleapis.com"],
    google_project_iam_member.environment,
    google_artifact_registry_repository_iam_member.cloud_run,
    google_firestore_database.default,
  ]
}

resource "google_cloud_run_v2_job_iam_member" "scheduler" {
  project  = var.project_id
  location = var.region
  name     = google_cloud_run_v2_job.refresh.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${google_service_account.runtime["scheduler"].email}"
}
