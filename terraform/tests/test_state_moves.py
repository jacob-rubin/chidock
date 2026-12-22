"""Prove that applying the current configuration over applied state changes only what it should.

Each scenario applies an earlier configuration with mocked providers, then plans the current
configuration against the same state. Nothing is moved in place. Delivery, storage, and module layout
changes may retire only the expected resources.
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
# Last main commit applied with Cloud Build and Cloud Deploy (EP-15 Milestone 2 removes them).
DELIVERY_BASELINE = "ab8b615"

PROVIDERS = """
terraform {
  required_providers {
    google      = { source = "hashicorp/google", version = "~> 7.0" }
    google-beta = { source = "hashicorp/google-beta", version = "~> 7.0" }
  }
}
"""

# Terraform destroys the retired delivery resources. The APIs stay enabled (disable_on_destroy = false).
OPS_DESTROYED_MODULES = ("triggers", "github_connection", "github_token", "cloud_build_accounts", "cloud_deploy_accounts", "iam", "cloud_deploy_pipeline", "source_bucket", "artifact_bucket")
OPS_RETIRED_APIS = {f'module.apis.google_project_service.this["{api}.googleapis.com"]' for api in ("cloudbuild", "clouddeploy", "secretmanager")}

# The provider validates IAM members' account names even when mocked.
MOCK_ACCOUNT = """
  mock_resource "google_service_account" {
    defaults = {
      name  = "projects/chidock-mock/serviceAccounts/mock-account@chidock-mock.iam.gserviceaccount.com"
      email = "mock-account@chidock-mock.iam.gserviceaccount.com"
    }
  }
