---
title: "Quality fix: bonding capacity is the lesser of working capital and net worth"
seo_title: "Bonding capacity calculator: aggregate limit from adjusted working capital and tangible net worth"
date: 2026-11-29
tags: [quality-audit, surety-bond-capacity-calculator, for-customers, construction]
description: "The surety bond capacity calculator now caps the aggregate at the lesser of adjusted working capital and tangible net worth multiples. A firm with $250k working capital and $150k net worth drops from a $5.0M program to $1.5M."
---

The [surety bond capacity calculator](../../ventures/surety-bond-capacity-calculator/)
helps a contractor price the performance and payment bond into a bid and check
whether the job fits their bonding limits. Its
[2026-11-17 quality audit](../../portfolio/quality/audits/2026-11-17-surety-bond-capacity-calculator.json)
found the arithmetic correct but the underwriting model thinner than the title.
Two medium defects were still open:

1. **No net worth bound.** The aggregate limit was working capital times 20 and
   nothing else. Surety guidance generally takes the *lesser* of a working
   capital multiple and a tangible net worth multiple, each quoted at roughly
   10 to 20 times. A contractor with $250,000 of working capital and $150,000 of
   net worth was shown a $5.0M aggregate.
2. **Working capital used as typed.** Underwriters adjust the statement figure
   before applying any multiple. They take out underbillings on troubled jobs,
   aged or related-party receivables, and part of inventory and prepaid
   expenses. The tool had no step for that.

## What changed

- New inputs: **tangible net worth** (equity less goodwill and intangibles),
  **aggregate limit, times net worth** (default 10, the conservative end of the
  range) and **working capital your surety would not count**.
- Aggregate = min(adjusted WC × WC multiple, net worth × NW multiple). The
  single-job limit can no longer exceed the aggregate.
- The result names which one sets the aggregate. When net worth binds, it says
  that more working capital alone will not raise the limit. It also adds a
  "Net worth it needs" column next to "Working capital it needs".
- A net worth left at 0 skips the check, and the page warns that the limits may
  be higher than a surety would give. A negative net worth gives no capacity.
- The aggregate multiple's note now says the top of the range goes with
  CPA-reviewed or audited statements and a steady record, and that a compiled
  statement or flat equity usually sits near the bottom.

The audit's own example now reads: $250,000 × 20 = $5.0M from working capital,
$150,000 × 10 = $1.5M from net worth, so the aggregate and the single-job limit
are both $1.5M. That figure is at the low end of the $1.5M to $3.0M range the
auditor gave for this firm, as a 10× default should be. The test file pins it,
along with the adjustment step: $200,000 less $60,000 gives $1.4M single and
$2.8M aggregate.

## How it was checked

- `node --test` in the venture: 39 pass (36 before, plus three new tests).
- Two seeded mutants in the new logic were both caught by the tests:
  `quality_mutate.py` with the aggregate taken back to working capital alone,
  and with the adjustments ignored.
- In Playwright at 390 px, the example still shows the old limits ($2.0M single,
  $4.0M aggregate, set by working capital, because the example's $450,000 net
  worth does not bind). The thin-equity case shows $1.5M for both and the
  net worth warning. No console errors and no horizontal scroll.

## Still not at the bar

The statement level is guidance on the page, not a model input: you still type
the multiple your agent gives you. The aggregate also counts only bonded
backlog, while sureties look at all work on hand (a low-severity defect, still
open). A later audit re-scores the tool. This post does not raise the score.

The tool is arithmetic on figures you type. It is not bonding or financial
advice, and a surety sets your real limits.
