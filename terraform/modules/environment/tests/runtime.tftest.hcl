mock_provider "google" {}

mock_provider "google" {
  alias = "ops"
}
mock_provider "google-beta" {}

variables {
  env                             = "dev"
  project_id                      = "chidock-dev-abcd"
  project_number                  = "111111111111"
  ops_project_id                  = "chidock-ops-abcd"
  artifact_registry_repository_id = "chidock"
  artifact_registry_location      = "us-central1"
  deployer_service_account_email  = "gha-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
  billing_account_id              = "000000-000000-000000"
  alert_email                     = "alerts@example.com"
  appcheck_smoke_owner_email      = "owner@example.com"
  api_max_instances               = 2
  firestore_delete_protection     = false
  apple_maps_private_key_file     = "../../envs/tests/fixtures/apple-maps-key.txt"
}
override_resource {
  target = google_service_account.runtime["api"]
  values = {
    email = "chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.runtime["refresh"]
  values = {
    email = "chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-refresh@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.runtime["scheduler"]
  values = {
    email = "chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/chidock-scheduler@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}
override_resource {
  target = google_service_account.appcheck_smoke
  values = {
    email = "appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
    name  = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
  }
}

run "api_runtime_contract" {
  state_key = "api"
  assert {
    condition = (
      google_cloud_run_v2_service.api.project == var.project_id &&
      google_cloud_run_v2_service.api.name == "chidock-api" &&
      google_cloud_run_v2_service.api.location == var.region &&
      google_cloud_run_v2_service.api.ingress == "INGRESS_TRAFFIC_ALL" &&
      google_cloud_run_v2_service.api.deletion_protection == false
    )
    error_message = "The dev API must be the public-ingress regional chidock-api service."
  }
  assert {
    condition = (
      try(one(google_cloud_run_v2_service.api.template).service_account == google_service_account.runtime["api"].email &&
        one(google_cloud_run_v2_service.api.template).timeout == "30s" &&
        one(google_cloud_run_v2_service.api.template).max_instance_request_concurrency == 80 &&
        one(one(google_cloud_run_v2_service.api.template).scaling).min_instance_count == 0 &&
      one(one(google_cloud_run_v2_service.api.template).scaling).max_instance_count == 2, false)
    )
    error_message = "API must use its own identity and scale from zero to two with the specified concurrency and timeout."
  }
  assert {
    condition = (
      try(one(one(google_cloud_run_v2_service.api.template).containers).image == "us-docker.pkg.dev/cloudrun/container/hello" &&
        one(one(one(google_cloud_run_v2_service.api.template).containers).ports).container_port == 8080 &&
        one(one(one(one(google_cloud_run_v2_service.api.template).containers).startup_probe).http_get).path == "/healthz" &&
        one(one(one(google_cloud_run_v2_service.api.template).containers).resources).limits == tomap({ cpu = "1", memory = "512Mi" }) &&
        one(one(one(google_cloud_run_v2_service.api.template).containers).resources).cpu_idle &&
      one(one(one(google_cloud_run_v2_service.api.template).containers).resources).startup_cpu_boost, false)
    )
    error_message = "API placeholder, health probe, port, CPU/memory, idle CPU and startup boost must match the runtime contract."
  }
  assert {
    condition     = tomap({ for item in one(one(google_cloud_run_v2_service.api.template).containers).env : item.name => item.value }) == tomap({ GCP_PROJECT_ID = var.project_id, APP_CHECK_ENFORCED = "true", SNAPSHOT_STORE = "firestore", MAPS_PROVIDER = "fake", APPLE_MAPS_TEAM_ID = "", APPLE_MAPS_KEY_ID = "", APPLE_MAPS_KEY_SECRET = google_secret_manager_secret_version.apple_maps_private_key.name })
    error_message = "API must enforce App Check and select Firestore/fake maps with only a secret reference."
  }
  assert {
    condition = (
      google_cloud_run_v2_service_iam_member.public.project == var.project_id &&
      google_cloud_run_v2_service_iam_member.public.location == var.region &&
      google_cloud_run_v2_service_iam_member.public.name == google_cloud_run_v2_service.api.name &&
      google_cloud_run_v2_service_iam_member.public.member == "allUsers" &&
      google_cloud_run_v2_service_iam_member.public.role == "roles/run.invoker"
    )
    error_message = "Public invocation must be scoped to the API service."
  }
}
run "refresh_runtime_contract" {
  state_key = "refresh"
  assert {
    condition = (
      google_cloud_run_v2_job.refresh.project == var.project_id &&
      google_cloud_run_v2_job.refresh.name == "station-refresh" &&
      google_cloud_run_v2_job.refresh.location == var.region &&
      google_cloud_run_v2_job.refresh.deletion_protection == false
    )
    error_message = "Create the regional station-refresh job with dev deletion allowed."
  }
  assert {
    condition = (
      try(one(google_cloud_run_v2_job.refresh.template).task_count == 1 &&
        one(google_cloud_run_v2_job.refresh.template).parallelism == 1 &&
        one(one(google_cloud_run_v2_job.refresh.template).template).service_account == google_service_account.runtime["refresh"].email &&
        one(one(google_cloud_run_v2_job.refresh.template).template).timeout == "50s" &&
      one(one(google_cloud_run_v2_job.refresh.template).template).max_retries == 1, false)
    )
    error_message = "One refresh task must use its own identity, a 50s timeout, and one retry."
  }
  assert {
    condition = (
      try(one(one(one(google_cloud_run_v2_job.refresh.template).template).containers).image == "us-docker.pkg.dev/cloudrun/container/job:latest" &&
        one(one(one(one(google_cloud_run_v2_job.refresh.template).template).containers).resources).limits == tomap({ cpu = "1", memory = "512Mi" }) &&
      tomap({ for item in one(one(one(google_cloud_run_v2_job.refresh.template).template).containers).env : item.name => item.value }) == tomap({ GCP_PROJECT_ID = var.project_id, SNAPSHOT_WRITER = "firestore" }), false)
    )
    error_message = "Refresh must use the job placeholder, specified resources, and Firestore writer."
  }
}
run "scheduler_is_paused_and_authenticated" {
  state_key = "scheduler"
  assert {
    condition = (
      google_cloud_scheduler_job.refresh.project == var.project_id &&
      google_cloud_scheduler_job.refresh.name == "station-refresh-every-minute" &&
      google_cloud_scheduler_job.refresh.region == var.region &&
      google_cloud_scheduler_job.refresh.schedule == "*/1 * * * *" &&
      google_cloud_scheduler_job.refresh.time_zone == "America/Chicago" &&
      google_cloud_scheduler_job.refresh.paused == true &&
      google_cloud_scheduler_job.refresh.attempt_deadline == "30s" &&
      try(one(google_cloud_scheduler_job.refresh.retry_config).retry_count, -1) == 0
    )
    error_message = "The minute schedule must start paused, with a 30s deadline and no retries."
  }
  assert {
    condition = (
      try(one(google_cloud_scheduler_job.refresh.http_target).http_method == "POST" &&
        one(google_cloud_scheduler_job.refresh.http_target).uri == "https://run.googleapis.com/v2/projects/${var.project_id}/locations/${var.region}/jobs/station-refresh:run" &&
        one(one(google_cloud_scheduler_job.refresh.http_target).oauth_token).service_account_email == google_service_account.runtime["scheduler"].email &&
      one(one(google_cloud_scheduler_job.refresh.http_target).oauth_token).scope == "https://www.googleapis.com/auth/cloud-platform", false)
    )
    error_message = "Scheduler must POST to Run's job API using its own OAuth identity."
  }
  assert {
    condition = (
      google_cloud_run_v2_job_iam_member.scheduler.project == var.project_id &&
      google_cloud_run_v2_job_iam_member.scheduler.location == var.region &&
      google_cloud_run_v2_job_iam_member.scheduler.name == google_cloud_run_v2_job.refresh.name &&
      google_cloud_run_v2_job_iam_member.scheduler.role == "roles/run.invoker" &&
      google_cloud_run_v2_job_iam_member.scheduler.member == "serviceAccount:${google_service_account.runtime["scheduler"].email}"
    )
    error_message = "Scheduler invocation must be restricted to the refresh job."
  }
}
run "registers_firebase_and_forwards_outputs" {
  state_key = "firebase_outputs"
  assert {
    condition = (
      google_firebase_project.this.project == var.project_id &&
      google_firebase_apple_app.ios.project == var.project_id &&
      google_firebase_apple_app.ios.display_name == "ChiDock iOS (dev)" &&
      google_firebase_apple_app.ios.bundle_id == "com.jacobrubin.chidock"
    )
    error_message = "Register the environment project with Firebase and create the iOS app."
  }
  assert {
    condition = (
      output.api_url == google_cloud_run_v2_service.api.uri &&
      output.firebase_ios_app_id == google_firebase_apple_app.ios.app_id &&
      output.project_id == var.project_id &&
      output.api_service_account == google_service_account.runtime["api"].email &&
      output.refresh_service_account == google_service_account.runtime["refresh"].email &&
      output.scheduler_job_name == google_cloud_scheduler_job.refresh.name &&
      output.apple_maps_secret_id == google_secret_manager_secret.apple_maps_private_key.id
    )
    error_message = "Expose all seven environment outputs for rollout and Actions configuration."
  }
}
run "production_and_apple_overrides" {
  state_key = "prod_overrides"
  variables {
    env                         = "prod"
    api_max_instances           = 5
    firestore_delete_protection = true
    refresh_schedule_enabled    = true
    maps_provider               = "apple"
    apple_maps_team_id          = "TEAM123456"
    apple_maps_key_id           = "KEY1234567"
    ios_bundle_id               = "com.example.custom"
    api_placeholder_image       = "us-docker.pkg.dev/cloudrun/container/hello:custom"
    job_placeholder_image       = "us-docker.pkg.dev/cloudrun/container/job:custom"
  }
  assert {
    condition = (
      google_cloud_run_v2_service.api.deletion_protection == true &&
      google_cloud_run_v2_job.refresh.deletion_protection == true &&
      try(one(one(google_cloud_run_v2_service.api.template).scaling).max_instance_count, -1) == 5 &&
      google_cloud_scheduler_job.refresh.paused == false
    )
    error_message = "Prod must protect Cloud Run, allow five API instances, and honor explicit schedule activation."
  }
  assert {
    condition = (
      try(tomap({ for item in one(one(google_cloud_run_v2_service.api.template).containers).env : item.name => item.value if contains(["MAPS_PROVIDER", "APPLE_MAPS_TEAM_ID", "APPLE_MAPS_KEY_ID", "APP_CHECK_ENFORCED"], item.name) }) == tomap({ MAPS_PROVIDER = "apple", APPLE_MAPS_TEAM_ID = "TEAM123456", APPLE_MAPS_KEY_ID = "KEY1234567", APP_CHECK_ENFORCED = "true" }) &&
        google_firebase_apple_app.ios.bundle_id == "com.example.custom" &&
        google_firebase_apple_app.ios.display_name == "ChiDock iOS (prod)" &&
        one(one(google_cloud_run_v2_service.api.template).containers).image == var.api_placeholder_image &&
      one(one(one(google_cloud_run_v2_job.refresh.template).template).containers).image == var.job_placeholder_image, false)
    )
    error_message = "Honor maps, bundle, and placeholder overrides while keeping App Check enforced."
  }
}
override_resource {
  target = google_monitoring_notification_channel.email
  values = {
    name = "projects/chidock-dev-abcd/notificationChannels/1234567890"
  }
}
