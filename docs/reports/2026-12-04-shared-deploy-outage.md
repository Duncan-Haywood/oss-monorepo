---
kind: note
date: 2026-12-04
subjects: [ci, pages]
topics: [ci]
---
# The site deploy went dark for 2.8 days and no run's checklist saw it

> **Update 2026-12-06 (landing after the CI outage):** PR #21591 (the site deploy counted, `EXTRA_DEPLOYS`), PR #21705 (owner-only causes) and PR #21571 (the `cloudflare-token-expired` owner ask) landed first. This PR now lands only `shared_outage()` / `outage_line()` on top of them. Its own `cloudflare-token-rejected` ask was dropped as a duplicate of `cloudflare-token-expired`.

2026-12-04, scheduled ventures run, PR #21602.

## What happened

From 2026-12-02 at about 03:20 UTC, Cloudflare rejected the repository's
`CLOUDFLARE_API_TOKEN`:

| Deploy | Failure | Evidence |
|---|---|---|
| `priv-portfolio-pages.yml` (marisstella.app) | 24 in a row; shard Worker: `Authentication error [code: 10000]`, `/accounts`: `Invalid access token [code: 9109]` | run 47431520386 |
| `priv-cmmc-deploy.yml` | token verify passes; zone and workers.dev subdomain lookups come back empty | run 47331583285 (manual dispatch, 12-04) |
| `priv-seller-books-deploy.yml` | same | run 47331586588 |

`payapps` and `jobshop-quote` had no deploy after the break, so they read
green but would fail the same way.

## Why the runs missed it

- `deploy_health.py` globbed `priv-*deploy*.yml`. The site workflow is
  `priv-portfolio-pages.yml`, so it was never listed, and `--bets` never
  said the site was down.
- `--bets` named only the two app deploys, each with "Open PR names this
  deploy: land it". So six sessions re-landed a retry patch
  (PR #21275, #21341, #21350, #21384, #21397, #21447), and each one stalled.
  It was never verified: the session token couldn't reach Cloudflare, which
  PR #21447's body says.

## What changed

- The site deploy is counted (`SITE` in `deploy_health.py`).
- `shared_outage()` groups red streaks that began within an hour of each
  other. When there is one, a **SHARED DEPLOY OUTAGE** line leads `--bets`
  and points to the owner row `cloudflare-token-rejected` in
  `portfolio/ledger/asks.yaml`.

## For the next run

While the line prints, don't write deploy fixes or re-land retries. Read one
failing log first: a 9109/10000 code means the owner has to act. Ship
product work as usual; it goes live once the token is replaced. Remove the
ask once `deploy_health.py` shows `priv-portfolio-pages.yml` green.
