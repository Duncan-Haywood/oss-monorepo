#!/usr/bin/env python3
"""Print the next security alert a run can take, or say there is none (prompt.md, step 0).

Step 0 used to be four manual steps: fetch `security-alerts`, read QUEUE.md, list the
`security-fix/code-scanning-*` claim branches with `git ls-remote`, and cross off what the
triage notes on main already called false or fixed. Runs did it by hand and got it wrong:
on 2026-11-25 nine run records reported the same step (`friction_rank.py --live --days 3`,
prompt.md: "every alert already had a claim branch", "the top unclaimed alerts were already
triaged", "another session claimed #1049 between my read and my push"). This does all of it
in one call and, with --claim, takes the alert with a push that fails if the branch exists,
so two runs cannot both win the same alert.

Usage:
    python3 platform/ci/security_next.py            # what to take next, or "go to step 1"
    python3 platform/ci/security_next.py --claim    # also push its claim branch, and its batch's
    python3 platform/ci/security_next.py --all      # every workable alert, not just the top

Exit codes: 0 an alert is workable (printed first), 3 none is (queue empty, all claimed or
triaged: go to step 1), 2 the queue is unavailable or git failed.

Batch: each alert file says to fix every queued alert in the same file (and the same rule
in sibling files) in one PR, claiming each one's branch too, but --claim used to take only
the top alert, so the rest were claimed by hand or not at all (2026-11-27 friction: "there
is no flag to claim a list"). --claim now also claims the top alert's batch (`batch_of`)
and names each number won or lost; `--claim --no-batch` takes the top one alone.
`--also N [N ...]` claims more workable alerts by number (same rule in a caller elsewhere,
which `batch_of` does not reach), with --claim or alone once a run holds its top alert
(2026-11-30 friction, three runs: #1574's eight same-rule alerts were claimed from Python).

Stale claims: a claim branch never expired, so an alert whose run gave up, or whose merged
fix did not hold, stayed "claimed" for good and no run looked at it again. On 2026-12-02 the
queue's top two alerts were like that: #1838 (critical) claimed 16 h earlier with no PR, and
#1758 claimed 37 h earlier, its PR #20656 merged, and the scan a day later still saw it, while
every run read "13 claimed, 0 workable" and moved on (friction_rank cluster on this file, four
sessions 2026-11-30 to 12-01). A claim older than STALE_HOURS that no open PR names, and that
no PR merged after the scan names (a fix still waiting for the next scan), is offered again
(`stale_claims`), and --claim takes it over with a lease on the old claim's sha.

Fixed since the scan: the queue lags main by about an hour, so an alert whose flagged line
an earlier PR already removed is not offered (`drop_fixed`); it is listed as fixed instead.

The parsing (`parse_queue`, `triaged_numbers`, `pick`, `batch_of`, `line_gone`, `stale_claims`, `log_named`) touches no network and is unit-tested
in test_security_next.py.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import secrets
import subprocess
import sys

QUEUE_BRANCH = "security-alerts"
BRANCH_PREFIX = "security-fix/code-scanning-"  # same as security_alerts.BRANCH_PREFIX
TRIAGE_GLOB = "docs/reports/*security-queue*.md"  # same as security_alerts.TRIAGE_NOTES
# The reviewed false-positive list (PR #18843); once it is on main the queue lists its
# alerts under "## Triaged, awaiting dismissal", which is not work either.
TRIAGE_JSON = "platform/security/codeql-triage.json"

LINE = re.compile(r"^- \[(?P<sev>[a-z]+)\] #(?P<n>\d+) `(?P<rule>[^`]+)` in `(?P<where>[^`]+)`")
# "#68–#91", "#68-#91", "#115 to #118": a range; any other "#123" is one alert.
RANGE = re.compile(r"#(\d+)\s*(?:–|-|to)\s*#(\d+)")
SINGLE = re.compile(r"#(\d+)\b")
# The "(#21266)" GitHub appends to a squash-merge subject is the PR, not an alert.
PR_SUFFIX = re.compile(r"\s*\(#\d+\)\s*$")
# A triage note also lists what it did *not* check; those numbers are not triaged.
UNCHECKED = re.compile(r"not checked|unchecked|onward|nobody has read", re.I)
REPO = "Duncan-Haywood/oss-monorepo"
# A security run opens its PR within minutes of claiming (CLAUDE.md, "Every session lands its
# own work") and most finish within two hours; six hours with no open PR means it stopped.
STALE_HOURS = 6
# Each claim's age costs one REST call; the top of the queue is what matters, and about
# sixteen runs an hour share one token's 15,000 calls.
STALE_CHECK_MAX = 15


def parse_queue(text: str) -> tuple[list[dict], str | None]:
    """The queue's alert lines in order, and its Unavailable: line if it has one."""
    for line in text.splitlines():
        if line.startswith("Unavailable:"):
            return [], line
    alerts = []
    for line in text.split("\n## Triaged", 1)[0].splitlines():
        m = LINE.match(line)
        if m:
            alerts.append({"number": int(m["n"]), "severity": m["sev"], "rule": m["rule"],
                           "where": m["where"], "line": line})
    return alerts, None


