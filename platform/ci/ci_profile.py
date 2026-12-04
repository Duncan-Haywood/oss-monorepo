#!/usr/bin/env python3
"""Where does this repository's CI time go?

    python3 platform/ci/ci_profile.py                    # last 300 completed runs
    python3 platform/ci/ci_profile.py --runs 1000 --top 25
    python3 platform/ci/ci_profile.py --steps 20         # heaviest single steps, any workflow
    python3 platform/ci/ci_profile.py --save runs.json   # keep the raw payload
    python3 platform/ci/ci_profile.py --from-json runs.json --json
    python3 platform/ci/ci_profile.py --all              # owner-tier priv-* rows in the table too
    python3 platform/ci/ci_profile.py --fresh            # read the API even if a reading is cached

The repository runs 500+ workflows on 100-150 merges a day. It is public, so
standard runners cost nothing, but the account's concurrent-job ceiling is
real (CLAUDE.md "Reading CI", `ci_starvation.py`). A minute one job spends
cloning history it never reads is a minute every queued job waits. This tool
reads recent runs' job and step timings and reports:

  * **job-minutes per workflow**, the share of the runner pool it takes;
  * **overhead share**: time in `actions/checkout`, `setup-*`, and the
    runner's own set-up/tear-down, against the steps that do the work;
  * **queue time**: job created to job started, which is the cost the
    ceiling imposes on everyone;
  * **heaviest steps**, so a slow step is named, not just its workflow.

It does not decide anything. A large number names where to look; read the
workflow before changing it (a full-history checkout can be load-bearing:
`page-integrity-ci.yml` reads historical blobs). The first reading and what
was changed because of it: `docs/history/ci-perf-2026-10-21.md`.

The table lists the workflows an agent may change. `priv-*.yml` workflows
are the owner tier (`.github/CODEOWNERS`, docs/security/agent-hardening.md):
they get one summary line, and `--all` puts them back in the table. Perf runs
read the pool to pick a target, and from 2026-11-25 to 2026-12-01 at least
six run records said the top of the table was priv-* rows (CI policy,
Conflict markers, Security gate) they could not take, after a 2-4 minute read.

A reading is cached for an hour (CACHE_TTL) under ~/.cache/ci_profile, keyed
by repo and run count, so `--top 40` then `--steps 25` reads the API once:
a perf run on 2026-12-01 read 600 runs three times, spent the session's hourly
REST quota and could not open its PR for ~24 minutes. `--fresh` skips it.

API route: `GH_TOKEN`/`GITHUB_TOKEN` if set, else unauthenticated HTTPS (a
cloud session's proxy authenticates it; elsewhere expect 60 requests an hour,
enough for ~50 runs). One request per 100 runs listed, plus one per run.
"""
from __future__ import annotations

import argparse
import http.client
import json
import os
import statistics
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from collections import defaultdict
import re
import time
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github" / "workflows"
CACHE_TTL = 3600
API_ROOT = "https://api.github.com/"
# Server errors worth another try (with 1 s then 2 s back-off) before a read fails.
RETRY_STATUSES = frozenset({500, 502, 503, 504})
# A reading that loses more than this share of its runs fails instead of
# printing a table built on what was left.
MAX_UNREADABLE_SHARE = 0.05
DEFAULT_REPO = "duncan-haywood/oss-monorepo"

CHECKOUT = "checkout"
SETUP = "setup"
WORK = "work"

# Step names GitHub writes for the runner's own bookkeeping, and the setup
# actions whose time is install, not the job's purpose.
RUNNER_STEPS = ("Set up job", "Complete job")
SETUP_ACTIONS = ("actions/setup-", "actions/cache")


def parse_time(value):
    if not value:
        return None
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def span(start, end):
    """Seconds between two API timestamps, or None if either is missing.

    A skipped job can report completed_at before started_at; that is not
    negative work, so it counts as zero.
    """
    a, b = parse_time(start), parse_time(end)
    if a is None or b is None:
        return None
    return max(0.0, (b - a).total_seconds())


def step_kind(name):
    if "actions/checkout" in name and not name.startswith("Post "):
        return CHECKOUT
    if name in RUNNER_STEPS or name.startswith("Post ") or any(a in name for a in SETUP_ACTIONS):
        return SETUP
    return WORK


