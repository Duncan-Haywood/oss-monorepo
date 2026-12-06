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
    the run record.)
    python3 platform/ci/land_pr.py auto [N]      # arm GitHub auto-merge, only when all green
    python3 platform/ci/land_pr.py armed [--disarm]  # open PRs armed with a red check
    (GitHub auto-merge waits only for the *required* checks, so it merges past
    a red `test` or venture job that `merge` would refuse: see AUTO_MERGE below.)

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
check run), 2 usage or API error, 3 checks still pending after --wait,
4 (checks) every run is green but a required gate never started: its
`pull_request_target` workflow ended `startup_failure`, so it left no check
run and the merge answers 405 "N of M required status checks are expected".
That is a repository or account setting, not the PR: from 2026-12-02 22:35 UTC
every Risk review and Security gate run failed at startup, nothing merged for
two days, and PR #21275's change was re-landed five times (#21341 to #21447)
without any of them merging. Do not re-land on exit 4; record it and stop.
"""
import argparse
import json
import re
import subprocess
import sys
import time

DEFAULT_REPO = "Duncan-Haywood/oss-monorepo"
RED = {"failure", "timed_out", "cancelled", "action_required", "startup_failure", "stale"}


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


def summarize_checks(runs):
    """(state, lines): state is 'red', 'pending' or 'green'."""
    runs = latest_runs(runs)
    lines, red, pending = [], [], []
    for r in runs:
        if r.get("status") != "completed":
            pending.append(r["name"])
        elif r.get("conclusion") in RED:
            red.append(r["name"])
            lines.append(f"RED     {r['name']}  {r.get('details_url') or ''}")
    if pending:
        lines.append(f"pending {len(pending)}: " + ", ".join(sorted(pending)[:12]))
    # No check runs yet (just pushed) is not green: CI has not started.
    state = "red" if red else "pending" if pending or not runs else "green"
    lines.append(f"{state}: {len(runs)} check run(s), {len(red)} red, {len(pending)} pending")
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


def required_checks(repo, base, api=gh):
    """Check names the base branch's rulesets require (empty when unreadable)."""
    try:
        rules = api(f"repos/{repo}/rules/branches/{base}")
    except ApiError:
        return set()
    names = set()
    for rule in rules if isinstance(rules, list) else []:
        if rule.get("type") == "required_status_checks":
            for c in (rule.get("parameters") or {}).get("required_status_checks") or []:
                if c.get("context"):
                    names.add(c["context"])
    return names


def gates_failed_at_startup(repo, sha, api=gh):
    """Workflow names whose pull_request_target run for this head ended startup_failure.
    Such a run creates no check run, so it is invisible to check-runs."""
    try:
        got = api(f"repos/{repo}/actions/runs?head_sha={sha}&event=pull_request_target&per_page=100")
    except ApiError:
        return []
    return sorted({r.get("name") or "?" for r in got.get("workflow_runs", [])
                   if r.get("conclusion") == "startup_failure"})


def missing_gates(repo, pr, runs, api=gh):
    """(required names with no check run on the head, workflows that failed at startup)."""
    required = required_checks(repo, (pr.get("base") or {}).get("ref") or "main", api)
    missing = sorted(required - {r.get("name") for r in runs})
    return missing, (gates_failed_at_startup(repo, pr["head"]["sha"], api) if missing else [])


def cmd_checks(a, api=gh, sleep=time.sleep, clock=time.monotonic):
    deadline = clock() + (a.wait or 0)
    if getattr(a, "ready", False):
        ready(a.repo, resolve(a.repo, a.number, api), api)
    interval = POLL_FIRST
    while True:
        try:
            pr = resolve(a.repo, a.number, api)
            runs = check_runs(a.repo, pr["head"]["sha"], api)
            state, lines = summarize_checks(runs)
            missing, broken = missing_gates(a.repo, pr, runs, api) if state == "green" else ([], [])
        except ApiError as e:
            if "rate limit" not in str(e).lower() or clock() + 1 >= deadline:
                raise
            print(f"land_pr: rate limited while waiting; polling again in {RATE_PAUSE // 60} min "
                  "(the wait goes on, nothing to do)", file=sys.stderr)
            sleep(min(RATE_PAUSE, max(1, deadline - clock())))
            continue
        if missing and broken:
            print(f"#{pr['number']} head {pr['head']['sha'][:9]}")
            print("\n".join(lines))
            print(f"GATE DOWN: required check(s) {', '.join(missing)} have no check run; "
                  f"workflow(s) {', '.join(broken)} ended startup_failure on this head. The merge "
                  "will answer 405. This is a repository or account Actions setting, not your PR: "
                  "do not re-land it; say so in the run record and tell the owner. To land it when "
                  "the gates return, `land_pr.py auto` (never raw auto-merge: it skips red "
                  "checks that are not required).")
            return 4
        if missing:
            state = "pending"
            lines.append("waiting for required check(s) not yet started: " + ", ".join(missing))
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
    red = red_at_merge(check_runs(a.repo, pr["head"]["sha"], api), getattr(a, "allow_red", None) or ())
    if red:
        print(f"land_pr: not merging #{n}: red on head {pr['head']['sha'][:9]}: " + ", ".join(red)
              + ". A red check GitHub does not require still breaks what runs it after the merge "
              "(a deploy, the next PR). Fix it, or rerun a flaky one; --allow-red NAME merges past "
              "a check you have shown is unrelated (say why in the run record).", file=sys.stderr)
        return 1
    if ready(a.repo, pr, api):
        print("note: readying restarts the required checks on this head; if the merge "
              "is refused, run `checks --wait 1800` and merge again (next time, "
              "`checks --ready` before the wait)", file=sys.stderr)
    res = api(f"repos/{a.repo}/pulls/{n}/merge", "PUT",
              {"merge_method": a.method, "sha": pr["head"]["sha"]})
    print(f"merged: #{n} {res.get('sha', '')[:9]} {pr['html_url']}")
    return 0


