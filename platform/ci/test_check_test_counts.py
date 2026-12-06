#!/usr/bin/env python3
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_test_counts as ctc  # noqa: E402

JS = """import test from "node:test";
test("one", () => {});
test('two', () => {});
// test("commented out", () => {});
test.skip(`three`, () => {});
"""
JS_LOOP = """for (const c of CASES) test(`case ${c}`, () => {});
test("plain", () => {});
"""
PY = """import unittest
class T(unittest.TestCase):
    def test_a(self): pass
    def test_b(self): pass
    def helper(self): pass
"""
PY_PARAM = """import pytest
@pytest.mark.parametrize("x", range(9))
def test_x(x): pass
"""


class CheckTestCounts(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.root = Path(self.tmp.name)
        subprocess.run(["git", "init", "-q", str(self.root)], check=True)
        v = self.root / "ventures/foo"
        (v / "tests").mkdir(parents=True)
        (v / "calc.test.mjs").write_text(JS)
        (v / "loop.test.mjs").write_text(JS_LOOP)
        (v / "tests/test_rates.py").write_text(PY)
        (v / "tests/test_param.py").write_text(PY_PARAM)
        ctc.subject_files.cache_clear()

    def tearDown(self):
        self.tmp.cleanup()

    def scan(self, readme, **kw):
        (self.root / "ventures/foo/README.md").write_text(readme)
        ctc.subject_files.cache_clear()
        return ctc.scan(self.root, untracked=True, **kw)

    def test_counts(self):
        self.assertEqual(ctc.count_tests(self.root / "ventures/foo/calc.test.mjs"), (3, True))
        self.assertEqual(ctc.count_tests(self.root / "ventures/foo/loop.test.mjs"), (2, False))
        self.assertEqual(ctc.count_tests(self.root / "ventures/foo/tests/test_rates.py"), (2, True))
        self.assertEqual(ctc.count_tests(self.root / "ventures/foo/tests/test_param.py"), (1, False))

    def test_overclaim_flagged_in_every_shape(self):
        found = self.scan("`calc.test.mjs` (5 tests).\n"
                          "Checked in `tests/test_rates.py`, 4 tests.\n"
                          "`test_rates.py`: 3 tests\n")
        self.assertEqual([(f["line"], f["claimed"], f["found"]) for f in found],
                         [(1, 5, 3), (2, 4, 2), (3, 3, 2)])
        self.assertEqual({f["kind"] for f in found}, {"overclaim"})

    def test_true_or_grown_counts_pass(self):
        self.assertEqual(self.scan("`calc.test.mjs` (3 tests), `test_rates.py`, 1 test\n"), [])

    def test_skips_deltas_totals_and_generated_suites(self):
        self.assertEqual(self.scan(
            "`calc.test.mjs` +7 tests\n"
            "`tests/test_rates.py` and `calc.test.mjs` run 40 tests\n"
            "`loop.test.mjs` (50 tests)\n"
            "`test_param.py`, 9 tests\n"), [])

    def test_missing_file(self):
        found = self.scan("`gone.test.mjs` (2 tests)\n")
        self.assertEqual([(f["kind"], f["file"]) for f in found], [("missing", "gone.test.mjs")])
        self.assertEqual(self.scan("`gone.test.mjs` (2 tests)\n", missing=False), [])

    def test_outside_scope_ignored(self):
        (self.root / "docs").mkdir()
        (self.root / "docs/x.md").write_text("`calc.test.mjs` (99 tests)\n")
        self.assertEqual(self.scan("ok\n"), [])


if __name__ == "__main__":
    unittest.main()
