import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import check_year_floor as c  # noqa: E402

# The shape of tx-dates.ts parseMonth before the 2026-12-01 red-team fix: 0026-03 became March 1926.
UNFLOORED = """
export function parseMonth(s) {
  const m = /^(\\d{4})-(\\d{2})$/.exec(s);
  if (!m) throw new Error("bad month");
  const y = +m[1], mo = +m[2];
  if (mo < 1 || mo > 12) throw new Error("bad month");
  return Date.UTC(y, mo - 1, 1);
}
"""


class YearFloor(unittest.TestCase):
    def test_an_unfloored_month_parser_is_flagged(self):
        self.assertEqual(c.scan_text(UNFLOORED), [3])

    def test_new_date_with_parts_is_flagged_too(self):
        text = UNFLOORED.replace("Date.UTC(y, mo - 1, 1)", "new Date(y, mo - 1, 1)")
        self.assertEqual(c.scan_text(text), [3])

    def test_a_1900_floor_passes(self):
        text = UNFLOORED.replace("if (mo < 1", "if (y < 1900 || mo < 1")
        self.assertEqual(c.scan_text(text), [])

    def test_a_round_trip_passes(self):
        text = UNFLOORED.replace("return Date.UTC(y, mo - 1, 1);",
                                 "const d = new Date(Date.UTC(y, mo - 1, 1));\n  d.setUTCFullYear(y);\n  return +d;")
        self.assertEqual(c.scan_text(text), [])

    def test_a_floor_in_a_helper_just_above_passes(self):
        # xer-schedule-check constraints.mjs: `at` adds 2000 to a year under 100, defined above the regex.
        text = """
export function parseLogDate(s) {
  const at = (y, m, d) => {
    if (y < 100) y += 2000;
    return Date.UTC(y, m, d);
  };
  let m;
  if ((m = /^(\\d{4})-(\\d{1,2})-(\\d{1,2})/.exec(s))) return at(+m[1], +m[2] - 1, +m[3]);
  return null;
}
"""
        self.assertEqual(c.scan_text(text), [])

    def test_a_month_name_formatter_ignores_the_year(self):
        # The bid-calculator proposal template: Date.UTC only to name the month; the year prints from the string.
        text = """
export function formatDate(isoDate) {
  const match = /^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const [, year, month, day] = match;
  const monthName = new Date(Date.UTC(Number(year), Number(month) - 1, 1))
    .toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  return `${Number(day)} ${monthName} ${year}`;
}
"""
        self.assertEqual(c.scan_text(text), [])

    def test_a_regex_whose_year_never_reaches_a_date_call_passes(self):
        text = 'export const ok = (s) => /^(\\d{4})-(\\d{2})$/.test(s);\n'
        self.assertEqual(c.scan_text(text), [])

    def test_the_date_call_must_be_in_the_same_block(self):
        text = UNFLOORED.replace("  return Date.UTC(y, mo - 1, 1);\n}", "  return [y, mo];\n}\n\nexport const t = () => Date.UTC(2026, 0, 1);")
        self.assertEqual(c.scan_text(text), [])

    def test_allowlisted_files_exist_so_the_list_cannot_go_stale(self):
        missing = [p for p in c.ALLOW if not (c.ROOT / p).is_file()]
        self.assertEqual(missing, [])

    def test_the_tree_is_green(self):
        # main() as the unwired check runs it, so unwired_checks.COVERED_BY_TREE_TEST skips that second scan.
        self.assertEqual(c.main([]), 0)


if __name__ == "__main__":
    unittest.main()
