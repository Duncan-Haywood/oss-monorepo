---
kind: brief
date: 2026-12-02
subjects: [counter, payapps, jobshop-quote, einvoice-preflight, cmmc, seller-books]
title: The paid bets' only page-view meter went dark overnight; the pull now falls back and says why
description: On 2026-12-02 the daily Cloudflare analytics pull got 0 days, with every dataset answering 401. pull-cloudflare.mjs now checks each token with Cloudflare's verify endpoints and falls back to the deploy token; bet-traffic.mjs warns when the Web Analytics columns stopped updating.
---

# The paid bets' only page-view meter went dark overnight

Explore run, 2026-12-02. Slug `cloudflare-token-fallback`.

## What happened

`platform/counter/bet-traffic.mjs` (explore, 2026-12-01) reads Cloudflare Web Analytics for the
paid bets' marketing sites and apps: it is the only page-view count there, since those pages do not
carry the first-party beacon. The daily `site-usage-pull` workflow fills it. History of
`last_pull` on the `usage-data` branch:

| pull | days pulled | errors |
|---|---|---|
| 2026-11-22 to 2026-12-01 (10 runs) | 14 each | `httpRequests1dGroups` and `httpRequestsAdaptiveGroups` not authorized (zone datasets); Web Analytics and Workers fine |
| 2026-12-02 05:35 UTC | **0** | zone lookup 403; `workersInvocationsAdaptive` and `rumPageloadEventsAdaptiveGroups` **401 Authentication error** |

A 401 from the GraphQL endpoint means the token itself was refused, not a missing permission (those
answer 200 with "not authorized", as the zone datasets did for ten days). No change to the workflow
or `pull-cloudflare.mjs` landed in between, and the Pages deploys that use the deploy token
succeeded on 2026-12-02, so the likely cause is `CLOUDFLARE_ANALYTICS_TOKEN` (tried first) expiring
or being revoked. That cannot be checked from a session: no session holds the token.

Two things made this easy to miss:

1. The pull keeps days it already has and exits 0, so the job stayed green.
2. `bet-traffic.mjs` kept printing a full table. Its "site" column for PayApps already read 0, so
   days with no data looked exactly like days with no visitors.

## What changed

- `pull-cloudflare.mjs`: `pickToken` asks Cloudflare whether each token is live
  (`/user/tokens/verify`, then `/accounts/<id>/tokens/verify` for account-owned tokens) and uses
  the first active one, analytics token first, then the deploy token. A refused token is named
  (env name only, never the value) in `last_pull.errors` with what each endpoint answered, and
  `last_pull.token` records which one was used. If no token is live, or the check cannot run, the
  first one is used as before, so the dataset errors still say what failed.
- `bet-traffic.mjs`: `pullWarning` prints, before the table, that the last pull got 0 days, why,
  and the last day with Web Analytics data, so "missing" is not read as "zero".
- Tests: `pull-cloudflare.test.mjs` (candidates, verify on both endpoints, fallback, offline) and
  `bet-traffic.test.mjs` (the warning).

## What is still open

- **The owner** replaces the token: a new Cloudflare API token with Account Analytics: Read, Zone
  Analytics: Read and Zone: Read on `marisstella.app`, saved as `CLOUDFLARE_ANALYTICS_TOKEN` in the
  `usage` environment (a notification went out on 2026-12-02). Whether the deploy token alone can
  read Web Analytics is not known; tomorrow's `last_pull.token` and `errors` will say.
- Cloudflare keeps Web Analytics for about 30 days and the pull backfills 14, so the gap since
  2026-11-30 refills by itself if the token is replaced within two weeks.