def job_profile(job):
    """One job's time, split by step kind. None for a job that never ran."""
    if not job.get("runner_id") or job.get("conclusion") == "skipped":
        return None
    total = span(job.get("started_at"), job.get("completed_at"))
    if total is None:
        return None
    kinds = {CHECKOUT: 0.0, SETUP: 0.0, WORK: 0.0}
    steps = []
    for step in job.get("steps") or []:
        seconds = span(step.get("started_at"), step.get("completed_at")) or 0.0
        kind = step_kind(step.get("name", ""))
        kinds[kind] += seconds
        if kind == WORK:
            steps.append((step.get("name", ""), seconds))
    return {
        "workflow": job.get("workflow_name") or "?",
        "job": job.get("name") or "?",
        "seconds": total,
        "queue": span(job.get("created_at"), job.get("started_at")) or 0.0,
        "kinds": kinds,
        "work_steps": steps,
    }


def owner_tier_names(workflows=WORKFLOWS):
    """Display names of the owner-tier workflows (`priv-*.yml`), as job payloads name them.

    A workflow with no top-level `name:` is named by its path in the API.
    """
    names = set()
    for wf in sorted(Path(workflows).glob("priv-*.y*ml")):
        m = re.search(r"^name:\s*['\"]?(.+?)['\"]?\s*$", wf.read_text(encoding="utf-8"), re.M)
        names.add(m.group(1) if m else f".github/workflows/{wf.name}")
    return frozenset(names)


def split_owner_tier(rows, owner):
    """(rows an agent may change, owner-tier rows), each in its original order."""
    return ([r for r in rows if r["workflow"] not in owner],
            [r for r in rows if r["workflow"] in owner])


def owner_line(owner_rows, pool_minutes):
    if not owner_rows:
        return ""
    minutes = sum(r["job_minutes"] for r in owner_rows)
    share = round(100 * minutes / pool_minutes) if pool_minutes else 0
    top = ", ".join(f"{r['workflow']} ({r['job_minutes']}m)" for r in owner_rows[:3])
    return (f"Owner tier, not listed: {len(owner_rows)} priv-* workflows, {round(minutes, 1)} "
            f"job-minutes ({share}% of the pool), heaviest {top}. They change only through the "
            f"control-plane tier of the gates; --all lists them.")


def percentile(values, q):
    if not values:
        return 0.0
    ordered = sorted(values)
    index = min(len(ordered) - 1, max(0, round(q * (len(ordered) - 1))))
    return ordered[index]


def summarise(jobs):
    """Aggregate job profiles per workflow, heaviest first."""
    by_workflow = defaultdict(list)
    for job in jobs:
        profile = job_profile(job)
        if profile:
            by_workflow[profile["workflow"]].append(profile)

    rows = []
    for workflow, profiles in by_workflow.items():
        total = sum(p["seconds"] for p in profiles)
        checkout = sum(p["kinds"][CHECKOUT] for p in profiles)
        setup = sum(p["kinds"][SETUP] for p in profiles)
        step_totals = defaultdict(float)
        for p in profiles:
            for name, seconds in p["work_steps"]:
                step_totals[name] += seconds
        heaviest = sorted(step_totals.items(), key=lambda kv: -kv[1])[:3]
        rows.append({
            "workflow": workflow,
            "jobs": len(profiles),
            "job_minutes": round(total / 60, 1),
            "median_job_seconds": round(statistics.median(p["seconds"] for p in profiles)),
            "checkout_share": round(checkout / total, 2) if total else 0.0,
            "setup_share": round(setup / total, 2) if total else 0.0,
            "median_checkout_seconds": round(
                statistics.median(p["kinds"][CHECKOUT] for p in profiles)),
            "queue_p50_seconds": round(percentile([p["queue"] for p in profiles], 0.5)),
            "queue_p90_seconds": round(percentile([p["queue"] for p in profiles], 0.9)),
            "heaviest_steps": [
                {"name": name, "minutes": round(seconds / 60, 1)} for name, seconds in heaviest
            ],
        })
    rows.sort(key=lambda r: -r["job_minutes"])
    return rows


def step_table(jobs, limit):
    """Heaviest work steps across all workflows: (workflow, job, step, runs, minutes, median s)."""
    acc = defaultdict(list)
    for job in jobs:
        profile = job_profile(job)
        if not profile:
            continue
        for name, seconds in profile["work_steps"]:
            acc[(profile["workflow"], profile["job"], name)].append(seconds)
    rows = [
        {"workflow": w, "job": j, "step": n, "runs": len(v),
         "minutes": round(sum(v) / 60, 1), "median_seconds": round(statistics.median(v))}
        for (w, j, n), v in acc.items()
    ]
    rows.sort(key=lambda r: -r["minutes"])
    return rows[:limit]