def triaged_numbers(text: str) -> set[int]:
    """Alert numbers a triage note lists as false or already fixed.

    Numbers under a heading or on a line that says they were not checked are left out.
    """
    out: set[int] = set()
    skip_section = False
    for line in text.splitlines():
        if re.match(r"^#{1,6} ", line):
            skip_section = bool(UNCHECKED.search(line))
            continue
        if skip_section or UNCHECKED.search(line):
            continue
        for a, b in RANGE.findall(line):
            lo, hi = int(a), int(b)
            if 0 < hi - lo <= 500:
                out.update(range(lo, hi + 1))
        for n in SINGLE.findall(RANGE.sub("", line)):
            out.add(int(n))
    return out


def json_triaged(text: str) -> set[int]:
    """Alert numbers in codeql-triage.json; a missing or unreadable file means none."""
    try:
        data = json.loads(text)
    except ValueError:
        return set()
    entries = data.get("false_positives") if isinstance(data, dict) else None
    return {e["number"] for e in entries or []
            if isinstance(e, dict) and isinstance(e.get("number"), int)}


def claimed_shas(ls_remote: str) -> dict[int, str]:
    """{alert number: claim branch sha} from `git ls-remote`."""
    out = {}
    for line in ls_remote.splitlines():
        parts = line.split()
        tail = parts[-1].rsplit(BRANCH_PREFIX, 1) if parts else []
        if len(tail) == 2 and tail[1].isdigit():
            out[int(tail[1])] = parts[0]
    return out


def claimed_numbers(ls_remote: str) -> set[int]:
    return set(claimed_shas(ls_remote))


def named_numbers(text: str) -> set[int]:
    """Alert numbers a PR title or body names: "#1864", "#1865-#1868", "#68 to #91"."""
    out: set[int] = set()
    for a, b in RANGE.findall(text):
        lo, hi = int(a), int(b)
        if 0 < hi - lo <= 500:
            out.update(range(lo, hi + 1))
    out.update(int(n) for n in SINGLE.findall(RANGE.sub("", text)))
    return out


def stale_claims(claims: dict[int, dt.datetime | None], prs: list[dict],
                 scanned_at: dt.datetime | None, now: dt.datetime,
                 hours: float = STALE_HOURS) -> dict[int, str]:
    """{alert: why its claim is stale} for claims nobody is still working on.

    `claims` maps each claimed alert to its claim commit's time (None: unknown, so kept).
    `prs` are security PRs: {"number", "text" (title and body), "open", "merged_at"}.
    A claim stays live while an open PR names its alert, or a PR merged after the scan
    names it (the fix is waiting for the next scan); otherwise it goes stale after `hours`.
    """
    out = {}
    for n, at in claims.items():
        if at is None or now - at < dt.timedelta(hours=hours):
            continue
        named = [p for p in prs if n in named_numbers(p["text"])]
        if any(p["open"] for p in named):
            continue
        merged = [p for p in named if p.get("merged_at")]
        if any(scanned_at is None or p["merged_at"] > scanned_at for p in merged):
            continue
        why = f"claimed {int((now - at).total_seconds() // 3600)} h ago and no open PR names it"
        if merged:
            nums = ", ".join(f"#{p['number']}" for p in merged)
            why += f"; PR {nums} merged before the scan that still sees it, so that fix did not hold"
        out[n] = why
    return out


def _when(s: str | None) -> dt.datetime | None:
    try:
        return dt.datetime.fromisoformat(s.replace("Z", "+00:00")) if s else None
    except ValueError:
        return None


def gh_json(path: str):
    """GET a REST path with `gh api`; None when gh is missing, offline or refused."""
    try:
        r = subprocess.run(["gh", "api", "-X", "GET", path], capture_output=True, text=True,
                           timeout=30)
        return json.loads(r.stdout) if r.returncode == 0 else None
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None


