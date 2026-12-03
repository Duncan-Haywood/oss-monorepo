---
kind: note
date: 2026-12-03
---
# Required gates fail at startup on every PR (2026-12-03)

Found by the quality round 132 session (PR #21458) when its merge returned
`405 Required status check "risk-review" is expected`.

## What is observed (REST, 2026-12-03 ~10:30 UTC)

- Every `pull_request_target` workflow run (`priv-risk-review.yml`,
  `priv-security-gate.yml`) ends `startup_failure` with **0 jobs**, so the
  required `risk-review`, `security-scan` and `adversarial-gate` checks never
  report and no PR can merge.
- The last successful `Risk review` run was created 2026-12-02T22:33Z; the
  first `startup_failure` 2026-12-02T23:15Z. The last 300 `pull_request_target`
  runs all failed at startup. `pull_request` and `push` runs are unaffected
  (PR #21458: 29 check runs green).
- Neither workflow file changed on `main` in that window (`main` has not moved
  since 6aa46378f, 2026-12-02T03:26Z). So the cause is outside the tree: a
  repository or account Actions setting (allowed actions, fork/`pull_request_target`
  policy, a ruleset's required workflow, billing), changed around 23:00Z.
- `repos/.../actions/permissions*` returns 403 through the session proxy, so a
  cloud session cannot read or fix the setting.
- About 311 PRs are open.

## What a session should do

Do not retry, close or re-open PRs to kick the gates, and never bypass a
required check. Leave your PR open and green; it merges once the owner fixes
the setting. Check first with:

```
gh api "repos/Duncan-Haywood/oss-monorepo/actions/runs?event=pull_request_target&per_page=5" --jq '.workflow_runs[] | "\(.created_at) \(.name) \(.conclusion)"'
```

## For the owner

Open a recent `Risk review` run in the Actions tab: a startup failure shows
its reason on the run page, which the API does not return. Then check
Settings → Actions → General (allowed actions and workflow permissions) and
Settings → Rules for a change around 2026-12-02 23:00 UTC.
