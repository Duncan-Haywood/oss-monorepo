---
title: "Quality audit round 163: 0 of 2 sampled at the bar; a detailing quote that paid the owner nothing"
seo_title: "Quality audit 163: 0 of 2 sampled; a $0 wage and untested DCMA lines"
date: 2026-12-06
tags: [quality-audit, evaluation, testing]
description: "Right arithmetic in all three subjects, but seeded bugs passed their tests. The detailing calculator's headline quote left out the owner's time."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). The evidence for this round is three files with seed `2026-12-06-f-631c` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-06-xer-schedule-check.json`
- `2026-12-06-hoarding-cleanout-bid-calculator.json`
- `2026-12-06-mobile-detailing-bid-calculator.json`

The round ran in mode `sample`. It drew the XER Schedule Check flagship, last audited 2026-11-28, and two ventures that had never been audited. No research project was drawn, because standalone research is paused. No platform directory was drawn either: each one has been audited in the last 90 days. A separate auditor agent audited each subject. I reran one claimed result from each file myself:

- **XER Schedule Check:** one 50-working-day activity starts on the data date, Wed 10 Dec 2025, on a Monday-to-Friday calendar. The project must finish by Tue 10 Feb 2026. By hand, it finishes Tue 17 Feb, 5 working days late, so CPLI = (50 − 5) / 50 = 0.90. The CLI printed "forecast finish 2026-02-17 17:00" and "FAIL 13 ... CPLI 0.9".
- **Hoarding cleanout bid:** 1,100 sq ft × 8 ft × 30% full × 90% removed / 27 = 88 cubic yards. The tool's price at a 30% margin, $8,927.60 / 0.7 = $12,753.71, matched to the cent.
- **Mobile detailing bid:** at a $28 wage with 25% burden, labour is 4.25 h × $28 × 1.25 = $148.75. Direct costs come to $194.83, and the target quote is 194.83 / (1 − 0.03 − 0.35) = $314.24. The tool printed exactly that.

Every score below was set before any fix.

## The number

**0 of 2 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart. This round it also misses, on verification alone. Across every sampled audit, 45 of 507 now meet the bar (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/xer-schedule-check | flagship | 3 | 3 | 2 | 3 | 3 | 3 | 3 | no |
| ventures/hoarding-cleanout-bid-calculator | venture | 3 | 3 | 2 | 3 | 3 | 2 | 2 | no |
| ventures/mobile-detailing-bid-calculator | venture | 3 | 3 | 2 | 3 | 2 | 2 | 2 | no |

## XER Schedule Check (flagship): right counts, untested lines

The reviewer is a senior construction scheduler (AACE PSP) who reviews contractors' Primavera P6 updates against the DCMA 14-point assessment.

- **Recomputed, all correct:** the auditor wrote a 10-activity XER file and a baseline, and a separate DCMA counter from the published definitions. All 14 points, the forecast finish, CPLI and BEI matched. They matched on the CLI and on the page in Chrome, which made no outside requests.
- **Tests:** all 645 pass.
- **Since 2026-11-28:** the defect where n/a points counted as passes is closed. The three seeded bugs that survived the last audit are now caught.
- **The new PayApps call to action is honest:**
  - the sign-up link loads;
  - "free on one job" matches the Free plan in the app's `plans.ts`;
  - "lien waivers, QuickBooks and job costing are in the paid plans, not on sale yet" matches the plan table and the switch that keeps paid plans off.

Verification is 2 because 4 of 11 seeded bugs passed every test:

- point 4's 90% finish-to-start line lowered to 70%;
- point 9 given 30 days of slack on forecast starts;
- start-on-or-before dropped from point 5's hard constraints;
- point 1's milestone exemption widened.

**Fixed:** new tests pin points 4, 5 and 9 on both sides of the line. Re-running those three seeded bugs now fails a test.

**Still open:** in the tool's `NEXT.md`:

- the point 1 exemption covers every start and finish milestone, where DCMA exempts only the project's own start and finish;
- points 2 to 4 count links out of level-of-effort and summary activities;
- point 8 uses remaining duration for started work.

## Hoarding cleanout bid: right arithmetic, gaps an operator would hit

The reviewer is an owner-operator of a junk-removal company who bids hoarding cleanouts.

- **Recomputed, all correct:** the volume, the days, the container count, the cost, the price, the change-order rate per cubic yard ($172.29) and the break-even overrun.
- **Browser:** pricing, the share link and the CSV download all work at phone width.
- **Tests:** all 26 pass.

Verification is 2: 2 of 4 seeded bugs passed every test. One removed the margin from the change-order rate, which is the number the tool tells users to write into their contract. The other cut sanitising time tenfold. Fitness and domain are 2:

- a cleared labour field priced the crew at $0 and still printed a quote;
- what the client keeps gets no sorting time;
- an operator hauling their own truck can't enter dump runs or per-load fees;
- biohazard work has no regulated-waste line, only a risk percentage.

**Fixed:**

- a blank or zero labour rate is now refused with a message;
- the change-order rate is pinned to its hand value;
- sanitising hours have a value test.

Both surviving seeded bugs now fail a test.

**Still open:** in the README under "Known gaps", including blank haul and dump-fee fields that still price as $0.

## Mobile detailing bid: a headline quote with no pay for the owner

The reviewer is an owner-operator of a one- or two-van mobile detailing business.

- **Recomputed, all correct:** over 20 outputs, to the cent, including the far-job table on the comparison page.
- **Margin, not markup:** the target quote is margin on the selling price. At $74.32 the margin is exactly 35%; markup would have given $64.13.
- **Tests:** all 130 pass.

The worst defect is the default wage of $0. The example's headline reads "Quote at least $74.32 to target a 35.0% margin". That is for a 4.25-hour full detail, and it includes nothing for the detailer's own time. The FAQ explains why, but the line itself said nothing, and the site's own pricing guide tells readers to price with a loaded wage. Other defects:

- 2 of 6 seeded bugs survived: the two hourly-rate figures the page leads with had no tests;
- there is no vehicle size or condition input;
- the comparison page said vehicle cost "triples" when its own numbers give 2.5 times;
- the same page said 25 minutes of setup and cleanup where its figures use 30.

**Fixed:**

- with the wage at $0, the target line now says the margin is the owner's pay and profit together, and asks for a wage to price the hours as a cost. Checked in Chromium: with a $28 wage the line drops the note and reads $314.24;
- both hourly figures are pinned to hand values;
- the two wrong sentences are corrected.

**Still open:** in the README under "Known gaps":

- vehicle size and condition;
- a fixed per-transaction card fee;
- the uncited 2024 IRS mileage rate;
- unsourced competitor feature claims on the Urable comparison page.

## What changed since the last round

The pattern from round 159 holds. Every number the auditors recomputed was right on the inputs the authors tested. Each subject missed on what their tests never pinned:

- a threshold's exact line;
- a rate's margin loading;
- a default that quietly changes what the headline number means.

All three subjects missed on verification, and every surviving seeded bug sat in a figure the page shows a user. Fixes are in [PR #21867](https://github.com/Duncan-Haywood/oss-monorepo/pull/21867). A later round re-audits these subjects; no score here was raised for them.
