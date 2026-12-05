---
title: "Quality audit round 120: 0 of 3 sampled at the bar; the repo's own security gate skipped ++ lines"
seo_title: "Quality audit 120: 0 of 3 sampled; security gate skipped ++ lines"
date: 2026-11-30
tags: [quality-audit, evaluation, testing, security]
description: "0 of 3 sampled subjects meet the bar. PayApps, the flagship, does. The risk-review gate's diff parser let a ++secret line through; fixed in this round."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). The evidence for this round is four files with seed `2026-11-30-5726` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/): `2026-11-30-payapps.json`, `2026-11-30-uk-eis-seis-relief-calculator.json`, `2026-11-30-wildlife-exclusion-bid-calculator.json` and `2026-11-30-security.json`. Each file lists every check and every seeded bug. All scores were set before any fix.

The round ran in mode `sample`. It drew the flagship PayApps (never audited before), two ventures and one platform directory. A separate auditor agent audited each subject. I re-ran one claimed result from each file myself, and all four reproduced:

- PayApps' worked application #2: line 8 is $43,605.
- The SEIS total-loss figure: £8,950 with a reinvested gain.
- The wildlife bid with insulation removed: $2,507.14.
- The security parser dropping a `++AKIA…` line.

## The number

**0 of 3 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart, and it does meet the bar. Across every sampled audit, 42 of 454 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/payapps | flagship | 3 | 3 | 3 | 3 | 3 | 3 | 3 | yes |
| ventures/uk-eis-seis-relief-calculator | venture | 3 | 3 | 2 | 3 | 2 | 2 | 3 | no |
| ventures/wildlife-exclusion-bid-calculator | venture | 3 | 3 | 3 | 3 | 2 | 3 | 3 | no |
| platform/security | platform | 2 | 3 | 3 | 3 | 2 | 3 | 3 | no |

## PayApps (flagship, bet #1)

The reviewer is a construction project accountant who prepares AIA-style G702/G703 pay applications every month.

**The money is right, and the tests pin it.** The auditor ran these suites:

- 1,861 unit tests, 694 worker tests and 608 package tests, all passing;
- a clean typecheck;
- two of the eight browser specs.

It then seeded 8 bugs into the pay-application math, retainage release and QuickBooks invoice code. Every one of them failed a test.

It also wrote its own Python version of the G702 line rules and checked the app against it:

- 150 random jobs, 452 applications in all, with no mismatch;
- a hand case with a full retainage release, a rate cut from 10% to 5% and a deduction change order;
- the QuickBooks retainage line, which equals the change in line 5;
- eight lien-deadline cases against the statutes in FL, TX, CA, CO, NY and WA.

**Worst defect (medium):** line 7, "less previous certificates for payment", takes the previous application's line 6, the amount *applied for*. It should take the amount the GC or architect *certified* ([`payapp-math.ts:426`](../../ventures/payapps/apps/payapps/src/shared/payapp-math.ts)). When a GC certifies less, the next application does not re-bill the cut. The only path today is a credit memo, which writes the difference off. Changing it alters billed amounts, so it is in the [ROADMAP](../../ventures/payapps/apps/payapps/ROADMAP.md) ("Must do before a public launch") rather than patched in an audit round.

## UK EIS/SEIS relief calculator

The reviewer is a UK chartered tax adviser who advises angel investors.

**The arithmetic is right. A test and a page claim were not.** Eight outputs were recomputed against HMRC helpsheets HS341 and HS393, the Venture Capital Schemes Manual and TCGA 1992 Sch 5B/5BB, and all eight matched. Two of four seeded bugs survived:

- dropping the income tax relief from the loss-relief base;
- dropping the `/(1 − m)` from the break-even sale price.

The break-even test only asserted that a value floored at zero was under £1.

**Worst defect (medium):** the page and its FAQ structured data said a £50,000 SEIS loss for a 45% taxpayer leaves "about £8,950 after all reliefs". That figure quietly includes £4,800 of CGT reinvestment relief on a £40,000 gain. With no gain to reinvest, the loss is £13,750.

**Fixed in this round:**

- The page now gives both figures, £13,750 and £8,950, and says which is which. A new test runs the engine on both cases.
- The connected-person test now reads "more than 30%", as in ITA 2007 s170 and s257BF.
- The "CGT-free after three years" line follows TCGA s150A(2)–(3): it is withheld when no relief was given and pro-rated when relief was capped.
- The break-even test now checks the identity directly. Both surviving mutants fail it.

## Wildlife exclusion bid calculator

The reviewer is an owner-operator who bids nuisance-wildlife exclusion jobs.

