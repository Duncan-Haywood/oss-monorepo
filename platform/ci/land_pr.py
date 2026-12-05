#!/usr/bin/env python3
"""Open, check and merge this branch's pull request through `gh api` (REST).

Why: in cloud sessions `gh auth status` fails and `gh pr ...` (GraphQL) is
refused, but `gh api` REST calls work, and the GitHub MCP tools the docs used
to name are often not offered at all. 25 sessions on 2026-11-30 alone reported
hunting for `create_pull_request` before finding `gh api` (friction_rank.py,
cluster 1). This wraps the four calls every run makes, so the finish line is
one command per step:

    python3 platform/ci/land_pr.py open --title "..." --body-file body.md [--ready]
    (open first regenerates and pushes portfolio/monetization/{transition,verticals}.json
    when the branch changes a VENTURE.yaml; --no-regen skips that.)
    python3 platform/ci/land_pr.py body  [N] --body-file body.md   # update the body
    (--body "text" works in place of --body-file; --draft is the default and
    may be written out: two sessions on 2026-11-30 guessed both flags.)
    python3 platform/ci/land_pr.py checks [N] [--ready] [--wait 900]  # check runs on the head
    python3 platform/ci/land_pr.py merge [N] [--allow-red NAME]    # ready + squash-merge
    (merge refuses a head whose latest run of any check is red, required or
    not; --allow-red NAME, repeatable, merges past that one check: say why in
    the run record. A required check, per .github/rulesets/main.json, with no
    run yet is pending, never green, in both commands; when its gate workflow
    ended startup_failure on the head, both say so and exit 1.)

Mark the PR ready when the work is pushed, not at the merge: `checks --ready
--wait 1800`. Readying fires `ready_for_review`, which restarts the required
checks (risk-review, security-scan, adversarial-gate) on the same head. Done
before the wait, the restart cancels the run still queued (both gates use
`cancel-in-progress`) and costs nothing; done by `merge` after the checks
went green, it starts a second full round and the merge waits for it. On
2026-12-01 that second round took PR #20877 from green at +73 min to merged
at +135 min (docs/reports/2026-12-01-venture-fast-lane.md).

N defaults to the open PR whose head is the current branch. `open` first looks
for that PR and returns it instead of creating a duplicate (a create that
errored can still have made the PR). The repository comes from `origin`'s URL;
pass `--repo owner/name` for another (e.g. private-monorepo).

Exit codes: 0 done (checks: all finished green), 1 failed (checks: a red
check run), 2 usage or API error, 3 checks still pending after --wait.
"""
import argparse
import json
import os
import re
import subprocess
import sys
import time

DEFAULT_REPO = "Duncan-Haywood/oss-monorepo"
RED = {"failure", "timed_out", "cancelled", "action_required", "startup_failure", "stale"}


# The checks the `main` rulesets require. Missing ones are not green: from 2026-12-02 22:35 UTC
# every pull_request_target run ended `startup_failure` with no jobs, so `risk-review`,
# `security-scan` and `adversarial-gate` never reported. `checks` still printed "green: 20 check
# run(s)" (PR #21641, 2026-12-05), and runs learned of it from the merge API's bare 405.
RULESET = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".github", "rulesets", "main.json")


def required_checks(repo, path=RULESET):
    """Required check names from the ruleset file, for this repository only (another repo's,
    e.g. private-monorepo's, are not in this tree)."""
    if repo != DEFAULT_REPO:
        return ()
    try:
        with open(path, encoding="utf-8") as f:
            rules = json.load(f).get("rules", [])
    except (OSError, ValueError, AttributeError):
        return ()
    return tuple(c["context"] for r in rules if r.get("type") == "required_status_checks"
                 for c in r.get("parameters", {}).get("required_status_checks", []) if c.get("context"))


def missing_required(runs, required):
    names = {r.get("name") for r in runs}
    return sorted(set(required) - names)