def claim_time(sha: str) -> dt.datetime | None:
    data = gh_json(f"repos/{REPO}/commits/{sha}")
    return _when(((data or {}).get("commit") or {}).get("committer", {}).get("date"))


def security_prs(now: dt.datetime) -> list[dict]:
    """PRs titled for a code-scanning alert, updated in the last two weeks (one search call)."""
    since = (now - dt.timedelta(days=14)).strftime("%Y-%m-%d")
    q = f'repo:{REPO} is:pr "code-scanning alert" updated:>={since}'
    from urllib.parse import quote
    # Newest first: two weeks hold more than 100 such PRs, and best-match order dropped
    # recent ones from the single page read here.
    data = gh_json(f"search/issues?per_page=100&sort=updated&order=desc&q={quote(q)}")
    return [{"number": i["number"], "text": f"{i.get('title', '')}\n{i.get('body') or ''}",
             "open": i.get("state") == "open",
             "merged_at": _when((i.get("pull_request") or {}).get("merged_at"))}
            for i in (data or {}).get("items", [])]


def scanned_time(queue: str) -> dt.datetime | None:
    m = re.search(r"Scanned commit: `([0-9a-f]+)`", queue)
    if not m:
        return None
    r = git("show", "-s", "--format=%cI", m[1], check=False)
    if r.returncode == 0 and r.stdout.strip():
        return _when(r.stdout.strip())
    return claim_time(m[1])


def log_named(subjects: str) -> set[int]:
    """Alert numbers named by security merge subjects in `git log --format=%s` output.

    A squash-merged security PR's subject is its title ("security: fix code-scanning alert
    #1890 ... + #1891-#1893"), so main's own log says which fixes landed after the scan,
    with no API call and no search-index lag. On 2026-12-06 #1893 was offered again as a
    stale claim two minutes after PR #21266 merged its fix: the search returned the first
    100 of more PRs in best-match order and had not indexed the merge yet.
    """
    return {n for line in subjects.splitlines() if "code-scanning alert" in line
            for n in named_numbers(PR_SUFFIX.sub("", line))}


def merged_since_scan(queue: str) -> set[int]:
    """log_named for main's commits after the scanned one; empty when git cannot tell."""
    m = re.search(r"Scanned commit: `([0-9a-f]+)`", queue)
    if not m:
        return set()
    r = git("log", "--format=%s", f"{m[1]}..origin/main", check=False)
    return log_named(r.stdout) if r.returncode == 0 else set()


def find_stale(alerts: list[dict], shas: dict[int, str], triaged: set[int],
               queue: str) -> dict[int, str]:
    """stale_claims for the top claimed, untriaged queued alerts, read from GitHub.

    A claim whose alert a commit on main names after the scan stays live (`log_named`):
    that fix is waiting for the next scan, whatever the PR search returns.
    """
    landed = merged_since_scan(queue)
    top = [a["number"] for a in alerts
           if a["number"] in shas and a["number"] not in triaged
           and a["number"] not in landed][:STALE_CHECK_MAX]
    if not top:
        return {}
    now = dt.datetime.now(dt.timezone.utc)
    prs = security_prs(now)
    live = {n for p in prs if p["open"] for n in named_numbers(p["text"])}
    claims = {n: claim_time(shas[n]) for n in top if n not in live}
    return stale_claims(claims, prs, scanned_time(queue), now)


def pick(alerts: list[dict], claimed: set[int], triaged: set[int]) -> list[dict]:
    return [a for a in alerts if a["number"] not in claimed and a["number"] not in triaged]


def _file(alert: dict) -> str:
    return alert["where"].rsplit(":", 1)[0]


def batch_of(top: dict, todo: list[dict]) -> list[dict]:
    """The other workable alerts the alert files say to fix with `top` in one PR: every
    one in the same file, and the same rule in a sibling file (same directory)."""
    path = _file(top)
    folder = path.rsplit("/", 1)[0] if "/" in path else ""

    def sibling(a: dict) -> bool:
        p = _file(a)
        return (p.rsplit("/", 1)[0] if "/" in p else "") == folder

    return [a for a in todo if a["number"] != top["number"]
            and (_file(a) == path or (a["rule"] == top["rule"] and sibling(a)))]


def git(*args: str, check: bool = True) -> subprocess.CompletedProcess:
    return subprocess.run(["git", *args], capture_output=True, text=True, check=check)


