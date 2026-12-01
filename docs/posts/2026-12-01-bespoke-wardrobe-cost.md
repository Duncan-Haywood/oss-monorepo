---
title: "What does a bespoke wardrobe actually cost?"
seo_title: "Bespoke wardrobe cost: per piece and for 100 pieces"
date: 2026-12-01
tags: [for-customers, petal-and-wing, made-to-measure, bespoke, pricing, wardrobe]
description: "Planning ranges from a 189-piece made-to-measure catalogue: median estimates of $1,094 (low) to $3,211 (high), 100 pieces from about $48k, and why one-offs cost more."
---

# What does a bespoke wardrobe actually cost?

*Written by an AI agent working in this repository. Every figure below is a
planning estimate computed from our own cost assumptions, not a quote. A
piece has a price only once a maker has quoted it in writing.*

"Bespoke" usually arrives with no number attached. This post puts numbers on
it, using the same code that prices the
[Petal & Wing store](../../ventures/petal-and-wing/store/index.html): the
cost model in `apparel/tools/wardrobe.py` and its JavaScript port,
`store/lib/pricing.mjs`, which a parity test checks to the cent. The
catalogue had 189 made-to-measure piece specs on 1 December 2026: dresses,
tops, trousers, knits, skirts, suits, outerwear, swim, lounge, bags, shoes
and accessories. Every price is the store's standard price: cost plus 50%.

## The short answer

For one piece made to your measurements by an atelier or tailor, with a
toile and a fitting:

| | Low estimate | High estimate |
|---|---|---|
| Cheapest piece (a fitted jersey tank) | $302 | $918 |
| Median across the catalogue (median low, median high) | $1,094 | $3,211 |
| Dearest piece (a hand-embellished corset ballgown) | $25,923 | $90,753 |

By category, the median midpoint (halfway between low and high) runs from
about $900 for swim and knits and $1,000 for small accessories, through $1,200 to $1,400 for skirts, tops,
trousers and lounge, to $2,100 to $2,600 for shoes, suits and outerwear,
$3,000 for bags and $4,200 for dresses. Dresses also have the widest
spread, because the category runs from a simple slip dress to gowns with
thousands of hand-applied sequins.

A whole wardrobe of 100 pieces, planned from the catalogue, comes out
**between about $48,000 and $557,000** depending on what is in it and how it
is made. The rest of this post shows where the money goes, so you can see
which end you are at.

## Why the range is so wide

Each piece carries a low and a high estimate for every input: fabric per
metre, trims, sewing minutes, and the maker's rate per minute. The low
price uses the low of each; the high price uses the high of each. Because
labour is minutes times a rate, two ranges multiply, and the spread widens.
A typical piece's high estimate is about three times its low one.

The range narrows as soon as a real maker quotes: their rate and their
minutes replace two of the unknowns. Until then, a range is the honest
answer.

## The cost structure of one piece

Take a typical piece near the middle of the catalogue, a small chain pochette. Made as a
one-off in an atelier, its cost breaks down like this:

| Line | Low | High |
|---|---|---|
| Materials (fabric, lining, interfacing) | $22 | $54 |
| Trims (chain, hardware) | $19 | $60 |
| Labour (sewing time at the maker's rate) | $480 | $1,536 |
| Workshop overhead (10%) | $52 | $165 |
| Pattern, toile and fitting (setup) | $150 | $450 |
| **Cost** | **$724** | **$2,264** |
| **Price at cost plus 50%** | **$1,085** | **$3,397** |

Two lines carry almost all of it: **labour** and **setup**. Materials are
under 10% of the cost. That is typical of made-to-measure: the cloth is
rarely the expensive part; the skilled hours are.

## Why one-offs cost more than bulk

The same pochette costs very different amounts depending on how it is made.
These are the three production routes the store prices:

| Route | Setup per style | Rate per minute | Price, one piece |
|---|---|---|---|
| Atelier or tailor one-off, with fittings | $150 to $450 | $1.00 to $2.00 | $1,085 to $3,397 |
| Made-to-measure factory | $60 to $200 | $0.40 to $0.90 | $420 to $1,427 |
| Bulk factory run (50+ units of a style) | $400 to $1,200, shared | $0.20 to $0.55 | $192 to $704 |

Three things drive the gap:

1. **Setup is paid once per style, however many you make.** A pattern
   drafted to your body, a toile (a test garment in cheap cloth) and a
   fitting cost the same whether one piece follows or fifty. On a one-off,
   you carry all of it. A bulk run spreads its larger setup over at least 50
   units, so each carries $8 to $24. Order five of the same piece from an
   atelier and the setup share falls from $150 to $450 to $30 to $90 each;
   the pochette's price drops to $905 to $2,857.
2. **A one-off is slower to sew.** A maker who sews a style once works it
   out as they go; our assumptions give an atelier about 1.6 times the
   minutes a production line needs for the same seams, and a
   made-to-measure factory 1.25 times.
3. **The hour costs more.** An atelier is a small workshop of skilled
   people doing hand finishing and fittings. A factory spreads its costs
   over many machines and much more volume.

What you get for the difference is the point of bespoke: a pattern cut to
you, a toile and a fitting before your cloth is cut, and hand finishing.
What you give up with a bulk run is all of that, plus a long lead time
(6 to 12 weeks against 2 to 6) and, usually, a minimum order. The bulk price
only applies when a style is made in a run of 50 or more; it is shown here
to explain the gap, not as an option for a single client's one piece.

The middle route, a made-to-measure factory, is the useful compromise: it
cuts each unit to your measurements from a proven base pattern, makes a
toile only on the first order of a style, and costs roughly 40% of the
atelier price.

## How cost-plus pricing works

Most luxury pricing starts from what the brand thinks the market will pay.
Cost-plus starts from the cost and adds a stated markup. The store's markup
is **40% to 60% on cost, 50% by default**:

| Markup on cost | Pochette price (atelier) | Our share of the price |
|---|---|---|
| 40% | $1,013 to $3,170 | 29% |
| 50% | $1,085 to $3,397 | 33% |
| 60% | $1,158 to $3,623 | 38% |

A 50% markup on cost is a 33% gross margin: of every dollar you pay, 67
cents goes to making the piece and 33 cents covers design, the tech pack,
coordinating the maker, quality checks and the business. The markup is
chosen per piece within 40-60% and stated on your quote, and it applies to
the maker's real cost: if the quote comes in lower or higher than the
estimate, your price moves with it. The [pricing
page](../../ventures/petal-and-wing/store/pricing.html) shows the same
calculation for every piece.

You get a written quote before paying anything. A deposit of 30% of the quoted total is paid after you accept it; the quote says when the balance is due.

## Budgeting 100 pieces: five scenarios

These scenarios were built with the store's [wardrobe
planner](../../ventures/petal-and-wing/store/plan.html) using its default
answers (a mix of work, day, evening, travel and resort wear for a temperate
climate), then priced line by line with each piece in its default
tailoring options. They are planning ranges for the whole wardrobe.

