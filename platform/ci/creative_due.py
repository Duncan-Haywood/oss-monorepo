#!/usr/bin/env python3
"""Which creative shelf is due for a piece, and whether new audio fits.

    python3 platform/ci/creative_due.py          # table, then a `due:` line and the audio line
    python3 platform/ci/creative_due.py --json
    python3 platform/ci/creative_due.py --seed X   # draw for another seed (default: this session)

The creative track spreads its runs by picking "the project that has gone
longest without a new piece". It suggested reading that from `git log -15`
over the creative folders, but a cloud clone is shallow: the log held 3 to 5
commits, so it could not answer, and runs fell back to reading `published:`
front matter by hand (84 of 591 creative run records mention it,
`grep -il 'longest\\|shallow'` over prompts/runs/*.json, 2026-11-15). The
front matter is in every checkout, so this reads it instead.

A shelf's last date is its newest `published:` (stories, episodes) or
`date:` (podcast scripts). Many shelves share today's date at ~29 creative
runs a day, so ties break on the fewest pieces in the last seven days, then
the fewest pieces overall.

That ranking alone gave every concurrent session the same shelf, and each
shelf's bible holds about one proposal, so sessions started minutes apart
wrote the same story: at least seven creative run records from 2026-11-14 to
2026-11-15 report a duplicate of a piece merged or opened by another session
(#15876/#15886, #16091/#16092, #16124). So `due:` is now a draw, seeded by
the session (CLAUDE_CODE_SESSION_ID, else --seed, else random): every
writable shelf has weight (days since its newest piece + 1) / (pieces in the
last 7 days + 1), so a shelf that is days behind still almost always wins,
while shelves tied on today spread across sessions. The same session gets the
same answer on every call. `then:` lists the rest of the draw, the order to
fall back on when an open PR already covers the first. Still search open PRs
before writing.

Open PRs count as pieces (2026-12-06): five Little Lamps PRs sat unmerged
for days while the draw kept naming little-lamps, because it read only what
had merged (two creative run records, 2026-12-04..05, friction_rank). A shelf
with an open piece PR now counts it as a piece published today and in the
last seven days, so the draw moves on until the queue lands. The list comes
from the public REST pulls endpoint (no token); when it cannot be read the
table says so and the draw uses merged pieces only. `--no-open-prs` skips it.

The audio line is the creative prompt's `du -cm` check (disk blocks, MiB)
against its 400 MB cap. The writing podcast is an audio-only shelf, so at or
over the cap it is listed but never named due (the prompt skips it then).
"""
from __future__ import annotations

import argparse
import hashlib
import datetime as dt
import json
import os
import random
import re
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
AUDIO_CAP_MB = 400
AUDIO_DIRS = ("ventures/hearth-and-horizon/audio", "ventures/saints-by-candlelight/audio", "docs/podcast/audio")
HH = "ventures/hearth-and-horizon/stories"

AUDIO_ONLY = {"writing-podcast"}
# (shelf, folder, date field, shelf: value or None for every file)
SHELVES = (
    ("hearth-and-horizon", HH, "published", "hearth-and-horizon"),
    ("for-other-minds", HH, "published", "for-other-minds"),
    ("little-lamps", HH, "published", "little-lamps"),
    ("saints-by-candlelight", "ventures/saints-by-candlelight/episodes", "published", None),
    ("writing-podcast", "docs/podcast", "date", None),
)
REPO = "duncan-haywood/oss-monorepo"
# Title patterns a piece PR uses (git log over main, 2026-12): "hearth-and-horizon (Little Lamps): ...",
# "hearth-and-horizon (For Other Minds): ...", "hearth-and-horizon: ...", "saints-by-candlelight: episode N".
PR_SHELF = (
    ("little-lamps", re.compile(r"\blittle lamps\b", re.I)),
    ("for-other-minds", re.compile(r"\bfor other minds\b", re.I)),
    ("saints-by-candlelight", re.compile(r"^\s*saints-by-candlelight\b", re.I)),
    ("writing-podcast", re.compile(r"^\s*(docs/)?podcast\b", re.I)),
    ("hearth-and-horizon", re.compile(r"^\s*hearth-and-horizon\s*:", re.I)),
)
NOT_A_PIECE = re.compile(r":\s*revision pass\b|\bqueue\b|merge_main", re.I)  # tooling and edit passes add no piece
FRONT = re.compile(r"\A---\n(.*?)\n---\n", re.S)
DATE = re.compile(r"\d{4}-\d{2}-\d{2}")


