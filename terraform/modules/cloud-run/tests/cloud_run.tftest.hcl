mock_provider "google" {}

variables {
  project_id          = "chidock-dev-abcd"
  region              = "us-central1"
  labels              = { app = "chidock", env = "dev" }
  deletion_protection = false
  api = {
    service_account = "chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
    min_instances   = 0
    max_instances   = 2
    image           = "us-docker.pkg.dev/cloudrun/container/hello"
    env             = { GCP_PROJECT_ID = "chidock-dev-abcd", APP_CHECK_ENFORCED = "true" }
  }
  refresh = {
    service_account = "chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
    image           = "us-docker.pkg.dev/cloudrun/container/hello"
    env             = { DATABASE_INSTANCE = "project:region:instance", DATABASE_USER = "refresh@project.iam" }
  }
  refresh_invoker = "serviceAccount:chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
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
        one(one(one(google_cloud_run_v2_service.api.template).containers).startup_probe).period_seconds == 240 &&
        one(one(one(google_cloud_run_v2_service.api.template).containers).startup_probe).timeout_seconds == 240 &&
        one(one(one(google_cloud_run_v2_service.api.template).containers).startup_probe).failure_threshold == 1 &&
        one(one(one(one(google_cloud_run_v2_service.api.template).containers).startup_probe).tcp_socket).port == 8080 &&
        one(one(one(google_cloud_run_v2_service.api.template).containers).resources).limits == tomap({ cpu = "1", memory = "512Mi" }) &&
        one(one(one(google_cloud_run_v2_service.api.template).containers).resources).cpu_idle &&
      one(one(one(google_cloud_run_v2_service.api.template).containers).resources).startup_cpu_boost, false)
    )
    error_message = "Image, default TCP startup probe, port, CPU and memory, idle CPU, and startup boost must match the runtime contract."
  }
  assert {
    condition     = output.api.env == var.api.env && output.api.service_account == var.api.service_account && output.api.min_instances == 0 && output.api.max_instances == 2
    error_message = "The API environment and scaling must match the configured values."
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
      google_cloud_run_v2_service.refresh.project == "chidock-dev-abcd" &&
      google_cloud_run_v2_service.refresh.name == "chidock-refresh" &&
      google_cloud_run_v2_service.refresh.location == "us-central1" &&
      google_cloud_run_v2_service.refresh.ingress == "INGRESS_TRAFFIC_INTERNAL_ONLY" &&
      google_cloud_run_v2_service.refresh.deletion_protection == false &&
      google_cloud_run_v2_service.refresh.labels == tomap({ app = "chidock", env = "dev" })
    )
    error_message = "The refresh service is the internal-only regional chidock-refresh service."
  }
  assert {
    condition = (
      try(one(google_cloud_run_v2_service.refresh.template).service_account == var.refresh.service_account &&
        one(google_cloud_run_v2_service.refresh.template).timeout == "50s" &&
        one(google_cloud_run_v2_service.refresh.template).max_instance_request_concurrency == 1 &&
        one(one(google_cloud_run_v2_service.refresh.template).scaling).min_instance_count == 0 &&
      one(one(google_cloud_run_v2_service.refresh.template).scaling).max_instance_count == 1, false)
    )
    error_message = "One instance serves one request at a time, scales from zero to one, and times out at 50s."
  }
  assert {
    condition = (
      try(one(one(google_cloud_run_v2_service.refresh.template).containers).image == "us-docker.pkg.dev/cloudrun/container/hello" &&
        one(one(one(google_cloud_run_v2_service.refresh.template).containers).ports).container_port == 8080 &&
        one(one(one(google_cloud_run_v2_service.refresh.template).containers).resources).limits == tomap({ cpu = "1", memory = "512Mi" }) &&
        one(one(one(google_cloud_run_v2_service.refresh.template).containers).resources).cpu_idle &&
      one(one(one(google_cloud_run_v2_service.refresh.template).containers).resources).startup_cpu_boost, false)
    )
    error_message = "The placeholder image, port, CPU, memory, idle CPU, and startup boost must match the service contract."
  }
  assert {
    condition = (
      try(tomap({ for item in one(one(google_cloud_run_v2_service.refresh.template).containers).env : item.name => item.value }) == tomap(var.refresh.env), false)
    )
    error_message = "The refresh environment must be exactly the configured map."
  }
  assert {
    condition = (
      google_cloud_run_v2_service_iam_member.refresh_invoker.name == google_cloud_run_v2_service.refresh.name &&
      google_cloud_run_v2_service_iam_member.refresh_invoker.role == "roles/run.invoker" &&
      google_cloud_run_v2_service_iam_member.refresh_invoker.member == var.refresh_invoker &&
      output.refresh_name == "chidock-refresh" &&
      output.refresh_url == google_cloud_run_v2_service.refresh.uri &&
      output.invokers == { api = "allUsers", refresh = var.refresh_invoker }
    )
    error_message = "Only the configured invoker may call the refresh service, and outputs name that service and its URL."
  }
}

run "protects_production" {
  variables {
    deletion_protection = true
    api = {
      service_account = "chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
      min_instances   = 1
      max_instances   = 2
      image           = "us-docker.pkg.dev/cloudrun/container/hello"
      env             = { GCP_PROJECT_ID = "chidock-dev-abcd", APP_CHECK_ENFORCED = "true" }
    }
  }
  assert {
    condition     = google_cloud_run_v2_service.api.deletion_protection && google_cloud_run_v2_service.refresh.deletion_protection
    error_message = "Protection applies to both services."
  }
  assert {
    condition     = one(one(google_cloud_run_v2_service.api.template).scaling).min_instance_count == 1 && output.api.min_instances == 1
    error_message = "Production API keeps one warm instance."
  }
}
