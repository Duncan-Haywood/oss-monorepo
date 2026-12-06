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
`sample*`, `example*`, and `*FromCsv`, which builds something from a CSV it
reads: league-schedule-generator's `blackoutsFromCsv`, 2026-11-23). It counts as guarded when
it contains a leading-formula-character test (`/^[=`, `/^[=+`, `^[=@]`) or
names the risk ("formula injection", "CSV injection"), or imports and calls an
exported guard function from a relative module (since 2026-11-25). On 2026-11-12, 203 of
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

Until 2026-12-05 only `.mjs` files were read for exporters, so the TypeScript
apps behind the paid bets (cmmc, payapps, jobshop-quote, seller-books) had no
check at all (red team). They are read now, with the ways those apps reach a
guard: `@shared/...` and `@/...` path aliases, a regex constant that tests every
character (payapps' `formulaSafe`), a wrapper around an imported guard (its
`csvCell`), a re-export (`export { csvField }`), a guard passed as a callback
(`.map(csvCell)`), and a route that writes no CSV itself and only returns
another module's guarded exporter (cmmc's `gaugeCsv`). A file that writes a
CSV on purpose without the apostrophe (an upload file another system reads as
typed, an import preview) says why in a `// csv-safe: <reason>` comment, the
convention payapps' `csv-cells.test.ts` already used. The first run found 34
TypeScript exporters the check had never seen: 29 already guarded through one of
those routes, four deliberate, and one real defect (print-atelier's catalog
feed wrote brand, link and labels unquoted, so a comma shifted columns).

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
    r"|export\s+(async\s+)?function\s+(?!parse|split|read|load|import|sample|example)[a-z]\w*(?<!From)Csv\s*\()")
GUARD = re.compile(r"/\^\[=|\^\[=@\]|\^\[=\+|formula[- ]injection|csv[- ]injection|csv-safe:", re.I)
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
    r"export\s+(async\s+)?function\s+(?!parse|split|read|load|import|sample|example)[a-z]\w*(?<!From)Csv\s*\(")


def is_exporter(text):
    if "Csv" not in text:
        return False
    if "toCsv" in text and _EXPORTER_TOCSV.search(text):
        return True
    return "export" in text and _EXPORTER_EXPORT.search(text) is not None


_INJECTION = re.compile(r"formula[- ]injection|csv[- ]injection", re.I)
_SAFE_MARK = re.compile(r"csv-safe:", re.I)


def is_guarded(text):
    """GUARD, branch by branch behind a literal: its case-insensitive alternation has no literal prefix
    and cost a second over the TypeScript apps (test_is_guarded_matches_guard)."""
    if "/^[=" in text or "^[=@]" in text or "^[=+" in text:
        return True
    if ("njection" in text or "NJECTION" in text) and _INJECTION.search(text):
        return True
    return ("afe:" in text or "AFE:" in text) and _SAFE_MARK.search(text) is not None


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
# Files read for exporters. Until 2026-12-05 only .mjs, so every TypeScript exporter in the paid
# apps (cmmc, payapps, jobshop-quote, seller-books) was invisible to the check (red team).
EXPORTER_EXTS = (".mjs", ".js", ".ts", ".tsx")
# Tests and type declarations are not exporters (`calc.test.mjs`, `a.spec.ts`, `types.d.ts`); a
# helper named `calc.test.helper.mjs` still is, as it was when only `.test.mjs` was left out.
TEST_FILE = re.compile(r"\.(?:test|spec)\.(?:mjs|js|ts|tsx)$|\.d\.ts$")


# `import { csvCell, q as cell } from "./csv.mjs"`: named imports from a relative specifier.
NAMED_IMPORT = re.compile(r"""import\s*\{([^}]*)\}\s*from\s*["']((?:\.{1,2}|@[\w-]*)/[^"']+)["']""")
# A TypeScript app's path aliases (`"@shared/*": ["./src/shared/*"]` in every pnpm venture's
# tsconfig, `"@/*": ["./src/*"]` in a Next.js one): `@shared/csv-safe` is src/shared/csv-safe.ts.
ALIAS_DIRS = {"@shared": "shared", "@worker": "worker", "@client": "client", "@site": "site", "@": ""}
MODULE_EXTS = (".ts", ".tsx", ".js", ".mjs", "/index.ts", "/index.js")


def _resolve(rel, spec):
    """The repo-relative module paths an import specifier in file `rel` may name."""
    head, _, tail = spec.partition("/")
    if head.startswith("@"):
        if head not in ALIAS_DIRS or "/src/" not in f"/{rel}":
            return []
        src = rel[: rel.rindex("/src/") + len("/src/")] if "/src/" in rel else ""
        sub = ALIAS_DIRS[head]
        target = f"{src}{sub}/{tail}" if sub else f"{src}{tail}"
    else:
        target = os.path.normpath(f"{rel.rsplit('/', 1)[0]}/{spec}").replace(os.sep, "/")
    out = [target]
    if target.endswith(".js"):
        out += [target[:-3] + ".ts", target[:-3] + ".tsx"]
    elif not target.endswith((".ts", ".tsx", ".mjs", ".js")):
        out += [target + e for e in MODULE_EXTS]
    return out