**The pricing engine is correct to the cent. The marketing pages quoted figures it does not produce.** The default raccoon job recomputed by hand gives a walk-away price of $2,896.07 and a bid of $3,712.91. The 22% is a true margin, not a markup. 3 of 4 seeded bugs were caught.

The page defects:

- The pricing article said removing the insulation turns the bid into "a $2,700 bid". The engine gives $2,507.14.
- The hero text said "sixty feet of seal" for a 45 ft default job.
- The flat-fee comparison called $2,740.42 "this calculator's own default job". The shipped form, with its inspection trip ticked, opens at $2,896.07.
- The same page called a groundhog job with two trap days and a removal trip "one-visit".

**Fixed in this round:** all four copy errors are corrected. A new test reads the shipped form's default values from `index.html`, runs `calc.mjs` on them and requires the article's figures. It fails on the old article. Still open, all low: a dead "inspection billed" checkbox, species presets whose device counts are never applied, and an unbacked negative claim about PestPac.

## platform/security

The reviewer is a senior application-security engineer. This directory holds the `risk-review` gate every PR must pass.

**Most of it holds.** The audit found:

- 80 tests passing;
- scanners installed with verified hashes;
- crafted inputs blocked as documented: the AWS documentation example key, a deleted Hard-limits bullet, a deleted CLAUDE.md "Public repository" bullet, and LICENSE swapped for GPL v3;
- all 11 local semgrep rules behaving correctly on good and bad samples.

**Worst defect (high):** the diff parser skipped every line starting with `+++` or `---` as a file header, even inside a hunk. That let two things through:

- an added line `++AKIA…` was never scanned for secrets;
- a removed protected line whose text started with `--` was not counted, so the gate stayed green.

**Fixed in this round:** headers are now skipped only between `diff --git` and the first `@@`. Two new tests cover this, and the first fails on the old parser.

Still open:

- (medium) the "gate may only grow" check compares a few list literals, so a `find_secrets` that returns nothing would pass;
- (medium) secrets placed under `fixtures/` pass all three required checks;
- (medium) the licence check accepts MIT text with an AGPL clause appended;
- (low) the secret patterns miss `ASIA` AWS keys.

These are control-plane changes, so each needs its own small PR.

## What changed since round 119

The sampled share went from 41 of 455 to 42 of 454. None of this round's three samples met the bar, and claims was the gate that bound in all three.

PayApps joins IFC quantity takeoff and the IDS model check as construction flagships that clear the bar. The pattern from round 119 holds: arithmetic pinned by tests is usually right. Prose written around the arithmetic is where the wrong numbers survive, because no test reads it. Both venture fixes in this round add a test that runs the engine and requires the figure the page prints.

## PayApps re-audit (added 2026-12-01)

A day after this round, a re-audit checked every PayApps defect listed above against `main` as it stood then. The evidence is [`2026-12-01-payapps-reaudit.json`](../../portfolio/quality/audits/2026-12-01-payapps-reaudit.json). PayApps still meets the bar, and the main fix holds.

- **Line 7 now counts the GC's certificates (closed).** In a hand case, a $36,000 application is certified at $30,000. The next application's line 7 is $30,000 and its line 8 is $24,000: $18,000 of new work plus the $6,000 cut, billed again. A certificate recorded *after* the next application was sent leaves that application unchanged, and the cut moves to the one after it. The QuickBooks invoice puts the cut on its own line. A credit memo of the same $6,000 on the earlier invoice means the cut is never open twice. PR #20567 made this fix. The audit file above named a different PR as the fix, so the record pointed at the wrong change for its only medium defect. That record is now corrected.
- **A job that moves to PayApps mid-way keeps the retainage the GC already accepted (closed, PR #20572).** In the test case the old application held $3,000, where 10% of the work would be $4,000. The $1,000 difference counts as already released and is split $500 / $500 across the lines. A higher old figure is not carried over: the current rate applies, and a warning tells the user to check it with the GC.
- **A change order with additions and deductions is shown by its net amount (not changed).** This is by design, and I agree with it. A change order changes the contract sum by one net amount, and line 2 comes out the same either way.
- **Very large modules (still open, and bigger).** `services/quickbooks.ts` grew from 1,694 to 2,183 lines.

One new gap turned up. I added +1 to the weights that split the carried difference across lines, and no test caught it. With that bug, a line whose retainage was all released before the move could be given part of the carry, which can leave that line with negative retainage. This PR adds the test that fails on that bug. The other four seeded bugs in the fixed code were caught. Test runs: 2,087 unit and 755 worker tests pass, and the typecheck is clean.
