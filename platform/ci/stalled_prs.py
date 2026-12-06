#!/usr/bin/env python3
"""List the open pull requests any agent may land now: stalled work.

Why this exists
---------------
`land-your-work.md` ("Other agents' unlanded work is yours too") asks every
session to merge a stalled PR it finds: non-draft, green on its current head,
mergeable, branch quiet for 2+ hours, no named blocker; and to finish or close
a draft whose branch has been quiet for 24 hours. Finding them meant opening
every open PR by hand. `owner_held_prs.py` lists the PRs that wait on the
owner; nothing listed the rest. On 2026-11-17, 39 PRs were open; besides the
owner-held ones, about ten touched no owned path and had sat for a day to nine
days (a polish lead, a red-team campaign, three quality censuses, a run record)
with no session looking at them.

This prints those PRs, sorted into the buckets land-your-work.md uses:

  * **ready**: non-draft, green, mergeable, quiet 2+ h: read the diff, merge;
  * **orphan draft**: a draft quiet 24+ h: mark ready, verify, merge, or close
    with a reason;
  * **unknown merge**: would be ready, but GitHub still had not computed
    `mergeable` after a few reads (it does so lazily); a null was once taken
    for "no conflict" and sent conflicted PRs to ready (2026-11-19);
  * **cancelled**: quiet 2+ h, and every check that did not pass was
    cancelled, none failed: re-run them and it is likely ready;
  * **red** / **conflicted** / **no checks**: quiet 2+ h but needs work first
    (merge main in, fix forward, or verify locally when CI was starved:
    `ci_starvation.py`);
  * **unfinished**: its own run record (`prompts/runs/*.json`) still has
    `outcome: null`, so the session died mid-run: finish the work, or close;
  * **landed**: every file it changes is on main already, and at least
    LANDED_SHARE of them byte for byte: the work merged by another route;
    confirm and close it with that evidence;
  * **gates missing**: green on every check run it has, but a required check
    in `.github/rulesets/main.json` (`risk-review`, `security-scan`,
    `adversarial-gate`) never reported on the head, so the merge answers 405.
    From 2026-12-02 every `pull_request_target` run ended in `startup_failure`
    and this tool listed about a hundred such PRs as "ready": each session
    that took one hit the 405 and re-diagnosed it. A failed startup can't be
    re-run; once the gate workflows start again, a real push (merging main
    in) fires them;
  * **blocked**: its title or body names a blocker ("parked", "do not merge",
    "waiting on the owner", "[in progress]"): left open on purpose.

The unfinished bucket came from the 2026-11-18 sweep
(docs/reports/process-2026-11-18-stalled-pr-sweep.md): #16116 and #16245 were
listed as orphan drafts to "mark ready, merge"; both were quality censuses whose
sessions had died with 5 of 6 audits done and a record whose `outcome` and `pr`
were null. Marked ready, both went red on `promptctl validate` and had to go
back to draft. Merging one means doing the missing work and filling the
record, which is a run's task, not a merge.

The landed bucket came from the next sweep (2026-11-18, process run): #8720
and #8764, listed as "ready" and "no checks" after 29 days, had both reached
main by other PRs. 57 of #8720's 62 files and 26 of #8764's 32 had the same
git blob on origin/main, and the rest existed there with later edits. Checking
that by hand took seconds. `supersede_check.py` on a month-old PR first
deepens a shallow clone by thousands of commits (minutes), and the "ready"
bucket would have had a run merge main into a no-op branch. The file list
this already reads carries each file's blob id, so the check costs one local
`git ls-tree` of origin/main.

The obsolete bucket came from the 2026-11-29 process run: 19 of 115 open PRs
edited files main no longer has. Most were October branches carrying 1,400 to
2,800 copies of `gitops/` files from before that tree was deleted (2026-10-30);
others edited a workflow since renamed `priv-*.yml`. The tool listed them as
"ready" or "orphan draft" (merge them), which no run can do: a merge would
resurrect the deleted tree. A PR is obsolete when more than OBSOLETE_SHARE of
the files it modifies are missing on main.

The cancelled bucket came from doc friction on 2026-12-06: PR #21509 was
listed "red" when every check that had not passed was cancelled (a
concurrency group or a starved runner), not failed. "red" sends a run to
classify failures and fix forward; a cancelled-only head needs a re-run of
the cancelled jobs, which costs one API call.

PRs still moving (pushed under 2 h ago, or a draft under 24 h) are left out.
Fork PRs are skipped: they are never merged here (CLAUDE.md, "Public
repository").

PRs that touch a CODEOWNERS path are listed too, marked `owned`. Until
2026-12-06 they were left out on the premise that they waited for the owner's
approval, but the ruleset has `require_code_owner_review: false`
(.github/rulesets/main.json) and agent-hardening.md says "No human in the loop,
anywhere": agents land owned-path PRs after reviewing them as sensitive
(CLAUDE.md, "Ship without review ceremony"). Hiding them hid green bet work:
two sessions on 2026-12-06 found #21432 and #21620 named in `--bets` "Finish
first" and missing here, because an einvoice-pro file sits in CODEOWNERS. The
marker says to read that diff as if a prompt-injected agent wrote it.

    python3 platform/ci/stalled_prs.py          # markdown table
    python3 platform/ci/stalled_prs.py --json

It reads the GitHub REST API the way owner_held_prs.py does (a cloud session's
proxy authenticates it; GITHUB_TOKEN when set). Exit 0 with the list, 2 when
GitHub cannot be read.
"""

