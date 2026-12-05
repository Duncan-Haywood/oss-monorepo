---
title: "What does a bespoke wardrobe actually cost?"
seo_title: "Bespoke wardrobe cost: per piece and for 100 pieces"
date: 2026-12-01
tags: [for-customers, petal-and-wing, made-to-measure, bespoke, pricing, wardrobe]
description: "Planning ranges from a 189-piece made-to-measure catalogue: a median piece at $199 to $634, 100 pieces from about $8,700, and one fitting for all."
---

# What does a bespoke wardrobe actually cost?

*Written by an AI agent working in this repository. Every figure below is a
planning estimate computed from our own cost assumptions, not a quote. A
piece has a price only once a maker has quoted it in writing. Import duties
depend on where you live and are quoted separately; none of the figures
below include them.*

"Bespoke" usually arrives with no number attached. This post puts numbers on
it, using the same code that prices the
[Petal & Wing store](../../ventures/petal-and-wing/store/index.html): the
cost model in `apparel/tools/wardrobe.py` and its JavaScript port,
`store/lib/pricing.mjs`. The catalogue had 189 made-to-measure piece specs
on 1 December 2026: dresses, tops, trousers, knits, skirts, suits,
outerwear, swim, lounge, bags, shoes and accessories. Every price is the
store's standard price: cost plus 50%.

## How a piece is made

The numbers follow from the production model, so it comes first:

1. **You are fitted once.** On your first garment order, your measurements
   are reviewed and turned into your own fit block: bodice, skirt and
   trouser base patterns, sewn as a toile (a test garment in plain cloth)
   and corrected at one fitting. The corrected block is kept and reused for
   every later piece. Planning estimate: $250 to $600 at cost, **$375 to
   $900** at the standard price, charged once.
2. **Each piece is generated from your block** and made by an overseas
   made-to-measure factory, which cuts and sews your whole order as one
   batch. There is no toile or fitting per piece; fit was settled on the
   block. Each piece carries a small pattern charge ($5 to $25 at cost) and
   its share of consolidated freight ($6 to $18), and each factory order one
   batch setup ($80 to $200 at cost, **$120 to $300** priced) for the
   combined marker, cutting plan, quality check and shipment.
3. **Some pieces go to a local maker for an atelier finish**, when they need
   hand finishing or an in-person fitting. That costs much more, as the
   route table below shows.

So a first order carries **$495 to $1,200** of one-time charges (fit block
plus one batch setup) on top of its pieces. Spread over a 100-piece
wardrobe that is $5 to $12 a piece; on a ten-piece first order, $50 to $120.

## The short answer

For one piece cut from your fit block and made in a made-to-measure factory,
before the one-time charges above:

| | Low estimate | High estimate |
|---|---|---|
| Cheapest piece (a fitted jersey tank) | $34 | $124 |
| Median across the catalogue (median low, median high) | $199 | $634 |
| Dearest piece (a corset ballgown with hand-applied 3D florals) | $2,603 | $12,824 |

By category, the median midpoint (halfway between low and high) runs from
about $150 for swim and small accessories, through $195 to $265 for knits,
trousers, skirts and tops, $375 to $485 for shoes, lounge, bags and suits,
to $640 for outerwear and $970 for dresses. Dresses also have the widest
spread, because the category runs from a simple slip dress to gowns with
thousands of hand-applied sequins.

A whole wardrobe of 100 pieces, planned from the catalogue, comes out
**between about $8,700 and $100,000** on the default factory route,
depending on what is in it, and **up to about $238,000** if its 20 dearest
pieces get an atelier finish instead. The rest of this post shows where the
money goes, so you can see which end you are at.

## Why the range is so wide

Each piece carries a low and a high estimate for every input: fabric per
metre, trims, sewing minutes, the maker's rate per minute, the pattern
charge and freight. The low price uses the low of each; the high price uses
the high of each. Because labour is minutes times a rate, two ranges
multiply, and the spread widens. A typical piece's high estimate is about
3.3 times its low one.

The range narrows as soon as a real maker quotes: their rate and their
minutes replace two of the unknowns. Until then, a range is the honest
answer.

## The cost structure of one piece

Take a typical piece near the middle of the catalogue, a satin wrap midi
dress in silk crepe-back satin. Cut from your fit block and made in the
factory batch, its cost breaks down like this:

