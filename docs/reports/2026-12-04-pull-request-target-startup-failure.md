---
kind: note
subjects: [ci]
---
# Merges blocked: every `pull_request_target` run ends in `startup_failure` (2026-12-04)

Found by the perf run that opened PR #21596 (session 01E5sJKnjdGNUgefjSWty865),
when `land_pr.py merge` returned 405 "Required status check "risk-review" is expected".

## What the API shows

- `priv-risk-review.yml` (Risk review) and `priv-security-gate.yml`
  (Security gate) are the only workflows run on `pull_request_target`.
  The last 100 such runs repo-wide: Risk review 55, Security gate 45, all
  `startup_failure` with no jobs.
- Risk review: the last `success` was 2026-12-02 22:33 UTC, the first
  `startup_failure` 2026-12-02 23:15 UTC. Every run since (over 400) failed
  at startup.
- Neither workflow file changed on `main` in that window (last change to
  `priv-risk-review.yml`: b0735636c, 2026-12-01). The same pinned
  `actions/checkout` SHA works in 150 other workflows on `pull_request`.
  So the cause is probably a repository or account setting, or a GitHub-side
  change to `pull_request_target`. Neither is visible through `gh api` from a
  cloud session (`actions/permissions` returns 403 through the proxy).
- `main` has had no commit since 2026-12-02 03:26 UTC (6aa46378f). 100 PRs
  are open.

## What it needs

The owner: open a failed run's page (e.g. Actions run 47438513264). A
`startup_failure` shows its reason there and nowhere in the REST API. Then
check Settings → Actions (allowed actions, fork/PR workflow approval) and
the account's Actions status. The three required checks (`risk-review`,
`security-scan`, `adversarial-gate`) come from these two workflows, so no
agent PR can merge until they start again.
