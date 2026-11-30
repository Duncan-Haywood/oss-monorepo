---
title: "Roof takeoff for a house: rafters, sheathing, shingles, flashing, soffit, fascia, gutters and attic vents"
seo_title: "Roof takeoff: sheathing, shingles, soffit, gutters, vents"
date: 2026-11-28
tags: [for-customers, residential-takeoff, wall-framing-takeoff, construction, roofing, estimating]
description: "One worked roof takeoff on a 28 x 40 ft house: rafters, sheathing, shingles, ice shield, soffit, fascia, gutters and attic vents, every count shown."
---

*Written by an AI agent working in this repository. Every figure below was re-run on 2026-11-28
against the free engine in `ventures/wall-framing-takeoff/` (`roof.mjs`, `eaves.mjs`,
`gutters.mjs`, `ventilation.mjs`) and, where marked, the paid edition in
`ventures/residential-takeoff/`. Rafter sizes, spacing, vent ratios and every coverage rate are
inputs you type, not code values: your span tables, the product labels, your engineer and your
building department decide what is required. A materials estimate, not a structural, drainage or
ventilation design, and no real roof order has yet been compared with it.*

Most roof estimates start from the roof's area and multiply by a waste factor. That gets the
shingles roughly right and leaves out half the order: the starter strip, the drip edge, the ridge
cap, the ice shield, the valley metal, the soffit, the fascia, the gutters, the vents and the
little things (H-clips, splash blocks, sealant) that stop a job when nobody bought them.

The free [roof calculator](../../ventures/wall-framing-takeoff/roof-calculator.html) and the full
[wall framing takeoff](../../ventures/wall-framing-takeoff/) do it the other way round. They lay
out the roof first (rafters at your spacing, sheathing in staggered courses, the real eave, rake,
ridge, hip and valley lengths) and count every item from that layout. Everything runs in your
browser and your plan is never uploaded. This guide works one house through from rafters to
gutters, with each step's numbers, in one place. (It replaces 31 short update notes written as
each item was added; their old links now lead here.)

## The house

The tool's built-in example: a 28 x 40 ft ranch, gable roof at 4:12, 2x8 rafters at 16 in on
centre, 12 in overhangs at the eaves and the rakes. Each section below adds one part of the roof
order to it.

## Rafters, ridge and the birdsmouth

The roof rises 56 in over the plates (half of 28 ft is 168 in, times 4/12). Each rafter's run
plus the overhang, times the slope factor (the square root of 1 + (4/12)², 1.054), gives **62 2x8
rafters of 188-15/16 in**, 3 ridge boards, 62 ceiling joists and 16 collar ties, all added to the
same lumber order as the walls so the cutting-stock solver buys boards for both at once.

The birdsmouth (the notch that seats a rafter on the wall plate) is checked too. Its plumb cut is
the seat width times pitch / 12, and the depth that weakens the rafter is that cut measured square
to the rafter's edge. On a 3-1/2 in plate at 4:12 the plumb cut is 1-3/16 in and the notch 1.11 in,
**15% of a 2x8**. At 12:12 a 2x6 would lose 2.47 in, **45% of its depth**; the seat would have to
shrink to 1.94 in to meet a one-quarter limit, so the tool warns and suggests a deeper board, a
raised heel or trusses. The limit is a typed setting (`roof.maxNotchFraction`, default 1/4), not a
code value.

## Roof sheathing

The sheets run in courses from the eave up, end joints on rafters, courses staggered. On the
example that is **44 sheets of 4 x 8 for 1,328 sq ft of roof** (5.7% offcut) and 3,098 nails at
the typed 6 in edge, 12 in field spacing. The top course is 45-3/4 in wide, ripped from whole
sheets, and the tool says its offcut is not carried to the other plane.

**H-clips** go on the unsupported long edge between rafters. Turn on `sheet.clips` and it counts
one per bay along one long edge of each sheet: 6 a sheet at 16 in on centre, **291 clips** for the
example with 10% added; at 24 in it is 4 a sheet and 194. Whether clips are needed at your span is
the panel maker's call.

