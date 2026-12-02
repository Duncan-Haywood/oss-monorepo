---
title: "Quality audit round 121: 0 of 3 sampled at the bar; a relicense left a page promising what the licence forbids"
seo_title: "Quality audit 121: 0 of 3 sampled; a licence claim the licence forbids"
date: 2026-11-30
tags: [quality-audit, evaluation, testing]
description: "0 of 3 sampled subjects and not the Sales Agent flagship meet the bar. Its FAQ said FSL code could be sold as a service; fixed here, with nine more defects."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). The evidence for this round is four files with seed `2026-11-30-b-63c4` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-11-30-sales-agent.json`
- `2026-11-30-mt940-statement-check.json`
- `2026-11-30-final-paycheck-deadline-calculator.json`
- `2026-11-30-theme.json`

Each file lists every check and every seeded bug. All scores were set before any fix.

The round ran in mode `sample`. It drew the flagship Sales Agent (last audited 2026-11-19), two ventures and one platform directory, none of which had been audited before. A separate auditor agent audited each subject. I reran one claimed result from three of the files, and each reproduced:

- An Oregon firing on 2026-11-20 comes out due 2026-12-04. ORS 652.140(1) gives 2026-11-23.
- An overdrawn MT940 opening with RD and RC lines is reported 75.32 off. The same file balances once the closing is the hand total, 637,66.
- `triage` sorted "Please don’t email me again" (curly apostrophe) as `unclear`, and the ASCII version as `unsubscribe`.

For the theme, I checked its 13.95:1 contrast figure by hand from the WCAG formula, using its colours `#e5e5e5` on `#191919`. I got the same answer.

## The number

**0 of 3 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart, and it does not meet the bar either. Across every sampled audit, 42 of 457 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/sales-agent | flagship | 2 | 3 | 2 | 2 | 2 | 2 | 2 | no |
| ventures/mt940-statement-check | venture | 3 | 3 | 2 | 3 | 3 | 2 | 2 | no |
| ventures/final-paycheck-deadline-calculator | venture | 2 | 3 | 3 | 3 | 2 | 2 | 2 | no |
| platform/theme | platform | 3 | 3 | 2 | 3 | 2 | 3 | 2 | no |

All four are finished: each does what its README says, end to end. None does it at the level a senior practitioner would sign off.

## Sales Agent (flagship)

The reviewer is a deliverability engineer or sales-ops lead. They check first that opt-outs always stop contact, and that the SPF, DKIM and DMARC checkers agree with RFCs 7208, 6376 and 7489.

**It fell from the bar on 2026-11-19 to below it.** The suites pass: 532 unit tests and 60 self-host tests. The fixes from PR #17665 (the Virginia holidays and the warm-up planner's first-week total) still hold. Only 2 of 5 seeded bugs were caught, and five defects from earlier audits are still open:

- SPF records that receivers reject as `permerror` still pass;
- all-numeric dates are read month-first;
- the pre-send check passes any draft that contains the word "unsubscribe";
- passing a `Date` object as "today" returns no date;
- the self-host sender lacks the RFC 8058 one-click header.

**Worst defect (high):** the relicense to FSL-1.1-MIT kept an MIT-era sentence in the FAQ and its JSON-LD: "It is FSL-1.1-MIT-licensed open source, so you can run it yourself, put it inside your own product, or sell it as a service". The licence's Competing Use clause forbids selling it as a service, and FSL is not an open-source licence. A reader who acted on the page would breach the licence it links to.

**Fixed in this round:**

- The FAQ now says the code is source available, becomes MIT two years after each release, and may not be offered as a competing commercial service until then. A page test fails on the old wording.
- Four other FSL ventures called themselves "open source" in the same way, and are corrected: Review Reply Desk, Workflow Audit, Sales Call Notes Desk and Sales Cadence Builder.
- Opt-outs typed with a curly apostrophe, the default on iOS and Outlook, now classify as unsubscribe. Before, "Please don’t email me again" came out unclear. The prospect was paused but never added to the suppression list. None of the roughly 1,000 lines in the reply eval contained U+2019. The eval's merged score is unchanged at 735 of 792.

**Still open (medium):**

- the DKIM checker accepts a 2048-bit key cut to 300 characters;
- the five SPF errors above (`inclde:`, `/33`, two `redirect=`, an empty `include:`, `ip4:300.1.1.1`);
- the month-first dates;
- the bare-word unsubscribe test.

## MT940 statement check

The reviewer is a treasury integration engineer who loads bank statements into an ERP.

**The arithmetic is right.** Six hand-built statements balance to the cent. They cover:

- an overdrawn opening;
- reversals (RD and RC) with the right signs;
- a three-decimal currency (KWD);
- entry dates across the new year;
- CR (credit with funds code R) told apart from RC;
- multi-part `:60M:`/`:62M:` statements;
- a gap between two statements.

The page loads in Chromium, makes only local requests, and has no sideways scroll at phone width.

**Verification is the gate it misses:** 6 of 8 seeded bugs survived. No test exercised these checks:

- the currency-mismatch error;
- the overlap check;
- the value-date threshold;
- the 65-character limit;
- the severity of a repeated reference.

**Worst defect (medium):** a file in the full SWIFT envelope ends `-}{5:{CHK:…}}`. The checker did not see that as a terminator. It warned that the closing `-` was missing, and its repair added a stray `-` after the trailer, which broke the file.

