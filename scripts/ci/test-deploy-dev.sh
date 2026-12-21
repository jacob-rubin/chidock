#!/usr/bin/env bash
# Credential-free checks for scripts/deploy-dev.sh and .gcloudignore using stubbed CLIs.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
# shellcheck source=scripts/ci/lib/testing.sh
source "$SCRIPT_DIR/lib/testing.sh"
init_work deploy-dev

DEPLOY_SCRIPT="$REPO_ROOT/scripts/deploy-dev.sh"
GCLOUDIGNORE="$REPO_ROOT/.gcloudignore"

# Static checks against the real repo files so constants cannot drift.
check 'scripts/deploy-dev.sh exists' test -f "$DEPLOY_SCRIPT"
check '.gcloudignore exists' test -f "$GCLOUDIGNORE"

if [ -f "$DEPLOY_SCRIPT" ]; then
  expected_builder="$(sed -n 's/^[[:space:]]*BUILDER:[[:space:]]*//p' "$REPO_ROOT/.github/workflows/deploy-dev.yml" | head -n1)"
  check 'BUILDER matches deploy-dev.yml' grep -qF -- "$expected_builder" "$DEPLOY_SCRIPT"

  check_dev_variable() {
    local name="$1" script_name="$2" expected
    expected="$(awk -v key="\"development/$name\"" '$1 == key && $2 == "=" {gsub(/"/, "", $3); print $3}' "$REPO_ROOT/terraform/github/main.tf")"
    check "$name is set in terraform/github/main.tf" test -n "$expected"
    check "$script_name matches terraform/github/main.tf" grep -qxF -- "$script_name=\"$expected\"" "$DEPLOY_SCRIPT"
  }

  check_dev_variable GCP_PROJECT_ID PROJECT_ID
  check_dev_variable FIREBASE_IOS_APP_ID FIREBASE_IOS_APP_ID
  check_dev_variable APPCHECK_SIGNER_SA SMOKE_SERVICE_ACCOUNT
fi

if [ -f "$GCLOUDIGNORE" ]; then
  for pattern in 'secrets/' '.env' '.env.*' '*.tfvars' '*.p8' 'mobile/firebase/dev/' 'mobile/firebase/prod/' 'mobile/.env' 'node_modules/' '.git/'; do
    check ".gcloudignore excludes $pattern" grep -qxF -- "$pattern" "$GCLOUDIGNORE"
  done
fi

check 'package.json defines deploy:dev script' node -e '
const fs = require("node:fs");
const pkg = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
if (pkg.scripts?.["deploy:dev"] !== "bash scripts/deploy-dev.sh") process.exit(1);
' "$REPO_ROOT/package.json"

# Stop here if the script itself is not implemented yet.
if [ ! -f "$DEPLOY_SCRIPT" ]; then
  finish deploy-dev
fi

FIXTURE="$WORK/repo with spaces"
mkdir -p "$FIXTURE/scripts" "$WORK/bin"
cp "$DEPLOY_SCRIPT" "$FIXTURE/scripts/deploy-dev.sh"
if [ -f "$GCLOUDIGNORE" ]; then
  cp "$GCLOUDIGNORE" "$FIXTURE/.gcloudignore"
fi

cat >"$WORK/bin/git" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
case "$*" in
  "rev-parse --short=12 HEAD")
    printf '%s\n' "${FAKE_SHA:-abc123def456}"
    ;;
  "status --porcelain")
    printf '%s' "${FAKE_STATUS:-}"
    ;;
  *)
    printf 'unexpected git call: %s\n' "$*" >&2
    exit 91
    ;;
esac
STUB
chmod +x "$WORK/bin/git"

cat >"$WORK/bin/pnpm" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
printf 'pnpm %s\n' "$*" >>"$STUB_DIR/calls"
if [[ "$*" == *" typecheck" ]]; then
  exit "${FAIL_TYPECHECK:-0}"
fi
if [[ "$*" == *" smoke" ]]; then
  printf 'API_URL=%s\nGCP_PROJECT_ID=%s\nFIREBASE_IOS_APP_ID=%s\nSMOKE_SERVICE_ACCOUNT=%s\nSMOKE_EXPECT_APP_CHECK=%s\nSMOKE_MAX_SNAPSHOT_AGE_SECONDS=%s\n' \
    "${API_URL-}" "${GCP_PROJECT_ID-}" "${FIREBASE_IOS_APP_ID-}" "${SMOKE_SERVICE_ACCOUNT-}" \
    "${SMOKE_EXPECT_APP_CHECK-}" "${SMOKE_MAX_SNAPSHOT_AGE_SECONDS-}" >"$STUB_DIR/smoke-env"
  printf 'PASS health\n'
  exit "${FAIL_SMOKE:-0}"
fi
printf 'unexpected pnpm call: %s\n' "$*" >&2
exit 92
STUB
chmod +x "$WORK/bin/pnpm"

