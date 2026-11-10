locals {
  release_env = [
    "COMMIT_SHA=$COMMIT_SHA",
    "BUILD_ID=$BUILD_ID",
    "PROJECT_ID=$_OPS_PROJECT",
    "REGION=$_REGION",
    "PIPELINE=$_PIPELINE",
    "REGISTRY=$_REGISTRY",
  ]
  build_context = [{ name = "build-context", path = "/build-context" }]

  install_pack_script = <<-EOT
    set -euo pipefail
    mkdir -p /build-context/bin
    curl -fsSL -o /tmp/pack.tgz https://github.com/buildpacks/pack/releases/download/v${local.pack.version}/pack-v${local.pack.version}-linux.tgz
    echo '${local.pack.sha256}  /tmp/pack.tgz' | sha256sum -c -
    tar -xzf /tmp/pack.tgz -C /build-context/bin pack
    /build-context/bin/pack version
  EOT

  validate_config_script = <<-EOT
    if [ -f /workspace/deploy/skaffold.yaml ]; then
      skaffold diagnose --filename=/workspace/deploy/skaffold.yaml >/dev/null
      echo 'Release configuration is valid'
    else
      echo 'Existing release; Cloud Deploy keeps its configuration'
    fi
  EOT

  pack_images = {
    api = {
      flag       = "BUILD_API"
      entrypoint = "env NODE_ENV=production APP_VERSION=$COMMIT_SHA node services/api/dist/server.js"
    }
    refresh-job = {
      flag       = "BUILD_REFRESH_JOB"
      entrypoint = "env NODE_ENV=production node services/refresh-job/dist/main.js"
    }
  }

  # Each pack step skips an image the plan found, so reruns never overwrite a commit tag.
  pack_steps = [for image, settings in local.pack_images : {
    id         = "pack-${image}"
    name       = local.images.cloud_sdk
    entrypoint = "bash"
    args = concat(
      ["-c", <<-EOT
        set -euo pipefail
        . /workspace/release.env
        if [ "$$${settings.flag}" != true ]; then
          echo 'Reusing the existing ${image} image for this commit'
          exit 0
        fi
        gcloud auth configure-docker $_REGION-docker.pkg.dev --quiet
        exec /build-context/bin/pack "$$@"
      EOT
      , "pack"],
      [
        "build", "$_REGISTRY/${image}:$COMMIT_SHA",
        "--path", "/build-context/staged",
        "--builder", local.images.builder,
        "--platform", "linux/amd64",
        "--publish",
        "--network", "cloudbuild",
        "--env", "GOOGLE_NODEJS_VERSION=24.x.x",
        "--env", "GOOGLE_NODE_RUN_SCRIPTS=build",
        "--env", "CI=true",
        "--env", "GOOGLE_ENTRYPOINT=${settings.entrypoint}",
      ],
    )
    env      = []
    wait_for = ["plan", "stage-context", "install-pack"]
    timeout  = "1200s"
    volumes  = local.build_context
  }]

  main_steps = concat(
    [
      {
        id         = "plan"
        name       = local.images.cloud_sdk
        entrypoint = "bash"
        args       = ["deploy/scripts/release.sh", "plan"]
        env        = concat(local.release_env, ["CONFIG_BUCKET=$_CONFIG_BUCKET"])
        wait_for   = ["-"]
        timeout    = "300s"
        volumes    = []
      },
      {
        id         = "stage-context"
        name       = local.images.node
        entrypoint = "bash"
        args       = ["scripts/ci/stage-build-context.sh", "/build-context/staged"]
        env        = []
        wait_for   = ["-"]
        timeout    = "300s"
        volumes    = local.build_context
      },
      {
        id         = "install-pack"
        name       = local.images.cloud_sdk
        entrypoint = "bash"
        args       = ["-c", local.install_pack_script]
        env        = []
        wait_for   = ["-"]
        timeout    = "300s"
        volumes    = local.build_context
      },
      {
        id         = "validate-config"
        name       = local.images.skaffold
        entrypoint = "sh"
        args       = ["-c", local.validate_config_script]
        env        = []
        wait_for   = ["plan"]
        timeout    = "300s"
        volumes    = []
      },
    ],
    local.pack_steps,
    [{
      id         = "finish"
      name       = local.images.cloud_sdk
      entrypoint = "bash"
      args       = ["deploy/scripts/release.sh", "finish"]
      env        = concat(local.release_env, ["SOURCE_BUCKET=$_SOURCE_BUCKET", "SKAFFOLD_VERSION=$_SKAFFOLD_VERSION"])
      wait_for   = ["validate-config", "pack-api", "pack-refresh-job"]
      timeout    = "2100s"
      volumes    = []
    }],
  )

  promote_steps = [{
    id         = "promote"
    name       = local.images.cloud_sdk
    entrypoint = "bash"
    args       = ["deploy/scripts/promote.sh"]
    env = [
      "TAG_NAME=$TAG_NAME",
      "COMMIT_SHA=$COMMIT_SHA",
      "BUILD_ID=$BUILD_ID",
      "PROJECT_ID=$_OPS_PROJECT",
      "REGION=$_REGION",
      "PIPELINE=$_PIPELINE",
    ]
    wait_for = ["-"]
    timeout  = "2100s"
    volumes  = []
  }]

  triggers = {
    main = {
      name            = "chidock-main"
      description     = "Build missing images, create the commit release, and verify it in dev"
      service_account = local.ops.cloud_build_service_account_ids["release"]
      branch          = "^main$"
      steps           = local.main_steps
      substitutions = {
        _OPS_PROJECT      = local.ops_project_id
        _REGION           = local.region
        _PIPELINE         = local.pipeline_name
        _REGISTRY         = local.registry
        _CONFIG_BUCKET    = module.config_bucket.name
        _SOURCE_BUCKET    = module.source_bucket.name
        _SKAFFOLD_VERSION = local.skaffold_version
      }
    }
    prod_tag = {
      name            = "chidock-prod-tag"
      description     = "Promote the dev-verified release for a vX.Y.Z tag to prod"
      service_account = local.ops.cloud_build_service_account_ids["promote"]
      tag             = "^v[0-9]+[.][0-9]+[.][0-9]+$"
      steps           = local.promote_steps
      substitutions = {
        _OPS_PROJECT = local.ops_project_id
        _REGION      = local.region
        _PIPELINE    = local.pipeline_name
      }
    }
  }
}

module "triggers" {
  source = "../../modules/cloud-build/triggers"

  project_id    = local.ops_project_id
  region        = local.region
  repository_id = local.ops.cloud_build_repository_id
  enabled       = var.cloud_build_triggers_enabled
  build_timeout = "2400s"
  triggers      = local.triggers
}
