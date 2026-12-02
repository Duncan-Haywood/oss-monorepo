---
kind: brief
date: 2026-12-02
subjects: [pages, funnel, payapps, seller-books, cmmc, jobshop-quote]
title: An open paid bet's door now wins a free tool's footer
description: 17 free tools named a product outside the bet ranking in their footer instead of the open bet their visitors are customers for; the build now shows the bet. Their traffic is small (7 loads in 14 days).
---

# An open paid bet's door now wins a free tool's footer

Explore run, 2026-12-02, following up yesterday's
[`explore-2026-12-01-bet-traffic.md`](explore-2026-12-01-bet-traffic.md), which said
`funnel.json` names none of the ranked bets.

## What was wrong

A free tool's footer carries one pitch: either its industry **door**
(`platform/pages/front-doors.json`, e.g. "Open — free on one platform: Seller Books …") or its
hand-picked product **offer** (`portfolio/monetization/funnel.json`). Until today the offer
always won (`build.mjs`: "a tool that already names a specific product keeps that line and gets
no industry door"). Every product in `funnel.json` is outside the bet ranking
(`portfolio/monetization/bets.md`), so 18 tools mapped to a bet's industry showed a non-bet
product instead; 17 of those doors are open (a free plan a visitor can start today):

| Offer it showed | Tools | Door it now shows |
|---|---|---|
| Sales Export to Journal | amazon-settlement-to-journal, ebay-payout-to-journal, etsy-statement-to-journal, shopify-payout-to-journal, etsy-statement-profit-analyzer, shopify-payout-profit-analyzer, ebay-transaction-report-analyzer | Online sellers (Seller Books, bet #5) |
| Print Atelier | print-on-demand-profit-calculator | Online sellers (Seller Books) |
| Wall Framing Takeoff | cut-list-optimizer, drywall-bid-calculator, pdf-plan-takeoff | Construction (PayApps, bet #1) |
| Shed Designer | shed-install-bid-calculator, pergola-bid-calculator | Construction (PayApps) |
| XER Schedule Check | construction-delay-claim-calculator, construction-evidence-log | Construction (PayApps) |
| IFC Quantity Takeoff | rebar-schedule | Construction (PayApps) |
| Changepoint Detector | spc-control-charts | Manufacturing (Job Shop Quote, CMMC Workspace) |

The 18th, `volunteer-shift-scheduler`, keeps its Shift Roster Builder offer: its nonprofits door
(Grant Autopilot) is early access, not open.

## The change

`footerPitch()` in `platform/pages/front-doors.mjs` picks the line: an open, live door wins;
otherwise the offer; otherwise a door still in development. `build.mjs` calls it once per tool.
Tests: `front-doors.test.mjs` (the rule on a toy map, and the real map sending the four reseller
payout tools to Seller Books while `stripe-payout-to-journal`, which has no door, keeps its
offer). `funnel.json`'s `about` states the rule, so a hand edit there knows it can be overridden.

A judgement call: `pdf-plan-takeoff` and `drywall-bid-calculator` are closer to Wall Framing
Takeoff's job than to pay-app billing. Wall Framing Takeoff is part of bet #6, which is served
dark and not on sale, and PayApps is open; the rule picks the product a visitor can start on.
When residential takeoff opens with its own door, revisit those three.

## How much it matters

Little, today. The beacon (`origin/usage-data:site-visits.json`, 2026-11-18 to 2026-12-01)
counts 7 loads across all 17 tools: etsy-statement-profit-analyzer 3, and one each on
ebay-transaction-report-analyzer, ebay-payout-to-journal, pdf-plan-takeoff and
spc-control-charts. The fix is about the line being right when search traffic arrives, not a
traffic gain. The traffic problem stays where yesterday's report left it: search engines do not
know the pages exist (decision queue, `search-engine-verification`).

## Next

- When residential takeoff opens, give it its own industry door and move the three takeoff
  feeders to it.
- The e-invoicing door sits on one tool (`eu-einvoicing-mandate-checker`). Before adding more,
  read each candidate's page: the SEPA payment-file tools serve the same EU finance clerks but
  are not e-invoicing.
