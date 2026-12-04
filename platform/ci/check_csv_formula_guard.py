#!/usr/bin/env python3
"""Fail when a venture's CSV exporter has no spreadsheet formula-injection guard.

A cell that starts with `=`, `+`, `-` or `@` runs as a formula when the CSV is
opened in Excel or Google Sheets (CSV injection, CWE-1236). Our calculators
export what a visitor typed, and many prefill from a shared link, so a crafted
link plus "Download CSV" puts `=HYPERLINK(...)` in front of someone else. The
fix is one line: prefix such a cell with an apostrophe, unless it is a plain number
(`if (/^[=+\\-@\\t\\r]/.test(s) && !/^-?\\d+(\\.\\d+)?$/.test(s)) s = "'" + s;`).

A file counts as an exporter when it defines `toCsv` or exports a function whose
name ends in `Csv` (`ratingsCsv`, `reportCsv`, `findingsCsv`...), leaving out
readers and fixtures (`parse*`, `split*`, `read*`, `load*`, `import*`,
`sample*`, `example*`). It counts as guarded when
it contains a leading-formula-character test (`/^[=`, `/^[=+`, `^[=@]`) or
names the risk ("formula injection", "CSV injection"), or imports and calls an
exported guard function from a relative module (since 2026-11-25), directly or
as a callback (`row.map(csvCell)`, since 2026-12-04). On 2026-11-12, 203 of
235 exporters had no guard. They are listed in
`csv_formula_guard_baseline.txt`, a ratchet: a new unguarded exporter fails,
and so does a listed file that is now guarded or gone, so the list only shrinks.
On 2026-11-13 the exporter test was widened from `toCsv` alone (a red-team run
found tournament-pairing-manager's `ratingsCsv` and `standingsCsv` writing
player names unguarded, both invisible to the old test) and the baseline was
rewritten once to take in the exporters it newly sees.

A guard can also be present and still leak. On 2026-11-14 a red-team run found
wash-sale-checker exempting any cell that *starts* with a number
(`!/^-?\\d/.test(s)`), so a ticker typed as `-1+CMD|...` was written raw and a
spreadsheet ran it. So any number exemption next to the formula test must be
anchored at both ends (`!/^-?\\d+(\\.\\d+)?$/`); an unanchored one fails
on any venture file, with no baseline.

The guard's shape is checked too, also with no baseline (2026-11-16, red team).
insurance-commission-reconciler left `-` out of the class and defused it only
before a non-digit (`/^-[^\\d.]/`), so "-1+HYPERLINK(...)" was written raw; so a
line that defuses a cell must test all six of `= + - @ \\t \\r`. And about 100 guards
had no number exemption at all, so a negative amount or a change made mid-shift
(notice hours -1) left as the text "'-12.50", which a spreadsheet cannot sum
or sort and an accounting import rejects; so the line must also let a plain
number through (`!/^-?\\d+(\\.\\d+)?$/`, an anchored `/^-?\\d...$/.test` in a
`.replace` callback, or a `typeof ... "number"` test). A line that only warns
about a cell (a CSV checker's finding) writes nothing and is left alone.

    python3 platform/ci/check_csv_formula_guard.py [--root DIR] [--write-baseline]
"""
import argparse
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASELINE = Path(__file__).with_name("csv_formula_guard_baseline.txt")
EXPORTER = re.compile(
    r"(function\s+toCsv\b|\btoCsv\s*=\s*(\(|function|async)"
    r"|export\s+(async\s+)?function\s+(?!parse|split|read|load|import|sample|example)[a-z]\w*Csv\s*\()")
GUARD = re.compile(r"/\^\[=|\^\[=@\]|\^\[=\+|formula[- ]injection|csv[- ]injection", re.I)
# The formula test followed by a negated exemption regex: `/^[=+\-@\t\r]/.test(s) && !/^-?\d+$/.test(s)`.
EXEMPTION = re.compile(r"/\^\[=[^\]]*\]/\.test\([^)]*\)\s*&&\s*!\s*/(\^(?:\\/|[^/])*)/[a-z]*\.test\(")
SKIP_PARTS = {"node_modules", ".next", "dist", "build", ".git", "vendor"}
# The literal both EXEMPTION and GUARD_TEST start with. Testing it per file and
# per line before the regexes gives the same entries in a fraction of the time
# (docs/history/ci-perf-2026-11-20-paired-check-prefilters.md).
FORMULA_TEST = "/^[="


