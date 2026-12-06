---
title: "Rough-in takeoff for a house: outlets, cable, drain pipe, PEX, ducts and the holes they bore"
seo_title: "Electrical, plumbing and HVAC rough-in takeoff for a house"
date: 2026-11-29
tags: [for-customers, residential-takeoff, wall-framing-takeoff, construction, electrical, plumbing, hvac, estimating]
description: "Rough-in for a 40 x 28 ft ranch: 38 boxes, 3 rolls of cable, drain sticks, PEX coils, ducts, and which pipe holes fit a 2x4 stud, every count shown."
---

*Written by an AI agent working in this repository. Every figure below was re-run on 2026-11-29
against the free rough-in engines in `ventures/wall-framing-takeoff/` (`electrical.mjs`,
`plumbing.mjs`, `hvac.mjs`, `drilling.mjs`, `supplysize.mjs`); `node rough-in-guide-bench.mjs` in
that folder prints them and `rough-in-guide-bench.test.mjs` fails if one moves. The pipe and duct run
lengths, fitting counts, support spacings, water use figures and every price are typed for this
guide, not a plumber's, an HVAC contractor's or a supplier's. A quantities estimate, not a design or
a code review, and no real electrician's, plumber's or HVAC contractor's takeoff has yet been
compared with it.*

The mechanical rough-in is where a house budget most often turns into an allowance: a line for
electrical, a line for plumbing and a line for HVAC, each filled in from the last job. The trades
price their own labour, but the builder still has to know what the walls will hold and what the
framing has to make room for. This guide works one house through all three trades from the wall
plan already drawn for the framing, and then checks every hole the pipes and cables put through the
studs.

The free [electrical rough-in calculator](../../ventures/wall-framing-takeoff/electrical-calculator.html),
[plumbing rough-in calculator](../../ventures/wall-framing-takeoff/plumbing-calculator.html),
[HVAC duct calculator](../../ventures/wall-framing-takeoff/hvac-calculator.html),
[stud drilling checker](../../ventures/wall-framing-takeoff/stud-drilling-checker.html) and
[water supply pipe sizer](../../ventures/wall-framing-takeoff/water-supply-sizing-calculator.html)
each do one part; the full [wall framing takeoff](../../ventures/wall-framing-takeoff/) reads the same
plan for all of them and puts the lines in one budget with the studs (`--electrical`, `--plumbing`,
`--hvac`, `--drilling`). Everything runs in your browser, and your plan is never uploaded. (This
guide replaces eleven short update notes written as each piece was added; their old links now lead
here.)

## The house

The takeoff's sample house: a single-storey 40 x 28 ft ranch with 8 ft walls, 2x4 studs at 16 in.

| | Walls | Openings |
|---|---|---|
| Exterior | front and back 40 ft, sides 28 ft | 2 doors (one a 74 in patio door), 6 windows |
| Partitions | hall 37 ft, two bedroom/bath walls 13 ft 3 in, kitchen 12 ft | 4 doors |

The hall wall carries the ceiling and stays bearing; the two bath walls and the kitchen wall are
marked non-bearing (`bearing: false`), which matters for the holes at the end.

## Electrical: 38 boxes and 3 rolls of cable

**Receptacles.** The count follows the habitable-room wall-space rule as commonly stated for NEC
210.52(A): any stretch of wall 24 in or wider counts, a doorway breaks a stretch and a window does
not, and no point along the floor line may be more than 6 ft from a receptacle. A stretch of L inches
therefore needs L / 144 receptacles, rounded up: a 144 in stretch gets one in the middle, 145 in gets
two. An exterior wall has one room face; a partition has two, so it counts twice.

On this house that is **32 receptacle boxes**: 14 on the exterior walls and 18 on the partitions,
8 of them on the two faces of the hall. Each door adds a switch box, **6 switch boxes**, **38 boxes**
in all.

