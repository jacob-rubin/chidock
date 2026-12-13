#!/usr/bin/env bash
# Credential-free checks for release-record.sh. A stub gcloud returns digests; nothing is published.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$SCRIPT_DIR/../.." && pwd)"
API_DIGEST=sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
REFRESH_DIGEST=sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
OLD_API=sha256:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc
OLD_REFRESH=sha256:dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd
API_IMAGE=us-central1-docker.pkg.dev/p/chidock/api:abc123
REFRESH_IMAGE=us-central1-docker.pkg.dev/p/chidock/refresh-job:abc123
OLD_RECORD=$(printf '{"apiImage":"us-central1-docker.pkg.dev/p/chidock/api@%s","refreshImage":"us-central1-docker.pkg.dev/p/chidock/refresh-job@%s"}\n' "$OLD_API" "$OLD_REFRESH")

source "$SCRIPT_DIR/lib/testing.sh"
init_work release-record
STUBS="$WORK/bin"
mkdir -p "$STUBS"

cat >"$STUBS/gcloud" <<'STUB'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$STUB_DIR/gcloud-calls"
if [[ $* == *'artifacts docker images describe'* ]]; then
  if [[ ${FAIL_REFRESH:-} == 1 && $* == *refresh-job* ]]; then
    echo 'describe failed' >&2
    exit 1
  fi
  if [[ $* == *'/api:'* ]]; then
    printf '%s\n' "$API_DIGEST"
    exit 0
  fi
  if [[ $* == *refresh-job* ]]; then
    printf '%s\n' "$REFRESH_DIGEST"
    exit 0
  fi
fi
echo "unexpected gcloud: $*" >&2
exit 1
STUB
chmod +x "$STUBS/gcloud"

publish() {
  STUB_DIR="$(mktemp -d "$WORK/stub.XXXXXX")"
  export STUB_DIR
  local dest=$1
  shift
  run_capture "$STUB_DIR" env \
    PATH="$STUBS:$PATH" \
    API_DIGEST="$API_DIGEST" \
    REFRESH_DIGEST="$REFRESH_DIGEST" \
    API_IMAGE="$API_IMAGE" \
    REFRESH_IMAGE="$REFRESH_IMAGE" \
    "$@" \
    bash "$SCRIPT_DIR/release-record.sh" publish "$dest"
}

seed() {
  local dest=$1
  printf '%s\n' "$OLD_RECORD" >"$dest"
}

calls() { [ -f "$STUB_DIR/gcloud-calls" ] && wc -l <"$STUB_DIR/gcloud-calls" | tr -d ' ' || echo 0; }
same_record() { [ "$(cat "$1")" = "$OLD_RECORD" ]; }

DEST="$WORK/release.json"
seed "$DEST"
publish "$DEST" CHIDOCK_FAIL_AFTER=api
check 'a failure after the API digest exits nonzero' failed
check 'a failure after the API digest leaves the previous record' same_record "$DEST"
check 'a failure after the API digest does not resolve the refresh image' [ "$(calls)" -eq 1 ]

seed "$DEST"
publish "$DEST" FAIL_REFRESH=1
check 'a failure resolving the refresh image exits nonzero' failed
check 'a failure resolving the refresh image leaves the previous record' same_record "$DEST"

seed "$DEST"
publish "$DEST"
check 'publishing both digests exits 0' succeeded
check 'the record contains the API digest' grep -qF "$API_DIGEST" "$DEST"
check 'the record contains the refresh digest' grep -qF "$REFRESH_DIGEST" "$DEST"
check 'the record drops the previous digests' bash -c "! grep -qF '$OLD_API' '$DEST'"
check 'both images were resolved' [ "$(calls)" -eq 2 ]

DIGEST_API_IMAGE="us-central1-docker.pkg.dev/p/chidock/api@$API_DIGEST"
DIGEST_REFRESH_IMAGE="us-central1-docker.pkg.dev/p/chidock/refresh-job@$REFRESH_DIGEST"
STUB_DIR="$(mktemp -d "$WORK/stub.XXXXXX")"
run_capture "$STUB_DIR" env \
  PATH="$STUBS:$PATH" \
  STUB_DIR="$STUB_DIR" \
  API_IMAGE="$DIGEST_API_IMAGE" \
  REFRESH_IMAGE="$DIGEST_REFRESH_IMAGE" \
  bash "$SCRIPT_DIR/release-record.sh" publish "$WORK/already.json"
check 'digest references are kept without describing them' succeeded
check 'describing is skipped for digest references' [ "$(calls)" -eq 0 ]
check 'the API digest reference is unchanged' grep -qF "$DIGEST_API_IMAGE" "$WORK/already.json"

ENV_FILE="$WORK/github.env"
printf 'KEEP=1\n' >"$ENV_FILE"
run_capture "$WORK" env \
  GITHUB_ENV="$ENV_FILE" \
  bash "$SCRIPT_DIR/release-record.sh" export "$DEST"
check 'export exits 0' succeeded
check 'export prints both images' stdout_is "$(printf 'API_IMAGE=%s\nREFRESH_IMAGE=%s' "us-central1-docker.pkg.dev/p/chidock/api@$API_DIGEST" "us-central1-docker.pkg.dev/p/chidock/refresh-job@$REFRESH_DIGEST")"
check 'export appends to GITHUB_ENV' grep -qxF 'KEEP=1' "$ENV_FILE"
check 'export sets API_IMAGE in GITHUB_ENV' grep -qF "API_IMAGE=us-central1-docker.pkg.dev/p/chidock/api@$API_DIGEST" "$ENV_FILE"

printf '%s\n' '{"apiImage":"repo/api:verified","refreshImage":"repo/refresh-job:verified"}' >"$WORK/tags.json"
cp "$ENV_FILE" "$WORK/env.before"
run_capture "$WORK" env GITHUB_ENV="$ENV_FILE" bash "$SCRIPT_DIR/release-record.sh" export "$WORK/tags.json"
check 'export rejects tag references' failed
check 'a rejected export does not change GITHUB_ENV' cmp -s "$ENV_FILE" "$WORK/env.before"

DEV="$REPO/.github/workflows/deploy-dev.yml"
PROD="$REPO/.github/workflows/promote-prod.yml"
check 'dev publishes one release record' grep -qF 'release-record.sh publish' "$DEV"
check 'dev does not move the two verified tags' bash -c "! grep -q imagetools '$DEV'"
check 'prod exports that release record' grep -qF 'release-record.sh export' "$PROD"
GATE_LINE=$(grep -n 'refresh-gate.sh' "$DEV" | head -1 | cut -d: -f1)
PUB_LINE=$(grep -n 'release-record.sh publish' "$DEV" | head -1 | cut -d: -f1)
gate_before_publish() { [ -n "$GATE_LINE" ] && [ "$GATE_LINE" -lt "$PUB_LINE" ]; }
check 'the refresh gate runs before the release is published' gate_before_publish

finish release-record
