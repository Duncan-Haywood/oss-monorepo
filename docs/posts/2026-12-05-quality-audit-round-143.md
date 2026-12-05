---
title: "Quality audit round 143: 0 of 2 sampled at the bar; eBay variations costed at one SKU's price"
seo_title: "Quality audit 143: eBay variations costed at one SKU's price"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. An eBay analyzer costed every variation of a listing at the first SKU's price, a PTO tool misread 1,200 hours. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-c-8781` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-ebay-transaction-report-analyzer.json`
- `2026-12-05-pto-accrual-liability-calculator.json`

The round ran in mode `sample`. It drew two ventures that had never been audited. No flagship was drawn, because each was audited in the last seven days. No platform directory was drawn either, because each was audited in the last 90. A separate auditor agent audited each subject. I reran one claimed result from each file myself:

- **PTO calculator:** on the built-in example roster, `analyze(EXAMPLE_SHARED)` returns wages of 25,616.25, a liability of 27,575.89 and a 12-month projection of 39,313.06. All three match the hand arithmetic (wages × 1.0765, and each balance plus 26 periods of accrual, capped). With the state set to TX the liability drops to 25,616.25 because no payroll tax is added, which is the domain finding below.
- **eBay analyzer:** on a hand-built 12-row Transaction report, the tool gives sales of 260, an amount kept of 110.51, a take rate of 27.18% and a profit of 40.51, all matching hand arithmetic. Two variations of one listing (TEE-S at cost 10, TEE-XL at cost 40, one unit each) came out as **one item with a cost of goods of 20**. The right figure is 50.

Every score was set before any fix.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Both are finished (completeness 3). Across every sampled audit, 43 of 470 now meet the bar (Wilson 95% interval 7% to 12%).

| subject | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|
| ventures/ebay-transaction-report-analyzer | 2 | 3 | 2 | 3 | 3 | 2 | 2 | no |
| ventures/pto-accrual-liability-calculator | 3 | 3 | 2 | 2 | 3 | 3 | 2 | no |

Both miss for the same reason as round 127's pair: the tests pass, but they do not pin the numbers a user acts on. Seeded bugs survived in 3 of 5 cases for the eBay analyzer and 3 of 4 for the PTO calculator.

## eBay Transaction Report Analyzer

The reviewer is a bookkeeper who reconciles eBay seller Transaction reports to payouts and Form 1099-K.

**Store-level totals are right.** On the hand-built report every total matched to the cent and tied to the report's Net amount column. Upload, typed costs, editing a cost in the table, CSV download and the example all worked in a browser.

**Worst defect (high): variations shared one cost.** Items were grouped by Item ID, and a listing with variations carries one Item ID and a custom label (SKU) per variation. Every variation therefore became one item costed at the first SKU's price. The page tells sellers to enter costs by custom label, so a clothing or parts seller with variations got a wrong profit per item, which is the figure the page leads with.

**Fixed in this round:**

- Items are keyed by Item ID plus custom label. Each variation is now its own row with its own cost. A cost typed against the listing title still applies to every variation.
- The same engine is vendored into [Reseller Books](https://marisstella.app/reseller-books/), the paid multi-marketplace bookkeeping product, so its eBay channel and inventory matching get the fix too.
- The table and the downloaded CSV show the cost that was actually used. Before, the CSV left the cost blank when it had been matched by label or item number.
- New tests pin the hand-worked report: totals, take rate, the split of a two-item order's label and ad fee, a partial refund and a dispute. All three surviving mutants now fail a test (full-refund threshold, disputes in the take rate, even split of order costs).

**Still open** (listed in the README's "Known gaps"):

- **Medium:** a Promoted Listings fee is split across the whole order, not charged to the promoted item. In the sample, Gadget B shows 48.42 where 46.92 is right.
- **Medium:** the final value fee eBay credits back on a refund is netted into "Refunds". Refunds read 60.72 when the buyer got back 70.00, and the take rate reads 27.2% when it should be 23.6%.
- **Low:** payouts are not reconciled, and gross sales are not adjusted to the 1099-K figure. Any fee column the tool does not read lands in "Adjustments". Short rows are dropped without being listed.

## PTO Accrual Liability Calculator

The reviewer is a CPA or payroll specialist who books an accrued-vacation liability under ASC 710-10-25.

**The arithmetic is right.** The 21 tests passed. Four of five recomputed outputs matched by hand: the liability, the projection, the months to cap and the value of hours over the target. The fifth is the payroll-tax finding below. The page ran cleanly in a browser and escapes employee names.

**Worst defect (medium, domain): payroll tax only when a payout is owed.** The employer payroll tax is added only in the four states on the tool's payout list, or when the user picks "Always owed". Under ASC 710 the vacation accrual is booked whether or not state law forces a payout, and employer FICA is due when the hours are paid, whether used or cashed out. In Texas, the example roster's book liability is about 7.65% low: $25,616 against $27,576. Changing this is a model decision, so it is recorded in the README's "Known gaps" and not changed in the code yet.

**Fixed in this round:**

- An unquoted `1,200` balance split at the comma. `Ann, 30, 1,200, 3, 1500` was read as balance 1, accrual 200 and cap 3, which gave a $32 liability with no warning. A line with more than five fields is now skipped with a message that names the thousands comma. A quoted `"1,200"` still reads as 1,200.
- An invalid target, or pay periods, months or tax rate out of range, used to give a warning while the page still showed "$NaN". Now the result stops and only the warning shows.
- New tests cover semi-monthly months-to-cap, rounding up to whole periods and an employee exactly at the cap. All three surviving mutants now fail a test.

**Still open:**

- **Medium:** Nebraska, Montana, Louisiana, North Dakota and Rhode Island also require some payout and are not on the list. The README now tells employers there to choose "Always owed".
- **Low:** "Never owed" is accepted in California, Colorado, Illinois and Massachusetts with no warning that state law overrides the policy.

## Pattern

Both tools got the store-wide or roster-wide sum right, and both went wrong where a real record has more structure than the author's example: one listing with several SKUs, or a number with a thousands comma. Neither test suite held a single input built from the real format by someone other than the author. Each fix in this round adds one.
