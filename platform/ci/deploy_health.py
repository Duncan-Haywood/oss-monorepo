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
Exit codes: 0 all green, 1 at least one red, 3 unreadable.

The catalogue deploy (`priv-portfolio-pages.yml`, marisstella.app) counts too, as a platform
deploy: it failed 22 runs in a row (2026-12-02 03:20 UTC to 12-04) and nothing listed it.

Cause: for each red deploy the newest failed job's log is read (needs GH_TOKEN; skipped
without one) and matched against `OWNER_CAUSES`, failures no code change can fix. Cloudflare
answering "Invalid access token [code: 9109]" turned all three Cloudflare deploys red from
2026-12-02; six PRs in a row (#21275 to #21447) re-landed a lookup retry for it, because the
listing said "fixing it comes before any item below" and never said the token was dead.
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
# Deploys whose file name lacks "deploy" but that publish production: {file: venture or None}.
EXTRA_DEPLOYS = {"priv-portfolio-pages.yml": None}
JOBS = "https://api.github.com/repos/{repo}/actions/runs/{run}/jobs?filter=latest&per_page=100"
LOG = "https://api.github.com/repos/{repo}/actions/jobs/{job}/logs"
# (pattern in a failed job's log, what it means). Each is an owner step, not agent work.
OWNER_CAUSES = [
    (re.compile(r"Invalid access token \[code: 9109\]|Authentication error \[code: 10000\]"),
     "Cloudflare rejects the deploy's API token (9109: invalid or revoked; 10000: missing a "
     "permission). Owner step (portfolio/ledger/asks.yaml, cloudflare-token-invalid): no code "
     "change, retry or re-run fixes it"),
]


def deploy_workflows(root: Path = ROOT) -> dict[str, str | None]:
    """{workflow file name: venture or None} for push-to-main deploy workflows."""
    out: dict[str, str | None] = {}
    wfdir = root / ".github" / "workflows"
    files = set(wfdir.glob("priv-*deploy*.yml")) | {wfdir / f for f in EXTRA_DEPLOYS if (wfdir / f).exists()}
    for wf in sorted(files):
        text = wf.read_text(encoding="utf-8")
        on = re.search(r"^on:\s*\n((?:[ \t]+.*\n|\s*\n)*)", text, re.M)
        block = on.group(1) if on else ""
        if not re.search(r"^\s+push:", block, re.M) or not re.search(r"branches:.*\bmain\b", block):
            continue
        m = re.search(r"['\"]?ventures/([a-z0-9][a-z0-9-]*)/", block)
        out[wf.name] = EXTRA_DEPLOYS[wf.name] if wf.name in EXTRA_DEPLOYS else (m.group(1) if m else None)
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


def _get(url: str, timeout: float, opener=urllib.request.urlopen, limit: int | None = None) -> bytes:
    req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json"})
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with opener(req, timeout=timeout) as resp:
        return resp.read(limit) if limit else resp.read()


def fetch_runs(wf: str, n: int = 30, repo: str = REPO, timeout: float = 8,
               opener=urllib.request.urlopen) -> list[dict]:
    return json.loads(_get(API.format(repo=repo, wf=wf, n=n), timeout, opener)).get("workflow_runs", [])


def classify(log: str) -> str:
    """The owner-step cause a failed job's log shows, or "" when none matches."""
    for pattern, meaning in OWNER_CAUSES:
        if pattern.search(log):
            return meaning
    return ""


def fetch_cause(run_id, repo: str = REPO, timeout: float = 10, opener=urllib.request.urlopen) -> str:
    """Classify the failed jobs of one run; "" when unreadable (logs need a token) or unknown."""
    if not run_id or not (os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")):
        return ""
    try:
        jobs = json.loads(_get(JOBS.format(repo=repo, run=run_id), timeout, opener)).get("jobs", [])
        for job in jobs:
            if job.get("conclusion") not in RED:
                continue
            log = _get(LOG.format(repo=repo, job=job["id"]), timeout, opener, limit=8_000_000)
            found = classify(log.decode("utf-8", "replace"))
            if found:
                return found
    except Exception:  # network, proxy, expired log: best effort
        return ""
    return ""


def newest_red(runs: list[dict]):
    """Id of the newest completed red run, or None."""
    for r in runs:
        if r.get("conclusion") in ("cancelled", "skipped", None):
            continue
        return r.get("id") if r["conclusion"] in RED else None
    return None


def health(root: Path = ROOT, fetch=fetch_runs, cause=fetch_cause
           ) -> tuple[list[tuple[str, str | None, str, int, str, str]], list[str]]:
    """([(workflow, venture, conclusion, reds in a row, red since, owner cause or "")], [errors])."""
    def one(item):
        wf, venture = item
        try:
            runs = fetch(wf)
            row = streak(runs)
            why = cause(newest_red(runs)) if row[1] and cause else ""
            return (wf, venture, *row, why), None
        except Exception as exc:  # network, proxy, rate limit: best effort
            return None, f"{wf}: {str(exc)[:100]}"

    rows, errors = [], []
    with ThreadPoolExecutor(max_workers=8) as pool:
        for row, err in pool.map(one, deploy_workflows(root).items()):
            rows.append(row) if row else errors.append(err)
    return rows, errors


def red_ventures(root: Path = ROOT, fetch=fetch_runs, cause=fetch_cause) -> dict[str, tuple[str, int, str, str]]:
    """{venture: (workflow, reds in a row, red since, owner cause or "")} for red deploys; {} if none."""
    rows, _ = health(root, fetch, cause)
    return {v: (wf, n, since, why) for wf, v, _, n, since, why in rows if v and n}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    ap.add_argument("--red", action="store_true", help="print only red deploys")
    args = ap.parse_args(argv)
    rows, errors = health()
    for e in errors:
        print(f"unreadable: {e}", file=sys.stderr)
    if not rows and errors:
        return 3
    red = owner = False
    for wf, venture, concl, n, since, why in rows:
        red = red or bool(n)
        owner = owner or bool(why)
        if args.red and not n:
            continue
        state = f"RED {n} run(s) in a row since {since}" if n else concl
        print(f"{wf:<40} {venture or '(platform)':<22} {state}")
        if why:
            print(f"  cause: {why}")
    if owner:
        print("A red deploy with a cause above waits on the owner: do not open or re-land a code fix "
              "for it; check the ask is in portfolio/ledger/asks.yaml and go on with other work.")
    if red:
        print("A red deploy means nothing merged since it went red is live: fix it before adding "
              "features (`ci_starvation.py --run <id>` first; a starved run is not a failure).")
    return 1 if red else 0


if __name__ == "__main__":
    sys.exit(main())