# AUTO_MERGE. While the required gates failed at startup (2026-12-02 to 06), runs armed GitHub
# auto-merge (`pulls/N/ccr/auto_merge`) so their PRs would land when the gates came back. GitHub
# auto-merge waits only for required checks, so when they returned it merged PRs whose `test`,
# venture or `changed-ventures` job was red: 7 of the 12 auto-merged PRs from 2026-12-06 00:41
# to 08:32 UTC had a red check at merge, against 5 of the 40 newest hand merges. One of them,
# PR #21477 (a 72-character title, red `test` and `jobshop-site`), left main's `test` red for
# every later PR, and at least five runs fixed the same title. `auto` arms only a head on which
# every check has finished green (missing required gates are what it waits for); `armed` finds
# PRs already armed whose newest run of a check is red, and `--disarm` turns their auto-merge off.
# A push to an armed PR keeps it armed, so a red check can appear after arming: sweep with
# `armed`, or arm again only after `checks` is green.


def auto_merge_blockers(runs, allowed=()):
    """(red, pending) check names that make arming auto-merge unsafe on this head."""
    red = red_at_merge(runs, allowed)
    pending = sorted(r["name"] for r in latest_runs(runs) if r.get("status") != "completed")
    return red, pending


def cmd_auto(a, api=gh):
    pr = resolve(a.repo, a.number, api)
    n, sha = pr["number"], pr["head"]["sha"]
    runs = check_runs(a.repo, sha, api)
    red, pending = auto_merge_blockers(runs, getattr(a, "allow_red", None) or ())
    if not runs:
        pending = ["(no check runs yet)"]
    if red or pending:
        why = (f"red: {', '.join(red)}" if red else "") + ("; " if red and pending else "") + \
              (f"still running: {', '.join(pending[:8])}" if pending else "")
        print(f"land_pr: not arming auto-merge on #{n} (head {sha[:9]}): {why}. GitHub auto-merge "
              "waits only for the required checks and would merge past these; run "
              "`checks --wait 1800` and arm once every check is green.", file=sys.stderr)
        return 1
    ready(a.repo, pr, api)
    api(f"repos/{a.repo}/pulls/{n}/ccr/auto_merge", "PUT", {"merge_method": a.method})
    print(f"armed: #{n} auto-merges ({a.method}) when the required checks report; every other "
          f"check on {sha[:9]} is green. A later push keeps it armed: run `auto` again after one.")
    return 0


def open_armed_prs(repo, api=gh):
    prs, page = [], 1
    while True:
        batch = api(f"repos/{repo}/pulls?state=open&per_page=100&page={page}")
        prs += [p for p in batch if p.get("auto_merge")]
        if len(batch) < 100:
            return prs
        page += 1


def cmd_armed(a, api=gh):
    armed = open_armed_prs(a.repo, api)
    bad = []
    for p in armed:
        red = red_at_merge(check_runs(a.repo, p["head"]["sha"], api))
        if red:
            bad.append((p, red))
    print(f"{len(armed)} open PR(s) armed for auto-merge; {len(bad)} with a red check on the head")
    for p, red in bad:
        line = f"  #{p['number']} {p['head']['sha'][:9]} red: {', '.join(red)}  {p.get('title', '')[:70]}"
        if a.disarm:
            api(f"repos/{a.repo}/pulls/{p['number']}/ccr/auto_merge", "DELETE")
            line += "  -> disarmed"
        print(line)
    if bad and not a.disarm:
        print("--disarm turns their auto-merge off (re-arm with `auto` once green).")
    return 1 if bad and not a.disarm else 0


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
    au = sub.add_parser("auto", help="arm GitHub auto-merge, only once every check is green")
    au.add_argument("number", nargs="?", type=int)
    au.add_argument("--method", default="squash", choices=["squash", "merge", "rebase"])
    au.add_argument("--allow-red", action="append", default=[], metavar="NAME",
                    help="arm even though this check's newest run is red (repeatable)")
    ar = sub.add_parser("armed", help="open PRs armed for auto-merge whose head has a red check")
    ar.add_argument("--disarm", action="store_true", help="turn their auto-merge off")
    a = p.parse_args(argv)
    a.repo = a.repo or repo_from_url(git("remote", "get-url", "origin")) or DEFAULT_REPO
    try:
        return {"open": cmd_open, "body": cmd_body, "checks": cmd_checks, "merge": cmd_merge,
                "auto": cmd_auto, "armed": cmd_armed}[a.cmd](a)
    except ApiError as e:
        print(f"land_pr: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
