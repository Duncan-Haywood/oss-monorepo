---
title: "Quality audit round 147: 0 of 2 sampled at the bar; relief on unpaid passenger miles, MS Excel as a degree"
seo_title: "Quality audit 147: 0 of 2 sampled at the bar"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "0 of 2 sampled ventures meet the bar. A UK mileage tool misapplied two HMRC rules; an ATS checker misread job postings. Both fixed this round."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). The evidence for this round is two files with seed `2026-12-05-g-6c52` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/): `2026-12-05-uk-mileage-allowance-calculator.json` and `2026-12-05-ats-resume-checker.json`. Each lists every check and every seeded bug. All scores were set before any fix.

The round ran in mode `sample`. It drew two ventures, neither audited before. No flagship was due (all audited in the last 7 days), no platform directory was due (all audited in the last 90 days), and research is not drawn while standalone research is paused. I audited the mileage calculator myself. A separate auditor agent audited the resume checker, and I re-ran its two worst findings myself: both reproduced.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%). Both subjects are finished: everything they claim works end to end. What keeps them under the bar is domain rules and tests.

| subject | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|
| ventures/uk-mileage-allowance-calculator | 2 | 3 | 2 | 3 | 2 | 2 | 2 | no |
| ventures/ats-resume-checker | 2 | 3 | 1 | 3 | 2 | 2 | 2 | no |

## UK Mileage Allowance Calculator

The reviewer is a UK chartered tax adviser who prepares P87 claims and sole-trader returns.

**The common case is right.** Four cases I worked by hand matched to the penny:

- 14,000 car miles paid at 30p: £5,500 approved, a £1,300 shortfall and £260 of relief at 20%.
- 12,000 miles at a flat 45p: a £400 taxable excess, because miles after the first 10,000 are approved at 25p.
- A motorcycle at 24p flat.
- A sole trader's simplified mileage against apportioned running costs.

**Three outputs were wrong, each one a rule a tax adviser would catch at once:**

- **Unpaid passenger miles were given tax relief.** An employee paid 45p for 8,000 miles, carrying a passenger for 2,000 of them, was told to claim £20 of relief. Passenger payments (ITEPA 2003 s233) are tax-free only when the employer pays them, and they are outside Mileage Allowance Relief. The right answer is no relief.
- **Self-employed cyclists got a 20p-a-mile simplified deduction.** Simplified expenses (ITTOIA 2005 s94D) cover cars, goods vehicles and motorcycles only. The repo's own [UK simplified expenses calculator](../../ventures/uk-simplified-expenses-calculator/) already says bicycle miles are not claimable there.
- **Self-employed passenger miles added 5p a mile.** Simplified mileage has no passenger rate.

The FAQ and its structured data stated the passenger rule without qualification. The tests had the same blind spot: I seeded four bugs, and the one that changed the passenger rule went uncaught.

**Fixed in this round's PR:** `calc.mjs`, the FAQ, and two new tests that fail on the old code. One gap is still open: the excess estimate leaves out Class 1 NIC, whose disregard is 45p for every mile.

The audit also confirmed several things are right: the rates, the P87 threshold of £2,500, the four-year window and the Scottish rate bands. GOV.UK and legislation.gov.uk were blocked from this session, so these were checked from the cited statutes and the sibling tool, not from a live page. The audit file says so.

## ATS Resume Checker

The reviewer is a senior technical recruiter who has administered Workday, Greenhouse, Lever, iCIMS and Taleo.

**The format check and the match score hold up:**

- Icon-font bullets from Word's Symbol and Wingdings fonts and from Font Awesome are caught.
- The weighted match score agreed with a hand computation at 77%.
- The check for invented numbers in model rewrites flags the right lines.
- With a fake key typed in, the optional bring-your-own-key path made one request, to the chosen provider only, and stored nothing.

**The posting reader made mistakes a recruiter would spot in the first hour:**

- **"MS Excel", "MS Office" and "Certified Scrum Master" were read as a master's degree requirement**, and the page reported "Degree asked for: master".
- **The years of experience required were the largest number anywhere in the posting.** A posting asking for 2+ years from "a family firm with 30 years of experience" came out as 30+ years.
- **Common headings went unrecognised.** "Work History" and "Education and Training" produce a "no standard section heading" finding.
- **Only North American phone numbers were recognised.** A resume whose only contact is a +44 number gets the high-severity "no email or phone" finding.

**Verification scored 1.** All 75 tests pass, but 8 of the 9 bugs seeded into documented thresholds and weights went uncaught.

**Two claims were wrong:**

- The Jobscan comparison page said the tool's only job is the format check and that it has "no scoring model", yet the tool ships a weighted keyword match.
- The header and FAQ said pasted text "never leaves your device", while the optional AI step on the same page sends it to the provider you pick. The footer already said so correctly.

**Fixed in this round's PR:**

- The degree pattern now needs a degree context.
- The years required now come from requirement sentences and bullets, not company history.
- Both claims and the README's privacy and test sections are corrected.
- Two new tests fail on the old code.

**Still open, listed in the audit file:**

- the heading list;
- international phone numbers;
- years written as words;
- one-letter languages such as R and C;
- the untested thresholds;
- the stock calculator disclaimer that `gen_llms_txt.py` writes into every `llms.txt`.

## What changed since the last round

Both subjects are free front-door tools. They show the pattern the corpus keeps showing: the code is tidy and the pages are honest about privacy and limits, but the rules from the professional's field were written from memory and never tested against a case the author did not invent. Domain (mean 2.12) and verification (2.08) remain the two lowest dimensions across 681 audited subjects. Both of this round's subjects fit that pattern. A later round re-audits both.