"""


def environment_delivery_retired(env):
    iam = "module.environment.module.iam"
    ops_iam = "module.environment.module.ops_iam"
    retired = {
        f'{iam}.google_project_iam_member.this["cloud_deploy_run"]',
        f'{iam}.google_service_account_iam_member.this["cloud_deploy_acts_as_api"]',
        f'{iam}.google_service_account_iam_member.this["cloud_deploy_acts_as_refresh"]',
        f'{iam}.google_service_account_iam_member.this["appcheck_smoke_cloud_deploy"]',
        f'{ops_iam}.google_project_iam_member.this["roles/clouddeploy.jobRunner"]',
        f'{ops_iam}.google_project_iam_member.this["roles/logging.logWriter"]',
        f'{ops_iam}.google_artifact_registry_repository_iam_member.this["cloud_deploy"]',
    }
    if env == "dev":
        retired.add(f'{iam}.google_project_iam_member.this["cloud_deploy_e2e_read"]')
    return retired


REPLACED_ENVIRONMENT_IAM = {
    'module.environment.module.iam.google_project_iam_member.this["api_read"]',
    'module.environment.module.iam.google_project_iam_member.this["refresh_write"]',
    'module.environment.module.iam.google_project_iam_member.this["deployer_run"]',
    'module.environment.module.iam.google_project_iam_member.this["appcheck_smoke_mint"]',
    'module.environment.module.iam.google_service_account_iam_member.this["deployer_acts_as_api"]',
    'module.environment.module.iam.google_service_account_iam_member.this["deployer_acts_as_refresh"]',
    'module.environment.module.iam.google_service_account_iam_member.this["appcheck_smoke_deployer"]',
    'module.environment.module.iam.google_service_account_iam_member.this["appcheck_smoke_self"]',
    'module.environment.module.iam.google_service_account_iam_member.this["appcheck_smoke_owner"]',
    'module.environment.module.ops_iam.google_artifact_registry_repository_iam_member.this["cloud_run_agent"]',
}
REPLACED_ENVIRONMENT_IAM_DEV = REPLACED_ENVIRONMENT_IAM | {
    'module.environment.module.iam.google_project_iam_member.this["deployer_e2e_read"]',
}
CREATED_ENVIRONMENT_IAM = {
    'module.environment.google_project_iam_member.cloudsql_client["api"]',
    'module.environment.google_project_iam_member.cloudsql_instance_user["api"]',
    'module.environment.google_project_iam_member.cloudsql_client["refresh"]',
    'module.environment.google_project_iam_member.cloudsql_instance_user["refresh"]',
    "module.environment.google_project_iam_member.deployer_run_developer",
    "module.environment.google_project_iam_member.appcheck_signer_admin",
    'module.environment.google_project_iam_member.cloudsql_client["owner"]',
    'module.environment.google_project_iam_member.cloudsql_instance_user["owner"]',
    'module.environment.google_service_account_iam_member.deployer_acts_as["api"]',
    'module.environment.google_service_account_iam_member.deployer_acts_as["refresh"]',
    'module.environment.google_service_account_iam_member.signer_token_creator["deployer"]',
    'module.environment.google_service_account_iam_member.signer_token_creator["signer"]',
    'module.environment.google_service_account_iam_member.signer_token_creator["owner"]',
    "module.environment.google_artifact_registry_repository_iam_member.cloud_run_service_agent",
}
CREATED_DATABASE = {
    'module.environment.module.apis.google_project_service.this["sqladmin.googleapis.com"]',
    "module.environment.module.cloud_sql.google_sql_database_instance.this",
    "module.environment.module.cloud_sql.google_sql_database.this",
    'module.environment.module.cloud_sql.google_sql_user.iam["api"]',
    'module.environment.module.cloud_sql.google_sql_user.iam["refresh"]',
    "module.environment.module.cloud_sql.google_sql_user.owner",
}
CREATED_DEV_CLI_DEPLOY = {
    'module.cli_apis.google_project_service.this["cloudbuild.googleapis.com"]',
    'module.cli_apis.google_project_service.this["artifactregistry.googleapis.com"]',
    'module.cli_apis.google_project_service.this["storage.googleapis.com"]',
    'module.cli_service_accounts.google_service_account.this["cli_deploy"]',
    "module.artifact_registry.google_artifact_registry_repository.this",
    "google_storage_bucket.cli_build",
    "google_storage_bucket_iam_member.cli_build_object_admin",
    "google_storage_bucket_iam_member.cli_build_bucket_reader",
    'google_project_iam_member.cli_deploy["roles/run.developer"]',
    'google_project_iam_member.cli_deploy["roles/cloudbuild.builds.editor"]',
    'google_project_iam_member.cli_deploy["roles/logging.logWriter"]',
    "google_service_account_iam_member.owner_impersonates_cli_deploy",
    'google_service_account_iam_member.cli_deploy_acts_as["self"]',
    'google_service_account_iam_member.cli_deploy_acts_as["api"]',
    'google_service_account_iam_member.cli_deploy_acts_as["refresh"]',
    "google_artifact_registry_repository_iam_member.cli_deploy_registry_writer",
    "google_artifact_registry_repository_iam_member.dev_cloud_run_cli_registry_reader",
}


def run_harness(harness, test_file):
    """Run a baseline apply and a current plan; return the baseline state addresses and the plan changes."""
    (harness / "tests").mkdir(parents=True)
    (harness / "main.tf").write_text(PROVIDERS)
    (harness / "tests" / "moves.tftest.hcl").write_text(textwrap.dedent(test_file))
    init = subprocess.run(["terraform", f"-chdir={harness}", "init", "-input=false", "-no-color"],
                          capture_output=True, text=True, check=False)
    if init.returncode:
        raise AssertionError(init.stdout + init.stderr)
    result = subprocess.run(["terraform", f"-chdir={harness}", "test", "-json", "-verbose", "-no-color"],
                            capture_output=True, text=True, check=False)
    events = [json.loads(line) for line in result.stdout.splitlines()]
    if result.returncode:
        raise AssertionError([e["diagnostic"]["summary"] for e in events if e["type"] == "diagnostic"][:5])
    states = [e["test_state"] for e in events if "test_state" in e and e.get("@testrun") == "baseline"]
    plans = [e["test_plan"] for e in events if e["type"] == "test_plan" and e.get("@testrun") == "current"]
    if len(states) != 1 or len(plans) != 1:
        raise AssertionError("expected one baseline state and one current plan")

    def addresses(module):
        found = {item["address"] for item in module.get("resources", [])}
        for child in module.get("child_modules", []):
            found |= addresses(child)
        return found

    return addresses(states[0]["root_module"]), plans[0]["resource_changes"]


def changes_by_action(changes):
    result = {}
    for change in changes:
        result.setdefault(tuple(change["change"]["actions"]), set()).add(change["address"])
    return result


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

    def test_environment_resources_are_not_moved(self):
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
                firestore_delete_protection    = false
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
                deployer_service_account_email = "github-deploy-dev@chidock-ops-abcd.iam.gserviceaccount.com"
                database_deletion_protection   = false
                apple_team_id                  = "ABCDE12345"
              }}
            }}
        """)
        moved = [change["address"] for change in changes if "previous_address" in change]
        self.assertEqual(moved, [])


