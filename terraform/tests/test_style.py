"""Check the Terraform style rules in terraform/AGENTS.md that terraform fmt cannot."""

from pathlib import Path
import unittest


TERRAFORM = Path(__file__).resolve().parents[1]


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


if __name__ == "__main__":
    unittest.main(verbosity=2)
