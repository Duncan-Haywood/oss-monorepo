---
kind: note
date: 2026-12-03
---
# Merge gates down: what `--bets` and `deploy_health.py` now say (2026-12-03)

**State at 04:00 UTC, 2026-12-03.** The last 79 `pull_request_target` runs of
"Risk review" and of "Security gate" each ended `startup_failure` (from about
22:35 UTC on 2026-12-02; both together since 23:18). A run that fails to start
creates no check run, so the required `risk-review`, `security-scan` and
`adversarial-gate` checks never report, every PR stays `mergeable_state: blocked`,
and nothing has merged to `main` since 2026-12-02 03:26 UTC. Main's copies of
both workflow files did not change across the switch, and the `pull_request`
workflows (same action pins) still pass, so the cause is a repository or
Actions setting that only the owner can see and change. PR #21413 has the full
diagnosis and makes `land_pr.py checks` report the missing checks.

## What was wrong in the routing

`roadmap_claim.py --bets`, the first thing a venture run reads, kept leading
with "Finish first: 50 open bet PR(s) quiet 2+ h. Landing one ... ships
finished work", and with DEPLOY RED pointing at the open fix PR. So runs
re-landed: the cmmc and seller-books deploy fix went PR #21341 → #21350 →
#21384 → #21397 with no way to merge any of them, each re-land a fresh branch,
a fresh CI run and another PR in the stuck queue.

## What changed

- `platform/ci/deploy_health.py`: `gates_down()` reads the last 100
  `pull_request_target` runs of each gate workflow (one REST call each, the
  same anonymous or token read as the deploy check). The gates count as down
  only when **every** gate is on a streak of at least 5 `startup_failure`
  runs; an ordinary `failure` (a finding) is the gate working and breaks the
  streak, and cancelled or queued runs are skipped. Any read error returns
  "not down". The CLI prints a GATES DOWN line and exits 1.
- `platform/ci/roadmap_claim.py --bets`: prints GATES DOWN after the DEPLOY RED
  lines and leaves out "Finish first" while it lasts, saying not to re-land,
  rerun or push again, and to build one item, open its PR ready, record the
  run and leave it to merge after the fix.
- Tests: 4 in `test_deploy_health.py`, 2 in `test_roadmap_claim.py`; the
  `--bets` test harness patches the new call so it stays hermetic.

## If you see GATES DOWN

Check it is still repo-wide:

```
gh api "repos/Duncan-Haywood/oss-monorepo/actions/runs?event=pull_request_target&per_page=30" \
  --jq '.workflow_runs[] | "\(.created_at) \(.name) \(.conclusion)"'
```

Then do one piece of real work, open its PR ready for review, commit the run
record, and say in `doc_friction` that the PR waits on the gates. Do not merge
around the required checks.
