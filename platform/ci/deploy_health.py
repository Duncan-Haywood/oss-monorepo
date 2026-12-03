#!/usr/bin/env python3
"""Is each production deploy on main green? One line per push-triggered deploy workflow.

    python3 platform/ci/deploy_health.py            # every deploy: last result, reds in a row
    python3 platform/ci/deploy_health.py --red      # only the red ones (prints nothing if none)

Why: payapps-deploy (bet #1's production) failed on every push to main for 58 merges (~21 h,
2026-11-27/28) while about 50 sessions shipped features into it; every one merged on green PR
checks, and nothing a run reads said the deploy itself was red (run record
2026-11-28-session_01EhTJVPSrg4DgtmftYeTHLg, doc_friction). The deploy is the only job that
runs the production checkout, so its failures show up nowhere else. `roadmap_claim.py --bets`
calls `red_ventures()` and leads with any red deploy of a bet, since a fix there ships every
feature already merged behind it.

A deploy workflow here is `.github/workflows/priv-*deploy*.yml` triggered by `push` to main; its
venture is the `ventures/<name>/**` its push paths name (None for platform deploys). Results
come from the Actions API (api.github.com, GH_TOKEN or GITHUB_TOKEN if set, else anonymous,
which public-repository reads allow). Best effort: an unreadable API prints a note, exit 3.
It also prints GATES DOWN when the required PR gates (Risk review, Security gate) have
ended `startup_failure` on every recent `pull_request_target` run, since then no PR can merge
(`gates_down()`; `roadmap_claim.py --bets` leads with it too).
Exit codes: 0 all green, 1 at least one red deploy or the gates down, 3 unreadable.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REPO = "Duncan-Haywood/oss-monorepo"
API = "https://api.github.com/repos/{repo}/actions/workflows/{wf}/runs?branch=main&status=completed&per_page={n}"
RED = {"failure", "timed_out", "startup_failure"}


def deploy_workflows(root: Path = ROOT) -> dict[str, str | None]:
    """{workflow file name: venture or None} for push-to-main deploy workflows."""
    out: dict[str, str | None] = {}
    for wf in sorted((root / ".github" / "workflows").glob("priv-*deploy*.yml")):
        text = wf.read_text(encoding="utf-8")
        on = re.search(r"^on:\s*\n((?:[ \t]+.*\n|\s*\n)*)", text, re.M)
        block = on.group(1) if on else ""
        if not re.search(r"^\s+push:", block, re.M) or not re.search(r"branches:.*\bmain\b", block):
            continue
        m = re.search(r"['\"]?ventures/([a-z0-9][a-z0-9-]*)/", block)
        out[wf.name] = m.group(1) if m else None
    return out


def streak(runs: list[dict]) -> tuple[str, int, str]:
    """(latest conclusion, completed reds in a row from the newest, time of the oldest of them).

    Cancelled and skipped runs neither break nor extend a streak (a newer push cancels an
    older deploy in a concurrency group)."""
    runs = [r for r in runs if r.get("conclusion") not in ("cancelled", "skipped", None)]
    if not runs:
        return "none", 0, ""
    reds, since = 0, ""
    for r in runs:
        if r["conclusion"] not in RED:
            break
        reds, since = reds + 1, r.get("created_at", "")
    return runs[0]["conclusion"], reds, since


def fetch_runs(wf: str, n: int = 30, repo: str = REPO, timeout: float = 8,
               opener=urllib.request.urlopen) -> list[dict]:
    req = urllib.request.Request(API.format(repo=repo, wf=wf, n=n),
                                 headers={"Accept": "application/vnd.github+json"})
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with opener(req, timeout=timeout) as resp:
        return json.load(resp).get("workflow_runs", [])


def health(root: Path = ROOT, fetch=fetch_runs) -> tuple[list[tuple[str, str | None, str, int, str]], list[str]]:
    """([(workflow, venture, conclusion, reds in a row, red since)], [errors])."""
    def one(item):
        wf, venture = item
        try:
            return (wf, venture, *streak(fetch(wf))), None
        except Exception as exc:  # network, proxy, rate limit: best effort
            return None, f"{wf}: {str(exc)[:100]}"

    rows, errors = [], []
    with ThreadPoolExecutor(max_workers=8) as pool:
        for row, err in pool.map(one, deploy_workflows(root).items()):
            rows.append(row) if row else errors.append(err)
    return rows, errors


def red_ventures(root: Path = ROOT, fetch=fetch_runs) -> dict[str, tuple[str, int, str]]:
    """{venture: (workflow, reds in a row, red since)} for red deploys; {} if none or unreadable."""
    rows, _ = health(root, fetch)
    return {v: (wf, n, since) for wf, v, _, n, since in rows if v and n}


GATES = ("priv-risk-review.yml", "priv-security-gate.yml")
GATE_API = ("https://api.github.com/repos/{repo}/actions/workflows/{wf}/runs"
            "?event=pull_request_target&per_page={n}")
GATES_DOWN_MIN = 5  # startup failures in a row, across PRs, before the gates count as down


def fetch_gate_runs(wf: str, n: int = 100, repo: str = REPO, timeout: float = 8,
                    opener=urllib.request.urlopen) -> list[dict]:
    req = urllib.request.Request(GATE_API.format(repo=repo, wf=wf, n=n),
                                 headers={"Accept": "application/vnd.github+json"})
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with opener(req, timeout=timeout) as resp:
        return json.load(resp).get("workflow_runs", [])


def gates_down(fetch=fetch_gate_runs, gates=GATES, least: int = GATES_DOWN_MIN) -> tuple[int, str] | None:
    """(startup failures in a row, since when) when the required PR gates fail to start; else None.

    From 2026-12-02 ~22:35 UTC every `pull_request_target` run of Risk review and Security
    gate ended `startup_failure` with main's workflow files unchanged: no check run, so the
    required risk-review, security-scan and adversarial-gate never reported and no PR could
    merge. `roadmap_claim.py --bets` meanwhile led each run with "Finish first", and four
    sessions re-landed one deploy fix (PR #21341 to #21397) that could not merge either.
    Read per gate workflow; the gates are down only when every one of them is on a streak of
    at least `least` startup failures (a streak only of `startup_failure`; queued and running
    runs are skipped). Best effort: any read error returns None.
    """
    streaks = []
    try:
        for wf in gates:
            runs = [r for r in fetch(wf) if r.get("status") == "completed"
                    and r.get("conclusion") not in ("cancelled", "skipped")]
            n, since = 0, ""
            for r in runs:
                if r.get("conclusion") != "startup_failure":
                    break
                n, since = n + 1, r.get("created_at", "")
            streaks.append((n, since))
    except Exception:
        return None
    if not streaks or min(n for n, _ in streaks) < least:
        return None
    return min(n for n, _ in streaks), max(s for _, s in streaks)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    ap.add_argument("--red", action="store_true", help="print only red deploys")
    args = ap.parse_args(argv)
    rows, errors = health()
    for e in errors:
        print(f"unreadable: {e}", file=sys.stderr)
    if not rows and errors:
        return 3
    red = False
    for wf, venture, concl, n, since in rows:
        red = red or bool(n)
        if args.red and not n:
            continue
        state = f"RED {n} run(s) in a row since {since}" if n else concl
        print(f"{wf:<40} {venture or '(platform)':<22} {state}")
    down = gates_down()
    if down:
        print(f"GATES DOWN: Risk review and Security gate ended startup_failure on the last {down[0]} "
              f"PR run(s) each, since {down[1]}: required checks never report, so no PR can merge "
              f"until the owner fixes the Actions setting (docs/reports/2026-12-03-merge-gates-down.md).")
    if red:
        print("A red deploy means nothing merged since it went red is live: fix it before adding "
              "features (`ci_starvation.py --run <id>` first; a starved run is not a failure).")
    return 1 if red or down else 0


if __name__ == "__main__":
    sys.exit(main())
