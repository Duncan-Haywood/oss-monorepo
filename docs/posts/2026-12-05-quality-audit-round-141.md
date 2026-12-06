---
title: "Quality audit round 141: 1 of 2 sampled at the bar; a gauge study that analysed the trial number"
seo_title: "Quality audit 141: 1 of 2 sampled; a Gage R&R read the trial column"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Gage R&R meets the bar but read a Trial column as the measurement; the Indian advance-tax calculator's tax is right but its 44ADA advice was not. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-090f` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-gage-rr.json`
- `2026-12-05-in-freelancer-advance-tax-set-aside-calculator.json`

The round ran in mode `sample`. It drew the chant-forge flagship and two ventures that had never been audited. No platform directory was drawn, because each one has been audited in the last 90 days. **The flagship was not re-audited.** Chant Forge was audited twice on 2026-11-19. Its only commit since then is the bulk move of its files into `ventures/`, and the README says not to re-audit what nobody changed. A separate auditor agent audited each venture. Every score was set before any fix, and I reran one claimed result from each file myself:

- **Gage R&R:** on the AIAG MSA 4th edition ANOVA example, the CLI reports repeatability 0.199933, gauge R&R 0.302372 (27.86% of study variation) and 4 distinct categories. The manual prints 0.199933, 0.302373 and 4. The same file, with its columns renamed `Part,Operator,Trial,Diameter`, reported **100% and 0 categories**.
- **Advance tax:** at ₹12.5 lakh of profit the tool returns ₹52,000. By hand: slab tax is ₹67,500, section 87A marginal relief caps it at the ₹50,000 above ₹12 lakh, and 4% cess makes ₹52,000. At ₹70 lakh with actual expenses, both the tool and my hand sum give ₹17,47,200 (surcharge not modelled, as the page says).

## The number

**1 of 2 randomly sampled subjects meets the bar.** Across every sampled audit, 44 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/gage-rr | venture | 3 | 3 | 3 | 2 | 3 | 2 | 3 | yes |
| ventures/in-freelancer-advance-tax-set-aside-calculator | venture | 3 | 3 | 2 | 3 | 3 | 2 | 2 | no |

## Gage R&R

The reviewer is a quality engineer who runs measurement system analysis to the AIAG manual.

**It meets the bar, with one high-severity defect.**

- **Numbers:** an independent Python ANOVA matched the AIAG worked example, the interaction-kept variant (with its negative interaction clamped to zero and a note), the benchmark study and the nested example. The repeatability interval equals the exact chi-square interval. The gauge R&R interval's upper bound equals Graybill–Wang.
- **Tests:** 43 of 43 pass. The coverage simulation reproduces its stored output byte for byte. 5 of 7 seeded bugs were caught; the two that survived were the column fallback below and the 30% band boundary.

**Worst defect (high):** if the measurement column had a name the tool did not know, it took the first numeric column left over. In a `Part,Operator,Trial,Diameter` export, that is the trial index. The verdict was "needs improvement" with no warning, while the page said trial columns are ignored. **Fixed in this round's PR.** Columns named like a trial or run are now skipped, and two numeric candidates give an error asking which is the measurement. The new test fails on the old code.

Also fixed: the page put the 14.7% "drop the single-run case" figure under the interaction-kept heading. With the interaction kept it is 15.1%. Two low defects are now listed under the README's Limits:

- with a negative interaction, the reproducibility interval is centred on the unclamped sum;
- the negative-component note names repeatability even for terms tested against another mean square.

## India freelancer advance-tax set-aside calculator

The reviewer is an Indian chartered accountant who advises freelancers.

**The tax is right; the advice around it was not at the bar.**

- **Numbers:** ten cases were recomputed from the Finance Act 2025 rules and all matched to the paisa: the section 115BAC slabs, the section 87A rebate with marginal relief, 4% cess and section 44ADA at 50% of receipts with the ₹50 lakh / ₹75 lakh limit.
- **Tests:** 25 of 25 pass, but 4 of 7 seeded bugs survived. Moving the ₹10,000 advance-tax threshold, the 44ADA eligibility boundary, the September 45% instalment or the surcharge trigger left every test green. The surcharge test matched a scope note that is always shown.

**Worst defects (medium):**

- The text for leaving 44ADA warned of keeping books and an audit "for five years". That lock-out is section 44AD's, which covers businesses. Under section 44ADA(4), books and audit apply only to the year a lower profit is declared above the exemption limit.
- 44ADA filers were shown four quarterly instalments, though section 211(1)(b) gives them one, by 15 March. The tool's own note said so.

**Fixed in this round's PR:**

- the section 44ADA(4) wording;
- a single 15 March row for 44ADA filers;
- tax of exactly ₹10,000 now counts as owing advance tax (section 208 says "ten thousand rupees or more");
- equal taxes read "the same as", not "more than";
- hex input is rejected;
- "consultants" became "technical consultants";
- the headline says "% of receipts", which is what it computes.

A new test pins each of these, plus the quarterly percentages and the surcharge boundary. Still open (low): there is no input for TDS already deducted by clients, no section 234B/234C interest, and no residency question for the 87A rebate. The page states the TDS gap.

## What changed since the last round

Both subjects score 3 on correctness: their headline numbers are right against the standard. They lost points around those numbers. One trusted a column guess without saying which column it used. The other carried a rule from the neighbouring section. As in [round 127](2026-11-30-quality-audit-round-127.md), weak tests are the most common gap. Here they let a wrong threshold and wrong boundaries pass with every test green.
