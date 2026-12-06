import tempfile
import unittest
from pathlib import Path

import check_own_key_lookup as c


class OwnKeyLookup(unittest.TestCase):
    def found(self, src):
        return [n for n, _ in c.findings(src)]

    def test_flags_the_idiom(self):
        self.assertEqual(self.found('const k = KIND[a.kind] ? a.kind : "other";'), [1])
        self.assertEqual(self.found('x\nconst p = PERIODS[raw.period] ? raw.period : null;'), [2])
        self.assertEqual(
            self.found('const k = typeof a.kind === "string" && KINDS[a.kind] ? a.kind : "o";'), [1]
        )

    def test_passes_the_safe_forms(self):
        for src in [
            'const k = Object.hasOwn(KIND, a.kind) ? a.kind : "other";',
            "const k = KIND[a.kind]?.label ?? a.kind;",
            "const k = KIND[a.kind] ?? KIND.other;",
            'const k = KIND[a.kind] ? a.kind : "other"; // own-key-safe (null prototype)',
            "const k = KIND[a.kind] ? b.kind : 1;",  # a different value: not this idiom
            'const k = kind[a.kind] ? a.kind : "x";',  # not a constant table
        ]:
            self.assertEqual(self.found(src), [], src)

    def test_scan_skips_node_modules_and_refuses_an_empty_tree(self):
        with tempfile.TemporaryDirectory() as d:
            Path(d, "node_modules").mkdir()
            Path(d, "node_modules", "x.mjs").write_text("A = MAP[o.k] ? o.k : 1;")
            self.assertEqual(c.main(["--root", d]), 2)
            Path(d, "a.mjs").write_text("A = MAP[o.k] ? o.k : 1;\n")
            self.assertEqual(c.main(["--root", d]), 1)
            Path(d, "a.mjs").write_text("A = Object.hasOwn(MAP, o.k) ? o.k : 1;\n")
            self.assertEqual(c.main(["--root", d]), 0)


if __name__ == "__main__":
    unittest.main()
