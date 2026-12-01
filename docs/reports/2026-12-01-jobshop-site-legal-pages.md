---
kind: brief
date: 2026-12-01
subjects: [jobshop-quote, pages]
title: Job Shop Quote's marketing site now carries its Terms, Refund Policy and Acceptable Use pages
description: Paddle's website review reads pricing, terms, privacy and a refund policy on the merchant domain; marisstella.app/jobshop had pricing and privacy only. Seller Books and CMMC still have the gap.
---

# Job Shop Quote site: legal pages for Paddle's review

Date: 2026-12-01. Explore run, bet #2.

**How it was found.** A live sweep of the paid bets' front doors from this session: every URL in the
sitemaps of pay-app-guides, machine-shop-guides, jobshop, einvoice-preflight, reseller-books,
seller-books, cmmc, residential-takeoff, wall-framing-takeoff and pay-application-generator (1,383)
answered 200, and the ~2,000 internal link targets on those pages resolved (the only four misses were
JavaScript template strings read as hrefs). The sign-up funnels (`platform/ci/live_funnel_check.mjs`)
passed. What was missing was the refund policy: `curl` on 2026-12-01 gave 404 for `/jobshop/terms`,
`/jobshop/refunds`, `/seller-books/terms`, `/seller-books/refunds`, `/cmmc/terms`, `/cmmc/refunds`
and `/einvoice-preflight/refunds`, while `/payapps/` (PR #19791) and `/residential-takeoff/`
(PR #20097) have theirs. The catalogue's own `/terms/` does not mention refunds. The apps serve
`/legal/*` as single-page apps, which a reviewer without JavaScript sees as an empty shell.

**What changed.** `ventures/jobshop-quote/apps/jobshop-site` builds `/terms`, `/refunds` and
`/acceptable-use` from the app's `docs/legal/*.md`, with the payapps-site renderer and drift test
ported over. Details in that app's ROADMAP Done entry and README.

**Next (same pattern, about an hour each):** `ventures/reseller-books` / seller-books site and
`ventures/cmmc/apps/cmmc-site`. Port `legal-source.ts`, `legal-docs.ts`, `markdown.ts`, `legal.ts`
and `test/unit/legal.test.ts`, then link the pages from the footer and pricing. Check each site's
footer before its checkout is switched on.