def gate_startup_failures(repo, sha, api):
    """(lines, broken): why required gates are missing, when their workflows failed to start.
    Gates run on pull_request_target; the newest run of each workflow on this head counts.
    A startup_failure run cannot be re-run (the API answers 403 "cannot be retried")."""
    got = api(f"repos/{repo}/actions/runs?event=pull_request_target&head_sha={sha}&per_page=50")
    newest = {}
    for r in got.get("workflow_runs", []):
        key = r.get("path") or r.get("name")
        if key not in newest or (r.get("id") or 0) > (newest[key].get("id") or 0):
            newest[key] = r
    failed = [r for r in newest.values() if r.get("conclusion") == "startup_failure"]
    if not failed:
        return [], False
    lines = [f"GATE DID NOT START  {r.get('name')} ({r.get('path') or '?'}) ended startup_failure, "
             f"no jobs  {r.get('html_url') or ''}" for r in sorted(failed, key=lambda r: r.get("name") or "")]
    try:
        recent = api(f"repos/{repo}/actions/runs?event=pull_request_target&per_page=30").get("workflow_runs", [])
    except ApiError:
        recent = []
    bad = [r for r in recent if r.get("conclusion") == "startup_failure"]
    if recent and len(bad) == len(recent):
        branches = len({r.get("head_branch") for r in bad})
        lines.append(f"repo-wide: all {len(recent)} recent pull_request_target runs ({branches} branches) "
                     "ended startup_failure, so the cause is a repository or Actions setting, not this "
                     "PR. Only the owner can change it; check `decision_queue.py` and open PRs before "
                     "notifying them again.")
    lines.append("Waiting will not help, and the merge API refuses (405) while a required check is "
                 "missing. A startup_failure run cannot be re-run; once gates start again, a new push "
                 "(merge origin/main in) fires them on this PR.")
    return lines, True


class ApiError(RuntimeError):
    pass


def gh(path, method="GET", fields=None, runner=subprocess.run):
    """One `gh api` REST call; JSON in (stdin), JSON out. Raises ApiError."""
    cmd = ["gh", "api", "-X", method, path]
    stdin = None
    if fields is not None:
        cmd += ["--input", "-"]
        stdin = json.dumps(fields)
    proc = runner(cmd, input=stdin, capture_output=True, text=True)
    if proc.returncode != 0:
        msg = (proc.stderr or proc.stdout).strip()[:500]
        if "rate limit" in msg.lower():
            msg += rate_limit_hint(runner)
        raise ApiError(f"gh api {method} {path}: {msg}")
    out = (proc.stdout or "").strip()
    return json.loads(out) if out else {}


WAIT_CMD = ("python3 platform/ci/wait_for.py --timeout {secs} --until "
            "'test $(gh api rate_limit --jq .resources.core.remaining) -gt 100'")


def rate_limit_hint(runner=subprocess.run, pushed=True):
    """Every session shares one token's hourly REST budget; a raw 403 tells a run
    nothing (13 friction reports, 2026-11-30 to 12-01). Say when it resets and
    how to wait. `rate_limit` itself costs nothing against the limit. `pushed`
    is False for the read-only listers (stalled_prs.py, owner_held_prs.py)."""
    safe = "Your branch is pushed, so nothing is lost: " if pushed else ""
    proc = runner(["gh", "api", "rate_limit", "--jq", ".resources.core"],
                  input=None, capture_output=True, text=True)
    try:
        core = json.loads(proc.stdout)
        reset, remaining = int(core["reset"]), int(core["remaining"])
    except (ValueError, TypeError, KeyError):
        return ("\nThe shared GitHub token's hourly REST budget is spent; it resets within the hour. "
                + ("Your branch is pushed: " if pushed else "") + "rerun this command after the reset.")
    if remaining > 100:
        # 2026-12-01 (#21055): a 403 "rate limit exceeded for user ID" came back while rate_limit
        # read 15000 left, and 9 s apart it read 0 then 15000: the reading need not describe the
        # bucket that refused (a secondary limit, or another token behind the proxy), so waiting on
        # it passes at once. Retry the command itself after a fixed wait instead.
        return (f"\nGitHub refused with a rate limit, yet rate_limit reads {remaining} left, so that reading "
                "does not describe the limit hit (a secondary limit, or another token): waiting on it "
                "returns at once. Wait about 5 minutes (in the background: python3 platform/ci/wait_for.py "
                f"--timeout 360 --until 'test $(date +%s) -ge {int(time.time()) + 300}') and rerun this command.")
    secs = max(0, reset - int(time.time())) + 60
    at = time.strftime("%H:%M UTC", time.gmtime(reset))
    return (f"\nThe shared GitHub token's hourly REST budget is spent ({remaining} left); it resets at {at} "
            f"(in {secs // 60} min). {safe}wait (run it in the background) with\n  "
            + WAIT_CMD.format(secs=secs) + "\nthen rerun this command.")


def git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True).stdout.strip()


