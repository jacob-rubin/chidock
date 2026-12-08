# Delivery: the pipeline, release configuration, buckets, and triggers ops defines for both environments.
mock_provider "google" {
  mock_resource "google_secret_manager_secret_version" {
    defaults = {
      name    = "projects/352437610726/secrets/cloud-build-github-token/versions/1"
      version = "1"
    }
  }
}

mock_provider "google-beta" {}

override_resource {
  target = module.cloud_build_accounts.google_service_account.this["release"]
  values = {
    email = "cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com"
    id    = "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.cloud_build_accounts.google_service_account.this["promote"]
  values = {
    email = "cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com"
    id    = "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.cloud_deploy_accounts.google_service_account.this["dev"]
  values = {
    email = "clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com"
    id    = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.cloud_deploy_accounts.google_service_account.this["prod"]
  values = {
    email = "clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
    id    = "projects/chidock-ops-ef32/serviceAccounts/clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}

override_resource {
  target = module.github_connection.google_cloudbuildv2_repository.this
  values = {
    id = "projects/chidock-ops-ef32/locations/us-central1/connections/chidock-github/repositories/chidock"
  }
}
override_resource {
  target = module.github_deployers.google_service_account.this["dev"]
  values = {
    email = "github-deploy-dev@chidock-ops-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-ef32/serviceAccounts/github-deploy-dev@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}
override_resource {
  target = module.github_deployers.google_service_account.this["prod"]
  values = {
    email = "github-deploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
    name  = "projects/chidock-ops-ef32/serviceAccounts/github-deploy-prod@chidock-ops-ef32.iam.gserviceaccount.com"
  }
}

variables {
  github_app_installation_id = 12345678
  github_token_file          = "../tests/fixtures/github-token.txt"
  github_repository_id       = 111111111
  github_owner_id            = 222222222
}

run "pipeline_runs_dev_then_prod_with_hook_and_verify" {
  assert {
    condition = (
      module.cloud_deploy_pipeline.pipeline_name == "chidock" &&
      module.cloud_deploy_pipeline.stages == [
        { target_id = "chidock-dev", verify = true, predeploy = tolist(["update-refresh-job"]) },
        { target_id = "chidock-prod", verify = true, predeploy = tolist(["update-refresh-job"]) },
      ]
    )
    error_message = "chidock promotes dev before prod; every stage updates the refresh job first and verifies afterwards."
  }
  assert {
    condition = module.cloud_deploy_pipeline.releasers == tomap({
      release = "roles/clouddeploy.releaser serviceAccount:cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com"
      promote = "roles/clouddeploy.releaser serviceAccount:cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com"
    })
    error_message = "Only the two build accounts may release on this pipeline."
  }
}

run "hands_target_names_and_rules_to_the_environments" {
  command = plan
  assert {
    condition = (
      output.cloud_deploy_target_names == { dev = "chidock-dev", prod = "chidock-prod" } &&
      output.cloud_deploy_artifact_storage == "gs://chidock-deploy-artifacts-chidock-ops-ef32"
    )
    error_message = "Each environment creates the target its pipeline stage names and stores job artifacts in the ops bucket."
  }
}

run "scopes_source_and_artifact_buckets" {
  assert {
    condition = alltrue([for settings in [module.source_bucket.settings, module.artifact_bucket.settings] : (
      settings.location == "us-central1" && settings.uniform_bucket_level_access && settings.public_access_prevention == "enforced"
    )]) && module.source_bucket.name == "chidock-deploy-source-chidock-ops-ef32"
    error_message = "Source and artifact buckets are private and uniform-access."
  }
  assert {
    condition = module.source_bucket.members == tomap({
      release_bucket_read = { role = "roles/storage.legacyBucketReader", member = "serviceAccount:cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com" }
      release_upload      = { role = "roles/storage.objectCreator", member = "serviceAccount:cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com" }
      dev_render          = { role = "roles/storage.objectViewer", member = "serviceAccount:clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com" }
      prod_render         = { role = "roles/storage.objectViewer", member = "serviceAccount:clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com" }
    })
    error_message = "Release uploads source, both render accounts read it, and the promote account has no access."
  }
  assert {
    condition = module.artifact_bucket.members == tomap({
      dev_jobs  = { role = "roles/storage.objectUser", member = "serviceAccount:clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com" }
      prod_jobs = { role = "roles/storage.objectUser", member = "serviceAccount:clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com" }
    })
    error_message = "Only the execution accounts use the artifact bucket."
  }
}

run "manifest_matches_the_terraform_runtime" {
  command = plan
  assert {
    condition = (
      yamldecode(output.api_service_manifest).metadata.name == "chidock-api" &&
      yamldecode(output.api_service_manifest).metadata.annotations["run.googleapis.com/ingress"] == "all" &&
      yamldecode(output.api_service_manifest).spec.template.metadata.annotations == {
        "autoscaling.knative.dev/minScale"     = "0"
        "autoscaling.knative.dev/maxScale"     = "1"
        "run.googleapis.com/cpu-throttling"    = "true"
        "run.googleapis.com/startup-cpu-boost" = "true"
      } &&
      yamldecode(output.api_service_manifest).spec.template.spec.containerConcurrency == 80 &&
      yamldecode(output.api_service_manifest).spec.template.spec.timeoutSeconds == 30
    )
    error_message = "Service name, ingress, scaling, CPU, concurrency, and timeout must match the Terraform runtime."
  }
  assert {
    condition = (
      length(yamldecode(output.api_service_manifest).spec.template.spec.containers) == 1 &&
      yamldecode(output.api_service_manifest).spec.template.spec.containers[0].image == "api" &&
      yamldecode(output.api_service_manifest).spec.template.spec.containers[0].ports[0].containerPort == 8080 &&
      yamldecode(output.api_service_manifest).spec.template.spec.containers[0].resources.limits == { cpu = "1", memory = "512Mi" } &&
      yamldecode(output.api_service_manifest).spec.template.spec.containers[0].startupProbe.httpGet == { path = "/healthz", port = 8080 } &&
      [for item in yamldecode(output.api_service_manifest).spec.template.spec.containers[0].env : item.name] == ["GCP_PROJECT_ID", "APP_CHECK_ENFORCED", "SNAPSHOT_STORE", "MAPS_PROVIDER", "APPLE_MAPS_TEAM_ID", "APPLE_MAPS_KEY_ID", "APPLE_MAPS_KEY_SECRET"]
    )
    error_message = "The one container must be the api image on 8080 with the Terraform limits, probe, and environment."
  }
  assert {
    condition = toset([for match in regexall("# from-param: \\$\\{([A-Z_]+)\\}", output.api_service_manifest) : match[0]]) == toset(
      ["ENV", "API_MAX_INSTANCES", "API_SERVICE_ACCOUNT", "GCP_PROJECT_ID", "MAPS_PROVIDER", "APPLE_MAPS_TEAM_ID", "APPLE_MAPS_KEY_ID", "APPLE_MAPS_KEY_SECRET"]
    )
    error_message = "Every runtime value that differs by environment comes from a deploy parameter."
  }
}

run "skaffold_defines_verify_and_the_refresh_hook" {
  command = plan
  assert {
    condition = (
      yamldecode(output.skaffold_config).apiVersion == "skaffold/v4beta13" &&
      yamldecode(output.skaffold_config).manifests.rawYaml == ["api-service.yaml"] &&
      keys(yamldecode(output.skaffold_config).deploy) == ["cloudrun"] &&
      length(yamldecode(output.skaffold_config).verify) == 1 &&
      yamldecode(output.skaffold_config).verify[0].container.image == "verify" &&
      contains(yamldecode(output.skaffold_config).verify[0].container.args, "/workspace/services/api/scripts/verify.ts")
    )
    error_message = "Skaffold deploys one Cloud Run manifest and verifies with the release's verify image."
  }
  assert {
    condition = (
      length(yamldecode(output.skaffold_config).customActions) == 1 &&
      yamldecode(output.skaffold_config).customActions[0].name == "update-refresh-job" &&
      yamldecode(output.skaffold_config).customActions[0].containers[0].image == "gcr.io/google.com/cloudsdktool/cloud-sdk:592.0.0-slim@sha256:08c9cb2c82625689f26172f46f2cefdf30c3449959a71492569a824b537d369f" &&
      strcontains(yamldecode(output.skaffold_config).customActions[0].containers[0].args[0], "prefix='us-central1-docker.pkg.dev/chidock-ops-ef32/chidock/refresh-job@sha256:'") &&
      strcontains(yamldecode(output.skaffold_config).customActions[0].containers[0].args[0], "gcloud run jobs update station-refresh --image=\"$image\"")
    )
    error_message = "The predeploy action updates only station-refresh to a validated ops-registry digest."
  }
}

run "triggers_are_enabled_and_build_from_repository_files" {
  assert {
    condition = alltrue([for trigger in module.triggers.triggers : (
      !trigger.disabled &&
      trigger.repository == "projects/chidock-ops-ef32/locations/us-central1/connections/chidock-github/repositories/chidock"
    )])
    error_message = "Both triggers are always enabled and use the linked repository."
  }
  assert {
    condition = (
      module.triggers.triggers["main"].filename == "deploy/cloudbuild/release.yaml" &&
      module.triggers.triggers["prod_tag"].filename == "deploy/cloudbuild/promote.yaml" &&
      output.cloud_build_files == { main = "deploy/cloudbuild/release.yaml", prod_tag = "deploy/cloudbuild/promote.yaml" }
    )
    error_message = "main runs the release build file; vX.Y.Z tags run the promotion build file."
  }
  assert {
    condition = (
      module.triggers.triggers["main"].name == "chidock-main" && module.triggers.triggers["main"].branch == "^main$" &&
      module.triggers.triggers["main"].service_account == "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-release@chidock-ops-ef32.iam.gserviceaccount.com" &&
      module.triggers.triggers["prod_tag"].name == "chidock-prod-tag" && module.triggers.triggers["prod_tag"].tag == "^v[0-9]+[.][0-9]+[.][0-9]+$" &&
      module.triggers.triggers["prod_tag"].service_account == "projects/chidock-ops-ef32/serviceAccounts/cloudbuild-promote@chidock-ops-ef32.iam.gserviceaccount.com"
    )
    error_message = "main builds as cloudbuild-release; vX.Y.Z tags promote as cloudbuild-promote."
  }
  assert {
    condition = module.triggers.triggers["main"].substitutions == tomap({
      _OPS_PROJECT   = "chidock-ops-ef32"
      _REGION        = "us-central1"
      _PIPELINE      = "chidock"
      _REGISTRY      = "us-central1-docker.pkg.dev/chidock-ops-ef32/chidock"
      _SOURCE_BUCKET = "chidock-deploy-source-chidock-ops-ef32"
    })
    error_message = "Release builds receive the project, region, pipeline, registry, and source bucket."
  }
  assert {
    condition = module.triggers.triggers["prod_tag"].substitutions == tomap({
      _OPS_PROJECT = "chidock-ops-ef32"
      _REGION      = "us-central1"
      _PIPELINE    = "chidock"
    })
    error_message = "Promotion builds receive only the project, region, and pipeline."
  }
}

run "targets_must_set_every_placeholder_and_never_the_release_parameter" {
  command = plan
  assert {
    condition = output.cloud_deploy_parameter_rules == {
      required     = toset(["ENV", "API_MAX_INSTANCES", "API_SERVICE_ACCOUNT", "GCP_PROJECT_ID", "MAPS_PROVIDER", "APPLE_MAPS_TEAM_ID", "APPLE_MAPS_KEY_ID", "APPLE_MAPS_KEY_SECRET", "FIREBASE_IOS_APP_ID", "SMOKE_SERVICE_ACCOUNT"])
      release_only = toset(["REFRESH_JOB_IMAGE"])
    }
    error_message = "Targets must set every manifest placeholder and verification input, and only releases may set REFRESH_JOB_IMAGE."
  }
}