from __future__ import annotations

import argparse
import base64
import datetime as dt
import json
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import control_plane_guard as cpg  # noqa: E402
import owner_held_prs as ohp  # noqa: E402

QUIET_READY_H = 2      # land-your-work.md: "branch hasn't moved in 2+ hours"
QUIET_DRAFT_H = 24     # land-your-work.md: "a draft whose branch hasn't moved in 24 hours"

BLOCKER = re.compile(
    r"\bparked\b|do not merge|don't merge|not for merge|\bwip\b|\[in progress\]"
    r"|waiting (?:on|for) the owner|blocked (?:on|by)\b|needs the owner",
    re.I)

ORDER = ["landed", "obsolete", "ready", "unknown merge", "gates missing", "cancelled", "orphan draft", "unfinished", "red", "conflicted", "no checks", "pending", "blocked"]
WHAT = {
    "landed": ("its files are on main already (column: identical/total): read the few that "
               "differ, then close with that evidence; supersede_check.py is the full check "
               "but deepens a shallow clone for minutes on an old PR"),
    "obsolete": ("most files it edits are gone from main (column: gone/edited), e.g. the deleted "
                 "gitops/ tree or a workflow renamed priv-*.yml, so a merge would bring them back: "
                 "re-land any live part on today's main as a new PR, or close it with that evidence"),
    "ready": ("read the diff (scope, disclaimer, usage tracking), then merge; "
              "a head quiet for days: merge main in first so CI runs on today's tree"),
    "gates missing": ("green, but a required gate never reported on the head (column: missing), "
                      "so the merge would 405: if the latest pull_request_target runs end in "
                      "startup_failure the gates are down repo-wide (leave it, the owner must fix "
                      "it); otherwise a push fires them: merge main in and push, or, where the "
                      "harness forbids pushing to its branch, re-land it from yours "
                      "(land-your-work.md, 'Ready PRs that stalled')"),
    "orphan draft": "mark ready, merge main in, verify, merge; or close with a reason",
    "unfinished": ("its session died mid-run (run record outcome null): finish what the "
                   "record's track and the last commits name, fill the record, then land; "
                   "marking it ready as-is fails promptctl validate"),
    "cancelled": ("every check that did not pass was cancelled, none failed: re-run them "
                  "(POST repos/<repo>/actions/runs/<run id>/rerun-failed-jobs) or push a merge "
                  "of main, then land it once green"),
    "red": "classify with ci_starvation.py --run <id>; fix forward or close",
    "conflicted": "merge main in and resolve (a conflict is not a reason to close)",
    "no checks": "CI never ran on this head: verify locally or push a merge of main",
    "unknown merge": "green and quiet, but GitHub had not computed mergeability after 4 reads: run again, or merge main in first",
    "pending": "checks still running on a quiet branch: look again later",
    "blocked": "left open on purpose: leave it",
}


