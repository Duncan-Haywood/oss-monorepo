---
kind: note
date: 2026-11-29
subjects: [payapps, cmmc, jobshop-quote, seller-books, measurement]
---
# The paid bets' sites had no page-view count anyone read (2026-11-29)

## What was found

`site-visits.json` on the `usage-data` branch (34 days, 2026-10-24 to 2026-11-28) records **zero**
page loads for `/payapps/`, `/cmmc/`, `/jobshop/` and `/seller-books/`, against 50 to 125 a day for the
catalogue's free tools. That zero is structural, not a reading:

- The first-party beacon lives in `pf-site.js`, which only catalogue-chrome pages load. The bet sites
  are copied in "without the catalogue chrome" (`platform/pages/cmmc-site.mjs` and siblings); the live
  pages load only `pf-theme.js` (checked with curl on 2026-11-29).
- The apps (`payapps.marisstella.app`, `cmmc.`, `jobshop-quote.`, `seller-books.`) are separate Workers.
- The zone's Cloudflare Web Analytics beacon *does* count both (privacy copy says so since
  2026-11-28, `docs/reports/2026-11-28-analytics-disclosure.md`), but `pull-cloudflare.mjs` never
  asked for that dataset. Its zone datasets fail on the token's missing Zone Analytics: Read; only the
  account-level `workersInvocationsAdaptive` answers (the bet Workers took 60 to 258 requests on
  2026-11-27, crawlers included).

So the one number that says whether front-door SEO work reaches anyone was collected by Cloudflare
and read by nobody.

## What changed

`pull-cloudflare.mjs` now queries `rumPageloadEventsAdaptiveGroups` (account level, the same
Account Analytics: Read permission `workersInvocationsAdaptive` already uses) one UTC day at a time,
with `bot: 0`, falling back to no bot filter if the account refuses it (recorded in
`last_pull.errors`). Each day gets a `rum` section: per host on `marisstella.app` or a subdomain,
page views, visits, top 25 paths (query dropped, scanner paths dropped) and the referrer as a class
(`google`, `bing`, ..., `internal`, `direct`, `other`); no referrer host, browser string or country
is written. Other hosts are dropped (a beacon can be replayed with any host). The engagement
reports print it per host.

## What is not known yet

The GraphQL schema was written from Cloudflare's documented dataset, not tested against the live
API (no token in a session). The first daily run after merge says: a `rum` section on recent days
means it works; a `rumPageloadEventsAdaptiveGroups` line in `last_pull.errors` says what to fix
(likely a permission or field name). Read it with
`git show origin/usage-data:cloudflare-analytics.json | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['last_pull'])"`.
