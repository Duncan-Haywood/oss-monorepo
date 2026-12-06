#!/usr/bin/env python3
"""Fail when a tested venture package's entry file is loaded by none of its tests.

Apps import a workspace package through its `exports["."]` entry, usually a
barrel `src/index.ts` of `export * from "./x.ts"` lines. On 2026-12-05 the red
team turned each of those lines in the shared billing package into a syntax
error: eight of eight mutants passed the package's own suite, in all five
copies, because every test imported the modules directly and none the entry.
A broken or dropped re-export then shows up only when an app's build or deploy
fails (or, for a name two modules both export, silently: ESM drops it).

So every `ventures/*/packages/*` package that has tests and an `index.*`
entry must have at least one test that imports that entry (by relative path
or by the package's own name). Packages with no tests are out of scope: there
is no suite for the entry to join. Stdlib only, no arguments.

    python3 platform/ci/check_package_entry_tested.py   # exit 1 on a gap
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
TEST_GLOBS = ("*.test.ts", "*.test.mts", "*.test.mjs", "*.test.js")
SPEC = re.compile(r"""(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']""")


def entry_of(pkg_json: dict) -> str | None:
    exp = pkg_json.get("exports")
    ent = exp.get(".") if isinstance(exp, dict) else exp
    if isinstance(ent, dict):
        ent = ent.get("import") or ent.get("default")
    if not isinstance(ent, str):
        return None
    return ent if re.search(r"(^|/)index\.[mc]?[jt]s$", ent) else None


def tests_of(pkg: Path) -> list[Path]:
    out: list[Path] = []
    for g in TEST_GLOBS:
        out += [p for p in pkg.rglob(g) if "node_modules" not in p.parts]
    return sorted(out)


def imports_entry(test: Path, entry: Path, name: str | None) -> bool:
    text = test.read_text(encoding="utf-8", errors="ignore")
    for m in SPEC.finditer(text):
        spec = m.group(1)
        if name and spec == name:
            return True
        if spec.startswith(".") and (test.parent / spec).resolve() == entry:
            return True
    return False


def gaps(root: Path) -> list[str]:
    found: list[str] = []
    for pj in sorted(root.glob("ventures/*/packages/*/package.json")):
        try:
            data = json.loads(pj.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        ent = entry_of(data)
        if not ent:
            continue
        pkg = pj.parent
        tests = tests_of(pkg)
        if not tests:
            continue
        entry = (pkg / ent).resolve()
        if not any(imports_entry(t, entry, data.get("name")) for t in tests):
            found.append(f"{pkg.relative_to(root)}: no test imports its entry {ent}")
    return found


def main() -> int:
    found = gaps(REPO)
    if found:
        print("package entries no test loads (add a test that imports the entry, e.g. billing's src/index.test.ts):")
        for line in found:
            print(f"  {line}")
        return 1
    print("check_package_entry_tested: every tested venture package's entry is loaded by a test")
    return 0


if __name__ == "__main__":
    sys.exit(main())