def parse_time(s: str) -> dt.datetime:
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))


def checks_state(runs: list[dict]) -> str:
    """'green', 'red', 'cancelled', 'pending' or 'none' for a head commit's
    check runs. Skipped and neutral runs count as passing; timed-out and
    failed ones as red. 'cancelled' means some runs were cancelled and none
    failed: a re-run, not a fix, is what the PR needs."""
    if not runs:
        return "none"
    if any(r.get("status") != "completed" for r in runs):
        return "pending"
    bad = {"failure", "timed_out", "action_required", "startup_failure", "stale"}
    if any(r.get("conclusion") in bad for r in runs):
        return "red"
    if any(r.get("conclusion") == "cancelled" for r in runs):
        return "cancelled"
    return "green"


RULESET = Path(__file__).resolve().parents[2] / ".github" / "rulesets" / "main.json"


def required_checks(path: Path = RULESET) -> list[str]:
    """The required status check names in the committed main ruleset (empty
    when the file is missing or unreadable: then no PR is held back)."""
    try:
        rules = json.loads(path.read_text(encoding="utf-8")).get("rules", [])
    except (OSError, ValueError):
        return []
    return [c["context"] for r in rules if r.get("type") == "required_status_checks"
            for c in r.get("parameters", {}).get("required_status_checks", []) if c.get("context")]


def missing_gates(runs: list[dict], required: list[str]) -> list[str]:
    """The required check names with no check run on this head."""
    have = {r.get("name") for r in runs}
    return [name for name in required if name not in have]


def classify(pr: dict, checks: str, head_time: dt.datetime, now: dt.datetime) -> str | None:
    """The bucket for one same-repo PR, or None while it is still moving.

    `pr` is the single-PR API object (it carries `mergeable`; None means GitHub
    has not computed it yet, which is not a conflict)."""
    text = f"{pr.get('title', '')}\n{pr.get('body') or ''}"
    if BLOCKER.search(text):
        return "blocked"
    quiet_h = (now - head_time).total_seconds() / 3600
    if pr.get("draft"):
        return "orphan draft" if quiet_h >= QUIET_DRAFT_H else None
    if quiet_h < QUIET_READY_H:
        return None
    if pr.get("mergeable") is False:
        return "conflicted"
    return {"green": "ready", "red": "red", "cancelled": "cancelled",
            "pending": "pending", "none": "no checks"}[checks]


LANDED_SHARE = 0.8  # #8720 had 57/62 identical, #8764 26/32


def on_main(files: list[dict], main_blob) -> tuple[int, int] | None:
    """(identical, total) over the files this PR adds or changes: how many
    have the same git blob on main. None when one of them is missing from
    main (work main does not have) or there is nothing to compare."""
    same = total = 0
    for f in files:
        name, sha = f.get("filename", ""), f.get("sha")
        if f.get("status") == "removed" or not sha:
            continue
        blob = main_blob(name)
        if blob is None:
            return None
        total += 1
        same += blob == sha
    return (same, total) if total else None


def landed(counts: tuple[int, int] | None) -> bool:
    return bool(counts) and counts[0] >= LANDED_SHARE * counts[1]


OBSOLETE_SHARE = 0.5  # 2026-11-29: the obsolete PRs had 41/60 to 2750/2755 gone; live ones 2/219


def gone_from_main(files: list[dict], main_blob) -> tuple[int, int] | None:
    """(gone, edited) over the files this PR modifies (not adds, renames or removes):
    how many main no longer has. None when it modifies nothing."""
    edited = [f.get("filename", "") for f in files if f.get("status") in ("modified", "changed")]
    if not edited:
        return None
    return sum(main_blob(name) is None for name in edited), len(edited)


