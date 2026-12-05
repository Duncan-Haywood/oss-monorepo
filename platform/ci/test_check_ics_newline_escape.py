import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_ics_newline_escape as c  # noqa: E402

# The 14 escapers the 2026-11-29 red-team run fixed, as they were.
LF_ONLY = [
    r'''const esc = (t) => String(t).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");''',
    r'''const icsText = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => `\\${c}`);''',
    r'''  const esc = (s) => String(s).replace(/[\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");''',
    r'''  const esc = (t) => String(t).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");''',
    r'''const esc = (t) => t.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");''',
]
FIXED = r'''const esc = (t) => String(t).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");'''


class IcsNewlineEscape(unittest.TestCase):
    def test_flags_each_lf_only_escaper(self):
        for line in LF_ONLY:
            self.assertEqual(c.scan_text(line), [1], line)

    def test_accepts_an_escaper_that_handles_cr(self):
        self.assertEqual(c.scan_text(FIXED), [])
        self.assertEqual(c.scan_text(r'''s.replace(/[\r\n]+/g, "\\n").replace(/;/g, "\\;")'''), [])

    def test_ignores_json_and_html_newline_escapes(self):
        # No ; or , escaping on the line: not an iCalendar TEXT escaper.
        self.assertEqual(c.scan_text(r'''const j = s.replace(/\n/g, "\\n").replace(/"/g, '\\"');'''), [])

    def test_main_reads_calendar_sources_only_and_exits_1_on_a_hit(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            (root / "cal.mjs").write_text('const L = ["BEGIN:VCALENDAR"];\n' + LF_ONLY[0] + "\n")
            (root / "other.mjs").write_text(LF_ONLY[0] + "\n")  # no calendar in it
            (root / "cal.test.mjs").write_text('"BEGIN:VCALENDAR"\n' + LF_ONLY[0] + "\n")
            self.assertEqual(c.main([str(root)]), 1)
            (root / "cal.mjs").write_text('const L = ["BEGIN:VCALENDAR"];\n' + FIXED + "\n")
            self.assertEqual(c.main([str(root)]), 0)

    def test_the_tree_is_clean(self):
        self.assertEqual(c.main([]), 0)


if __name__ == "__main__":
    unittest.main()
