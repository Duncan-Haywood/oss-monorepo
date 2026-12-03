"""Tests for check_thousands_regex.py: it flags an anchored thousands pattern
whose first group may be 0, and passes the fixed form and the real tree."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_thousands_regex as c  # noqa: E402


class ThousandsRegexTest(unittest.TestCase):
    def tree(self, files):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        root = Path(d.name)
        for rel, text in files.items():
            p = root / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(text, encoding="utf-8")
        return root

    def test_flags_loose_anchored_patterns(self):
        root = self.tree({
            "ventures/x/apps/x/src/shared/money.ts": 'if (!/^-?\\d{1,3}(?:,\\d{3})+(?:\\.\\d*)?$/.test(s)) return null;\n',
            "ventures/x/apps/x/src/shared/qty.ts": 'const m = /^(\\d{1,3}(?:,\\d{3})+|\\d+)$/.exec(t);\n',
        })
        hits = c.scan(root)
        self.assertEqual([(f, n) for f, n, _ in hits], [
            ("ventures/x/apps/x/src/shared/money.ts", 1),
            ("ventures/x/apps/x/src/shared/qty.ts", 1),
        ])
        self.assertEqual(c.main(["--root", str(root)]), 1)

    def test_passes_fixed_unanchored_tests_and_free_tools(self):
        root = self.tree({
            "ventures/x/apps/x/src/shared/money.ts": 'if (!/^-?[1-9]\\d{0,2}(?:,\\d{3})+$/.test(s)) return null;\n',
            "ventures/x/apps/x/src/shared/find.ts": 'const all = text.match(/\\d{1,3}(?:,\\d{3})+/g);\n',
            "ventures/x/apps/x/src/shared/money.test.ts": 'const r = /^\\d{1,3}(?:,\\d{3})+$/;\n',
            "ventures/free-tool/calc.mjs": 'const r = /^\\d{1,3}(?:,\\d{3})+$/;\n',
        })
        self.assertEqual(c.scan(root), [])
        self.assertEqual(c.main(["--root", str(root)]), 0)

    def test_refuses_an_empty_root(self):
        self.assertEqual(c.main(["--root", str(self.tree({}))]), 2)

    def test_real_tree_is_clean(self):
        self.assertEqual(c.scan(c.ROOT), [])


if __name__ == "__main__":
    unittest.main()
