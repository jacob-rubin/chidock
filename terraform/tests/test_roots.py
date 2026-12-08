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
                for prefix in ("ops",):
                    self.assertEqual(state[f"data.terraform_remote_state.{prefix}"]["backend"], "gcs")
                    self.assertEqual(state[f"data.terraform_remote_state.{prefix}"]["config"], {
                        "bucket": "chidock-tfstate-ef32", "prefix": prefix,
                    })
                self.assertNotIn("data.terraform_remote_state.bootstrap", state)

    def test_project_region_and_protections(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                api = state["module.environment.module.cloud_run.google_cloud_run_v2_service.api"]
                job = state["module.environment.module.cloud_run.google_cloud_run_v2_job.refresh"]
                database = state["module.environment.module.firestore.google_firestore_database.default"]
                for runtime in (api, job):
                    self.assertEqual(runtime["project"], f"chidock-{env}-ef32")
                    self.assertEqual(runtime["location"], "us-central1")
                    self.assertEqual(runtime["deletion_protection"], env == "prod")
                self.assertEqual(api["template"][0]["scaling"][0]["max_instance_count"], 2 if env == "dev" else 5)
                self.assertEqual(database["project"], f"chidock-{env}-ef32")
                self.assertEqual(database["location_id"], "us-central1")
                self.assertEqual(database["delete_protection_state"], "DELETE_PROTECTION_ENABLED" if env == "prod" else "DELETE_PROTECTION_DISABLED")
                self.assertEqual(database["deletion_policy"], "ABANDON" if env == "prod" else "DELETE")

    def test_github_deployer_wiring(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                deployer = f"serviceAccount:github-deploy-{env}@chidock-ops-ef32.iam.gserviceaccount.com"
                prefix = "module.environment.module.iam"
                deploy = state[f'{prefix}.google_project_iam_member.this["deployer_run"]']
                self.assertEqual((deploy["project"], deploy["role"], deploy["member"]), (f"chidock-{env}-ef32", "roles/run.developer", deployer))
                e2e_read = f'{prefix}.google_project_iam_member.this["deployer_e2e_read"]'
                if env == "dev":
                    self.assertEqual((state[e2e_read]["project"], state[e2e_read]["role"], state[e2e_read]["member"]),
                                     ("chidock-dev-ef32", "roles/datastore.viewer", deployer))
                else:
                    self.assertNotIn(e2e_read, state, "Prod runs no e2e suite, so its deployer never reads Firestore")
                for key, account in (("deployer_acts_as_api", "chidock-api"), ("deployer_acts_as_refresh", "chidock-refresh"),
                                     ("appcheck_smoke_deployer", "appcheck-smoke")):
                    grant = state[f'{prefix}.google_service_account_iam_member.this["{key}"]']
                    role = "roles/iam.serviceAccountTokenCreator" if account == "appcheck-smoke" else "roles/iam.serviceAccountUser"
                    self.assertEqual((grant["role"], grant["member"]), (role, deployer))
                    self.assertIn(f"{account}@chidock-{env}-ef32.", grant["service_account_id"])
                deployer_grants = sorted(address for address, values in state.items() if values.get("member") == deployer)
                self.assertEqual(len(deployer_grants), 5 if env == "dev" else 4, deployer_grants)

    def test_cloud_deploy_and_registry_wiring(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                executor = f"serviceAccount:clouddeploy-{env}@chidock-ops-ef32.iam.gserviceaccount.com"
                signer = f"appcheck-smoke@chidock-{env}-ef32.iam.gserviceaccount.com"
                grant = state['module.environment.module.iam.google_project_iam_member.this["cloud_deploy_run"]']
                self.assertEqual((grant["project"], grant["role"], grant["member"]), (f"chidock-{env}-ef32", "roles/run.developer", executor))
                e2e_read = 'module.environment.module.iam.google_project_iam_member.this["cloud_deploy_e2e_read"]'
                if env == "dev":
                    self.assertEqual((state[e2e_read]["role"], state[e2e_read]["member"]), ("roles/datastore.viewer", executor))
                else:
                    self.assertNotIn(e2e_read, state)
                mint = state['module.environment.module.iam.google_project_iam_member.this["appcheck_smoke_mint"]']
                self.assertEqual((mint["project"], mint["role"], mint["member"]), (f"chidock-{env}-ef32", "roles/firebaseappcheck.admin", f"serviceAccount:{signer}"))
                self.assertEqual(state['module.environment.module.service_accounts.google_service_account.this["appcheck_smoke"]']["project"], f"chidock-{env}-ef32")
                for key, member in (("cloud_deploy", executor), ("self", f"serviceAccount:{signer}")):
                    creator = state[f'module.environment.module.iam.google_service_account_iam_member.this["appcheck_smoke_{key}"]']
                    self.assertEqual((creator["role"], creator["member"]), ("roles/iam.serviceAccountTokenCreator", member))
                    self.assertIn(signer, creator["service_account_id"])
                for key in ("api", "refresh"):
                    grant = state[f'module.environment.module.iam.google_service_account_iam_member.this["cloud_deploy_acts_as_{key}"]']
                    self.assertEqual(grant["member"], executor)
                    self.assertIn(f"@chidock-{env}-ef32.", grant["service_account_id"])
                for role in ("roles/clouddeploy.jobRunner", "roles/logging.logWriter"):
                    ops_grant = state[f'module.environment.module.ops_iam.google_project_iam_member.this["{role}"]']
                    self.assertEqual((ops_grant["project"], ops_grant["member"]), ("chidock-ops-ef32", executor))
                reader = state['module.environment.module.ops_iam.google_artifact_registry_repository_iam_member.this["cloud_deploy"]']
                self.assertEqual((reader["role"], reader["member"]), ("roles/artifactregistry.reader", executor))
                registry = state['module.environment.module.ops_iam.google_artifact_registry_repository_iam_member.this["cloud_run_agent"]']
                self.assertEqual((registry["project"], registry["location"], registry["repository"]), ("chidock-ops-ef32", "us-west1", "alternate-registry") if run == "configured" else ("chidock-ops-ef32", "us-central1", "chidock"))
                number = "1003446721573" if env == "dev" else "651685054198"
                self.assertEqual(registry["member"], f"serviceAccount:service-{number}@serverless-robot-prod.iam.gserviceaccount.com")
                budget = state["module.environment.module.budget.google_billing_budget.this"]
                self.assertEqual(budget["budget_filter"][0]["projects"], [f"projects/{number}"])
                self.assertEqual(budget["billing_account"], "000000-000000-000000")
                self.assertEqual(budget["display_name"], f"chidock-{env}")
                channel = state["module.environment.module.monitoring.google_monitoring_notification_channel.email"]
                self.assertEqual(channel["labels"], {"email_address": "alerts@example.com"})

    def test_environment_owns_its_cloud_deploy_target(self):
        address = "module.environment.module.cloud_deploy_target.google_clouddeploy_target.this"
        for (env, run), (state, outputs) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                self.assertTrue(address in state, "Each environment creates its own Cloud Deploy target in ops")
                target = state[address]
                configured = run == "configured"
                self.assertEqual((target["project"], target["location"]), ("chidock-ops-ef32", "us-central1"))
                self.assertEqual(target["name"], f"alternate-{env}" if configured else f"chidock-{env}")
                self.assertFalse(target["require_approval"])
                self.assertEqual(target["run"][0]["location"], f"projects/chidock-{env}-ef32/locations/us-central1")
                execution = target["execution_configs"][0]
                self.assertEqual(set(execution["usages"]), {"RENDER", "PREDEPLOY", "DEPLOY", "VERIFY"})
                self.assertEqual(execution["service_account"], f"clouddeploy-{env}@chidock-ops-ef32.iam.gserviceaccount.com")
                self.assertEqual(execution["artifact_storage"],
                                 "gs://alternate-artifacts" if configured else "gs://chidock-deploy-artifacts-chidock-ops-ef32")
                self.assertEqual(target["deploy_parameters"], outputs["cloud_deploy_parameters"]["value"])
                self.assertNotIn("REFRESH_JOB_IMAGE", target["deploy_parameters"])

    def test_configuration_reaches_runtime(self):
        for (env, run), (state, _) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                api = state["module.environment.module.cloud_run.google_cloud_run_v2_service.api"]
                settings = {item["name"]: item["value"] for item in api["template"][0]["containers"][0]["env"]}
                configured = run == "configured"
                self.assertEqual(settings["GCP_PROJECT_ID"], f"chidock-{env}-ef32")
                self.assertEqual(settings["APP_CHECK_ENFORCED"], "true")
                self.assertEqual(settings["MAPS_PROVIDER"], "apple" if configured else "fake")
                self.assertEqual(settings["APPLE_MAPS_TEAM_ID"], "TEAM123456" if configured else "")
                self.assertEqual(settings["APPLE_MAPS_KEY_ID"], "KEY1234567" if configured else "")
                schedule = state["module.environment.module.scheduler.google_cloud_scheduler_job.refresh"]
                self.assertFalse(schedule["paused"])
                self.assertEqual(schedule["project"], f"chidock-{env}-ef32")

    def test_refresh_cadence_and_monitoring(self):
        for (env, run), (state, outputs) in self.scenarios.items():
            with self.subTest(env=env, run=run):
                schedule = state["module.environment.module.scheduler.google_cloud_scheduler_job.refresh"]
                self.assertEqual(schedule["schedule"], "*/5 * * * *" if env == "dev" else "*/1 * * * *")
                self.assertEqual(schedule["name"], "station-refresh-every-minute")
                self.assertFalse(schedule["paused"])
                absent = state["module.environment.module.monitoring.google_monitoring_alert_policy.station_stale"]["conditions"][0]["condition_absent"][0]
                failed = state["module.environment.module.monitoring.google_monitoring_alert_policy.refresh_failed"]["conditions"][0]["condition_threshold"][0]
                self.assertEqual(absent["duration"], "900s" if env == "dev" else "300s")
                self.assertEqual(failed["aggregations"][0]["alignment_period"], "1200s" if env == "dev" else "300s")
                self.assertEqual(outputs.get("refresh_interval_minutes", {}).get("value"), 5 if env == "dev" else 1)
                self.assertEqual(outputs.get("snapshot_stale_after_seconds", {}).get("value"), 900 if env == "dev" else 300)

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
                    "cloud_deploy_target_name": f"alternate-{env}" if run == "configured" else f"chidock-{env}",
                    "cloud_deploy_parameters": {
                        "ENV": env,
                        "GCP_PROJECT_ID": f"chidock-{env}-ef32",
                        "API_SERVICE_ACCOUNT": f"chidock-api@chidock-{env}-ef32.iam.gserviceaccount.com",
                        "API_MAX_INSTANCES": "2" if env == "dev" else "5",
                        "MAPS_PROVIDER": "apple" if run == "configured" else "fake",
                        "APPLE_MAPS_TEAM_ID": "TEAM123456" if run == "configured" else "",
                        "APPLE_MAPS_KEY_ID": "KEY1234567" if run == "configured" else "",
                        "APPLE_MAPS_KEY_SECRET": state["module.environment.module.apple_maps_key.google_secret_manager_secret_version.this"]["name"],
                        "FIREBASE_IOS_APP_ID": state["module.environment.module.firebase.google_firebase_apple_app.ios"]["app_id"],
                        "SMOKE_SERVICE_ACCOUNT": f"appcheck-smoke@chidock-{env}-ef32.iam.gserviceaccount.com",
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


class GitHubTokenTest(unittest.TestCase):
    def test_token_never_reaches_plan_or_state(self):
        ops = ENVIRONMENTS / "ops"
        result = subprocess.run(["terraform", f"-chdir={ops}", "test", "-json", "-verbose"],
                                capture_output=True, text=True, check=False)
        self.assertEqual(result.returncode, 0, result.stdout[-2000:])
        self.assertIn("cloud_build", result.stdout)
        self.assertNotIn("EP13_SYNTHETIC_GITHUB_TOKEN", result.stdout + result.stderr)


class OpsDeliveryTest(unittest.TestCase):
    """Ops owns the delivery control plane and never reads environment state, so it can apply first."""

    PIPELINE = "module.cloud_deploy_pipeline.google_clouddeploy_delivery_pipeline.this"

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

    def delivery_state(self):
        states = [state for state in self.states if self.PIPELINE in state[0]]
        self.assertTrue(states, "No mocked ops state contains the Cloud Deploy pipeline")
        return states[0]

    def test_ops_reads_no_remote_state(self):
        for path in sorted((ENVIRONMENTS / "ops").glob("*.tf")):
            with self.subTest(path=path.name):
                self.assertNotIn("terraform_remote_state", path.read_text())

    def test_pipeline_triggers_and_buckets_live_in_ops(self):
        state, outputs = self.delivery_state()
        pipeline = state[self.PIPELINE]
        self.assertEqual((pipeline["project"], pipeline["location"], pipeline["name"]), ("chidock-ops-ef32", "us-central1", "chidock"))
        stages = [stage["target_id"] for stage in pipeline["serial_pipeline"][0]["stages"]]
        self.assertEqual(stages, ["chidock-dev", "chidock-prod"])
        self.assertEqual(sorted(trigger["name"] for address, trigger in state.items()
                                if address.endswith("google_cloudbuild_trigger.this") or ".google_cloudbuild_trigger.this[" in address),
                         ["chidock-main", "chidock-prod-tag"])
        self.assertFalse([address for address in state if "google_clouddeploy_target" in address],
                         "Targets belong to the environment roots")
        values = {name: output["value"] for name, output in outputs.items()}
        self.assertEqual(values["cloud_deploy_target_names"], {"dev": "chidock-dev", "prod": "chidock-prod"})
        self.assertEqual(values["cloud_deploy_artifact_storage"], "gs://chidock-deploy-artifacts-chidock-ops-ef32")
        self.assertEqual(values["artifact_bucket"], "chidock-deploy-artifacts-chidock-ops-ef32")
        self.assertEqual(set(values["cloud_deploy_parameter_rules"]["release_only"]), {"REFRESH_JOB_IMAGE"})
        self.assertEqual(set(values["cloud_deploy_parameter_rules"]["required"]), {
            "ENV", "API_MAX_INSTANCES", "API_SERVICE_ACCOUNT", "GCP_PROJECT_ID", "MAPS_PROVIDER", "APPLE_MAPS_TEAM_ID",
            "APPLE_MAPS_KEY_ID", "APPLE_MAPS_KEY_SECRET", "FIREBASE_IOS_APP_ID", "SMOKE_SERVICE_ACCOUNT",
        })


class OpsFederationTest(unittest.TestCase):
    """Each environment's pool accepts only its own workflow, ref, event, and GitHub environment."""

    COMMON = ("assertion.repository_id == '111111111' && assertion.repository_owner_id == '222222222'"
              " && assertion.event_name == 'push'")
    CONDITIONS = {
        "dev": COMMON + " && assertion.ref == 'refs/heads/main'"
                        " && assertion.workflow_ref == 'jacob-rubin/chidock/.github/workflows/deploy-dev.yml@refs/heads/main'"
                        " && assertion.environment == 'development'",
        "prod": COMMON + " && assertion.ref.matches('^refs/tags/v[0-9]+[.][0-9]+[.][0-9]+$')"
                         " && assertion.workflow_ref == 'jacob-rubin/chidock/.github/workflows/promote-prod.yml@' + assertion.ref"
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

    def test_prod_accepts_only_release_tags(self):
        pattern = re.search(r"matches\('([^']+)'\)", self.CONDITIONS["prod"]).group(1)
        for ref in ("refs/tags/v1.2.3", "refs/tags/v0.0.1", "refs/tags/v10.20.30"):
            self.assertRegex(ref, pattern)
        for ref in ("refs/tags/v1.2", "refs/tags/v1.2.3-rc1", "refs/tags/1.2.3", "refs/heads/v1.2.3",
                    "refs/tags/v1.2.3/x", "refs/heads/main"):
            self.assertNotRegex(ref, pattern)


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
        source = (ENVIRONMENTS / "modules/environment/main.tf").read_text()
        for module in ("ops_iam", "budget"):
            block = re.search(rf'(?ms)^module "{module}" \{{\n(.*?)^\}}', source)
            self.assertIsNotNone(block, f"Missing module {module}")
            self.assertRegex(block.group(1), r"(?m)^\s*google\s*=\s*google\.ops\s*$")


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
