import pathlib
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_floor_percent as c  # noqa: E402


class DividesThenScales(unittest.TestCase):
    def test_flags_the_divide_first_forms(self):
        for arg in ["(a / b) * 100", "a / b * 100", "((s.sent + s.accepted) / counted) * 100",
                    "((x + y / 2) / n)*100", "(p.h * 60) / (p.w + p.c) * 100"]:
            self.assertTrue(c.divides_then_scales(arg), arg)

    def test_passes_the_multiply_first_forms_and_others(self):
        for arg in ["(a * 100) / b", "((2 * i + p) * 50) / n", "doneWeight / weight",
                    "x * 100", "n / 2", "w / spacing - 1e-9", "len('a/b') * 100"]:
            self.assertFalse(c.divides_then_scales(arg), arg)

    def test_the_float_error_it_guards_against_is_real(self):
        # The reason the check exists: 29 of 50 floors to 57 the old way, 58 the new way.
        self.assertEqual(int((29 / 50) * 100), 57)
        self.assertEqual((29 * 100) // 50, 58)


class Scan(unittest.TestCase):
    def test_finds_nested_calls_and_skips_tests(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            (root / "a.ts").write_text(
                "const ok = Math.floor((a * 100) / b);\n"
                "const bad = Math.min(99, Math.floor((x / y) * 100));\n")
            (root / "a.test.ts").write_text("Math.floor((x / y) * 100)\n")
            (root / "node_modules").mkdir()
            (root / "node_modules" / "m.js").write_text("Math.floor((x / y) * 100)\n")
            found = c.scan([root])
            self.assertEqual([(p.name, line) for p, line, _ in found], [("a.ts", 2)])

    def test_cli_exit_codes(self):
        with tempfile.TemporaryDirectory() as d:
            f = pathlib.Path(d) / "x.mjs"
            f.write_text("export const pct = (a, b) => Math.floor((a / b) * 100);\n")
            r = subprocess.run([sys.executable, c.__file__, d], capture_output=True, text=True)
            self.assertEqual(r.returncode, 1, r.stdout)
            self.assertIn("x.mjs:1", r.stdout)
            f.write_text("export const pct = (a, b) => Math.floor((a * 100) / b);\n")
            r = subprocess.run([sys.executable, c.__file__, d], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stdout)


if __name__ == "__main__":
    unittest.main()
