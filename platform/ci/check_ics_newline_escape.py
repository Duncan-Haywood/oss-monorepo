#!/usr/bin/env python3
"""Flag iCalendar TEXT escapers that turn LF into \\n but leave a CR raw.

RFC 5545 §3.3.11 writes a line break inside SUMMARY or DESCRIPTION as the two
characters `\\n`. An escaper written as `.replace(/\\n/g, "\\\\n")` handles a
bare LF only: text with Windows line ends ("a\\r\\nb", from a pasted note, a
CSV saved in Excel or a textarea on some browsers) keeps its CR, and a lone CR
(old Mac line ends) passes through untouched. A raw CR inside a content line
ends that line early for most parsers, so the rest of the text becomes a line
with no `NAME:` and calendar apps drop the event or the whole feed
(ventures/ics-calendar-check reports "Line is not a valid property").

The red-team run of 2026-11-29 found 14 such escapers in 13 ventures (the AI
bookkeeper's tax calendar, the e-invoice mandate calendar, the shift roster,
the COI expiry checker, ...), and PayApps' deadline feed dropping a lone CR so
two lines ran together. The fix is `.replace(/\\r\\n|\\r|\\n/g, "\\\\n")`.

A line is flagged when it replaces a newline with the escaped `"\\\\n"`, also
escapes `;` or `,` with a backslash (so it is an iCalendar TEXT escaper, not
JSON or a CSV), and mentions no CR (`\\r`) anywhere on the line. Only non-test
.js/.mjs/.ts/.tsx files under ventures/ and platform/ that contain
"BEGIN:VCALENDAR" or "VEVENT" are read. Exit 1 lists each hit.
Usage: python3 platform/ci/check_ics_newline_escape.py [root ...]
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SUFFIXES = {".js", ".mjs", ".ts", ".tsx"}
SKIP_DIRS = {"node_modules", "dist", "build", ".wrangler", "coverage"}
# A replace whose replacement is the two characters backslash + n.
NEWLINE_ESCAPE = re.compile(r"""replace(?:All)?\(\s*/[^/]*\\n[^/]*/g?\s*,\s*(["'`])\\\\n\1""")
# The same expression also escapes ; or , (an iCalendar TEXT escaper).
ICS_ESCAPE = re.compile(r"""\\\\;|\\\\,|\[[^\]]*[;,][^\]]*\]/g|\\\\\$1|\\\\\$\{c\}|"\\\\"\s*\+\s*c""")
HANDLES_CR = re.compile(r"\\r|\\u000d|\\x0d", re.I)


def scan_text(text):
    """1-based line numbers of TEXT escapers that leave a CR raw."""
    hits = []
    for n, line in enumerate(text.splitlines(), 1):
        if NEWLINE_ESCAPE.search(line) and ICS_ESCAPE.search(line) and not HANDLES_CR.search(line):
            hits.append(n)
    return hits


def candidate_files(roots):
    for root in roots:
        for p in sorted(root.rglob("*")):
            if p.suffix not in SUFFIXES or not p.is_file():
                continue
            if SKIP_DIRS.intersection(p.parts) or ".test." in p.name or p.name.startswith("test_"):
                continue
            yield p


def main(argv):
    roots = [pathlib.Path(a) for a in argv] or [ROOT / "ventures", ROOT / "platform"]
    bad = []
    for p in candidate_files(roots):
        try:
            text = p.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        if "BEGIN:VCALENDAR" not in text and "VEVENT" not in text:
            continue
        for n in scan_text(text):
            bad.append(f"{p}:{n}")
    if bad:
        print("iCalendar TEXT escapers that leave a CR raw (use .replace(/\\r\\n|\\r|\\n/g, \"\\\\n\")):")
        print("\n".join(f"  {b}" for b in bad))
        return 1
    print("check_ics_newline_escape: every iCalendar TEXT escaper handles CR")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