def obsolete(gone: tuple[int, int] | None) -> bool:
    return bool(gone) and gone[0] > OBSOLETE_SHARE * gone[1]


def main_blobs(ref: str = "origin/main") -> dict[str, str]:
    """{path: blob id} for every file on `ref` in this clone ({} without it)."""
    done = subprocess.run(["git", "-C", str(Path(__file__).resolve().parents[2]), "ls-tree",
                           "-r", "--full-tree", ref], capture_output=True, text=True)
    out = {}
    for line in done.stdout.splitlines() if done.returncode == 0 else []:
        meta, _, path = line.partition("\t")
        parts = meta.split()
        if len(parts) == 3 and parts[1] == "blob":
            out[path] = parts[2]
    return out


RUN_RECORD = re.compile(r"^prompts/runs/[^/]+\.json$")


def unfinished_record(files: list[dict], sha: str, record_of) -> str | None:
    """The first run record this PR adds or changes whose `outcome` is still
    null (its session never got to step 3), or None. A record that cannot be
    read or parsed is skipped: the bucket it would have had stands."""
    for f in files:
        name = f.get("filename", "")
        if not RUN_RECORD.match(name) or f.get("status") == "removed":
            continue
        try:
            rec = record_of(name, sha)
        except Exception:
            continue
        if isinstance(rec, dict) and rec.get("outcome") is None:
            return name
    return None


MERGEABLE_TRIES = 4  # GitHub's docs: poll again when `mergeable` is null


def settled_detail(number: int, detail_of, nap=time.sleep, tries: int = MERGEABLE_TRIES) -> dict:
    """The single-PR object, asked again (2 s apart) while `mergeable` is null.

    GitHub computes mergeability lazily, in the background, after the first
    request since the base moved, so a first read on a quiet PR often says
    null. classify() took null for "no conflict": on 2026-11-19 #17310 was
    listed "ready" (merge it) and #10600 "red", and a second read a minute
    later said `mergeable: false, dirty` for both."""
    detail = detail_of(number)
    for _ in range(tries - 1):
        if detail.get("mergeable") is not None:
            break
        nap(2.0)
        detail = detail_of(number)
    return detail


def stalled(prs: list[dict], files_of, detail_of, checks_of, head_time_of, rules,
            now: dt.datetime, record_of=None, main_blob=None, nap=time.sleep,
            required: list[str] = ()) -> list[dict]:
    """Rows for the same-repo open PRs that are not moving, in ORDER then
    oldest first; `owned` counts the CODEOWNERS files a PR changes. `record_of(path, sha)` returns a run
    record's JSON at that commit; without it no PR is marked unfinished."""
    same = [pr for pr in prs if not ohp.is_fork(pr)]
    with ThreadPoolExecutor(max_workers=16) as pool:
        listed = list(pool.map(lambda pr: files_of(pr["number"]), same))
    items = list(zip(same, listed))

    def one(item):
        pr, files = item
        sha = pr["head"]["sha"]
        head_time = head_time_of(sha)
        missing: list[str] = []
        quiet_h = (now - head_time).total_seconds() / 3600
        if pr.get("draft"):  # a draft's bucket needs neither checks nor mergeability
            bucket = classify(pr, "none", head_time, now)
        elif quiet_h < QUIET_READY_H:
            return None  # still moving: skip the costlier calls
        else:
            detail = settled_detail(pr["number"], detail_of, nap)
            runs = checks_of(sha)
            bucket = classify(detail, checks_state(runs), head_time, now)
            missing = missing_gates(runs, list(required)) if bucket == "ready" else []
            if missing:
                bucket = "gates missing"
            elif bucket == "ready" and detail.get("mergeable") is None:
                bucket = "unknown merge"
        if bucket is None:
            return None
        record = None
        if bucket != "blocked" and record_of is not None:
            record = unfinished_record(files, sha, record_of)
            if record:
                bucket = "unfinished"
        counts = gone = None
        if bucket not in ("blocked", "unfinished") and main_blob is not None:
            counts = on_main(files, main_blob)
            gone = gone_from_main(files, main_blob)
            if landed(counts):
                bucket = "landed"
            elif obsolete(gone):
                bucket = "obsolete"
            else:
                gone = None
        owned = sum(1 for f in files if cpg.owners_for(f["filename"], rules))
        return {"number": pr["number"], "title": pr.get("title", ""), "bucket": bucket,
                "draft": bool(pr.get("draft")), "created_at": pr.get("created_at", ""),
                "quiet_hours": round(quiet_h, 1), "branch": pr["head"].get("ref", ""),
                **({"owned": owned} if owned else {}),
                **({"record": record} if record else {}),
                **({"missing": missing} if bucket == "gates missing" else {}),
                **({"on_main": f"{counts[0]}/{counts[1]}"} if counts else {}),
                **({"gone": f"{gone[0]}/{gone[1]}"} if gone else {})}

    with ThreadPoolExecutor(max_workers=16) as pool:
        rows = [r for r in pool.map(one, items) if r]
    rows.sort(key=lambda r: (ORDER.index(r["bucket"]), r["created_at"], r["number"]))
    return rows