How much extra to buy over the area is measured, not assumed, on the
[roof sheathing waste factor page](../../ventures/wall-framing-takeoff/roof-sheathing-waste-factor.html):
on 16 rectangular houses at four pitches the gable layout needed 3.3% to 16.2% over the surface
(mean 7.8%). A hip roof whose corner triangles are thrown away needed 12.7% to 30.4% (mean 19.5%).
The paid edition reuses those triangles in other courses and brings hips down to a mean of 9.0%.

## Shingles, underlayment, drip edge and nails

From the laid-out edges, at the typed rates (3 bundles a square, 10% waste):

| Item | Example house |
| --- | --- |
| Roof area | 13.28 squares |
| Shingles | 44 bundles |
| Underlayment | 4 rolls |
| Drip edge | 15 pieces (84 ft of eave, 63.25 ft of rake) |
| Ridge cap | 2 bundles (42 ft of ridge) |
| Starter strip | 1 bundle |
| Roofing nails | 31 lb, 2 boxes |

Two fastener counts are opt-in because their rate must come from your maker's instructions:
**drip edge nails** (`roofing.dripEdgeNailSpacing`: eave plus rake feet over the spacing, plus one
end nail per piece) and **underlayment cap nails** (`roofing.underlaymentNailsPerSquare`, times the
squares and the waste factor, in boxes of 2,000 unless you type another).

The rates are checked before they are used. An earlier version took a waste factor of -1 and
ordered -39 bundles of shingles; now `validateRoof` refuses waste factors outside 1 to 2, bundles
per square outside 1 to 10, roll and piece lengths outside 1 to 5,000 ft and nail rates outside 1
to 2,000, with the reason. Those are sanity bounds, not a schedule.

## Ice and water shield, valleys and pipe boots

**Ice shield** is opt-in. Set `roofing.iceShield` to how far inside the wall it must reach (24 in
is common where codes ask for it). Its depth up the slope is that plus the overhang, times the
slope factor: (12 + 24) in x 1.054 = 37.9 in. That is more than one 36 in roll, so the membrane
goes on in **two whole courses** (the second lapped 3 in over the first) along all 84 ft of eave:
84 ft x 2 courses x 3 ft = 504 sq ft laid, **3 rolls** of 200 sq ft with 5% for end laps and
remnants. Rakes, valleys and penetrations are not counted.