def front_matter(text: str) -> dict:
    m = FRONT.match(text)
    if not m:
        return {}
    out = {}
    for line in m.group(1).splitlines():
        k, sep, v = line.partition(":")
        if sep and not line.startswith((" ", "\t")):
            out[k.strip()] = v.strip().strip("\"'")
    return out


def shelf_dates(root: Path = ROOT) -> dict[str, list[dt.date]]:
    """Every piece's date, per shelf. Files without a parseable date are skipped."""
    out: dict[str, list[dt.date]] = {name: [] for name, *_ in SHELVES}
    for name, folder, field, shelf in SHELVES:
        for p in sorted((root / folder).glob("*.md")):
            fm = front_matter(p.read_text(encoding="utf-8", errors="replace"))
            if shelf is not None and fm.get("shelf") != shelf:
                continue
            m = DATE.match(fm.get(field, ""))
            if m:
                out[name].append(dt.date.fromisoformat(m.group(0)))
    return out


def pr_shelf(title: str) -> str | None:
    """The shelf a PR title adds a piece to, or None (not a piece PR)."""
    if NOT_A_PIECE.search(title):
        return None
    return next((name for name, rx in PR_SHELF if rx.search(title)), None)


def open_pr_titles(repo: str = REPO, pages: int = 4, opener=urllib.request.urlopen) -> list[str] | None:
    """Titles of open same-repo PRs, or None when the API could not be read."""
    titles = []
    try:
        for page in range(1, pages + 1):
            req = urllib.request.Request(f"https://api.github.com/repos/{repo}/pulls?state=open&per_page=100&page={page}",
                                         headers={"Accept": "application/vnd.github+json", "User-Agent": "creative-due"})
            with opener(req, timeout=15) as r:
                batch = json.load(r)
            titles += [str(p.get("title") or "") for p in batch
                       if str(((p.get("head") or {}).get("repo") or {}).get("full_name", "")).lower() == repo.lower()]
            if len(batch) < 100:
                break
    except Exception:  # noqa: BLE001 - advisory only; None is said aloud as "unknown"
        return None
    return titles


def pending_by_shelf(titles: list[str]) -> dict[str, int]:
    out: dict[str, int] = {}
    for t in titles:
        s = pr_shelf(t)
        if s:
            out[s] = out.get(s, 0) + 1
    return out


def rank(dates: dict[str, list[dt.date]], today: dt.date, pending: dict[str, int] | None = None) -> list[dict]:
    """Shelves, the most due first. `pending` (open piece PRs per shelf) count as pieces dated today."""
    week = today - dt.timedelta(days=7)
    pending = pending or {}
    rows = []
    for name, ds in dates.items():
        ds = ds + [today] * pending.get(name, 0)
        last = max(ds) if ds else None
        rows.append({
            "shelf": name,
            "last": last.isoformat() if last else None,
            "days_since": (today - last).days if last else None,
            "last_7_days": sum(1 for d in ds if d > week),
            "pieces": len(ds),
            "open_prs": pending.get(name, 0),
        })
    rows.sort(key=lambda r: (r["last"] or "", r["last_7_days"], r["pieces"], r["shelf"]))
    return rows


def due_shelf(rows: list[dict], mb: int) -> str:
    """The first ranked shelf a run can finish: not an audio-only one over the cap."""
    over = mb >= AUDIO_CAP_MB
    return next(r["shelf"] for r in rows if not (over and r["shelf"] in AUDIO_ONLY))


def weight(row: dict) -> float:
    """How strongly the draw favours a shelf: days behind over pieces this week."""
    days = row["days_since"] if row["days_since"] is not None else 365
    return (days + 1) / (row["last_7_days"] + 1)