cat >"$WORK/bin/gcloud" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
printf 'gcloud %s\n' "$*" >>"$STUB_DIR/calls"
case "$1 $2" in
  "builds submit")
    exit "${FAIL_BUILD:-0}"
    ;;
  "run deploy")
    exit "${FAIL_DEPLOY:-0}"
    ;;
  "run services")
    if [ "$3" = describe ]; then
      printf 'https://chidock-api-secret-example.run.app\n'
      exit "${FAIL_DESCRIBE:-0}"
    fi
    exit "${FAIL_TRAFFIC:-0}"
    ;;
  *)
    printf 'unexpected gcloud call: %s\n' "$*" >&2
    exit 93
    ;;
esac
STUB
chmod +x "$WORK/bin/gcloud"

run_deploy() {
  : >"$WORK/calls"
  : >"$WORK/smoke-env"
  run_capture "$WORK" env PATH="$WORK/bin:$PATH" STUB_DIR="$WORK" \
    FAKE_SHA="${FAKE_SHA:-abc123def456}" FAKE_STATUS="${FAKE_STATUS:-}" \
    FAIL_TYPECHECK="${FAIL_TYPECHECK:-0}" FAIL_BUILD="${FAIL_BUILD:-0}" \
    FAIL_DEPLOY="${FAIL_DEPLOY:-0}" FAIL_TRAFFIC="${FAIL_TRAFFIC:-0}" \
    FAIL_DESCRIBE="${FAIL_DESCRIBE:-0}" FAIL_SMOKE="${FAIL_SMOKE:-0}" \
    bash "$FIXTURE/scripts/deploy-dev.sh" "$@"
}

calls_have() { grep -qF -- "$1" "$WORK/calls"; }
calls_lack() { ! grep -qF -- "$1" "$WORK/calls"; }
calls_empty() { [ ! -s "$WORK/calls" ]; }
stdout_has() { grep -qF -- "$1" "$RUN_OUT"; }
stdout_lacks() { ! grep -qF -- "$1" "$RUN_OUT"; }
smoke_env_has() { grep -qF -- "$1" "$WORK/smoke-env"; }

EXPECTED_BUILDER="gcr.io/buildpacks/builder:google-24@sha256:96afc55cce80e7cd6006d19cb7d1a69d9156faf74047a2cd863a992927fbb80d"
EXPECTED_SA="cli-deploy-dev@chidock-dev-ef32.iam.gserviceaccount.com"
EXPECTED_SA_NAME="projects/chidock-dev-ef32/serviceAccounts/$EXPECTED_SA"

# Argument validation
run_deploy
check 'missing target fails with usage' rejects 'usage:'
check 'missing target calls nothing' calls_empty

for bad in prod staging '' '--project=chidock-prod-ef32' '--env=prod' '--bad'; do
  run_deploy "$bad"
  check "rejects invalid argument [$bad]" rejects 'usage:'
  check "invalid argument [$bad] calls nothing" calls_empty
done

run_deploy api refresh
check 'rejects duplicate target arguments' rejects 'usage:'
check 'duplicate target calls nothing' calls_empty

# Fail closed when .gcloudignore is missing
if [ -f "$FIXTURE/.gcloudignore" ]; then
  rm "$FIXTURE/.gcloudignore"
  run_deploy api
  check 'missing .gcloudignore fails closed' rejects '.gcloudignore'
  check 'missing .gcloudignore makes no gcloud call' calls_lack 'gcloud '
  cp "$GCLOUDIGNORE" "$FIXTURE/.gcloudignore"
fi

