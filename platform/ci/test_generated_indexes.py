"""Tests for generated_indexes.py: which indexes are stale, and regenerating them."""
import io
import os
import sys
import tempfile
import unittest
from contextlib import redirect_stderr
from types import SimpleNamespace

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import generated_indexes as gi  # noqa: E402


def fake_root(scripts):
    d = tempfile.mkdtemp()
    for s in scripts:
        os.makedirs(os.path.join(d, os.path.dirname(s)), exist_ok=True)
        open(os.path.join(d, s), "w").close()
    return d


class GeneratedIndexesTest(unittest.TestCase):
    def test_stale_lists_failing_checks_only(self):
        root = fake_root([s for _, s in gi.GENERATORS])
        calls = []

        def run(r, script, flag):
            calls.append((script, flag))
            return SimpleNamespace(returncode=1 if "verticals" in script else 0, stderr="")
        self.assertEqual(gi.stale(root, run), ["portfolio/monetization/verticals.json"])
        self.assertTrue(all(flag == "--check" for _, flag in calls))

    def test_missing_generator_is_skipped(self):
        root = fake_root([])
        self.assertEqual(gi.stale(root, lambda *a: self.fail("ran")), [])

    def test_regenerate_writes_only_stale_and_reports_failures(self):
        calls = []

        def run(r, script, flag):
            calls.append((script, flag))
            return SimpleNamespace(returncode=1, stderr="boom\n")
        with redirect_stderr(io.StringIO()):
            failed = gi.regenerate(["portfolio/monetization/transition.json"], "/x", run)
        self.assertEqual(calls, [("portfolio/monetization/transition.py", "--write")])
        self.assertEqual(failed, ["portfolio/monetization/transition.json"])

    def test_real_tree_is_current(self):
        # main must never carry a stale index; this is the same check portfolio-validate makes
        self.assertEqual(gi.stale(), [])


if __name__ == "__main__":
    unittest.main()
