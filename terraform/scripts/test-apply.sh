#!/usr/bin/env bash
# Credential-free checks: only the fixture's fake Terraform executable is called.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ci/lib/testing.sh
source "$SCRIPT_DIR/../../scripts/ci/lib/testing.sh"
init_work terraform-apply

FIXTURE="$WORK/repo with spaces"
# The GitHub root has no tfvars file; its values are locals.
mkdir -p "$FIXTURE/terraform/scripts" "$FIXTURE/terraform/ops" "$FIXTURE/terraform/dev" "$FIXTURE/terraform/prod" "$FIXTURE/terraform/github" "$WORK/bin"
cp "$SCRIPT_DIR/apply.sh" "$FIXTURE/terraform/scripts/apply.sh"
touch "$FIXTURE/terraform/ops/terraform.tfvars" "$FIXTURE/terraform/dev/terraform.tfvars" "$FIXTURE/terraform/prod/terraform.tfvars"

cat >"$WORK/bin/terraform" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
case "$1" in
  "-chdir=$EXPECTED_REPO/terraform/ops") target_env=ops ;;
  "-chdir=$EXPECTED_REPO/terraform/dev") target_env=dev ;;
  "-chdir=$EXPECTED_REPO/terraform/prod") target_env=prod ;;
  "-chdir=$EXPECTED_REPO/terraform/github") target_env=github ;;
  *) printf 'unexpected Terraform root\n' >&2; exit 91 ;;
esac
printf '%s %s\n' "$target_env" "${*:2}" >>"$STUB_DIR/calls"
case "$2" in
  init)
    [ "$#" -eq 2 ] || exit 92
    [ "${FAIL_ROOT:-$target_env}" = "$target_env" ] || exit 0
    exit "${FAIL_INIT:-0}"
    ;;
  apply)
    if [ "$target_env" = github ]; then
      printf '%s\n' "${GITHUB_TOKEN-}" >"$STUB_DIR/github-token"
    fi
    [ "$#" -eq 3 ] && [ "$3" = -auto-approve ] || exit 92
    [ "${FAIL_ROOT:-$target_env}" = "$target_env" ] || exit 0
    exit "${FAIL_APPLY:-0}"
    ;;
  *) exit 93 ;;
esac
STUB
chmod +x "$WORK/bin/terraform"

cat >"$WORK/bin/gh" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >>"$STUB_DIR/gh-calls"
[ "$*" = "auth token" ] || exit 94
if [ "${FAIL_GH:-0}" -ne 0 ]; then
  exit "${FAIL_GH}"
fi
printf '%s\n' "${GH_AUTH_TOKEN-}"
STUB
chmod +x "$WORK/bin/gh"

run_apply() {
  : >"$WORK/calls"
  : >"$WORK/gh-calls"
  : >"$WORK/github-token"
  run_capture "$WORK" env PATH="$WORK/bin:$PATH" STUB_DIR="$WORK" \
    EXPECTED_REPO="$FIXTURE" FAIL_INIT="${FAIL_INIT:-0}" FAIL_APPLY="${FAIL_APPLY:-0}" FAIL_ROOT="${FAIL_ROOT:-}" FAIL_GH="${FAIL_GH:-0}" \
    GH_AUTH_TOKEN="${GH_AUTH_TOKEN-from-gh}" \
    GITHUB_TOKEN="${GITHUB_TOKEN-test-token}" bash "$FIXTURE/terraform/scripts/apply.sh" "$@"
}

calls_are() { [ "$(cat "$WORK/calls")" = "$1" ]; }
gh_called() { [ "$(cat "$WORK/gh-calls")" = "$1" ]; }
token_is() { [ "$(cat "$WORK/github-token")" = "$1" ]; }

cd "$WORK"
run_apply
check 'no arguments applies ops, both environments, and GitHub without a local bootstrap root' succeeded
check 'default initializes and auto-approves ops, then dev, then prod, then github' \
  calls_are $'ops init\nops apply -auto-approve\ndev init\ndev apply -auto-approve\nprod init\nprod apply -auto-approve\ngithub init\ngithub apply -auto-approve'
