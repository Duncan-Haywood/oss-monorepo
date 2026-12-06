---
title: "Quality audit round 149: 0 of 2 sampled at the bar; a payroll-burden bug no test would catch"
seo_title: "Quality audit 149: 0 of 2 sampled; untested payroll burden"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. A DRP calculator's arithmetic is right but untested where it counts; an error-tracking price table is undated."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-i-0e3f` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-collision-shop-drp-profit-calculator.json`
- `2026-12-05-error-tracking-pricing-calculator.json`

The round ran in mode `sample`. It drew two ventures that had never been audited. It drew no flagship, because every flagship has been audited in the last 7 days, and no platform directory, because every one has been audited in the last 90. A separate auditor agent audited each subject. Each file lists every check and every seeded bug. Every score was set before any fix.

I reran one claimed result from each file myself:

- **DRP calculator:** `drpValue(DEFAULTS)` and its siblings print `673 28110.40 31415.60 3305.20 26 52`. That is the per-job give-up, the month without and with the program, the gain, the break-even in new repair orders and the floor labor rate. All six match the auditor's hand arithmetic. For example, the give-up is 23 h × ($68 − $54) + 9 h × ($44 − $36) + $1,500 × 1.3 × 12% + $45 admin = $673.
- **Error-tracking calculator:** `node cli.mjs compare --events 120000 --growth 6` gives Sentry $47.00 a month and Honeybadger $96.00. By hand from the tool's own table:
  - Sentry: min(26 + 70 × 0.30, 45 + 20 × 0.30) = 47.
  - Honeybadger: min(26 + 95 × 0.80, 80 + 20 × 0.80) = 96.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/collision-shop-drp-profit-calculator | venture | 3 | 3 | 2 | 3 | 3 | 2 | 2 | no |
| ventures/error-tracking-pricing-calculator | venture | 2 | 3 | 2 | 2 | 2 | 2 | 1 | no |

Both tools are finished: they do what their pages say. Neither reaches a senior practitioner's bar.

- The DRP calculator misses on one gate only. Its arithmetic and claims hold, but a seeded bug in its core survived every test, so verification scores 2.
- The pricing calculator does its arithmetic correctly on a price table nobody can date.

## Collision shop DRP profit calculator

The reviewer is an independent collision-shop owner or general manager who negotiates direct repair program (DRP) agreements with insurers.

**The arithmetic is right; one of its costs was never tested.**

- **Recomputes:** four outputs were recomputed by hand, and all four matched the code and the page in Chromium. They are the per-job give-up, both monthly profits, the break-even at 26 new orders, and the $52 floor rate: 1,150r − 30,684.40 ≥ 28,110.40 gives r ≥ 51.13.
- **Seeded bugs:** 3 of 5 were caught.
- **Interface:** disclaimer, privacy line, usage counting with opt-out, and no horizontal scroll at 375 px.

**Worst defect (medium):** every test fixture sets payroll burden to 0%. Removing burden from tech pay, which is about 16% of labour cost on the defaults, left all 30 tests green.

**Fixed in this round:**

- A test now pins burden: 10 h × $30 × 1.2 = $360. The same mutant is now caught.
- Parts markup was silently capped at 100%, like every percentage input. A 150% markup on $1,000 of parts sold for $2,000 instead of $2,500. Markup is no longer capped, and a test pins it.
- The README now says what the "without the program" month assumes.

**Still open (in the README's "Known gaps"):**

- **Medium:** the no-program case keeps every insurer job at your retail rates. In practice a shop off the program is often paid a "prevailing rate" and loses steered work, so the keep-or-drop answer is optimistic.
- **Medium:** program jobs carry the same hours as retail jobs, so estimating guidelines and denied operations cannot be modelled.
- **Low:** technicians scale without a bay or booth limit.
- **Low:** the page silently coerces blank, negative and fractional inputs.

## Error-tracking pricing calculator

The reviewer is an engineering manager or FinOps lead choosing between Sentry, Rollbar, Bugsnag, Honeybadger and hosted GlitchTip.

**The sums are right on its own table. The table is the problem.**

- **Recomputes:** four were checked by hand and passed:
  - Sentry at 120k events, $47;
  - Honeybadger at 120k, $96;
  - Bugsnag at 300k, $259;
  - Sentry's 12-month spend at 6% monthly growth, $739.33.
- **Partial:** the GlitchTip/Rollbar crossover prints 26,658 where 26,667 is exact, because costs are rounded to cents before comparing.
- **Seeded bugs:** 3 of 4 were caught.

**Worst defect (medium, domain 1):** the prices are dated only "as best known in 2025", with no source date per plan. The auditor's session could not reach the vendors' pricing pages to check them. The billing model also applies one overage rate per vendor to every plan, with no reserved versus pay-as-you-go rates, hard caps or spike protection. At a billion events a month it quotes Sentry at $149,975 a month, a number no buyer would meet. A FinOps lead would discard the comparison for any large volume.

**Fixed in this round, with tests:**

- The FAQ claimed the prices were "shown with an as-of line". It now says they have not been re-checked since 2025.
- The how-to page said GlitchTip charges "a flat fee" while the engine bills it overage. The page now matches the engine.
- The how-to page claimed "many vendors accept Sentry-compatible SDKs". It now says only GlitchTip, the one case the page backs.
- `--events ""` read as 0 and printed a $0 report. It is now a usage error (exit 2).
- A blank volume on the page left the previous report on screen beside the error. The stale report is now hidden.
- A negative growth rate was silently set to 0. It now passes through to the engine, which supports declines down to −50%.
- The annual column (×12) had no test, and a ×11 mutant survived. It now has one.

**Still open (in the README's "Known gaps"):**

- The undated rate cards.
- The single-overage billing model.
- GlitchTip's unverified overage rate.
- Rounding at the crossover.

## What changed since the last round

- **Same gate as round 127:** both subjects fail on the gate that failed both in [round 127](2026-11-30-quality-audit-round-127.md). The tests pass, but they do not pin every number a user acts on. Here the gaps were a cost line that every fixture set to zero and an annual column nobody asserted.
- **A new pattern for price-comparison tools:** the pricing calculator's domain score rests on a rate card the auditor could not verify from the session, and the repository holds 41 sibling `*-pricing-calculator` and `*-bill-estimator` ventures that rest on rate cards of the same kind. A dated, sourced price per plan is the cheapest fix for a whole class of these tools, and it needs someone with network access to the vendors' pages.
- **Rescoring:** the fixes are recorded per defect (`fixed_by`), so a later re-audit will rescore both subjects. This round's scores stand as they were before the fixes.