def fetch_queue_and_main() -> None:
    """Refresh the queue branch and origin/main without cutting the clone's history.

    This used to fetch the queue branch and main together at depth 1. In a shallow clone a
    depth fetch moves the shallow boundary to 1 commit behind main's tip, so step 0 of every
    run (prompt.md) left HEAD and origin/main with one commit each: measured 976 -> 1 in a
    cloud clone (2026-11-29), after which measure, slug_dupe, friction_rank and the merge
    base for run_workflow_locally each re-fetched history or read a one-commit window.
    The queue branch shares no needed history, so it stays a depth-1 fetch; main goes
    through fetch_ref, which only ever moves the boundary back. Raises CalledProcessError.
    """
    git("fetch", "-q", "--depth=1", "origin", f"+refs/heads/{QUEUE_BRANCH}:refs/remotes/origin/{QUEUE_BRANCH}")
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import io
    import fetch_ref
    log = io.StringIO()
    if fetch_ref.fetch_ref("main", out=log, timeout=120) == 1:
        raise subprocess.CalledProcessError(1, ["fetch_ref", "main"], stderr=log.getvalue())


def triage_text() -> str:
    names = git("ls-tree", "--name-only", "origin/main", "docs/reports/", check=False).stdout.split()
    pat = re.compile("^" + re.escape(TRIAGE_GLOB).replace(r"\*", ".*") + "$")
    return "\n".join(git("show", f"origin/main:{n}", check=False).stdout
                     for n in names if pat.match(n))


def triaged_on_main() -> set[int]:
    return (triaged_numbers(triage_text())
            | json_triaged(git("show", f"origin/main:{TRIAGE_JSON}", check=False).stdout))


def claim(n: int, stale: str = "") -> str | None:
    """Push the claim branch, create-only; the claim commit's sha on success, else None.

    With `stale` (the old claim's sha), take over that stale claim instead: the push
    fails if anyone moved or re-claimed the branch since it was read.

    An empty --force-with-lease value fails if the branch exists, but only when git has
    something to push: if two runs both pushed `origin/main` itself, the loser's push of
    the same sha is "Everything up-to-date", exit 0, and both would think they won
    (test_security_next.ClaimRaceTest caught this). So each claim pushes its own empty
    commit on top of origin/main, whose sha no other run can have.
    """
    ref = f"refs/heads/{BRANCH_PREFIX}{n}"
    env = {"GIT_AUTHOR_NAME": "security-next", "GIT_AUTHOR_EMAIL": "security-next@invalid",
           "GIT_COMMITTER_NAME": "security-next", "GIT_COMMITTER_EMAIL": "security-next@invalid"}
    made = subprocess.run(
        ["git", "commit-tree", "origin/main^{tree}", "-p", "origin/main",
         "-m", f"claim code-scanning alert #{n} ({secrets.token_hex(8)})"],
        capture_output=True, text=True, env={**os.environ, **env})
    if made.returncode != 0:
        return None
    sha = made.stdout.strip()
    r = git("push", f"--force-with-lease={ref}:{stale}", "origin", f"{sha}:{ref}", check=False)
    return sha if r.returncode == 0 else None


SEEN = re.compile(r"Last seen on commit: `([0-9a-f]{40})`")


def line_gone(old_text: str, line_no: int, new_text: str | None) -> str | None:
    """Why the flagged line looks fixed on main, or None while it may still be there.

    `old_text` is the file at the commit CodeQL scanned, `new_text` the file on main (None
    if main has no such file). The line counts as gone only when its text appears on no
    line of main's copy, so a line that merely moved (edits above it) stays workable.
    """
    if new_text is None:
        return "the file is gone from main"
    lines = old_text.splitlines()
    if not 0 < line_no <= len(lines):
        return None
    flagged = lines[line_no - 1].strip()
    if not flagged:
        return None
    if any(flagged == ln.strip() for ln in new_text.splitlines()):
        return None
    return f"line {line_no} (`{flagged[:70]}`) is no longer in the file on main"


