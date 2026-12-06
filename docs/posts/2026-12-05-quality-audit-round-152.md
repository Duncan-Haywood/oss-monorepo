---
title: "Quality audit round 152: 0 of 2 sampled at the bar; a missed pay crossover and a rebate that kept its credit"
seo_title: "Quality audit 152: 0 of 2 sampled; missed crossover, rebate credit"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Neither sampled calculator meets the bar. A vet pay tool missed a crossover at a round number; a solar tool kept the full tax credit after a rebate. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is in two files with seed `2026-12-05-l-5b6c`, in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-commercial-solar-ppa-lease-buy-calculator.json`
- `2026-12-05-veterinarian-associate-pay-calculator.json`

Each file lists every check and every seeded bug. Every score was set before any fix.

The round ran in mode `sample` and drew two ventures that had never been audited. No flagship was drawn: each one has been audited in the last 7 days. No platform directory was drawn either: each one has been audited in the last 90 days. A separate auditor agent audited each subject. I reran one result from each file myself, as described below.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/commercial-solar-ppa-lease-buy-calculator | venture | 2 | 3 | 1 | 3 | 3 | 2 | 2 | no |
| ventures/veterinarian-associate-pay-calculator | venture | 2 | 2 | 2 | 3 | 2 | 2 | 2 | no |

Both tools get the happy path right to the cent. Both fail for the same reason as most earlier rounds: the tests pass but do not pin the numbers a user acts on. All 4 seeded bugs survived in the solar tool, and 2 of 4 in the vet pay tool.

## Commercial solar PPA, lease or buy

The reviewer is a commercial solar finance analyst, or a CPA who advises a taxable business on the investment tax credit (ITC).

**What works.** All 24 tests pass, and the page works end to end at phone width, CSV export included. Six outputs match an independent model to the cent:

- buy NPV, IRR and payback;
- PPA NPV;
- the loan payment;
- the break-even PPA rate.

Year 1 of the buy case, worked by hand:

- cost $210,000; the 30% ITC is $63,000;
- the depreciable basis is $178,500, the cost less half the credit;
- MACRS year-1 depreciation (IRS Pub 946, Table A-1, 20%) is $35,700;
- the year-1 cash flow is $17,400 + 0.21 × $18,300 + $63,000 = **$84,243**.

The tool gives the same figure.

**Worst defect (high).** The "upfront rebate or grant" came off the cash price only. The credit stayed at 30% of the gross cost and depreciation ran on the gross basis. With a $50,000 rebate, the tool overstated buying by $10,000 to $15,000, enough to change which option ranks first.

**Fixed in this PR.** A rebate is now treated as non-taxable (IRC §50(c)), so it reduces both the credit base and the depreciable basis. The field says so. New tests pin:

- buy year 1 at $84,243;
- the same year with a $50,000 rebate, at $67,458;
- PPA year 1 after tax, at $3,732.75.

The half-credit basis mutant that survived the audit now fails a test.

**Still open.** These defects remain:

- bonus depreciation is not modelled (medium);
- the 30% ITC note gives no date, although the 2025 law change ends the credit for most solar placed in service after 2027 (low);
- a system bought out at the end of a PPA or lease gets no depreciation of the buyout and no inverter replacement (low).

## Veterinarian associate pay

The reviewer is a veterinary compensation consultant, or a practice-management CPA who reviews "greater of base or % of production" (ProSal) contracts.

**What works.** All 29 tests pass. The sample offers at $800,000 of production recompute by hand to $164,733.33 and $167,000, with crossovers at $574,074 and $925,926.

**Worst defect (high).** `crossovers()` scans a 4,000-step grid and dropped any crossing that landed exactly on a grid point. At round contract numbers that happens often. I reran the auditor's case myself: a $150,000 salary against greater of $100,000 or 20% crosses at 0.20 × $750,000 = $150,000. The tool returned no crossover at all. The page then said one offer "pays at least as much at every production level tested", while its own table showed each offer winning somewhere.

**Fixed in this PR.** A crossing on a grid point is now found, and the case above returns exactly $750,000. A curve that touches the other without crossing is still not counted. Both cases have tests. The FAQ no longer promises a figure the page only shows in one case. "Not modelled" now lists per-pay-period payment and negative accrual: the tool takes greater-of on the year's total, not pay period by pay period as most contracts do.

**Still open.** Two defects remain:

- the "Cash pay you want" field is parsed but its result is never shown (medium);
- the no-crossover sentence hard-codes "2.5 times your expected production" (low).

## What this round adds

Both worst defects were boundary or input cases one hand-computed test would have caught. Neither tool had such a test. The same pattern shows in the scoreboard: verification averages 2.08 of 4 across 681 subjects, the lowest of the seven dimensions after fitness.