# EXPORTER's branches one at a time, each behind a literal it must contain.
# An alternation that starts with `function`, `\b` and `export` gives the
# regex engine no literal prefix to jump to, so it tried every branch at every
# character of every .mjs file (1.4 s of the check); a branch that starts with
# a literal is searched with a fast prefix scan. Same answers: an alternation
# matches somewhere exactly when one of its branches does
# (test_split_exporter_matches_the_alternation).
_EXPORTER_TOCSV = re.compile(r"function\s+toCsv\b|\btoCsv\s*=\s*(\(|function|async)")
_EXPORTER_EXPORT = re.compile(
    r"export\s+(async\s+)?function\s+(?!parse|split|read|load|import|sample|example)[a-z]\w*Csv\s*\(")


def is_exporter(text):
    if "Csv" not in text:
        return False
    if "toCsv" in text and _EXPORTER_TOCSV.search(text):
        return True
    return "export" in text and _EXPORTER_EXPORT.search(text) is not None


def is_guarded(text):
    return GUARD.search(text) is not None


def weak_exemptions(text):
    """Number exemptions beside a formula guard that are not anchored with `$`, so "-1+cmd" slips past."""
    return [m.group(1) for m in EXEMPTION.finditer(text) if not m.group(1).endswith("$")]


# A formula test in a guard: `/^[=+\-@\t\r]/.test(` or `.replace(/^[=+\-@\t\r]/,`.
GUARD_TEST = re.compile(r"/\^\[(=[^\]]*)\]/[a-z]*(?:\.test\(|,)")
# The line writes the apostrophe ("'" + s, `'${s}`, "'$&", `"'${...}`), so it defuses rather than warns.
DEFUSES = re.compile(r"\"'\"|`'\$\{|\"'\$&\"|`\"'\$\{")
NUMBER_PASSES = re.compile(r"!\s*/\^[^/]*\\d[^/]*\$/|/\^-\?\\d[^/]*\$/[a-z]*\.test|typeof\b[^;]*\bnumber\b")
NEEDED = (("=", "="), ("+", "+"), ("-", "-"), ("@", "@"), ("\\t", "\\t"), ("\\r", "\\r"))


def guard_shape(line):
    """Reasons a guard on this line defuses too little (a missing character) or too much (a plain number)."""
    if not DEFUSES.search(line):
        return []
    out = []
    for m in GUARD_TEST.finditer(line):
        missing = [shown for shown, lit in NEEDED if lit not in m.group(1)]
        if missing:
            out.append(f"the formula test is missing {' '.join(missing)}")
        if not NUMBER_PASSES.search(line):
            out.append("a plain number such as -12.50 is defused into text")
    return out


def _sources(root, exts):
    """Yield (repo-relative posix path, file name, text) for files under root/ventures ending in one of exts.

    One os.walk that prunes SKIP_PARTS directories, in place of one sorted
    rglob per pattern per scan: rglob builds a Path for all ~270 k entries
    under ventures/ and the three scans read the same files again
    (docs/history/ci-perf-2026-11-20-csv-guard-one-walk.md). Like rglob, it
    does not descend into symlinked directories.
    """
    base = root / "ventures"
    prefix = base.relative_to(root).as_posix()
    for dirpath, dirnames, filenames in os.walk(base):
        dirnames[:] = [d for d in dirnames if d not in SKIP_PARTS]
        reldir = os.path.relpath(dirpath, base)
        reldir = prefix if reldir == "." else f"{prefix}/{reldir.replace(os.sep, '/')}"
        for name in filenames:
            if not name.endswith(exts):
                continue
            try:
                with open(os.path.join(dirpath, name), encoding="utf-8", errors="replace") as fh:
                    text = fh.read()
            except OSError:
                continue
            yield f"{reldir}/{name}", name, text


