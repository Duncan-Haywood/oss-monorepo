"""Tests for sparse_paths_lint.py: python3 -m unittest test_sparse_paths_lint (from platform/ci)."""
import os
import tempfile
import textwrap
import unittest

import sparse_paths_lint as lint

GATE_BUG = """
on: pull_request_target
jobs:
  verdict:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@0000000000000000000000000000000000000000
        with:
          sparse-checkout: |
            .github
            platform/ci
      - run: python3 -m pip install -r platform/security/locks/pyyaml.txt
      - run: python3 -I platform/ci/sparse_paths_lint.py
"""


def check(text):
    with tempfile.NamedTemporaryFile("w", suffix=".yml", delete=False) as fh:
        fh.write(textwrap.dedent(text))
    try:
        return lint.check_workflow(fh.name)
    finally:
        os.unlink(fh.name)


class Covered(unittest.TestCase):
    def test_cone(self):
        self.assertTrue(lint.covered("platform/ci/x.py", ["platform/ci"]))
        self.assertTrue(lint.covered("README.md", ["platform/ci"]))  # root files always kept
        self.assertFalse(lint.covered("platform/cix/y.py", ["platform/ci"]))
        self.assertFalse(lint.covered("platform/security/locks/pyyaml.txt", [".github", "platform/ci"]))

    def test_non_cone_last_match_wins(self):
        pats = ["*", "!/docs", "!*.png"]
        self.assertTrue(lint.covered("platform/webcheck/check_pages.mjs", pats, cone=False))
        self.assertFalse(lint.covered("docs/a.md", pats, cone=False))
        self.assertFalse(lint.covered("ventures/x/logo.png", pats, cone=False))
        self.assertTrue(lint.covered("ventures/a/index.html", ["!/ventures", "ventures/*/index.html"], cone=False))
        self.assertFalse(lint.covered("ventures/a/app.js", ["!/ventures", "ventures/*/index.html"], cone=False))
        self.assertTrue(lint.covered("platform/ci/a.py", ["*.py"], cone=False))


class Workflows(unittest.TestCase):
    def test_flags_the_2026_12_02_gate_bug(self):
        found = check(GATE_BUG)
        self.assertEqual([(j, p) for j, p, _ in found], [("verdict", "platform/security/locks/pyyaml.txt")])

    def test_fixed_gate_passes(self):
        self.assertEqual(check(GATE_BUG.replace("platform/ci\n", "platform/ci\n            platform/security/locks\n")), [])

    def test_full_checkout_and_missing_paths_ignored(self):
        self.assertEqual(check(GATE_BUG.replace("sparse-checkout", "fetch-depth")), [])
        self.assertEqual(check(GATE_BUG.replace("platform/security/locks/pyyaml.txt", "no/such/file.txt")), [])

    def test_working_directory_is_joined(self):
        text = GATE_BUG.replace("      - run: python3 -I platform/ci/sparse_paths_lint.py\n",
                                "      - run: python3 ../security/scan.py\n        working-directory: platform/ci\n")
        text = text.replace("      - run: python3 -m pip install -r platform/security/locks/pyyaml.txt\n", "")
        self.assertEqual([p for _, p, _ in check(text)], ["platform/security/scan.py"])

    def test_checkout_into_subdirectory_is_skipped(self):
        self.assertEqual(check(GATE_BUG.replace("          sparse-checkout:", "          path: src\n          sparse-checkout:")), [])


if __name__ == "__main__":
    unittest.main()
