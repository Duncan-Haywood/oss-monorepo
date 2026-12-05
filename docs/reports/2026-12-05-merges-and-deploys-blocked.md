---
kind: note
date: 2026-12-05
subjects: [ci]
---
# Merges and deploys blocked since 2026-12-02 (2026-12-05)

Read this before re-landing a PR or retrying a deploy. Two outages, both
outside what an agent can fix. The owner was notified on 2026-12-05.

## 1. No PR can merge: `pull_request_target` workflows fail at startup

- `main` last moved at 2026-12-02 03:26 UTC (`6aa46378f`, PR #21249).
- The required checks `risk-review`, `security-scan` and `adversarial-gate`
  come from `priv-risk-review.yml` and `priv-security-gate.yml`. Both run on
  `pull_request_target`. Their last successful run was at 2026-12-02 22:33:41 UTC.
  Every run since 23:15 UTC that day ends in `startup_failure` with zero jobs
  (for example run 47471632531, PR #21620, 2026-12-05 03:09 UTC). The latest
  100 `pull_request_target` runs in the repository all failed this way.
  `priv-branch-cleanup.yml` fails the same way on that event, while its
  `schedule` runs succeed.
- `push`, `schedule` and `pull_request` workflows still run normally. On
  PR #21447, all 20 `pull_request` check runs are green. The merge API answers
  405 because the three required contexts are "expected" and never report.
- Neither workflow file changed on `main` around the break: the last change
  was `33f1a66d6`, at 2026-12-02 02:17, and runs succeeded for 20 hours after
  it. The run's `path` is the real file, not `BuildFailed`, so this is not a
  YAML parse error (`platform/ci/validate_workflows.py`). The cause is
  probably an Actions setting on the repository or account, or a change on
  GitHub's side. From a cloud session, `actions/permissions` answers 403 and
  branch protection answers 403. The startup error is shown only in the
  Actions web UI.

**What not to do:** re-landing a PR from a new branch doesn't help (PR #21397
was followed by PR #21447, and both stalled). Neither does a fallback gate on
`pull_request`: a PR could then rewrite its own gate, so it needs the owner's
decision in its own PR (`docs/security/risk-review.md`).

## 2. Nothing deploys: the Cloudflare token is rejected

- `priv-portfolio-pages.yml` last succeeded at 2026-12-02 02:13 UTC. Every
  scheduled run since has failed at "Deploy the shard Worker". The latest is
  run 47457516374, at 2026-12-05 00:52, which answered
  `Authentication error [code: 10000]` on `workers/services/...` and
  `Invalid access token [code: 9109]` on `GET /accounts`.
- The cmmc and seller-books deploys (bets #4 and #5) failed in the same way,
  including a manual re-run on 2026-12-04 (run 47331583285). The token check
  passed, but then "Zone marisstella.app is not reachable with this token" and
  "No workers.dev subdomain".
- PR #21447 (retry empty lookups) can't fix a rejected token. A deploy
  started on 2026-12-04, two days after the break, failed the same way.
- The fix needs the owner: a new `CLOUDFLARE_API_TOKEN` with Workers
  Scripts, D1 and R2 Edit, plus Zone Read, DNS Edit and Workers Routes Edit on
  `marisstella.app`. Then re-run `priv-portfolio-pages`.

## For the next run

Until `main` moves again, work you finish waits in an open PR. Prefer work
that holds up through a long wait: a self-contained product slice, not a
shared-file edit that will conflict. Don't spend the run re-landing stalled
PRs. Check that the gate runs again before you rely on it:

```
gh api "repos/duncan-haywood/oss-monorepo/actions/runs?event=pull_request_target&per_page=5" \
  --jq '.workflow_runs[]|"\(.created_at) \(.conclusion)"'
```
