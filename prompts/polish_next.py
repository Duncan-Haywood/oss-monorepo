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

Neither notes nor PR bodies see a twin run that has not opened its PR yet: on
2026-11-29 three polish runs drew the same note's items within an hour (PRs
#20256, #20258 and a third, run-record doc_friction). So it also reads claim
branches `claim/polish/<note>-item-<n>` (younger than STALE_HOURS), and
`--claim` takes the first open item with a create-only push of one, the
mechanism `platform/ci/quality_claim.py` uses; a lost race moves on to the
next open item. The claim commit has origin/main's tree, so no path changes
and no workflow runs on it.

    python3 prompts/polish_next.py --claim  # also claim the open item it names

An item carried word for word into a later note's list is the same work under
two numbers, so a mark on either (cited, open PR or claim) covers both
(`twin_marks`; PRs #20422 and #20429 built the same still on 2026-11-29).
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLAIM_APP = "polish"
STALE_HOURS = 6.0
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


ITEM_START = re.compile(r"^\d+\.\s+", re.M)
# "Carried:" / "Carried over:" / "New:" lead-ins differ between a note and the next one that
# carries the item; on 2026-11-30 "New: the rate card ..." and "Carried: the rate card ..." did
# not twin, and a run claimed an item open PR #20518 had already taken.
CARRIED = re.compile(r"^(?:carried[^:]*:\s*|new:\s*)", re.I)
TWIN_CHARS = 80


def item_keys(section: str) -> dict[int, str]:
    """{item number: the start of its whole text, normalised} for matching an item across notes.

    A note's list carries items from the one before it word for word, renumbered
    ("1. Shop load in the stills ..." was item 2 of the note it came from). On
    2026-11-29 one run claimed the newer note's item 1 while another took the
    older note's item 2, and both built the same lathe still (PRs #20422, #20429)."""
    out: dict[int, str] = {}
    starts = list(ITEM_START.finditer(section))
    for i, m in enumerate(starts):
        end = starts[i + 1].start() if i + 1 < len(starts) else len(section)
        text = re.sub(r"\s+", " ", section[m.end():end]).strip().lower()
        text = CARRIED.sub("", text)
        if len(text) >= 40:
            out[int(re.match(r"\d+", m.group()).group())] = text[:TWIN_CHARS]
    return out


def twin_marks(notes: list[Path], marks: dict[str, dict[int, str]]) -> dict[str, dict[int, str]]:
    """`marks` plus every item whose text matches a marked item in another note (a carried twin)."""
    by_key: dict[str, list[tuple[str, int]]] = {}
    for p in notes:
        body = still_weakest(p.read_text(encoding="utf-8", errors="replace")) or ""
        for n, key in item_keys(body).items():
            by_key.setdefault(key, []).append((p.name, n))
    out = {note: dict(got) for note, got in marks.items()}
    for group in by_key.values():
        hit = next(((note, n) for note, n in group if n in marks.get(note, {})), None)
        if not hit:
            continue
        for note, n in group:
            if (note, n) != hit:
                out.setdefault(note, {}).setdefault(
                    n, f"same item as {hit[1]} of {hit[0]} ({marks[hit[0]][hit[1]]})")
    return out


def open_items(notes: list[Path], marks: dict[str, dict[int, str]]) -> list[tuple[str, int, str]]:
    """(note, item number, first line) of every untaken item, newest note first."""
    out = []
    for p in notes:
        body = still_weakest(p.read_text(encoding="utf-8", errors="replace")) or ""
        out += [(p.name, n, text) for n, text in items(body) if n not in marks.get(p.name, {})]
    return out


def next_open(notes: list[Path], marks: dict[str, dict[int, str]]) -> tuple[str, int, str] | None:
    """(note, item number, first line) of the first untaken item, newest note first."""
    return next(iter(open_items(notes, marks)), None)


def claim_slug(note: str, n: int) -> str:
    """Branch-safe slug of one item: `polish-2026-11-29-x.md`, 2 -> `2026-11-29-x-item-2`."""
    stem = re.sub(r"^polish-|\.md$", "", note)
    return re.sub(r"[^a-z0-9._-]+", "-", stem.lower()).strip("-.")[:80] + f"-item-{n}"


def _rc():
    """platform/ci/roadmap_claim.py (create-only claim branches), from this checkout."""
    sys.path.insert(0, str(ROOT / "platform" / "ci"))
    import roadmap_claim
    return roadmap_claim


def read_claims(root: Path = ROOT) -> dict[str, tuple[int, int, str]] | None:
    """{slug: (generation, claim time, message)} of every claim branch; None if origin is unreadable."""
    rc = _rc()
    ls = rc.git(str(root), "ls-remote", "origin", f"refs/heads/{rc.PREFIX}{CLAIM_APP}/*")
    if ls.returncode != 0:
        return None
    claims = rc.parse_claims(ls.stdout, CLAIM_APP)
    info = rc.claim_info(str(root), CLAIM_APP, claims)
    return {s: (gen, *info.get(s, (0, ""))) for s, (gen, _) in claims.items()}


def claim_marks(notes: list[Path], claims: dict[str, tuple[int, int, str]],
                now: float) -> dict[str, dict[int, str]]:
    """{note: {item: "claimed ..."}} for live (younger than STALE_HOURS) claims of listed items."""
    out: dict[str, dict[int, str]] = {}
    for p in notes:
        body = still_weakest(p.read_text(encoding="utf-8", errors="replace")) or ""
        for n, _ in items(body):
            gen, ts, _ = claims.get(claim_slug(p.name, n), (0, 0, ""))
            if gen and ts and now - ts < STALE_HOURS * 3600:
                mins = int((now - ts) / 60)
                out.setdefault(p.name, {})[n] = f"claim branch, {mins} min old"
    return out


def take(candidates: list[tuple[str, int, str]], claims: dict[str, tuple[int, int, str]],
         root: Path = ROOT, tries: int = 5) -> tuple[str, int, str] | None:
    """Claim the first candidate whose create-only push wins; None if every try lost or failed."""
    rc = _rc()
    base = "origin/main" if rc.git(str(root), "rev-parse", "-q", "--verify",
                                   "origin/main").returncode == 0 else None
    for note, n, text in candidates[:tries]:
        slug = claim_slug(note, n)
        gen = claims.get(slug, (0, 0, ""))[0] + 1  # a stale claim's next generation
        ref = rc.ref_name(CLAIM_APP, slug, gen)
        if rc.push_claim(str(root), ref, f"claim polish item {n} of {note}", base=base):
            return note, n, ref.removeprefix("refs/heads/")
        print(f"   item {n} of {note}: claim push refused ({(rc.LAST_PUSH_ERR or 'taken').splitlines()[-1][:120]}); "
              "trying the next open item", file=sys.stderr)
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
    ap.add_argument("--claim", action="store_true",
                    help="claim the next open item with a create-only claim branch")
    ap.add_argument("--no-claims", action="store_true", help="do not read claim branches")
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
    claims = None if args.no_claims and not args.claim else read_claims()
    for note, got in claim_marks(notes, claims or {}, time.time()).items():
        for n, by in got.items():
            marks.setdefault(note, {}).setdefault(n, by)
    marks = twin_marks(notes, marks)
    for p in notes[:args.n]:
        print(f"== docs/reports/{p.name}")
        body = still_weakest(p.read_text(encoding="utf-8", errors="replace"))
        print(body or "(no \"Still weakest\" section)")
        for n, by in sorted(marks.get(p.name, {}).items()):
            print(f"   item {n}: taken by {by}")
        print()
    candidates = open_items(notes, marks)
    nxt = candidates[0] if candidates else None
    if nxt:
        print(f"Next open item: {nxt[1]} of docs/reports/{nxt[0]}: {nxt[2]}")
        print("(cited items, in later notes and open PR bodies" + (
            "" if prs is not None else "; open PRs NOT searched, run slug_dupe.py") +
            ("" if claims is not None else "; claim branches NOT read") +
            "; an uncited take is not seen)")
    else:
        print("Next open item: none in any note's list: survey instead (prompt-0.md)")
    if not args.claim:
        if nxt:
            print("Taking it? `--claim` pushes a claim branch so a parallel polish run skips it.")
        return 0
    if claims is None:
        print("Claim: origin's claim branches could not be read, so nothing was claimed; retry.")
        return 2
    won = take(candidates, claims) if candidates else None
    if not won:
        print("Claim: nothing claimed (no open item, or every push was refused): survey instead.")
        return 4 if candidates else 3
    note, n, branch = won
    print(f"CLAIMED item {n} of docs/reports/{note} ({branch}, {STALE_HOURS:g} h). Cite it in the "
          f"PR body as: Item {n} of `docs/reports/{note}`. Leave the claim branch alone.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