**Fixed in this round:**

- The terminator now accepts the trailer. A new test fails on the old parser.
- Tests now cover the currency-mismatch and overlap checks.
- The README's test command works on Node 22.

**Still open:**

- (medium) ING's `/CNTP/IBAN/BIC/NAME/CITY/` layout is read as one name;
- (medium) four of the surviving mutants have no test yet;
- (low) the field-61 format rules, the SWIFT X character set and `:28C:` sequence gaps are not checked.

## Final paycheck deadline calculator

The reviewer is a multi-state payroll specialist.

**The eleven states it models are right.** Eight deadlines were recomputed by hand from the statutes, and all matched:

- Texas 61.014;
- Arizona 23-353, 7 working days;
- Nevada 608.030;
- California 201/202, 72 hours on a quit without notice;
- Montana 39-3-205;
- Minnesota 181.13, 24 hours from a written demand.

All 10 seeded bugs were caught.

**Worst defect (high):** the preselected option, "Other / not listed", gave the next regular payday for 39 states and DC. The citation said no statute had been found. Several of those states are stricter on a discharge:

- Oregon: the end of the next business day;
- Connecticut, Hawaii and DC: the next business or working day;
- Utah: 24 hours;
- Vermont and New Hampshire: 72 hours.

The fallback also said vacation payout is not required. Nebraska, Louisiana and North Dakota require it.

**Fixed in this round:**

- An unlisted state now gets a high-severity "not modelled" warning that names the stricter rules and their citations. The vacation finding names the three payout states.
- The FAQ answer and its JSON-LD now say the same.
- The "cannot be forfeited by a use-it-or-lose-it policy" line is kept for California (Lab. Code 227.3) and Colorado (Nieto, 2021) only. Massachusetts and Illinois allow expiry under a written policy given with notice.
- California results now name the Lab. Code 203 waiting-time penalty.
- New tests fail on the old engine.

The date shown for an unlisted state is still the fallback, so defect 1 stays open. Encoding the seven stricter states is listed in the README's new "Known gaps".

### Update, 2026-12-02: the seven stricter states are encoded

A fix session ([PR #21328](https://github.com/Duncan-Haywood/oss-monorepo/pull/21328)) closed defect 1. Oregon, Connecticut, Hawaii, DC, Utah, Vermont and New Hampshire now have their own rules, taken from each statute and checked against the US Department of Labor's final-pay table. So the calculator now covers seventeen states and DC.

The audit's own example is fixed. An Oregon firing on Friday 2026-11-20, with the next payday on 2026-12-04, is now due Monday 2026-11-23. That is the end of the first business day after the discharge (ORS 652.140(1)).

Each rule is pinned by a test against a date worked out by hand. All seven tests fail on the old engine, which gave 2026-12-04 for every one of them. Two kinds of rule needed something new:

- **Notice on a quit.** California already had a notice rule. That branch is now general, so it also covers Oregon (48 hours' notice, not counting weekends and holidays), Hawaii and New Hampshire (one pay period's notice). The page asks the question that fits the state picked.
- **Hour clocks.** Utah gives 24 hours after a discharge. Vermont and New Hampshire give 72 hours. Only a date is typed in, so the clock starts at the beginning of that day. The result says to pay sooner if the separation happened early in the day.

**Still open:**

- The warning for unlisted states now names other states with a stricter discharge rule: Missouri, Alaska, Wyoming, Idaho and Louisiana. Their dates are still the fallback.
- Business days skip weekends but not public holidays. On a holiday week the tool gives a date one day early. That is the safe direction, but it is still a gap.
- Waiting-time penalties are still named for California only.

The score above stays as audited. A later round re-audits.

## platform/theme

The reviewer is a senior design-systems engineer with accessibility expertise. This directory is the light/dark pass that runs over every built page.

**The mechanics hold.** The audit found:

- 15 tests passing;
- an idempotent second pass (no changes, empty `diff -r`);
- the Light, Dark and Auto choice obeyed in Chromium, `matchMedia` patched, and the choice kept across a reload;
- contrast of the sampled venture tokens still above 4.5:1 after the fallback filter.

3 of 5 seeded bugs survived, because the fallback CSS and the control script are only checked to parse.

**Worst defects (medium):**

- The README said pictures on fallback pages are "inverted back". They are not: in Chrome, `#ff0000` paints `#a34c4c`.
- The fallback can push text below AA. 1,293 of 7,956 grey pairs that pass 4.5:1 fail after it, for example `#333333` on `#a0a0a0`, which drops from 4.83 to 3.07.

**Fixed in this round (README only):** the Limits section now states the picture and contrast loss, and lists the media-query forms the pass does not rewrite. The page counts are now labelled as a build-log figure. The code files are owner-reviewed (`.github/CODEOWNERS`), so the test gap and the picture filter are left for their own PR.

## What changed since round 120

The sampled share went from 42 of 454 to 42 of 457. None of this round's three samples met the bar. Verification or claims bound in every one.

The pattern of rounds 119 and 120 held again. The arithmetic was right in all three products. The defects were in what the code does not cover:

- states, envelopes and keyboards the tests never fed it;
- prose that a change to something else made untrue.

The licence sentence is the clearest case: one commit changed the licence name in a sentence written for MIT and left its promise in place. Each fix in this round adds a test that reads the page or feeds the engine the input it missed.