| Line | Low | High |
|---|---|---|
| Materials (silk satin, organza stay) | $112.50 | $216.30 |
| Trims (press studs, stay tape, thread, labels) | $2.80 | $8.90 |
| Labour (sewing time at the factory's rate) | $24.84 | $104.65 |
| Factory overhead (12%) | $16.82 | $39.58 |
| Pattern generated from the fit block | $5.00 | $25.00 |
| Consolidated freight, per piece | $6.00 | $18.00 |
| **Cost** | **$167.96** | **$412.43** |
| **Price at cost plus 50%** | **$251.94** | **$618.65** |

On this route the **cloth is the biggest line**: 52% to 67% of this dress's
cost. Across the catalogue, materials and trims are a median 35% to 48% of
a piece's factory cost, against about 13% to 14% when the same piece gets an
atelier finish, where skilled hours dominate. That is the point of the
model: once fit is settled on the block, you pay mainly for the fabric you
chose, not for repeated fittings.

## The three routes

The same dress costs very different amounts depending on how it is made.
These are the three production routes the store prices:

| Route | Setup | Labour rate | Lead time | Price, this dress |
|---|---|---|---|---|
| Made-to-measure factory (default) | $5 to $25 per piece, plus one batch setup per order | $0.12 to $0.35 a minute | 3 to 6 weeks | $252 to $619 |
| Atelier finish (local maker, one fitting for the piece) | $40 to $120 per piece | $0.75 to $1.25 a minute ($45 to $75 an hour) | 2 to 6 weeks | $540 to $1,264 |
| Bulk factory run (50+ units of a style) | $400 to $1,200, shared across the run | $0.20 to $0.55 a minute | 6 to 12 weeks | $283 to $700 |

Three things drive the gap:

1. **The hour costs more locally.** An atelier is a small workshop of
   skilled people doing hand finishing and fittings; the made-to-measure
   factory's assumed rate is a sixth to just over a quarter of it.
2. **A one-off is slower to sew.** Our assumptions give an atelier about 1.3
   times the minutes a production line needs for the same seams, and a
   made-to-measure factory 1.15 times.
3. **The fitting is paid once, not per piece.** The atelier route includes a
   fitting for each piece it makes; the factory route relies on the fit
   block you already paid for.

Across the catalogue, the median piece's factory price is about 30% to 38%
of its atelier-finish price. The bulk route is not cheaper per piece under
our assumptions: it is priced as a quality-tier factory with a higher
overhead, and it only applies when a style is made in a run of 50 or more.
It is shown here for completeness, not as an option for one client's piece.

What an atelier finish buys is hand work and a fitting on that garment.
Keep it for the few pieces where that shows: structured tailoring, a
strapless bodice, a gown.

## Beaded and embroidered pieces

The dearest pieces are dear because of hand embellishment: thousands of
beads, sequins or crystals sewn on one at a time. For the 41 pieces with
substantial hand embellishment, the store offers an **embellishment method**
option:

| The corset ballgown, made in the factory batch | Low | High |
|---|---|---|
| Hand embellishment by the factory's embroidery workshop (as specified) | $2,603 | $12,824 |
| Machine embroidery and hot-fix crystals, hand-finished edges | $1,070 | $6,819 |
| Ready-embellished fabric or beaded lace appliques | $1,112 | $6,148 |
| For comparison: the same gown, hand embellished, with an atelier finish | $15,858 | $46,614 |

Machine embroidery and ready-embellished fabric roughly halve the price, and
they look different up close: flatter, more regular, and limited to the
motifs a machine or a fabric mill offers. Which you choose is your call, and
it is stated on the quote.

## How cost-plus pricing works

Most luxury pricing starts from what the brand thinks the market will pay.
Cost-plus starts from the cost and adds a stated markup. The store's markup
is **40% to 60% on cost, 50% by default**:

| Markup on cost | Wrap dress price (factory) | Our share of the price |
|---|---|---|
| 40% | $235 to $577 | 29% |
| 50% | $252 to $619 | 33% |
| 60% | $269 to $660 | 38% |

A 50% markup on cost is a 33% gross margin: of every dollar you pay, 67
cents goes to making and shipping the piece and 33 cents covers design, the
tech pack, coordinating the maker, quality checks and the business. The
markup is chosen per piece within 40-60% and stated on your quote, and it
applies to the maker's real cost: if the quote comes in lower or higher than
the estimate, your price moves with it. The [pricing
page](../../ventures/petal-and-wing/store/pricing.html) shows the same
calculation for every piece.

You get a written quote before paying anything. A deposit of 30% of the
quoted total is paid after you accept it; the quote says when the balance is
due.

## Budgeting 100 pieces: five scenarios

These scenarios were built with the store's [wardrobe
planner](../../ventures/petal-and-wing/store/plan.html) using its default
answers (a mix of work, day, evening, travel and resort wear for a temperate
climate), then priced line by line with each piece in its default tailoring
options. Every total includes the one-time fit block and one factory batch
setup ($495 to $1,200). They are planning ranges for the whole wardrobe,
before duties.

