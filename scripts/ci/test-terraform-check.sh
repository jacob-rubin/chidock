#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../.."
source scripts/ci/lib/testing.sh
init_work terraform
export WORK
export PATH="$WORK/bin:$PATH" TMPDIR="$WORK/tmp" TF_DATA_DIR="$WORK/live"
mkdir -p "$WORK"/{bin,tmp,scripts/ci,terraform/dev/.terraform,terraform/modules/sample,terraform/tests/fixtures}
cp scripts/ci/terraform-check.sh "$WORK/scripts/ci/"
touch "$WORK"/terraform/{dev,modules/sample}/main.tf
touch "$WORK"/terraform/dev/{.terraform/marker,real.tfvars,local.auto.tfvars.json,terraform.tfstate.backup,local_override.tf,override.tf.json,.terraform.lock.hcl}
touch "$WORK/terraform/tests/fixtures/sample.txt"

cat > "$WORK/bin/terraform" <<'STUB'
#!/bin/sh
set -eu
echo "$*" >> "$WORK/calls"
pwd -P > "$WORK/scratch"
test "$PWD" != "$WORK"
test -z "${TF_DATA_DIR:-}"
test -f terraform/dev/.terraform.lock.hcl
test -f terraform/tests/fixtures/sample.txt
for path in terraform/dev/.terraform/marker terraform/dev/*tfvars* terraform/dev/*tfstate* terraform/dev/*override.tf*; do
  test ! -e "$path"
done
case "$*" in
  *init*) test "$*" = "$1 init -backend=false -input=false" ;;
  -chdir=terraform/modules/*\ validate) exit 1 ;;
  *test) test -z "${FAIL_TEST:-}" ;;
esac
STUB
cat > "$WORK/bin/python3" <<'STUB'
#!/bin/sh
set -eu
test "$PWD" != "$WORK"
echo "$*" >> "$WORK/calls"
STUB
chmod +x "$WORK/bin/"*
run_check() {
  : > "$WORK/calls"
  run_capture "$WORK" sh "$WORK/scripts/ci/terraform-check.sh"
}
cleaned() { test -f "$WORK/scratch" && test ! -e "$(cat "$WORK/scratch")"; }

run_check
check 'clean copy and backend-disabled initialization' succeeded
check 'validate root with provider bindings' grep -Fq -- '-chdir=terraform/dev validate' "$WORK/calls"
for root in dev modules/sample; do
  for command in init test; do
    check "$command $root" grep -Fq -- "-chdir=terraform/$root $command" "$WORK/calls"
  done
done
check 'root wiring' grep -Fxq 'terraform/tests/test_roots.py' "$WORK/calls"
check 'scratch removed after success' cleaned
export FAIL_TEST=1
run_check
check 'test failure propagated' failed
check 'scratch removed after failure' cleaned

ci=.github/workflows/ci.yml
job=$(sed -n '/^  terraform-checks:/,$p' "$ci")
check 'history available' grep -q 'fetch-depth: 0' <<< "$job"
check 'mocked history checks run' grep -q 'python3 terraform/tests/test_state_moves.py' <<< "$job"
check 'isolation checks run' grep -q 'bash scripts/ci/test-terraform-check.sh' <<< "$job"
finish terraform