def render_steps(rows):
    lines = [f"{'workflow':28} {'job':22} {'runs':>5} {'min':>7} {'med s':>6}  step"]
    for r in rows:
        lines.append(f"{r['workflow'][:28]:28} {r['job'][:22]:22} {r['runs']:>5} "
                     f"{r['minutes']:>7} {r['median_seconds']:>6}  {r['step'][:60]}")
    return "\n".join(lines)


def totals(rows):
    minutes = sum(r["job_minutes"] for r in rows)
    checkout = sum(r["job_minutes"] * r["checkout_share"] for r in rows)
    setup = sum(r["job_minutes"] * r["setup_share"] for r in rows)
    return {
        "workflows": len(rows),
        "jobs": sum(r["jobs"] for r in rows),
        "job_minutes": round(minutes, 1),
        "checkout_minutes": round(checkout, 1),
        "setup_minutes": round(setup, 1),
    }


def render(rows, top, window, owner_rows=()):
    t = totals([*rows, *owner_rows])
    lines = [
        f"{t['jobs']} jobs in {t['workflows']} workflows, {window}: "
        f"{t['job_minutes']} job-minutes, of which checkout {t['checkout_minutes']} "
        f"and setup/teardown {t['setup_minutes']}.",
        "",
        f"{'workflow':40} {'jobs':>5} {'min':>7} {'med s':>6} {'chk%':>5} "
        f"{'set%':>5} {'q50':>5} {'q90':>5}  heaviest step",
    ]
    for r in rows[:top]:
        step = r["heaviest_steps"][0] if r["heaviest_steps"] else {"name": "-", "minutes": 0}
        lines.append(
            f"{r['workflow'][:40]:40} {r['jobs']:>5} {r['job_minutes']:>7} "
            f"{r['median_job_seconds']:>6} {round(100 * r['checkout_share']):>5} "
            f"{round(100 * r['setup_share']):>5} {r['queue_p50_seconds']:>5} "
            f"{r['queue_p90_seconds']:>5}  {step['name'][:50]} ({step['minutes']}m)"
        )
    heavy_overhead = [
        r for r in rows
        if r["median_job_seconds"] >= 60 and r["checkout_share"] + r["setup_share"] >= 0.5
    ]
    if heavy_overhead:
        lines += ["", "Spends half or more of a minute-plus job before its first real step:"]
        for r in heavy_overhead:
            lines.append(
                f"  {r['workflow']}: median job {r['median_job_seconds']}s, "
                f"checkout median {r['median_checkout_seconds']}s"
            )
    if owner_rows:
        lines += ["", owner_line(owner_rows, t["job_minutes"])]
    return "\n".join(lines)


def http_api(token=None, opener=urllib.request.urlopen, sleep=time.sleep):
    def call(path):
        headers = {
            "Accept": "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "ci-profile",
        }
        if token:
            headers["Authorization"] = f"Bearer {token}"
        url = API_ROOT + path.lstrip("/")
        # A truncated body (IncompleteRead) through the proxy killed a 600-run
        # reading after minutes; retry the transient cases, not 4xx errors.
        # A 5xx is transient too: on 2026-12-04 one run's jobs URL answered 502
        # inside every parallel read while the same URL read alone gave 200.
        for attempt in range(3):
            try:
                with opener(urllib.request.Request(url, headers=headers), timeout=60) as response:
                    return json.loads(response.read().decode("utf-8"))
            except urllib.error.HTTPError as exc:
                if exc.code in RETRY_STATUSES and attempt < 2:
                    sleep(2 ** attempt)
                    continue
                raise RuntimeError(f"GET {url} failed: HTTP {exc.code}") from exc
            except urllib.error.URLError as exc:
                raise RuntimeError(f"GET {url} failed: {exc.reason}") from exc
            except (http.client.IncompleteRead, ConnectionError, TimeoutError):
                if attempt == 2:
                    raise RuntimeError(f"GET {url} failed: truncated or reset three times")
    return call


