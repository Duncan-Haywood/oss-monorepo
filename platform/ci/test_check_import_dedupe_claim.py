import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_import_dedupe_claim as c  # noqa: E402

# The shape of cmmc's gauge importer before the 2026-11-29 red-team fix.
EARLY = """
  for (let r = 1; r < table.length; r++) {
    const prior = seen.get(key);
    if (prior !== undefined) {
      issues.push({ line, message: `same gauge id as line ${prior}; only line ${prior} is imported.` });
      continue;
    }
    seen.set(key, line);
    for (const k of KINDS) {
      if (!raw(k)) continue;
    }
    if (status === "active" && intervalMonths === null) {
      note("in use with no calibration interval, so the row is left out.");
      continue;
    }
    plan.rows.push({ line });
  }
"""
# The NCR importer's: the claim inside an if around the number.
NESTED = """
  for (let r = 1; r < table.length; r++) {
    if (refCell) {
      const prior = seen.get(key);
      if (prior !== undefined) {
        note(`same NCR number as line ${prior}; only line ${prior} is imported.`);
        continue;
      }
      seen.set(key, line);
    }
    if (missing.length) continue;
    plan.rows.push({ line });
  }
"""
LATE = """
  for (let r = 1; r < table.length; r++) {
    const prior = seen.get(key);
    if (prior !== undefined) {
      issues.push({ line, message: `same gauge id as line ${prior}; only line ${prior} is imported.` });
      continue;
    }
    for (const k of KINDS) {
      if (!raw(k)) continue;
    }
    if (status === "active" && intervalMonths === null) continue;
    seen.set(key, line);
    plan.rows.push({ line });
  }
"""
# All-or-nothing (jobshop-quote): a duplicate is an error to fix, so an early claim is right.
ALL_OR_NOTHING = """
  for (const r of rows) {
    const first = seen.get(key);
    if (first !== undefined) {
      fail(`"${name}" is already on row ${first}`);
      continue;
    }
    seen.set(key, row);
    if (speed === undefined) {
      fail("needs a cut speed");
      continue;
    }
    plan.rows.push({ row });
  }
"""


class ImportDedupeClaim(unittest.TestCase):
    def test_flags_a_claim_before_a_skip(self):
        self.assertEqual(c.scan_text(EARLY), [(8, 14)])

    def test_flags_a_claim_inside_an_if(self):
        self.assertEqual(c.scan_text(NESTED), [(9, 11)])

    def test_accepts_a_claim_just_before_the_push(self):
        self.assertEqual(c.scan_text(LATE), [])

    def test_ignores_an_all_or_nothing_importer(self):
        self.assertEqual(c.scan_text(ALL_OR_NOTHING), [])

    def test_main_reads_importers_only_and_exits_1_on_a_hit(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            (root / "other.ts").write_text(EARLY)  # not an importer by name
            (root / "gauges-import.test.ts").write_text(EARLY)
            self.assertEqual(c.main([str(root)]), 0)
            (root / "gauges-import.ts").write_text(EARLY)
            self.assertEqual(c.main([str(root)]), 1)
            (root / "gauges-import.ts").write_text(LATE)
            self.assertEqual(c.main([str(root)]), 0)

    def test_the_tree_is_clean(self):
        self.assertEqual(c.main([]), 0)


if __name__ == "__main__":
    unittest.main()