check 'a preset GITHUB_TOKEN is passed through' token_is 'test-token'
check 'a preset GITHUB_TOKEN does not call gh' gh_called ''

for target_env in ops dev prod github; do
  run_apply "$target_env"
  check "$target_env can be selected without a bucket argument" succeeded
  check "$target_env uses plain init and auto-approved apply" calls_are "$(printf '%s init\n%s apply -auto-approve' "$target_env" "$target_env")"
done

for invalid in staging ../../bootstrap ''; do
  run_apply "$invalid"
  check "rejects unsupported environment [$invalid]" rejects 'usage:'
  check 'invalid environment calls no Terraform' calls_are ''
done
run_apply dev unexpected-bucket
check 'rejects extra arguments' rejects 'usage:'
check 'extra arguments call no Terraform' calls_are ''

rm "$FIXTURE/terraform/prod/terraform.tfvars"
run_apply
check 'preflights every input file before applying ops' rejects 'prod/terraform.tfvars'
check 'missing prod inputs call no Terraform' calls_are ''
touch "$FIXTURE/terraform/prod/terraform.tfvars"
rm "$FIXTURE/terraform/ops/terraform.tfvars"
run_apply
check 'missing ops inputs explain which file to prepare' rejects 'ops/terraform.tfvars'
check 'missing ops inputs call no Terraform' calls_are ''
run_apply dev
check 'a single environment does not need ops inputs' succeeded
touch "$FIXTURE/terraform/ops/terraform.tfvars"
rm "$FIXTURE/terraform/dev/terraform.tfvars"
run_apply dev
check 'missing dev inputs explain which file to prepare' rejects 'dev/terraform.tfvars'
check 'missing dev inputs call no Terraform' calls_are ''
touch "$FIXTURE/terraform/dev/terraform.tfvars"

GITHUB_TOKEN='' FAIL_GH=9 run_apply
check 'a failed gh auth token is explained before any change' rejects 'gh auth login'
check 'a failed gh auth token calls no Terraform' calls_are ''
GITHUB_TOKEN='' GH_AUTH_TOKEN='' run_apply
check 'an empty gh auth token is explained before any change' rejects 'gh auth login'
check 'an empty gh auth token calls no Terraform' calls_are ''
GITHUB_TOKEN='' run_apply
check 'an empty GITHUB_TOKEN is read from gh auth token' succeeded
check 'an empty GITHUB_TOKEN asks gh for auth token once' gh_called 'auth token'
check 'an empty GITHUB_TOKEN uses the token gh prints' token_is 'from-gh'
GITHUB_TOKEN='' run_apply prod
check 'Google roots do not need GITHUB_TOKEN' succeeded
check 'Google roots do not call gh' gh_called ''

FAIL_ROOT=ops FAIL_INIT=23 run_apply
check 'ops init failure propagates its exit code' test "$RUN_STATUS" -eq 23
check 'ops init failure prevents every apply' calls_are 'ops init'
FAIL_ROOT=ops FAIL_APPLY=17 run_apply
check 'ops apply failure propagates its exit code' test "$RUN_STATUS" -eq 17
check 'ops apply failure prevents environment changes' calls_are $'ops init\nops apply -auto-approve'
FAIL_ROOT=dev FAIL_INIT=23 run_apply
check 'dev init failure propagates its exit code' test "$RUN_STATUS" -eq 23
check 'dev init failure prevents dev apply and prod changes' calls_are $'ops init\nops apply -auto-approve\ndev init'
FAIL_ROOT=dev FAIL_APPLY=17 run_apply
check 'dev apply failure propagates its exit code' test "$RUN_STATUS" -eq 17
check 'dev apply failure prevents prod changes' calls_are $'ops init\nops apply -auto-approve\ndev init\ndev apply -auto-approve'
FAIL_ROOT=prod FAIL_APPLY=17 run_apply
check 'prod apply failure propagates its exit code' test "$RUN_STATUS" -eq 17
check 'prod apply failure prevents GitHub changes' calls_are $'ops init\nops apply -auto-approve\ndev init\ndev apply -auto-approve\nprod init\nprod apply -auto-approve'

finish terraform-apply
