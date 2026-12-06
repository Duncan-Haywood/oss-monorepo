#!/usr/bin/env python3
"""Tests for check_sparse_paths.py: a sparse-checkout job that runs a file it left out."""
import os
import sys
import tempfile
import textwrap
import unittest
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check_sparse_paths as csp  # noqa: E402

# The job as PR #21211 left it: main's copy failed every pull request.
BROKEN = """
on: push
jobs:
  adversarial-gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4
        with:
          persist-credentials: false
          sparse-checkout: |
            .github
            platform/ci
      - name: Install PyYAML (hash-locked)
        run: |
          python3 -m pip install --quiet --require-hashes -r platform/security/locks/pyyaml.txt
      - name: Verdict
        run: python3 -I platform/ci/adversarial_gate/gate.py finalize --out "$RUNNER_TEMP/gate"
"""


class SparsePaths(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        for f in ("platform/security/locks/pyyaml.txt", "platform/ci/adversarial_gate/gate.py",
                  "platform/ci/test_x.py", "tools/run.sh", "README.md", ".github/actions/setup/action.yml",
                  "ventures/app/package.json"):
            p = self.root / f
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text("x\n")
        (self.root / ".github" / "workflows").mkdir(parents=True, exist_ok=True)

    def tearDown(self):
        self.tmp.cleanup()

    def wf(self, text, name="w.yml"):
        p = self.root / ".github" / "workflows" / name
        p.write_text(textwrap.dedent(text))
        return p

    def found(self, text):
        return [r[3] for r in csp.check_workflow(self.wf(text), self.root)]

    def test_the_2026_12_02_break_is_caught(self):
        self.assertEqual(self.found(BROKEN), ["platform/security/locks/pyyaml.txt"])

    def test_the_fix_passes(self):
        fixed = BROKEN.replace("            platform/ci\n", "            platform/ci\n            platform/security/locks\n")
        self.assertEqual(self.found(fixed), [])

    def test_root_files_and_created_files_are_fine(self):
        text = """
        jobs:
          j:
            steps:
              - uses: actions/checkout@v4
                with:
                  sparse-checkout: platform/ci
              - run: cat README.md && python3 build.py > out/report.json
        """
        self.assertEqual(self.found(text), [])

    def test_working_directory_resolves_tokens_and_is_itself_checked(self):
        text = """
        jobs:
          j:
            steps:
              - uses: actions/checkout@v4
                with:
                  sparse-checkout: platform/ci
              - working-directory: ventures/app
                run: npm ci --prefix . && cat package.json
        """
        self.assertEqual(self.found(text), ["ventures/app/package.json", "ventures/app"])

    def test_local_action_counts(self):
        text = """
        jobs:
          j:
            steps:
              - uses: actions/checkout@v4
                with:
                  sparse-checkout: platform/ci
              - uses: ./.github/actions/setup
        """
        self.assertEqual(self.found(text), [".github/actions/setup"])

    def test_non_cone_patterns(self):
        text = """
        jobs:
          j:
            steps:
              - uses: actions/checkout@v4
                with:
                  sparse-checkout: |
                    *.py
                    /tools/
                  sparse-checkout-cone-mode: false
              - run: bash tools/run.sh && cat platform/security/locks/pyyaml.txt
              - working-directory: platform/ci
                run: python3 -m unittest test_x
        """
        self.assertEqual(self.found(text), ["platform/security/locks/pyyaml.txt"])

    def test_full_checkout_two_checkouts_or_a_path_are_skipped(self):
        full = """
        jobs:
          j:
            steps:
              - uses: actions/checkout@v4
              - run: cat platform/security/locks/pyyaml.txt
        """
        two = BROKEN.replace("      - name: Verdict", "      - uses: actions/checkout@v4\n      - name: Verdict")
        into = BROKEN.replace("          persist-credentials: false", "          path: main")
        for text in (full, two, into):
            self.assertEqual(self.found(text), [])

    def test_expressions_and_comments_are_ignored(self):
        text = """
        jobs:
          j:
            steps:
              - uses: actions/checkout@v4
                with:
                  sparse-checkout: platform/ci
              - run: |
                  # cat platform/security/locks/pyyaml.txt
                  cat ${{ inputs.file }} platform/security/locks/pyyaml.txt
        """
        self.assertEqual(self.found(text), [])

    def test_main_reports_and_exits_1(self):
        self.wf(BROKEN)
        self.assertEqual(csp.main(["--root", str(self.root)]), 1)

    def test_an_empty_root_is_refused(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(csp.main(["--root", d]), 2)

    def test_this_repository_is_clean(self):
        self.assertEqual(csp.main([]), 0)


if __name__ == "__main__":
    unittest.main()