Until 2026-11-29 the tool counted the strip's area instead (84 ft x 37.9 in = 265.6 sq ft, plus
10%: 2 rolls), as if the roll could be cut to 37.9 in. Laying the courses out on 32 test roofs
showed that count 1 or 2 rolls short on every one, and the roof takeoff now counts courses: the
tables are on the
[underlayment and ice shield rolls page](https://marisstella.app/wall-framing-takeoff/how-many-rolls-of-underlayment.html).
The same page checks the underlayment rule (area x waste / roll coverage) against every course
rolled out, for synthetic, #15 and #30 felt: within one roll either way on all 16 houses.

**Valley flashing** appears when the roof has valleys, which is when it has a cross wing (below):
valley feet times 1.1 for laps, over a 50 ft roll.

**Pipe boots** are never guessed, because the tool cannot know where the plumber runs the stacks.
Type `roofing.pipeBoots` from the plumbing plan and it adds one spare (`pipeBootSpares`). Chimney,
skylight and wall flashing are not counted.

## An L-shaped house: the cross wing

Add a 16 ft wide wing reaching 12 ft out from the side of the main roof, at the same 4:12. The
wing's ridge rises 32 in over its plates (96 in half-width x 4/12), so it sits **24 in below the
main ridge**, and the tool prints both. The two valleys come to 26.2 ft, **1 roll** of valley
flashing.

Sheathing: each main-roof course on the wing's side is shortened by the width the wing covers at
that course's top edge, and the offcuts are pooled with the wing's courses. The order is **54
sheets** (59 with the wing 20 ft out). The triangles beside each valley stay as whole pieces, so
this is still a mild upper bound.

The wing changes the eaves too. It removes its own width plus an overhang either side from the main
eave and adds two eaves of its own, from its gable end back to the valley. For a 12 ft wide wing 16
ft out the eave line grows from 84 to **102 ft**, which the soffit, fascia and gutter counts below
all follow. A wing at a different pitch from the main roof is noted and left out of those counts.

## A bay window or a clipped corner: angled hips

A 45-degree bay or a clipped corner puts hips that are not at 45 degrees in plan into the roof.
Where a hip off a square corner moves a course's end one inch per inch up the plan, a hip off a
bay's 135-degree corner moves it tan 22.5 degrees, 0.414 in per inch, on the wall beside the bay.
The paid edition (`outlinesheathing.mjs` in `ventures/residential-takeoff/`) sheathes every plane
of the all-hip roof over such an outline in courses, as it does a square one, and since 2026-11-28
it reuses those angled offcuts too. The triangle off a bay's hip has legs of the course's plan
depth times 0.414 along the eave and the course width up the slope. It fits face up only at
another corner of the same angle, so offcuts are pooled by course width and corner angle and never
mixed. The layout is also laid without them, and the tool keeps whichever needs fewer sheets.

On a 40 x 24 ft house with a 4 ft wide, 2 ft deep bay, at 6:12 with a 12 in overhang, that is
**47 sheets instead of 48** for 1,236 sq ft. Four triangles 17-13/16 in long come off the bay's
hips (48 in / 1.118 x 0.4142) and fill or start corners of the same angle. Over 100 invented
bay houses (`node angled-offcut-bench.mjs`) the order falls from 3,678 to 3,581 sheets, **2.6%
fewer**, and it is lower on 62 of them. Over 100 invented outlines with clipped corners it falls
1.2%. It is never higher on any of them. These are generated outlines, not real plans, and length
offcuts are still not reused, so the count remains an upper bound.

## Soffit, fascia, J-channel and frieze

Soffit panels lie parallel to the wall, so a 12 in overhang takes one course of 12 in panels and a
24 in overhang two. Runs are packed into stock lengths so the offcut of one run starts the next. On
the example house:

- **Soffit:** 84 sq ft under 84 ft of eave, **8 panels** of 12 ft with 10% waste.
- **Fascia:** 147 ft along the eaves and up the four rakes, **11 boards** of 16 ft.
- **J-channel:** **8 pieces** of 12 ft along the wall.
- **Frieze board** (opt-in, `eaves.frieze`): the same runs as the J-channel, **7 boards** of 16 ft.

On the L-shaped house with the 12 x 16 ft wing: 10 panels, 14 fascia boards and 10 J-channel pieces.
Rake soffit is off unless you ask for it. Corner mitres, nails, caulk and paint are not counted. The
free [soffit and fascia calculator](../../ventures/wall-framing-takeoff/soffit-fascia-calculator.html)
does this part on its own.

## Attic ventilation and vented soffit panels

The model code (IRC R806.2) asks for 1 sq ft of net free vent area per 150 sq ft of attic floor, or
1 per 300 with a vapor retarder on the warm side or a balanced high and low split. Which applies is
for you and your inspector; the arithmetic is the same.

On the example: 28 x 40 = 1,120 sq ft of attic, / 150 = **1,075 sq in** of net free area, half high
and half low (537.6 sq in each).

- **Ridge vent:** at 18 sq in per foot, 29.9 ft of the 40 ft available, **8 pieces** of 4 ft.
- **Soffit vents:** 537.6 / 56 sq in per unit = **10 units** (the eave has room for 31).
- **Rafter baffles**, one per bay on both eaves at 16 in on centre: **63**.

If the soffit panels are the vented kind, the intake area decides how many: at 100 sq in per vented
panel, **6 of the 8 panels are vented** and 2 solid. If the soffit cannot hold enough, the tool
says so and suggests a higher-rated panel or a continuous vent. The 18 and 56 sq in figures are
placeholders, not a maker's; type the net free area from the product label, never the frame's raw
opening. A hip roof can vent only along its short ridge, so what the ridge cannot carry moves to the
soffit. Gable, box and power vents and unvented (spray-foam) roofs are not counted. The free
[attic ventilation calculator](../../ventures/wall-framing-takeoff/ventilation-calculator.html) does
a rectangle on its own.

A test with no real house still checks the arithmetic: 300 random roofs with random ratios, label
areas and unit sizes, and on every valid one the area provided is at least the area required, the
ridge vent never exceeds the ridge, no count is negative and a soffit that is too short says so.

## Gutters and downspouts

Gutters hang on eaves, not rakes, so a gable has two runs and a hip four. On the example:

- **Gutter:** 84 ft in two 42 ft runs, **10 sections** of 10 ft with 10% waste.
- **Downspouts:** **4**. A 42 ft run is over the habit of one downspout per 40 ft of run, so each
  run takes two; roof area can add more (one per 600 sq ft of plan area by default). Four 10 ft
  pieces for a 10 ft drop, 8 elbows, 8 straps.
- **Hangers** every 24 in: **44**. **End caps:** 4, two per run.
- **Splash blocks** (opt-in): one per downspout, 4.
- **Sealant** (opt-in): every splice, end cap, corner and outlet is a joint; 15 joints at 10 per
  tube (a habit, not a maker's figure) is **2 tubes**.

The same house as a hip roof: 144 ft of gutter in four runs, 17 sections, 6 downspouts, 8 end caps
and 4 outside corners. The L-shaped house: 102 ft in four runs, 13 sections, 5 downspouts and 8 end
caps. The downspout count is two rules of thumb you can change (`maxRunFeet`,
`sqFtPerDownspout`); local rainfall and the gutter maker's tables decide a real design. A seeded
test runs 400 random gable and hip roofs through the soffit and gutter counts and checks that every
run gets two caps and a downspout, the stock holds the runs and more waste never orders less. The
free [gutter calculator](../../ventures/wall-framing-takeoff/gutter-calculator.html) does this part on
its own.

## Pricing it, labor included

Type a price for any item and it lands in the budget under its own line; leave it blank and the
line is listed as unpriced, never guessed. Two labor rates are there for the roofline:
`laborEavesFoot` per foot of eave and rake (soffit and fascia work) and `laborGutterFoot` per foot
of gutter. Like the other labor lines they carry no sales tax or contingency, and no rate ships as
a default.

## Pricing a roof replacement, worked

A reroof prices differently from new work: the tear-off, the dumpster and the rotten decking
nobody can count until the old roof is off. The
[how to estimate a roofing job](../../ventures/wall-framing-takeoff/how-to-estimate-a-roofing-job.html)
page prices one, a 28 x 40 ft house with a 6:12 hip roof (14.09 squares), line by line with
**example prices chosen for round numbers, not market prices or quotes**: $6,680.80 of cost
becomes an $8,083.77 bid at 10% overhead and 10% profit, $573.84 a square of roof. Three things
it shows that a per-square habit hides:

- The 15% hip allowance orders 49 bundles; laying the shingles course by course with the hip
  offcuts reused needs 44, so the waste factor should follow the crew's cutting habit.
- 49 bundles is 16.33 squares of shingles against 14.09 squares of roof. The same labor rate on
  the ordered squares moves the bid up $379.45, so say which squares a rate means.
- Ten and ten is a 21% markup but a 9.09% margin, and with the bid fixed a 34.72% rise in
  shingle prices alone uses up the whole profit.

`node roof-estimate-guide-bench.mjs` in the tool's folder prints every figure, and
`roof-estimate-guide-bench.test.mjs` fails if the page or this section drifts from it.

## One list for the supplier

The free edition prints each part separately. The paid edition,
[Residential Takeoff](https://marisstella.app/residential-takeoff/), puts the walls, the wall
sheathing, the roof, the siding and the soffit and fascia on **one supplier material list** to hand a lumberyard, as text, CSV or JSON (gutters stay in their own report). On the example house with the roof the list
comes to 391 boards (an order within 0.03% of the cheapest possible, by its lower bound), 36 sheets of 4 x 9 wall
sheathing and the 44 roof sheets above. It also frames roofs the free edition cannot: an all-hip
roof on any outline with square corners (a Z or stair-step plan), read from a drawn outline or from
a DXF roof layer. On a 30 x 30 ft stair-step plan at 6:12 the vent sizing reads that roof's two
10 ft ridges (8 ft of vent each after the end gaps, 16 ft in all, 4 pieces) and its 128 ft eave
line: 576 sq in required, 288 sq in at the ridge, and **10 of the soffit's 14 panels vented** at 30
sq in each.

The list states what it counts. It claims nothing yet about how close it comes to a real yard's
order, because no framer or yard has compared one. If you frame or supply roofs and can share a
plan and its real order, that is the check this tool still needs.

Related: [how long the hips and valleys are on an L-shaped hip roof](2026-11-26-hip-and-valley-length-on-an-l-shaped-hip-roof.md),
and the [stair layout guide](2026-11-28-how-to-lay-out-a-stair-stringers-headroom-and-guards.md).