def gone_since_scan(alert: dict, fetched: set[str]) -> str | None:
    """line_gone for one queued alert, read from git; None when it cannot tell.

    The queue lags main by about an hour, so a fix merged after the scan stays listed and
    --claim handed it out anyway: alert #1544 went to a run after an earlier PR had fixed it
    (run record, 2026-11-29), and #1547, the queue's only alert later that day, was the same.
    Each alert file names the scanned commit in full, and fetching it at depth 1 takes
    about 1.5 s, so --claim checks instead of leaving every run to diff by hand.
    """
    note = git("show", f"origin/{QUEUE_BRANCH}:alerts/{alert['number']}.md", check=False).stdout
    m = SEEN.search(note)
    path, _, line = alert["where"].rpartition(":")
    if not m or not line.isdigit():
        return None
    sha = m[1]
    # A depth-1 fetch of a commit the clone already holds marks it shallow and cuts the
    # history below it, so fetch only a scanned commit older than what the clone has.
    if sha not in fetched and git("cat-file", "-e", f"{sha}^{{commit}}", check=False).returncode != 0:
        if git("fetch", "-q", "--depth=1", "origin", sha, check=False).returncode != 0:
            return None
        fetched.add(sha)
    old = git("show", f"{sha}:{path}", check=False)
    if old.returncode != 0:
        return None
    new = git("show", f"origin/main:{path}", check=False)
    return line_gone(old.stdout, int(line), new.stdout if new.returncode == 0 else None)


def drop_fixed(todo: list[dict]) -> tuple[list[dict], list[tuple[dict, str]]]:
    """(still workable, [(alert, why)] fixed on main since the scan)."""
    fetched: set[str] = set()
    keep, gone = [], []
    for a in todo:
        why = gone_since_scan(a, fetched)
        (gone.append((a, why)) if why else keep.append(a))
    return keep, gone


def current_branch() -> str:
    return git("rev-parse", "--abbrev-ref", "HEAD", check=False).stdout.strip()


def work_hint(n: int, sha: str, branch: str) -> str:
    """Where to do the fix. A cloud session may push only its own `claude/*` branch, so
    sending it to the claim branch cost three runs a detour (friction_rank cluster,
    2026-11-25..27: "the cloud harness only lets the session push its own claude/* branch").
    There the claim branch is only the marker; elsewhere, work on the claim branch itself.
    """
    if branch.startswith("claude/"):
        return (f"work on your session branch: `git checkout -B {branch} origin/main` "
                f"(cloud sessions push only claude/*; {BRANCH_PREFIX}{n} stays as the claim "
                "marker, so leave it alone).")
    return (f"work on it with `git checkout -B {BRANCH_PREFIX}{n} {sha[:12]}` "
            "(the branch holds one empty claim commit, so start from it, not origin/main).")


# Stale claims this run may take over: {alert: old claim sha}; set by main().
_STALE: dict[int, str] = {}


def take(n: int) -> str | None:
    """claim(n), or take over its stale claim; the new claim sha, else None."""
    return claim(n, _STALE[n]) if n in _STALE else claim(n)


def claim_batch(top: dict, todo: list[dict]) -> list[int]:
    """Claim `top`'s batch; print and return the numbers won. A lost one is another run's."""
    batch = batch_of(top, todo)
    if not batch:
        return []
    won = [a["number"] for a in batch if take(a["number"])]
    lost = [a["number"] for a in batch if a["number"] not in won]
    if won:
        print("Batch (same file, or same rule beside it): also claimed "
              + ", ".join(f"#{n}" for n in won)
              + f". Fix them in the same PR as #{top['number']}; their own claim "
              "branches only hold the claim, so leave them for branch_cleanup.py.")
        for a in batch:
            if a["number"] in won:
                print("  " + a["line"])
    if lost:
        print("Another run holds " + ", ".join(f"#{n}" for n in lost)
              + ": leave those to it.")
    return won


def claim_also(numbers: list[int], todo: list[dict], held: set[int]) -> list[int]:
    """Claim the named alerts (--also); print and return the numbers won."""
    workable = {a["number"]: a for a in todo}
    won, lost, unworkable = [], [], []
    for n in dict.fromkeys(numbers):
        if n in held:
            continue
        if n not in workable:
            unworkable.append(n)
        elif take(n):
            won.append(n)
        else:
            lost.append(n)
    if won:
        print("--also: claimed " + ", ".join(f"#{n}" for n in won) + "; fix them in the same PR.")
        for n in won:
            print("  " + workable[n]["line"])
    if lost:
        print("--also: another run holds " + ", ".join(f"#{n}" for n in lost) + ": leave those to it.")
    if unworkable:
        print("--also: not workable (claimed, triaged, fixed or not queued): "
              + ", ".join(f"#{n}" for n in unworkable))
    return won


