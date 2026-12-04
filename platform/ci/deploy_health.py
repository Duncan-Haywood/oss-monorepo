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

The site's own deploy (`priv-portfolio-pages.yml`, marisstella.app) is counted too, though its
name lacks "deploy": it went red with the venture deploys on 2026-12-02 and nothing here said so.

A red deploy's cause is read from its newest failed job log where that names a rejected
credential (`cause()`). From 2026-12-02 03:00 UTC every Cloudflare deploy failed with "Invalid
access token [code: 9109]" because CLOUDFLARE_API_TOKEN had expired; the step printed "No
workers.dev subdomain", and five PRs over two days (PR #21275 to PR #21447) added retries for a
transient lookup that was never transient. A rejected token is an owner step: no code change
fixes it, so the cause line says so.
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
# Deploys whose file name lacks "deploy" but which push production on every merge to main.
EXTRA = ("priv-portfolio-pages.yml",)
# (pattern in a failed job's log, cause to print). The first match wins.
CREDENTIAL = (
    (re.compile(r"API Token was expired|Invalid access token \[code: 9109\]|"
                r"Authentication error \[code: 10000\]|\"code\":\s*9109"),
     "CLOUDFLARE_API_TOKEN is rejected by Cloudflare (expired or revoked: code 9109/10000). "
     "Owner step: create a token without an expiry (Workers Scripts, D1, R2 edit; Zone Read, "
     "DNS and Workers Routes edit) and replace the repository secret. Retries and code changes "
     "cannot fix this; do not open a PR for it"),
    # The venture deploys hide the API's answer (`curl | jq ... // empty`): the zone lookup that
    # found marisstella.app on 2026-12-02 02:14 came back empty at 03:25, then the subdomain one.
    # Both empty at once is the token, not the account (verify: GET /user/tokens/verify).
    (re.compile(r"(?s)##\[warning\]Zone \S+ is not reachable with this token.*"
                r"##\[error\]Open Workers & Pages once"),
     "both Cloudflare lookups (zone and workers.dev subdomain) came back empty, which is what a "
     "rejected CLOUDFLARE_API_TOKEN looks like in this deploy (the site deploy's log shows code "
     "9109 when it is). Owner step: replace the token with one without an expiry; retries will "
     "not fix it"),
)


def deploy_workflows(root: Path = ROOT) -> dict[str, str | None]:
    """{workflow file name: venture or None} for push-to-main deploy workflows."""
    out: dict[str, str | None] = {}
    wfdir = root / ".github" / "workflows"
    files = set(wfdir.glob("priv-*deploy*.yml")) | {wfdir / n for n in EXTRA if (wfdir / n).exists()}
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
    """The cause a failed job's log names, or None if it names none we know."""
    for pattern, cause in CREDENTIAL:
        if pattern.search(log):
            return cause
    return None


def _gh_get(path: str, timeout: float = 20) -> bytes:
    """GET an api.github.com path: `gh api` if installed (cloud sessions), else urllib + token."""
    import shutil
    import subprocess
    if shutil.which("gh"):
        out = subprocess.run(["gh", "api", path], capture_output=True, timeout=timeout)
        if out.returncode == 0:
            return out.stdout
    req = urllib.request.Request(f"https://api.github.com/{path}",
                                 headers={"Accept": "application/vnd.github+json"})
    token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def cause(wf: str, repo: str = REPO, get=_gh_get) -> str | None:
    """Why the newest failed run of `wf` on main failed, if its job log names a known cause.

    Best effort: None when the log is unreadable (job logs need a token) or names nothing known."""
    try:
        runs = json.loads(get(f"repos/{repo}/actions/workflows/{wf}/runs?branch=main&status=failure&per_page=1"))
        run = (runs.get("workflow_runs") or [None])[0]
        if not run:
            return None
        jobs = json.loads(get(f"repos/{repo}/actions/runs/{run['id']}/jobs?per_page=50")).get("jobs", [])
        for job in jobs:
            if job.get("conclusion") == "failure":
                found = classify(get(f"repos/{repo}/actions/jobs/{job['id']}/logs").decode("utf-8", "replace"))
                if found:
                    return found
    except Exception:  # network, proxy, no token for logs: best effort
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
        if n:
            why = cause(wf)
            if why:
                print(f"  cause: {why}")
    if red:
        print("A red deploy means nothing merged since it went red is live: fix it before adding "
              "features (`ci_starvation.py --run <id>` first; a starved run is not a failure).")
    return 1 if red else 0


if __name__ == "__main__":
    sys.exit(main())