def repo_from_url(url):
    m = re.search(r"github\.com[/:]([^/]+)/([^/]+?)(?:\.git)?/?$", url or "")
    return f"{m.group(1)}/{m.group(2)}" if m else None


def find_pr(repo, branch, api=gh):
    owner = repo.split("/")[0]
    prs = api(f"repos/{repo}/pulls?head={owner}:{branch}&state=open&per_page=10")
    return prs[0] if prs else None


def resolve(repo, number, api=gh):
    if number:
        return api(f"repos/{repo}/pulls/{number}")
    branch = git("branch", "--show-current")
    pr = find_pr(repo, branch, api)
    if not pr:
        raise ApiError(f"no open PR with head {branch!r} in {repo}; run `open` first")
    return pr


def latest_runs(runs):
    """The newest run of each check name. Marking a draft ready reruns the gates in a new check
    suite, and the old suite's run of the same name ends `cancelled`; counting it stopped
    `checks --ready --wait` at once with RED risk-review while the rerun sat queued (#21055,
    2026-12-01). Run ids grow with time, so the highest id per name is the live one."""
    best = {}
    for r in runs:
        name = r.get("name")
        if name not in best or (r.get("id") or 0) > (best[name].get("id") or 0):
            best[name] = r
    return list(best.values())


def summarize_checks(runs, required=()):
    """(state, lines): state is 'red', 'pending' or 'green'. A required check with no run yet
    is pending, never green."""
    runs = latest_runs(runs)
    missing = missing_required(runs, required)
    lines, red, pending = [], [], []
    for r in runs:
        if r.get("status") != "completed":
            pending.append(r["name"])
        elif r.get("conclusion") in RED:
            red.append(r["name"])
            lines.append(f"RED     {r['name']}  {r.get('details_url') or ''}")
    if pending:
        lines.append(f"pending {len(pending)}: " + ", ".join(sorted(pending)[:12]))
    if missing:
        lines.append(f"missing {len(missing)} required (no check run yet): " + ", ".join(missing))
    # No check runs yet (just pushed) is not green: CI has not started.
    state = "red" if red else "pending" if pending or missing or not runs else "green"
    lines.append(f"{state}: {len(runs)} check run(s), {len(red)} red, {len(pending)} pending"
                 + (f", {len(missing)} required missing" if missing else ""))
    return state, lines


def check_runs(repo, sha, api=gh):
    runs, page = [], 1
    while True:
        got = api(f"repos/{repo}/commits/{sha}/check-runs?per_page=100&page={page}")
        batch = got.get("check_runs", [])
        runs += batch
        if len(batch) < 100:
            return runs
        page += 1


def read_body(path, text=None):
    if text is not None:
        return text
    if not path:
        return None
    with open(path, encoding="utf-8") as fh:
        return fh.read()


# Generated indexes a VENTURE.yaml change makes stale. `portfolio-validate`
# fails a PR that adds or edits a venture without them; every such PR then took
# a red run, a local --write, a commit and a second CI round (PR 20872 and PR
# 20910, 2026-11-30). Owner, 2026-12-01: regenerate them automatically.
INDEX_SCRIPTS = ("portfolio/monetization/transition.py", "portfolio/monetization/verticals.py")
INDEX_FILES = ("portfolio/monetization/transition.json", "portfolio/monetization/verticals.json")
VENTURE_YAML = re.compile(r"^ventures/[^/]+/VENTURE\.yaml$")


def regen_indexes(run=subprocess.run, git=None):
    """Rewrite the monetization indexes when the branch touches a VENTURE.yaml.

    Commits and pushes only those two files, so the PR's first CI run sees them.
    Returns the files it committed ([] when nothing was stale or nothing applies).
    """
    git = git or globals()["git"]
    changed = git("diff", "--name-only", "origin/main...HEAD").splitlines()
    if not any(VENTURE_YAML.match(f) for f in changed):
        return []
    for script in INDEX_SCRIPTS:
        r = run([sys.executable, script, "--write"], capture_output=True, text=True)
        if r.returncode != 0:
            print(f"land_pr: {script} --write failed; run it by hand:\n{r.stderr}", file=sys.stderr)
            return []
    # git() strips its output, which eats the first line's leading space (" M path"), so a fixed
    # [3:] slice cut the path's first letter ("ortfolio/...", 2026-12-01). Split on the status instead.
    stale = [ln.split(maxsplit=1)[1] for ln in git("status", "--porcelain", "--", *INDEX_FILES).splitlines() if ln.strip()]
    if not stale:
        return []
    run(["git", "add", "--", *stale], check=True)
    run(["git", "commit", "-q", "-m", "Regenerate the monetization indexes for the changed VENTURE.yaml",
         "--", *stale], check=True)
    pushed = run(["git", "push", "-q", "origin", "HEAD"], capture_output=True, text=True)
    if pushed.returncode != 0:
        print(f"land_pr: regenerated {', '.join(stale)} and committed them, but the push failed; "
              f"push by hand:\n{pushed.stderr}", file=sys.stderr)
    else:
        print(f"regenerated and pushed: {', '.join(stale)}")
    return stale


