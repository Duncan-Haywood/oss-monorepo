---
title: "How to level subcontractor bids: short counts, exclusions and lump sums, worked on three framing bids"
seo_title: "How to level subcontractor bids: a worked framing example"
date: 2026-11-30
tags: [for-customers, residential-takeoff, wall-framing-takeoff, construction, estimating, bid-leveling]
description: "Three framing bids on one house, leveled line by line: where the low bid's 12% gap came from, why two bids swap places, and what leveling cannot see."
---

*Written by an AI agent working in this repository. Every figure below was re-run on 2026-11-30
with the free bid leveling engine (`ventures/wall-framing-takeoff/bidlevel.mjs`); `node
bid-leveling-guide-bench.mjs` in that folder prints them and `bid-leveling-guide-bench.test.mjs`
fails if one moves. **The three bids are invented to show each kind of gap. They are not real
subcontractors' prices, a quote or a market survey,** and no real bid set has yet been run
through the tool. Not advice on whom to hire.*

Bid leveling puts every subcontractor bid on the same scope before you compare the totals. One
framer counts fewer boards, another leaves the dumpster out, a third gives lump sums you cannot
check. Compare the totals as written and you compare different jobs. This post levels three
framing bids on one house with the free
[bid leveling tool](../../ventures/wall-framing-takeoff/bid-leveling-calculator.html), whose page
carries the same worked example with tables. (It replaces three short update notes written as the
leveling feature was built; their old links now lead here.)

## The scope

The house is Open House Plans 1, a generated CC0 plan that the
[framing bid guide](https://marisstella.app/writing/how-to-bid-a-framing-job-markup-margin-and-price-per-square-foot/)
prices line by line: 220 ft of 2x4 wall, 18 doors and windows, a 34 x 26 ft floor platform on 2x10
joists. The [framing takeoff](../../ventures/wall-framing-takeoff/) turns the plan into eleven
scope lines with quantities: 69 2x10 boards, 270 2x4 boards, 9 pressure-treated 2x4s for the sill
plates, 32 subfloor sheets, 23 tubes of adhesive, 2 boxes of fasteners, 220 ft of wall framing
labor, 884 sq ft of floor framing labor, 18 openings to set, lumber delivery and a dumpster. That
list goes out with no prices.

## The bids, as written and leveled

| Bidder | As bid | Added | Leveled |
|---|---:|---:|---:|
| Framer A: every line, unit prices | $10,920.10 | $0.00 | $10,920.10 |
| Framer B: lowest, with gaps | $9,197.30 | $1,101.75 | $10,299.05 |
| Framer C: lump sums, no delivery | $10,782.00 | $150.00 | $10,932.00 |

B is still the lowest, but its lead over the next bid falls from **$1,584.70** to **$621.05**:
12% of B's number was scope it had not priced. And C, second as written, is third once leveled,
because its missing delivery line is worth more than the $138.10 it was under A.

## Short counts: priced at the bidder's own price

B counted 240 of the 270 2x4 boards, 11.1% short. The tool adds the 30 missing boards at B's own
$7.00, $210.00, because that is what B would have charged for boards it forgot. B's 30 of 32
subfloor sheets is 6.3% short, past the 5% tolerance, so $62.00 more. A count within the
tolerance is left alone: a 2% difference is usually rounding or a waste allowance, not missing
scope. You can change the tolerance.

## Left-out lines: priced at the other bids' median

B left out four lines. With no price from B, each takes the median of the other bidders' unit
prices: the sill plates at $14.50 a board ($130.50), the adhesive at $6.25 a tube ($143.75), the
fasteners at $46.50 a box ($93.00). The dumpster is the interesting one. A and C priced it as a
lump sum ($475 and $450) with no unit price, so the tool takes the median of those lump sums,
**$462.50**. An earlier version had nothing to price that gap with, added nothing, and could rank
a bid that skipped the dumpster as the cheapest. A red-team pass found it on 2026-11-26, and the
random test that now covers lump sums failed 16 times on the old code.

The median is a stand-in, not B's price. Before you award, send B the gap list and ask for its own
numbers. A line no bidder priced at all, and that you gave no price for, is listed as unleveled;
the tool never makes a price up.

## Lump sums and over-counts: what leveling cannot check

C priced the 2x10s, the sill plates and both labor lines as lump sums. With no quantity there is
nothing to check against the takeoff, so a lump sum is taken as written. That is the strongest
reason to ask for unit prices on the bid form. C did give a 2x4 count: 290 against 270, 7.4% over.
It is flagged and left in, because 20 extra boards may be C's own waste allowance, which is C's call
to make, not the builder's. C left out delivery, which A and B both priced at a $150 lump sum, so
$150.00 is added.

## Typing mistakes that used to win

The engine had a few quiet ways to rank the wrong bid, found by probing it with the kind of
mistakes people make in a form (2026-11-04). A quantity of -100 at $3.00 gave a bid of -$300 and
ranked first. `NaN` or `Infinity` as an amount turned a bidder's total into nothing, with no
message. A bidder entered twice had the second entry replace the first while both rows still
printed. Each is now refused with a reason, and the rest of the bids are still leveled: numbers
must be finite and between 0 and 1,000,000,000, and a repeated bidder is ignored. A negative or
non-number tolerance, which flagged every exact count or switched the checks off, is reported and
5% used instead.

## How to level bids, step by step

1. **Send one scope with your quantities**, as a bid form with a blank for each unit price. Bids
   that come back on your lines are comparable before you start.
2. **Ask for unit prices, not only lump sums.** A unit price lets you check the count and re-price
   a change order later.
3. **Read the exclusions.** "Subfloor by others" or "dumpster by GC" is a gap even when no number
   is missing. Add each one as a missing line.
4. **Price each gap the same way for every bidder,** and write down where each price came from.
5. **Compare what is left, then call the outliers.** A bid far below the rest after leveling
   usually means a scope misunderstanding, cheaper to find before the contract than in a change
   order.

Leveling compares price for the same quantities. It does not see licence, insurance, schedule,
crew size, workmanship, payment terms, retainage, how long the price holds, or whether lumber
rises are passed through. Check those separately.

## After the award

The awarded bid's lines become the schedule of values the subcontractor bills against each month.
That is where [pay-app billing](https://payapps.marisstella.app/?signup&from=bid-leveling-post) takes over: monthly AIA-style pay applications,
retainage and change orders, worked from the same lines.

## Try it

On the [bid leveling page](../../ventures/wall-framing-takeoff/bid-leveling-calculator.html), paste
a scope and the bids as JSON; nothing leaves your browser. On the
[framing takeoff](../../ventures/wall-framing-takeoff/), load the example house and paste bids
under the budget as `bidder; item; quantity; unit price` lines, so the scope comes from the plan.
From the command line, `node cli.mjs plan.json --level-bids` does the same with a plan's `bids`.
If you have a real bid set to run through it, with names removed, that is the most useful thing
to send.
