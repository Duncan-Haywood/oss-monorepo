"""check_package_entries.py fails a broken or lossy package entry and passes a sound one."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_package_entries as cpe  # noqa: E402


class PackageEntries(unittest.TestCase):
    def entry(self, files: dict[str, str]) -> Path:
        d = Path(tempfile.mkdtemp()) / "src"
        d.mkdir()
        for name, text in files.items():
            (d / name).write_text(text, encoding="utf-8")
        return d / "index.ts"

    def test_sound_entry_passes(self):
        e = self.entry({
            "a.ts": "export const a = (n: number): number => n + 1;\nexport type T = string;\n",
            "b.ts": "export class B {}\n",
            "index.ts": 'export * from "./a.ts";\nexport { B, type B as C } from "./b.ts";\n',
        })
        self.assertEqual(cpe.check(e), ([], None))

    def test_syntax_error_fails(self):
        e = self.entry({"a.ts": "export const a = 1;\n", "index.ts": 'export / from "./a.ts";\n'})
        problems, _ = cpe.check(e)
        self.assertEqual(len(problems), 1)
        self.assertIn("does not load", problems[0])

    def test_missing_module_fails_not_skips(self):
        e = self.entry({"index.ts": 'export * from "./gone.ts";\n'})
        problems, missing = cpe.check(e)
        self.assertIsNone(missing)
        self.assertIn("does not load", problems[0])

    def test_duplicate_star_export_fails(self):
        e = self.entry({
            "a.ts": "export const shared = 1;\nexport const a = 1;\n",
            "b.ts": "export const shared = 2;\n",
            "index.ts": 'export * from "./a.ts";\nexport * from "./b.ts";\n',
        })
        problems, _ = cpe.check(e)
        self.assertTrue(any("shared is not on the entry" in p for p in problems), problems)

    def test_named_export_missing_fails(self):
        e = self.entry({"a.ts": "export const a = 1;\n", "index.ts": 'export { a, zz } from "./a.ts";\n'})
        problems, _ = cpe.check(e)
        self.assertTrue(problems)

    def test_uninstalled_dependency_is_a_skip(self):
        e = self.entry({
            "a.ts": 'import "zod-not-installed-here";\nexport const a = 1;\n',
            "index.ts": 'export * from "./a.ts";\n',
        })
        problems, missing = cpe.check(e)
        self.assertEqual(problems, [])
        self.assertIn("zod-not-installed-here", missing)


if __name__ == "__main__":
    unittest.main()
