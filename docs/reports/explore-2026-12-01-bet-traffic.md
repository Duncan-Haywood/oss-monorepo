---
kind: brief
date: 2026-12-01
subjects: [counter, payapps, jobshop-quote, einvoice-preflight, cmmc, seller-books, residential-takeoff]
title: Who reaches the paid bets? Page views per bet
description: A new report, platform/counter/bet-traffic.mjs, joins the beacon and Web Analytics per paid bet. First reading: the Seller Books and PayApps marketing sites show no counted views in 14 days, and search sends about two visits a day to the whole domain.
---

# Who reaches the paid bets? Page views per bet, 2026-11-18 to 2026-12-01

Explore run, 2026-12-01. New tool: `node platform/counter/bet-traffic.mjs [--days 14] [--json]`
(`platform/counter/bet-traffic.mjs`, tests beside it). `roadmap_claim.py --bets` now points at it
under its front-door tally.

## Why this exists

`roadmap_claim.py --bets` tells every run that "a bet's work now is demand itself" and ranks bets
by how many front-door PRs they have. Runs read that as "write another page": on 2026-11-30 and
2026-12-01 alone, 72 front-door PRs merged across the six public bets. No tool said whether
anyone reads those pages. The data was already there, in two files on the `usage-data` branch,
but in two different meters, keyed differently, and with no mapping to bets:

- `site-visits.json`: the first-party beacon (`pf-site.js`), keyed by tool slug. The bets'
  marketing sites and apps do not carry it.
- `cloudflare-analytics.json`, `rum` section: Cloudflare Web Analytics, keyed by host and path.
  This is the only meter on `/payapps/`, `/seller-books/`, `/jobshop/`, `/cmmc/` and on the app
  subdomains. Its referring-site classes are per host, not per path.

The report credits each bet with (a) loads on the free tools `portfolio/monetization/verticals.json`
marks `front_door_for` it, (b) Web Analytics views of its marketing paths, (c) views of its app
subdomain and how many came from search, plus the whole site's search referrals split by
half-window.

## What it shows (14 days to 2026-12-01; Web Analytics on 12 of them)

| Bet | free tools marked | loaded | loads | marketing pages | app | app from search |
|---|---|---|---|---|---|---|
| #1 PayApps | 155 | 18 | 78 | 0 | 65 | 3 |
| #2 Job shop quote | 11 | 5 | 47 | 12 | 23 | 1 |
| #3 E-invoice | 13 | 1 | 14 | 10 | 0 | 0 |
| #4 CMMC | 3 | 1 | 1 | 9 | 6 | 0 |
| #5 Seller Books | 106 | 15 | 93 | 0 | 37 | 1 |
| #6 Residential takeoff | 12 | 3 | 5 | 0 | 0 | 0 |
| #7 Grants | 9 | 1 | 1 | 0 | 0 | 0 |

Whole site: 1,008 page loads on the beacon, 25 of them from a search or answer engine; 1,846 Web
Analytics page views, 24 from search. The two meters overlap on the tool pages, so the totals are
not added.

What the numbers say:

1. **The Seller Books and PayApps marketing sites recorded no views at all.** About 80 Seller Books
   guides (`/seller-books/*-taxes` and the rest) and the PayApps site's pages show no path under
   `/seller-books/` or `/payapps/` in 12 days of Web Analytics, which is not truncated
   (`"truncated": false`). The pages carry no CSP of their own once copied into the catalogue
   (`platform/pages/seller-books-site.mjs` copies the HTML, not the site's `_headers`), so the
   zone's beacon is not blocked on them as far as the repository shows. A visitor blocking
   `static.cloudflareinsights.com` would not be counted. Read it as "no counted views", not
   proof of none.
2. **Search barely reaches the domain.** 24 to 25 search-referred views in 14 days, across
   everything. Google referrals on the beacon were 29, 4, 16, 13 and 6 a day on 2026-11-13 to
   2026-11-18 and between 0 and 4 a day from 2026-11-19 to 2026-12-01. Why they fell could not be
   checked: the cause would show in Search Console, which is not set up.
3. **The "front door" tools column is a ceiling.** `verticals.json` marks tools by vertical
   (`rule: category:trades` or `category:marketplace`), not by whether the page links to the
   product. 72 of Seller Books' 93 loads are `clothing-design-studio`; 17 of PayApps' 78 are
   `shed-designer`. Neither is a path to that product. `portfolio/monetization/funnel.json`, which
   decides the footer offer line on free tools (`platform/pages/product-offer.mjs`), names none of
   the seven ranked bets as a product.
4. **App traffic is mostly direct.** PayApps' 65 app views include 57 on 2026-11-27, all on `/`
   and direct, the day the app moved here. That looks like launch-day checking rather than
   buyers, but the data cannot tell.

## What to do with it

- **Before writing another front-door page, run the report.** A bet whose marketing site has no
  counted views after 80 pages is not short of pages. It is short of search engines knowing
  the pages exist.
- **The owner ask that unblocks this already exists:** `search-engine-verification` (decision
  queue #4, open 28 days, PR #12907): verify https://marisstella.app/ in Google Search Console
  and Bing Webmaster Tools and submit the sitemap. This report puts a number on waiting: about
  two search visits a day across the whole site. No new ask was added.
- **Cheap follow-ups an agent can do:** add the ranked bets to `funnel.json` with hand-picked
  feeders (the tools whose users are the bet's buyers, such as the pay application generator for
  PayApps), so the free tools that do get loads link to a product that is for sale. Also correct
  `front_door_for` rows that are vertical-only matches, so this report's tools column means
  "leads there".

## What could not be checked

- The live site (the session's proxy refused marisstella.app) and Search Console (not set up).
- Whether any counted visitor was a person rather than a test or the owner.

## Verification

`node --test "platform/edge/*.test.mjs" "platform/counter/*.test.mjs" "platform/analytics/*.test.mjs"`
170 pass (the `portfolio-validate.yml` step). `test_roadmap_claim.py` 85 pass. The table above is
the command's output on 2026-12-01 against `origin/usage-data` at 618db2bd7.
