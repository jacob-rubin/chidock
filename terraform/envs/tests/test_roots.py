"""Check root wiring and provider quota projects without cloud credentials."""

import hashlib
import json
from pathlib import Path
import re
import subprocess
import unittest


ENVIRONMENTS = Path(__file__).resolve().parents[1]


def resources(module):
    result = {item["address"]: item["values"] for item in module.get("resources", [])}
    for child in module.get("child_modules", []):
        result.update(resources(child))
    return result


class EnvironmentRootsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scenarios = {}
        for env in ("dev", "prod"):
            result = subprocess.run(
                ["terraform", f"-chdir={ENVIRONMENTS / env}", "test", "-json", "-verbose"],
                capture_output=True,
                text=True,
                check=False,
            )
            events = [json.loads(line) for line in result.stdout.splitlines()]
            if "EP09_SYNTHETIC_KEY_PAYLOAD" in result.stdout:
                raise AssertionError("Synthetic key payload leaked into Terraform plan/state JSON")
            if result.returncode:
                errors = [event.get("diagnostic", {}) for event in events if event["type"] == "diagnostic"]
                raise AssertionError(f"Mocked {env} scenarios failed: {errors}\n{result.stderr}")
            for event in events:
                if "test_state" in event:
                    state = event["test_state"]
                    cls.scenarios[env, event["@testrun"]] = (resources(state["root_module"]), state["outputs"])
        if set(cls.scenarios) != {(env, run) for env in ("dev", "prod") for run in ("defaults", "configured")}:
            raise AssertionError("Expected default and configured mocked state for each root")

    def test_remote_state_prefixes(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                for prefix in ("bootstrap", "ops"):
                    self.assertEqual(state[f"data.terraform_remote_state.{prefix}"]["backend"], "gcs")
                    self.assertEqual(state[f"data.terraform_remote_state.{prefix}"]["config"], {
                        "bucket": "chidock-alternate-state" if run == "configured" else "chidock-tfstate-abcd", "prefix": prefix,
                    })

    def test_project_region_and_protections(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                api = state["module.environment.google_cloud_run_v2_service.api"]
                job = state["module.environment.google_cloud_run_v2_job.refresh"]
                database = state["module.environment.google_firestore_database.default"]
                for runtime in (api, job):
                    self.assertEqual(runtime["project"], f"chidock-{env}-abcd")
                    self.assertEqual(runtime["location"], "us-east1" if run == "configured" else "us-central1")
                    self.assertEqual(runtime["deletion_protection"], env == "prod")
                self.assertEqual(api["template"][0]["scaling"][0]["max_instance_count"], 2 if env == "dev" else 5)
                self.assertEqual(database["project"], f"chidock-{env}-abcd")
                self.assertEqual(database["location_id"], "us-east1" if run == "configured" else "us-central1")
                self.assertEqual(database["delete_protection_state"], "DELETE_PROTECTION_ENABLED" if env == "prod" else "DELETE_PROTECTION_DISABLED")
                self.assertEqual(database["deletion_policy"], "ABANDON" if env == "prod" else "DELETE")

    def test_deployer_and_registry_wiring(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                deployer = f"serviceAccount:gha-deploy-{env}@chidock-ops-abcd.iam.gserviceaccount.com"
                signer = f"appcheck-smoke@chidock-{env}-abcd.iam.gserviceaccount.com"
                grant = state['module.environment.google_project_iam_member.environment["deployer_run"]']
                self.assertEqual((grant["project"], grant["member"]), (f"chidock-{env}-abcd", deployer))
                self.assertNotIn('module.environment.google_project_iam_member.environment["deployer_appcheck"]', state)
                mint = state['module.environment.google_project_iam_member.environment["appcheck_smoke_mint"]']
                self.assertEqual((mint["project"], mint["role"], mint["member"]), (f"chidock-{env}-abcd", "roles/firebaseappcheck.admin", f"serviceAccount:{signer}"))
                self.assertEqual(state["module.environment.google_service_account.appcheck_smoke"]["project"], f"chidock-{env}-abcd")
                for key, member in (("deployer", deployer), ("self", f"serviceAccount:{signer}")):
                    creator = state[f'module.environment.google_service_account_iam_member.appcheck_smoke_token_creator["{key}"]']
                    self.assertEqual((creator["role"], creator["member"]), ("roles/iam.serviceAccountTokenCreator", member))
                    self.assertIn(signer, creator["service_account_id"])
                for key in ("api", "refresh"):
                    grant = state[f'module.environment.google_service_account_iam_member.deployer_runtime["{key}"]']
                    self.assertEqual(grant["member"], deployer)
                    self.assertIn(f"@chidock-{env}-abcd.", grant["service_account_id"])
                registry = state["module.environment.google_artifact_registry_repository_iam_member.cloud_run"]
                self.assertEqual((registry["project"], registry["location"], registry["repository"]), ("chidock-ops-abcd", "us-west1", "alternate-registry") if run == "configured" else ("chidock-ops-abcd", "us-central1", "chidock"))
                number = "111111111111" if env == "dev" else "333333333333"
                self.assertEqual(registry["member"], f"serviceAccount:service-{number}@serverless-robot-prod.iam.gserviceaccount.com")
                budget = state["module.environment.google_billing_budget.env"]
                self.assertEqual(budget["budget_filter"][0]["projects"], [f"projects/{number}"])
                self.assertEqual(budget["billing_account"], "000000-000000-000000")
                self.assertEqual(budget["display_name"], f"chidock-{env}")
                channel = state["module.environment.google_monitoring_notification_channel.email"]
                self.assertEqual(channel["labels"], {"email_address": "alerts@example.com"})

    def test_configuration_reaches_runtime(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                api = state["module.environment.google_cloud_run_v2_service.api"]
                settings = {item["name"]: item["value"] for item in api["template"][0]["containers"][0]["env"]}
                configured = run == "configured"
                self.assertEqual(settings["GCP_PROJECT_ID"], f"chidock-{env}-abcd")
                self.assertEqual(settings["APP_CHECK_ENFORCED"], "true")
                self.assertEqual(settings["MAPS_PROVIDER"], "apple" if configured else "fake")
                self.assertEqual(settings["APPLE_MAPS_TEAM_ID"], "TEAM123456" if configured else "")
                self.assertEqual(settings["APPLE_MAPS_KEY_ID"], "KEY1234567" if configured else "")
                schedule = state["module.environment.google_cloud_scheduler_job.refresh"]
                self.assertEqual(schedule["paused"], not configured)
                self.assertEqual(schedule["project"], f"chidock-{env}-abcd")

    def test_refresh_cadence_and_monitoring(self):
        for (env, run), (state, outputs) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                schedule = state["module.environment.google_cloud_scheduler_job.refresh"]
                self.assertEqual(schedule["schedule"], "*/5 * * * *" if env == "dev" else "*/1 * * * *")
                self.assertEqual(schedule["name"], "station-refresh-every-minute")
                self.assertEqual(schedule["paused"], run == "defaults")
                absent = state["module.environment.google_monitoring_alert_policy.station_stale"]["conditions"][0]["condition_absent"][0]
                failed = state["module.environment.google_monitoring_alert_policy.refresh_failed"]["conditions"][0]["condition_threshold"][0]
                self.assertEqual(absent["duration"], "900s" if env == "dev" else "300s")
                self.assertEqual(failed["aggregations"][0]["alignment_period"], "1200s" if env == "dev" else "300s")
                self.assertEqual(outputs.get("refresh_interval_minutes", {}).get("value"), 5 if env == "dev" else 1)
                self.assertEqual(outputs.get("snapshot_stale_after_seconds", {}).get("value"), 900 if env == "dev" else 300)

    def test_apple_key_version_and_runtime_are_paired(self):
        address = "module.environment.google_secret_manager_secret_version.apple_maps_private_key"
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                api = state["module.environment.google_cloud_run_v2_service.api"]
                settings = {item["name"]: item["value"] for item in api["template"][0]["containers"][0]["env"]}
                self.assertTrue(address in state, "Apple key upload must use a singleton secret-version resource")
                version = state[address]
                fingerprint = state["module.environment.terraform_data.apple_maps_private_key"]
                expected = hashlib.sha256((ENVIRONMENTS / "tests/fixtures/apple-maps-key.txt").read_bytes()).hexdigest()
                self.assertEqual(fingerprint["triggers_replace"], expected)
                self.assertEqual(version["deletion_policy"], "ABANDON")
                self.assertIsNone(version.get("secret_data"))
                self.assertIsNone(version.get("secret_data_wo"))
                self.assertNotIn("EP09_SYNTHETIC_KEY_PAYLOAD", json.dumps(state))
                self.assertEqual(settings["APPLE_MAPS_KEY_SECRET"], version["name"])

    def test_all_outputs(self):
        for (env, run), (state, outputs) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                expected = {
                    "refresh_interval_minutes": 5 if env == "dev" else 1,
                    "snapshot_stale_after_seconds": 900 if env == "dev" else 300,
                    "project_id": f"chidock-{env}-abcd",
                    "api_url": state["module.environment.google_cloud_run_v2_service.api"]["uri"],
                    "firebase_ios_app_id": state["module.environment.google_firebase_apple_app.ios"]["app_id"],
                    "api_service_account": f"chidock-api@chidock-{env}-abcd.iam.gserviceaccount.com",
                    "refresh_service_account": f"chidock-refresh@chidock-{env}-abcd.iam.gserviceaccount.com",
                    "appcheck_smoke_service_account": f"appcheck-smoke@chidock-{env}-abcd.iam.gserviceaccount.com",
                    "scheduler_job_name": "station-refresh-every-minute",
                    "apple_maps_secret_id": state["module.environment.google_secret_manager_secret.apple_maps_private_key"]["id"],
                }
                self.assertEqual({name: output["value"] for name, output in outputs.items()}, expected)


class AppleMapsRotationTest(unittest.TestCase):
    def test_only_changed_key_contents_replace_the_version(self):
        module = ENVIRONMENTS.parent / "modules/environment"
        result = subprocess.run(
            ["terraform", f"-chdir={module}", "test", "-filter=tests/apple_maps.tftest.hcl", "-json", "-verbose"],
            capture_output=True, text=True, check=False,
        )
        events = [json.loads(line) for line in result.stdout.splitlines()]
        diagnostics = [event.get("diagnostic", {}).get("summary", "") for event in events if event["type"] == "diagnostic"]
        self.assertEqual(result.returncode, 0, diagnostics)
        self.assertNotIn("EP09_SYNTHETIC_KEY_PAYLOAD", result.stdout)
        states = {event["@testrun"]: resources(event["test_state"]["root_module"])
                  for event in events if "test_state" in event}
        address = "terraform_data.apple_maps_private_key"
        initial = states["uploads_and_pins_matching_key_version"][address]
        relocated = states["same_key_at_another_path"][address]
        rotated = states["rotates_and_repoints_the_api"][address]
        self.assertEqual(initial["id"], relocated["id"], "Moving unchanged key data must not replace its version")
        self.assertNotEqual(initial["id"], rotated["id"], "Changed key data must trigger replacement")
        self.assertNotEqual(initial["triggers_replace"], rotated["triggers_replace"])
        secret = "google_secret_manager_secret_version.apple_maps_private_key"
        self.assertEqual(states["uploads_and_pins_matching_key_version"][secret]["id"],
                         states["same_key_at_another_path"][secret]["id"])
        self.assertNotEqual(states["uploads_and_pins_matching_key_version"][secret]["id"],
                            states["rotates_and_repoints_the_api"][secret]["id"])


class ProviderQuotaProjectsTest(unittest.TestCase):
    # Mocked providers do not enforce API enablement in the quota project.
    def provider_config(self, env, provider, alias=None):
        source = (ENVIRONMENTS / env / "main.tf").read_text()
        alias_pattern = rf'\s+alias\s*=\s*"{re.escape(alias)}"' if alias else ""
        block = re.search(rf'(?ms)^provider "{re.escape(provider)}" \{{{alias_pattern}\n(.*?)^\}}', source)
        self.assertIsNotNone(block, f"Missing {provider} provider with alias {alias} in {env}")
        return block.group(1)

    def test_firebase_uses_environment_quota_project(self):
        for env in ("dev", "prod"):
            with self.subTest(env=env):
                provider = self.provider_config(env, "google-beta")
                self.assertRegex(provider, r"(?m)^\s*project\s*=\s*local\.project_id\s*$")
                self.assertRegex(provider, r"(?m)^\s*user_project_override\s*=\s*true\s*$")
                self.assertRegex(provider, r"(?m)^\s*billing_project\s*=\s*local\.project_id\s*$")

    def test_google_uses_environment_quota_project(self):
        for env in ("dev", "prod"):
            with self.subTest(env=env):
                provider = self.provider_config(env, "google")
                self.assertRegex(provider, r"(?m)^\s*project\s*=\s*local\.project_id\s*$")
                self.assertRegex(provider, r"(?m)^\s*billing_project\s*=\s*local\.project_id\s*$")

    def test_cross_project_resources_use_ops_quota_project(self):
        for env in ("dev", "prod"):
            with self.subTest(env=env):
                provider = self.provider_config(env, "google", "ops")
                self.assertRegex(provider, r"(?m)^\s*project\s*=\s*local\.ops_project_id\s*$")
                self.assertRegex(provider, r"(?m)^\s*billing_project\s*=\s*local\.ops_project_id\s*$")
                source = (ENVIRONMENTS / env / "main.tf").read_text()
                self.assertRegex(source, r"(?m)^\s*google\.ops\s*=\s*google\.ops\s*$")
        for filename in ("budget.tf", "iam.tf"):
            source = (ENVIRONMENTS.parent / "modules/environment" / filename).read_text()
            self.assertRegex(source, r"(?m)^\s*provider\s*=\s*google\.ops\s*$")


class LoggingPrivacyTest(unittest.TestCase):
    def test_api_platform_request_logs_are_excluded(self):
        source = (ENVIRONMENTS.parent / "modules/environment/monitoring.tf").read_text()
        self.assertIn('resource "google_logging_project_exclusion" "api_requests"', source)
        self.assertRegex(source, r'(?m)^\s*name\s*=\s*"chidock-api-platform-requests"\s*$')
        self.assertIn('resource.labels.service_name = \\"chidock-api\\"', source)
        self.assertIn('log_id(\\"run.googleapis.com/requests\\")', source)
        self.assertRegex(source, r"(?m)^\s*disabled\s*=\s*false\s*$")


class EnvironmentBackendsTest(unittest.TestCase):
    def test_backends_declare_existing_bucket_and_distinct_prefixes(self):
        for env in ("dev", "prod"):
            with self.subTest(env=env):
                backend = (ENVIRONMENTS / env / "backend.tf").read_text()
                self.assertRegex(backend, r'backend\s+"gcs"\s*\{')
                self.assertRegex(backend, r'(?m)^\s*bucket\s*=\s*"chidock-tfstate-ef32"\s*$')
                self.assertRegex(backend, rf'(?m)^\s*prefix\s*=\s*"envs/{env}"\s*$')

    def test_ops_backend_declares_existing_bucket(self):
        backend = (ENVIRONMENTS.parent / "ops" / "backend.tf").read_text()
        self.assertRegex(backend, r'backend\s+"gcs"\s*\{')
        self.assertRegex(backend, r'(?m)^\s*bucket\s*=\s*"chidock-tfstate-ef32"\s*$')
        self.assertRegex(backend, r'(?m)^\s*prefix\s*=\s*"ops"\s*$')


if __name__ == "__main__":
    unittest.main(verbosity=2)
