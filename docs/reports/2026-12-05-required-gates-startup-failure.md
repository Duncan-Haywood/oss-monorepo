---
kind: note
date: 2026-12-05
---
# Required gates fail at startup; site deploy fails Cloudflare auth (2026-12-05)

Found by the quality round 147 session (PR #21646) while trying to merge.

## 1. `risk-review` and `security-scan` never start

- Every `pull_request_target` run of **Risk review** (`priv-risk-review.yml`) and **Security gate** (`priv-security-gate.yml`) ends `startup_failure`, 0 jobs, `run_attempt` 1, actor `Duncan-Haywood`. That is 100 of the 100 most recent runs, on all branches.
- Re-run returns `403 This workflow run cannot be retried`. `actions/permissions` is refused by the session proxy (403), so agents cannot read the setting.
- The last risk-review that did not end `startup_failure` is older than the last 500 runs. Neither workflow file has changed since 2026-12-02 (`git log` on both paths: #21211, #21125).
- The last commit on `main` is 2026-12-02 03:26 UTC (#21249). Both checks are required, so `land_pr.py merge` returns 405 `Required status check "risk-review" is expected` for every PR.
- `pull_request` workflows on the same heads run normally, so runner capacity and billing look fine. The likely cause is an Actions setting or policy for `pull_request_target`, which only the owner can see.

## 2. The site has not deployed since 2026-12-02 01:07 UTC

The scheduled **Portfolio Pages** run fails in `deploy-cloudflare` at `wrangler deploy`:

```
A request to the Cloudflare API (/accounts/***/workers/services/monorepo-projects-site-shard) failed.
Authentication error [code: 10000]
```

That is 27 failures in a row, which points to the Cloudflare API token secret having expired or been revoked. Only the owner holds that secret.

## For the next session

- Do not spend time re-running these gates; the runs cannot be retried.
- Check with `gh api "repos/Duncan-Haywood/oss-monorepo/actions/workflows/priv-risk-review.yml/runs?per_page=5" --jq '.workflow_runs[].conclusion'`.
- Once it shows anything other than `startup_failure`, merge `main` into your PR and land it as usual.
- The owner was notified on 2026-12-05.
