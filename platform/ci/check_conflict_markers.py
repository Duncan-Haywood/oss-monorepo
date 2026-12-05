#!/usr/bin/env python3
"""Fail if any tracked file still carries a merge-conflict marker.

Why this exists
---------------
On 2026-08-26 a merge of #1032 was resolved carefully in the four files the
venture's own test suite loads, then committed with `git add -A`. Two files
that the suite never imports -- `ventures/cut-list-optimizer/VENTURE.yaml` and
the append-only `portfolio/ledger/2026-08.yaml` -- went in with their markers
intact. Every test stayed green. `main` was red on `router/validate.py` for
the next several minutes, on a check that runs on every portfolio PR, so
unrelated branches showed a red check that read as their own fault.

That failure mode is structural, not careless. A test suite can only catch a
bad resolution in a file it loads, and most of this repo's YAML, Markdown, and
ledger files are loaded by nothing. Several sessions merge here per hour, so
this will happen again. The check costs milliseconds and covers every tracked
file at once.

Run it locally the same way CI does:

    python3 platform/ci/check_conflict_markers.py

On a pull request CI runs `--changed HEAD^1` instead (2026-12-01). The job
checks out the PR's merge commit, and a marker can only be in that commit if
it is in a file that differs from the merge's first parent, the base branch.
Every other file is byte-identical to the base, which this check has already
scanned on its own push to `main`. So the PR job reads only the changed
files, straight from git objects, and needs no working tree at all. The full
checkout had taken 81% of the job (59 of 75 s median), on a check that runs
on every PR (docs/history/ci-at-scale-2026-12-01.md). If git cannot list or
read a changed file, the check fails; it never passes by reading less.
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path
from repo_files import ls_files

REPO_ROOT = Path(__file__).resolve().parents[2]

# Built by concatenation so this file does not match its own check.
OPEN_MARKER = "<" * 7
CLOSE_MARKER = ">" * 7
BASE_MARKER = "|" * 7
SPLIT_MARKER = "=" * 7

# `<<<<<<<`, `>>>>>>>` and `|||||||` at the start of a line are what git writes
# and effectively never occur in real content. A bare `=======` line does occur
# legitimately -- Markdown setext headings, decorative rules -- so it is only
# reported in a file that already has one of the unambiguous markers.
DEFINITE = (OPEN_MARKER, CLOSE_MARKER, BASE_MARKER)


def tracked_files() -> list[Path]:
    """Every file git knows about. Keeps build output and vendored trees out."""
    return [REPO_ROOT / name for name in ls_files(REPO_ROOT)]


# Formats whose files always carry a NUL byte in their first 8 KB, so git
# treats them as binary and never writes conflict markers into them: it keeps
# one side and reports a binary conflict instead. The CI job leaves these out
# of its sparse checkout (P048: the MP3s alone are half the tree's bytes), and
# only these may be missing from the working tree. Any other tracked file that
# is absent fails the check, so a narrower checkout cannot pass by scanning
# less.
BINARY_SUFFIXES = frozenset({".mp3", ".png", ".zip", ".webp", ".woff2", ".ttf", ".ico", ".gif"})


def absent_text_files(paths: list[Path]) -> list[Path]:
    """Tracked files missing from the working tree that could hold a marker."""
    return [
        p for p in paths
        if p.suffix.lower() not in BINARY_SUFFIXES and not p.exists() and not p.is_symlink()
    ]


def markers_in(path: Path) -> list[tuple[int, str]]:
    try:
        text = path.read_text(encoding="utf-8")
    except (UnicodeDecodeError, OSError):
        # Binary, or a symlink to nothing. Neither can carry a marker that a
        # human would ever be asked to resolve.
        return []
    return markers_in_text(text)


def markers_in_text(text: str) -> list[tuple[int, str]]:
    # A marker at the start of a line contains its marker string, so a file
    # without the substring anywhere cannot have one: skip the per-line pass.
    if not any(marker in text for marker in DEFINITE):
        return []

    lines = text.split("\n")
    definite = [
        (number, line)
        for number, line in enumerate(lines, start=1)
        if line.startswith(DEFINITE)
    ]
    if not definite:
        return []

    ambiguous = [
        (number, line)
        for number, line in enumerate(lines, start=1)
        if line.rstrip() == SPLIT_MARKER
    ]
    return sorted(definite + ambiguous)


def git(*args: str, root: Path = REPO_ROOT) -> bytes:
    return subprocess.run(
        ["git", "-C", str(root), *args], check=True, capture_output=True
    ).stdout


def changed_findings(base: str, root: Path = REPO_ROOT) -> list[tuple[str, int, str]]:
    """Markers in files that differ between `base` and HEAD, read from git.

    Deleted files are left out (a file that is gone cannot hold a marker);
    added, modified, renamed, copied and type-changed ones are read as blobs
    at HEAD. Raises subprocess.CalledProcessError if git cannot answer.
    """
    names = git("diff", "--name-only", "--no-renames", "--diff-filter=AMTC", "-z", base, "HEAD", root=root)
    this_rel = Path(__file__).resolve().relative_to(REPO_ROOT).as_posix() if root == REPO_ROOT else None
    findings: list[tuple[str, int, str]] = []
    for name in filter(None, names.decode("utf-8", "surrogateescape").split("\0")):
        if name == this_rel:
            continue
        blob = git("cat-file", "blob", f"HEAD:{name}", root=root)
        try:
            text = blob.decode("utf-8")
        except UnicodeDecodeError:
            continue
        findings += [(name, number, line) for number, line in markers_in_text(text)]
    return findings


def report(findings: list[tuple[str, int, str]]) -> int:
    files = sorted({path for path, _, _ in findings})
    print(f"{len(findings)} conflict marker(s) across {len(files)} file(s):\n")
    for path, number, line in findings:
        print(f"  {path}:{number}: {line.rstrip()[:80]}")
    print(
        "\nA conflict was committed unresolved. Resolve it in the file, keeping"
        "\nboth sides where both are additive -- an append-only ledger or a"
        "\nfeature list is almost never a case where one side supersedes the"
        "\nother -- then commit again."
    )
    return 1


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    if argv[:1] == ["--changed"]:
        if len(argv) != 2:
            print("usage: check_conflict_markers.py [--changed <base-rev>]")
            return 2
        try:
            findings = changed_findings(argv[1])
        except (subprocess.CalledProcessError, OSError) as err:
            detail = getattr(err, "stderr", b"") or b""
            print(f"git could not list or read the changed files: {err}\n{detail.decode(errors='replace')}")
            return 1
        if not findings:
            print(f"No merge-conflict markers in any file changed since {argv[1]}.")
            return 0
        return report(findings)

    this_file = Path(__file__).resolve()
    tracked = tracked_files()
    missing = absent_text_files(tracked)
    if missing:
        print(f"{len(missing)} tracked file(s) that could hold a marker are not in the working tree:\n")
        for path in missing[:20]:
            print(f"  {path.relative_to(REPO_ROOT)}")
        print(
            "\nOnly BINARY_SUFFIXES may be left out of a sparse checkout. Widen the"
            "\ncheckout, or this check would pass by reading less than it reports."
        )
        return 1
    findings: list[tuple[Path, int, str]] = []

    for path in tracked:
        # Name first: resolve() is a syscall chain, and only one file can match.
        if path.name == this_file.name and path.resolve() == this_file:
            continue
        for number, line in markers_in(path):
            findings.append((path, number, line))

    if not findings:
        print("No merge-conflict markers in any tracked file.")
        return 0

    return report([(path.relative_to(REPO_ROOT).as_posix(), n, line) for path, n, line in findings])


if __name__ == "__main__":
    sys.exit(main())
