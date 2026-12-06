import contextlib
import io
import tempfile
import unittest
from pathlib import Path

import check_csv_formula_guard as g

UNGUARDED = 'export function toCsv(r) { return r.map((c) => (/[",\\n]/.test(c) ? `"${c}"` : c)).join(","); }\n'
GUARDED = UNGUARDED.replace("export", "const q = (s) => (/^[=+\\-@\\t\\r]/.test(s) && !/^-?\\d+(\\.\\d+)?$/.test(s) ? \"'\" + s : s);\nexport")


class CsvFormulaGuard(unittest.TestCase):
    def tree(self, files, baseline=""):
        d = Path(tempfile.mkdtemp())
        for rel, text in files.items():
            p = d / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(text)
        (d / "base.txt").write_text(baseline)
        return d

    def run_main(self, d):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = g.main(["--root", str(d), "--baseline", str(d / "base.txt")])
        return code, out.getvalue()

    def test_detects_exporters_and_guards(self):
        self.assertTrue(g.is_exporter(UNGUARDED))
        self.assertTrue(g.is_exporter("export const toCsv = (rows) => rows.join()"))
        self.assertFalse(g.is_exporter("import { toCsv } from './calc.mjs';"))

    def test_exporters_with_other_names_count_but_readers_do_not(self):
        # 2026-11-13: ratingsCsv and standingsCsv wrote player names unguarded
        # and the toCsv-only test never saw them.
        self.assertTrue(g.is_exporter("export function ratingsCsv(rows, method) {"))
        self.assertTrue(g.is_exporter("export async function reportCsv(r) {"))
        for reader in ("parseCsv", "splitCsvLine", "readCsv", "sampleCsv", "exampleCsv", "loadCsv", "importCsv"):
            self.assertFalse(g.is_exporter(f"export function {reader}(text) {{"), reader)
        # 2026-11-23: blackoutsFromCsv reads a sign-up sheet's CSV; it writes no cell.
        self.assertFalse(g.is_exporter("export function blackoutsFromCsv(csv, teams) {"))
        self.assertTrue(g.is_exporter("export function fromCsvToReportCsv(r) {"), "only a name ending FromCsv reads")
        self.assertFalse(g.is_exporter("function ratingsCsv(rows) {"), "unexported helpers stay out")
        self.assertFalse(g.is_guarded(UNGUARDED))
        self.assertTrue(g.is_guarded(GUARDED))
        self.assertTrue(g.is_guarded("if (/^[=@]/.test(v)) warn()"))

    def test_new_unguarded_exporter_fails(self):
        code, out = self.run_main(self.tree({"ventures/a/calc.mjs": UNGUARDED}))
        self.assertEqual(code, 1)
        self.assertIn("ventures/a/calc.mjs", out)

    def test_baselined_exporter_passes_and_guarded_one_needs_no_entry(self):
        d = self.tree({"ventures/a/calc.mjs": UNGUARDED, "ventures/b/calc.mjs": GUARDED,
                       "ventures/a/calc.test.mjs": UNGUARDED, "ventures/a/node_modules/x.mjs": UNGUARDED},
                      "# comment\nventures/a/calc.mjs\n")
        self.assertEqual(self.run_main(d)[0], 0)

    def test_an_exporter_calling_an_imported_guard_counts_as_guarded(self):
        # 2026-11-25: four runs had to paste a comment into exporters whose
        # csvCell guard lived in an imported sibling module.
        guard = GUARDED.replace("const q", "export const csvCell").replace(" ? \"'\"", " ? \"'\"")
        use = UNGUARDED.replace("? `\"${c}\"` : c", "? `\"${csvCell(c)}\"` : csvCell(c)")
        aliased = UNGUARDED.replace("? `\"${c}\"` : c", ": cell(c)")
        d = self.tree({
            "ventures/a/csv.mjs": guard,
            "ventures/a/export.mjs": 'import { csvCell } from "./csv.mjs";\n' + use,
            "ventures/a/alias.mjs": 'import { x, csvCell as cell } from "./csv.mjs";\n' + aliased,
            "ventures/a/unused.mjs": 'import { csvCell } from "./csv.mjs";\n' + UNGUARDED,
            "ventures/a/lib/q.ts": guard,
            "ventures/c/export.mjs": 'import { csvCell } from "../a/lib/q.js";\n' + use,
            # A module that guards only a private helper exports no guard.
            "ventures/b/helpers.mjs": GUARDED.replace("export function toCsv", "export function espiToCsv"),
            "ventures/b/export.mjs": 'import { espiToCsv } from "./helpers.mjs";\n' + UNGUARDED + "espiToCsv(x);\n",
        })
        self.assertEqual(g.guard_exports(guard), {"csvCell"})
        self.assertEqual(g.guard_exports(GUARDED), set())
        nested = "export function espiToCsv(t) {\n  const cell = (v) => (/^[=+\\-@\\t\\r]/.test(v) && !/^-?\\d+(\\.\\d+)?$/.test(v) ? \"'\" + v : v);\n}\n"
        self.assertEqual(g.guard_exports(nested), set(), "a private helper's guard is not the export's")
        self.assertEqual(g.scan(d), ["ventures/a/unused.mjs", "ventures/b/export.mjs"])

    def test_typescript_exporters_are_read_and_their_guards_followed(self):
        # 2026-12-05 (red team): only .mjs files were read for exporters, so every TypeScript
        # exporter in the paid apps went unchecked. Reading them needs the ways those apps reach a
        # guard: a path alias, a regex constant, a wrapper, a re-export, and plain delegation.
        app = "ventures/v/apps/v/src/"
        unguarded_ts = "export function itemsCsv(rows: string[][]): string {\n  return rows.map((r) => r.join(\",\")).join(\"\\n\");\n}\n"
        safe = ("const FORMULA_START = /^[=+\\-@\\t\\r]/;\nconst PLAIN = /^-?\\d+(\\.\\d+)?$/;\n"
                "export function formulaSafe(s: string): string {\n  return FORMULA_START.test(s) && !PLAIN.test(s) ? `'${s}` : s;\n}\n")
        wrapper = ('import { formulaSafe } from "@shared/csv-safe";\n'
                   "export function csvCell(v: string): string {\n  const s = formulaSafe(v);\n  return s;\n}\n")
        d = self.tree({
            app + "shared/csv-safe.ts": safe,
            app + "worker/export/csv.ts": wrapper,
            # Passed as a callback through the wrapper, two hops from the regex.
            app + "worker/cash.ts": 'import { csvCell } from "./export/csv";\n'
                                    "export function cashCsv(r: string[][]) {\n  return r.map((x) => x.map(csvCell).join(\",\")).join(\"\\n\");\n}\n",
            # Re-exported bare, then imported from the re-exporter.
            app + "shared/rate-card.ts": 'import { csvCell } from "../worker/export/csv";\nexport { csvCell };\n',
            app + "shared/customers.ts": 'import { csvCell } from "./rate-card";\n'
                                         "export function customersCsv(r: string[]) {\n  return r.map(csvCell).join(\",\");\n}\n",
            # Pure delegation to a module that guards its own cells.
            app + "shared/gauges.ts": GUARDED.replace("export function toCsv", "export function gaugeListCsv"),
            app + "worker/gauges.ts": 'import { gaugeListCsv } from "@shared/gauges";\n'
                                      "export async function gaugeCsv(rows) {\n  return gaugeListCsv(rows);\n}\n",
            # Delegates, but also writes cells of its own: not let off.
            app + "worker/mixed.ts": 'import { gaugeListCsv } from "@shared/gauges";\n' + unguarded_ts + "gaugeListCsv(x);\n",
            app + "worker/raw.ts": unguarded_ts,
            app + "worker/marked.ts": "// csv-safe: importer-only. The agency's upload keeps text as typed.\n" + unguarded_ts,
            app + "worker/raw.test.ts": unguarded_ts,
            app + "worker/types.d.ts": unguarded_ts,
        })
        self.assertEqual(g.scan(d), [app + "worker/mixed.ts", app + "worker/raw.ts"])

    def test_a_regex_constant_missing_a_character_is_no_guard(self):
        weak = "const F = /^[=+@]/;\nexport function f(s) {\n  return F.test(s) ? `'${s}` : s;\n}\n"
        self.assertEqual(g.guard_exports(weak), set())
        full = weak.replace("[=+@]", "[=+\\-@\\t\\r]")
        self.assertEqual(g.guard_exports(full), {"f"})

    def test_aliases_resolve_inside_an_app_src_only(self):
        rel = "ventures/v/apps/v/src/worker/a.ts"
        self.assertIn("ventures/v/apps/v/src/shared/csv.ts", g._resolve(rel, "@shared/csv"))
        self.assertIn("ventures/n/src/lib/x.ts", g._resolve("ventures/n/src/app/p.tsx", "@/lib/x"))
        self.assertEqual(g._resolve("ventures/v/lib/a.ts", "@shared/csv"), [])
        self.assertEqual(g._resolve(rel, "@unknown/csv"), [])

    def test_is_guarded_matches_guard(self):
        for text in (GUARDED, UNGUARDED, "if (/^[=@]/.test(v)) warn()", "x = '^[=+'", "// Formula Injection",
                     "// CSV-injection", "// csv-safe: importer-only", "// CSV-SAFE: x", "unsafe: true", "injection"):
            self.assertEqual(g.is_guarded(text), g.GUARD.search(text) is not None, text)

    def test_a_guard_named_only_in_a_comment_does_not_count(self):
        # PR #21586: a comment naming the guard once cleared an exporter that never called it.
        guard = GUARDED.replace("const q", "export const csvCell")
        imp = 'import { csvCell } from "./csv.mjs";\n'
        d = self.tree({
            "ventures/a/csv.mjs": guard,
            "ventures/a/mapped.mjs": imp + UNGUARDED + "rows.map((r) => r.map(csvCell).join(','));\n",
            "ventures/a/each.mjs": imp + UNGUARDED + "cells.flatMap(csvCell);\n",
            "ventures/a/commented.mjs": imp + "/** cells go through csvCell (csv.mjs) */\n" + UNGUARDED
            + "// csvCell(x) would guard this\n",
            "ventures/a/url.mjs": imp + UNGUARDED + 'const u = "https://x.test/"; csvCell(u);\n',
        })
        self.assertEqual(g.scan(d), ["ventures/a/commented.mjs"])

    def test_stale_baseline_entry_fails_so_the_list_shrinks(self):
        d = self.tree({"ventures/a/calc.mjs": GUARDED}, "ventures/a/calc.mjs\n")
        code, out = self.run_main(d)
        self.assertEqual(code, 1)
        self.assertIn("delete its line", out)

    def test_repository_is_green(self):
        self.assertEqual(g.compare(g.scan(g.ROOT), g.read_baseline(g.BASELINE)), ([], []))



