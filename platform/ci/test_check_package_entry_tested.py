"""Tests for check_package_entry_tested.py (stdlib unittest)."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_package_entry_tested as chk  # noqa: E402


def make_pkg(root: Path, tests: dict[str, str], exports: object = {".": "./src/index.ts"}) -> Path:
    pkg = root / "ventures" / "v" / "packages" / "p"
    (pkg / "src").mkdir(parents=True)
    (pkg / "package.json").write_text(json.dumps({"name": "@v/p", "exports": exports}))
    (pkg / "src" / "index.ts").write_text('export * from "./a.ts";\n')
    for rel, body in tests.items():
        (pkg / rel).parent.mkdir(parents=True, exist_ok=True)
        (pkg / rel).write_text(body)
    return pkg


class EntryTested(unittest.TestCase):
    def run_on(self, tests: dict[str, str], **kw) -> list[str]:
        with tempfile.TemporaryDirectory() as d:
            make_pkg(Path(d), tests, **kw)
            return chk.gaps(Path(d))

    def test_flags_package_whose_tests_skip_the_entry(self):
        self.assertEqual(len(self.run_on({"src/a.test.ts": 'import { a } from "./a.ts";'})), 1)

    def test_relative_import_of_entry_passes(self):
        self.assertEqual(self.run_on({"src/index.test.ts": 'import * as b from "./index.ts";'}), [])

    def test_import_from_test_dir_and_by_name_pass(self):
        self.assertEqual(self.run_on({"test/x.test.ts": 'import { a } from "../src/index.ts";'}), [])
        self.assertEqual(self.run_on({"test/x.test.mjs": 'const m = await import("@v/p");'}), [])

    def test_untested_package_and_non_index_entry_are_out_of_scope(self):
        self.assertEqual(self.run_on({}), [])
        self.assertEqual(self.run_on({"src/a.test.ts": "x"}, exports={".": "./src/a.ts"}), [])

    def test_repository_is_clean(self):
        self.assertEqual(chk.gaps(chk.REPO), [])


if __name__ == "__main__":
    unittest.main()
