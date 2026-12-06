#!/usr/bin/env python3
"""Fail on `MAP[v.key] ? v.key : fallback`: a membership test that Object.prototype can pass.

The idiom normalises a value from a form, a shared link or a saved file by
looking it up in a plain object of known choices. On a plain object the
lookup also finds inherited members, so "constructor", "toString" or
"__proto__" pass as a known choice and reach code that expects a real entry:
the CMMC workspace's asset import threw on a worksheet file with
`"kind": "constructor"`, and a vehicle-depreciation link with
`vehicleClass=toString` skipped the passenger-car caps (red team, 2026-12-06).

Write `Object.hasOwn(MAP, v.key) ? v.key : fallback` instead, or build the map
with `Object.create(null)` and mark the line `// own-key-safe`.

    python3 platform/ci/check_own_key_lookup.py [--root DIR ...]   # exit 1 if any found
"""
import argparse
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# An upper-case constant indexed by a property read (input.x, raw.y.z), then a
# ternary that returns that same property read when the lookup is truthy.
IDIOM = re.compile(
    r"\b([A-Z][A-Z0-9_]{2,})\[\s*([A-Za-z_$][\w$]*(?:\.[\w$]+)+)\s*\]\s*\?\s*\2\b"
)
EXTS = {".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".html"}
SKIP_DIRS = {"node_modules", ".next", "dist", "build", ".wrangler", ".git", ".redteam"}
MARK = "own-key-safe"


def findings(text: str):
    """Yield (line number, line) for each unsafe lookup in `text`."""
    for n, line in enumerate(text.splitlines(), 1):
        if MARK in line:
            continue
        if IDIOM.search(line):
            yield n, line.strip()


def scan(roots):
    files, bad = 0, []
    for root in roots:
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            for name in filenames:
                p = Path(dirpath, name)
                if p.suffix not in EXTS:
                    continue
                files += 1
                try:
                    text = p.read_text(encoding="utf8")
                except (OSError, UnicodeDecodeError):
                    continue
                if "[" not in text:
                    continue
                bad += [(p, n, line) for n, line in findings(text)]
    return files, bad


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", action="append", help="directory to scan (repeatable)")
    args = ap.parse_args(argv)
    roots = args.root or [str(ROOT / "ventures"), str(ROOT / "platform")]
    files, bad = scan(roots)
    for p, n, line in bad:
        print(f"{p}:{n}: {line[:140]}")
    print(f"{files} files, {len(bad)} lookups an Object.prototype member passes (use Object.hasOwn)")
    if not files:
        print(f"no files under {roots}: wrong --root? A scan of nothing is not a pass.")
        return 2
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
