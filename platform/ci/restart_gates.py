#!/usr/bin/env python3
"""Restart the required merge gates on open PRs whose gate runs never started.

Why: from 2026-12-02 22:35 UTC every `pull_request_target` run ("Risk review",
"Security gate") ended `startup_failure` with no jobs, so the required checks
`risk-review`, `security-scan` and `adversarial-gate` never reported and no PR
could merge (PR #21421 names the likely cause, GitHub blocking the event by
default in public repositories; the fix is an owner setting). By 2026-12-03
about 70 open PRs carried such a run on their head.

Once the gates start again, those PRs don't recover by themselves. A
`startup_failure` run cannot be re-run: both `POST .../actions/runs/{id}/rerun`
and `.../rerun-failed-jobs` answer 403 "This workflow run cannot be retried"
(measured 2026-12-03 on run 47064605956). A gate only runs again on a new
event: a push (`synchronize`), a reopen, or `ready_for_review`. This script
sends the last one, the same restart `land_pr.py checks --ready` relies on:
convert the PR to a draft, then mark it ready. No commit is pushed and no PR
is closed.

    python3 platform/ci/restart_gates.py            # gates up? list stuck PRs (no writes)
    python3 platform/ci/restart_gates.py --apply    # restart the stuck ones (refused while down)
    python3 platform/ci/restart_gates.py --apply --max 20   # at most 20 this call

Skipped: draft PRs (marking one ready restarts its gates anyway) and PRs from
forks (CLAUDE.md, "Public repository": never run a fork PR; their gates are
the owner's call).

"Gates up" means the newest `pull_request_target` run of the risk-review
workflow did not end `startup_failure`. While they are down, `--apply` does
nothing: the restarted runs would fail to start too, and each toggle costs two
API calls on the shared token.

Exit codes: 0 nothing stuck (or all restarted), 1 stuck PRs listed and not
restarted (dry run, or --max reached), 2 usage or API error, 3 gates down.
"""
import argparse
import sys

from land_pr import DEFAULT_REPO, ApiError, gh

# Workflow files whose pull_request_target runs report the required checks.
GATES = {
    ".github/workflows/priv-risk-review.yml": "Risk review",
    ".github/workflows/priv-security-gate.yml": "Security gate",
}
PROBE = ".github/workflows/priv-risk-review.yml"


def open_prs(repo, api=gh, per_page=100):
    """Every open PR, paged by hand (`--paginate` can stop after page 1)."""
    out, page = [], 1
    while True:
        batch = api(f"repos/{repo}/pulls?state=open&per_page={per_page}&page={page}")
        out += batch
        if len(batch) < per_page:
            return out
        page += 1


def gates_up(repo, api=gh):
    """(up, detail) from the newest run of the probe workflow on any PR."""
    name = PROBE.rsplit("/", 1)[1]
    runs = api(f"repos/{repo}/actions/workflows/{name}/runs?event=pull_request_target&per_page=5")
    runs = runs.get("workflow_runs", [])
    if not runs:
        return False, "no pull_request_target run of the risk review found"
    newest = max(runs, key=lambda r: r["created_at"])
    state = newest.get("conclusion") or newest.get("status")
    detail = f"newest {GATES[PROBE]} run {newest['id']} at {newest['created_at']}: {state}"
    return state != "startup_failure", detail


def gate_state(repo, sha, api=gh):
    """{workflow path: newest conclusion or status, or None} for one head commit."""
    runs = api(f"repos/{repo}/actions/runs?head_sha={sha}&event=pull_request_target&per_page=50")
    newest = {}
    for run in runs.get("workflow_runs", []):
        path = run.get("path", "").split("@", 1)[0]
        if path in GATES and (path not in newest or run["created_at"] > newest[path]["created_at"]):
            newest[path] = run
    return {p: (newest[p].get("conclusion") or newest[p].get("status")) if p in newest else None
            for p in GATES}


def stuck(state):
    """A gate is stuck when it failed to start or never ran on this head."""
    return [GATES[p] for p, s in state.items() if s in (None, "startup_failure")]


def candidates(repo, prs, api=gh):
    """[(pr, stuck gate names)] for same-repo, non-draft PRs with a stuck gate."""
    out = []
    for pr in prs:
        head_repo = (pr.get("head", {}).get("repo") or {}).get("full_name")
        if pr.get("draft") or head_repo != repo:
            continue
        names = stuck(gate_state(repo, pr["head"]["sha"], api))
        if names:
            out.append((pr, names))
    return out


def restart(repo, number, api=gh):
    api(f"repos/{repo}/pulls/{number}/ccr/convert_to_draft", "POST", {})
    api(f"repos/{repo}/pulls/{number}/ccr/ready_for_review", "POST", {})


def main(argv=None, api=gh, out=sys.stdout):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--repo", default=DEFAULT_REPO)
    ap.add_argument("--apply", action="store_true", help="restart the stuck PRs' gates")
    ap.add_argument("--max", type=int, default=0, help="restart at most this many (0: all)")
    a = ap.parse_args(argv)
    try:
        up, detail = gates_up(a.repo, api)
        print(f"Gates {'UP' if up else 'DOWN'}: {detail}", file=out)
        if not up:
            print("Nothing to restart until the owner allows pull_request_target "
                  "(portfolio/ledger/asks.yaml, allow-pull-request-target).", file=out)
            return 3
        found = candidates(a.repo, open_prs(a.repo, api), api)
        if not found:
            print("No open same-repo, non-draft PR has a stuck gate.", file=out)
            return 0
        print(f"{len(found)} PR(s) with a gate that never started on their head:", file=out)
        done = 0
        for pr, names in found:
            line = f"  #{pr['number']} ({', '.join(names)}) {pr.get('title', '')[:80]}"
            if a.apply and (not a.max or done < a.max):
                restart(a.repo, pr["number"], api)
                done += 1
                line += "  -> restarted"
            print(line, file=out)
        if not a.apply:
            print("Dry run: --apply restarts them (draft, then ready: fires ready_for_review).", file=out)
        return 0 if done == len(found) else 1
    except ApiError as e:
        print(f"error: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
