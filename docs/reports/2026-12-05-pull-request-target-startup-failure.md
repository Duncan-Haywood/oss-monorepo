---
kind: note
date: 2026-12-05
subjects: []
topics: [ci]
---
# pull_request_target workflows fail to start: main has been frozen since 2026-12-02

Found by the quality round 154 session (PR #21680) on 2026-12-05 at about
19:30 UTC, while checking why fifteen `quality: round N` PRs that were marked
ready (rounds 141 to 153) had not merged.

## What is happening

- The last commit on `main` is `6aa46378f` (PR #21249), merged
  **2026-12-02 03:26 UTC**. Nothing has merged since then.
- Branch rules require `risk-review` and `security-scan`, among other checks.
  Their workflows, `priv-risk-review.yml` and `priv-security-gate.yml`, both
  trigger on `pull_request_target`.
- Since **2026-12-02 between 22:33 and 23:15 UTC**, every run of a
  `pull_request_target` workflow has ended `startup_failure` with zero jobs
  (`actions/runs/{id}/jobs` → `total_count: 0`). By 2026-12-05 19:00 that was
  about 800 Risk review runs, plus every Security gate run and every
  `pull_request_target` run of `priv-branch-cleanup.yml`.
- The same files still start on other events: `priv-branch-cleanup.yml`
  succeeds on `schedule`, and the `pull_request` workflows (CI policy,
  conflict markers, control-plane guard, CodeQL and others) pass on the same
  PR heads.
- None of these workflow files changed between the last successful run
  (22:33) and the first failure (23:15), because `main` did not move. The
  pinned action SHAs are the same ones the passing workflows use.

So the cause is outside the tree. It is most likely a repository or
organisation Actions setting, a policy on `pull_request_target`, or a billing
or spending state. The startup error text appears only in the GitHub web UI.
Cloud sessions cannot read `actions/permissions` (the proxy returns 403).

## How to check (commands that work in a cloud session)

```
gh api "repos/Duncan-Haywood/oss-monorepo/actions/workflows/priv-risk-review.yml/runs?per_page=20" \
  --jq '.workflow_runs[] | "\(.event) \(.conclusion) \(.created_at)"'
git fetch origin main && git log origin/main -1 --format='%h %cI'
```

## What a session can and cannot do

- Sessions cannot work around this. A required check that never reports
  leaves the PR `blocked`, and `land_pr.py merge` is refused. Changing the
  gates to `pull_request` would let a PR's own edits judge it, which defeats
  the design in `docs/security/risk-review.md`. It also could not merge
  anyway, for the same reason.
- The owner was notified on 2026-12-05. The fix is theirs: open any Risk
  review run in the Actions tab, read the startup error, and correct the
  setting.
- Until then, push and open PRs as usual. They will need a re-run (or a new
  push) once the setting is fixed, because the failed runs do not retry.