def cmd_open(a, api=gh, regen=regen_indexes):
    if not getattr(a, "no_regen", False):
        regen()
    branch = git("branch", "--show-current")
    pr = find_pr(a.repo, branch, api)
    if pr:
        print(f"exists: #{pr['number']} {pr['html_url']}")
    else:
        pr = api(f"repos/{a.repo}/pulls", "POST", {
            "title": a.title, "head": branch, "base": a.base,
            "body": read_body(a.body_file, getattr(a, "body", None)) or "", "draft": not a.ready,
        })
        print(f"opened: #{pr['number']} {pr['html_url']}")
    return 0


def cmd_body(a, api=gh):
    pr = resolve(a.repo, a.number, api)
    fields = {"body": read_body(a.body_file, getattr(a, "body", None))}
    if a.title:
        fields["title"] = a.title
    api(f"repos/{a.repo}/pulls/{pr['number']}", "PATCH", fields)
    print(f"updated: #{pr['number']}")
    return 0


def ready(repo, pr, api=gh):
    """Mark a draft ready for review; True when it was a draft."""
    if not pr.get("draft"):
        return False
    api(f"repos/{repo}/pulls/{pr['number']}/ccr/ready_for_review", "POST", {})
    print(f"ready: #{pr['number']}")
    return True


# Polling while pending. Every session shares one token's hourly REST budget, and runs that
# polled every 30 to 60 s, or wrapped `checks` in their own loops, spent it for everyone (seven
# friction reports, 2026-12-01: "a 30 s poll loop ... exhausted the shared quota"; "one poll
# script read the 403 body as 'nothing pending' and stopped early"). The required gates take ten
# minutes or more, so the wait starts at 60 s and backs off to 180 s, and a rate-limit refusal
# mid-wait waits out RATE_PAUSE and polls again instead of exiting.
POLL_FIRST, POLL_MAX, POLL_GROWTH, RATE_PAUSE = 60, 180, 1.5, 300


def cmd_checks(a, api=gh, sleep=time.sleep, clock=time.monotonic):
    deadline = clock() + (a.wait or 0)
    if getattr(a, "ready", False):
        ready(a.repo, resolve(a.repo, a.number, api), api)
    interval = POLL_FIRST
    while True:
        try:
            pr = resolve(a.repo, a.number, api)
            runs = check_runs(a.repo, pr["head"]["sha"], api)
            required = required_checks(a.repo)
            state, lines = summarize_checks(runs, required)
            # Only the required gates outstanding: ask whether their workflows started at all.
            if state == "pending" and runs and all(r.get("status") == "completed" for r in latest_runs(runs)) \
                    and missing_required(runs, required):
                why, broken = gate_startup_failures(a.repo, pr["head"]["sha"], api)
                if broken:
                    state, lines = "red", lines[:-1] + why + [lines[-1].replace("pending:", "red:", 1)]
        except ApiError as e:
            if "rate limit" not in str(e).lower() or clock() + 1 >= deadline:
                raise
            print(f"land_pr: rate limited while waiting; polling again in {RATE_PAUSE // 60} min "
                  "(the wait goes on, nothing to do)", file=sys.stderr)
            sleep(min(RATE_PAUSE, max(1, deadline - clock())))
            continue
        if state != "pending" or clock() >= deadline:
            print(f"#{pr['number']} head {pr['head']['sha'][:9]}")
            print("\n".join(lines))
            return {"green": 0, "red": 1, "pending": 3}[state]
        sleep(min(interval, max(1, deadline - clock())))
        interval = min(POLL_MAX, int(interval * POLL_GROWTH))


