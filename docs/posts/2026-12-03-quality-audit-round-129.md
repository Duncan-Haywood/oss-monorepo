---
title: "Quality audit round 129: 0 of 2 sampled at the bar; right numbers, untested rules"
seo_title: "Quality audit 129: 0 of 2 sampled; right numbers, untested rules"
date: 2026-12-03
tags: [quality-audit, evaluation, testing]
description: "An Indian advance-tax calculator and a wedding seating optimizer both computed correctly, but seeded bugs in their core rules passed every test. Both are fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). The evidence for this round is in two files with seed `2026-12-03-b-9f8b` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-03-in-freelancer-advance-tax-set-aside-calculator.json`
- `2026-12-03-event-seating-chart-optimizer.json`

Each file lists every check and every seeded bug. All scores were set before any fix.

The round ran in mode `sample` and drew two ventures that had never been audited. It drew no flagship and no platform directory, because each one has been audited recently. Each subject had its own auditor agent. I reran one claimed result from each file myself:

- **Advance tax:** for FY 2025-26 under the new regime, `incomeTax(3500000, "2025-26")` returns 6,55,200. By hand from the s.115BAC(1A) slabs:
  - up to ₹24 lakh: 0 + 20,000 + 40,000 + 60,000 + 80,000 + 1,00,000 = 3,00,000
  - the next ₹11 lakh at 30%: 3,30,000
  - tax 6,30,000, plus 4% cess, gives 6,55,200
- **Seating:** six guests at tables of three, with `A ++ B`, `A !! C`, `B + C`, `D + E`, `E + F`, `D ! F`. The optimizer scores 15 and meets 4 of 6 wishes, with no rule broken. Worked by hand, A and B sit together and C sits apart. Adding D or F to A and B scores 12 + 3 = 15. Adding E scores 12 + 3 + 3 − 6 = 12.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/in-freelancer-advance-tax-set-aside-calculator | venture | 3 | 3 | 2 | 3 | 3 | 2 | 2 | no |
| ventures/event-seating-chart-optimizer | venture | 3 | 3 | 2 | 3 | 2 | 3 | 3 | no |

Both tools return the right numbers. Both miss the bar on the same gate: verification. Their tests check the outputs the authors thought to check. Bugs seeded into the rules a user relies on most went unnoticed. In the tax calculator, 4 of 6 seeded bugs survived. In the seating optimizer, 2 of 5 survived.

## Freelancer advance-tax set-aside calculator (India)

The reviewer is a Chartered Accountant who files ITR-4 returns for freelancers.

**The arithmetic is right; the statutory edges were untested, and one piece of advice was wrong.**

- **Recomputes:** the slab tax, the s.87A rebate with marginal relief, cess, the s.211 instalments and the s.44ADA limits all matched. One case: ₹12.5 lakh of profit gives slab tax of 67,500. Marginal relief caps it at the ₹50,000 earned above ₹12 lakh, and cess brings it to ₹52,000.
- **Seeded bugs:** the tests caught changes to the cess rate and to marginal relief. Four survived: the 45% instalment due 15 September, the ₹75 lakh low-cash limit for 44ADA, the eligibility boundary, and the ₹10,000 advance-tax threshold.

**Worst defect (medium):** a 44ADA user who switches to actual expenses was told this "can require maintaining books and an audit for five years". The five-year lock-in is the s.44AD rule for businesses. Under s.44ADA(4), declaring profit below 50% means books (s.44AA) and an audit (s.44AB) for that year only, and only when income is above the exemption limit. A freelancer could have stayed on 44ADA when declaring actual expenses would have cost less, out of fear of a burden that does not apply.

**Fixed in this round:**

- The advance-tax test is now `>= 10000`, matching s.208's "ten thousand rupees or more". The tool had told someone owing exactly ₹10,000 that no advance tax was due.
- The opt-out advice now cites s.44ADA(4) correctly.
- Four new tests pin the s.208 boundary, the s.211 percentages and both 44ADA limits. All four surviving bugs now fail the suite, which has 29 tests.

**Still open (low):**

- TDS under s.194J is not credited. The page says so.
- Under 44ADA, the table still shows four instalments, where one by 15 March would do.
- The page says "consultants" where the law says "technical consultancy".
- Totals are not rounded to the nearest ₹10 under s.288A/288B.

## Event seating chart optimizer

The reviewer is a senior wedding planner who builds a seating chart for every client.

**The search is strong; the tests and two page claims were not.**

- **Correctness:** the auditor wrote an independent brute-force search using the published weights. Across 296 random guest lists of 6 to 9 people, the optimizer found the best score every time. It never broke a capacity, pin or step-free rule.
- **The page and the find-your-table server** worked end to end, walked through in Playwright.

**Worst defect (medium):** the last improvement pass checks that a wheelchair user stays at a step-free table. Removing that check, from either the move or the swap, left all 85 tests green. A regression could have seated a guest at a table they cannot reach, and nothing would have flagged it.

**Fixed in this round:**

- A new test runs 200 brute-force instances with an accessible guest, pins, larger tables and group mixing. It catches both mutants.
- That makes the README's claim, "tested against exhaustive search on hundreds of small random lists", true. Before, the suite had one test of 60 lists.
- The page's "Not modelled" list named wheelchair access, though the same page offers an accessible-tables rule. It now says what the rule covers.
- The README said the tool "does not draw a floor plan", next to a "Print floor plan" button. That is corrected.

**Still open:**

- **Medium:** with "fill evenly" on, pinned guests are checked against the even share rather than the table's seats. Pinning 6 guests to an 8-seat table at a 10-guest event is refused as "holds 5".
- **Low:** the headline "most wishes met" is really a weighted score.
- **Low:** couples are kept together by weight, not as a hard rule.
- **Low:** the wish-met test is written out three times.

## What changed since the last round

- **The pattern holds:** in [round 127](2026-11-30-quality-audit-round-127.md), too, tests passed without pinning the numbers a user acts on. Here the core outputs were right, yet seeded bugs in boundary rules still survived.
- **Rescoring:** each fix is recorded per defect (`fixed_by`), so a later re-audit can rescore these two subjects. This round's scores stand as they were before the fixes.
