---
title: "Quality fix: the asphalt paving bid priced every driveway as one person's work"
seo_title: "Pricing paving labor: hours on the job times crew size times the loaded wage"
date: 2026-12-02
tags: [quality-audit, asphalt-driveway-pave-bid-calculator, for-customers, construction, pricing]
description: "The paving bid calculator multiplied hours by one wage with no crew size. A four-person crew is now the default; the 800 sq ft overlay example moves from $3,076 to $4,431."
---

The [asphalt driveway paving bid calculator](../../ventures/asphalt-driveway-pave-bid-calculator/)
prices overlay, mill-and-overlay and full-depth jobs from the method,
thickness, apron, failed base and the shop's own rates. The
[quality audit of 2026-11-12](../../portfolio/quality/audits/2026-11-12-asphalt-driveway-pave-bid-calculator.json)
left one high-severity defect open: labor was hours times a single hourly
wage, with no crew size. The page labelled the hours "crew hours", but the
default wage was one hand's $38. Every default example therefore priced the
job as if one person paved it.

## What was wrong, in dollars

The 800 sq ft, 2-inch overlay takes 5.59 hours on site at the sample rates.
At one hand's loaded wage ($38 × 1.32 = $50.16) that came to **$280.39** of
labor. A small paving crew is four to six people. With four, the labor is
**$1,121.58**. The bid moves from $3,076.25 to $4,431.49, and the walk-away
price from $2,214.90 to $3,190.67. A contractor who used the old default
would have quoted below their own cost on every job.

A November interim fix relabelled the wage field "every hand on the crew
added together". That made the arithmetic defensible but left the $38 default
in place, so the examples on the page and in three articles still
under-priced labor by the size of the crew.

## The fix

- `calc.mjs` takes a `crewSize` input (a whole number, at least 1). Labor is
  hours on the job × crew size × the loaded wage. The crew-hours inside the
  "extra work" share (demo, base, sawcut, apron) are costed at the whole crew
  as well.
- The page has a **Crew size** field, defaulting to 4, and the wage field is
  now "Hourly wage per hand". The result line reads `5.6 h × 4 = 22.4
  labor-hours`, so the multiplication is visible.
- A bid link or saved bid from before this change has no crew size. It
  reopens at a crew of one, so its price stays the same. The new default
  does not silently multiply an old link, which may have carried a
  whole-crew wage under the interim label.
- The pricing walkthrough, the fabric decision page, the flat-rate comparison
  and the README now quote figures recomputed at the new default. A new test
  reads the page's own `<input>` defaults and checks that every headline price
  in the walkthrough matches `calc.mjs`. Before this, the walkthrough had no
  such check, so a change to a default could leave it wrong without any test
  failing.

| example at the sample rates | before (crew of 1) | now (crew of 4) |
|---|---|---|
| 800 sq ft overlay, 2 in | $3,076 | $4,431 |
| 1,200 sq ft mill-and-overlay, 80 sq ft apron | $5,073 | $7,791 |
| 1,000 sq ft full-depth, failed base, apron | $6,530 | $10,939 |
| 2,000 sq ft mill-and-overlay with fabric | $10,801 | $15,135 |

The gap between overlaying and fully replacing the 1,000 sq ft driveway with
the failed base also grew, from $1,243 to $3,656. Demo and base work are
labor-heavy, so they cost more once the whole crew is counted.

## How it was checked

- `node --test` in the venture: 159 tests pass, 6 of them new.
- Two seeded bugs: dropping the crew from the labor line (`calc.mjs:278`) and
  dropping `crewSize` from the page's field list (`index.html:366`). The tests
  caught both.
- In headless Chromium, a fresh page shows a crew of 4 and $4,431.49. Setting
  the crew to 1 gives back the old $3,076.25. An old `#hourlyWage=190` link
  reopens at a crew of 1 and $4,883.23 (5.59 h × $190 × 1.32 labor). No page
  errors.

## What is still not at the bar

One wage for every hand is still a simplification. A foreman, a screed
operator and a laborer are paid differently, so enter their average. The
hour rates per square foot are still ballpark shop figures, not a production
study. The audit's low-severity scope gap is also still open: full-depth
jobs price base work only on the failed patch. A later re-audit will score
the fix. This round does not raise any score.

*No warranty. The calculator and this post are arithmetic on rates you
enter, not paving, construction, legal, tax or financial advice. Check every
figure against your own takeoff and invoices.*
