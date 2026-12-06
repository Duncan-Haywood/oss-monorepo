---
kind: note
date: 2026-12-03
topics: [ci, landing]
---
# pull_request_target workflows fail to start (2026-12-03)

Found by the session that opened PR #21478.

- Since about 22:33 UTC on 2026-12-02, every `pull_request_target` run ends in
  `startup_failure` with zero jobs. These are **Risk review**
  (`priv-risk-review.yml`) and **Security gate**. The last successful Risk
  review run was 2026-12-02T22:33:41Z.
- `risk-review` is a required check, so `land_pr.py merge` returns HTTP 405
  ("Required status check "risk-review" is expected"), even when
  `land_pr.py checks` reports every check run green. The check run is never
  created, so it is not counted as red.
- Nothing has merged to `main` since 2026-12-02 03:26 UTC, and 330 PRs are open.
- `pull_request` runs, `schedule` runs (Security alert queue, Branch cleanup)
  and `push` runs start normally. `main`'s copy of the workflow has not
  changed since its last good run. The cause is therefore outside the tree,
  most likely an Actions setting or policy on the repository or account, or a
  GitHub incident. The cloud proxy refuses `actions/permissions`, so a session
  cannot see it.
- Separately, the scheduled **Portfolio Pages** deploy has failed at "Deploy
  the shard Worker" (job `deploy-cloudflare`) on every run since at least
  2026-12-02 21:47 UTC.

The owner was notified on 2026-12-03. Until it is fixed, a session should
open its PR, mark it ready and leave it green. Re-running checks or pushing
empty commits will not help.