# Clean api deploy
run_deploy api
check 'api deploy succeeds' succeeded
check 'api runs shared typecheck' calls_have 'pnpm --filter @chidock/shared typecheck'
check 'api runs api typecheck' calls_have 'pnpm --filter @chidock/api typecheck'
check 'api skips refresh typecheck' calls_lack '@chidock/refresh-job typecheck'
check 'api builds with exact project and region' calls_have 'gcloud builds submit . --project=chidock-dev-ef32 --region=us-central1'
check 'api builds impersonating cli-deploy-dev' calls_have "--impersonate-service-account=$EXPECTED_SA"
check 'api builds with service-account flag' calls_have "--service-account=$EXPECTED_SA_NAME"
check 'api uses dev build bucket for source staging' calls_have '--gcs-source-staging-dir=gs://chidock-dev-cli-build-ef32/source'
check 'api uses dev build bucket for logs' calls_have '--gcs-log-dir=gs://chidock-dev-cli-build-ef32/logs'
check 'api passes .gcloudignore' calls_have '--ignore-file=.gcloudignore'
check 'api packs dev-cli/api with pinned builder and APP_VERSION' calls_have "--pack=image=us-central1-docker.pkg.dev/chidock-dev-ef32/dev-cli/api:cli-abc123def456-"
check 'api pack uses pinned builder digest' calls_have "builder=$EXPECTED_BUILDER"
check 'api pack sets entrypoint with dev-<sha>' calls_have 'env=GOOGLE_ENTRYPOINT=env NODE_ENV=production APP_VERSION=dev-abc123def456 node services/api/dist/server.js'
check 'api never uses verified tag' calls_lack ':verified'
check 'api deploys chidock-api' calls_have 'gcloud run deploy chidock-api --project=chidock-dev-ef32 --region=us-central1 --impersonate-service-account=cli-deploy-dev@chidock-dev-ef32.iam.gserviceaccount.com --image=us-central1-docker.pkg.dev/chidock-dev-ef32/dev-cli/api:cli-abc123def456-'
check 'api routes traffic to latest' calls_have 'gcloud run services update-traffic chidock-api --project=chidock-dev-ef32 --region=us-central1 --impersonate-service-account=cli-deploy-dev@chidock-dev-ef32.iam.gserviceaccount.com --to-latest --quiet'
check 'api describes status.url for smoke' calls_have 'gcloud run services describe chidock-api --project=chidock-dev-ef32 --region=us-central1 --impersonate-service-account=cli-deploy-dev@chidock-dev-ef32.iam.gserviceaccount.com --format=value(status.url)'
check 'api does not print resolved service URL to stdout' stdout_lacks 'chidock-api-secret-example.run.app'
check 'api does not print resolved service URL to stderr' stderr_lacks 'chidock-api-secret-example.run.app'
check 'api prints APP_VERSION' stdout_has 'dev-abc123def456'
check 'api runs smoke with App Check enforced' smoke_env_has 'SMOKE_EXPECT_APP_CHECK=true'
check 'api smoke uses resolved URL' smoke_env_has 'API_URL=https://chidock-api-secret-example.run.app'
check 'api smoke uses 600s max snapshot age' smoke_env_has 'SMOKE_MAX_SNAPSHOT_AGE_SECONDS=600'
check 'api clean deploy omits -dirty' calls_lack '-dirty'

# Dirty working tree
FAKE_STATUS=' M services/api/src/app.ts' run_deploy api --skip-smoke
check 'dirty api deploy succeeds' succeeded
check 'dirty api appends -dirty to image tag' calls_have 'dev-cli/api:cli-abc123def456-dirty-'
check 'dirty api appends -dirty to APP_VERSION' calls_have 'APP_VERSION=dev-abc123def456-dirty'
check 'skip-smoke skips smoke command' calls_lack ' smoke'

# refresh target
run_deploy refresh
check 'refresh deploy succeeds' succeeded
check 'refresh runs shared typecheck' calls_have 'pnpm --filter @chidock/shared typecheck'
check 'refresh runs refresh-job typecheck' calls_have 'pnpm --filter @chidock/refresh-job typecheck'
check 'refresh skips api typecheck' calls_lack '@chidock/api typecheck'
check 'refresh packs dev-cli/refresh-job' calls_have 'dev-cli/refresh-job:cli-abc123def456-'
check 'refresh pack sets functions-framework entrypoint' calls_have 'env=GOOGLE_ENTRYPOINT=env NODE_ENV=production services/refresh-job/node_modules/.bin/functions-framework --target=refresh --source=services/refresh-job/dist/index.js'
check 'refresh deploys chidock-refresh' calls_have 'gcloud run deploy chidock-refresh '
check 'refresh routes traffic to latest' calls_have 'gcloud run services update-traffic chidock-refresh '
check 'refresh does not run api smoke' calls_lack ' smoke'

# all target + flags in arbitrary order
run_deploy --skip-checks all
check 'all deploy with --skip-checks succeeds' succeeded
check 'skip-checks skips all typechecks' calls_lack ' typecheck'
check 'all deploys chidock-api' calls_have 'gcloud run deploy chidock-api '
check 'all deploys chidock-refresh' calls_have 'gcloud run deploy chidock-refresh '
check 'all runs smoke once' test "$(grep -c ' smoke$' "$WORK/calls")" -eq 1

# Failure propagation
FAIL_TYPECHECK=7 run_deploy api
check 'typecheck failure propagates exit code' test "$RUN_STATUS" -eq 7
check 'typecheck failure prevents gcloud calls' calls_lack 'gcloud '

FAIL_BUILD=9 run_deploy api
check 'build failure propagates exit code' test "$RUN_STATUS" -eq 9
check 'build failure prevents run deploy' calls_lack 'gcloud run deploy'

FAIL_DEPLOY=11 run_deploy api
check 'deploy failure propagates exit code' test "$RUN_STATUS" -eq 11
check 'deploy failure prevents smoke' calls_lack ' smoke'

FAIL_SMOKE=13 run_deploy api
check 'smoke failure propagates exit code' test "$RUN_STATUS" -eq 13

finish deploy-dev
