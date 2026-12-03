#!/usr/bin/env python3
"""Fail if a hosted product's parser accepts "0,500" as five hundred.

A number cell is often validated with `^\\d{1,3}(?:,\\d{3})+` before its commas
are dropped. That pattern takes a first group of "0" or "00", so "0,500" (half a
unit from a three-decimal, comma-decimal European export) reads as 500: $500 in
a pay app, 500 hours on certified payroll, 500 pieces on an NCR (red-team run
2026-12-03, prompts/runs/2026-12-03-session_01E5sJKjNVCk6qPdgkmq6T5N.json).
A real thousands group never starts with 0: write `[1-9]\\d{0,2}(?:,\\d{3})+`.

Scope: TypeScript and JavaScript source of the hosted apps under
`ventures/*/apps/*/src/`, the paid products, excluding tests. Only an anchored
pattern (`^`, optionally with a sign, a paren or a capture group) is flagged:
an unanchored one finds numbers inside running text, where a leading zero is
another question.

    python3 platform/ci/check_thousands_regex.py [--root DIR]   # exit 1 if any found, 2 if nothing to scan
"""
import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# `^`, then up to a few of `-?`, `\(?`, `\$?`, `(` before the loose group, then `\d{1,3}(?:,\d{3})+`.
LOOSE = re.compile(r"/\^(?:-\?|\\\(\?|\\\$\?|\()*\\d\{1,3\}\(\?:,\\d\{3\}\)\+")
SUFFIXES = {".ts", ".tsx", ".mjs", ".js"}


def scan(root: Path, seen=None):
    hits = []
    for path in sorted(root.glob("ventures/*/apps/*/src/**/*")):
        if path.suffix not in SUFFIXES or ".test." in path.name or "node_modules" in path.parts:
            continue
        if seen is not None:
            seen.append(path)
        try:
            text = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        if "\\d{1,3}(?:," not in text:
            continue
        for n, line in enumerate(text.splitlines(), 1):
            if LOOSE.search(line):
                hits.append((path.relative_to(root).as_posix(), n, line.strip()[:160]))
    return hits


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--root", type=Path, default=ROOT)
    a = ap.parse_args(argv)
    seen = []
    hits = scan(a.root, seen)
    if not seen:
        print(f"no hosted-app source under {a.root}/ventures/*/apps/*/src: wrong --root?", file=sys.stderr)
        return 2
    for f, n, line in hits:
        print(f"{f}:{n}: a thousands group may start with 0 ('0,500' reads as 500); use [1-9]\\d{{0,2}}(?:,\\d{{3}})+\n    {line}")
    if hits:
        return 1
    print(f"{len(seen)} files: no anchored thousands pattern accepts a leading zero group")
    return 0


if __name__ == "__main__":
    sys.exit(main())
