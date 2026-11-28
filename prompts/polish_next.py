#!/usr/bin/env python3
"""Print the newest polish note's "Still weakest" list, with items later notes took.

Polish runs start from the last note's "Still weakest" list
(prompts/polish/prompt-0.md, "Pick one piece of work"). Several polish runs
land a note on the same day, so the filename date cannot order them, and
`ls -t` is meaningless in a fresh clone (four runs on 2026-11-26 picked the
alphabetically last note and missed the live list). This orders the notes by
the commit that added each one, newest first, and marks the items a later
note says it picked ("Picked item 2 of "Still weakest" in `polish-...md`").

    python3 prompts/polish_next.py          # newest note, its list, taken items
    python3 prompts/polish_next.py -n 3     # the three newest notes
    python3 prompts/polish_next.py --no-fetch   # skip refreshing origin/main

It refreshes origin/main first (a cloud clone's is hours stale, and a note that
landed since was missed, 2026-11-27); a note that cites another is placed above
it whatever git says; and the output ends with the first item, newest note
first, that no later note took ("Next open item"), since seven runs on
2026-11-26..27 found the printed list's top items taken and read older notes by
hand for the live one.

It also reads open PRs' titles and bodies for the same citing sentence
(`gh api search/issues`, no token needed; --no-prs skips). Marking is best
effort: an item a run took without citing it is not seen.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPORTS = ROOT / "docs" / "reports"
HEADING = re.compile(r"^#+\s*Still weakest.*$", re.M)
# "item 2 of "Still weakest" in `polish-x.md`" and the short form "Item 1 of
# `docs/reports/polish-x.md`": about 40 of 120 citing sentences in the notes
# (and most polish PR bodies) use the short form or a lower-case "still
# weakest", which an earlier pattern missed, so their items read as open.
CITE = re.compile(
    r"\b[Ii]tems?\s+(\d+(?:\s*(?:,|and|&)\s*\d+)*)\s+of\s+"
    r"(?:(?:the\s+)?\"(?i:still weakest)[^\"]*\"(?:\s+list)?[^`]{0,40}?\bin\s+)?"
    r"`(?:docs/reports/)?(polish-[^`]+?\.md)`")


def refresh(root: Path = ROOT) -> None:
    """Best effort: fetch origin/main's last day (platform/ci/fetch_ref.py)."""
    try:
        sys.path.insert(0, str(root / "platform" / "ci"))
        import fetch_ref
        fetch_ref.fetch_ref("main", days=1.0, cwd=root, out=sys.stderr, timeout=90)
    except Exception as e:  # noqa: BLE001 - a stale ref only costs freshness
        print(f"polish_next: could not refresh origin/main ({e}); reading the local ref",
              file=sys.stderr)


def shallow_boundary(root: Path = ROOT) -> set[str]:
    """Commits at a shallow clone's boundary: git diffs them against nothing, so
    `--diff-filter=A` says they add every file (platform/daily/collect.mjs)."""
    try:
        rel = subprocess.run(["git", "rev-parse", "--git-path", "shallow"], cwd=root,
                             capture_output=True, text=True, timeout=30).stdout.strip()
        path = Path(rel) if Path(rel).is_absolute() else root / rel
        return set(path.read_text().split()) if rel and path.is_file() else set()
    except (OSError, subprocess.TimeoutExpired):
        return set()


def commit_order(root: Path = ROOT) -> list[str]:
    """Polish note names, newest add first, from git history (empty if none).

    A note "added" by a shallow boundary commit is older than the clone's
    history, so it is left out and ordered by name (ordered_notes)."""
    names: list[str] = []
    boundary = shallow_boundary(root)
    for ref in ("origin/main", "HEAD"):
        try:
            out = subprocess.run(
                ["git", "log", ref, "--format=@%H", "--name-only", "--diff-filter=A",
                 "--", "docs/reports/polish-*.md"],
                cwd=root, capture_output=True, text=True, timeout=60).stdout
        except (OSError, subprocess.TimeoutExpired):
            continue
        skip = False
        for line in out.splitlines():
            line = line.strip()
            if line.startswith("@"):
                skip = line[1:] in boundary
                continue
            name = Path(line).name
            if name and not skip and name not in names:
                names.append(name)
        if names:
            break
    return names


def ordered_notes(reports: Path = REPORTS, history: list[str] | None = None) -> list[Path]:
    """Notes newest first: committed ones by add commit, then the rest by name.

    A note on disk but not in history (this branch's own, uncommitted) is
    newest of all; notes older than a shallow clone's history follow by name.
    """
    files = {p.name: p for p in reports.glob("polish-*.md")}
    history = commit_order() if history is None else history
    known = [files[n] for n in history if n in files]
    rest = sorted((p for n, p in files.items() if n not in history), key=lambda p: p.name,
                  reverse=True)
    dated = known[0].name[:17] if known else ""
    fresh = [p for p in rest if p.name[:17] >= dated]
    return cited_below(fresh + known + [p for p in rest if p not in fresh])


def cited_below(notes: list[Path]) -> list[Path]:
    """Move each note above every note it cites: a citing note was written later.

    Commit order can disagree (a note added by a merge whose branch began before
    the cited one landed, or one past a shallow boundary); 2026-11-27 printed
    online-seller-tables-stack as newest though einvoice-xml-wrap took its items."""
    order = list(notes)
    for _ in range(len(order)):
        moved = False
        for p in list(order):
            flat = re.sub(r"\s+", " ", p.read_text(encoding="utf-8", errors="replace"))
            cited = {c for _, c in CITE.findall(flat)} - {p.name}
            pos = [i for i, q in enumerate(order) if q.name in cited]
            if pos and min(pos) < order.index(p):
                order.remove(p)
                order.insert(min(pos), p)
                moved = True
        if not moved:
            break
    return order


