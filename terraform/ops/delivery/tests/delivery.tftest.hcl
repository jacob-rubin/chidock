mock_provider "google" {}

override_data {
  target = data.terraform_remote_state.ops
  values = {
    outputs = {
      ops_project_id            = "chidock-ops-abcd"
      artifact_registry_repo    = "us-central1-docker.pkg.dev/chidock-ops-abcd/chidock"
      cloud_build_repository_id = "projects/chidock-ops-abcd/locations/us-central1/connections/chidock-github/repositories/chidock"
      cloud_build_service_accounts = {
        release = "cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com"
        promote = "cloudbuild-promote@chidock-ops-abcd.iam.gserviceaccount.com"
      }
      cloud_build_service_account_ids = {
        release = "projects/chidock-ops-abcd/serviceAccounts/cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com"
        promote = "projects/chidock-ops-abcd/serviceAccounts/cloudbuild-promote@chidock-ops-abcd.iam.gserviceaccount.com"
      }
      cloud_deploy_execution_service_accounts = {
        dev  = "clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
        prod = "clouddeploy-prod@chidock-ops-abcd.iam.gserviceaccount.com"
      }
    }
  }
}
override_data {
  target = data.terraform_remote_state.dev
  values = {
    outputs = {
      project_id = "chidock-dev-abcd"
      region     = "us-central1"
      cloud_deploy_parameters = {
        ENV                   = "dev"
        GCP_PROJECT_ID        = "chidock-dev-abcd"
        API_SERVICE_ACCOUNT   = "chidock-api@chidock-dev-abcd.iam.gserviceaccount.com"
        API_MAX_INSTANCES     = "2"
        MAPS_PROVIDER         = "apple"
        APPLE_MAPS_TEAM_ID    = "TEAM123456"
        APPLE_MAPS_KEY_ID     = "KEY1234567"
        APPLE_MAPS_KEY_SECRET = "projects/111111111111/secrets/apple-maps-private-key/versions/3"
        FIREBASE_IOS_APP_ID   = "1:111111111111:ios:abcdef"
        SMOKE_SERVICE_ACCOUNT = "appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
      }
    }
  }
}
override_data {
  target = data.terraform_remote_state.prod
  values = {
    outputs = {
      project_id = "chidock-prod-abcd"
      region     = "us-central1"
      cloud_deploy_parameters = {
        ENV                   = "prod"
        GCP_PROJECT_ID        = "chidock-prod-abcd"
        API_SERVICE_ACCOUNT   = "chidock-api@chidock-prod-abcd.iam.gserviceaccount.com"
        API_MAX_INSTANCES     = "5"
        MAPS_PROVIDER         = "apple"
        APPLE_MAPS_TEAM_ID    = "TEAM123456"
        APPLE_MAPS_KEY_ID     = "KEY1234567"
        APPLE_MAPS_KEY_SECRET = "projects/333333333333/secrets/apple-maps-private-key/versions/2"
        FIREBASE_IOS_APP_ID   = "1:333333333333:ios:fedcba"
        SMOKE_SERVICE_ACCOUNT = "appcheck-smoke@chidock-prod-abcd.iam.gserviceaccount.com"
      }
    }
  }
}

run "reads_the_four_upstream_states" {
  command = plan
  assert {
    condition = alltrue([for prefix, data in {
      ops         = data.terraform_remote_state.ops
      "envs/dev"  = data.terraform_remote_state.dev
      "envs/prod" = data.terraform_remote_state.prod
    } : data.backend == "gcs" && data.config.bucket == "chidock-tfstate-ef32" && data.config.prefix == prefix])
    error_message = "Delivery reads ops, dev, and prod state from the shared bucket."
  }
}

