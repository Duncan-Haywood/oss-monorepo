#!/usr/bin/env python3
"""Fail if a script does a `--depth` fetch into a named ref without a leading `+`.

A depth-limited fetch keeps no history, so the next fetch cannot tell that the
new tip descends from the one already stored. Git then calls the update
non-fast-forward and, with an unforced refspec, refuses it and exits 1. On
2026-11-14 `platform/counter/usage-data.mjs` fetched
`usage-data:refs/remotes/origin/usage-data` at depth 1. The branch gains a
commit a day, so in any clone that had run it once, every later `status`,
`show` or `sync` failed with "Could not fetch origin/usage-data" (found by a
red-team run; fixed with `+usage-data:...`).

It reads tracked scripts (.py, .mjs, .js, .cjs, .sh) outside `.github/`. A line
counts when it holds `fetch`, a depth flag and a `<src>:<dst>` refspec whose
destination starts `refs/`; it fails when the source lacks the `+`. Workflow
steps are left out: they run in a fresh clone where the ref cannot exist yet.
A refspec split onto a different line from the depth flag is not seen.

It also fails on a depth fetch that names `main` (`cuts_main`). In a shallow clone
`--depth=N` moves the boundary to N commits behind main's tip, so a tool that
"refreshes main" that way cut the session's history: security_next.py (step 0 of
every run) left HEAD and origin/main with 1 commit of 976, roadmap_claim.py with 200
(measured 2026-11-29). Refresh main with `python3 platform/ci/fetch_ref.py main`
(or `fetch_ref.fetch_ref("main")` in code), which only moves the boundary back.
Comment lines, and fetch_ref.py and shallow_repair.py (which describe the trap), are
skipped.

    python3 platform/ci/check_shallow_refspec.py      # exit 1 on an unforced refspec
"""
from __future__ import annotations

import re
import sys
from pathlib import Path
from repo_files import ls_files

REPO_ROOT = Path(__file__).resolve().parents[2]
SUFFIXES = {".py", ".mjs", ".js", ".cjs", ".sh"}
DEPTH = re.compile(r"--depth\b")
# A refspec token: everything back to a quote, backtick, space or bracket.
REFSPEC = re.compile(r"""(?:^|(?<=[\s'"`\[(,]))([^\s'"`\[(,]*?):(refs/[^\s'"`\]),]+)""")


def unforced(line: str) -> list[str]:
    """Refspecs on a depth-fetch line whose source has no leading `+`."""
    if "fetch" not in line or not DEPTH.search(line):
        return []
    return [f"{src}:{dst}" for src, dst in REFSPEC.findall(line) if src and not src.startswith("+")]


MAIN = re.compile(r"(?<![\w.-])main(?![\w.-])")
DESCRIBES_TRAP = {"platform/ci/fetch_ref.py", "platform/ci/shallow_repair.py",
                  "platform/ci/check_shallow_refspec.py"}


def cuts_main(line: str) -> bool:
    """A non-comment line that fetches with a depth flag and names main."""
    body = line.strip()
    if body.startswith(("#", "//")):
        return False
    return "fetch" in body and bool(DEPTH.search(body)) and bool(MAIN.search(body))


def scan_main(root: Path, files: list[str]) -> list[tuple[str, int]]:
    out = []
    for rel in files:
        if rel.startswith(".github/") or Path(rel).suffix not in SUFFIXES or rel in DESCRIBES_TRAP:
            continue
        if Path(rel).name.startswith("test_") or ".test." in rel:
            continue
        try:
            text = (root / rel).read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        out += [(rel, n) for n, line in enumerate(text.splitlines(), 1) if cuts_main(line)]
    return out


def scan(root: Path, files: list[str]) -> list[tuple[str, int, str]]:
    out = []
    for rel in files:
        if rel.startswith(".github/") or Path(rel).suffix not in SUFFIXES:
            continue
        if Path(rel).name.startswith("test_") or ".test." in rel:
            continue  # tests quote the bad form on purpose
        try:
            text = (root / rel).read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        for n, line in enumerate(text.splitlines(), 1):
            for spec in unforced(line):
                out.append((rel, n, spec))
    return out


def tracked(root: Path) -> list[str]:
    return ls_files(root)


def main(root: Path = REPO_ROOT) -> int:
    files = tracked(root)
    bad = scan(root, files)
    for rel, n, spec in bad:
        print(f"{rel}:{n}: `{spec}` is fetched with --depth but not forced; write `+{spec}` "
              "(a shallow ref cannot be fast-forwarded, so the next fetch is refused)")
    cut = scan_main(root, files)
    for rel, n in cut:
        print(f"{rel}:{n}: a --depth fetch of main cuts a shallow clone's history to that depth; "
              "use `python3 platform/ci/fetch_ref.py main` (or fetch_ref.fetch_ref in code)")
    if bad or cut:
        return 1
    print("check_shallow_refspec: every --depth fetch into a named ref is forced, and none names main")
    return 0


if __name__ == "__main__":
    sys.exit(main())
