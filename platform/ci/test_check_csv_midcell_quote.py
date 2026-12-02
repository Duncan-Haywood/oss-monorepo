"""Tests for check_csv_midcell_quote.py: which quote openers it flags."""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_csv_midcell_quote as c  # noqa: E402


class ScanText(unittest.TestCase):
    def test_flags_a_bare_quote_opener(self):
        self.assertEqual(c.scan_text("""x\n    } else if (c === '"') q = true;\n"""), [2])
        self.assertEqual(c.scan_text("""else if (ch === '"') quoted = true;"""), [1])
        self.assertEqual(c.scan_text("""if (c === "\\"") inQuotes = true;"""), [1])

    def test_passes_an_opener_tied_to_the_start_of_a_cell(self):
        self.assertEqual(c.scan_text("""} else if (c === '"' && field.trim() === "") q = true;"""), [])
        self.assertEqual(c.scan_text("""else if (ch === '"' && cur.trim() === "") quoted = true;"""), [])
        self.assertEqual(c.scan_text("""if (c === '"') q = !q;"""), [])

    def test_baseline_only_lists_files_that_exist(self):
        root = pathlib.Path(c.__file__).resolve().parents[2]
        for rel in c.read_baseline():
            self.assertTrue((root / rel).is_file(), rel)


if __name__ == "__main__":
    unittest.main()
