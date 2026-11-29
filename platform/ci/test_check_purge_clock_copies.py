"""Tests for check_purge_clock_copies.py: it passes on the tree and fails on each kind of drift."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_purge_clock_copies as c  # noqa: E402

MJS = 'export const PURGE_EVERY_MS = 24 * 60 * 60 * 1000;\nexport const FIRST_PURGE_MS = 60 * 1000;\n'
TS = 'export const PURGE_EVERY_MS = 24 * 60 * 60 * 1000;\nexport const FIRST_PURGE_MS = 60 * 1000;\n'
TEST = 'test("arming sets the first alarm", () => {});\ntest("the clock\'s periods", () => {});\n'


class PurgeClockCopies(unittest.TestCase):
    def tree(self, files: dict[str, str]) -> Path:
        root = Path(tempfile.mkdtemp())
        for rel, text in files.items():
            p = root / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(text)
        return root

    def good(self) -> dict[str, str]:
        return {
            "ventures/a/site/src/purge-clock.mjs": MJS,
            "ventures/a/site/test/purge-clock.test.mjs": TEST,
            "ventures/b/site/purge-clock.mjs": MJS,
            "ventures/b/site/test/purge-clock.test.mjs": TEST,
            "ventures/c/site/src/worker/purge-clock.ts": TS,
            "ventures/c/site/test/unit/purge-clock.test.ts": 'it("purges daily", () => {});\n',
        }

    def check(self, files):
        root = self.tree(files)
        return c.drift(c.sources(root), root)

    def test_repository_copies_agree(self):
        self.assertGreaterEqual(len(c.sources()), 2)
        self.assertEqual(c.drift(c.sources()), [])

    def test_good_tree_passes(self):
        self.assertEqual(self.check(self.good()), [])

    def test_mjs_copies_differ(self):
        f = self.good()
        f["ventures/b/site/purge-clock.mjs"] = MJS.replace("60 * 1000", "60 / 1000")
        self.assertTrue(any("copies differ" in e for e in self.check(f)))

    def test_ts_constant_differs(self):
        f = self.good()
        f["ventures/c/site/src/worker/purge-clock.ts"] = TS.replace("24 * 60", "25 * 60")
        self.assertTrue(any("exported constants" in e for e in self.check(f)))

    def test_sibling_test_missing_a_case(self):
        f = self.good()
        f["ventures/b/site/test/purge-clock.test.mjs"] = 'test("arming sets the first alarm", () => {});\n'
        errs = self.check(f)
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("the clock s periods", errs[0])

    def test_copy_without_a_test(self):
        f = self.good()
        del f["ventures/b/site/test/purge-clock.test.mjs"]
        self.assertTrue(any("no purge-clock.test.mjs" in e for e in self.check(f)))


if __name__ == "__main__":
    unittest.main()