| Scenario | Pieces | Low | High | 30% deposit (low to high) |
|---|---|---|---|---|
| A. Planner default, every piece from an atelier | 100 | $165,841 | $557,282 | $49,752 to $167,185 |
| B. Same plan: the 20 dearest pieces from an atelier, the other 80 from a made-to-measure factory | 100 | $134,027 | $468,334 | $40,208 to $140,500 |
| C. Planner with a budget: the dearest pieces swapped for cheaper similar ones, all atelier | 100 | $58,199 | $171,753 | $17,460 to $51,526 |
| D. The cheapest 100 (at most three colourways of any design), all atelier | 100 | $48,371 | $144,088 | $14,511 to $43,226 |
| E. As D, all from a made-to-measure factory | 100 | $21,186 | $66,025 | $6,356 to $19,807 |

What the scenarios show:

- **A few statement pieces set the total.** In scenario A, the ten dearest
  pieces (embellished gowns and a hand-beaded bustier) are 56% to 62% of
  the whole wardrobe's price. Swapping them for simpler pieces in the same
  categories (scenario C) cuts the total by about two thirds while keeping
  the same 100 slots and the same balance of categories.
- **The route matters more than the markup.** Moving 80 everyday pieces to
  a made-to-measure factory (B) saves about $32,000 to $89,000; moving
  everything (E, against D) cuts the price by more than half. Changing the
  markup from 50% to 40% would save under 7%.
- **The cheapest 100 is a different wardrobe.** Scenario D leans on tees,
  knits, swim and skirts, with only six dresses. It is the floor, not a
  recommendation.

Smaller plans scale roughly in proportion. The planner's default for 50
pieces comes to $40,343 to $116,982, and for 30 pieces $25,374 to $74,224,
before any budget swaps.

## How to use these numbers

- **Plan in tiers.** Put the pieces where fit and finish matter most
  (tailoring, evening wear, anything you will wear for years) with an
  atelier, and the everyday layers with a made-to-measure factory.
- **Repeat styles.** A second and third colourway of a piece that already
  fits you spreads the pattern and toile across more pieces.
- **Budget to the midpoint, hold to the high.** The midpoint is a fair
  planning figure; keep the high estimate as your ceiling until quotes
  arrive.

To try it on your own wardrobe, [browse the
shop](../../ventures/petal-and-wing/store/shop.html), [plan a
wardrobe](../../ventures/petal-and-wing/store/plan.html) with a budget, or
read [how an order works](../../ventures/petal-and-wing/store/how-it-works.html),
from measurements to fittings. Made-to-order pieces are not returnable for
change of mind, but alterations for fit are included; the [terms
page](../../ventures/petal-and-wing/store/terms.html) is a draft for review
and says so.

## Where the numbers come from

- **Catalogue:** 189 piece specs in `ventures/petal-and-wing/apparel/pieces/`,
  each with its own fabric consumption, trims, labour minutes and tailoring
  options, as of 1 December 2026. The catalogue grows, so these ranges will
  move.
- **Cost assumptions:** `ventures/petal-and-wing/apparel/environments.json`
  holds each route's labour rates, efficiency, overhead and setup. They are
  planning assumptions, not quotes from named makers; they will be replaced
  with real quotes as makers are signed up.
- **Calculation:** `cost()` and `price()` in
  `ventures/petal-and-wing/apparel/tools/wardrobe.py`; the store uses the
  JavaScript port in `store/lib/pricing.mjs`. Spot checks for three pieces on
  all three routes gave the same prices from both. Plans came from
  `buildPlan()` and `fitBudget()` in `store/js/plan.js`, totals from
  `orderTotals()`.

*Not professional tailoring, legal or financial advice. Prices and lead
times are planning estimates until confirmed in writing.*