def print_drought() -> None:
    """Print MAIN FROZEN first when nothing has merged for hours (main_drought.py).

    This is every run's first command, so a frozen main reaches all of them before they
    build: in the 91 h freeze of 2026-12-02..05 no tool said so and runs kept re-landing.
    """
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    try:
        import main_drought
        line = main_drought.check()
    except Exception:  # noqa: BLE001 - an advisory line must never block the queue
        return
    if line:
        print(line)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    ap.add_argument("--claim", action="store_true", help="push the claim branch of the alert taken")
    ap.add_argument("--all", action="store_true", help="list every workable alert")
    ap.add_argument("--no-batch", action="store_true",
                    help="with --claim, take the top alert alone, not its same-file batch")
    ap.add_argument("--also", type=int, nargs="+", default=[], metavar="N",
                    help="also claim these alert numbers (e.g. the same rule in a caller); "
                         "alone, claims only them")
    args = ap.parse_args(argv)

    try:
        fetch_queue_and_main()
    except subprocess.CalledProcessError as e:
        print(f"could not fetch {QUEUE_BRANCH}/main: {e.stderr.strip()}\n"
              "If the branch does not exist yet, the queue is empty: go to step 1.")
        return 2
    print_drought()
    queue = git("show", f"origin/{QUEUE_BRANCH}:QUEUE.md", check=False).stdout
    alerts, unavailable = parse_queue(queue)
    if unavailable:
        print(unavailable)
        print("Check the last CodeQL and Security alert queue runs on main (prompt.md, step 0).")
        return 2
    shas = claimed_shas(git("ls-remote", "origin", f"refs/heads/{BRANCH_PREFIX}*").stdout)
    triaged = triaged_on_main()
    stale = find_stale(alerts, shas, triaged, queue)
    claimed = set(shas) - set(stale)
    scanned = re.search(r"Scanned commit: `([0-9a-f]+)`", queue)
    todo, fixed = drop_fixed(pick(alerts, claimed, triaged))
    listed = {a["number"] for a in alerts}
    print(f"{len(alerts)} alert(s) queued; {len(listed & claimed)} claimed, "
          f"{len(stale)} stale claim(s) offered again, "
          f"{len((listed - claimed) & triaged)} more triaged ({TRIAGE_JSON}, {TRIAGE_GLOB}), "
          f"{len(fixed)} fixed on main since the scan; {len(todo)} workable.")
    for a in todo:
        if a["number"] in stale:
            print(f"  stale claim, offered again: #{a['number']}: {stale[a['number']]}.")
    _STALE.clear()
    _STALE.update({n: shas[n] for n in stale})
    for a, why in fixed:
        print(f"  fixed since the scan, not offered: #{a['number']} {a['rule']} in "
              f"`{a['where']}`: {why}; the next CodeQL run on main clears it.")
    if args.also and not args.claim:
        return 0 if claim_also(args.also, todo, set()) else 3
    if not todo:
        if args.claim:
            # The usual way here: a plain read listed an alert, another run claimed it
            # before this --claim. Say so plainly so nobody starts on an alert they lost.
            print("Nothing claimed by this run: any alert an earlier read listed now belongs "
                  "to another run's claim branch, so do not start on it.")
        print("None to take: go to step 1 (route).")
        return 3
    if scanned:
        print(f"Scanned commit {scanned[1]}: check the file changed since with "
              f"`git diff --stat {scanned[1]} origin/main -- <path>` before fixing.")
    for a in todo if args.all else todo[:1]:
        print(a["line"])
    if args.claim:
        for a in todo:
            sha = take(a["number"])
            if sha:
                print(f"Claimed: pushed {BRANCH_PREFIX}{a['number']}. "
                      f"Read `git show origin/{QUEUE_BRANCH}:alerts/{a['number']}.md`; "
                      + work_hint(a["number"], sha, current_branch()))
                print("Track: follow prompts/security/prompt-0.md; trailer `Prompt-Version: "
                      "security/0`; record with `promptctl.py record --track security --version 0`.")
                held = {a["number"]}
                if not args.no_batch:
                    held |= set(claim_batch(a, todo))
                if args.also:
                    claim_also(args.also, todo, held)
                return 0
            print(f"#{a['number']} was claimed by another run first; trying the next.")
        print("Every workable alert was claimed while this ran: go to step 1.")
        return 3
    top = todo[0]["number"]
    # Claim first, read after: a plain read lists the same top alert to every run that
    # starts in the same few minutes, and reading it first is the window in which another
    # run claims it (friction_rank cluster on prompt.md, five sessions 2026-11-26 to 29).
    print(f"Next: claim it now with --claim, then read `git show origin/{QUEUE_BRANCH}:alerts/{top}.md` "
          "(runs that read first lose the alert to one that claimed first).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
