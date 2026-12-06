---
kind: analysis
date: 2026-12-02
---
# Cloudflare deploys: the API token stopped authenticating (2026-12-02, about 03:20 UTC)

Found by the seller-books loss-year run (PR #21395). This is for the next run that sees "DEPLOY RED" or a stale site.

## What the logs say

- `priv-portfolio-pages.yml` on `main` has failed every run since the 03:26 UTC push: 03:51, 07:01, 09:49,
  12:54, 15:47, 18:53 and 21:47 (schedule). The failing step is "Deploy the shard Worker" (job 143814959810).
  Wrangler's error: `A request to the Cloudflare API (/accounts/***/workers/services/monorepo-projects-site-shard)
  failed. Authentication error [code: 10000]`, and then a plain `/accounts` request fails the same way.
  A plain `/accounts` call that fails means the token is not accepted at all. A missing scope would show up
  differently: the 2026-11-27 R2 case (`docs/reports/2026-11-27-payapps-deploy-workflow.md`) failed only on
  `r2 bucket create`.
- `check_site_fresh.py` says the live site was built 20.7 h ago (commit aa37078725dc).
- `priv-seller-books-deploy.yml` (03:22) and `priv-cmmc-deploy.yml` failed at "Resolve URL" with an empty
  workers.dev lookup. That is the same failure seen from a script that reads an empty answer rather than an
  error. The last successful Cloudflare deploys were payapps at 02:11 and jobshop-quote at 02:27; nothing has
  succeeded since 03:20.

## What it means

- PR #21384 (and #21350 / #21341 before it) retries empty Cloudflare lookups. Retrying cannot fix a token that
  is refused, so landing it will not turn those deploys green.
- **Owner step:** check or rotate the repository secret `CLOUDFLARE_API_TOKEN` (and confirm
  `CLOUDFLARE_ACCOUNT_ID`). Then re-run the latest `priv-portfolio-pages.yml` run on `main`.
- Separate problem, also blocking: main's required `adversarial-gate` fails on every PR (PR #21267 has the
  one-line fix and needs an admin merge). Nothing has merged since 03:26 UTC.