def fetch(api, repo, runs):
    """The jobs of the `runs` most recent completed runs, newest first."""
    listed = []
    page = 1
    while len(listed) < runs:
        payload = api(f"repos/{repo}/actions/runs?status=completed&per_page=100&page={page}")
        batch = payload.get("workflow_runs") or []
        if not batch:
            break
        listed += batch
        page += 1
    listed = listed[:runs]
    # One request per run: 600 runs read serially took minutes with no output
    # (doc_friction 2026-10-31), so fetch in parallel and report progress on stderr.
    done = [0]

    unreadable = []

    def run_jobs(run):
        # One run's jobs that still fail after http_api's retries cost the
        # whole reading until 2026-12-04 (three 600-run reads in a row died on
        # the same 502). Leave that run out and say so, unless so many fail
        # that the table would mislead.
        try:
            found = api(f"repos/{repo}/actions/runs/{run['id']}/jobs?per_page=100").get("jobs") or []
        except RuntimeError as exc:
            unreadable.append((run["id"], str(exc)))
            found = []
        done[0] += 1
        if done[0] % 50 == 0:
            print(f"ci_profile: read jobs of {done[0]}/{len(listed)} runs", file=sys.stderr)
        return found

    with ThreadPoolExecutor(max_workers=8) as pool:
        jobs = [job for found in pool.map(run_jobs, listed) for job in found]
    if unreadable:
        if len(unreadable) > max(1, len(listed) * MAX_UNREADABLE_SHARE):
            raise RuntimeError(f"{len(unreadable)} of {len(listed)} runs' jobs unreadable; "
                               f"first: {unreadable[0][1]}")
        for run_id, reason in unreadable:
            print(f"ci_profile: left out run {run_id}: {reason}", file=sys.stderr)
    window = ""
    if listed:
        window = f"{listed[-1]['created_at']} to {listed[0]['created_at']} ({len(listed)} runs"
        window += f", {len(unreadable)} unreadable and left out)" if unreadable else ")"
    return {"window": window, "jobs": jobs}


def cache_path(repo, runs, cache_dir=None):
    base = Path(cache_dir or os.environ.get("CI_PROFILE_CACHE")
                or Path(os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache") / "ci_profile")
    return base / f"{re.sub(r'[^A-Za-z0-9_.-]+', '_', repo)}-{runs}.json"


def read_cache(path, now=None):
    """The cached payload and its age in seconds, or (None, None) when missing, stale or unreadable."""
    try:
        age = (now if now is not None else time.time()) - path.stat().st_mtime
        if age > CACHE_TTL:
            return None, None
        return json.loads(path.read_text(encoding="utf-8")), age
    except (OSError, json.JSONDecodeError):
        return None, None


def write_cache(path, payload):
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(payload), encoding="utf-8")
    except OSError:
        pass  # a cache that cannot be written only costs the next call a fresh read


def main(argv=None, api=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--repo", default=os.environ.get("GITHUB_REPOSITORY") or DEFAULT_REPO)
    parser.add_argument("--runs", type=int, default=300, help="recent completed runs to read")
    parser.add_argument("--top", type=int, default=20, help="workflows to list")
    parser.add_argument("--steps", type=int, metavar="N",
                        help="list the N heaviest single steps across workflows instead")
    parser.add_argument("--json", action="store_true", help="machine-readable rows")
    parser.add_argument("--save", metavar="PATH", help="also write the raw jobs payload here")
    parser.add_argument("--from-json", dest="from_json", metavar="PATH",
                        help="profile a payload saved with --save instead of calling the API")
    parser.add_argument("--all", action="store_true",
                        help="list owner-tier priv-* workflows in the table too")
    parser.add_argument("--fresh", action="store_true",
                        help=f"read the API even when a reading under {CACHE_TTL // 60} min old is cached")
    args = parser.parse_args(argv)

    try:
        if args.from_json:
            with open(args.from_json, encoding="utf-8") as handle:
                payload = json.load(handle)
        else:
            cached = cache_path(args.repo, args.runs)
            payload, age = (None, None) if args.fresh else read_cache(cached)
            if payload is not None:
                print(f"ci_profile: reusing the reading cached {round(age / 60)} min ago ({cached}); "
                      f"--fresh reads the API again", file=sys.stderr)
            else:
                token = os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN")
                payload = fetch(api or http_api(token), args.repo, args.runs)
                write_cache(cached, payload)
            if args.save:
                with open(args.save, "w", encoding="utf-8") as handle:
                    json.dump(payload, handle)
    except (RuntimeError, OSError, json.JSONDecodeError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2

    owner = frozenset() if args.all else owner_tier_names()
    jobs = payload.get("jobs") or []
    if args.steps:
        steps = step_table([j for j in jobs if (j.get("workflow_name") or "?") not in owner], args.steps)
        print(json.dumps(steps, indent=2) if args.json else render_steps(steps))
        return 0
    rows, owner_rows = split_owner_tier(summarise(jobs), owner)
    if args.json:
        print(json.dumps({"window": payload.get("window"), "totals": totals([*rows, *owner_rows]),
                          "rows": rows, "owner_tier": owner_rows}, indent=2))
    else:
        print(render(rows, args.top, payload.get("window") or "saved payload", owner_rows))
    return 0


if __name__ == "__main__":
    sys.exit(main())
