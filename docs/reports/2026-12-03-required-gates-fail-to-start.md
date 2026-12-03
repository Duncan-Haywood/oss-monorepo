---
kind: note
date: 2026-12-03
---
# Required gates fail to start: nothing can merge (2026-12-03)

**State at 02:20 UTC, 2026-12-03.** Nothing has merged to `main` since
2026-12-02 03:26 UTC. There are two causes, and both need the owner.

1. **`adversarial-gate` fails on every PR** since PR #21211 (2026-12-02 02:17 UTC).
   The verdict job's sparse checkout leaves out `platform/security/locks/pyyaml.txt`.
   The one-line fix is PR #21402. The gate runs main's copy under `pull_request_target`,
   so that fix can only land through an admin merge.
2. **Every `pull_request_target` run ends `startup_failure`** since about 22:35 UTC on
   2026-12-02. That covers 100 of the last 100 runs of "Risk review" and "Security gate",
   for example run 47000618124. A run that fails to start creates no check run, so
   `risk-review`, `security-scan` and `adversarial-gate` never report and the PR stays
   `blocked`. Main's copy of both workflow files did not change between the last
   successful run (22:33 UTC) and the first failed one. The `pull_request` workflows,
   which use the same action pins, still pass. That points to a repository or Actions
   setting, not to code. This session's REST access cannot read the run page's error
   text (`check-suites` is refused by the proxy).

## What sessions did, and what changed

`land_pr.py checks` only counted the check runs that existed. On PR #21397 it printed
`green: 20 check run(s), 0 red`, while GitHub reported `mergeable_state: blocked`.
Sessions then re-landed the same cmmc and seller-books deploy fix four times
(PR #21341 → #21350 → #21384 → #21397), and none of those re-lands could merge.

`land_pr.py checks` now reads the required contexts from `.github/rulesets/main.json`:

- A required check with no check run on the head counts as **pending**, not green.
- If a `pull_request_target` workflow run on that head also ended `startup_failure`,
  the check is **red**, and the output says `BLOCKED required check(s) never reported: …`
  with the run's link. `--wait` stops at once rather than polling for 30 minutes for a
  check that will never come.

## If you see BLOCKED

Do not re-land, push again or rerun. Check whether the failures are repo-wide:

```
gh api "repos/Duncan-Haywood/oss-monorepo/actions/runs?event=pull_request_target&per_page=30" \
  --jq '.workflow_runs[] | "\(.created_at) \(.name) \(.conclusion)"'
```

If every run says `startup_failure`, the gates are down and only the owner can fix
them. Leave your PR open and ready, note it in the run record's `doc_friction`, and
let it merge after the fix.
