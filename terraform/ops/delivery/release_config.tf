# Skaffold and Cloud Run configuration for new releases. Each release stores its own copy, so
# changing these objects affects only releases created afterwards.
locals {
  # Parameters the verify container and predeploy action read; the manifest reads the rest.
  runtime_parameters = ["GCP_PROJECT_ID", "FIREBASE_IOS_APP_ID", "SMOKE_SERVICE_ACCOUNT"]
  manifest_parameters = toset([
    for match in regexall("# from-param: \\$\\{([A-Z_]+)\\}", local.api_service_manifest) : match[0]
  ])

  update_refresh_job_script = <<-EOT
    set -euo pipefail
    prefix='${local.registry}/refresh-job@sha256:'
    image="$${REFRESH_JOB_IMAGE:-}"
    digest="$${image#"$prefix"}"
    if [[ $image != "$prefix"* || ! $digest =~ ^[0-9a-f]{64}$ ]]; then
      echo 'REFRESH_JOB_IMAGE must be a refresh-job digest in the ops registry' >&2
      exit 1
    fi
    gcloud run jobs update station-refresh --image="$image" --project="$GCP_PROJECT_ID" \
      --region="$CLOUD_RUN_LOCATION" --quiet >/dev/null
    echo "station-refresh runs refresh-job@sha256:$digest"
  EOT

  skaffold_config = yamlencode({
    apiVersion = "skaffold/v4beta13"
    kind       = "Config"
    metadata   = { name = "chidock" }
    manifests  = { rawYaml = ["api-service.yaml"] }
    deploy     = { cloudrun = {} }
    # The verify image is the release's API image, which carries the adapter and EP-12's suite.
    verify = [{
      name = "deployment-checks"
      container = {
        name    = "deployment-checks"
        image   = "verify"
        command = ["/cnb/lifecycle/launcher"]
        args = [
          "node",
          "--import",
          "/workspace/services/api/node_modules/tsx/dist/loader.mjs",
          "/workspace/services/api/scripts/verify.ts",
        ]
      }
    }]
    customActions = [{
      name = "update-refresh-job"
      containers = [{
        name    = "update-refresh-job"
        image   = local.images.cloud_sdk
        command = ["/bin/bash", "-c"]
        args    = [local.update_refresh_job_script]
      }]
    }]
  })

  # Mirrors terraform/modules/environment/runtime.tf; Cloud Deploy fills each from-param value.
  api_service_manifest = <<-EOT
    apiVersion: serving.knative.dev/v1
    kind: Service
    metadata:
      name: chidock-api
      labels:
        app: chidock
        env: "" # from-param: $${ENV}
      annotations:
        run.googleapis.com/ingress: all
    spec:
      template:
        metadata:
          annotations:
            autoscaling.knative.dev/minScale: "0"
            autoscaling.knative.dev/maxScale: "1" # from-param: $${API_MAX_INSTANCES}
            run.googleapis.com/cpu-throttling: "true"
            run.googleapis.com/startup-cpu-boost: "true"
        spec:
          serviceAccountName: "" # from-param: $${API_SERVICE_ACCOUNT}
          containerConcurrency: 80
          timeoutSeconds: 30
          containers:
            - image: api
              ports:
                - name: http1
                  containerPort: 8080
              resources:
                limits:
                  cpu: "1"
                  memory: 512Mi
              env:
                - name: GCP_PROJECT_ID
                  value: "" # from-param: $${GCP_PROJECT_ID}
                - name: APP_CHECK_ENFORCED
                  value: "true"
                - name: SNAPSHOT_STORE
                  value: firestore
                - name: MAPS_PROVIDER
                  value: "" # from-param: $${MAPS_PROVIDER}
                - name: APPLE_MAPS_TEAM_ID
                  value: "" # from-param: $${APPLE_MAPS_TEAM_ID}
                - name: APPLE_MAPS_KEY_ID
                  value: "" # from-param: $${APPLE_MAPS_KEY_ID}
                - name: APPLE_MAPS_KEY_SECRET
                  value: "" # from-param: $${APPLE_MAPS_KEY_SECRET}
              startupProbe:
                httpGet:
                  path: /healthz
                  port: 8080
  EOT
}