run "pipeline_runs_dev_then_prod_with_hook_and_verify" {
  assert {
    condition = (
      module.cloud_deploy.pipeline_name == "chidock" &&
      module.cloud_deploy.stages == [
        { target_id = "chidock-dev", verify = true, predeploy = tolist(["update-refresh-job"]) },
        { target_id = "chidock-prod", verify = true, predeploy = tolist(["update-refresh-job"]) },
      ]
    )
    error_message = "chidock promotes dev before prod; every stage updates the refresh job first and verifies afterwards."
  }
  assert {
    condition = module.cloud_deploy.releasers == tomap({
      release = "roles/clouddeploy.releaser serviceAccount:cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com"
      promote = "roles/clouddeploy.releaser serviceAccount:cloudbuild-promote@chidock-ops-abcd.iam.gserviceaccount.com"
    })
    error_message = "Only the two build accounts may release on this pipeline."
  }
}

run "targets_use_their_execution_account_and_terraform_parameters" {
  assert {
    condition = alltrue([for env in ["dev", "prod"] : (
      module.cloud_deploy.targets[env].name == "chidock-${env}" &&
      module.cloud_deploy.targets[env].require_approval == false &&
      module.cloud_deploy.targets[env].run_location == "projects/chidock-${env}-abcd/locations/us-central1" &&
      module.cloud_deploy.targets[env].usages == toset(["RENDER", "PREDEPLOY", "DEPLOY", "VERIFY"]) &&
      module.cloud_deploy.targets[env].service_account == "clouddeploy-${env}@chidock-ops-abcd.iam.gserviceaccount.com" &&
      module.cloud_deploy.targets[env].execution_timeout == "3600s" &&
      module.cloud_deploy.targets[env].artifact_storage == "gs://chidock-deploy-artifacts-chidock-ops-abcd" &&
      !contains(keys(module.cloud_deploy.targets[env].parameters), "REFRESH_JOB_IMAGE")
    )])
    error_message = "Each target deploys to its environment as its own execution account, without approval or a release-only parameter."
  }
  assert {
    condition = (
      module.cloud_deploy.targets["dev"].parameters == tomap(data.terraform_remote_state.dev.outputs.cloud_deploy_parameters) &&
      module.cloud_deploy.targets["prod"].parameters == tomap(data.terraform_remote_state.prod.outputs.cloud_deploy_parameters)
    )
    error_message = "Target parameters come straight from each environment's Terraform outputs."
  }
}

run "publishes_release_configuration_privately" {
  assert {
    condition = (
      module.config_bucket.name == "chidock-deploy-config-chidock-ops-abcd" &&
      module.config_bucket.settings == { location = "us-central1", uniform_bucket_level_access = true, public_access_prevention = "enforced", versioning = true } &&
      module.config_bucket.objects == tomap({ "skaffold.yaml" = "text/yaml", "api-service.yaml" = "text/yaml" })
    )
    error_message = "Publish exactly skaffold.yaml and api-service.yaml in a private, versioned bucket."
  }
  assert {
    condition     = module.config_bucket.members == tomap({ release_read = { role = "roles/storage.objectViewer", member = "serviceAccount:cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com" } })
    error_message = "Only the release build account reads the config bucket."
  }
}

