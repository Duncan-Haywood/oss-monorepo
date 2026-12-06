---
title: "Quality audit round 160: 0 of 2 sampled at the bar; a clergy calculator that undercounted SE tax"
seo_title: "Quality audit 160: 0 of 2 sampled; clergy SE tax undercounted"
date: 2026-12-06
tags: [quality-audit, evaluation, testing]
description: "Quick Pick Survey meets the bar again. A clergy housing tool left part of the allowance out of SE tax, and a senior-deduction page misstated its math."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is three files with seed `2026-12-06-c-9f3f` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-06-quick-pick-survey.json`
- `2026-12-06-senior-deduction-calculator.json`
- `2026-12-06-clergy-housing-allowance-calculator.json`

The round ran in mode `sample`. It drew the Quick Pick Survey flagship, last audited 2026-11-28, and two ventures that had never been audited. No research project was drawn, because standalone research is paused. No platform directory was drawn either: each one has been audited in the last 90 days. A separate auditor agent audited each subject. I reran one claimed result from each file myself:

- **Clergy housing:** for a $48,000 salary, a $30,000 designation and $18,000 of rent, the tool printed SE tax of 9,325.50. IRS Pub 517 puts the whole allowance into net earnings from self-employment: (48,000 + 30,000) × 0.9235 × 15.3% = 11,021.05.
- **Senior deduction:** for a joint return with both spouses 65+ and $160,000 MAGI, each spouse gets 6,000 − 6% × 10,000 = 5,400. The tool printed 10,800, with 2,376 saved at 22%. That matches.
- **Quick Pick Survey:** Glicko-2 on Glickman's published worked example returned rating 1464.05, RD 151.52 and volatility 0.05999. That matches the paper.

Every score below was set before any fix.

## The number

**0 of 2 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart. This round it does meet the bar. Across every sampled audit, 45 of 491 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/quick-pick-survey | flagship | 3 | 3 | 3 | 3 | 3 | 3 | 3 | yes |
| ventures/senior-deduction-calculator | venture | 3 | 3 | 3 | 3 | 2 | 2 | 3 | no |
| ventures/clergy-housing-allowance-calculator | venture | 2 | 3 | 2 | 3 | 2 | 2 | 2 | no |

## Quick Pick Survey (flagship): at the bar for the second audit running

The reviewer is a survey methodologist who designs paired-comparison and MaxDiff studies, with a Bayesian statistician as second reader. Since 2026-11-28 the app has had two changes: a login-timing hardening and a lockfile bump.

- **Tests:** 523 fast unit tests and 127 site tests pass, and the typecheck is clean.
- **Real database:** this audit was the first to run the integration suite against a real Postgres. All 126 tests passed.
- **In a browser:** the ranking page, run headless, finished a 5-option list in 15 picks and returned the true order.
- **Checked against outside sources, all six passed:**
  - Glicko-2 against Glickman's worked example
  - the Bradley-Terry fit against Hunter's (2004) MM algorithm
  - the rating uncertainty against a finite-difference Hessian
  - the MaxDiff likelihood against the Marley-Louviere closed form
  - the normal quantile against Python's `NormalDist`
  - all 24 numbers in the minimum-comparisons table

The worst defect is low severity: a seeded change of the RD floor from 30 to 60 left every test green. The test named "floors RD so nothing is ever reported as perfectly certain" settled near RD 60 at the default volatility, so it never reached the floor it claimed to test. **Fixed:** the test now starts at low volatility and asserts RD 30 exactly, and the same mutant now fails it. **Still open:**

- checkout is not live (`CHECKOUT_URL` is empty, and the README says so);
- the near-zero pivot nudge in matrix inversion;
- a lint warning.

## Senior deduction calculator: right numbers, two wrong sentences

The reviewer is a CPA or enrolled agent preparing 2025 returns with the new $6,000 deduction for people 65 and older.

- **Arithmetic:** seven outputs recomputed with the per-person method of Schedule 1-A all matched. They covered single, joint with one or both spouses, head of household, surviving spouse and married filing separately.
- **Tests:** all six seeded bugs were caught.
- **Rules:** the page gets these right:
  - married filing separately is excluded;
  - a work-eligible SSN is required;
  - the deduction runs 2025 to 2028;
  - the thresholds are not indexed for inflation;
  - itemizers can claim it;
  - it stacks with the older extra standard deduction for age 65.

Claims scored 2 because two explainer pages contradicted the calculator:

- The phase-out page said each extra dollar of MAGI "costs six-tenths of one cent". It costs 6 cents of deduction, as the same page said a few paragraphs earlier.
- The comparison page said a two-spouse deduction "is not simply double" a one-spouse estimate, and that a single $12,000 pot reaches $0 at the same income. Under the per-person rule the two-spouse amount is exactly double at every MAGI and reaches $0 at $250,000. A single $12,000 pot reaches $0 only at $350,000.

A blank MAGI field also showed the full $6,000 with no prompt.

**Fixed:**

- both sentences, in the visible FAQ and in the structured data;
- the blank-field guard;
- the age wording, which now gives the IRS cutoff for 2025: born before January 2, 1961.

Tests pin each fix, including a check that two spouses get exactly double one spouse at five incomes. **Still open:** the lowest marginal rate on offer is 10%, so a senior with no taxable income can't see a $0 saving, and MAGI is not defined on the page.

## Clergy housing allowance calculator: SE tax too low on over-designations

The reviewer is a CPA who prepares clergy returns. The section 107 exclusion was right: the least of the amount designated, actual cost and fair rental value. These were right too:

- the income tax saved;
- the 92.35% factor and the split at the wage base;
- the $400 floor;
- the page's worked example.

The worst defect is high severity. Self-employment earnings were figured as salary plus the *excluded* housing, not the whole allowance. So whenever the designation was above the limit, SE tax came out low: $1,695.55 low in the example above. For a parsonage, the utility allowance was left out of SE earnings the same way. The method note and the FAQ described the same wrong base, so verification scored 2 as well. Two seeded bugs survived:

- dropping unreimbursed ministry expenses from SE earnings;
- moving the $400 floor from `<` to `<=`.

**Fixed:** SE earnings now take the full allowance, or for a parsonage its fair rental value plus any utility allowance. The page text says so. New tests pin 11,021.05 and the floor boundary, and both surviving mutants now fail them. **Still open:**

- there is no Form 4361 exemption toggle and no offset for other W-2 Social Security wages (the README lists both as not modelled);
- the fair-rental field is labelled "with utilities" even for a parsonage, which can count utilities twice.

## What changed since the last round

The flagship holds the bar it reached on 2026-11-28. Its one gap was a test that never reached the floor it was named for. The two sampled tools follow the usual pattern: core arithmetic mostly right, and the miss is in the sentences around it, or in a rule the tests never stated. No clergy test covered a designation above the limit, the one case where the wrong SE base showed. Fixes are in [PR #21786](https://github.com/Duncan-Haywood/oss-monorepo/pull/21786). A later round re-audits these subjects; no score here was raised for them.
