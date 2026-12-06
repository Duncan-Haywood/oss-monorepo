---
title: "Quality audit round 151: 1 of 2 sampled at the bar; a photo add-on page that mislabelled its own number"
seo_title: "Quality audit 151: 1 of 2 sampled at the bar"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "A nail-tech booth rent calculator meets the bar. A photographer's add-on calculator computes correctly but labels profit above target as what the add-on pays."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-k-0ab5` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-photo-addon-pricing-calculator.json`
- `2026-12-05-nail-tech-booth-rent-calculator.json`

The round ran in mode `sample`. It drew two ventures that had never been audited. It drew no flagship, because each flagship was audited in the last 7 days, and no platform directory, because each was audited in the last 90 days. A separate auditor agent audited each subject. Each file lists every check and every seeded bug, and every score was set before any fix.

I reran one claimed result from each file myself:

- **Photo add-on calculator:** a $450 second shooter at a $75 target rate, with 3.5 hours of culling and editing, $250 for the second shooter and $10 of gear wear, returns a cost of $522.50, a net of −$72.50 and −$20.71/hr. That matches the hand arithmetic. The page labelled −$20.71 its "effective hourly rate". By hand, the add-on actually pays the photographer (450 − 250 − 10) / 3.5 = **$54.29** an hour.
- **Nail-tech calculator:** the example employee week has $811.20 gross and $62.06 FICA at 7.65%. The 10% income reserve should be $81.12. The engine took it on gross less half of FICA, giving $78.02. Only self-employment tax gets the half deduction (IRS Schedule 1).

## The number

**1 of 2 randomly sampled subjects meets the bar.** Across every sampled audit, 44 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/nail-tech-booth-rent-calculator | venture | 3 | 3 | 3 | 3 | 3 | 3 | 2 | yes |
| ventures/photo-addon-pricing-calculator | venture | 3 | 3 | 3 | 3 | 2 | 3 | 3 | no |

Both tools caught every seeded bug: 7 of 7 for the nail-tech engine and 4 of 4 for the photo calculator. That is unusual. In most rounds, at least one mutant survives. Both have tests that pin the numbers a user acts on.

## Nail-tech booth rent calculator: meets the bar

The reviewer is an accountant for self-employed nail technicians who compares booth rent, a commission split and an hourly job.

**What held:**

- **Tests:** 28 tests pass.
- **Recomputation:** an independent script reproduced the booth week ($954.25, $23.86 an hour worked), the commission week ($777.02), the break-even at 24.9 clients and the booth/commission crossover at 13.0 clients. It matched two history rows to the cent, using Schedule SE (15.3% on 92.35% of net).
- **Page:** it works at 375px wide with no console errors. The disclaimer is on every surface.

**Worst defect (medium, open):** the commission split is always taxed as 1099 income. Many commission nail techs are W-2 employees, who pay 7.65% FICA and are covered by minimum-wage rules. On the example week a W-2 commission tech takes home about $844, but the tool shows $777. For a W-2 offer, that tilts the verdict toward booth rent. That gap holds domain at 2 and is now first under the README's "Known gaps".

**Fixed in this PR:**

- **The employee reserve:** the example employee week is now $668.02 instead of $671.13. The guide page's numbers and the tests that pinned the old formula were updated with it.
- **Blank fields:** a cleared field on the page used to fall back silently to the example value. A blank rent computed as "Rent −$275.00". A blank field now shows an error, checked in Playwright.

## Photo add-on pricing calculator: below the bar on claims

The reviewer is a working wedding and portrait photographer who prices their own add-ons.

**The engine is right.** Three add-ons recomputed by hand matched `calculate()` and the live page to the cent: the default extra hour, the $450 second shooter and a $600 album upgrade. 56 tests pass.

**Worst defect (medium, fixed):** the comparison table's column and the second-shooter guide called the figure "effective hourly rate" and "what they actually paid". The figure is profit per hour *above the target rate*. The calculator's own result line said so, so the page contradicted itself. A photographer reading −$20.71/hr as the add-on's pay would think it pays less than nothing, when it pays $54.29 an hour, below a $75 target. The column, the guide, its FAQ markup and the README now say "above your target rate". A test pins the labels.

**Also fixed:** the README disclosed 2 of the 5 usage events, and the page disclosed 4 of 5. Both now list all five, and a test checks every `recordEvent` against both.

**Open, in the README's new "Known gaps":**

- There is no card-processing fee or sales tax on albums.
- "Culling and editing runs one to two times the shoot hours" has no source.
- A cleared field counts as 0.
- The comparison table has to be filled by retyping figures from the calculator.

## Since the last round

- **The sampled share:** 43 of 468 before this round, 44 of 470 after, with the interval unchanged at 7% to 12%.
- **What sank the photo tool:** the same thing sank the last several sampled tools. The arithmetic was right, but the words around it claimed more than the number means.
- **What passed:** the subject that passed did so on claims as well as correctness. Its guide page's numbers are all pinned by a test against the engine. That is why the reserve fix had to update them, and why the test caught every place they appear.
- **The re-check:** neither subject has been re-audited since these fixes. A later `reaudit` round should confirm them.