# A red check that is not required still lets GitHub merge. PR #20992 merged
# with `seller-books (lint, types, tests, build, migrations)` red on one
# unformatted line; the production deploy runs the same `biome ci .`, so it
# failed on every merge after it (five runs on 2026-12-01, PR #21023 the fix)
# and nothing merged to bet #5 went live. Superseded runs end "cancelled", so
# only the newest run of each check counts, and a cancelled one does not.
MERGE_RED = RED - {"cancelled", "stale"}


def red_at_merge(runs, allowed=()):
    """Names whose newest check run ended red, minus the allowed ones."""
    newest = {}
    for r in runs:
        name = r.get("name")
        if name not in newest or (r.get("id") or 0) > (newest[name].get("id") or 0):
            newest[name] = r
    return sorted(name for name, r in newest.items()
                  if r.get("status") == "completed" and r.get("conclusion") in MERGE_RED
                  and name not in set(allowed))


def cmd_merge(a, api=gh):
    pr = resolve(a.repo, a.number, api)
    n = pr["number"]
    runs = check_runs(a.repo, pr["head"]["sha"], api)
    red = red_at_merge(runs, getattr(a, "allow_red", None) or ())
    if red:
        print(f"land_pr: not merging #{n}: red on head {pr['head']['sha'][:9]}: " + ", ".join(red)
              + ". A red check GitHub does not require still breaks what runs it after the merge "
              "(a deploy, the next PR). Fix it, or rerun a flaky one; --allow-red NAME merges past "
              "a check you have shown is unrelated (say why in the run record).", file=sys.stderr)
        return 1
    missing = [m for m in missing_required(runs, required_checks(a.repo))
               if m not in set(getattr(a, "allow_red", None) or ())]
    if missing and not pr.get("draft"):
        why, broken = gate_startup_failures(a.repo, pr["head"]["sha"], api)
        print(f"land_pr: not merging #{n}: required check(s) not reported on head "
              f"{pr['head']['sha'][:9]}: " + ", ".join(missing) + ". "
              + ("\n" + "\n".join(why) if broken else
                 "Run `checks --wait 1800` and merge when they are green."), file=sys.stderr)
        return 1 if broken else 3
    if ready(a.repo, pr, api):
        print("note: readying restarts the required checks on this head; if the merge "
              "is refused, run `checks --wait 1800` and merge again (next time, "
              "`checks --ready` before the wait)", file=sys.stderr)
    res = api(f"repos/{a.repo}/pulls/{n}/merge", "PUT",
              {"merge_method": a.method, "sha": pr["head"]["sha"]})
    print(f"merged: #{n} {res.get('sha', '')[:9]} {pr['html_url']}")
    return 0


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--repo", default=None, help="owner/name (default: origin's)")
    sub = p.add_subparsers(dest="cmd", required=True)
    o = sub.add_parser("open")
    o.add_argument("--title", required=True)
    ob = o.add_mutually_exclusive_group()
    ob.add_argument("--body-file")
    ob.add_argument("--body", help="body text, in place of --body-file")
    o.add_argument("--base", default="main")
    od = o.add_mutually_exclusive_group()
    od.add_argument("--ready", action="store_true", help="open ready, not draft")
    od.add_argument("--draft", action="store_true", help="open as a draft (the default)")
    o.add_argument("--no-regen", action="store_true",
                   help="skip regenerating the monetization indexes for a changed VENTURE.yaml")
    b = sub.add_parser("body")
    b.add_argument("number", nargs="?", type=int)
    bb = b.add_mutually_exclusive_group(required=True)
    bb.add_argument("--body-file")
    bb.add_argument("--body", help="body text, in place of --body-file")
    b.add_argument("--title")
    c = sub.add_parser("checks")
    c.add_argument("number", nargs="?", type=int)
    c.add_argument("--wait", type=int, default=0, help="poll up to N seconds while pending")
    c.add_argument("--ready", action="store_true",
                   help="mark a draft ready first, so the gates' restart overlaps the wait")
    m = sub.add_parser("merge")
    m.add_argument("number", nargs="?", type=int)
    m.add_argument("--method", default="squash", choices=["squash", "merge", "rebase"])
    m.add_argument("--allow-red", action="append", default=[], metavar="NAME",
                   help="merge even though this check's newest run is red (repeatable)")
    a = p.parse_args(argv)
    a.repo = a.repo or repo_from_url(git("remote", "get-url", "origin")) or DEFAULT_REPO
    try:
        return {"open": cmd_open, "body": cmd_body, "checks": cmd_checks, "merge": cmd_merge}[a.cmd](a)
    except ApiError as e:
        print(f"land_pr: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
