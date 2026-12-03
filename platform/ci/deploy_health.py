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

A deploy workflow here is `.github/workflows/priv-*deploy*.yml` triggered by `push` to main, plus
the site deploy, `priv-portfolio-pages.yml` (SITE_WORKFLOWS: its name has no "deploy", so it was
left out until its Cloudflare step had failed every run for 30 h, 2026-12-02/03, unseen). Its
venture is the `ventures/<name>/**` its push paths name (None for platform and site deploys).

For each red deploy it also reads the newest failed run's job log and names a known cause
(CAUSES), so a run does not mistake an owner-only failure for a flaky one: on 2026-12-02 an
expired CLOUDFLARE_API_TOKEN made the cmmc and seller-books lookups come back empty, and four
PRs in a row re-landed a retry for it (PR #21341 to PR #21397). Job logs need a token: GH_TOKEN
or GITHUB_TOKEN, else `gh api` if installed; with neither the cause is left out. Results
come from the Actions API (api.github.com, GH_TOKEN or GITHUB_TOKEN if set, else anonymous,
which public-repository reads allow). Best effort: an unreadable API prints a note, exit 3.
Exit codes: 0 all green, 1 at least one red, 3 unreadable.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REPO = "Duncan-Haywood/oss-monorepo"
API = "https://api.github.com/repos/{repo}/actions/workflows/{wf}/runs?branch=main&status=completed&per_page={n}"
RED = {"failure", "timed_out", "startup_failure"}
# Deploys whose file name has no "deploy" in it.
SITE_WORKFLOWS = ("priv-portfolio-pages.yml",)
_CF_TOKEN = ("Cloudflare rejected CLOUDFLARE_API_TOKEN (expired or revoked): only the owner can mint a "
             "new token and update the Actions secret; re-runs, retries and re-lands cannot fix it")
# (patterns that must all appear in the failed job's log, cause). First match wins.
CAUSES: list[tuple[tuple[str, ...], str]] = [
    ((r"Invalid access token \[code: 9109\]",), _CF_TOKEN),
    ((r"Authentication error \[code: 10000\]",), _CF_TOKEN),
    # The app deploys' "Resolve URL" step: both Cloudflare lookups empty means the token, not a blip.
    ((r"Zone \S+ is not reachable with this token", r"No workers\.dev subdomain"),
     _CF_TOKEN + " (both the zone and the workers.dev lookups came back empty)"),
]


def deploy_workflows(root: Path = ROOT) -> dict[str, str | None]:
    """{workflow file name: venture or None} for push-to-main deploy workflows."""
    out: dict[str, str | None] = {}
    wfdir = root / ".github" / "workflows"
    files = set(wfdir.glob("priv-*deploy*.yml")) | {wfdir / n for n in SITE_WORKFLOWS if (wfdir / n).is_file()}
    for wf in sorted(files):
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


def classify(log: str) -> str | None:
    """The first CAUSES entry whose patterns all appear in a job log, else None."""
    for pats, why in CAUSES:
        if all(re.search(p, log) for p in pats):
            return why
    return None


def _get(path: str, timeout: float = 20, opener=urllib.request.urlopen) -> bytes:
    """GET api.github.com/<path> with GH_TOKEN/GITHUB_TOKEN, else through `gh api`."""
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if token:
        req = urllib.request.Request(f"https://api.github.com/{path}",
                                     headers={"Accept": "application/vnd.github+json",
                                              "Authorization": f"Bearer {token}"})
        with opener(req, timeout=timeout) as resp:
            return resp.read()
    return subprocess.run(["gh", "api", path], capture_output=True, check=True, timeout=timeout).stdout


def red_cause(runs: list[dict], repo: str = REPO, get=_get) -> str | None:
    """Known cause of the newest red run's failure, from its failed jobs' logs; None if unknown
    or unreadable (best effort)."""
    red = next((r for r in runs if r.get("conclusion") in RED), None)
    if not red or "id" not in red:
        return None
    try:
        jobs = json.loads(get(f"repos/{repo}/actions/runs/{red['id']}/jobs?per_page=100")).get("jobs", [])
        for job in jobs:
            if job.get("conclusion") in RED:
                why = classify(get(f"repos/{repo}/actions/jobs/{job['id']}/logs").decode("utf-8", "replace"))
                if why:
                    return why
    except Exception:  # no token, no gh, proxy refusal: leave the cause out
        return None
    return None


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


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    ap.add_argument("--red", action="store_true", help="print only red deploys")
    args = ap.parse_args(argv)
    runs_by_wf: dict[str, list[dict]] = {}

    def fetch(wf: str) -> list[dict]:
        runs_by_wf[wf] = fetch_runs(wf)
        return runs_by_wf[wf]

    rows, errors = health(fetch=fetch)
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
        why = red_cause(runs_by_wf.get(wf, [])) if n else None
        if why:
            print(f"  cause: {why}")
    if red:
        print("A red deploy means nothing merged since it went red is live: fix it before adding "
              "features (`ci_starvation.py --run <id>` first; a starved run is not a failure).")
    return 1 if red else 0


if __name__ == "__main__":
    sys.exit(main())