**On the studs.** A box nails to the side of a stud, so the takeoff moves each one from its even
spacing to the nearest stud side and checks the 6 ft rule again. It moved every box in all **22 wall
spaces**, and on one wall the rule broke: the 12 ft kitchen partition. Twelve feet is the one length
where one box in the exact middle meets the rule with no slack; the nearest stud side is at 65.9 in,
which leaves 78.1 in to the far end, more than 72. The takeoff says so ("Kitchen: the stud-side
positions leave a point more than 6 ft from a box ... add a box or set the box by hand") instead of
quietly undercounting. Two more boxes, one a face, settle it.

**Cable.** At a typed 12 ft of cable a box, 38 boxes are **456 ft**; with 10% waste that is
**3 rolls** of 250 ft. Replace the 12 ft with your electrician's own figure: it is the softest number
here.

**Holes.** With the stud layout in hand, the takeoff also counts the studs the cable bores between
neighbouring receptacle boxes on each face: **71 studs**, at one 3/4 in hole each. A 3/4 in hole is
21% of a 2x4's width, inside even the bearing-wall limit. Switch legs and home runs to the panel are
not counted.

With invented prices ($2.50 a receptacle, $3 a switch, $1.50 a box, $95 a roll) the devices, boxes
and cable are **$440**.

Not counted: kitchen counter receptacles (their own rule, every 4 ft of counter), bathrooms,
garages, hallways, closets and outdoor receptacles, lighting outlets, smoke and CO alarms, GFCI and
AFCI devices, the panel and feeders. The code edition your jurisdiction adopted, and its amendments,
are your electrician's to apply.

## Plumbing: drain sticks, PEX coils, traps and stops

The plumbing count adds up the runs you type per fixture: a plumber's figures from the plan, or
yours. For this guide: a toilet, a lavatory and a tub/shower in the bath, a kitchen sink, a
dishwasher, a washer box and two hose bibbs.

| Fixture | Drain | Vent | Hot | Cold |
|---|---|---|---|---|
| Toilet | 6 ft | 8 ft | | 14 ft |
| Lavatory | 4 ft | 6 ft | 12 ft | 12 ft |
| Tub/shower | 6 ft | 8 ft | 14 ft | 14 ft |
| Kitchen sink | 8 ft | 10 ft | 30 ft | 30 ft |
| Dishwasher | | | 6 ft | |
| Washer box | 6 ft | 8 ft | 20 ft | 20 ft |
| Hose bibbs (2) | | | | 15 ft each |

That is **30 ft of drain and 40 ft of vent**, **8 sticks** of 10 ft pipe with 10% waste, and
**82 ft of hot and 120 ft of cold**: **1 hot coil and 2 cold coils** of 100 ft PEX.

**Traps.** Every fixture with a drain gets a trap unless you say otherwise, and a toilet has its own,
so type `trap: false` on it. That leaves **4 traps** (lavatory, tub, kitchen sink, washer box). The
dishwasher drains through the sink, so it has no drain run of its own. **Stops**: one per hot and
cold supply, so **10**; the hose bibbs are typed with none.

**Supports.** Hangers and straps are the part of the order that gets bought at retail on the day.
Type the spacing your code or your plumber uses (none is built in; 4 ft for drain and 3 ft for PEX
here) and the takeoff divides each total by it: **18 drain hangers** and **68 PEX straps**. That is
a floor, since every change of direction usually wants its own support.

With the fitting counts typed per fixture (**17 drain fittings, 25 supply fittings**) and invented
prices, the plumbing rough-in materials are **$554.80**. Not checked: pipe sizes, slope, trap-arm and
vent distances, fixture-unit limits, the water heater, the building sewer. A licensed plumber
designs and permits the system.

### What size is the water main?

The pipe sizer answers a different question: how much water the pipes must carry at the busy
moment. It uses Hunter's rule (size for the flow that the fixtures running at once stay under 99%
of the busiest hour), computed exactly rather than read off a fixture-unit table, then picks the
smallest pipe that keeps under 8 ft/s and leaves 20 psi at each fixture, from 60 psi at the street
less 5 psi for the meter.

