---
title: "Quality audit round 133: 0 of 2 sampled at the bar; a lumper tool that read $1,200 as $1"
seo_title: "Quality audit 133: 0 of 2 sampled; $1,200 read as $1"
date: 2026-12-03
tags: [quality-audit, evaluation, testing]
description: "Neither sampled calculator meets the bar. The lumper tool read 1,200 as $1 and a 200% fee; the upholstery tool left idle bench wages out. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-03-f-b38b` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-03-lumper-fee-reimbursement-calculator.json`
- `2026-12-03-upholstery-shop-job-profit-calculator.json`

The round ran in mode `sample`. It drew two ventures that had never been audited. No flagship was drawn, because each one has been audited in the last seven days. No platform directory was drawn either, because each one has been audited in the last 90 days. A separate auditor agent audited each subject. I reran one claimed result from each file myself, and each matched:

- **Lumper:** for the sample's "pay cash and bill the invoice" route, the make-whole request came out at 178.45, and parsing `A, 1,200, 0, 100, 0, 0` gave flat $1 and a 200% fee with no error.
- **Upholstery:** the sofa line gave cost 603.04, $98.33 per bench hour and a 40%-margin price of 1,005.07, and the season profit was 31,632.40.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%). Both subjects are finished: they do what their pages say.

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/lumper-fee-reimbursement-calculator | venture | 3 | 3 | 2 | 3 | 3 | 2 | 2 | no |
| ventures/upholstery-shop-job-profit-calculator | venture | 3 | 3 | 2 | 2 | 3 | 2 | 2 | no |

Both fail on verification alone, the same pattern as [round 127](2026-11-30-quality-audit-round-127.md). The arithmetic is right and the tests pass, but seeded bugs in the parts the user acts on survive. The survivors were 2 of 6 for the lumper tool and 3 of 8 for the upholstery tool. Neither page script is run by any test.

## Lumper fee reimbursement calculator

The reviewer is an owner-operator's dispatcher who settles lumper and detention charges with brokers.

- **Tests:** 20 of 20 passed before the fix.
- **Recomputes:** six correctness checks against hand working all matched. One example is simple interest on an Actual/365 day count: 175 × 24% × 30/365 = 3.45.
- **Page:** checked in headless Chromium, with no console errors. The disclaimer is present, and usage is counted only on the device.

**Worst defect (medium, now fixed):** route lines are split on commas, so a typed `1,200` became two fields. The tool then read a $1 flat fee and a 200% lumper fee, and on a $175 lumper told the driver they were "out $526.00", with no warning. A line with more than six fields is now an error that says to write amounts without commas, and a test pins it.

**Also fixed:** the "Who pays the lumper fee?" answer said only "it depends on the rate confirmation". It now states the federal rule, 49 U.S.C. 14103: a shipper or receiver that requires unloading help must provide it or pay the owner-operator for it, and making a driver pay for unloading is unlawful. It also points leased drivers to 49 CFR 376.12.

**Still open:**

- **Medium:** the make-whole request adds the cost of money tied up, which brokers do not reimburse on a lumper line.
- **Medium:** the surviving mutants. The make-whole without financing and the advice's linehaul share have no tests.
- **Low:** there is no field for a broker's receipt deadline.
- **Low:** blank optional fields silently become 0, except free hours, which silently becomes 2.
- **Low:** there is dead CSS copied from an hours-of-service tool.

## Upholstery shop job profit calculator

The reviewer is an independent upholstery shop owner, together with the bookkeeper who closes the shop's books.

- **Tests:** 29 of 29 passed before the fix.
- **Recomputes:** five hand-worked checks all matched. They covered job cost, margin, the target price (as margin, not markup), the season totals, bench use and break-even.

**Worst defect (medium):** labor is costed only for the minutes each job takes, but the page asks for paid bench hours per week. In the example, 721.8 of 1,668.5 bench hours are idle. If those hours are paid hourly, about $23,040 of wages appear nowhere, and the $31,632 season profit would be closer to $8,592. The page never stated this assumption.

**Fixed this round:** only the disclosure. The FAQ and README now say that idle bench time is not costed, and that an hourly employee's unused hours go in "Other fixed cost this season". A page test pins the sentence. The model is unchanged, so a later round should decide whether it ought to cost paid hours directly.

**Still open:**

- **Medium:** a blank field silently takes the example's value. A cleared seat price runs at $85.
- **Medium:** rent is never tested with a season shorter than 12 months, and the trade block's bench hours and the break-even rounding are untested.
- **Low:** there is no fabric yardage, pattern repeat or customer-supplied fabric, so a single piece cannot be quoted.
- **Low:** with 0 bench hours, the tool prints "946.7 of 0 bench hours" instead of a warning.
- **Low:** error messages use internal field names.
- **Low:** the "70% bench use" rule of thumb has no source.

## What changed since the last round

- **Same gate binds:** both ventures were new to the audit, and both stop at verification, as did the two sampled tools in round 127. The pattern holds: generated calculators get the formulas right, and their tests pin the formula but not the parsing or the advice built on it.
- **Input parsing again:** a comma inside a number broke a parser here, as a pasted `$9,000` did in round 127. Comma-separated free-text inputs are now a repeat defect class across rounds.
- **Rescoring:** the fixes are recorded per defect (`fixed_by`), so a later re-audit will rescore. This round's scores stand as they were before the fixes.
