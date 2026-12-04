---
title: "Quality fix: the Augusta rule pays a sole proprietor nothing, and two other open defects"
seo_title: "Does the Augusta rule work for a sole proprietor or single-member LLC?"
date: 2026-12-04
tags: [quality-audit, augusta-rule-calculator, uk-savings-interest-tax-calculator, veterinary-wellness-plan-pricing-calculator, tax]
description: "Our Augusta rule calculator priced a $3,800 saving for a sole proprietor who can deduct nothing. Fixed, along with the UK savings tool's ISA saving and the vet plan tool's a la carte margin."
---

A quality fix session works the queue of defects that earlier audits found
and nobody has closed. Today's queue had about 40 high-severity rows outside paused research, every one of
them "assumed fixed": the audit listed some fix PR, but nobody had recorded
which defects that PR closed. Since a re-check on 2026-12-01 found that 59 of
100 such defects were not fully closed, the first job on each row is to look.
This session took three subjects. One high defect was still open on `main`;
two had been closed by their earlier PR and are now marked as such, and the
medium and low defects left behind in all three are fixed here.

## Augusta rule calculator: a sole proprietor cannot rent to themselves

The [Augusta rule calculator](../../ventures/augusta-rule-calculator/) prices
IRC section 280A(g): rent your home to your business for 14 days or fewer,
the business deducts the rent, and you leave it out of your income.

The [audit of 2026-11-08](../../portfolio/quality/audits/2026-11-08-augusta-rule-calculator.json)
found the tool's first entity option, "Sole proprietor, single-member LLC or
general partner", priced with federal, self-employment and state savings. A
sole proprietorship, or a single-member LLC taxed as one, is not a separate
taxpayer from its owner (a "disregarded entity", Treas. Reg.
301.7701-2(a)). Rent it "pays" you is money moving from one of your pockets to
the other. Nothing is deducted. At 10 days and $1,000 a day, a 24% federal rate
and full self-employment tax, the old tool reported $3,813 a year saved; the
right figure is $0. The FAQ answered "Can my business rent my home?" with
"Often, yes", and said nothing about this.

That defect was still open on `main`: the PR the audit listed fixed only an
`llms.txt` link. Now:

- "Sole proprietor or single-member LLC" is its own option. It prices $0
  (yearly costs still count against you) and shows a high-severity finding
  that says why and which entities the arrangement does work for (S
  corporation, C corporation, partnership).
- "Partnership or multi-member LLC (general partner)" keeps the
  self-employment tax saving on 92.35% of the rent, with a new note: the
  partnership's deduction is split among partners by profit share, so the
  figures assume your household takes all of it.
- A missing or unknown entity in a shared link now falls back to S
  corporation, not to a sole proprietor priced with a saving.
- The FAQ (page and FAQPage JSON-LD) and the README say the same thing.

Three tests pin it; a seeded mutation that removes the $0 rule fails them.
The tool still does not prorate the Social Security wage base or model the
0.9% Additional Medicare tax (audit defect 1, medium, open).

## UK savings interest tax: the ISA saving was the whole tax bill

The [UK savings interest tax calculator](../../ventures/uk-savings-interest-tax-calculator/)
had a high defect from the
[audit of 2026-11-13](../../portfolio/quality/audits/2026-11-13-uk-savings-interest-tax-calculator.json):
above £100,000 it left out the tax that the lost personal allowance adds to
other income. PR #15397 fixed that, and a hand check against the GOV.UK
2026/27 bands agrees: £100,000 other income and £10,000 interest costs £5,800
(£3,800 on the interest after the £500 allowance, plus £2,000 on the £5,000 of
allowance it removes), the next £100 costs £60, and nothing is tax-free. The
same PR closed the marginal-cost, Self Assessment, whole-pound and stale-rate
defects, which are now marked fixed by it.

Two were still open. The "ISA saving" equalled the whole tax, although you can
pay only £20,000 a tax year into ISAs: on the sample pot of £70,000 at 4.5%,
£20,000 earns £900 of the £3,200 interest, and moving it saves £180 a year,
not £440. The finding now says that, whenever the pot is over £20,000. And no
test sat on the Personal Savings Allowance cliff: a mutant that moved the
basic-rate edge by a pound survived. Two tests now pin the £1,000 allowance at
exactly £37,700 of taxable income (£42,570 other + £7,700 interest = £1,340
tax) and the £500 allowance above it (£60,000 + £2,000 = £600).

## Veterinary wellness plan pricing: the a la carte comparison skipped card fees

The [vet wellness plan calculator](../../ventures/veterinary-wellness-plan-pricing-calculator/)'s
high defect (the plan discount changed nothing) was closed by PR #14975 with a
warning that names the fee matching the discount you typed; it is now marked
so. What was left: the "sell the same visits a la carte" margin did not
subtract card fees while the plan margin did, which made the plan look worse
than it is. On the example that is $464.74 per client after fees (807.50 ×
0.965 − 314.50), not $493. A service with a cost above its list price now
warns, and a line skipped for a thousands comma ("1,200") says why. Using one
utilisation rate for every service (audit defect 3, medium) is still a limit,
disclosed in the README.

## What this does not change

Scores stay where the audits put them. A later re-audit will decide whether
these fixes bring any of the three to the bar. All three tools are free
calculators, not tax advice: whether an Augusta arrangement or an ISA move
suits you is a question for a tax professional.
