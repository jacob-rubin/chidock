#!/usr/bin/env bash
# Credential-free checks: only the fixture's fake Terraform executable is called.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/lib/testing.sh"
init_work terraform-apply

FIXTURE="$WORK/repo with spaces"
mkdir -p "$FIXTURE/terraform/ops" "$FIXTURE/terraform/dev" "$FIXTURE/terraform/prod" "$WORK/bin"
cp "$SCRIPT_DIR/../../terraform-apply.sh" "$FIXTURE/terraform-apply.sh"
touch "$FIXTURE/terraform/ops/terraform.tfvars" "$FIXTURE/terraform/dev/terraform.tfvars" "$FIXTURE/terraform/prod/terraform.tfvars"

cat >"$WORK/bin/terraform" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
case "$1" in
  "-chdir=$EXPECTED_REPO/terraform/ops") target_env=ops ;;
  "-chdir=$EXPECTED_REPO/terraform/dev") target_env=dev ;;
  "-chdir=$EXPECTED_REPO/terraform/prod") target_env=prod ;;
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
    [ "$#" -eq 3 ] && [ "$3" = -auto-approve ] || exit 92
    [ "${FAIL_ROOT:-$target_env}" = "$target_env" ] || exit 0
    exit "${FAIL_APPLY:-0}"
    ;;
  *) exit 93 ;;
esac
STUB
chmod +x "$WORK/bin/terraform"

run_apply() {
  : >"$WORK/calls"
  run_capture "$WORK" env PATH="$WORK/bin:$PATH" STUB_DIR="$WORK" \
    EXPECTED_REPO="$FIXTURE" FAIL_INIT="${FAIL_INIT:-0}" FAIL_APPLY="${FAIL_APPLY:-0}" FAIL_ROOT="${FAIL_ROOT:-}" \
    bash "$FIXTURE/terraform-apply.sh" "$@"
}

calls_are() { [ "$(cat "$WORK/calls")" = "$1" ]; }

cd "$WORK"
run_apply
check 'no arguments applies ops and both environments without a local bootstrap root' succeeded
check 'default initializes and auto-approves ops, then dev, then prod' \
  calls_are $'ops init\nops apply -auto-approve\ndev init\ndev apply -auto-approve\nprod init\nprod apply -auto-approve'

for target_env in ops dev prod; do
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

finish terraform-apply