# `export const csvCell = (s) =>` or `export function csvCell(`: the name a guard line can belong to.
EXPORTED_NAME = re.compile(r"\bexport\s+(?:const|let|function)\s+([A-Za-z_$][\w$]*)")
GUARD_REACH = 6  # lines a guard may sit below the export that owns it
# A function defined without `export` (`const cell = (v) => {`, `function cell(`): a guard
# under it belongs to that private helper, not to the export around it (greenbutton's espiToCsv).
LOCAL_FUNCTION = re.compile(r"^\s*(?:(?:const|let)\s+[\w$]+\s*=\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*=>|(?:async\s+)?function\s+[\w$]+\s*\()")


# `const FORMULA_START = /^[=+\-@\t\r]/;` then `FORMULA_START.test(s) && ... ? `'${s}` : s` (payapps' formulaSafe).
REGEX_CONST = re.compile(r"\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*/\^\[(=[^\]]*)\]/")


def _guard_consts(text):
    """Names of regex constants that test every formula character."""
    return {m.group(1) for m in REGEX_CONST.finditer(text)
            if all(lit in m.group(2) for _, lit in NEEDED)}


def guard_exports(text, calls=()):
    """Names this module exports whose definition holds the formula guard (a guard line within GUARD_REACH lines).

    A guard line defuses a cell with an inline formula test, with a regex constant that tests every
    formula character, or (`calls`, since 2026-12-05) calls a guard imported from another module, so
    a wrapper such as payapps' `csvCell` around `formulaSafe` is a guard too.
    """
    lines = text.splitlines()
    consts = _guard_consts(text) if FORMULA_TEST in text else set()
    call_re = re.compile(r"(?<![\w$.])(?:%s)\s*\(" % "|".join(map(re.escape, calls))) if calls else None
    names = set()
    tests = [f"{c}.test(" for c in consts]
    for n, line in enumerate(lines):
        # Substring tests first: most lines hold none of the guard's literals.
        inline = FORMULA_TEST in line and GUARD_TEST.search(line) and DEFUSES.search(line)
        named = tests and any(t in line for t in tests) and DEFUSES.search(line)
        called = (call_re is not None and any(c in line for c in calls) and call_re.search(line)
                  and not EXPORTED_NAME.search(line))
        if not (inline or named or called):
            continue
        for back in range(n, max(-1, n - GUARD_REACH - 1), -1):
            m = EXPORTED_NAME.search(lines[back])
            if m:
                names.add(m.group(1))
                break
            if LOCAL_FUNCTION.search(lines[back]):
                break
    return names


_IMPORTS_CACHE = {}


def _imports(rel, text):
    """(local name, imported name, candidate module paths) for each named import, parsed once per file."""
    key = (rel, len(text), hash(text))
    if key not in _IMPORTS_CACHE:
        _IMPORTS_CACHE[key] = list(_parse_imports(rel, text)) if "import" in text else []
    return _IMPORTS_CACHE[key]


def _parse_imports(rel, text):
    for names, spec in NAMED_IMPORT.findall(text):
        targets = _resolve(rel, spec)
        for item in names.split(","):
            parts = item.split()
            if parts and parts[0] == "type":
                parts = parts[1:]
            if not parts:
                continue
            local = parts[-1] if len(parts) == 3 and parts[1] == "as" else parts[0]
            yield local, parts[0], targets


# Comments say a guard is used without using it: `/* cells go through csvCell (csv.mjs) */`
# once cleared an exporter that never called it (PR #21586). A line comment must start the
# line or follow whitespace, so a URL's `https://` inside a string is left alone.
COMMENTS = re.compile(r"/\*.*?\*/|(?:^|(?<=\s))//[^\n]*", re.S)
_CODE_CACHE = {}


def _code(text):
    """`text` with comments blanked, computed once per file."""
    key = (len(text), hash(text))
    if key not in _CODE_CACHE:
        _CODE_CACHE[key] = COMMENTS.sub(" ", text)
    return _CODE_CACHE[key]


def _called(local, text):
    """`csvCell(v)`, or passed as a callback: `.map(csvCell)`, `.forEach(csvCell, x)`,
    `.flatMap(csvCell)`. Mentions inside comments do not count."""
    n = re.escape(local)
    return re.search(rf"(?<![\w$.]){n}\s*\(|\.(?:map|forEach|flatMap)\(\s*{n}\s*[),]",
                     _code(text)) is not None


def guard_calls(rel, text, guards_by_module):
    """Local names of imported guard functions this file calls."""
    return {local for local, name, targets in _imports(rel, text)
            if any(name in guards_by_module.get(t, ()) for t in targets) and _called(local, text)}


def _imported_guards(rel, text, guards_by_module):
    """True when the file imports a guard function from another module and calls it."""
    return bool(guard_calls(rel, text, guards_by_module))