run "scopes_source_and_artifact_buckets" {
  assert {
    condition = alltrue([for settings in [module.source_bucket.settings, module.artifact_bucket.settings] : (
      settings.location == "us-central1" && settings.uniform_bucket_level_access && settings.public_access_prevention == "enforced"
    )]) && module.source_bucket.name == "chidock-deploy-source-chidock-ops-abcd"
    error_message = "Source and artifact buckets are private and uniform-access."
  }
  assert {
    condition = module.source_bucket.members == tomap({
      release_bucket_read = { role = "roles/storage.legacyBucketReader", member = "serviceAccount:cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com" }
      release_upload      = { role = "roles/storage.objectCreator", member = "serviceAccount:cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com" }
      dev_render          = { role = "roles/storage.objectViewer", member = "serviceAccount:clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      prod_render         = { role = "roles/storage.objectViewer", member = "serviceAccount:clouddeploy-prod@chidock-ops-abcd.iam.gserviceaccount.com" }
    })
    error_message = "Release uploads source, both render accounts read it, and the promote account has no access."
  }
  assert {
    condition = module.artifact_bucket.members == tomap({
      dev_jobs  = { role = "roles/storage.objectUser", member = "serviceAccount:clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com" }
      prod_jobs = { role = "roles/storage.objectUser", member = "serviceAccount:clouddeploy-prod@chidock-ops-abcd.iam.gserviceaccount.com" }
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
      strcontains(yamldecode(output.skaffold_config).customActions[0].containers[0].args[0], "prefix='us-central1-docker.pkg.dev/chidock-ops-abcd/chidock/refresh-job@sha256:'") &&
      strcontains(yamldecode(output.skaffold_config).customActions[0].containers[0].args[0], "gcloud run jobs update station-refresh --image=\"$image\"")
    )
    error_message = "The predeploy action updates only station-refresh to a validated ops-registry digest."
  }
}

run "triggers_start_disabled_on_exact_refs" {
  assert {
    condition = alltrue([for trigger in module.triggers.triggers : (
      trigger.disabled && trigger.inline_build && trigger.timeout == "2400s" && trigger.logging == "CLOUD_LOGGING_ONLY" &&
      trigger.repository == "projects/chidock-ops-abcd/locations/us-central1/connections/chidock-github/repositories/chidock"
    )])
    error_message = "Both triggers start disabled, use the linked repository and inline builds, and log to Cloud Logging only."
  }
  assert {
    condition = (
      module.triggers.triggers["main"].name == "chidock-main" && module.triggers.triggers["main"].branch == "^main$" &&
      module.triggers.triggers["main"].service_account == "projects/chidock-ops-abcd/serviceAccounts/cloudbuild-release@chidock-ops-abcd.iam.gserviceaccount.com" &&
      module.triggers.triggers["prod_tag"].name == "chidock-prod-tag" && module.triggers.triggers["prod_tag"].tag == "^v[0-9]+[.][0-9]+[.][0-9]+$" &&
      module.triggers.triggers["prod_tag"].service_account == "projects/chidock-ops-abcd/serviceAccounts/cloudbuild-promote@chidock-ops-abcd.iam.gserviceaccount.com"
    )
    error_message = "main builds as cloudbuild-release; vX.Y.Z tags promote as cloudbuild-promote."
  }
  assert {
    condition = module.triggers.triggers["main"].substitutions == tomap({
      _OPS_PROJECT      = "chidock-ops-abcd"
      _REGION           = "us-central1"
      _PIPELINE         = "chidock"
      _REGISTRY         = "us-central1-docker.pkg.dev/chidock-ops-abcd/chidock"
      _CONFIG_BUCKET    = "chidock-deploy-config-chidock-ops-abcd"
      _SOURCE_BUCKET    = "chidock-deploy-source-chidock-ops-abcd"
      _SKAFFOLD_VERSION = "2.25.0"
    })
    error_message = "Release builds receive pinned settings through typed substitutions."
  }
}

run "release_build_steps" {
  assert {
    condition     = module.triggers.triggers["main"].step_ids == ["plan", "stage-context", "install-pack", "validate-config", "pack-api", "pack-refresh-job", "finish"]
    error_message = "The release build plans, stages, installs pack, validates config, builds, and finishes in that order."
  }
  assert {
    condition     = alltrue([for step in values(module.triggers.triggers["main"].steps) : strcontains(step.name, "@sha256:") && step.timeout != null])
    error_message = "Every builder image is pinned by digest and every step has a timeout."
  }
  assert {
    condition = alltrue([for id in ["stage-context", "install-pack", "pack-api", "pack-refresh-job"] :
    module.triggers.triggers["main"].steps[id].volumes == ["build-context:/build-context"]])
    error_message = "Staging, pack installation, and both pack steps share the build-context volume outside /workspace."
  }
  assert {
    condition = alltrue([for id in ["pack-api", "pack-refresh-job"] : (
      contains(module.triggers.triggers["main"].steps[id].args, "--path") && contains(module.triggers.triggers["main"].steps[id].args, "/build-context/staged") &&
      contains(module.triggers.triggers["main"].steps[id].args, "--publish") && contains(module.triggers.triggers["main"].steps[id].args, "linux/amd64") &&
      contains(module.triggers.triggers["main"].steps[id].wait_for, "stage-context") && contains(module.triggers.triggers["main"].steps[id].wait_for, "plan") &&
      contains(module.triggers.triggers["main"].steps[id].args, "gcr.io/buildpacks/builder:google-24@sha256:96afc55cce80e7cd6006d19cb7d1a69d9156faf74047a2cd863a992927fbb80d")
    )])
    error_message = "Both pack steps build the staged context with the pinned builder after staging and planning."
  }
  assert {
    condition = (
      contains(module.triggers.triggers["main"].steps["pack-api"].args, "GOOGLE_ENTRYPOINT=env NODE_ENV=production APP_VERSION=$COMMIT_SHA node services/api/dist/server.js") &&
      contains(module.triggers.triggers["main"].steps["pack-refresh-job"].args, "GOOGLE_ENTRYPOINT=env NODE_ENV=production node services/refresh-job/dist/main.js") &&
      module.triggers.triggers["main"].steps["stage-context"].args == tolist(["scripts/ci/stage-build-context.sh", "/build-context/staged"])
    )
    error_message = "Pack steps differ only in entrypoint and build the sanitized context."
  }
  assert {
    condition = (
      module.triggers.triggers["main"].steps["finish"].args == tolist(["deploy/scripts/release.sh", "finish"]) &&
      contains(module.triggers.triggers["main"].steps["finish"].env, "SOURCE_BUCKET=$_SOURCE_BUCKET") &&
      contains(module.triggers.triggers["main"].steps["finish"].env, "SKAFFOLD_VERSION=$_SKAFFOLD_VERSION") &&
      contains(module.triggers.triggers["main"].steps["plan"].env, "CONFIG_BUCKET=$_CONFIG_BUCKET")
    )
    error_message = "Release creation receives the explicit source bucket and Skaffold version."
  }
}

run "promotion_build_never_builds" {
  assert {
    condition = (
      module.triggers.triggers["prod_tag"].step_ids == ["promote"] &&
      module.triggers.triggers["prod_tag"].steps["promote"].args == tolist(["deploy/scripts/promote.sh"]) &&
      contains(module.triggers.triggers["prod_tag"].steps["promote"].env, "TAG_NAME=$TAG_NAME") &&
      !strcontains(jsonencode(module.triggers.triggers["prod_tag"].steps), "pack") &&
      !strcontains(jsonencode(module.triggers.triggers["prod_tag"].steps), "release.sh")
    )
    error_message = "Tag builds only run promote.sh; they never build, push, or create a release."
  }
}

run "enables_triggers_only_on_request" {
  variables {
    cloud_build_triggers_enabled = true
  }
  assert {
    condition     = alltrue([for trigger in module.triggers.triggers : trigger.disabled == false])
    error_message = "Setting cloud_build_triggers_enabled turns both triggers on."
  }
}

run "targets_require_every_placeholder_and_never_the_release_parameter" {
  command = plan
  assert {
    condition = module.cloud_deploy.parameter_rules == {
      required     = toset(["ENV", "API_MAX_INSTANCES", "API_SERVICE_ACCOUNT", "GCP_PROJECT_ID", "MAPS_PROVIDER", "APPLE_MAPS_TEAM_ID", "APPLE_MAPS_KEY_ID", "APPLE_MAPS_KEY_SECRET", "FIREBASE_IOS_APP_ID", "SMOKE_SERVICE_ACCOUNT"])
      release_only = toset(["REFRESH_JOB_IMAGE"])
    }
    error_message = "Targets must set every manifest placeholder and verification input, and only releases may set REFRESH_JOB_IMAGE."
  }
}