class TerraformStyleTest(unittest.TestCase):
    def test_no_removed_moved_or_import_blocks(self):
        offenders = []
        for path in TERRAFORM.rglob("*.tf"):
            if any(part == ".terraform" for part in path.parts):
                continue
            for number, line in enumerate(path.read_text().splitlines(), start=1):
                stripped = line.strip()
                if stripped.startswith(("removed {", "moved {", "import {")):
                    offenders.append(f"{path.relative_to(TERRAFORM)}:{number}")
        self.assertEqual(offenders, [])

    def test_no_comments_and_one_locals_block(self):
        comments = []
        extra_locals = []
        paths = list(TERRAFORM.rglob("*.tf")) + list(TERRAFORM.rglob("*.tftest.hcl"))
        for path in paths:
            if any(part == ".terraform" for part in path.parts) or path.name.endswith(".lock.hcl"):
                continue
            lines = path.read_text().splitlines()
            locals_blocks = 0
            for number, line in enumerate(lines, start=1):
                stripped = line.strip()
                if stripped.startswith("#") or stripped.startswith("//"):
                    comments.append(f"{path.relative_to(TERRAFORM)}:{number}")
                if stripped == "locals {":
                    locals_blocks += 1
            if locals_blocks > 1:
                extra_locals.append(f"{path.relative_to(TERRAFORM)}:{locals_blocks}")
        self.assertEqual(comments, [])
        self.assertEqual(extra_locals, [])