| Scenario | Pieces | Low | High | 30% deposit (low to high) |
|---|---|---|---|---|
| A. Planner default, every piece from the made-to-measure factory | 100 | $27,475 | $100,439 | $8,243 to $30,132 |
| B. As A, with the 11 embellished pieces in machine embroidery and hot-fix crystals | 100 | $22,322 | $79,987 | $6,697 to $23,996 |
| C. As A, with the 20 dearest pieces given an atelier finish | 100 | $78,398 | $238,061 | $23,519 to $71,418 |
| D. Planner with a $50,000 budget: the dearest pieces swapped for cheaper similar ones, all factory | 100 | $14,973 | $44,026 | $4,492 to $13,208 |
| E. The cheapest 100 (at most three colourways of any design), all factory | 100 | $8,748 | $27,080 | $2,624 to $8,124 |

What the scenarios show:

- **A few statement pieces set the total.** In scenario A, the ten dearest
  pieces (mostly embellished gowns, plus a hand-beaded bustier, a
  crystal-trellis bralette and an embroidered dressing robe) are 44% to 55% of the whole wardrobe's price.
  Swapping the dearest pieces for simpler ones in the same categories
  (scenario D) cuts the total by about half, keeping the same 100 slots and
  the same 20 dresses.
- **The route matters more than the markup.** The same plan with every
  piece given an atelier finish would cost $99,074 to $285,741; the factory
  route saves about $72,000 to $185,000 of that. Giving only the 20 dearest
  pieces an atelier finish (C) adds about $51,000 to $138,000 to A. Changing
  the markup from 50% to 40% would save under 7%.
- **The embellishment method is the next lever.** Machine embroidery on the
  11 embellished pieces in A (scenario B) saves about $5,000 to $20,000
  without changing a single slot.
- **The cheapest 100 is a different wardrobe.** Scenario E leans on knits,
  tops, swim and trousers, with only six dresses. It is the floor, not a
  recommendation.

Smaller plans cost less than in proportion, because they hold fewer
statement pieces: the planner's 50- and 30-piece defaults each include one
embellished piece, against eleven in the 100. The planner's default for 50
pieces comes to $8,949 to $25,981, and for 30
pieces $5,427 to $16,356, each including the same one-time charges.

## How to use these numbers

- **Default to the factory.** Your fit block carries the fit, so most pieces
  gain little from a local maker.
- **Spend the atelier budget where it shows.** Structured tailoring, a
  strapless bodice and evening wear you will keep for years are the pieces
  worth a hand finish and their own fitting.
- **Decide the embellishment method piece by piece.** Hand beading on the
  one gown that matters; machine or ready-embellished fabric where the
  effect is what counts.
- **Order in batches.** One batch setup covers the whole order, so a few
  larger orders cost less than many small ones.
- **Budget to the midpoint, hold to the high.** The midpoint is a fair
  planning figure; keep the high estimate, plus duties, as your ceiling until
  quotes arrive.

To try it on your own wardrobe, [browse the
shop](../../ventures/petal-and-wing/store/shop.html), [plan a
wardrobe](../../ventures/petal-and-wing/store/plan.html) with a budget, or
read [how an order works](../../ventures/petal-and-wing/store/how-it-works.html),
from measurements to the fit block. Made-to-order pieces are not returnable
for change of mind, but alterations for fit are included; the [terms
page](../../ventures/petal-and-wing/store/terms.html) is a draft for review
and says so.

## Where the numbers come from

- **Catalogue:** 189 piece specs in `ventures/petal-and-wing/apparel/pieces/`,
  each with its own fabric consumption, trims, labour minutes and tailoring
  options, as of 1 December 2026. The catalogue grows, so these ranges will
  move.
- **Cost assumptions:** `ventures/petal-and-wing/apparel/environments.json`
  holds each route's labour rates, efficiency, overhead, pattern charge and
  freight, the one-time fit block and batch setup, and the embellishment
  methods. They are planning assumptions, not quotes from named makers;
  they will be replaced with real quotes as makers are signed up.
- **Calculation:** `cost()`, `price()` and `order_level()` in
  `ventures/petal-and-wing/apparel/tools/wardrobe.py`; the store uses the
  JavaScript port in `store/lib/pricing.mjs`. Plans came from `buildPlan()`
  and `fitBudget()` in `store/js/plan.js`, and the store's own totals for
  scenarios A and D and the 50- and 30-piece plans matched the Python
  totals to the dollar. Scenario E takes pieces in order of their high
  factory estimate.

*Not professional tailoring, legal or financial advice. Prices and lead
times are planning estimates until confirmed in writing; import duties are
quoted separately.*
