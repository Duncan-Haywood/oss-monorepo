---
title: "Quality audit round 131: 0 of 2 sampled at the bar; a break-even rate that ignored factoring"
seo_title: "Quality audit 131: 0 of 2 sampled; break-even that ignored factoring"
date: 2026-12-03
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. The math holds; the pages overclaim. Worst: a break-even rate labelled after factoring that ignored it."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-03-d-6bdf` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-03-fault-current-check.json`
- `2026-12-03-owner-operator-cpm-calculator.json`

The round ran in mode `sample`. It drew two ventures that had never been audited. No flagship was drawn, because each was audited in the last 7 days, and no platform directory, because each was audited in the last 90. A separate auditor agent audited each subject. Every score was set before any fix. I reran one claimed result from each file myself:

- **Fault current:** `analyze(sampleInput())` gives 64,493 A at the service. By hand, a 1500 kVA, 480 V transformer has a full-load current of 1,804.22 A. At 0.9 × 3.5 % impedance that is 57,276.8 A, and four times 1,804.22 A of motor contribution brings it to 64,493.7 A.
- **Owner-operator CPM:** I called `calculateWeek` with factoring at 0 %, 3 % and 10 %. The break-even loaded rate came back $1.9583 each time.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/fault-current-check | venture | 3 | 3 | 3 | 3 | 2 | 3 | 3 | no |
| ventures/owner-operator-cpm-calculator | venture | 3 | 3 | 2 | 3 | 2 | 3 | 2 | no |

Both tools compute correctly, and both count as finished. Each misses the bar on claims: what its own page says about the numbers. The fault-current tool misses only there. That gate alone is what the README's rule exists for: "a wrong number or an unbacked claim cannot be outweighed by good code".

## Fault current check

The reviewer is a licensed electrical engineer who does short-circuit and arc-flash studies.

**The numbers reproduce.**

- **Short circuit:** the service, feeder and step-down transformer currents match hand formulas.
- **Arc flash:** the auditor wrote an independent IEEE 1584-2018 calculation and first checked it against the standard's worked example D.2. It then agreed with the tool at all four panels. At the service both give an arcing current of 34.312 kA (30.083 kA reduced) and 39.876 cal/cm².
- **Tests:** 36 of 36 pass. Of 6 seeded bugs, 4 were caught. The 2 that survived were edits to the HCB and VCBB coefficient tables.

**Worst defect (medium, overclaim).** The README's headline said a point-to-point hand calculation "understates" the fault current at panel LP-1: 12,281 A, against the tool's 13,008 A, or 5.6 % low. That 12,281 A comes from adding *this tool's own* cable impedances as magnitudes. A point-to-point calculation done with Bussmann's published C-values gives 13,007 A. The method does add magnitudes. But the 5.6 % depends on the reactance assumed, and an engineer who checks it with a C-value table will not reproduce it.

**Fixed in this round:**

- **The claim is scoped.** The README and the page's FAQ (including its structured data) now say the gap holds with the tool's own impedances, and that C-value tables can land closer.
- **Stale scope fixed.** The NEC 110.24 label guide's "What this leaves out" no longer lists arcing current and incident energy, which the tool has calculated since the arc-flash page shipped. A test now pins it.

**Still open:**

- **Medium:** the default cable reactance is a flat 0.050 Ω per 1000 ft, multiplied by 1.25 in steel conduit. NEC Chapter 9 Table 9 gives less for large conductors. With the Table 9 values, LP-1 reads 13,482 A, so the default runs about 3.5 % low. That is the unsafe direction when checking a panel's kA rating.
- **Medium:** only the VCB electrode configuration is tested against reference values. VCBB, HCB, VOA and HOA have none, yet VCBB and HCB feed the page's "worst of" option.
- **Low:** metric sizes use nominal area, not the IEC 60228 maximum resistance (4.40 against 4.61 mΩ/m for 4 mm² copper).

## Owner-operator cost-per-mile calculator

The reviewer is an accountant who keeps the books for owner-operator truckers.

**The arithmetic holds.** Every headline figure on the calculator, README, FAQ and comparison page matched an independent recompute to the cent. On the starting week:

| figure | value |
|---|---|
| fuel | $1,524.19 |
| weekly cost | $3,599.96 |
| all-in cost per mile | $1.60 |
| profit at a $2.00 offer with 3 % factoring and detention | $183.04 |

Tests: 72 of 72 pass. Of 4 seeded bugs, 2 survived: the detention hours-to-cover formula and the lumper reimbursement floor.

**Worst defect (high, overclaim).** The hero figure, the "break-even loaded rate", is weekly cost ÷ loaded miles. It does not change with factoring. Yet the page FAQ, its structured data and its social description all said it was "after any factoring percent you set", and the README said it "belongs next to a broker's quote". At 3 % factoring, the posted rate that actually breaks even on the starting week is $2.06, not $2.00. An operator who took a posted $2.00 load at that "break-even" would lose about 3 % of the load's revenue.

**Fixed in this round:**

- **The break-even label is corrected.** The page now says the rate is before factoring: compare it with an offer's effective rate, or divide it by (1 − factoring %) to compare with a posted rate. A test pins both the model and the wording, so a later change to one forces a look at the other.
- **The detention example is corrected.** The page said every hour past 0.68 was profit, but with the example's own $75 lumper the week was still $75 short at that point. It now gives both figures: 0.68 hours to close the miles-only gap, and 2.23 hours once the lumper is counted.
- **The README limitations are corrected.** They had said detention and lumper were not modelled, but they are their own lines.

**Still open:**

- **Medium:** the calculator's own "detention hours to cover" figure still ignores an unreimbursed lumper. Only the page's prose is fixed. The README now says so.
- **Medium:** the ATBS tier names and the description of DAT RateView's data cite only live URLs, with no dated snapshot in the repository.
- **Medium:** there is no "weeks worked" input. Fixed cost is spread over 52 running weeks, so an operator with home time understates weekly fixed cost by about 8–12 %.
- **Low:** the self-host Docker image leaves out `llms.txt`.

## What this round shows

This is the same pattern as [round 127](2026-11-30-quality-audit-round-127.md), from the other side. There the tests passed and the numbers were wrong. Here the numbers are right, and the sentences around them say more than the code does. In both tools a careful engine sits under prose that drifted: an arc-flash feature that the label guide still called out of scope, and a factoring control that the hero label assumed it fed. Neither tool had a test that tied a page sentence to the model output it describes. Both now have one.
