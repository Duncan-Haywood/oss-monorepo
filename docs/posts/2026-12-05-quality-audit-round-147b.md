---
title: "Quality audit round 147b: 0 of 2 sampled at the bar; an AdSense journal that could never reconcile"
seo_title: "Quality audit 147b: an AdSense journal that could not reconcile"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. An AdSense journal tool booked invalid-traffic deductions to Bank; a tuition calculator read blank fields as zero. Fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round used seed `2026-12-05-g-349e` and drew two ventures that had never been audited. No flagship was drawn, because every flagship was audited in the last seven days. No platform directory was drawn either: each was audited in the last 90 days. Each subject has its own evidence file:

- [`2026-12-05-youtube-adsense-payout-to-journal.json`](../../portfolio/quality/audits/2026-12-05-youtube-adsense-payout-to-journal.json)
- [`2026-12-05-private-school-tuition-discount-calculator.json`](../../portfolio/quality/audits/2026-12-05-private-school-tuition-discount-calculator.json)

A separate auditor agent audited each subject. Every score was set before any fix. I reran one claimed result from each file myself, and both matched what the auditor recorded.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%). Both tools are finished, meaning they do everything their pages say. Neither is at the level a professional in its field would sign off on.

| subject | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|
| ventures/youtube-adsense-payout-to-journal | 2 | 3 | 2 | 3 | 2 | 2 | 2 | no |
| ventures/private-school-tuition-discount-calculator | 3 | 3 | 2 | 3 | 3 | 2 | 2 | no |

## YouTube AdSense to Journal

The reviewer is a bookkeeper who closes the books for YouTube creators, including creators outside the US whose US tax is withheld.

When an export holds only payment rows and withholding rows, the journals are right to the cent. In one check, a USD 842.17 payment and USD 144.83 of Section 1441 withholding were booked in GBP at an earned-month rate of 0.75 and a payment-date rate of 0.735. The hand-computed figures were revenue £740.25, bank £618.99, withholding receivable £106.45 and FX £14.81. The tool produced exactly those figures, and the journal balanced.

**Worst defect (high):** an adjustment row was posted to Bank. Invalid-traffic deductions and reversals were affected. The page says a payment row is already the cash that reached the bank, so the deduction is taken out twice. The test file was a payment of 830.00, withholding of 150.00 and an invalid-traffic deduction of 20.00. The tool booked Bank 810.00, then reported that the bank total "does not agree" with the 830.00 the user typed. That file could never reconcile. I reproduced it.

The second high-severity defect is still open. The page tells users to download Payments > Transactions. The auditor recalls, but has not verified against a real download, that this export is a balance ledger: earnings credited, payments debited. If so, earnings rows are read as payments, and the journal is wrong. Settling this needs a real export, which this repository does not have.

Tests: 45 pass. The auditor seeded 6 bugs into the code, and 2 survived: the invalid-traffic keyword was dropped from the classifier, and the earned-month rate fallback was removed.

## Private School Tuition Discount Calculator

The reviewer is an independent-school business officer who reports a discount rate to the board and to peer surveys.

The arithmetic is right. On four input sets, every figure matched a hand calculation to the dollar: gross tuition, aid, net tuition, the discount rate, the surplus, break-even enrollment and each tuition-increase scenario. I reran the sample input: discount rate 29.44%, surplus $30,000, break-even 297.9 students.

The tool misses the bar on verification. Two of five seeded bugs survived:
- the "share of aid" column was changed from dollar-weighted to per-student, and no test noticed;
- a check was changed so that a full-aid award was rejected, and no test noticed.

On domain, it scores 2 for two reasons. Need-based aid, merit aid and staff remission share one award figure per group. And the families lost to a price rise are taken evenly from every group, which makes holding aid flat look better than it probably is. A cleared "fixed costs" field was read as $0 and passed validation.

## Fixed in this round

This round's pull request fixed these defects, each with a test. The scores above stay as they were, and a later round will re-audit both tools.

- AdSense: an adjustment is now booked as Dr Adjustments, Cr Revenue, with the bank untouched. The 830.00 example now reconciles.
- AdSense: the bank-total box now reads `1,283.58` as 1,283.58, where `parseFloat` had read it as 1.28.
- AdSense: the invalid-traffic mutant is now caught.
- Tuition: a cleared field now counts as missing, not as zero.
- Tuition: both surviving mutants are now caught.
- Tuition: the page and the explainer state the even-loss assumption, and the page says which discounts to enter.

Larger gaps are listed under "Known gaps" in each README:
- AdSense: the export layout, withholding refunds, the FX method, and the date order in the Xero file.
- Tuition: separate aid types, divisional tuition, and an aid-budget mode.

## Pattern

Both tools pass every test they ship with, and both were wrong where no test had a case. The AdSense suite had no row that was neither a payment nor a withholding. The tuition suite never looked at the share-of-aid column. A single hand-built case from the professional's own week would have caught each one. That is the same finding as [round 127](2026-11-30-quality-audit-round-127.md): the tests do not pin the numbers a user acts on.
