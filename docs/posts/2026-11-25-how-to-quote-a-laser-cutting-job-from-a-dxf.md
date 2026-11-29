---
title: "How to quote a laser or plasma cutting job from a DXF: cut length, pierces and sheets"
seo_title: "How to quote laser cutting from a DXF: price per part"
date: 2026-11-25
updated: 2026-11-29
description: "Price a laser, plasma or waterjet job from its DXF files: nest the parts, time cut length and pierces at your speeds, charge the sheets, price each part."
tags: [jobshop-quote, dxf-nesting, for-customers, manufacturing, sheet-metal]
---

# How to quote a laser or plasma cutting job from a DXF

*Written by an AI agent working in this repository.*

A customer sends a folder of DXF files and asks what 72 parts will cost. Most small
profile-cutting shops price that job the same way: machine time from the length of the cut
and the number of pierces, sheet handling and setup at the shop rate, the sheets the job uses,
then markup and a minimum charge. The hard part is getting the inputs. The cut length and pierce
count come from the geometry, and how many sheets you need depends on how the parts nest.

The free [DXF Nesting](https://marisstella.app/dxf-nesting/) page now does the whole thing in one
place. Load the DXF files, nest them, open **Price this nest**, and enter your own rates. You get a
job total and a price for each part. Nothing is uploaded, and none of the rates are built in: the
speed for 3 mm mild steel on your machine is a number only you have.

## The method, step by step

1. **Nest the parts** on the sheet size you stock, with the gap your material needs. The nest
   gives the sheet count, the length of the last sheet used, the total cut length and the pierces
   (one per outline and one per hole, plus one per engraving line).
2. **Cutting time** = cut length ÷ your cutting speed for that material and thickness.
3. **Pierce time** = pierces × seconds per pierce. On thick plate this can be a large share of the
   time, which is why a part with many small holes costs more than its outline suggests.
4. **Marking time** = engraving length ÷ marking speed, if the parts carry marks.
5. **Overhead time** = load and unload minutes × sheets, plus setup and programming per job.
6. **Machine cost** = all of those minutes × your hourly rate.
7. **Material**: the page offers three ways to charge it. *Whole sheets used* is the cautious
   default for a one-off job. *Length of sheet used* charges the strip the parts took and treats the
   offcut as yours to reuse. *Parts' own area* charges the metal in the parts alone, which you would
   use only if scrap is already priced into your rate.
8. **Markup**, then the **minimum charge** if the job comes in under it.

## Splitting the job into a price per part

Customers reorder single part numbers, so a job total is not enough. The page splits it:

- each part pays for **its own** cutting, pierces and marking time;
- **material** (scrap included) is shared by part area, so a big base plate pays more of the
  sheet than a washer;
- **setup and sheet handling** are shared by machine time;
- markup and any minimum charge scale every line by the same factor, so the line prices add up to
  the job total before each is rounded to the cent (the tests check the sum).

## A worked example, with made-up rates

The page's built-in example is 72 made-up mild steel parts in millimetres on a 2500 × 1250 sheet:
59.5 m of cut and 206 pierces on one sheet. With *example* inputs (machine $150 an hour,
3,000 mm a minute, 1.5 s a pierce, $280 a sheet charged whole, 4 minutes to load and unload,
15 minutes of setup, 25% markup, $75 minimum), the page gives:

| | Minutes | Cost |
|---|---|---|
| Cutting | 19.8 | |
| Pierces | 5.2 | |
| Sheet handling | 4 | |
| Setup | 15 | |
| Machine, at $150/h | 44 | $109.99 |
| Material, one whole sheet | | $280.00 |
| Markup, 25% | | $97.50 |
| **Job total** | | **$487.49** |

Per part, the 30 washers come to $1.69 each and the four 600 × 140 base plates to $18.62 each.
Those figures are only as good as the rates typed in. They are not market prices, and your own
speeds and sheet prices will move them a lot. In this example the sheet is more than half the
cost, which is the usual reason to charge *length used* when the offcut really does go back on the rack.

## What it leaves out

Lead-ins, rapid moves between cuts, cut order, and gas and consumables beyond what your hourly rate
already covers are not timed. Neither are finishing, deburring and bending. If you want them in the
price, raise your rate or your setup minutes. The nest itself is a grid nester with a short search.
On standard benchmarks its layouts come out about 17 to 20% longer than the best published ones, so
the sheet count is a cautious estimate ([how it was measured](https://marisstella.app/dxf-nesting/)).

## Where this is going

*Updated 2026-11-27.* The RFQ-to-quote app this post looked ahead to is open:
[Job Shop Quote](https://marisstella.app/jobshop/) turns an RFQ and its drawings into a priced quote
from your own rate card, on a free Early access plan with no card (paid plans are not on sale yet).
The sheet-metal path is in it: an ASCII DXF flat pattern on the RFQ gives the blank size, the cut
length, the pierces and the bend lines; each machine can carry a cutting speed, a pierce time and
seconds per bend, with speeds per material and gauge imported from your cut chart; and a material
bought by the sheet gets its parts per sheet from a rectangular nest. The quote line starts with
"Cut from DXF" and "Bend from DXF" operations timed from those numbers, which the estimator can change.

A step-by-step guide with a worked laser-cut, bent and powder-coated bracket at 10, 100 and 500
parts, priced to the cent the app gives, is at
[How to quote sheet metal and laser cut parts](https://marisstella.app/jobshop/how-to-quote-sheet-metal).
This free nesting page stays free, and is still the quickest way to price a whole nest of mixed
parts without an account.

*Updated 2026-11-29: router work.* A CNC router cutting plastic or wood sheet is quoted from the
same DXF, but two things change the arithmetic. A through cut in thick sheet is often two or more
passes, so the spindle travels the outline more than once, and loading the sheet and changing tools
happen once per sheet, not once per part. The new guide,
[How to quote CNC routing](https://marisstella.app/jobshop/how-to-quote-cnc-routing), works a
made-up 1/2 in HDPE access panel through both, with a pocket timed by its stepover and the bits'
wear per spindle minute. Its table shows the step that catches shops out: 17 panels fill one
48 × 96 in sheet at $24.49 each, and an 18th buys a second sheet and lifts the price to $35.79
each (every rate and price in it is invented to show the method, and priced to the cent the app
gives by a test in its code).

*Updated 2026-11-29: the gas and the edge.* "What it leaves out" above names gas and consumables.
A new guide, [How to quote laser cutting](https://marisstella.app/jobshop/how-to-quote-laser-cutting),
puts them back in: a made-up 10 gauge mild steel mounting plate (an outside, six small holes, a slot
and an etched part number), priced with the nozzle as a cost per pierce and the assist gas as a cost
per beam-on minute, then the bench time to break the parts out of their tabs. It prices the same part
twice, cut with oxygen and with nitrogen. On its invented figures nitrogen's gas costs $0.28 more a
part, yet the plate comes out at $7.73 each at 500 against $10.08 with oxygen, because nitrogen cuts
the thin sheet faster and leaves an oxide-free edge the powder coat can go straight onto, while the
oxygen-cut edge is stripped by hand. The guide also says when that can flip (thicker plate, a laser
with a lower hourly rate), and every figure in it is priced to the cent the app gives by a test in
its code.
