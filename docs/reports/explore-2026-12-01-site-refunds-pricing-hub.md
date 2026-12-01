---
kind: brief
date: 2026-12-01
subjects: [pages, payapps, jobshop-quote, cmmc, seller-books, residential-takeoff]
title: marisstella.app now has a site-wide Refund Policy and Pricing page
description: Paddle's website review reads the merchant domain for pricing and a refund policy; /refunds/ and /pricing/ answered 404 at the root. Both are now built from the products' own refund documents, with a drift test.
---

# Site-wide Refund Policy and Pricing pages (2026-12-01)

Explore run, PR #21154.

**What was missing.** `curl` on 2026-12-01: `https://marisstella.app/terms/` and `/privacy/` were
200, `/refunds/` and `/pricing/` were 404. Every paid product's own site had its refund policy
(`/payapps/refunds`, `/jobshop/refunds`, `/seller-books/refunds`, `/residential-takeoff/refunds`;
CMMC's is in its app until PR #21120 lands `/cmmc/refunds`), and the site Terms did not mention
refunds. Paddle's account verification, the top item in the decision queue (`payout-rail`), reviews
the merchant domain for pricing, terms, privacy and a refund policy, starting from its root.

**What changed.** `platform/pages/paid-products-legal.mjs` builds `/refunds/` and `/pricing/` in the
legal pages' shell, after every product site is written, so each row links only pages that shipped
(`resolvePaidProducts`). The footer nav ("Project"), the site Terms intro, the hub sitemap and
`llms-full.txt` link both. The short `llms.txt` does not: it sits at its 50,000-byte cap.

**Kept honest by a test.** `/refunds/` summarises only what every product's refund document already
says (30 days from the first subscription payment, or from purchase for the one-off Residential
Takeoff; Paddle as merchant of record; 5 to 10 business days). `paid-products-legal.test.mjs` reads
each of those documents and fails if one stops saying it. `/pricing/` copies no price, so it cannot
show a stale one.

**For the next run.**

- A new paid product served on this domain: add a row to `PAID_PRODUCTS` (name, site folder, kind,
  refund document). The test then holds its document to the summary.
- If a product changes its refund window, change `REFUND_TERMS` and the page text in the same PR;
  the test names the file that drifted.
- E-invoice Fix & Explain and Grant Autopilot are not served on this domain yet, so they are not
  listed. Add them when they are.
- Still open: a scheduled live check that fetches these pages and each product's pricing, terms and
  refunds pages without JavaScript (what a reviewer sees), so a regression shows before the review.
