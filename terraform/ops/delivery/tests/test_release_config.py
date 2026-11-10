"""Validate the Terraform-emitted release configuration with Skaffold, without cloud credentials."""

import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


DELIVERY = Path(__file__).resolve().parents[1]


def release_configuration():
    result = subprocess.run(
        ["terraform", f"-chdir={DELIVERY}", "test", "-filter=tests/delivery.tftest.hcl", "-json", "-verbose"],
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode:
        raise AssertionError(f"Mocked delivery tests failed:\n{result.stdout[-4000:]}\n{result.stderr}")
    for line in result.stdout.splitlines():
        event = json.loads(line)
        outputs = event.get("test_state", {}).get("outputs", {})
        if "skaffold_config" in outputs and "api_service_manifest" in outputs:
            return outputs["skaffold_config"]["value"], outputs["api_service_manifest"]["value"]
    raise AssertionError("No mocked state exposed the release configuration outputs")


@unittest.skipIf(shutil.which("skaffold") is None, "skaffold is not installed")
class ReleaseConfigurationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.skaffold, cls.manifest = release_configuration()
        cls.directory = tempfile.TemporaryDirectory()
        root = Path(cls.directory.name)
        (root / "skaffold.yaml").write_text(cls.skaffold)
        (root / "api-service.yaml").write_text(cls.manifest)
        cls.root = root

    @classmethod
    def tearDownClass(cls):
        cls.directory.cleanup()

    def skaffold_run(self, *args):
        return subprocess.run(["skaffold", *args, "--filename", str(self.root / "skaffold.yaml")],
                              cwd=self.root, capture_output=True, text=True, check=False)

    def test_skaffold_accepts_the_configuration(self):
        result = self.skaffold_run("diagnose")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("update-refresh-job", result.stdout)
        self.assertIn("deployment-checks", result.stdout)

    def test_skaffold_renders_the_cloud_run_service(self):
        result = self.skaffold_run("render", "--offline=true", "--digest-source=none")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("kind: Service", result.stdout)
        self.assertIn("name: chidock-api", result.stdout)
        self.assertIn("image: api", result.stdout)
        # Local Skaffold drops YAML comments; Cloud Deploy applies from-param values itself.


if __name__ == "__main__":
    unittest.main(verbosity=2)