class DeliveryRemovalTest(unittest.TestCase):
    """Check the exact cutover from Cloud Build and Cloud Deploy to the current layout."""

    @classmethod
    def setUpClass(cls):
        cls.work = tempfile.TemporaryDirectory()
        cls.root = Path(cls.work.name).resolve()
        (cls.root / "old").mkdir()
        # The baseline ops root reads its build and release files from deploy/.
        archive = subprocess.run(["git", "-C", str(REPO), "archive", DELIVERY_BASELINE, "terraform", "deploy"],
                                 capture_output=True, check=True)
        subprocess.run(["tar", "-x", "-C", str(cls.root / "old")], input=archive.stdout, check=True)
        (cls.root / "new").symlink_to(REPO)

    @classmethod
    def tearDownClass(cls):
        cls.work.cleanup()

    def test_ops_retires_delivery_and_inlines_deployer_grants(self):
        token = self.root / "old/terraform/tests/fixtures/github-token.txt"
        baseline, changes = run_harness(self.root / "ops", f"""
            mock_provider "google" {{{MOCK_ACCOUNT}}}
            mock_provider "google-beta" {{}}

            variables {{
              github_repository_id = 111111111
              github_owner_id      = 222222222
            }}

            run "baseline" {{
              state_key = "ops"
              module {{
                source = "../old/terraform/ops"
              }}
              variables {{
                github_app_installation_id = 12345678
                github_token_file          = "{token}"
              }}
            }}

            run "current" {{
              state_key = "ops"
              command   = plan
              module {{
                source = "../new/terraform/ops"
              }}
            }}
        """)

        def under(modules):
            return {address for address in baseline if address.split(".")[1].split("[")[0] in modules}

        destroyed = under(OPS_DESTROYED_MODULES) | OPS_RETIRED_APIS
        for address in ('module.triggers.google_cloudbuild_trigger.this["main"]', "module.github_connection.google_cloudbuildv2_connection.this",
                        "module.github_token.google_secret_manager_secret.this", 'module.cloud_deploy_accounts.google_service_account.this["prod"]'):
            self.assertIn(address, destroyed)
        for address in ("module.cloud_deploy_pipeline.google_clouddeploy_delivery_pipeline.this",
                        "module.source_bucket.google_storage_bucket.this", "module.artifact_bucket.google_storage_bucket.this"):
            self.assertIn(address, destroyed)
        actions = changes_by_action(changes)
        self.assertEqual(actions.pop(("delete",), set()), destroyed | {
            'module.deployer_iam.google_service_account_iam_member.this["dev_workload_identity"]',
            'module.deployer_iam.google_service_account_iam_member.this["prod_workload_identity"]',
            'module.deployer_iam.google_artifact_registry_repository_iam_member.this["dev_registry"]',
            'module.deployer_iam.google_artifact_registry_repository_iam_member.this["prod_registry"]',
        })
        self.assertEqual(actions.pop(("create",), set()), {
            'google_service_account_iam_member.github["dev"]',
            'google_service_account_iam_member.github["prod"]',
            "google_artifact_registry_repository_iam_member.dev_writer",
            "google_artifact_registry_repository_iam_member.prod_reader",
        })
        # EP-19 moved prod delivery into the push workflow. Only its trigger and workflow changed.
        prod = 'module.workload_identity["prod"].google_iam_workload_identity_pool_provider.this'
        self.assertEqual(actions.pop(("update",), set()), {prod})
        change = next(item["change"] for item in changes if item["address"] == prod)
        expected = change["before"].copy()
        expected["attribute_condition"] = (
            expected["attribute_condition"]
            .replace("assertion.event_name == 'workflow_dispatch'", "assertion.event_name == 'push'")
            .replace("/workflows/promote-prod.yml@", "/workflows/deploy-dev.yml@")
        )
        self.assertEqual(change["after"], expected)
        self.assertEqual(set(actions), {("no-op",)}, "every remaining resource must be unchanged")

    def test_environments_retire_delivery_and_switch_storage(self):
        for env in ("dev", "prod"):
            with self.subTest(env=env):
                key = self.root / "old/terraform/tests/fixtures/apple-maps-key.txt"
                deployers = f'{{ dev = "github-deploy-dev@chidock-ops-ef32.iam.gserviceaccount.com", prod = "github-deploy-prod@chidock-ops-ef32.iam.gserviceaccount.com" }}'
                baseline, changes = run_harness(self.root / env, f"""
                    mock_provider "google" {{{MOCK_ACCOUNT}}}
                    mock_provider "google" {{
                      alias = "ops"
                    }}
                    mock_provider "google-beta" {{}}

                    variables {{
                      billing_account_id          = "000000-000000-000000"
                      alert_email                 = "alerts@example.com"
                      appcheck_smoke_owner_email  = "owner@example.com"
                      apple_maps_private_key_file = "{key}"
                    }}

                    run "baseline" {{
                      state_key = "{env}"
                      module {{
                        source = "../old/terraform/{env}"
                      }}
                      override_data {{
                        target = data.terraform_remote_state.ops
                        values = {{
                          outputs = {{
                            artifact_registry_repository_id         = "chidock"
                            artifact_registry_location              = "us-central1"
                            deployer_service_accounts               = {deployers}
                            cloud_deploy_execution_service_accounts = {{ dev = "clouddeploy-dev@chidock-ops-ef32.iam.gserviceaccount.com", prod = "clouddeploy-prod@chidock-ops-ef32.iam.gserviceaccount.com" }}
                            cloud_deploy_target_names               = {{ dev = "chidock-dev", prod = "chidock-prod" }}
                            cloud_deploy_artifact_storage           = "gs://chidock-deploy-artifacts-chidock-ops-ef32"
                            cloud_deploy_parameter_rules            = {{ required = ["ENV"], release_only = ["REFRESH_JOB_IMAGE"] }}
                          }}
                        }}
                      }}
                    }}

                    run "current" {{
                      state_key = "{env}"
                      command   = plan
                      module {{
                        source = "../new/terraform/{env}"
                      }}
                      variables {{
                        apple_team_id = "ABCDE12345"
                      }}
                    }}
                """)
                actions = changes_by_action(changes)
                deleted = actions.pop(("delete",), set())
                created = actions.pop(("create",), set())
                self.assertEqual(actions.pop(("update",), set()), {
                    "module.environment.module.cloud_run.google_cloud_run_v2_service.api",
                    "module.environment.module.firebase.google_firebase_apple_app.ios",
                    "module.environment.module.monitoring.google_logging_metric.snapshot_written",
                    "module.environment.module.monitoring.google_monitoring_alert_policy.refresh_failed",
                    "module.environment.module.monitoring.google_monitoring_alert_policy.station_stale",
                })
                self.assertEqual(set(actions), {("no-op",)}, "every remaining resource must be unchanged")
                replaced = REPLACED_ENVIRONMENT_IAM_DEV if env == "dev" else REPLACED_ENVIRONMENT_IAM
                retired_storage = {address for address in baseline if address.startswith("module.environment.module.firestore.")}
                self.assertEqual(len(retired_storage), 4)
                self.assertEqual(deleted, environment_delivery_retired(env) | replaced | retired_storage | {
                    "module.environment.module.scheduler.google_cloud_scheduler_job.refresh",
                    "module.environment.module.budget.google_billing_budget.this",
                    "module.environment.module.cloud_deploy_target.google_clouddeploy_target.this",
                    'module.environment.module.apis.google_project_service.this["firestore.googleapis.com"]',
                    "module.environment.module.cloud_run.google_cloud_run_v2_job.refresh",
                    "module.environment.module.cloud_run.google_cloud_run_v2_job_iam_member.scheduler",
                })
                expected_created = CREATED_ENVIRONMENT_IAM | CREATED_DATABASE | {
                    "module.environment.google_cloud_scheduler_job.refresh",
                    "module.environment.google_billing_budget.monthly",
                    "module.environment.module.cloud_run.google_cloud_run_v2_service.refresh",
                    "module.environment.module.cloud_run.google_cloud_run_v2_service_iam_member.refresh_invoker",
                    'module.environment.module.apis.google_project_service.this["bigquery.googleapis.com"]',
                    "module.environment.module.bigquery.google_bigquery_dataset.history",
                    "module.environment.module.bigquery.google_bigquery_table.history",
                    "module.environment.module.bigquery.google_bigquery_dataset_iam_member.writer",
                    "module.environment.module.firebase.google_firebase_app_check_app_attest_config.ios",
                }
                if env == "dev":
                    expected_created |= CREATED_DEV_CLI_DEPLOY
                self.assertEqual(created, expected_created)


if __name__ == "__main__":
    unittest.main(verbosity=2)