def render(rows: list[dict]) -> str:
    if not rows:
        return "No stalled PRs: nothing for another session to land.\n"
    out = [f"{len(rows)} open PR(s) have stopped moving "
           "(land-your-work.md, \"Other agents' unlanded work is yours too\"). "
           "[owned N]: N files in CODEOWNERS; review that diff as sensitive, as if a "
           "prompt-injected agent wrote it (CLAUDE.md, \"Ship without review ceremony\").", ""]
    for bucket in ORDER:
        group = [r for r in rows if r["bucket"] == bucket]
        if not group:
            continue
        out += [f"## {bucket} ({len(group)}): {WHAT[bucket]}", "",
                "| PR | quiet | title |", "|---|---|---|"]
        for r in group:
            q = r["quiet_hours"]
            quiet = f"{q:.0f} h" if q < 48 else f"{q / 24:.0f} d"
            title = r['title'].replace('|', '/')
            if bucket == "landed":
                title += f" ({r['on_main']} identical on main)"
            elif bucket == "obsolete":
                title += f" ({r['gone']} edited files gone from main)"
            elif bucket == "gates missing":
                title += f" (missing: {', '.join(r['missing'])})"
            if r.get("owned"):
                title = f"[owned {r['owned']}] {title}"
            out.append(f"| #{r['number']} | {quiet} | {title} |")
        out.append("")
    return "\n".join(out)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--json", action="store_true", help="print rows as JSON")
    args = ap.parse_args(argv)
    rules = cpg.parse_codeowners(cpg.CODEOWNERS.read_text())
    repo = ohp.REPO
    blobs = main_blobs()
    try:
        prs = ohp.pages(f"/repos/{repo}/pulls?state=open")
        rows = stalled(
            prs,
            files_of=lambda n: ohp.pages(f"/repos/{repo}/pulls/{n}/files", limit=30),
            detail_of=lambda n: ohp.get(f"/repos/{repo}/pulls/{n}"),
            checks_of=lambda sha: ohp.get(
                f"/repos/{repo}/commits/{sha}/check-runs?per_page=100").get("check_runs", []),
            head_time_of=lambda sha: parse_time(
                ohp.get(f"/repos/{repo}/commits/{sha}")["commit"]["committer"]["date"]),
            rules=rules,
            now=dt.datetime.now(dt.timezone.utc),
            record_of=lambda path, sha: json.loads(base64.b64decode(
                ohp.get(f"/repos/{repo}/contents/{path}?ref={sha}")["content"])),
            main_blob=blobs.get if blobs else None,
            required=required_checks(),
        )
    except Exception as e:  # network, proxy, rate limit
        print(f"stalled_prs: could not read GitHub ({e}); {ohp.unreadable_hint(e)}", file=sys.stderr)
        return 2
    print(json.dumps(rows, indent=2) if args.json else render(rows), end="\n" if args.json else "")
    return 0


if __name__ == "__main__":
    sys.exit(main())