class WeakNumberExemption(unittest.TestCase):
    # 2026-11-14: wash-sale-checker exempted /^-?\d/ (unanchored), so "-1+CMD|..." reached the sheet raw.
    def test_unanchored_exemption_is_flagged(self):
        for line in ('if (/^[=+\\-@\\t\\r]/.test(s) && !/^-?\\d/.test(s)) s = "\'" + s;',
                     'const t = /^[=+\\-@\\t\\r]/.test(s) && !/^-?\\d/.test(s) ? "\'" + s : s;',
                     'if (/^[=+\\-@]/.test(v) && !/^[-+]?[\\d.]+/i.test(v)) v = "\'" + v;'):
            self.assertTrue(g.weak_exemptions(line), line)

    def test_anchored_exemptions_and_plain_guards_pass(self):
        for line in ('if (/^[=+\\-@\\t\\r]/.test(s) && !/^-?\\d+(\\.\\d+)?$/.test(s)) s = "\'" + s;',
                     'const defuse = (s) => (/^[=+\\-@\\t\\r]/.test(s) && !/^[+-]?\\d[\\d.,]*$/.test(s) ? "\'" + s : s);',
                     'if (/^[=+\\-@\\t\\r]/.test(s) && !/^-?\\d+(\\.\\d+)?(e[-+]?\\d+)?$/i.test(s)) s = `\'${s}`;',
                     'if (/^[=+\\-@\\t\\r]/.test(s)) s = "\'" + s;'):
            self.assertEqual(g.weak_exemptions(line), [], line)

    def test_main_fails_on_a_weak_exemption_with_no_baseline_escape(self):
        d = Path(tempfile.mkdtemp())
        p = d / "ventures" / "x" / "calc.mjs"
        p.parent.mkdir(parents=True)
        p.write_text('const cell = (s) => (/^[=+\\-@\\t\\r]/.test(s) && !/^-?\\d/.test(s) ? "\'" + s : s);\n'
                     'export function reportCsv(r) { return r.map(cell).join(","); }\n')
        (d / "base.txt").write_text("")
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = g.main(["--root", str(d), "--baseline", str(d / "base.txt")])
        self.assertEqual(code, 1)
        self.assertIn("ventures/x/calc.mjs:1", out.getvalue())


