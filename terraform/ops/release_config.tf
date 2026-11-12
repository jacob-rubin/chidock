# Skaffold and Cloud Run configuration live in deploy/release, and release.sh uploads that folder
# for each new release. Terraform reads the files only to check them against the targets' parameters.
locals {
  release_config_dir = "${path.module}/../../deploy/release"
  skaffold_config    = file("${local.release_config_dir}/skaffold.yaml")
  # Mirrors terraform/modules/environment/runtime.tf; Cloud Deploy fills each from-param value.
  api_service_manifest = file("${local.release_config_dir}/api-service.yaml")

  # Parameters the verify container and predeploy action read; the manifest reads the rest.
  runtime_parameters = ["GCP_PROJECT_ID", "FIREBASE_IOS_APP_ID", "SMOKE_SERVICE_ACCOUNT"]
  manifest_parameters = toset([
    for match in regexall("# from-param: \\$\\{([A-Z_]+)\\}", local.api_service_manifest) : match[0]
  ])
}
