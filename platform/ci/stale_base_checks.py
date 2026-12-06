#!/usr/bin/env python3
"""Find open PRs whose only red check failed on a main workflow that has since been fixed.

Why this exists
---------------
On 2026-12-02 PR #21211 made the `adversarial-gate` verdict job in
`priv-security-gate.yml` a sparse checkout of `.github` and `platform/ci`,
but the job's next step installs `platform/security/locks/pyyaml.txt`. The
check is required and runs main's copy of the workflow (`pull_request_target`),
so every PR failed it from about 03:20 UTC and main took no merge after 03:26.
By 09:10, 81 open PRs were red on that check and nothing else (this tool's
first reading).

Fixing the workflow on main (PR #21267) does not turn those 82 green.
`pull_request_target` runs the workflow file from the base branch's commit
*at the time of the event*, and a re-run reuses that event's commit, so
"re-run failed jobs" runs the broken copy again. Each PR needs a new event:
a push to its branch, usually a merge of main. Most of the sessions that
opened them have ended, and land-your-work.md has every later run re-land
them one at a time from its own branch, one PR per stalled PR.

This lists them, in three buckets:

  * **stale**: the check is the only failing check, and it finished before
    the workflow's last change on main (`--fixed-at`, by default the last
    commit to `--workflow` on origin/main). Merging main into the branch
    starts the check on the fixed copy;
  * **current**: the check is the only failing check and it ran on today's
    workflow. A few are real findings. Many at once (`FREEZE_AT` or more)
    means the check itself is broken on main and main is frozen: the fix
    is a workflow PR that an admin merges past the gate;
  * **other**: more checks fail too; merging main alone will not land it.

`--update` asks GitHub to merge main into each stale PR's branch
(`PUT /pulls/{n}/update-branch`, pinned to the head it read, so a branch
that moved since is left alone). That writes to another session's branch,
which a cloud session may not do without the owner's say-so
(land-your-work.md, "push to no other branch"); the owner, or a run they
authorise, runs it. `--max` (default 10) caps one pass so dozens of PRs do
not start CI at once and starve the runners (`ci_starvation.py`).

Exit: 0 listed (or updated), 1 an update failed, 2 GitHub could not be read.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import owner_held_prs as ohp  # noqa: E402

DEFAULT_CHECK = "adversarial-gate"
DEFAULT_WORKFLOW = ".github/workflows/priv-security-gate.yml"
FREEZE_AT = 5        # this many PRs red on only the check, on today's workflow: main is frozen
DEFAULT_MAX = 10
RED = {"failure", "timed_out", "action_required", "startup_failure"}


def parse_time(s: str) -> dt.datetime:
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


def failing(runs: list[dict]) -> set[str]:
    """Names of check runs that are red. A name that ran twice counts by its latest run."""
    latest: dict[str, dict] = {}
    for r in runs:
        name = r.get("name", "")
        prev = latest.get(name)
        if prev is None or (r.get("started_at") or "") > (prev.get("started_at") or ""):
            latest[name] = r
    return {n for n, r in latest.items() if r.get("conclusion") in RED}


def check_finished(runs: list[dict], check: str) -> dt.datetime | None:
    times = [parse_time(r["completed_at"]) for r in runs
             if r.get("name") == check and r.get("completed_at") and r.get("conclusion") in RED]
    return max(times) if times else None


def classify(pr: dict, runs: list[dict], check: str, fixed_at: dt.datetime) -> str | None:
    """'stale', 'current', 'other', or None (not red on the check, or a fork)."""
    if (pr.get("head", {}).get("repo") or {}).get("full_name") != pr["base"]["repo"]["full_name"]:
        return None  # a fork's branch is not ours to touch (CLAUDE.md, "Public repository")
    red = failing(runs)
    if check not in red:
        return None
    if red != {check}:
        return "other"
    finished = check_finished(runs, check)
    return "stale" if finished and finished < fixed_at else "current"


def sort_prs(prs: list[dict], checks_of, check: str, fixed_at: dt.datetime) -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = {"stale": [], "current": [], "other": []}
    for pr in prs:
        runs = checks_of(pr["head"]["sha"])
        bucket = classify(pr, runs, check, fixed_at)
        if bucket:
            out[bucket].append({"number": pr["number"], "sha": pr["head"]["sha"],
                                "title": pr.get("title", ""), "draft": bool(pr.get("draft")),
                                "failing": sorted(failing(runs))})
    return out


def workflow_changed_at(path: str, ref: str = "origin/main", run=subprocess.run) -> dt.datetime | None:
    p = run(["git", "log", "-1", "--format=%cI", ref, "--", path], capture_output=True, text=True)
    out = (p.stdout or "").strip()
    return parse_time(out) if p.returncode == 0 and out else None


def render(buckets: dict[str, list[dict]], check: str, fixed_at: dt.datetime, source: str) -> str:
    lines = [f"Open PRs red on `{check}`; the workflow last changed on main {fixed_at:%Y-%m-%d %H:%M} UTC ({source}).", ""]
    stale, current, other = buckets["stale"], buckets["current"], buckets["other"]
    lines.append(f"stale ({len(stale)}): only `{check}` is red and it ran before that change. "
                 "Merging main into the branch reruns it on the fixed copy; a re-run of the failed job does not "
                 "(pull_request_target re-runs reuse the old base commit). `--update` does the merge.")
    lines += [f"  #{r['number']}{' (draft)' if r['draft'] else ''} {r['title'][:90]}" for r in stale]
    lines.append("")
    lines.append(f"current ({len(current)}): only `{check}` is red, on today's workflow.")
    if len(current) >= FREEZE_AT:
        lines.append(f"  {len(current)} at once: the check itself is probably broken on main, so main is frozen. "
                     "Read one job log; the fix is a workflow PR an admin merges past the gate, then run this again.")
    lines += [f"  #{r['number']}{' (draft)' if r['draft'] else ''} {r['title'][:90]}" for r in current]
    lines.append("")
    lines.append(f"other ({len(other)}): more checks are red; merging main alone will not land these.")
    lines += [f"  #{r['number']} red: {', '.join(r['failing'])}" for r in other]
    return "\n".join(lines) + "\n"


def put(path: str, body: dict) -> tuple[int, dict]:
    headers = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28",
               "Content-Type": "application/json"}
    token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(f"{ohp.API}{path}", data=json.dumps(body).encode(), headers=headers, method="PUT")
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.load(e)
        except Exception:
            return e.code, {}


def update(rows: list[dict], repo: str, limit: int, put_=put) -> list[tuple[int, str]]:
    """Merge main into each branch, pinned to the head read. 202 queued; 422 moved or conflicted."""
    out = []
    for r in rows[:limit]:
        code, body = put_(f"/repos/{repo}/pulls/{r['number']}/update-branch", {"expected_head_sha": r["sha"]})
        if code == 202:
            out.append((r["number"], "main merged in; the check reruns on the fixed workflow"))
        elif code == 422:
            out.append((r["number"], f"not updated: {body.get('message', 'head moved or merge conflict')}; re-land it"))
        else:
            out.append((r["number"], f"failed: HTTP {code} {body.get('message', '')}".rstrip()))
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", default=DEFAULT_CHECK, help=f"check run name (default {DEFAULT_CHECK})")
    ap.add_argument("--workflow", default=DEFAULT_WORKFLOW, help="workflow file whose last change on main is the fix")
    ap.add_argument("--fixed-at", help="ISO time the fix reached main (default: the workflow's last commit on origin/main)")
    ap.add_argument("--update", action="store_true", help="merge main into each stale PR's branch (owner-authorised runs only)")
    ap.add_argument("--max", type=int, default=DEFAULT_MAX, help=f"PRs to update in one pass (default {DEFAULT_MAX})")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)

    if args.fixed_at:
        fixed_at, source = parse_time(args.fixed_at), "--fixed-at"
    else:
        fixed_at, source = workflow_changed_at(args.workflow), f"last commit to {args.workflow}"
        if fixed_at is None:
            print(f"stale_base_checks: no commit to {args.workflow} on origin/main; pass --fixed-at", file=sys.stderr)
            return 2
    repo = ohp.REPO
    try:
        prs = ohp.pages(f"/repos/{repo}/pulls?state=open")
        buckets = sort_prs(prs, lambda sha: ohp.get(
            f"/repos/{repo}/commits/{sha}/check-runs?per_page=100").get("check_runs", []), args.check, fixed_at)
    except Exception as e:  # network, proxy, rate limit
        print(f"stale_base_checks: could not read GitHub ({e}); {ohp.unreadable_hint(e)}", file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps(buckets, indent=2))
    else:
        print(render(buckets, args.check, fixed_at, source), end="")
    if not args.update:
        return 0
    results = update(buckets["stale"], repo, args.max)
    for n, what in results:
        print(f"#{n}: {what}")
    left = len(buckets["stale"]) - len(results)
    if left > 0:
        print(f"{left} more stale; run again once these PRs' CI has started (--max {args.max} per pass).")
    return 1 if any(w.startswith("failed") for _, w in results) else 0


if __name__ == "__main__":
    sys.exit(main())
