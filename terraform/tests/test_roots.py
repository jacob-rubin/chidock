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

    def test_roots_do_not_read_remote_state(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                remote = [address for address in state if address.startswith("data.terraform_remote_state.")]
                self.assertEqual(remote, [], "Environment roots hardcode ops values instead of reading ops state")

    def test_project_region_and_protections(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                api = state["module.environment.module.cloud_run.google_cloud_run_v2_service.api"]
                refresh = state["module.environment.module.cloud_run.google_cloud_run_v2_service.refresh"]
                database = state["module.environment.module.cloud_sql.google_sql_database_instance.this"]
                for runtime in (api, refresh):
                    self.assertEqual(runtime["project"], f"chidock-{env}-ef32")
                    self.assertEqual(runtime["location"], "us-central1")
                    self.assertEqual(runtime["deletion_protection"], env == "prod")
                self.assertEqual(api["template"][0]["scaling"][0]["min_instance_count"], 0 if env == "dev" else 1)
                self.assertEqual(api["template"][0]["scaling"][0]["max_instance_count"], 2 if env == "dev" else 5)
                probe = api["template"][0]["containers"][0]["startup_probe"][0]
                self.assertEqual(probe["http_get"], [])
                self.assertEqual(probe["tcp_socket"][0]["port"], 8080)
                self.assertEqual(probe["failure_threshold"], 1)
                self.assertEqual(probe["timeout_seconds"], 240)
                self.assertEqual(probe["period_seconds"], 240)
                self.assertEqual(refresh["name"], "chidock-refresh")
                self.assertEqual(refresh["ingress"], "INGRESS_TRAFFIC_INTERNAL_ONLY")
                template = refresh["template"][0]
                self.assertEqual(template["max_instance_request_concurrency"], 1)
                self.assertEqual(template["timeout"], "50s")
                self.assertEqual(template["scaling"][0]["min_instance_count"], 0)
                self.assertEqual(template["scaling"][0]["max_instance_count"], 1)
                container = template["containers"][0]
                self.assertEqual(container["image"], "us-docker.pkg.dev/cloudrun/container/hello")
                self.assertEqual(container["resources"][0]["limits"], {"cpu": "1", "memory": "512Mi"})
                self.assertTrue(container["resources"][0]["cpu_idle"])
                self.assertTrue(container["resources"][0]["startup_cpu_boost"])
                self.assertEqual(database["project"], f"chidock-{env}-ef32")
                self.assertEqual(database["region"], "us-central1")
                self.assertEqual(database["database_version"], "POSTGRES_18")
                self.assertEqual(database["deletion_protection"], env == "prod")
                self.assertEqual(database["settings"][0]["deletion_protection_enabled"], env == "prod")
                self.assertEqual(database["settings"][0]["tier"], "db-f1-micro")

    def test_history_dataset_and_writer(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                dataset = state["module.environment.module.bigquery.google_bigquery_dataset.history"]
                table = state["module.environment.module.bigquery.google_bigquery_table.history"]
                writer = state["module.environment.module.bigquery.google_bigquery_dataset_iam_member.writer"]
                self.assertEqual(dataset["project"], f"chidock-{env}-ef32")
                self.assertEqual(dataset["location"], "us-central1")
                self.assertFalse(table["deletion_protection"])
                self.assertEqual(writer["role"], "roles/bigquery.dataEditor")
                self.assertEqual(writer["member"], f"serviceAccount:chidock-refresh@chidock-{env}-ef32.iam.gserviceaccount.com")

    def test_github_deployer_wiring(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                deployer = f"serviceAccount:github-deploy-{env}@chidock-ops-ef32.iam.gserviceaccount.com"
                deploy = state["module.environment.google_project_iam_member.deployer_run_developer"]
                self.assertEqual((deploy["project"], deploy["role"], deploy["member"]), (f"chidock-{env}-ef32", "roles/run.developer", deployer))
                for name, account, role in (
                    ('deployer_acts_as["api"]', "chidock-api", "roles/iam.serviceAccountUser"),
                    ('deployer_acts_as["refresh"]', "chidock-refresh", "roles/iam.serviceAccountUser"),
                    ('signer_token_creator["deployer"]', "appcheck-smoke", "roles/iam.serviceAccountTokenCreator"),
                ):
                    grant = state[f"module.environment.google_service_account_iam_member.{name}"]
                    self.assertEqual((grant["role"], grant["member"]), (role, deployer))
                    self.assertIn(f"{account}@chidock-{env}-ef32.", grant["service_account_id"])
                deployer_grants = sorted(address for address, values in state.items() if values.get("member") == deployer)
                self.assertEqual(len(deployer_grants), 4, deployer_grants)

    def test_signer_and_registry_wiring(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                signer = f"appcheck-smoke@chidock-{env}-ef32.iam.gserviceaccount.com"
                mint = state["module.environment.google_project_iam_member.appcheck_signer_admin"]
                self.assertEqual((mint["project"], mint["role"], mint["member"]), (f"chidock-{env}-ef32", "roles/firebaseappcheck.admin", f"serviceAccount:{signer}"))
                self.assertEqual(state['module.environment.module.service_accounts.google_service_account.this["appcheck_smoke"]']["project"], f"chidock-{env}-ef32")
                creator = state['module.environment.google_service_account_iam_member.signer_token_creator["signer"]']
                self.assertEqual((creator["role"], creator["member"]), ("roles/iam.serviceAccountTokenCreator", f"serviceAccount:{signer}"))
                self.assertIn(signer, creator["service_account_id"])
                iam_addresses = sorted(
                    address for address in state
                    if address.startswith("module.environment.google_project_iam_member.")
                    or address.startswith("module.environment.google_service_account_iam_member.")
                    or address.startswith("module.environment.google_artifact_registry_repository_iam_member.")
                )
                expected_iam = [
                    "module.environment.google_artifact_registry_repository_iam_member.cloud_run_service_agent",
                    'module.environment.google_project_iam_member.cloudsql_client["api"]',
                    'module.environment.google_project_iam_member.cloudsql_instance_user["api"]',
                    "module.environment.google_project_iam_member.appcheck_signer_admin",
                    'module.environment.google_project_iam_member.cloudsql_client["owner"]',
                    'module.environment.google_project_iam_member.cloudsql_instance_user["owner"]',
                    "module.environment.google_project_iam_member.deployer_run_developer",
                    'module.environment.google_project_iam_member.cloudsql_client["refresh"]',
                    'module.environment.google_project_iam_member.cloudsql_instance_user["refresh"]',
                    'module.environment.google_service_account_iam_member.deployer_acts_as["api"]',
                    'module.environment.google_service_account_iam_member.deployer_acts_as["refresh"]',
                    'module.environment.google_service_account_iam_member.signer_token_creator["deployer"]',
                    'module.environment.google_service_account_iam_member.signer_token_creator["owner"]',
                    'module.environment.google_service_account_iam_member.signer_token_creator["signer"]',
                ]
                self.assertEqual(iam_addresses, sorted(expected_iam))
                for name, role in (
                    ('cloudsql_client["owner"]', "roles/cloudsql.client"),
                    ('cloudsql_instance_user["owner"]', "roles/cloudsql.instanceUser"),
                ):
                    grant = state[f"module.environment.google_project_iam_member.{name}"]
                    self.assertEqual((grant["project"], grant["role"], grant["member"]),
                                     (f"chidock-{env}-ef32", role, "user:jacob.rubin18@gmail.com"))
                owner = state["module.environment.module.cloud_sql.google_sql_user.owner"]
                self.assertEqual((owner["name"], owner["type"], owner["database_roles"]),
                                 ("jacob.rubin18@gmail.com", "CLOUD_IAM_USER", ["cloudsqlsuperuser"]))
                for key in ("api", "refresh"):
                    workload = state[f'module.environment.module.cloud_sql.google_sql_user.iam["{key}"]']
                    self.assertIsNone(workload.get("database_roles"))
                registry = state["module.environment.google_artifact_registry_repository_iam_member.cloud_run_service_agent"]
                self.assertEqual((registry["project"], registry["location"], registry["repository"]), ("chidock-ops-ef32", "us-central1", "chidock"))
                number = "1003446721573" if env == "dev" else "651685054198"
                self.assertEqual(registry["member"], f"serviceAccount:service-{number}@serverless-robot-prod.iam.gserviceaccount.com")
                budget = state["module.environment.google_billing_budget.monthly"]
                self.assertEqual(budget["budget_filter"][0]["projects"], [f"projects/{number}"])
                self.assertEqual(budget["billing_account"], "000000-000000-000000")
                self.assertEqual(budget["display_name"], f"chidock-{env}")
                channel = state["module.environment.module.monitoring.google_monitoring_notification_channel.email"]
                self.assertEqual(budget["budget_filter"][0]["calendar_period"], "MONTH")
                amount = budget["amount"][0]["specified_amount"][0]
                self.assertEqual((amount["currency_code"], amount["units"]), ("USD", "25"))
                self.assertCountEqual([r["threshold_percent"] for r in budget["threshold_rules"]], [0.5, 0.9, 1.0])
                alerts = budget["all_updates_rule"][0]
                self.assertEqual(alerts["monitoring_notification_channels"], [channel["name"]])
                self.assertFalse(alerts["disable_default_iam_recipients"])
                self.assertEqual(channel["labels"], {"email_address": "alerts@example.com"})

    def test_no_cloud_deploy_target_or_execution_account(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                self.assertEqual([address for address in state if "clouddeploy" in address or "cloud_deploy" in address], [])
                self.assertEqual([address for address, values in state.items() if "clouddeploy-" in str(values.get("member", ""))], [],
                                 "No grant names a Cloud Deploy execution account")

    def test_dev_cli_deploy_isolation(self):
        cli_apis = (
            "cloudbuild.googleapis.com",
            "artifactregistry.googleapis.com",
            "storage.googleapis.com",
        )
        cli_email = "cli-deploy-dev@chidock-dev-ef32.iam.gserviceaccount.com"
        cli_member = f"serviceAccount:{cli_email}"
        cli_name = f"projects/chidock-dev-ef32/serviceAccounts/{cli_email}"
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                for api in cli_apis:
                    self.assertNotIn(f'module.environment.module.apis.google_project_service.this["{api}"]', state)
                self.assertNotIn('module.environment.module.service_accounts.google_service_account.this["cli_deploy"]', state)
                if env == "prod":
                    for api in cli_apis:
                        self.assertNotIn(f'module.cli_apis.google_project_service.this["{api}"]', state)
                    self.assertNotIn('module.cli_service_accounts.google_service_account.this["cli_deploy"]', state)
                    self.assertNotIn("module.artifact_registry.google_artifact_registry_repository.this", state)
                    self.assertNotIn("google_storage_bucket.cli_build", state)
                    self.assertEqual(
                        [address for address, values in state.items() if cli_email in str(values.get("member", ""))],
                        [],
                        "Prod must never grant IAM permissions to cli-deploy-dev",
                    )
                    continue

                for api in cli_apis:
                    service = state[f'module.cli_apis.google_project_service.this["{api}"]']
                    self.assertEqual((service["project"], service["service"]), ("chidock-dev-ef32", api))

                account = state['module.cli_service_accounts.google_service_account.this["cli_deploy"]']
                self.assertEqual((account["project"], account["account_id"]), ("chidock-dev-ef32", "cli-deploy-dev"))

                registry = state["module.artifact_registry.google_artifact_registry_repository.this"]
                self.assertEqual(
                    (registry["project"], registry["location"], registry["repository_id"], registry["format"]),
                    ("chidock-dev-ef32", "us-central1", "dev-cli", "DOCKER"),
                )

                bucket = state["google_storage_bucket.cli_build"]
                self.assertEqual((bucket["name"], bucket["project"], bucket["location"]), ("chidock-dev-cli-build-ef32", "chidock-dev-ef32", "US-CENTRAL1"))
                self.assertTrue(bucket["uniform_bucket_level_access"])
                self.assertEqual(bucket["public_access_prevention"], "enforced")
                self.assertTrue(bucket["force_destroy"])
                rules = bucket["lifecycle_rule"]
                self.assertEqual(len(rules), 1)
                self.assertEqual(rules[0]["condition"][0]["age"], 7)
                self.assertEqual(rules[0]["action"][0]["type"], "Delete")

                for address, role in (
                    ("google_storage_bucket_iam_member.cli_build_object_admin", "roles/storage.objectAdmin"),
                    ("google_storage_bucket_iam_member.cli_build_bucket_reader", "roles/storage.legacyBucketReader"),
                ):
                    grant = state[address]
                    self.assertEqual((grant["bucket"], grant["role"], grant["member"]), ("chidock-dev-cli-build-ef32", role, cli_member))

                for address, role in (
                    ('google_project_iam_member.cli_deploy["roles/run.developer"]', "roles/run.developer"),
                    ('google_project_iam_member.cli_deploy["roles/cloudbuild.builds.editor"]', "roles/cloudbuild.builds.editor"),
                    ('google_project_iam_member.cli_deploy["roles/logging.logWriter"]', "roles/logging.logWriter"),
                ):
                    grant = state[address]
                    self.assertEqual((grant["project"], grant["role"], grant["member"]), ("chidock-dev-ef32", role, cli_member))

                for address, target_name, role, member in (
                    ("google_service_account_iam_member.owner_impersonates_cli_deploy", cli_name, "roles/iam.serviceAccountTokenCreator", "user:owner@example.com"),
                    ('google_service_account_iam_member.cli_deploy_acts_as["self"]', cli_name, "roles/iam.serviceAccountUser", cli_member),
                    ('google_service_account_iam_member.cli_deploy_acts_as["api"]', "projects/chidock-dev-ef32/serviceAccounts/chidock-api@chidock-dev-ef32.iam.gserviceaccount.com", "roles/iam.serviceAccountUser", cli_member),
                    ('google_service_account_iam_member.cli_deploy_acts_as["refresh"]', "projects/chidock-dev-ef32/serviceAccounts/chidock-refresh@chidock-dev-ef32.iam.gserviceaccount.com", "roles/iam.serviceAccountUser", cli_member),
                ):
                    grant = state[address]
                    self.assertEqual((grant["service_account_id"], grant["role"], grant["member"]), (target_name, role, member))

                for address, role, member in (
                    ("google_artifact_registry_repository_iam_member.cli_deploy_registry_writer", "roles/artifactregistry.writer", cli_member),
                    ("google_artifact_registry_repository_iam_member.dev_cloud_run_cli_registry_reader", "roles/artifactregistry.reader", "serviceAccount:service-1003446721573@serverless-robot-prod.iam.gserviceaccount.com"),
                ):
                    grant = state[address]
                    self.assertEqual((grant["project"], grant["location"], grant["repository"], grant["role"], grant["member"]),
                                     ("chidock-dev-ef32", "us-central1", "dev-cli", role, member))

    def test_configuration_reaches_runtime(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                api = state["module.environment.module.cloud_run.google_cloud_run_v2_service.api"]
                settings = {item["name"]: item["value"] for item in api["template"][0]["containers"][0]["env"]}
                configured = run == "configured"
                self.assertEqual(settings["GCP_PROJECT_ID"], f"chidock-{env}-ef32")
                self.assertEqual(settings["APP_CHECK_ENFORCED"], "true")
                self.assertEqual(settings["DATABASE_NAME"], "chidock")
                self.assertEqual(settings["DATABASE_USER"], f"chidock-api@chidock-{env}-ef32.iam")
                refresh = state["module.environment.module.cloud_run.google_cloud_run_v2_service.refresh"]
                refresh_env = {item["name"]: item["value"] for item in refresh["template"][0]["containers"][0]["env"]}
                self.assertEqual(refresh_env, {
                    "DATABASE_INSTANCE": settings["DATABASE_INSTANCE"],
                    "DATABASE_NAME": "chidock",
                    "DATABASE_USER": f"chidock-refresh@chidock-{env}-ef32.iam",
                    "HISTORY_TABLE": "chidock.history",
                })
                self.assertEqual(settings["MAPS_PROVIDER"], "apple" if configured else "fake")
                self.assertEqual(settings["APPLE_MAPS_TEAM_ID"], "TEAM123456" if configured else "")
                self.assertEqual(settings["APPLE_MAPS_KEY_ID"], "KEY1234567" if configured else "")
                schedule = state["module.environment.google_cloud_scheduler_job.refresh"]
                self.assertFalse(schedule["paused"])
                self.assertEqual(schedule["project"], f"chidock-{env}-ef32")

    def test_refresh_cadence_and_monitoring(self):
        for (env, run), (state, outputs) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                schedule = state["module.environment.google_cloud_scheduler_job.refresh"]
                refresh = state["module.environment.module.cloud_run.google_cloud_run_v2_service.refresh"]
                self.assertEqual(schedule["schedule"], "*/5 * * * *" if env == "dev" else "*/1 * * * *")
                self.assertEqual(schedule["name"], "station-refresh-every-minute")
                self.assertFalse(schedule["paused"])
                self.assertEqual(schedule["time_zone"], "America/Chicago")
                self.assertEqual(schedule["region"], "us-central1")
                self.assertEqual(schedule["attempt_deadline"], "60s")
                self.assertEqual(schedule["retry_config"][0]["retry_count"], 0)
                target = refresh["uri"]
                http = schedule["http_target"][0]
                self.assertEqual(http["http_method"], "POST")
                self.assertEqual(http["uri"], f"{target}/")
                self.assertEqual(http["oidc_token"][0]["audience"], target)
                self.assertEqual(
                    http["oidc_token"][0]["service_account_email"],
                    f"chidock-scheduler@chidock-{env}-ef32.iam.gserviceaccount.com",
                )
                absent = state["module.environment.module.monitoring.google_monitoring_alert_policy.station_stale"]["conditions"][0]["condition_absent"][0]
                failed = state["module.environment.module.monitoring.google_monitoring_alert_policy.refresh_failed"]["conditions"][0]["condition_threshold"][0]
                self.assertEqual(absent["duration"], "900s" if env == "dev" else "300s")
                self.assertEqual(failed["aggregations"][0]["alignment_period"], "1200s" if env == "dev" else "300s")
                self.assertEqual(outputs.get("refresh_interval_minutes", {}).get("value"), 5 if env == "dev" else 1)
                self.assertEqual(outputs.get("snapshot_stale_after_seconds", {}).get("value"), 900 if env == "dev" else 300)

    def test_api_alerts_exist_only_in_prod(self):
        refresh_alerts = {"Refresh failing", "Station data stale"}
        api_alerts = {"API unreachable", "API errors", "API slow", "Apple Maps failing", "App Check rejecting requests"}
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                policies = [values for address, values in state.items() if ".google_monitoring_alert_policy." in f".{address}"]
                uptime_checks = [address for address in state if ".google_monitoring_uptime_check_config." in f".{address}"]
                expected = refresh_alerts | api_alerts if env == "prod" else refresh_alerts
                self.assertCountEqual([policy["display_name"] for policy in policies], expected)
                self.assertEqual(len(uptime_checks), 1 if env == "prod" else 0)
                channel = state["module.environment.module.monitoring.google_monitoring_notification_channel.email"]
                for policy in policies:
                    self.assertEqual(policy["project"], f"chidock-{env}-ef32")
                    self.assertEqual(policy["notification_channels"], [channel["name"]])

    def test_apple_key_version_and_runtime_are_paired(self):
        address = "module.environment.module.apple_maps_key.google_secret_manager_secret_version.this"
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                api = state["module.environment.module.cloud_run.google_cloud_run_v2_service.api"]
                settings = {item["name"]: item["value"] for item in api["template"][0]["containers"][0]["env"]}
                self.assertTrue(address in state, "Apple key upload must use a singleton secret-version resource")
                version = state[address]
                fingerprint = state["module.environment.module.apple_maps_key.terraform_data.payload"]
                expected = hashlib.sha256((ENVIRONMENTS / "tests/fixtures/apple-maps-key.txt").read_bytes()).hexdigest()
                self.assertEqual(fingerprint["triggers_replace"], expected)
                self.assertEqual(version["deletion_policy"], "ABANDON")
                self.assertIsNone(version.get("secret_data"))
                self.assertIsNone(version.get("secret_data_wo"))
                self.assertNotIn("EP09_SYNTHETIC_KEY_PAYLOAD", json.dumps(state))
                self.assertEqual(settings["APPLE_MAPS_KEY_SECRET"], version["name"])

    def test_firebase_app_attest_is_configured(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                ios_app = state["module.environment.module.firebase.google_firebase_apple_app.ios"]
                app_attest = state["module.environment.module.firebase.google_firebase_app_check_app_attest_config.ios"]
                self.assertEqual(ios_app["team_id"], "ABCDE12345")
                self.assertEqual(app_attest["project"], f"chidock-{env}-ef32")
                self.assertEqual(app_attest["app_id"], ios_app["app_id"])
                self.assertEqual(app_attest["token_ttl"], "3600s")

    def test_all_outputs(self):
        for (env, run), (state, outputs) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                expected = {
                    "refresh_interval_minutes": 5 if env == "dev" else 1,
                    "snapshot_stale_after_seconds": 900 if env == "dev" else 300,
                    "project_id": f"chidock-{env}-ef32",
                    "api_url": state["module.environment.module.cloud_run.google_cloud_run_v2_service.api"]["uri"],
                    "firebase_ios_app_id": state["module.environment.module.firebase.google_firebase_apple_app.ios"]["app_id"],
                    "api_service_account": f"chidock-api@chidock-{env}-ef32.iam.gserviceaccount.com",
                    "refresh_service_account": f"chidock-refresh@chidock-{env}-ef32.iam.gserviceaccount.com",
                    "appcheck_smoke_service_account": f"appcheck-smoke@chidock-{env}-ef32.iam.gserviceaccount.com",
                    "scheduler_job_name": "station-refresh-every-minute",
                    "apple_maps_secret_id": state["module.environment.module.apple_maps_key.google_secret_manager_secret.this"]["id"],
                    "region": "us-central1",
                    "database_connection_name": state["module.environment.module.cloud_sql.google_sql_database_instance.this"]["connection_name"],
                    "database_name": "chidock",
                    "database_users": {
                        "api": f"chidock-api@chidock-{env}-ef32.iam",
                        "refresh": f"chidock-refresh@chidock-{env}-ef32.iam",
                    },
                }
                self.assertEqual({name: output["value"] for name, output in outputs.items()}, expected)


class AppleMapsRotationTest(unittest.TestCase):
    def test_only_changed_key_contents_replace_the_version(self):
        module = ENVIRONMENTS / "modules/environment"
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
        address = "module.apple_maps_key.terraform_data.payload"
        initial = states["uploads_and_pins_matching_key_version"][address]
        relocated = states["same_key_at_another_path"][address]
        rotated = states["rotates_and_repoints_the_api"][address]
        self.assertEqual(initial["id"], relocated["id"], "Moving unchanged key data must not replace its version")
        self.assertNotEqual(initial["id"], rotated["id"], "Changed key data must trigger replacement")
        self.assertNotEqual(initial["triggers_replace"], rotated["triggers_replace"])
        secret = "module.apple_maps_key.google_secret_manager_secret_version.this"
        self.assertEqual(states["uploads_and_pins_matching_key_version"][secret]["id"],
                         states["same_key_at_another_path"][secret]["id"])
        self.assertNotEqual(states["uploads_and_pins_matching_key_version"][secret]["id"],
                            states["rotates_and_repoints_the_api"][secret]["id"])


class BootstrapIndependenceTest(unittest.TestCase):
    """Bootstrap records how the projects were first created; no other root may read its state."""

    def test_no_root_reads_bootstrap_state(self):
        for root in ("ops", "dev", "prod"):
            with self.subTest(root=root):
                for path in sorted((ENVIRONMENTS / root).glob("*.tf")):
                    source = path.read_text()
                    self.assertNotIn('terraform_remote_state" "bootstrap"', source, path)
                    self.assertNotRegex(source, r'prefix\s*=\s*"bootstrap"', path)


class OpsRootTest(unittest.TestCase):
    """Ops holds the registry and the GitHub Actions deployers, and never reads environment state."""

    RETIRED = re.compile(r"google_(cloudbuild|cloudbuildv2|clouddeploy|storage_bucket|secret_manager)_")
    OUTPUTS = {"ops_project_id", "artifact_registry_repo", "artifact_registry_repository_id", "artifact_registry_location",
               "workload_identity_providers", "deployer_service_accounts"}

    @classmethod
    def setUpClass(cls):
        ops = ENVIRONMENTS / "ops"
        result = subprocess.run(["terraform", f"-chdir={ops}", "test", "-json", "-verbose"],
                                capture_output=True, text=True, check=False)
        events = [json.loads(line) for line in result.stdout.splitlines()]
        if result.returncode:
            errors = [event.get("diagnostic", {}) for event in events if event["type"] == "diagnostic"]
            raise AssertionError(f"Mocked ops tests failed: {errors}\n{result.stderr}")
        cls.states = [(resources(event["test_state"]["root_module"]), event["test_state"]["outputs"])
                      for event in events if "test_state" in event]
        cls.states = [(state, outputs) for state, outputs in cls.states if "module.artifact_registry.google_artifact_registry_repository.this" in state]
        if not cls.states:
            raise AssertionError("No mocked ops state contains the registry")

    def test_ops_reads_no_remote_state(self):
        for path in sorted((ENVIRONMENTS / "ops").glob("*.tf")):
            with self.subTest(path=path.name):
                self.assertNotIn("terraform_remote_state", path.read_text())

    def test_no_cloud_build_cloud_deploy_bucket_or_secret(self):
        for state, _ in self.states:
            self.assertEqual(sorted(address for address in state if self.RETIRED.search(address)), [])

    def test_only_scoped_deployer_grants(self):
        for state, _ in self.states:
            grants = [address for address in state if re.search(r"_iam_(member|binding|policy)\.", address)]
            self.assertCountEqual(grants, [
                'google_service_account_iam_member.github["dev"]',
                'google_service_account_iam_member.github["prod"]',
                "google_artifact_registry_repository_iam_member.dev_writer",
                "google_artifact_registry_repository_iam_member.prod_reader",
            ])

    def test_only_the_deployers_have_ops_accounts(self):
        for state, _ in self.states:
            accounts = sorted(values["account_id"] for address, values in state.items() if ".google_service_account.this[" in address)
            self.assertEqual(accounts, ["github-deploy-dev", "github-deploy-prod"])

    def test_outputs_are_the_registry_and_deployers(self):
        for _, outputs in self.states:
            self.assertEqual(set(outputs), self.OUTPUTS)


class OpsFederationTest(unittest.TestCase):
    """Each environment's pool accepts only its own workflow, ref, event, and GitHub environment."""

    COMMON = ("assertion.repository_id == '111111111' && assertion.repository_owner_id == '222222222'"
              " && assertion.ref == 'refs/heads/main'")
    CONDITIONS = {
        "dev": COMMON + " && assertion.event_name == 'push'"
                        " && assertion.workflow_ref == 'jacob-rubin/chidock/.github/workflows/deploy-dev.yml@refs/heads/main'"
                        " && assertion.environment == 'development'",
        "prod": COMMON + " && assertion.event_name == 'push'"
                         " && assertion.workflow_ref == 'jacob-rubin/chidock/.github/workflows/deploy-dev.yml@refs/heads/main'"
                         " && assertion.environment == 'production'",
    }

    @classmethod
    def setUpClass(cls):
        ops = ENVIRONMENTS / "ops"
        result = subprocess.run(["terraform", f"-chdir={ops}", "test", "-json", "-verbose"],
                                capture_output=True, text=True, check=False)
        events = [json.loads(line) for line in result.stdout.splitlines()]
        if result.returncode:
            errors = [event.get("diagnostic", {}) for event in events if event["type"] == "diagnostic"]
            raise AssertionError(f"Mocked ops tests failed: {errors}\n{result.stderr}")
        address = 'module.workload_identity["dev"].google_iam_workload_identity_pool_provider.this'
        states = [resources(event["test_state"]["root_module"]) for event in events if "test_state" in event]
        states = [state for state in states if address in state]
        if not states:
            raise AssertionError("No mocked ops state contains the Workload Identity providers")
        cls.state = states[0]

    def test_each_pool_has_one_github_provider_with_its_own_condition(self):
        for env, condition in self.CONDITIONS.items():
            with self.subTest(env=env):
                pool = self.state[f'module.workload_identity["{env}"].google_iam_workload_identity_pool.this']
                provider = self.state[f'module.workload_identity["{env}"].google_iam_workload_identity_pool_provider.this']
                self.assertEqual((pool["project"], pool["workload_identity_pool_id"]), ("chidock-ops-ef32", f"gh-deploy-{env}"))
                self.assertEqual((provider["workload_identity_pool_id"], provider["workload_identity_pool_provider_id"]),
                                 (f"gh-deploy-{env}", "github"))
                self.assertEqual(provider["oidc"][0]["issuer_uri"], "https://token.actions.githubusercontent.com")
                self.assertEqual(provider["attribute_condition"], condition)
                self.assertEqual(provider["attribute_mapping"], {
                    "google.subject": "assertion.sub",
                    "attribute.repository_id": "assertion.repository_id",
                    "attribute.repository_owner_id": "assertion.repository_owner_id",
                })

class ProviderQuotaProjectsTest(unittest.TestCase):
    # Mocked providers do not enforce API enablement in the quota project.
    def provider_config(self, env, provider, alias=None):
        path = ENVIRONMENTS / env / "providers.tf"
        self.assertTrue(path.is_file(), f"Missing {env}/providers.tf")
        source = path.read_text()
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
        budget = re.search(r'(?ms)^resource "google_billing_budget" "monthly" \{\n(.*?)^\}', (ENVIRONMENTS / "modules/environment/budget.tf").read_text())
        self.assertIsNotNone(budget, "Missing monthly budget")
        self.assertRegex(budget.group(1), r"(?m)^\s*provider\s*=\s*google\.ops\s*$")
        agent = re.search(
            r'(?ms)^resource "google_artifact_registry_repository_iam_member" "cloud_run_service_agent" \{\n(.*?)^\}',
            (ENVIRONMENTS / "modules/environment/iam.tf").read_text(),
        )
        self.assertIsNotNone(agent, "Missing the Cloud Run service agent registry grant")
        self.assertRegex(agent.group(1), r"(?m)^\s*provider\s*=\s*google\.ops\s*$")


class LoggingPrivacyTest(unittest.TestCase):
    def test_api_platform_request_logs_are_excluded(self):
        source = (ENVIRONMENTS / "modules/monitoring/main.tf").read_text()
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

    def test_no_separate_delivery_root_or_state(self):
        self.assertFalse((ENVIRONMENTS / "ops" / "delivery").exists(), "Delivery is part of the ops root")
        backends = sorted(path for path in ENVIRONMENTS.rglob("backend.tf") if ".terraform" not in path.parts)
        self.assertTrue(backends)
        for backend in backends:
            with self.subTest(backend=str(backend.relative_to(ENVIRONMENTS))):
                self.assertNotRegex(backend.read_text(), r'(?m)^\s*prefix\s*=\s*"delivery"\s*$')

    def test_ops_backend_declares_existing_bucket(self):
        backend = (ENVIRONMENTS / "ops" / "backend.tf").read_text()
        self.assertRegex(backend, r'backend\s+"gcs"\s*\{')
        self.assertRegex(backend, r'(?m)^\s*bucket\s*=\s*"chidock-tfstate-ef32"\s*$')
        self.assertRegex(backend, r'(?m)^\s*prefix\s*=\s*"ops"\s*$')


if __name__ == "__main__":
    unittest.main(verbosity=2)