def _shape_entries(rel, text):
    # guard_shape reports only through GUARD_TEST, which needs "/^[=".
    if FORMULA_TEST not in text:
        return []
    out = []
    for n, line in enumerate(text.splitlines(), 1):
        if FORMULA_TEST not in line:
            continue
        for reason in guard_shape(line):
            out.append(f"{rel}:{n}: {reason}")
    return out


def _weak_entries(rel, text):
    # EXEMPTION starts with the literal "/^[=".
    if FORMULA_TEST not in text:
        return []
    return [f"{rel}:{n}" for n, line in enumerate(text.splitlines(), 1)
            if FORMULA_TEST in line and weak_exemptions(line)]


SHAPE_EXTS = (".mjs", ".js", ".html", ".ts", ".tsx")
WEAK_EXTS = (".mjs", ".js", ".html")


# `import { csvCell, q as cell } from "./csv.mjs"`: named imports from a relative specifier.
NAMED_IMPORT = re.compile(r"""\bimport\s*\{([^}]*)\}\s*from\s*["'](\.{1,2}/[^"']+)["']""")
# `export const csvCell = (s) =>` or `export function csvCell(`: the name a guard line can belong to.
EXPORTED_NAME = re.compile(r"\bexport\s+(?:const|let|function)\s+([A-Za-z_$][\w$]*)")
GUARD_REACH = 6  # lines a guard may sit below the export that owns it
# A function defined without `export` (`const cell = (v) => {`, `function cell(`): a guard
# under it belongs to that private helper, not to the export around it (greenbutton's espiToCsv).
LOCAL_FUNCTION = re.compile(r"^\s*(?:(?:const|let)\s+[\w$]+\s*=\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*=>|(?:async\s+)?function\s+[\w$]+\s*\()")


def guard_exports(text):
    """Names this module exports whose definition holds the formula guard (a test line within GUARD_REACH lines)."""
    lines = text.splitlines()
    names = set()
    for n, line in enumerate(lines):
        if not GUARD_TEST.search(line) or not DEFUSES.search(line):
            continue
        for back in range(n, max(-1, n - GUARD_REACH - 1), -1):
            m = EXPORTED_NAME.search(lines[back])
            if m:
                names.add(m.group(1))
                break
            if LOCAL_FUNCTION.search(lines[back]):
                break
    return names


def _imported_guards(rel, text, guards_by_module):
    """True when the file imports a guard function from a relative module and calls it."""
    base = rel.rsplit("/", 1)[0]
    code = COMMENTS.sub(" ", text)
    for names, spec in NAMED_IMPORT.findall(text):
        target = os.path.normpath(f"{base}/{spec}").replace(os.sep, "/")
        targets = [target] + ([target[:-3] + ".ts", target[:-3] + ".tsx"] if target.endswith(".js") else [])
        guards = set().union(*(guards_by_module.get(t, set()) for t in targets))
        for item in names.split(","):
            parts = item.split()
            if not parts or parts[0] not in guards:
                continue
            local = parts[-1] if len(parts) == 3 and parts[1] == "as" else parts[0]
            if _uses(local, code):
                return True
    return False


# Comments say a guard is used without using it: `/* cells go through csvCell (csv.mjs) */`
# once cleared an exporter that never called it. A line comment must start the line or follow
# whitespace, so a URL's `https://` inside a string is left alone.
COMMENTS = re.compile(r"/\*.*?\*/|(?:^|(?<=\s))//[^\n]*", re.S)


def _uses(local, code):
    """A call (`csvCell(c)`) or a callback (`row.map(csvCell)`, `cells.map((c) => csvCell(c))`).

    The callback form was missed until 2026-12-04: cmmc-site's policyCsv writes
    every cell through `row.map(csvCell)`, and its run had to add a comment
    naming formula injection to get past the check (PR #21200).
    """
    name = re.escape(local)
    return re.search(rf"(?<![\w$.]){name}\s*\(|\.(?:map|forEach|flatMap)\(\s*{name}\s*[),]", code) is not None


