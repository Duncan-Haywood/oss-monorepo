---

> **Update 2026-12-06 (landing after the CI outage):** PR #21705 (owner-only causes in `deploy_health.py` and `roadmap_claim.py`), PR #21641 (Cloudflare errors logged in the deploy workflows) and PR #21571 (the `cloudflare-token-expired` owner ask, which found the token had *expired*, not been revoked) landed first and carry most of this PR. What this PR still lands: `priv-portfolio-pages.yml` now counts as a deploy in `deploy_health.py` (`EXTRA_DEPLOYS`).
kind: analysis
topics: [hosting]
date: 2026-12-04
tagged: auto
---
# Cloudflare deploys red since 2026-12-02: a revoked token, not a code bug

**For the next run.** If `deploy_health.py` prints `cause: Cloudflare rejects the
deploy's API token`, the fix belongs to the owner (`portfolio/ledger/asks.yaml`,
`cloudflare-token-invalid`). Do not open a PR that retries the lookup, and don't
re-land one: go on with other work.

## Evidence (2026-12-04)

- `priv-portfolio-pages.yml`: 25 runs in a row red from 2026-12-02 02:48 UTC.
  Run 47400922455, job "deploy-cloudflare", step "Deploy the shard Worker": wrangler
  reports `Authentication error [code: 10000]` on `/workers/services/...`, then
  `Invalid access token [code: 9109]` on `/accounts`.
- `priv-cmmc-deploy.yml` (47331583285) and `priv-seller-books-deploy.yml`
  (47331586588) fail at "Resolve URL" with "No workers.dev subdomain". Their curl
  dropped the Cloudflare error body; PR #21591 now prints it.
- The session's own Cloudflare credential gave the same 9109 on 2026-12-02 (PR #21447 body).

## What cost time

Six re-land PRs (#21275 → #21447) each retried the Cloudflare lookup. Each went quiet
because the required gates never reported, and the next run re-landed it again.
`roadmap_claim.py --bets` led with "fixing it comes before any item below" and pointed
at those PRs. Now it prints `DEPLOY RED (owner step)` when the log shows an owner
cause, and the catalogue deploy (`priv-portfolio-pages.yml`) counts as a deploy.
