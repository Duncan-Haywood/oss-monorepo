#!/usr/bin/env python3
"""Flag docs that claim more tests in a named file than the file holds.

Why this exists
---------------
Claims is the gate quality audits fail most (89 of 130 below-bar subjects,
`portfolio/quality/reflections/2026-11-10-where-quality-drops-off.md`), and
hand-written counts are one way a claim stops being backed: a README says
"`travel-pay.test.mjs` (6 tests: ...)" and a later change deletes, renames or
merges those tests while the sentence stays. Process backlog P129 asked for a
check on hand-written test counts.

What it flags
-------------
In tracked Markdown under `ventures/` and `research/`, a backticked test file
followed closely by a count, the shapes READMEs use:

    `sites.test.mjs` (8 tests ...)      `poolservice.test.mjs`, 2 tests
    `test_rates.py`: 14 tests

The file is looked up beside the doc, then by its path from the subject root
(the first two path parts, e.g. `ventures/foo`), then by basename anywhere in
that subject. Its tests are counted by syntax: `test(`, `it(` and `t.test(`
calls (with `.only`/`.skip`/`.todo`) for JS and TS, `def test_` for Python.

Only an **overclaim** is reported: the doc's number is larger than the count.
Many README entries are dated logs ("2026-11-06 ... 90 tests"); a suite that
grew since is still truthfully described as having had those tests, and the
number was right on its date. A suite that shrank below what the doc promises
is not. A delta ("+2 tests") is history and is skipped, and so is a count
after a list of files ("`a.test.mjs` and `b.test.mjs` run 156 tests"), a total. A named test file that
no longer exists in the subject is reported as `missing` (renamed or deleted
under a sentence that still cites it).

    python3 platform/ci/check_test_counts.py                 # report, exit 1 on any finding
    python3 platform/ci/check_test_counts.py ventures/foo    # one subject
    python3 platform/ci/check_test_counts.py --json
    python3 platform/ci/check_test_counts.py --no-missing    # overclaims only

Counting is syntactic, so a file whose tests are made in a loop or a helper
(a JS test name that is not a plain string, such as a template with `${...}`;
pytest `parametrize`, `subTest`) cannot be counted and is skipped. When a
finding is right, fix the number or drop it: the file name alone is the
backing, and it does not go stale.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from functools import lru_cache
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from repo_files import ls_files  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SCOPES = ("ventures/", "research/")

FILE = r"`(?P<file>[A-Za-z0-9_./-]*(?:\.test\.(?:mjs|cjs|js|ts|tsx)|test_[A-Za-z0-9_]+\.py|[A-Za-z0-9_]+_test\.py))`"
# Up to 25 characters of glue that is not another backtick or a sentence end,
# then the count. "+N" is a delta and is excluded by the lookbehind.
CLAIM = re.compile(FILE + r"(?P<glue>[^`.;\n]{0,25}?)(?<![+\d,])(?P<n>\d[\d,]*) (?:unit |passing |more )?tests?\b")

# The file is the last of a list ("`a.test.mjs`, `b.test.mjs` (12 tests)"),
# so the number is the list's total, not this file's.
LIST_BEFORE = re.compile(r"`\s*(?:,|and|\+|&)\s*$")
JS_TEST = re.compile(r"(?<![\w.$])(?:t\.|s\.|ctx\.)?(?:test|it)(?:\.(?:only|skip|todo))?\s*\(\s*(?P<arg>.?)")
# A name that is a plain quoted string; anything else (a template with ${...},
# a variable) is a test made in a loop or a helper, which runs more than once.
JS_PLAIN_NAME = re.compile(r"""\s*(?:"[^"\n$]*"|'[^'\n$]*'|`[^`$]*`)\s*[,)]""")
PY_TEST = re.compile(r"^\s*(?:async\s+)?def\s+test_\w*\s*\(", re.M)
PY_GENERATED = re.compile(r"parametrize|subTest|pytest_generate_tests|load_tests")