def _unguarded(candidates, guards_by_module):
    """Exporters with no guard of their own and none imported.

    Since 2026-11-25 an exporter that imports and calls a guard function from
    a sibling (`csvCell` from `./csv.mjs`) counts as guarded: four runs in
    three days had to paste a comment into such a file to satisfy the check.
    The imported name must be an export whose own definition defuses the cell
    (`guard_exports`), so importing some other helper from a module that
    happens to guard a private cell does not count, and the shape check still
    reads the guard line where it lives.
    """
    return sorted(rel for rel, text in candidates
                  if not _imported_guards(rel, text, guards_by_module))


def scan_all(root):
    """One walk and one read per file: (scan(root), scan_weak(root), scan_shape(root))."""
    candidates, guards_by_module, weak, shape = [], {}, [], []
    for rel, name, text in _sources(root, SHAPE_EXTS):
        if ".test." not in name:
            shape += _shape_entries(rel, text)
            if name.endswith(WEAK_EXTS):
                weak += _weak_entries(rel, text)
            if FORMULA_TEST in text:
                names = guard_exports(text)
                if names:
                    guards_by_module[rel] = names
        if (name.endswith(".mjs") and not name.endswith(".test.mjs")
                and is_exporter(text) and not is_guarded(text)):
            candidates.append((rel, text))
    return _unguarded(candidates, guards_by_module), sorted(weak), sorted(shape)


def scan_shape(root):
    """Return sorted 'path:line: reason' entries for guards of the wrong shape under root/ventures."""
    out = []
    for rel, name, text in _sources(root, SHAPE_EXTS):
        if ".test." not in name:
            out += _shape_entries(rel, text)
    return sorted(out)


def scan_weak(root):
    """Return sorted 'path:line' entries for unanchored number exemptions under root/ventures."""
    out = []
    for rel, name, text in _sources(root, WEAK_EXTS):
        if ".test." not in name:
            out += _weak_entries(rel, text)
    return sorted(out)


def scan(root):
    """Return sorted repo-relative paths of unguarded exporters under root/ventures."""
    return scan_all(root)[0]


def read_baseline(path):
    if not path.exists():
        return set()
    return {ln.strip() for ln in path.read_text().splitlines() if ln.strip() and not ln.startswith("#")}


def compare(found, baseline):
    found = set(found)
    return sorted(found - baseline), sorted(baseline - found)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--root", type=Path, default=ROOT)
    ap.add_argument("--baseline", type=Path, default=BASELINE)
    ap.add_argument("--write-baseline", action="store_true")
    a = ap.parse_args(argv)
    found, weak, shape = scan_all(a.root)
    if a.write_baseline:
        a.baseline.write_text(
            "# Venture CSV exporters with no formula-injection guard (check_csv_formula_guard.py).\n"
            "# Ratchet: remove a line when you add the guard; never add one.\n" + "".join(f + "\n" for f in found))
        print(f"wrote {len(found)} entries to {a.baseline}")
        return 0
    new, stale = compare(found, read_baseline(a.baseline))
    for f in new:
        print(f"{f}: CSV exporter has no spreadsheet formula-injection guard. Prefix cells starting "
              "=, +, -, @, tab or CR with an apostrophe (see ventures/ucr-fee-calculator/calc.mjs csvCell).")
    for f in stale:
        print(f"{f}: listed in {a.baseline.name} but now guarded or gone; delete its line.")
    for f in weak:
        print(f"{f}: the number exemption beside the formula guard is not anchored with $, so a cell such as "
              "-1+CMD|... passes as a number; use !/^-?\\d+(\\.\\d+)?$/.")
    for f in shape:
        print(f"{f}; test all of = + - @ \\t \\r and let a plain number through: "
              "if (/^[=+\\-@\\t\\r]/.test(s) && !/^-?\\d+(\\.\\d+)?$/.test(s)) s = \"'\" + s;")
    if new or stale or weak or shape:
        return 1
    print(f"csv formula guard: ok ({len(found)} unguarded exporters still on the baseline)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
