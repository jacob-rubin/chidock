"""Check the checked-in Cloud Build and release configuration without cloud credentials."""

from pathlib import Path
import re
import shutil
import subprocess
import unittest


REPO = Path(__file__).resolve().parents[3]
CLOUD_BUILD = REPO / "deploy" / "cloudbuild"
RELEASE = REPO / "deploy" / "release"
BUILD_FILES = (CLOUD_BUILD / "release.yaml", CLOUD_BUILD / "promote.yaml")
PINNED = re.compile(r"^\S+@sha256:[0-9a-f]{64}$")
CLOUD_SDK = re.compile(r"gcr\.io/google\.com/cloudsdktool/cloud-sdk:\S+")


def steps(path):
    """Maps step ids to their lines. PyYAML is not installed, so this relies on the files' layout:
    each step starts with `  - id: <name>` and the steps list ends at the next top-level key."""
    blocks, current = {}, None
    for line in path.read_text().splitlines():
        start = re.match(r"^  - id: (\S+)$", line)
        if start:
            current = start[1]
            blocks[current] = []
        elif line and not line.startswith(" "):
            current = None
        elif current:
            blocks[current].append(line)
    return blocks


def field(block, key):
    values = [line.split(":", 1)[1].strip() for line in block if line.startswith(f"    {key}:")]
    return values[0] if values else None


def mounts_build_context(block):
    text = "\n".join(block)
    return "      - name: build-context\n        path: /build-context" in text


class CloudBuildFilesTest(unittest.TestCase):
    def test_release_build_steps_run_in_order(self):
        self.assertEqual(list(steps(CLOUD_BUILD / "release.yaml")), [
            "plan", "stage-context", "install-pack", "validate-config", "pack-api", "pack-refresh-job", "finish",
        ])

    def test_every_step_image_is_pinned_and_has_a_timeout(self):
        for path in BUILD_FILES:
            for step, block in steps(path).items():
                with self.subTest(file=path.name, step=step):
                    self.assertRegex(field(block, "name") or "", PINNED)
                    self.assertRegex(field(block, "timeout") or "", r"^[1-9][0-9]*s$")

    def test_builds_log_to_cloud_logging_only(self):
        for path in BUILD_FILES:
            with self.subTest(file=path.name):
                self.assertIn("\n  logging: CLOUD_LOGGING_ONLY\n", path.read_text())

    def test_pack_steps_build_after_planning_staging_and_installing(self):
        release = steps(CLOUD_BUILD / "release.yaml")
        for step in ("pack-api", "pack-refresh-job"):
            with self.subTest(step=step):
                self.assertEqual(field(release[step], "waitFor"), "[plan, stage-context, install-pack]")
        for step in ("stage-context", "install-pack", "pack-api", "pack-refresh-job"):
            with self.subTest(step=step):
                self.assertTrue(mounts_build_context(release[step]), "shares the build-context volume")
        self.assertIn("      - /build-context/staged", release["stage-context"])

    def test_release_waits_for_validation_and_both_images(self):
        finish = steps(CLOUD_BUILD / "release.yaml")["finish"]
        self.assertEqual(field(finish, "waitFor"), "[validate-config, pack-api, pack-refresh-job]")

    def test_promotion_never_builds(self):
        promote = CLOUD_BUILD / "promote.yaml"
        self.assertEqual(list(steps(promote)), ["promote"])
        self.assertIn("      - deploy/scripts/promote.sh", steps(promote)["promote"])
        self.assertNotIn("pack", promote.read_text())
        self.assertNotIn("release.sh", promote.read_text())

    def test_one_cloud_sdk_pin_everywhere(self):
        files = (*BUILD_FILES, RELEASE / "skaffold.yaml")
        pins = {pin for path in files for pin in CLOUD_SDK.findall(path.read_text())}
        self.assertEqual(len(pins), 1, pins)
        self.assertRegex(pins.pop(), PINNED)
        for path in files:
            with self.subTest(file=path.name):
                self.assertRegex(path.read_text(), CLOUD_SDK)


@unittest.skipIf(shutil.which("skaffold") is None, "skaffold is not installed")
class ReleaseConfigurationTest(unittest.TestCase):
    def skaffold_run(self, *args):
        return subprocess.run(["skaffold", *args, "--filename", str(RELEASE / "skaffold.yaml")],
                              cwd=RELEASE, capture_output=True, text=True, check=False)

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
