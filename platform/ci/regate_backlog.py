#!/usr/bin/env python3
"""Re-fire the required gates on the PRs a gate outage stranded.

Why: from 2026-12-02 every `pull_request_target` run in this repository ended
in `startup_failure` with zero jobs, so the required checks `risk-review`,
`security-scan` and `adversarial-gate` never reported and no PR could merge
(docs/reports/2026-12-05-merges-and-deploys-blocked.md, PR #21621). By
2026-12-05 more than 500 PRs were open behind it. Those gate runs do not come
back on their own when the cause is fixed: a `pull_request_target` workflow
only starts on a PR event (opened, synchronize, reopened, ready_for_review),
so each stranded PR would wait until some run happened to push to it. This
finds them and fires their gates again, a few PRs at a time, oldest first.

    python3 platform/ci/regate_backlog.py status            # is the gate up again?
    python3 platform/ci/regate_backlog.py list [--limit N]  # stranded PRs, oldest first
    python3 platform/ci/regate_backlog.py refire --max 20 [--apply] [--force]

How it fires them, and why not the obvious ways (all tried on PR #21682,
2026-12-05):
- `POST actions/runs/{id}/rerun` answers 403 "This workflow run cannot be
  retried" for a run that failed at startup.
- Draft, then ready, fires `ready_for_review`. That starts Risk review again,
  but not Security gate: since 2026-12-01 it listens only to opened,
  synchronize and reopened.
- Closing and reopening, or pushing an empty commit, just to kick CI is ruled
  out for agents.
- `PUT pulls/{n}/update-branch` (GitHub's "Update branch" button) merges main
  into the PR branch. That is a real update, and it fires `synchronize`, which
  starts both gates. It needs main to have moved past the PR's base: until
  then it answers 422 "There are no new commits on the base branch". Land
  one PR first (any PR opened after the fix gets its gates on open), and then
  every older PR is behind.

`refire` is a dry run unless `--apply`. It refuses while the gate is still
down (the newest gate runs all failed at startup, so the new runs would fail
too, and each update costs a full CI round), unless `--force`. `--max` keeps
a batch small: every update queues the gates and the PR's own CI on the
shared runners, and the deploys and the next PRs need them too.

Only PRs from this repository are touched: a fork PR is never updated, as
CLAUDE.md ("Public repository") says. Drafts are skipped by default: marking
one ready fires the gates itself (`land_pr.py checks --ready`).

Exit codes: 0 done (status: gate up), 1 status: gate down, 2 usage or API
error, 3 refire refused because the gate is down.
"""
from __future__ import annotations

import argparse
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from land_pr import DEFAULT_REPO, ApiError, gh  # noqa: E402

# The workflows behind the required checks (risk-review; security-scan and
# adversarial-gate). Both run on pull_request_target.
GATE_WORKFLOWS = ("priv-risk-review.yml", "priv-security-gate.yml")
EVENT = "pull_request_target"
DOWN = "startup_failure"
WORKERS = 6


def gate_runs(repo, workflow, per_page=20, api=gh):
    """The newest pull_request_target runs of one gate workflow, newest first."""
    got = api(f"repos/{repo}/actions/workflows/{workflow}/runs?event={EVENT}&per_page={per_page}")
    return got.get("workflow_runs", [])


def gate_state(runs):
    """'up', 'down' or 'unknown' from one workflow's newest runs (newest first).

    The newest completed run decides: a startup_failure means the gate is still
    down; any other conclusion means a job started, so it is up. Runs still
    queued or in progress say the run got past startup, so they count as up."""
    for r in runs:
        if r.get("status") != "completed":
            return "up"
        return "down" if r.get("conclusion") == DOWN else "up"
    return "unknown"


def overall_state(repo, api=gh):
    """(state, lines) across the gate workflows; down if any one is down."""
    states, lines = [], []
    for wf in GATE_WORKFLOWS:
        runs = gate_runs(repo, wf, api=api)
        st = gate_state(runs)
        states.append(st)
        newest = runs[0] if runs else {}
        lines.append(f"{wf}: {st} (newest {newest.get('created_at', '-')} "
                     f"{newest.get('conclusion') or newest.get('status') or '-'})")
    state = "down" if "down" in states else "unknown" if "unknown" in states else "up"
    return state, lines


def open_prs(repo, api=gh):
    """Every open PR, oldest first (REST pages of 100; --paginate can stop early)."""
    prs, page = [], 1
    while True:
        batch = api(f"repos/{repo}/pulls?state=open&sort=created&direction=asc"
                    f"&per_page=100&page={page}")
        prs += batch
        if len(batch) < 100:
            return prs
        page += 1