ITEM = re.compile(r"^(\d+)\.\s+(.*)$", re.M)


def items(section: str) -> list[tuple[int, str]]:
    """(number, first line) of each numbered item in a "Still weakest" section."""
    return [(int(n), t.strip()) for n, t in ITEM.findall(section)]


def next_open(notes: list[Path], marks: dict[str, dict[int, str]]) -> tuple[str, int, str] | None:
    """(note, item number, first line) of the first untaken item, newest note first."""
    for p in notes:
        body = still_weakest(p.read_text(encoding="utf-8", errors="replace")) or ""
        for n, text in items(body):
            if n not in marks.get(p.name, {}):
                return p.name, n, text
    return None


def still_weakest(text: str) -> str | None:
    m = HEADING.search(text)
    if not m:
        return None
    nxt = re.search(r"^#+\s", text[m.end():], re.M)
    end = m.end() + nxt.start() if nxt else len(text)
    return text[m.start():end].strip()


def cites(text: str) -> list[tuple[str, int]]:
    """(cited note, item number) for each citing sentence in `text`."""
    flat = re.sub(r"\s+", " ", text)
    return [(cited, int(n)) for nums, cited in CITE.findall(flat) for n in re.findall(r"\d+", nums)]


WRITERS = {"OWNER", "MEMBER", "COLLABORATOR"}


def open_pr_marks(repo: str | None, run=subprocess.run) -> dict[str, dict[int, str]] | None:
    """{cited note: {item: "open PR #N"}} from open PRs' titles and bodies; None if unsearchable.

    A polish PR cites its item in its body ("Item 1 of `docs/reports/polish-x.md`")
    hours before its note lands on main, so notes alone miss it: on 2026-11-28
    three runs were sent to an item an open PR held (#20043, #20159, #20194).
    Uses `gh api search/issues`, which needs no token for this public repository."""
    if not repo:
        return None
    q = f"repo:{repo} is:pr is:open polish"
    try:
        r = run(["gh", "api", "-X", "GET", "search/issues", "-f", f"q={q}", "-f", "per_page=100"],
                capture_output=True, text=True, timeout=20)
        prs = json.loads(r.stdout).get("items") if r.returncode == 0 else None
    except (OSError, subprocess.TimeoutExpired, ValueError, AttributeError):
        prs = None
    if prs is None:
        return None
    out: dict[str, dict[int, str]] = {}
    for pr in prs:
        # Anyone can open a PR from a fork; only authors with write access mark items (CLAUDE.md, "Public repository").
        if pr.get("author_association") not in WRITERS:
            continue
        for cited, n in cites(f"{pr.get('title') or ''}\n{pr.get('body') or ''}"):
            out.setdefault(cited, {}).setdefault(n, f"open PR #{pr.get('number')}")
    return out


def repo_of(root: Path = ROOT) -> str | None:
    """`owner/name` of origin (platform/ci/slug_dupe.py), else None."""
    try:
        sys.path.insert(0, str(root / "platform" / "ci"))
        import slug_dupe
        return slug_dupe.repo_of()
    except Exception:  # noqa: BLE001 - no repo only skips the open-PR search
        return None


def taken(notes: list[Path]) -> dict[str, dict[int, str]]:
    """{cited note: {item number: citing note}} from every note's citing sentences."""
    out: dict[str, dict[int, str]] = {}
    for p in notes:
        text = p.read_text(encoding="utf-8", errors="replace")
        # An item carried over into this note's own list ("3. Items 2 and 3 of
        # `polish-x.md` ...") is still open, not taken.
        text = text.replace(still_weakest(text) or "\0", "")
        for cited, n in cites(text):
            if cited != p.name:
                out.setdefault(cited, {}).setdefault(n, p.name)
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("-n", type=int, default=1, help="how many of the newest notes to print")
    ap.add_argument("--no-fetch", action="store_true", help="do not refresh origin/main first")
    ap.add_argument("--no-prs", action="store_true", help="do not search open PRs for taken items")
    args = ap.parse_args(argv)
    if not args.no_fetch:
        refresh()
    notes = ordered_notes()
    if not notes:
        print("no polish notes in docs/reports/: survey instead (prompt-0.md)")
        return 3
    marks = taken(notes)
    prs = None if args.no_prs else open_pr_marks(repo_of())
    for note, got in (prs or {}).items():
        for n, by in got.items():
            marks.setdefault(note, {}).setdefault(n, by)
    for p in notes[:args.n]:
        print(f"== docs/reports/{p.name}")
        body = still_weakest(p.read_text(encoding="utf-8", errors="replace"))
        print(body or "(no \"Still weakest\" section)")
        for n, by in sorted(marks.get(p.name, {}).items()):
            print(f"   item {n}: taken by {by}")
        print()
    nxt = next_open(notes, marks)
    if nxt:
        print(f"Next open item: {nxt[1]} of docs/reports/{nxt[0]}: {nxt[2]}")
        print("(cited items, in later notes and open PR bodies" + (
            "" if prs is not None else "; open PRs NOT searched, run slug_dupe.py") +
            "; an uncited take is not seen)")
    else:
        print("Next open item: none in any note's list: survey instead (prompt-0.md)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
