---
title: "Quality audit round 158: 0 of 2 sampled at the bar; a Form 2290 truck-tax calculator that undercharged by $22"
seo_title: "Quality audit 158: 0 of 2 sampled; Form 2290 tax rounded down"
date: 2026-12-06
tags: [quality-audit, evaluation, testing]
description: "Seller Books meets the bar on main but its deploy is failing. A Form 2290 HVUT tool rounded weight down, and a pricing tool read $1,200 as $1. Both bugs are fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is three files with seed `2026-12-06-2112` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-06-seller-books.json`
- `2026-12-06-form-2290-hvut-calculator.json`
- `2026-12-06-gabor-granger-price-analyzer.json`

The round ran in mode `sample`. It drew the Seller Books flagship, last audited 2026-11-28, and two ventures that had never been audited. No research project was drawn, because standalone research is paused. No platform directory was drawn either: each one has been audited in the last 90 days. A separate auditor agent audited each subject. I reran one claimed result from each file myself:

- **Form 2290:** `categoryFor(55500)` and `annualTax(55500)` returned `A` and `$100`. The Form 2290 table puts 55,001 to 56,000 lb in category B at $122.
- **Gabor-Granger:** in the auditor's browser run, `$1,200` was read as 1. I read the parser and confirmed it splits each line on its first comma before reading the number.
- **Seller Books:** I redid the 2025 single-filer figure for a $60,000 profit by hand:
  - SE tax: 60,000 × 0.9235 × 15.3% = 8,477.73.
  - QBI deduction: capped at 20% of taxable income before QBI, which gives 8,002.23.
  - Income tax: 1,192.50 + 12% × 20,083.90 = 3,602.57.
  - Total: 12,080.30, which matches the app's 1,208,030 cents.

Every score below was set before any fix.

## The number

**0 of 2 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart. This round it does meet the bar. Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/seller-books | flagship | 3 | 3 | 3 | 3 | 3 | 2 | 3 | yes |
| ventures/form-2290-hvut-calculator | venture | 1 | 2 | 1 | 2 | 1 | 1 | 1 | no |
| ventures/gabor-granger-price-analyzer | venture | 2 | 3 | 2 | 2 | 3 | 2 | 2 | no |

## Seller Books (flagship): at the bar, behind on what users see

The reviewer is a CPA or enrolled agent who prepares Schedule C for online resellers.

- **Tests:** 685 unit, 242 worker and 365 site tests pass, and the typecheck is clean.
- **Seeded bugs:** 7 of 8 were caught. That includes the two that survived the 2026-11-28 re-audit: dropping the in-stock filter and the oldest-first ordering in the inventory store. So verification rises from 2 to 3, and the flagship now clears the bar for the first time.
- **Earlier defects:** every defect from the 11-26 and 11-28 audits is still closed.

The worst defect is a tax rule. The 100%/110% prior-year safe harbour asked for "last year's total tax, Form 1040 line 24". The tax IRC 6654 uses is net of the refundable earned income, additional child tax and American opportunity credits (6654(f); Form 2210 line 8). A seller who had those credits was told to pay more than the safe harbour requires. Fixed in this round's PR: the field, the warning and the type now say line 24 less those credits. The one seeded bug that survived moved the $1,000 "no estimates required" boundary from `<` to `<=`. It now has a test at exactly $1,000.

Fitness stays at 2 because the code users run is older than main. `priv-seller-books-deploy.yml` has failed since 2026-12-02, on a push and on a manual re-run on 2026-12-04. Cloudflare's account API returns no `workers.dev` subdomain at the "Resolve URL" step, after the token check passed. So the Schedule C line 27b change (PR #21229) and the eBay claims change (PR #21239) are not live. Fixing it needs a Cloudflare account or token change, so it is left for the owner.

## Form 2290 HVUT calculator: wrong on most weights

The reviewer is a trucking tax preparer who files Form 2290. IRC 4481(a) charges $100 plus $22 for each 1,000 lb "or fraction thereof" over 55,000. The tool rounded down, so:

- every weight that is not a round thousand landed one category low and paid $22 too little ($16.50 for a logging truck);
- the page's own 58,500 lb example truck came out as D at $166 where the IRS table gives E at $188.

Its 24 tests passed because four of them asserted the wrong values, for example 55,999 lb → $100. These parts were right: the partial-period tables, logging at 75%, the $550 cap, the 5,000 and 7,500-mile suspension limits, the August 31 due date and the 25-vehicle e-file rule. Two seeded bugs at the suspension limits survived.

**Fixed:** the tool now rounds up and points to the right next category, with tests at 55,000, 55,001, 55,500, 58,500, 75,000 and 75,001 lb. The page states the "or part of 1,000 lb" rule. **Still open:**

- the suspension limits are untested;
- there is no Schedule 1, VIN or credits support (disclosed on the page);
- due dates that fall on a weekend are not moved;
- the tax year defaults to the calendar year, which is wrong from January to June;
- "80,000" typed with a comma is read as two cells.

## Gabor-Granger price analyzer: right on clean input, wrong on a comma

The reviewer is a senior pricing analyst. On the tool's own 80-respondent sample, an independent Python recomputation matched every share, revenue and profit figure to three decimals. An independent 5,000-resample bootstrap gave the same 19-to-35 band. But the parser split each line on its first comma, so:

- `$1,200` became 1 and `29,99` became 29, with no warning;
- in the browser, a mixed list returned a best price of 900 where 1,200 is right;
- unreadable lines were counted but never shown.

**Fixed:** `$1,200`, `1,500` and a quoted `"1,200",yes` now read as whole numbers, the status line says how many lines were skipped, and a test covers both. **Still open:**

- a decimal comma such as `29,99` is still read as the first cell (that defect is not marked fixed);
- there is no interval on the share who buy at each price;
- there is no top-box or top-2-box calibration;
- only the "highest price accepted" input format is supported;
- band ends can fall between tested prices;
- 3 of 6 seeded bugs survived.

## What changed since the last round

The flagship's verification gap from 2026-11-28 is closed: the seeded bugs that survived then are caught now. The two sampled tools fail the way most sampled tools do, with tests that pinned what the author believed rather than an outside source. The 2290 tests went further and pinned the bug. Fixes are in [PR #21711](https://github.com/Duncan-Haywood/oss-monorepo/pull/21711). A later round re-audits these subjects; no score here was raised for them.