# The file writes CSV text itself: quotes a cell, doubles a quote or joins with commas.
OWN_WRITER = re.compile(r"""\.join\(\s*["'],|'""'|"\\"\\""|/\[",""")


def _delegates(rel, text, guarded_modules):
    """True when the file writes no CSV itself and calls an exporter (`*Csv`, `toCsv`) from a guarded module.

    A worker route such as cmmc's `gaugeCsv` loads rows and returns `gaugeListCsv(rows)`, whose module
    guards every cell; the cells are never in this file. A file that also quotes or joins cells of its
    own is not let off (the 2026-11-25 espiToCsv case), since those cells may be unguarded.
    """
    if OWN_WRITER.search(text):
        return False
    return any((name == "toCsv" or name.endswith("Csv")) and _called(local, text)
               and any(t in guarded_modules for t in targets)
               for local, name, targets in _imports(rel, text))


def _unguarded(candidates, guards_by_module, guarded_modules=frozenset()):
    """Exporters with no guard of their own, none imported and no guarded exporter they only delegate to.

    Since 2026-11-25 an exporter that imports and calls a guard function from
    a sibling (`csvCell` from `./csv.mjs`) counts as guarded: four runs in
    three days had to paste a comment into such a file to satisfy the check.
    The imported name must be an export whose own definition defuses the cell
    (`guard_exports`), so importing some other helper from a module that
    happens to guard a private cell does not count, and the shape check still
    reads the guard line where it lives.
    """
    return sorted(rel for rel, text in candidates
                  if not _imported_guards(rel, text, guards_by_module)
                  and not _delegates(rel, text, guarded_modules))


# `export { csvField } from "./csv-field";` or `export { csvCell as cell } from "./csv";`
RE_EXPORT = re.compile(r"""export\s*\{([^}]*)\}\s*from\s*["']((?:\.{1,2}|@[\w-]*)/[^"']+)["']""")


# `import { csvField } from "./csv-field";` then `export { csvField };` (jobshop-quote's rate-card-import).
BARE_EXPORT = re.compile(r"export\s*\{([^}]*)\}(?!\s*from)")


def _re_exported_guards(rel, text, guards_by_module):
    out = set()
    imported = {local for local, name, targets in _imports(rel, text)
                if any(name in guards_by_module.get(t, ()) for t in targets)}
    for names in BARE_EXPORT.findall(text):
        for item in names.split(","):
            parts = item.split()
            if parts and parts[0] in imported:
                out.add(parts[-1] if len(parts) == 3 and parts[1] == "as" else parts[0])
    for names, spec in RE_EXPORT.findall(text):
        targets = _resolve(rel, spec)
        for item in names.split(","):
            parts = item.split()
            if parts and parts[0] == "type":
                parts = parts[1:]
            if parts and any(parts[0] in guards_by_module.get(t, ()) for t in targets):
                out.add(parts[-1] if len(parts) == 3 and parts[1] == "as" else parts[0])
    return out


def _settle_guards(modules, guards_by_module):
    """Add exports that wrap or re-export an imported guard, until no module gains one (a chain is a few hops long).

    Only a module that imports from a guard module can gain one, so each pass keeps the modules whose
    imports reach a module already known to export one (imports are parsed once per file).
    """
    for _ in range(6):
        changed = False
        if not guards_by_module:
            return
        for rel, text in modules.items():
            if not any(t in guards_by_module for _, _, targets in _imports(rel, text) for t in targets):
                continue
            calls = guard_calls(rel, text, guards_by_module)
            names = guard_exports(text, calls) if calls else set()
            if "export {" in text or "export{" in text:
                names |= _re_exported_guards(rel, text, guards_by_module)
            names -= guards_by_module.get(rel, set())
            if names:
                guards_by_module[rel] = guards_by_module.get(rel, set()) | names
                changed = True
        if not changed:
            return


def scan_all(root):
    """One walk and one read per file: (scan(root), scan_weak(root), scan_shape(root))."""
    candidates, guards_by_module, weak, shape = [], {}, [], []
    modules, guarded_modules = {}, set()
    for rel, name, text in _sources(root, SHAPE_EXTS):
        if ".test." not in name:
            shape += _shape_entries(rel, text)
            if name.endswith(WEAK_EXTS):
                weak += _weak_entries(rel, text)
            if FORMULA_TEST in text:
                names = guard_exports(text)
                if names:
                    guards_by_module[rel] = names
            if name.endswith(EXPORTER_EXTS) and ("import" in text or "export {" in text):
                modules[rel] = text
            if "Csv" in text and is_guarded(text):
                guarded_modules.add(rel)  # a delegation target exports a `*Csv` function
        if (name.endswith(EXPORTER_EXTS) and not TEST_FILE.search(name) and is_exporter(text) and not is_guarded(text)):
            candidates.append((rel, text))
    _settle_guards(modules, guards_by_module)
    guarded_modules |= set(guards_by_module)
    return _unguarded(candidates, guards_by_module, guarded_modules), sorted(weak), sorted(shape)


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