def same_repo(pr, repo):
    head_repo = ((pr.get("head") or {}).get("repo") or {}).get("full_name") or ""
    return head_repo.lower() == repo.lower()


def stranded_runs(repo, sha, api=gh):
    """The stranded gate runs for one head: per gate workflow, its newest
    pull_request_target run on this sha, when that run failed at startup."""
    got = api(f"repos/{repo}/actions/runs?head_sha={sha}&event={EVENT}&per_page=100")
    newest = {}
    for r in got.get("workflow_runs", []):
        wf = (r.get("path") or "").rsplit("/", 1)[-1]
        if wf in GATE_WORKFLOWS and (wf not in newest or r["id"] > newest[wf]["id"]):
            newest[wf] = r
    return [r for r in newest.values()
            if r.get("status") == "completed" and r.get("conclusion") == DOWN]


def candidates(repo, include_drafts=False, limit=None, api=gh, workers=WORKERS):
    """(pr, [runs]) for each stranded PR, oldest first, at most `limit`.

    One runs lookup per PR, WORKERS at a time, in chunks so a small --limit
    stops early: 500 PRs one by one took about 8 minutes."""
    prs = [pr for pr in open_prs(repo, api=api)
           if same_repo(pr, repo) and (include_drafts or not pr.get("draft"))]
    out = []
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for i in range(0, len(prs), workers * 2):
            chunk = prs[i:i + workers * 2]
            found = pool.map(lambda pr: stranded_runs(repo, pr["head"]["sha"], api=api), chunk)
            for pr, runs in zip(chunk, found):
                if runs:
                    out.append((pr, runs))
                    if limit and len(out) >= limit:
                        return out
    return out


def cmd_status(a, api=gh):
    state, lines = overall_state(a.repo, api=api)
    print("\n".join(lines))
    print(f"gate: {state}")
    return 0 if state == "up" else 1


def cmd_list(a, api=gh):
    rows = candidates(a.repo, a.drafts, a.limit, api=api)
    for pr, runs in rows:
        names = ", ".join(sorted((r.get("name") or "?") for r in runs))
        print(f"#{pr['number']}  {pr['created_at'][:10]}  [{names}]  {pr['title'][:80]}")
    print(f"{len(rows)} stranded PR(s)" + (" (limit reached)" if a.limit and len(rows) >= a.limit else ""))
    return 0


NOT_BEHIND = "no new commits on the base branch"


def cmd_refire(a, api=gh):
    state, lines = overall_state(a.repo, api=api)
    print("\n".join(lines))
    if state != "up" and not a.force:
        print(f"gate {state}: not refiring (the new gate runs would fail at startup too). "
              "Fix the cause first, or pass --force --max 1 to test one.")
        return 3
    rows = candidates(a.repo, a.drafts, a.max, api=api)
    done = behind = conflict = 0
    for pr, runs in rows:
        names = ", ".join(sorted((r.get("name") or "?") for r in runs))
        n = pr["number"]
        if not a.apply:
            print(f"would update #{n} from main [{names}]")
            continue
        try:
            api(f"repos/{a.repo}/pulls/{n}/update-branch", "PUT",
                {"expected_head_sha": pr["head"]["sha"]})
        except ApiError as e:
            msg = str(e)
            if NOT_BEHIND in msg:
                behind += 1
                print(f"skip #{n}: not behind main (land one PR first, then refire)")
            else:
                # A merge conflict (422) or a head that moved since the listing:
                # the PR's own owner resolves it with a real push, which fires the gates.
                conflict += 1
                print(f"skip #{n}: {msg[-160:]}")
            continue
        done += 1
        print(f"updated #{n} from main [{names}]")
    tail = (f", {behind} not behind main, {conflict} refused (conflict or moved head)"
            if a.apply else " (dry run; --apply to act)")
    print(f"{len(rows)} PR(s), {done} updated" + tail)
    return 0


def main(argv=None, api=gh):
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--repo", default=DEFAULT_REPO)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("status")
    pl = sub.add_parser("list")
    pl.add_argument("--limit", type=int)
    pl.add_argument("--drafts", action="store_true", help="include draft PRs")
    pr = sub.add_parser("refire")
    pr.add_argument("--max", type=int, default=20, help="PRs per batch (default 20)")
    pr.add_argument("--apply", action="store_true")
    pr.add_argument("--force", action="store_true", help="run even while the gate looks down")
    pr.add_argument("--drafts", action="store_true", help="include draft PRs")
    a = p.parse_args(argv)
    try:
        return {"status": cmd_status, "list": cmd_list, "refire": cmd_refire}[a.cmd](a, api=api)
    except ApiError as e:
        print(f"error: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
