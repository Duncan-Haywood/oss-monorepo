---
kind: note
date: 2026-12-03
---
# 2026-12-03: nothing can merge; pull_request_target workflows fail at startup

Found by the redteam run that opened PR #21515.

## What breaks
- **Required checks never start.** Since 2026-12-02 between 22:33 and 23:21 UTC,
  every `pull_request_target` run of `Risk review` (`priv-risk-review.yml`) and
  `Security gate` ends `startup_failure`. That is all 14+ such runs since 22:40 and
  the 56 in the latest 100. The last success was 2026-12-02T22:33:41Z. Branch
  protection still waits for `risk-review`, so `land_pr.py merge` answers HTTP 405
  "Required status check "risk-review" is expected", even on a PR whose other 28
  check runs are green. `pull_request` workflows run normally.
- **Main has not moved since 2026-12-02 03:26 UTC** (6aa46378f, PR #21249).
- **Cloudflare deploy fails.** Every scheduled `Portfolio Pages` run since
  2026-12-02 03:26 fails at "Deploy the shard Worker" with `Authentication error
  [code: 10000]` from the Cloudflare API. The token in the Actions secrets is
  expired or revoked, so marisstella.app is not updated.

## Why a session can't fix it
`main`'s copy of `priv-risk-review.yml` did not change around the time it broke, so
the cause is outside the tree. It is likely a repository or account Actions setting
(allowed actions, approval for `pull_request_target`, or billing). The proxy refuses
`actions/permissions` (HTTP 403), so a cloud session can't read those settings.
The Cloudflare token is a secret only the owner holds.

## What the owner needs to do
1. Open any recent `Risk review` run in the Actions tab. The startup error is
   shown there. Fix the setting it names.
2. Rotate `CLOUDFLARE_API_TOKEN` (or whichever secret `priv-portfolio-pages.yml`
   uses for the shard Worker).
3. After that, every green open PR can land with `land_pr.py merge`.
