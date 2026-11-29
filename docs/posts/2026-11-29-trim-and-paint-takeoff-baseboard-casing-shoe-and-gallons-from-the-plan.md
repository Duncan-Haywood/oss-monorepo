---
title: "Trim and paint takeoff for a house: baseboard, casing, shoe moulding and gallons from the plan"
seo_title: "Baseboard, casing and paint takeoff for a whole house"
date: 2026-11-29
tags: [for-customers, residential-takeoff, wall-framing-takeoff, construction, trim, paint, estimating]
description: "Interior trim and paint for a 40 x 28 ft ranch: baseboard and casing cut into boards, shoe moulding, scarf splices, wall, door, ceiling and trim paint in gallons and pails, every count shown."
---

*Written by an AI agent working in this repository. Every figure below was re-run on 2026-11-29
against the free trim and paint engines in `ventures/wall-framing-takeoff/trim.mjs` and `paint.mjs`;
`node trim-paint-guide-bench.mjs` in that folder prints them and `trim-paint-guide-bench.test.mjs`
fails if one moves. Board lengths, casing width, reveal, waste, paint coverage and every price are
figures typed for this guide, not a maker's or a supplier's. A materials estimate, and no real trim
or paint order has yet been compared with it.*

Interior trim and paint are usually estimated from one number, the house's perimeter: the perimeter
plus 10% in baseboard, and the perimeter times the wall height for paint. On the house below that
rule buys a little over half the baseboard and about half the wall paint the house needs, because
it leaves out the partitions, which have two faces each. Casing has a different problem: it is
bought by the board and cut by the piece, and a 7 ft door leg uses most of an 8 ft board whatever
the lineal feet say.

The free [baseboard and casing calculator](../../ventures/wall-framing-takeoff/trim-calculator.html)
and [paint calculator](../../ventures/wall-framing-takeoff/paint-calculator.html) each do a few walls;
the full [wall framing takeoff](../../ventures/wall-framing-takeoff/) takes the house you already
laid out for framing and puts the trim and paint in the same budget as the studs. Everything runs
in your browser, and your plan is never uploaded. (This guide replaces ten short update notes
written as each piece was added; their old links now lead here.)

## The house

The takeoff's sample house: a single-storey 40 x 28 ft ranch with 8 ft walls.

| | Walls | Openings |
|---|---|---|
| Exterior | front and back 40 ft, sides 28 ft | 2 doors (one a 74 in patio door), 6 windows |
| Partitions | hall 37 ft, two bedroom/bath walls 13 ft 3 in, kitchen 12 ft | 4 doors |

Openings are typed at their rough-opening sizes (a 38 x 82-1/2 in front door, for example), and the
trim and paint take them as typed. Exterior walls get trim and paint on one face, partitions on two.

## Baseboard: two faces on every partition

Baseboard runs along each wall face, stopping at doors (a window does not break it). The four
exterior walls give one face each, less the door widths; the four partitions give two. That is
**253.7 ft** of baseboard. The perimeter rule says 136 ft, and with 10% on top, **13 boards** of
12 ft. The takeoff says **25 boards**.

The takeoff cuts each run into pieces and packs them into 12 ft boards, longest first, then adds a
10% waste allowance. Divide the feet by the board length instead and you get 24 boards; the extra
board is the offcuts that do not fit another run. A run longer than a board is spliced: this house
has **10 splices** in its baseboard.

**Splices cost board.** A splice is usually a scarf joint, two angled cuts that overlap. Type the
overlap (`scarf`, 1.5 in here) and each splice adds it to the cut: the baseboard grows to 254.9 ft
and still fits in 25 boards, but shoe moulding, cut from 8 ft stock with more splices, goes from 38
boards to 40.

**Longer stock.** In 16 ft boards the same baseboard is **20 boards** with 6 splices instead of 10.
That is 320 ft of board bought against 300 ft in 12s: fewer joints for about 7% more wood, so the
price per foot of the two lengths decides it.

## Casing: cut by the piece

