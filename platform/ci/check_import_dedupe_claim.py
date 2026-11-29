#!/usr/bin/env python3
"""Flag row importers that claim a row's number before deciding to import the row.

A spreadsheet importer keeps a map of the numbers it has seen (`seen.set(key,
line)`) so a second row with the same NCR, gauge or document number is left
out with "same number as line N; only line N is imported". When `seen.set`
runs before the checks that can still leave the row out (a missing quantity,
no calibration interval, an external document with no issuer), the first row
is dropped *and* takes its number with it: the second, good row is refused
too, and the preview tells the person a line was imported that was not. The
red-team run of 2026-11-29 found this in three cmmc importers (NCR log, gauge
list, document master list); the fix is to `seen.set` just before the row is
pushed.

Only importers that keep the first of two rows and import the rest are read:
the claim's duplicate message (the dozen lines above it) says "only line N is
imported". An all-or-nothing importer (jobshop-quote's rate cards save nothing
while any row has an error) is right to report a duplicate up front, and an
API reader that drops a repeated record by its id loses nothing.

For each `seen.set(` / `seen.add(` in an importer (a non-test .js/.mjs/.ts
file under ventures/ whose name contains "import"), the lines up to the next
`rows.push(` are read, and a `continue` that belongs to the row loop (no
`for`/`while` opened between the claim and it) is a hit. Exit 1 lists each.
Usage: python3 platform/ci/check_import_dedupe_claim.py [root ...]
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SUFFIXES = {".js", ".mjs", ".ts"}
SKIP_DIRS = {"node_modules", "dist", "build", ".wrangler", "coverage"}
CLAIM = re.compile(r"\bseen\.(?:set|add)\(")
PUSH = re.compile(r"\brows\.push\(")
FIRST_WINS = re.compile(r"only (?:line|row)s? \$\{|is imported", re.I)
CONTINUE = re.compile(r"\bcontinue\s*;")
LOOP = re.compile(r"^\s*(?:for|while|do)\b|\)\s*\.forEach\(|^\s*\}\s*while\b")
WINDOW = 300


def indent(line):
    return len(line) - len(line.lstrip(" "))


def opener(lines, j):
    """The line that opens the block closed by the brace on line j."""
    for k in range(j - 1, -1, -1):
        if lines[k].strip() and indent(lines[k]) <= indent(lines[j]):
            return lines[k]
    return ""


def scan_text(text):
    """(claim line, continue line) pairs, 1-based, where a skipped row keeps its claim."""
    lines = text.splitlines()
    hits = []
    for i, line in enumerate(lines):
        if not CLAIM.search(line):
            continue
        if not any(FIRST_WINS.search(l) for l in lines[max(0, i - 12) : i]):
            continue
        base = indent(line)
        found = []
        for j in range(i + 1, min(i + WINDOW, len(lines))):
            cur = lines[j]
            if cur.strip() and indent(cur) < base:
                if not re.match(r"\s*\}(?:\s*else\b.*)?$", cur) or LOOP.search(opener(lines, j)):
                    break  # left the row loop's body without reaching a push
                base = indent(cur)  # closed an if around the claim: the row loop goes on
                continue
            if PUSH.search(cur):
                hits.extend(found)  # a skip only matters in a loop that goes on to import the row
                break
            m = CONTINUE.search(cur)
            if not m or LOOP.search(cur[: m.start()]):
                continue
            # Walk out through the enclosing blocks; a loop among them owns this continue.
            level, inner = indent(cur), False
            for k in range(j - 1, i, -1):
                if not lines[k].strip() or indent(lines[k]) >= level:
                    continue
                level = indent(lines[k])
                if LOOP.search(lines[k]):
                    inner = True
                    break
                if level < base:
                    break
            if not inner:
                found.append((i + 1, j + 1))
    return hits


def candidate_files(roots):
    for root in roots:
        for p in sorted(root.rglob("*")):
            if p.suffix not in SUFFIXES or not p.is_file() or "import" not in p.name.lower():
                continue
            if SKIP_DIRS.intersection(p.parts) or ".test." in p.name or p.name.startswith("test_"):
                continue
            yield p


def main(argv):
    roots = [pathlib.Path(a) for a in argv] or [ROOT / "ventures"]
    bad = []
    for p in candidate_files(roots):
        try:
            text = p.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        for claim, skip in scan_text(text):
            bad.append(f"{p}:{claim}: claimed here, but line {skip} can still leave the row out")
    if bad:
        print("Importers that claim a row's number before importing it (move seen.set to just before rows.push):")
        print("\n".join(f"  {b}" for b in bad))
        return 1
    print("check_import_dedupe_claim: every importer claims a number only for a row it imports")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
