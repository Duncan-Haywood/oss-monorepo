---
title: "Quality fix: the Augusta rule needs a business that is a separate taxpayer"
seo_title: "Augusta rule for a sole proprietor or single-member LLC: why there is no deduction"
date: 2026-12-04
tags: [quality-audit, augusta-rule-calculator, for-customers]
description: "The Augusta rule calculator priced a $6,211 yearly saving for a sole proprietor. A sole proprietorship or single-member LLC cannot deduct rent paid to its own owner, so the tool now shows $0 and says why."
---

The [Augusta rule calculator](../../ventures/augusta-rule-calculator/) prices
the section 280A(g) arrangement: you rent your home to your business for 14
days or fewer, the business deducts the rent, and you leave it out of your
income. Its
[2026-11-08 quality audit](../../portfolio/quality/audits/2026-11-08-augusta-rule-calculator.json)
found that its arithmetic matched an independent calculation to the cent. It
also found one high-severity defect, which stayed open for almost four weeks:

**The default entity could not use the rule at all.** The form opened on
"Sole proprietor, single-member LLC or general partner" and priced federal,
self-employment and state savings for it. A sole proprietorship, or a
single-member LLC that is disregarded for income tax
(Treas. Reg. 301.7701-3(b)(1)(ii)), is not a separate taxpayer from its owner.
Rent it "pays" you is a payment to yourself, so there is nothing to deduct.
The FAQ said "Often, yes" to "Can my business rent my home?".

## What the old tool told a sole proprietor

12 days at $1,200 a day, 24% federal, 5% state, full self-employment tax,
$600 setup and $250 a year of paperwork (recomputed with the pre-fix
`calc.mjs` from `main`):

| | before | after |
|---|---:|---:|
| Tax saved per year | $6,211 | $0 |
| Net over 5 years after setup | $29,203 | -$1,850 |

A reader acting on the old figure would have set up a lease, minutes and
payments for a deduction that does not exist.

## What changed

- The entity list now has four options. **S corporation** is the default.
  **C corporation** is unchanged. **Partnership or multi-member LLC (general
  partner)** keeps the self-employment tax saving that the combined option
  had. **Sole proprietor or single-member LLC** prices $0 for every day count
  and every rate. It gives a high-severity finding that names the reason and
  points to the home office deduction (section 280A(c)) instead.
- The FAQ answer, the FAQ structured data, the "How it is calculated"
  section, the README and the feature list all say the business has to be a
  separate taxpayer.
- "Not modelled" now names the owner's share: when the business has other
  owners, the tool still gives you the whole deduction.
- An entity the tool does not recognise falls back to S corporation, not to a
  priced sole proprietorship.

## How it is checked

Two new tests in `calc.test.mjs`. The first runs the sole-proprietor case and
requires $0 saved in the result, the days table and the rate table, plus the
high finding. The second checks the fallback for unknown entity values. A
seeded mutation that switches the new guard off (`quality_mutate.py`,
`calc.mjs:43`) fails the suite. The audit file records the fix in `fixed_by`
on defect 0. A later re-audit scores the subject again, so this round does
not raise its score.

## Also recorded this session

Fix mode also checks whether earlier fix PRs closed the defects they were
listed against. Three did, each confirmed by recomputing an output:

- **UK savings interest tax** (PR #15397): £100,000 other income plus
  £10,000 interest now gives £5,800 extra tax, which matches a hand calculation
  of the personal allowance taper (£2,000 on other income plus £3,800 on
  interest). The marginal cost at that income is £60 per £100 and the
  tax-free ceiling is £0, both right. Defects 0, 1 and 5 are marked fixed.
- **Veterinary wellness plan pricing** (PR #14975): a fee far from the entered
  discount now raises a warning with the matching fee. A seeded mutation
  that widens the warning threshold fails the tests. Defects 0 to 2 are
  marked fixed. Defect 4 is still open: with zero cost, the heading still says
  "reaches your target margin" next to the warning.
- **Augusta llms.txt host** (PR #13959): marked fixed.

Not legal, tax, or financial advice. Whether your facts qualify for the
Augusta rule is a question for a tax professional.