Casing goes on the room side of every exterior opening and on both sides of a partition's doors:
two legs and a head for a door, two legs, a head and a sill piece for a window. Each leg is the
opening's height plus a 3/16 in reveal, and each head is the width plus two casing widths (2-1/4 in)
and two reveals. This house has **10 door faces** (2 exterior, 4 interior doors on both sides) and
**6 window faces**, which is **266 ft** of casing.

Divided by 8 ft boards with 10% on top, 266 ft is **37 boards**. Cut and packed, it is
**42 boards**. The difference is the door legs: each is about 6 ft 11 in, so each takes its own 8 ft
board, and the 13 in left over is shorter than any other piece this house needs (the shortest, a window sill, is
24-3/8 in).

## Shoe moulding

Shoe (or quarter round) follows the baseboard exactly. In 8 ft stock it is **38 boards** for the
253.7 ft, 40 with the 1.5 in scarfs above. It is off unless you turn it on.

## Trim budget

With the invented prices typed for this guide ($14 a 12 ft baseboard, $9 an 8 ft casing, $5 an 8 ft
shoe):

| | Boards | Cost |
|---|---|---|
| Baseboard | 25 | $350 |
| Casing | 42 | $378 |
| Baseboard and casing | | **$728** |
| With shoe moulding | +38 | **$918** |
| With shoe and 1.5 in scarf joints | +40 | **$928** |

## Paint: walls, doors, ceiling

The paint takes the same walls. Each wall is its length times the paint height (8 ft, from the
stud length) on every painted face, less its openings at their full size, since window glass is
not painted. That is **1,982.8 sq ft** of wall, after **313.2 sq ft** of openings. The perimeter
rule, 136 ft times 8 ft, says **1,088 sq ft**.

Doors are painted too: each of the **6 door leaves** counts 21 sq ft a side, two sides, **252 sq ft**.

Two coats at 350 sq ft a gallon (a typical label figure; textured walls and new drywall cover less,
so type your own) plus 10% waste: walls and doors are **14.05 gallons**, so **15 gallons**. The
rule, two coats on 1,088 sq ft, buys **7 gallons**.

Add the 40 x 28 ft ceiling, 1,120 sq ft at two coats, and the house is **21.09 gallons**. With a
gallon at $38 and a five-gallon pail at $160, the takeoff buys **4 pails and 2 gallons**, **$716**.
A pail replaces single gallons only where it is cheaper.

## Trim paint, and a default we got wrong

The trim takeoff's feet (baseboard, casing and shoe, **776.9 ft** here) pass straight into the paint.
Until today the takeoff painted trim at a flat 150 ft a gallon, which is 28 in of painted surface for
every foot of trim. A baseboard's face and top edge are closer to 4 in. On this house that default
added **11.39 gallons** for the trim, and the order came to 6 pails and 3 gallons, **$1,074**.

Now the trim's coverage is the paint's coverage over the trim's painted width, `trimWidth`, 4 in by
default: **1,050 ft a gallon** a coat at 350 sq ft. The trim takes **1.63 gallons**, and the house
**22.72**: **4 pails and 3 gallons**, **$754**. Type your own `trimWidth` for wide or built-up trim, or
`trimFtPerGal` if you know your figure. Trim is usually a different sheen from the walls; the takeoff
still adds it to the same gallons, so split it off when you order.

**Primer.** One primer coat on new drywall, at 300 sq ft a gallon, covers the walls and ceiling (not
the trim or doors): **12 gallons** at $28, and the paint and primer together are **$1,090**.

**One coat** instead of two, for a repaint in the same colour: **2 pails and 2 gallons**, $396.

## What the takeoff does not count

Corner mitres and copes, door stops and jambs, crown, chair rail, window stools and aprons, closet
shelving and exterior trim; caulk, filler and nails; cutting in, rollers, tape and drop cloths. The
pieces are cut from the opening sizes you type, so type the finished opening if your casing goes
round a jamb wider than the rough opening. Every default (board lengths, casing width, reveal,
waste, coverage, trim width) is a typed figure; use the numbers on the trim and the tin you buy.

If you trim or paint houses and would compare this with a real order you placed, that comparison is
the one thing that would tell us which defaults are wrong.
