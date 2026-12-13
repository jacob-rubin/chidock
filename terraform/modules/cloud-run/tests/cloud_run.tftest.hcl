mock_provider "google" {}

variables {
  project_id          = "chidock-dev-abcd"
  region              = "us-central1"
  labels              = { app = "chidock", env = "dev" }
  deletion_protection = false
  api = {
    service_account = "chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
    max_instances   = 2
    image           = "us-docker.pkg.dev/cloudrun/container/hello"
    env             = { GCP_PROJECT_ID = "chidock-dev-abcd", APP_CHECK_ENFORCED = "true" }
  }
  refresh_job = {
    service_account = "chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
    image           = "us-docker.pkg.dev/cloudrun/container/job:latest"
    env             = { DATABASE_INSTANCE = "project:region:instance", DATABASE_USER = "refresh@project.iam" }
  }
  refresh_job_invoker = "serviceAccount:chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
}

run "api_runtime_contract" {
  assert {
    condition = (
      google_cloud_run_v2_service.api.project == "chidock-dev-abcd" &&
      google_cloud_run_v2_service.api.name == "chidock-api" &&
      google_cloud_run_v2_service.api.location == "us-central1" &&
      google_cloud_run_v2_service.api.ingress == "INGRESS_TRAFFIC_ALL" &&
      google_cloud_run_v2_service.api.deletion_protection == false &&
      google_cloud_run_v2_service.api.labels == tomap({ app = "chidock", env = "dev" })
    )
    error_message = "The API must be the public-ingress regional chidock-api service."
  }
  assert {
    condition = (
      try(one(google_cloud_run_v2_service.api.template).service_account == var.api.service_account &&
        one(google_cloud_run_v2_service.api.template).timeout == "30s" &&
        one(google_cloud_run_v2_service.api.template).max_instance_request_concurrency == 80 &&
        one(one(google_cloud_run_v2_service.api.template).scaling).min_instance_count == 0 &&
      one(one(google_cloud_run_v2_service.api.template).scaling).max_instance_count == 2, false)
    )
    error_message = "The API uses its own identity and scales from zero to the maximum with fixed concurrency and timeout."
  }
  assert {
    condition = (
      try(one(one(google_cloud_run_v2_service.api.template).containers).image == var.api.image &&
        one(one(one(google_cloud_run_v2_service.api.template).containers).ports).container_port == 8080 &&
        one(one(one(one(google_cloud_run_v2_service.api.template).containers).startup_probe).http_get).path == "/healthz" &&
        one(one(one(google_cloud_run_v2_service.api.template).containers).resources).limits == tomap({ cpu = "1", memory = "512Mi" }) &&
        one(one(one(google_cloud_run_v2_service.api.template).containers).resources).cpu_idle &&
      one(one(one(google_cloud_run_v2_service.api.template).containers).resources).startup_cpu_boost, false)
    )
    error_message = "Image, health probe, port, CPU and memory, idle CPU, and startup boost must match the runtime contract."
  }
  assert {
    condition     = output.api.env == var.api.env && output.api.service_account == var.api.service_account && output.api.max_instances == 2
    error_message = "The API environment must be exactly the configured map."
  }
  assert {
    condition = (
      google_cloud_run_v2_service_iam_member.public.name == google_cloud_run_v2_service.api.name &&
      google_cloud_run_v2_service_iam_member.public.member == "allUsers" &&
      google_cloud_run_v2_service_iam_member.public.role == "roles/run.invoker"
    )
    error_message = "Public invocation must be scoped to the API service."
  }
}

run "refresh_runtime_contract" {
  assert {
    condition = (
      google_cloud_run_v2_job.refresh.name == "station-refresh" &&
      google_cloud_run_v2_job.refresh.location == "us-central1" &&
      google_cloud_run_v2_job.refresh.deletion_protection == false &&
      try(one(google_cloud_run_v2_job.refresh.template).task_count == 1 &&
        one(google_cloud_run_v2_job.refresh.template).parallelism == 1 &&
        one(one(google_cloud_run_v2_job.refresh.template).template).service_account == var.refresh_job.service_account &&
        one(one(google_cloud_run_v2_job.refresh.template).template).timeout == "50s" &&
      one(one(google_cloud_run_v2_job.refresh.template).template).max_retries == 1, false)
    )
    error_message = "One refresh task uses its own identity, a 50s timeout, and one retry."
  }
  assert {
    condition = (
      try(one(one(one(google_cloud_run_v2_job.refresh.template).template).containers).image == var.refresh_job.image &&
        one(one(one(one(google_cloud_run_v2_job.refresh.template).template).containers).resources).limits == tomap({ cpu = "1", memory = "512Mi" }) &&
      tomap({ for item in one(one(one(google_cloud_run_v2_job.refresh.template).template).containers).env : item.name => item.value }) == tomap(var.refresh_job.env), false)
    )
    error_message = "The job uses the configured image, resources, and environment."
  }
  assert {
    condition = (
      google_cloud_run_v2_job_iam_member.scheduler.name == google_cloud_run_v2_job.refresh.name &&
      google_cloud_run_v2_job_iam_member.scheduler.role == "roles/run.invoker" &&
      google_cloud_run_v2_job_iam_member.scheduler.member == var.refresh_job_invoker
    )
    error_message = "Only the configured invoker may run the refresh job."
  }
}

run "protects_production" {
  variables {
    deletion_protection = true
  }
  assert {
    condition     = google_cloud_run_v2_service.api.deletion_protection && google_cloud_run_v2_job.refresh.deletion_protection
    error_message = "Protection applies to both the service and the job."
  }
}
