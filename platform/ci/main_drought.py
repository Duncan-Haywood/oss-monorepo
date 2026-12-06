#!/usr/bin/env python3
"""Say when nothing has merged to main for hours: a frozen main, not a quiet one.

    python3 platform/ci/main_drought.py            # prints nothing, exit 0, when main is moving
    python3 platform/ci/main_drought.py --hours 1  # a tighter threshold

Exit 5 and a `MAIN FROZEN` line when origin/main's newest commit is older than the
threshold (default 2 h).

Why: from 2026-12-02 03:26 to 2026-12-05 22:29 UTC nothing merged to main for 91 h.
Two required gates failed on every PR (the adversarial-gate verdict job's sparse checkout
left out the PyYAML lock it installs, PR #21211; then `pull_request_target` runs ended
`startup_failure`), and the fix could only land by the owner's hand, since those gates run
main's copy. About 435 PRs were opened in that window. No tool said main was frozen: runs
read "re-land this quiet PR" in `roadmap_claim.py --bets`, re-landed PRs that could not
merge (PR #21275 five times), and found the cause by reading workflow logs one by one
(run records 2026-12-02 and 2026-12-05, `doc_friction` on roadmap_claim.py).

Over 2026-11-20 to 2026-12-05 (2,945 first-parent commits on main) the longest gap
between merges outside that freeze was 1.0 h, so 2 h is well clear of a quiet night.
`security_next.py` (every run's first command, prompt.md step 0) and
`roadmap_claim.py --bets` print this line, so every run sees it before it builds.
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
import time

DEFAULT_HOURS = 2.0
EXIT_FROZEN = 5
GATES = "risk-review, security-scan, adversarial-gate"


def _git(*args: str) -> str:
    r = subprocess.run(["git", *args], capture_output=True, text=True, timeout=60)
    return r.stdout.strip() if r.returncode == 0 else ""


def last_merge(ref: str = "origin/main") -> tuple[int, str, str] | None:
    """(commit time, sha, subject) of the newest commit on ``ref``, or None if unreadable."""
    out = _git("log", "-1", "--format=%ct%x00%H%x00%s", ref)
    parts = out.split("\0")
    if len(parts) != 3 or not parts[0].isdigit():
        return None
    return int(parts[0]), parts[1], parts[2]


def remote_main_sha() -> str:
    out = _git("ls-remote", "origin", "refs/heads/main")
    return out.split()[0] if out else ""


def refresh_main() -> None:
    """Fetch main without moving the shallow boundary forward (see fetch_ref.py)."""
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import io

    import fetch_ref
    fetch_ref.fetch_ref("main", out=io.StringIO(), timeout=120)


def drought_line(now: float, last: tuple[int, str, str], hours: float = DEFAULT_HOURS) -> str | None:
    """The MAIN FROZEN message when ``last`` is older than ``hours``, else None."""
    ct, _sha, subject = last
    gap_h = (now - ct) / 3600
    if gap_h < hours:
        return None
    when = time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime(ct))
    if len(subject) > 80:
        subject = subject[:77] + "..."
    return (
        f"MAIN FROZEN: nothing has merged to main for {gap_h:.0f} h (last {when}: \"{subject}\"). "
        "Merges usually land every few minutes (longest gap 2026-11-20..12-05 outside a freeze: 1.0 h), "
        "so a required check is probably failing on every PR. Before building or re-landing: read a "
        "recent ready PR's failing required check (`land_pr.py checks --pr N`) and look for an open fix "
        f"(`slug_dupe.py main-frozen`). The gates that run main's copy ({GATES}) cannot pass their own "
        "fix, so the owner has to merge it: notify them once. Work opened meanwhile waits; do not re-land it."
    )


def check(hours: float = DEFAULT_HOURS, now: float | None = None, refresh: bool = True) -> str | None:
    """The MAIN FROZEN line for this clone, or None when main is moving or unreadable.

    A local origin/main older than the threshold may just be a stale clone, so before
    reporting a freeze this compares it with the remote tip and fetches when they differ.
    """
    now = time.time() if now is None else now
    last = last_merge()
    if last is None:
        return None
    line = drought_line(now, last, hours)
    if line and refresh:
        tip = remote_main_sha()
        if tip and tip != last[1]:
            refresh_main()
            last = last_merge() or last
            line = drought_line(now, last, hours)
            if line and last[1] != tip:
                return None  # main moved but the fetch failed: not evidence of a freeze
    return line


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    ap.add_argument("--hours", type=float, default=DEFAULT_HOURS,
                    help=f"gap that counts as frozen (default {DEFAULT_HOURS:g})")
    ap.add_argument("--no-fetch", action="store_true",
                    help="read the local origin/main only, without asking the remote")
    args = ap.parse_args(argv)
    line = check(args.hours, refresh=not args.no_fetch)
    if line:
        print(line)
        return EXIT_FROZEN
    return 0


if __name__ == "__main__":
    sys.exit(main())
