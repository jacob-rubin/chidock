"""Prove the module split moves applied environment resources instead of replacing them.

The scenario applies the last applied configuration with mocked providers, then plans the current
configuration against the same state. Ops has already been applied after the split, so only the
environments still depend on moved blocks. Every resource that still exists must be a no-op move; only
the listed resources may be deleted.
"""

import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import textwrap
import unittest


TERRAFORM = Path(__file__).resolve().parents[1]
REPO = TERRAFORM.parent
# Last main commit whose environment configuration was applied before the module split.
BASELINE = "077a799"

PROVIDERS = """
terraform {
  required_providers {
    google      = { source = "hashicorp/google", version = "~> 7.0" }
    google-beta = { source = "hashicorp/google-beta", version = "~> 7.0" }
  }
}
"""

ENVIRONMENT_RETIRED = {
    # The GitHub Actions deployer grants that Cloud Deploy execution-account grants replace.
    'google_project_iam_member.environment["deployer_run"]',
    'google_service_account_iam_member.deployer_runtime["api"]',
    'google_service_account_iam_member.deployer_runtime["refresh"]',
    'google_service_account_iam_member.appcheck_smoke_token_creator["deployer"]',
}

class StateMovesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.work = tempfile.TemporaryDirectory()
        root = Path(cls.work.name).resolve()
        cls.root = root
        (root / "old").mkdir()
        archive = subprocess.run(["git", "-C", str(REPO), "archive", BASELINE, "terraform"],
                                 capture_output=True, check=True)
        subprocess.run(["tar", "-x", "-C", str(root / "old")], input=archive.stdout, check=True)
        shutil.copytree(TERRAFORM, root / "new" / "terraform",
                        ignore=shutil.ignore_patterns(".terraform", "*.tfvars", "*.tfstate*"))

    @classmethod
    def tearDownClass(cls):
        cls.work.cleanup()

    def plan_after_baseline(self, name, test_file):
        harness = self.root / name
        (harness / "tests").mkdir(parents=True)
        (harness / "main.tf").write_text(PROVIDERS)
        (harness / "tests" / "moves.tftest.hcl").write_text(textwrap.dedent(test_file))
        init = subprocess.run(["terraform", f"-chdir={harness}", "init", "-input=false", "-no-color"],
                              capture_output=True, text=True, check=False)
        self.assertEqual(init.returncode, 0, init.stdout + init.stderr)
        result = subprocess.run(["terraform", f"-chdir={harness}", "test", "-json", "-verbose", "-no-color"],
                                capture_output=True, text=True, check=False)
        events = [json.loads(line) for line in result.stdout.splitlines()]
        diagnostics = [e["diagnostic"] for e in events if e["type"] == "diagnostic"]
        self.assertEqual(result.returncode, 0, diagnostics)
        plans = [e["test_plan"] for e in events if e["type"] == "test_plan" and e.get("@testrun") == "current"]
        self.assertEqual(len(plans), 1, "expected one plan for the current configuration")
        return plans[0]["resource_changes"]

    def assert_moves_in_place(self, changes, retired):
        deleted = {c["address"] for c in changes if "delete" in c["change"]["actions"]}
        self.assertEqual(deleted, retired, "only retired resources may be deleted or replaced")
        moved = [c for c in changes if "previous_address" in c]
        self.assertTrue(moved, "expected moved resources")
        for change in moved:
            with self.subTest(address=change["address"]):
                self.assertEqual(change["change"]["actions"], ["no-op"], change["previous_address"])
        return {c["previous_address"]: c["address"] for c in moved}

    def test_environment_resources_move_in_place(self):
        key = self.root / "new/terraform/tests/fixtures/apple-maps-key.txt"
        changes = self.plan_after_baseline("environment", f"""
            mock_provider "google" {{}}
            mock_provider "google" {{
              alias = "ops"
            }}
            mock_provider "google-beta" {{}}

            variables {{
              env                             = "dev"
              project_id                      = "chidock-dev-abcd"
              project_number                  = "111111111111"
              ops_project_id                  = "chidock-ops-abcd"
              artifact_registry_repository_id = "chidock"
              artifact_registry_location      = "us-central1"
              billing_account_id              = "000000-000000-000000"
              alert_email                     = "alerts@example.com"
              appcheck_smoke_owner_email      = "owner@example.com"
              api_max_instances               = 2
              firestore_delete_protection     = false
              apple_maps_private_key_file     = "{key}"
            }}

            run "baseline" {{
              state_key = "environment"
              module {{
                source = "../old/terraform/modules/environment"
              }}
              providers = {{
                google      = google
                google.ops  = google.ops
                google-beta = google-beta
              }}
              variables {{
                deployer_service_account_email = "gha-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
                # Both environments were applied with the schedule running, which is now the only behavior.
                refresh_schedule_enabled       = true
              }}
              override_resource {{
                target = google_service_account.runtime
                values = {{
                  name  = "projects/chidock-dev-abcd/serviceAccounts/runtime@chidock-dev-abcd.iam.gserviceaccount.com"
                  email = "runtime@chidock-dev-abcd.iam.gserviceaccount.com"
                }}
              }}
              override_resource {{
                target = google_service_account.appcheck_smoke
                values = {{
                  name  = "projects/chidock-dev-abcd/serviceAccounts/appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
                  email = "appcheck-smoke@chidock-dev-abcd.iam.gserviceaccount.com"
                }}
              }}
            }}

            run "current" {{
              state_key = "environment"
              command   = plan
              module {{
                source = "../new/terraform/modules/environment"
              }}
              providers = {{
                google      = google
                google.ops  = google.ops
                google-beta = google-beta
              }}
              variables {{
                cloud_deploy_execution_service_account_email = "clouddeploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
                deployer_service_account_email               = "github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
                cloud_deploy_target_name                     = "chidock-dev"
                cloud_deploy_artifact_storage                = "gs://chidock-deploy-artifacts-chidock-ops-abcd"
                cloud_deploy_required_parameters             = ["ENV", "GCP_PROJECT_ID"]
                cloud_deploy_release_only_parameters         = ["REFRESH_JOB_IMAGE"]
              }}
            }}
        """)
        moves = self.assert_moves_in_place(changes, ENVIRONMENT_RETIRED)
        for previous, current in {
            "google_firestore_database.default": "module.firestore.google_firestore_database.default",
            "google_cloud_run_v2_service.api": "module.cloud_run.google_cloud_run_v2_service.api",
            "google_secret_manager_secret_version.apple_maps_private_key": "module.apple_maps_key.google_secret_manager_secret_version.this",
            'google_service_account.runtime["api"]': 'module.service_accounts.google_service_account.this["api"]',
            "google_billing_budget.env": "module.budget.google_billing_budget.this",
        }.items():
            self.assertEqual(moves.get(previous), current)
        self.assertEqual(len(moves), 39)


if __name__ == "__main__":
    unittest.main(verbosity=2)