def count_tests(path: Path) -> tuple[int, bool]:
    """(tests found by syntax, whether that is the exact number that runs)."""
    text = path.read_text(encoding="utf-8", errors="replace")
    if path.suffix == ".py":
        return len(PY_TEST.findall(text)), not PY_GENERATED.search(text)
    # Drop line comments so a commented-out test does not count.
    text = re.sub(r"(?m)^\s*//.*$", "", text)
    n, exact = 0, True
    for m in JS_TEST.finditer(text):
        n += 1
        if not JS_PLAIN_NAME.match(text, m.start("arg")):
            exact = False
    return n, exact


def subject_root(rel: str) -> str:
    parts = rel.split("/")
    return "/".join(parts[:2]) if len(parts) > 2 else parts[0]


@lru_cache(maxsize=None)
def subject_files(root: Path, subject: str, untracked: bool | None = None) -> dict[str, list[str]]:
    """basename -> paths of test-looking files in one subject."""
    out: dict[str, list[str]] = {}
    for rel in ls_files(root, f"{subject}/*test*", untracked=untracked):
        if "/node_modules/" in rel:
            continue
        out.setdefault(rel.rsplit("/", 1)[-1], []).append(rel)
    return out


def resolve(root: Path, doc_rel: str, name: str, untracked: bool | None = None) -> str | None:
    doc_dir = Path(doc_rel).parent
    subject = subject_root(doc_rel)
    for cand in ((doc_dir / name).as_posix(), f"{subject}/{name}"):
        if (root / cand).is_file():
            return cand
    hits = subject_files(root, subject, untracked).get(name.rsplit("/", 1)[-1], [])
    if "/" in name:
        hits = [h for h in hits if h.endswith("/" + name)]
    if not hits:
        return None
    # Several files share a basename: take the one nearest the doc.
    return min(hits, key=lambda h: (len(Path(h).relative_to(subject).parts), h))


def scan(root: Path = ROOT, paths: list[str] | None = None, missing: bool = True,
         untracked: bool | None = None) -> list[dict]:
    prefixes = tuple(p.rstrip("/") + "/" for p in paths) if paths else SCOPES
    docs = [r for r in ls_files(root, "*.md", untracked=untracked) if r.startswith(prefixes) and "/node_modules/" not in r]
    findings = []
    counts: dict[str, tuple[int, bool]] = {}
    for doc in sorted(docs):
        try:
            text = (root / doc).read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        if ".test." not in text and "test_" not in text and "_test.py" not in text:
            continue
        for m in CLAIM.finditer(text):
            if LIST_BEFORE.search(text, max(0, m.start() - 12), m.start()):
                continue  # "`a.test.mjs` and `b.test.mjs` run 156 tests": a total
            line = text.count("\n", 0, m.start()) + 1
            claimed = int(m.group("n").replace(",", ""))
            name = m.group("file")
            target = resolve(root, doc, name, untracked)
            if target is None:
                if missing:
                    findings.append({"doc": doc, "line": line, "file": name, "claimed": claimed,
                                     "found": None, "kind": "missing"})
                continue
            if target not in counts:
                counts[target] = count_tests(root / target)
            found, exact = counts[target]
            if exact and claimed > found:
                findings.append({"doc": doc, "line": line, "file": target, "claimed": claimed,
                                 "found": found, "kind": "overclaim"})
    return findings


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("paths", nargs="*", help="limit to these subjects or directories")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--no-missing", action="store_true", help="report overclaims only")
    args = ap.parse_args(argv)
    findings = scan(ROOT, args.paths or None, missing=not args.no_missing)
    if args.json:
        print(json.dumps(findings, indent=1))
    else:
        for f in findings:
            if f["kind"] == "missing":
                print(f"{f['doc']}:{f['line']}: cites `{f['file']}` ({f['claimed']} tests), "
                      f"but no such file is in {subject_root(f['doc'])}")
            else:
                print(f"{f['doc']}:{f['line']}: says {f['claimed']} tests in {f['file']}, "
                      f"which holds {f['found']}")
        over = sum(f["kind"] == "overclaim" for f in findings)
        print(f"{over} overclaim(s), {len(findings) - over} missing file(s)")
    return 1 if findings else 0


if __name__ == "__main__":
    sys.exit(main())
