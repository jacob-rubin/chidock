#!/usr/bin/env bash
# Deploy ChiDock API and/or refresh service to dev (chidock-dev-ef32) via Cloud Build buildpacks.
# Impersonates cli-deploy-dev, which has no access to chidock-ops-ef32, :verified tags, or prod.
set -euo pipefail

PROJECT_ID="chidock-dev-ef32"
REGION="us-central1"
DEPLOYER_SA="cli-deploy-dev@chidock-dev-ef32.iam.gserviceaccount.com"
DEPLOYER_SA_NAME="projects/$PROJECT_ID/serviceAccounts/$DEPLOYER_SA"
AR_REPO="us-central1-docker.pkg.dev/chidock-dev-ef32/dev-cli"
BUILD_BUCKET="gs://chidock-dev-cli-build-ef32"
FIREBASE_IOS_APP_ID="1:1003446721573:ios:9cfa22a4dc758f4ad9b3cc"
SMOKE_SERVICE_ACCOUNT="appcheck-smoke@chidock-dev-ef32.iam.gserviceaccount.com"
SMOKE_MAX_SNAPSHOT_AGE_SECONDS="600"
BUILDER="gcr.io/buildpacks/builder:google-24@sha256:96afc55cce80e7cd6006d19cb7d1a69d9156faf74047a2cd863a992927fbb80d"

usage() {
  printf 'usage: %s <api|refresh|all> [--skip-smoke] [--skip-checks]\n' "${0##*/}" >&2
  exit 2
}

target=""
skip_smoke=false
skip_checks=false

for arg in "$@"; do
  case "$arg" in
    api | refresh | all)
      [ -z "$target" ] || usage
      target="$arg"
      ;;
    --skip-smoke)
      skip_smoke=true
      ;;
    --skip-checks)
      skip_checks=true
      ;;
    *)
      usage
      ;;
  esac
done

[ -n "$target" ] || usage

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

if [ ! -f ".gcloudignore" ]; then
  printf 'Missing .gcloudignore at repository root; refusing to upload source.\n' >&2
  exit 1
fi

if ! command -v gcloud >/dev/null 2>&1; then
  printf 'gcloud is required on PATH.\n' >&2
  exit 1
fi

if [ "$skip_checks" = false ]; then
  printf 'Running local typechecks...\n'
  pnpm --filter @chidock/shared typecheck
  if [ "$target" = "api" ] || [ "$target" = "all" ]; then
    pnpm --filter @chidock/api typecheck
  fi
  if [ "$target" = "refresh" ] || [ "$target" = "all" ]; then
    pnpm --filter @chidock/refresh-job typecheck
  fi
fi

short_sha="$(git rev-parse --short=12 HEAD)"
dirty_suffix=""
if [ -n "$(git status --porcelain)" ]; then
  dirty_suffix="-dirty"
fi
timestamp="$(date -u +%Y%m%d%H%M%S)"
app_version="dev-${short_sha}${dirty_suffix}"
image_tag="cli-${short_sha}${dirty_suffix}-${timestamp}"

deploy_service() {
  local service="$1"
  local image_name="$2"
  local entrypoint="$3"
  local image="${AR_REPO}/${image_name}:${image_tag}"

  printf 'Building %s (%s)...\n' "$service" "$image_tag"
  gcloud builds submit . \
    --project="$PROJECT_ID" \
    --region="$REGION" \
    --impersonate-service-account="$DEPLOYER_SA" \
    --service-account="$DEPLOYER_SA_NAME" \
    --gcs-source-staging-dir="$BUILD_BUCKET/source" \
    --gcs-log-dir="$BUILD_BUCKET/logs" \
    --ignore-file=.gcloudignore \
    --pack="image=${image},builder=${BUILDER},env=GOOGLE_ENTRYPOINT=${entrypoint}"

  printf 'Deploying %s (%s)...\n' "$service" "$app_version"
  gcloud run deploy "$service" \
    --project="$PROJECT_ID" \
    --region="$REGION" \
    --impersonate-service-account="$DEPLOYER_SA" \
    --image="$image" \
    --quiet

  gcloud run services update-traffic "$service" \
    --project="$PROJECT_ID" \
    --region="$REGION" \
    --impersonate-service-account="$DEPLOYER_SA" \
    --to-latest \
    --quiet
}

if [ "$target" = "api" ] || [ "$target" = "all" ]; then
  deploy_service \
    "chidock-api" \
    "api" \
    "env NODE_ENV=production APP_VERSION=${app_version} node services/api/dist/server.js"
fi

if [ "$target" = "refresh" ] || [ "$target" = "all" ]; then
  deploy_service \
    "chidock-refresh" \
    "refresh-job" \
    "env NODE_ENV=production services/refresh-job/node_modules/.bin/functions-framework --target=refresh --source=services/refresh-job/dist/index.js"
fi

if [ "$skip_smoke" = false ] && { [ "$target" = "api" ] || [ "$target" = "all" ]; }; then
  printf 'Running API smoke check...\n'
  api_url="$(gcloud run services describe chidock-api \
    --project="$PROJECT_ID" \
    --region="$REGION" \
    --impersonate-service-account="$DEPLOYER_SA" \
    --format='value(status.url)')"
  if [ -z "$api_url" ]; then
    printf 'Failed to resolve chidock-api URL for smoke check.\n' >&2
    exit 1
  fi
  API_URL="$api_url" \
    GCP_PROJECT_ID="$PROJECT_ID" \
    FIREBASE_IOS_APP_ID="$FIREBASE_IOS_APP_ID" \
    SMOKE_SERVICE_ACCOUNT="$SMOKE_SERVICE_ACCOUNT" \
    SMOKE_EXPECT_APP_CHECK=true \
    SMOKE_MAX_SNAPSHOT_AGE_SECONDS="$SMOKE_MAX_SNAPSHOT_AGE_SECONDS" \
    pnpm --dir "$repo_root" --silent --filter @chidock/api smoke
fi

printf 'Dev CLI deploy complete: target=%s version=%s tag=%s\n' "$target" "$app_version" "$image_tag"
