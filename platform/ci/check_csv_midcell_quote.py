#!/usr/bin/env python3
"""Flag CSV parsers that open a quoted cell at a quote in the middle of a cell.

A hand-written CSV loop often reads

    } else if (c === '"') q = true;

so any `"` outside a quoted cell starts one. RFC 4180 only quotes a whole
cell: a quote in the middle of an unquoted cell is text. Construction and
machine-shop files are full of inch marks (`Install 2" conduit`, `1/2" bar`),
and Excel writes those cells unquoted when they hold no comma. On the payapps
schedule-of-values import (red-team run of 2026-12-02) a three-line CSV with
two inch marks read as one line: "ok", $700, instead of three lines totalling
$2,200, with no warning.

The fix opens a quote only at the start of a cell, for example
`else if (c === '"' && field.trim() === "") q = true;`. A line whose condition
is the quote test alone is flagged.

When this check landed, 233 files already had the pattern (most of them free
single-purpose tools). They are listed in csv_midcell_quote_baseline.txt so
the check starts green; a file not on that list fails, and a listed file that
no longer has the pattern fails too until it is taken off the list, so the
list only shrinks. Taking a file off the list means fixing its parser and
adding a test with an inch mark.

Only the one-line form is matched; an `if (c === '"') {` block is not.

Exit 1 lists each hit.  Usage: python3 platform/ci/check_csv_midcell_quote.py [--write-baseline]
"""
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
BASELINE = pathlib.Path(__file__).with_name("csv_midcell_quote_baseline.txt")
QUOTE = r"""(?:'"'|"\\"")"""
OPENS = re.compile(r"\(\s*\w+\s*===\s*" + QUOTE + r"\s*\)\s*(?:q|quoted|inQuotes?|inq|inQ)\s*=\s*true\b")
EXTS = (".mjs", ".js", ".cjs", ".ts", ".tsx")
SKIP_PARTS = {"node_modules", "dist", "build", "vendor", ".next"}


def scan_text(text):
    """Line numbers (1-based) whose quote test alone opens a quoted cell."""
    return [i for i, line in enumerate(text.splitlines(), 1) if OPENS.search(line)]


def tracked_files():
    out = subprocess.run(["git", "ls-files", "ventures", "platform", "research"],
                         cwd=ROOT, capture_output=True, text=True, check=True).stdout
    for rel in out.splitlines():
        if rel.endswith(EXTS) and not (SKIP_PARTS & set(rel.split("/"))) and ".min." not in rel:
            yield rel


def scan():
    hits = {}
    for rel in tracked_files():
        p = ROOT / rel
        try:
            text = p.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        if '"' not in text:
            continue
        lines = scan_text(text)
        if lines:
            hits[rel] = lines
    return hits


def read_baseline():
    if not BASELINE.exists():
        return set()
    return {l.strip() for l in BASELINE.read_text().splitlines() if l.strip() and not l.startswith("#")}


def main(argv):
    hits = scan()
    if "--write-baseline" in argv:
        BASELINE.write_text("# Files that had a mid-cell quote opener when check_csv_midcell_quote.py landed (2026-12-02).\n"
                            "# Fix one, add an inch-mark test, then delete its line. Never add a line.\n"
                            + "".join(f"{f}\n" for f in sorted(hits)))
        print(f"wrote {len(hits)} file(s) to {BASELINE.name}")
        return 0
    base = read_baseline()
    new = sorted(set(hits) - base)
    stale = sorted(f for f in base if f not in hits)
    for f in new:
        for n in hits[f]:
            print(f"{f}:{n}: a quote in the middle of a cell opens a quoted cell (an inch mark like "
                  "2\" swallows the following cells); open it only at the start of a cell, e.g. "
                  "`c === '\"' && field.trim() === \"\"`")
    for f in stale:
        print(f"{f}: no longer has the pattern; delete its line from platform/ci/{BASELINE.name}")
    if new or stale:
        print(f"csv mid-cell quote: {len(new)} new file(s), {len(stale)} stale baseline line(s)")
        return 1
    print(f"csv mid-cell quote: no new parser opens a quote mid-cell ({len(base)} older file(s) on the baseline)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
