"""Tests for check_sparse_paths.py (python3 -m unittest test_check_sparse_paths)."""
import tempfile
import textwrap
import unittest
from pathlib import Path

import check_sparse_paths as c

CHECKOUT = "actions/checkout@11d5960a326750d5838078e36cf38b85af677262"


class Repo:
    def __init__(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        for f in ("platform/ci/gate.py", "platform/security/locks/pyyaml.txt", "ventures/app/req.txt",
                  ".github/CODEOWNERS", "README.md"):
            (self.root / f).parent.mkdir(parents=True, exist_ok=True)
            (self.root / f).write_text("x\n")
        (self.root / ".github" / "workflows").mkdir()

    def wf(self, body):
        p = self.root / ".github" / "workflows" / "w.yml"
        p.write_text(textwrap.dedent(body).replace("CHECKOUT", CHECKOUT))
        return p

    def findings(self, body):
        return [(j, r) for j, _, r, _ in c.check_workflow(self.wf(body), self.root)]


class CheckSparsePaths(unittest.TestCase):
    def setUp(self):
        self.repo = Repo()
        self.addCleanup(self.repo.tmp.cleanup)

    def test_the_2026_12_02_gate_breakage_is_caught(self):
        got = self.repo.findings("""
            jobs:
              adversarial-gate:
                runs-on: ubuntu-latest
                steps:
                  - uses: CHECKOUT
                    with:
                      sparse-checkout: |
                        .github
                        platform/ci
                  - run: python3 -m pip install --require-hashes -r platform/security/locks/pyyaml.txt
                  - run: python3 -I platform/ci/gate.py finalize
            """)
        self.assertEqual(got, [("adversarial-gate", "platform/security/locks/pyyaml.txt")])

    def test_the_fix_passes(self):
        self.assertEqual(self.repo.findings("""
            jobs:
              g:
                steps:
                  - uses: CHECKOUT
                    with:
                      sparse-checkout: |
                        .github
                        platform/ci
                        platform/security/locks
                  - run: pip install -r platform/security/locks/pyyaml.txt && python3 platform/ci/gate.py
                  - run: cat README.md
            """), [])

    def test_working_directory_and_with_values(self):
        got = self.repo.findings("""
            jobs:
              g:
                steps:
                  - uses: CHECKOUT
                    with:
                      sparse-checkout: platform/ci
                  - uses: actions/setup-python@abc
                    with:
                      cache-dependency-path: ventures/app/req.txt
                  - working-directory: ventures/app
                    run: pip install -r req.txt
            """)
        self.assertEqual(got, [("g", "ventures/app/req.txt")])

    def test_generated_paths_expressions_and_full_checkouts_are_ignored(self):
        self.assertEqual(self.repo.findings("""
            jobs:
              sparse:
                steps:
                  - uses: CHECKOUT
                    with:
                      sparse-checkout: platform/ci
                  - run: |
                      mkdir -p platform/out && echo hi > platform/out/x.txt
                      cat ${{ inputs.file }} "$RUNNER_TEMP/platform/security/locks/pyyaml.txt"
              full:
                steps:
                  - uses: CHECKOUT
                  - run: cat platform/security/locks/pyyaml.txt
              before-checkout:
                steps:
                  - run: echo platform/security/locks/pyyaml.txt
                  - uses: CHECKOUT
                    with:
                      sparse-checkout: platform/ci
            """), [])

    def test_non_cone_globs_and_checkout_into_a_path_are_skipped(self):
        self.assertEqual(self.repo.findings("""
            jobs:
              globs:
                steps:
                  - uses: CHECKOUT
                    with:
                      sparse-checkout-cone-mode: false
                      sparse-checkout: "platform/ci/*.py"
                  - run: cat platform/security/locks/pyyaml.txt
              elsewhere:
                steps:
                  - uses: CHECKOUT
                    with:
                      path: base
                      sparse-checkout: platform/ci
                  - run: cat platform/security/locks/pyyaml.txt
            """), [])

    def test_parent_directory_counts_as_covered(self):
        self.assertTrue(c.covered("platform", ["platform/ci"]))
        self.assertTrue(c.covered("platform/ci/gate.py", ["platform/ci"]))
        self.assertFalse(c.covered("platform/cix/a.py", ["platform/ci"]))

    def test_main_exit_codes(self):
        self.repo.wf("""
            jobs:
              g:
                steps:
                  - uses: CHECKOUT
                    with: {sparse-checkout: platform/ci}
                  - run: cat platform/security/locks/pyyaml.txt
            """)
        self.assertEqual(c.main(["--root", str(self.repo.root)]), 1)
        self.repo.wf("jobs: {}\n")
        self.assertEqual(c.main(["--root", str(self.repo.root)]), 0)
        with tempfile.TemporaryDirectory() as empty:
            self.assertEqual(c.main(["--root", empty]), 2)


if __name__ == "__main__":
    unittest.main()