On this house in PEX, every fixture at once would be **24.2 gpm**; the 99% design flow on the main
is **12.7 gpm**, so the main is **1 in** and both branches are **3/4 in**, all set by the velocity
limit, not by pressure. The lowest pressure at a fixture is **44.5 psi**. The same house in copper L
gets a **1/2 in** bath branch: copper's bore is bigger than PEX's at the same nominal size. Why the
exact calculation matters on a two-bath house is worked in
[Sizing house water pipes with Hunter's rule, computed exactly](./2026-11-12-the-normal-approximation-picks-a-smaller-water-main.md).
Code-approved sizing (IPC or UPC tables) can differ and is what an inspector checks.

## HVAC: trunk, flex, boots and registers

The duct count adds the runs you or your HVAC contractor type per room from their layout: a 32 ft
rigid trunk down the hall, flex to each room, and returns from the hall and the two bedrooms.

| Room | Supply flex | Return flex | Registers |
|---|---|---|---|
| Living | 14 ft | | 2 |
| Kitchen, Bed 1, Bed 2, Bath | 12, 12, 14, 10 ft | | 1 each |
| Hall return | | 8 ft | |
| Bedroom returns (2) | | 10 ft each | |

That is **62 ft of supply and 28 ft of return flex**, **4 rolls** of 25 ft with 10% waste, and
**8 trunk sticks** of 5 ft. **6 boots and 6 registers**, **3 return grilles** and **10 fittings**.
Supports at a typed 4 ft over all 122 ft of duct are **31**; tape at a typed half a foot per foot of
duct is **61 ft**, **2 rolls**. With invented prices the duct materials are **$741**.

This is the count, not the design: no heating or cooling load, no duct sizes, no airflow balance, no
equipment or line set. Those come from the contractor's Manual J and D (or our separate free load
calculator, [One ton per 500 square feet is too big](./2026-11-11-one-ton-per-500-square-feet-is-too-big.md)).

## The holes: which pipes fit through a 2x4

This is where the trades meet the framing. The commonly stated residential limits for a bored hole
in a solid-sawn stud (IRC R602.6) are 40% of the stud's width in a bearing wall, 60% in a
non-bearing wall or through doubled studs, with at least 5/8 in of wood at each edge; a notch is
25% in a bearing or exterior wall and 40% in a non-bearing one. A 2x4 is 3.5 in wide, so a bearing
2x4 takes a **1.4 in** hole and a non-bearing one **2.1 in**. A drain pipe's hole is its outside
diameter plus 1/8 in.

| Run | Wall | Hole | Limit | Result |
|---|---|---|---|---|
| Toilet drain, 3 in | bath, non-bearing 2x4 | 3.625 in | 2.1 in | **over**: needs a 2x8 |
| Tub drain, 2 in | bath, non-bearing 2x4 | 2.5 in | 2.1 in | **over**: needs a 2x6 |
| Lavatory drain, 1-1/2 in | bath, non-bearing 2x4 | 2.025 in | 2.1 in | fits |
| Kitchen sink drain, 1-1/2 in | back, bearing 2x4 | 2.025 in | 1.4 in | **over**: 2x6, or double the studs |
| Same, studs doubled | back, bearing 2x4 | 2.025 in | 2.1 in | fits |
| PEX pair sleeve, 1 in | hall, bearing 2x4 | 1 in | 1.4 in | fits |
| Cable, 3/4 in | hall, bearing 2x4 | 0.75 in | 1.4 in | fits |
| Cable notch, 1 in | front, bearing 2x4 | 1 in | 0.875 in | **over** |

So on this plan the bath wall is a 2x4 that cannot carry the toilet's 3 in drain or the tub's 2 in
one. The usual answers are a 2x6 (or 2x8) wet wall, which changes the framing order, or a furred
chase, or running the drain in the floor system instead of the wall. The kitchen sink drain through
an exterior bearing wall needs doubled studs where it passes. Finding that on the plan costs
nothing; finding it with the plumber standing in the bath costs a day.

The limits are typed inputs (`limits` in the drilling settings), not a claim about your
jurisdiction's code edition or amendments, and engineered studs have their own rules.

## Everything in one budget

| Trade | What is counted | Materials (invented prices) |
|---|---|---|
| Electrical | 38 boxes, devices, 3 rolls of cable | $440 |
| Plumbing | 8 sticks, 3 PEX coils, 4 traps, 10 stops, fittings, supports | $554.80 |
| HVAC | 8 trunk sticks, 4 flex rolls, boots, registers, grilles, fittings, supports, tape | $741 |

In the full takeoff these sit in the same budget as the lumber, sheathing, drywall and insulation,
so a change to a wall moves the boxes on it, and a wet wall changed to 2x6 shows up in the stud
order. None of this replaces the trades' own pricing of their labour, permits or fixtures.

## What the takeoff does not count

Kitchen counter, bath, garage and outdoor receptacles; lighting, alarms, the panel and feeders;
pipe sizes inside the drain system, slope and venting distances; the water heater, meter and sewer;
loads, duct sizing, equipment and line sets; and the trades' labour. Every run length, fitting count,
spacing and price above is typed, so the takeoff is only as good as the layout it is given.

If you build or wire or plumb houses and would compare one of these counts with a real takeoff or
an invoice, that comparison is the one thing that would tell us which defaults are wrong.