def draw(rows: list[dict], mb: int, seed: str) -> list[tuple[str, float]]:
    """Writable shelves in a seeded weighted order (without replacement), each
    with its chance of coming first. Same seed, same order."""
    over = mb >= AUDIO_CAP_MB
    pool = [(r["shelf"], weight(r)) for r in rows if not (over and r["shelf"] in AUDIO_ONLY)]
    total = sum(w for _, w in pool)
    chance = {s: w / total for s, w in pool}
    rng = random.Random(int.from_bytes(hashlib.sha256(seed.encode()).digest()[:8], "big"))
    order = []
    while pool:
        x = rng.random() * sum(w for _, w in pool)
        for i, (s, w) in enumerate(pool):
            x -= w
            if x < 0 or i == len(pool) - 1:
                order.append((s, chance[s]))
                pool.pop(i)
                break
    return order


def session_seed(arg: str | None) -> str:
    return arg or os.environ.get("CLAUDE_CODE_SESSION_ID") or os.urandom(8).hex()


def audio_mb(root: Path = ROOT) -> int:
    """`du -cm ... | tail -1` over the audio folders: disk blocks, total rounded up to MiB."""
    blocks = 0
    for d in AUDIO_DIRS:
        for dirpath, _, files in os.walk(root / d):
            blocks += os.lstat(dirpath).st_blocks
            for f in files:
                blocks += os.lstat(os.path.join(dirpath, f)).st_blocks
    return -(-blocks * 512 // (1 << 20))


def post_limits_line() -> str:
    """The front-matter caps for the post a creative PR carries, printed with the draw
    (the 160-character description cap was the top repeated friction, 2026-11-12..15)."""
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    try:
        from check_post_frontmatter import limits_line
    except ImportError:
        return "post front matter: python3 platform/ci/check_post_frontmatter.py --limits"
    return "post " + limits_line()


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--today", help="YYYY-MM-DD (default: UTC today)")
    ap.add_argument("--root", type=Path, default=ROOT)
    ap.add_argument("--seed", help="seed for the draw (default: CLAUDE_CODE_SESSION_ID)")
    ap.add_argument("--no-open-prs", action="store_true", help="rank on merged pieces only (no API call)")
    a = ap.parse_args(argv)
    today = dt.date.fromisoformat(a.today) if a.today else dt.datetime.now(dt.timezone.utc).date()
    titles = None if a.no_open_prs else open_pr_titles()
    pending = pending_by_shelf(titles) if titles is not None else {}
    rows = rank(shelf_dates(a.root), today, pending)
    mb = audio_mb(a.root)
    order = draw(rows, mb, session_seed(a.seed))
    if a.json:
        print(json.dumps({"shelves": rows, "due": order[0][0], "then": [s for s, _ in order[1:]],
                          "chance": dict(order), "most_due": due_shelf(rows, mb), "audio_mb": mb,
                          "audio_cap_mb": AUDIO_CAP_MB, "open_prs_read": titles is not None}, indent=1))
        return 0
    chance = dict(order)
    print(f"{'shelf':<24}{'last':<12}{'days':>5}{'7d':>4}{'pieces':>8}{'open':>6}{'draw':>6}")
    for r in rows:
        c = f"{chance[r['shelf']]:.0%}" if r["shelf"] in chance else "-"
        print(f"{r['shelf']:<24}{r['last'] or '-':<12}{r['days_since'] if r['days_since'] is not None else '-':>5}"
              f"{r['last_7_days']:>4}{r['pieces']:>8}{r['open_prs']:>6}{c:>6}")
    if a.no_open_prs:
        print("open: not read (--no-open-prs); the draw counts merged pieces only")
    elif titles is None:
        print("open: unknown (GitHub pulls API unreadable); the draw counts merged pieces only, so search open PRs yourself")
    else:
        print("open: unmerged piece PRs, counted as pieces published today (a queued shelf is drawn less)")
    over = mb >= AUDIO_CAP_MB
    skipped = " (writing-podcast skipped: it needs audio)" if over and rows[0]["shelf"] in AUDIO_ONLY else ""
    print(f"due: {order[0][0]} (drawn for this session, weighted to the shelf longest without a piece "
          f"and fewest this week, so concurrent runs spread){skipped}; search open PRs for it before writing")
    if len(order) > 1:
        print("then: " + ", ".join(s for s, _ in order[1:]) + " (if an open PR already covers the one above)")
    verdict = "text only, no new audio" if mb >= AUDIO_CAP_MB else "new audio fits"
    print(f"audio: {mb} MB of {AUDIO_CAP_MB} MB cap ({verdict})")
    print(post_limits_line())
    return 0


if __name__ == "__main__":
    sys.exit(main())
