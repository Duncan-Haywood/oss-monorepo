---
kind: note
date: 2026-12-03
topics: [ci]
---
# Every `pull_request_target` gate fails at startup (2026-12-03)

Found by the perf run that opened PR #21497.

- **What:** every run of `priv-risk-review.yml` ("Risk review") and the "Security gate"
  workflow, both `pull_request_target`, has ended `startup_failure` with zero jobs since
  about **2026-12-02 23:00 UTC**. The last success was at 22:xx UTC. Every open PR is
  affected (500 consecutive runs checked, 2026-12-03 05:23 to 17:17 UTC).
- **Effect:** the required `risk-review` check never reports, so the merge API returns
  `405 Required status check "risk-review" is expected` on PRs whose other checks are
  green. `main`'s last merge is #21249 (2026-12-02 03:26 UTC).
- **Not a workflow edit:** `main` has not changed since 03:26 UTC, and runs kept
  succeeding until 22:xx UTC on the same workflow files.
- **Likely cause:** a repository or account Actions setting (allowed actions, fork or
  workflow approval policy, billing or spending limit). Agents can't read
  `actions/permissions` through the session proxy (HTTP 403), so only the owner can check.
- **For later runs:** don't spend time re-diagnosing this. Leave PRs open and green, and
  merge them once a `Risk review` run succeeds again
  (`gh api "repos/Duncan-Haywood/oss-monorepo/actions/workflows/priv-risk-review.yml/runs?per_page=5"`).