class GuardShape(unittest.TestCase):
    # 2026-11-16 (red team): insurance-commission-reconciler defused "-" only before a non-digit
    # (`/^[=+@\t\r]/.test(s) || /^-[^\d.]/.test(s)`), so "-1+HYPERLINK(...)" reached the sheet raw; and about 100 guards
    # with no number exemption wrote a negative amount or notice hours as the text "'-12.50", which a sheet cannot sum.
    def test_a_class_without_minus_tab_or_cr_is_flagged(self):
        for line in ('if (/^[=+@\\t\\r]/.test(s) || /^-[^\\d.]/.test(s)) s = "\'" + s;',
                     'if (/^[=+\\-@]/.test(t) && !/^-?\\d+(\\.\\d+)?$/.test(t)) t = `\'${t}`;'):
            self.assertTrue(any("missing" in r for r in g.guard_shape(line)), line)

    def test_a_guard_with_no_number_exemption_is_flagged(self):
        for line in ('if (/^[=+\\-@\\t\\r]/.test(s)) s = "\'" + s;',
                     'const t = String(v ?? "").replace(/^[=+\\-@\\t\\r]/, "\'$&");'):
            self.assertTrue(any("plain number" in r for r in g.guard_shape(line)), line)

    def test_complete_guards_and_detectors_pass(self):
        for line in ('if (/^[=+\\-@\\t\\r]/.test(s) && !/^-?\\d+(\\.\\d+)?$/.test(s)) s = "\'" + s;',
                     'const safe = /^[=+\\-@\\t\\r]/.test(s) && !/^-?\\d+(\\.\\d+)?$/.test(s) ? "\'" + s : s;',
                     'const t = String(v ?? "").replace(/^[=+\\-@\\t\\r]/, (c, _i, all) => (/^-?\\d+(\\.\\d+)?$/.test(all) ? c : "\'" + c));',
                     'if (/^[=+\\-@\\t\\r]/.test(s) && typeof v !== "number") s = "\'" + s;',
                     # a checker that only warns about a cell, never writes one
                     'if (/^[=@]/.test(v) || /^[+-]\\D/.test(v)) add("warning", L, "starts with a formula character");'):
            self.assertEqual(g.guard_shape(line), [], line)

    def test_main_fails_on_a_bad_guard_shape_with_no_baseline_escape(self):
        d = Path(tempfile.mkdtemp())
        p = d / "ventures" / "x" / "calc.mjs"
        p.parent.mkdir(parents=True)
        p.write_text('const cell = (s) => (/^[=+@\\t\\r]/.test(s) || /^-[^\\d.]/.test(s) ? "\'" + s : s);\n'
                     'export function reportCsv(r) { return r.map(cell).join(","); }\n')
        (d / "base.txt").write_text("")
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = g.main(["--root", str(d), "--baseline", str(d / "base.txt")])
        self.assertEqual(code, 1)
        self.assertIn("ventures/x/calc.mjs:1", out.getvalue())

    def test_split_exporter_matches_the_alternation(self):
        # is_exporter tries EXPORTER's branches one at a time behind literal
        # prefilters (docs/history/ci-perf-2026-11-20-csv-guard-one-walk.md);
        # it must agree with the single alternation on every case.
        cases = [UNGUARDED, GUARDED, "", "Csv", "toCsv", "function toCsv(r){}", "function toCsvRow(r){}",
                 "export const toCsv = (rows) => rows.join()", "toCsv = function () {}", "toCsv = async () => 1",
                 "xtoCsv = () => 1", "import { toCsv } from './calc.mjs';", "export function ratingsCsv(r) {}",
                 "export async function reportCsv (r) {}", "export function parseCsv(t) {}",
                 "export function sampleCsv() {}", "export function Csv() {}", "export function findingsCsvRows() {}",
                 "export\n  function\tstandingsCsv(\n", "export default function aCsv() {}",
                 "export function blackoutsFromCsv(c) {}", "export function FromCsv() {}"]
        for text in cases:
            self.assertEqual(g.is_exporter(text), g.EXPORTER.search(text) is not None, text)

    def test_scan_all_matches_the_three_scans(self):
        weak = "const q = (s) => (/^[=+\\-@\\t\\r]/.test(s) && !/^-?\\d/.test(s) ? \"'\" + s : s);\n"
        shape = "const q = (s) => (/^[=+@]/.test(s) ? \"'\" + s : s);\n"
        d = CsvFormulaGuard.tree(self, {"ventures/a/calc.mjs": UNGUARDED, "ventures/a/ok.mjs": GUARDED,
                       "ventures/a/calc.test.mjs": UNGUARDED + weak + shape,
                       "ventures/a/calc.test.helper.mjs": UNGUARDED,
                       "ventures/a/node_modules/x/calc.mjs": UNGUARDED + weak,
                       "ventures/b/dist/calc.mjs": UNGUARDED, "ventures/b/app/page.tsx": shape,
                       "ventures/b/app/page.ts": weak, "ventures/b/index.html": weak + shape,
                       "ventures/b/deep/er/x.js": shape})
        both = g.scan_all(d)
        self.assertEqual(both, (g.scan(d), g.scan_weak(d), g.scan_shape(d)))
        self.assertEqual(both[0], ["ventures/a/calc.mjs", "ventures/a/calc.test.helper.mjs"])
        self.assertEqual(both[1], ["ventures/b/index.html:1"])
        self.assertEqual(sorted({e.split(":")[0] for e in both[2]}),
                         ["ventures/b/app/page.ts", "ventures/b/app/page.tsx", "ventures/b/deep/er/x.js",
                          "ventures/b/index.html"])

    def test_repository_has_no_bad_guard_shapes(self):
        self.assertEqual(g.scan_shape(g.ROOT), [])


if __name__ == "__main__":
    unittest.main()
