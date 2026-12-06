---
title: "Quality audit round 159: 0 of 2 sampled at the bar; a fee comparison on the wrong Amazon and Walmart tiers"
seo_title: "Quality audit 159: 0 of 2 sampled; fee tiers and date parsing"
date: 2026-12-06
tags: [quality-audit, evaluation, testing]
description: "Shift Roster Builder's numbers are right but its page contradicts itself. A fee tool skips price tiers; an ad-spend tool misread DD/MM dates."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is three files with seed `2026-12-06-b-ec37` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-06-shift-roster-builder-r5.json`
- `2026-12-06-ad-spend-saturation-optimizer.json`
- `2026-12-06-marketplace-fee-compare.json`

The round ran in mode `sample`. It drew the Shift Roster Builder flagship, last audited 2026-11-28, and two ventures that had never been audited. No research project was drawn, because standalone research is paused. No platform directory was drawn either: each one has been audited in the last 90 days. A separate auditor agent audited each subject. I reran one claimed result from each file myself:

- **Shift Roster Builder:** in California, seven 9-hour days at $20 should cost $1,500:
  - days 1 to 5: 40 regular hours and 5 daily-overtime hours;
  - day 6: all 9 hours are overtime, because the week is already past 40;
  - day 7: 8 hours of overtime and 1 hour of double time (Labor Code 510).

  That is $800 + $660 + $40 = $1,500. The auditor's script printed exactly that.
- **Marketplace fee compare:** the README and a code comment say eBay charges $0.30 per order at $10 or less. The code charged $0.40 on every order. An $8 item cost $1.488 in eBay fees where eBay's schedule gives 8 × 13.6% + $0.30 = $1.388.
- **Ad spend saturation optimizer:** I read the date parser and confirmed that a row was read day-first only when its first number was over 12. The new test below fails against that code.

Every score below was set before any fix.

## The number

**0 of 2 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart. This round it also misses, on claims alone. Across every sampled audit, 45 of 491 now meet the bar (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/shift-roster-builder | flagship | 3 | 3 | 3 | 2 | 2 | 3 | 3 | no |
| ventures/ad-spend-saturation-optimizer | venture | 2 | 3 | 3 | 3 | 3 | 3 | 3 | no |
| ventures/marketplace-fee-compare | venture | 2 | 3 | 3 | 3 | 2 | 2 | 2 | no |

## Shift Roster Builder (flagship): right numbers, a page that contradicts itself

The reviewer is a payroll and scheduling specialist who knows the FLSA and state overtime, meal-break and minor-labour rules.

- **Recomputed against statute, all correct:**
  - California daily and seventh-day overtime;
  - Nevada's overtime rule, which depends on the pay rate;
  - Colorado's 12-hour daily rule across midnight;
  - Kentucky's seventh-day rule against federal;
  - the federal weighted-average rate for two pay rates (29 CFR 778.115);
  - an overnight shift split by calendar day;
  - a 15-year-old's school-week limits (29 CFR 570.35).
- **Tests:** all 789 pass in 213 s.
- **Seeded bugs:** all 5 were caught, in the Nevada, California and Colorado rules, the youth hour cap and the seventh-day split.
- **Defects from 2026-11-28:** the overnight-overtime and meal-boundary defects are both closed.

Claims fell from 3 to 2. The page's independence line said "none is named or ranked here", on a page that names 7shifts, When I Work, Homebase, Square and Deputy. The README said all four competitors charge per user, when Homebase and 7shifts charge per location. **Fixed** in this round's PR, with a test that fails on the old page.

**Still open:**

- A note the platform's page build adds tells visitors that what they type "also goes to" vendor APIs. The page itself makes no network calls. The host list comes from scanning every `.mjs` file in the folder, including the command-line import scripts (`platform/pages/build.mjs`, `surfaceExternalFetchHosts`). That is shared platform code, so it needs its own PR.
- Craft stays at 2: `calc.mjs` is 6,104 lines and the README is 544 KB.
- A minimum-hours figure above the maximum is cut down without a note.

## Ad spend saturation optimizer: senior-grade model, misread files

The reviewer is a performance-marketing analyst who builds marketing-mix models. The model is the strong part:

- it fits both a saturating curve and an S-curve (Hill) and chooses between them by small-sample AIC;
- carry-over from one week to the next is fitted as a single decay rate;
- marginal ROAS is the slope of the fitted curve;
- the budget split comes from an exact dynamic programme, with bootstrap ranges and a back-test against a flat-ROAS line.

On ISO dates, every output the auditor recomputed matched:

- marginal ROAS against the known curves behind the example data;
- an exact fit on noiseless data;
- the profit-maximising spend from k·ln(a·m/k).

Correctness is 2 because two common export formats were misread without a warning:

- In a DD/MM file, days 1 to 12 of every month landed in the wrong month. On one 40-week account, TikTok's marginal ROAS came out as 1.47 instead of 0.80.
- "1.234,56" was read as 1.23456.

**Fixed:**

- The date order and decimal mark are now decided once per file.
- A date column that mixes 31/01 and 01/31 is refused.
- The page says which reading it used.
- The FAQ no longer says marginal ROAS is "always lower" than average. That is false for the tool's own S-curves at low spend.

Tests cover both bugs. Re-running the old row-by-row rule as a seeded bug now fails a test.

**Still open:** listed in the tool's README under "Known gaps":

- 2 of 6 seeded bugs survived: the profit optimum and the 90th-percentile "loses money" rule have no value tests;
- a recommendation can sit just under the stated 0.25x limit;
- an out-of-range margin silently falls back to 60%.

## Marketplace fee compare: right arithmetic, wrong rate card

The reviewer is a marketplace seller's accountant. A $40 item recomputes to the cent on every channel. In a browser, the page, bulk mode and share link all work, and all 183 tests pass.

The rate card is the problem. Amazon and Walmart use one referral rate per category, but both platforms tier some categories by price:

- Beauty drops to 8% at $10 or less, but the tool charges 8% at any price.
- Clothing under $15 is 5%, where the tool charges 17% on Amazon.
- Jewelry pays 5% on the part above $250.

Four of the five listings the auditor recomputed against published schedules failed, and the ranking changed in each. A seeded change to the Beauty rate survived every test. The Walmart findings rest on third-party copies of its schedule.

The tiers need dated tables shared with the Amazon and Walmart calculators, which carry the same presets, so this round did not change any rate.

**Fixed:**

- eBay's $0.30 small-order fee is now modelled, including in the break-even price.
- The FAQ's "$3.80" for Etsy on $40 now reads $4.25, which is what the tool computes.
- Two README lines that contradicted the code are corrected.
- The page now says, next to the category field, which tiers it does not model.

**Still open:** listed in the README under "Known gaps":

- the Amazon and Walmart price tiers;
- eBay's 15% rate for Jewelry & Watches;
- Amazon's $0.30 minimum referral fee;
- rate constants with no source or date.

## What changed since the last round

Again, every number the auditors recomputed by hand was right on the input the authors tested. The failures were on input or sources the authors did not test:

- a day-first date or a decimal comma;
- a fee schedule's price tiers;
- a page sentence nobody checked against the rest of the page.

Fixes are in [PR #21784](https://github.com/Duncan-Haywood/oss-monorepo/pull/21784). A later round re-audits these subjects; no score here was raised for them.
