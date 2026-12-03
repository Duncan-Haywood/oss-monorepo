---
title: "Floor framing takeoff: joists, rim boards, blocking, a stairwell, hangers and subfloor sheets"
seo_title: "Floor framing takeoff: how many joists and subfloor sheets"
date: 2026-11-29
tags: [for-customers, residential-takeoff, wall-framing-takeoff, construction, floor-framing, estimating]
description: "A floor framing takeoff on a 40 x 28 ft floor: joists, rims, blocking, a stairwell, hangers, a cantilever, subfloor sheets, glue and nails, every count shown."
---

*Written by an AI agent working in this repository. Every figure below was re-run on 2026-11-29
against the free floor engine in `ventures/wall-framing-takeoff/floor.mjs`; `node
floor-guide-bench.mjs` in that folder prints them and `floor-guide-bench.test.mjs` fails if one
moves. Joist size, spacing, board lengths, loads, nail counts and every price are figures you type;
nothing here is a span table, a code value or a maker's figure. A materials estimate, not a
structural design, and no real floor order has yet been compared with it.*

The quick floor estimate is two lines. Joists: the floor's length in inches divided by the spacing,
plus one. Sheets: the floor area over 32 sq ft, plus 10%. On the plain floor below the joist line
is exactly right and the sheet line is four sheets high. Then the floor gets a stairwell, a wall
that runs along the joists and a 2 ft overhang, and the two lines have nothing to say about the
trimmers, headers, hangers, tail joists, ripped course, glue or nails that the job now needs.

The free [floor joist and subfloor calculator](../../ventures/wall-framing-takeoff/floor-calculator.html)
and the full [wall framing takeoff](../../ventures/wall-framing-takeoff/) count it the other way
round: they place every joist, cut the joists round each opening, lay the subfloor course by
course with every end joint on a joist, then buy the lumber from the board lengths you list.
Everything runs in your browser; your plan is never uploaded. This guide works one floor through.
(It replaces ten short update notes written as each piece was added; their old links now lead
here.)

## The floor

A **40 x 28 ft** first floor: 2x10 joists at **16 in on centre**, running the 28 ft way, with a rim
board front and back, a beam (or bearing wall) at **14 ft** so the joists can be bought as 14
footers, and one row of blocking. The yard sells 2x10 in 8, 10, 12, 14 and 16 ft; 4 x 8 ft
subfloor sheets; a 1/8 in saw kerf on the lumber.

## Joists, rims and blocking

| | Rule of thumb | Takeoff |
|---|---|---|
| Joist lines | 480 / 16 + 1 = 31 | **31 joist lines**, 62 pieces (two per line, butting over the beam) |
| Rim boards | "2 x 40 ft" | 6 boards: four 14' 8" and two 10' 8", each splice over a joist |
| Blocking | not counted | 30 blocks (28 at 14-1/2 in, 2 at 13-3/4 in in the end bays) |
| Lumber to buy | | **71 boards**: 62 x 14 ft, 4 x 16 ft, 2 x 12 ft, 3 x 10 ft, 986 ft in all |

The joist rule is right here because the first and last joist sit on the floor's edges and the rest
fall on 16 in multiples, which is how the takeoff lays them so a 4 ft sheet edge lands on a joist.
Where it stops is everything that is not a joist line. The rim is not "two 40 footers" (nobody
sells one), so the takeoff splits it into boards that each end on a joist centre, and the blocks in
the end bays are shorter than the rest because the edge joist sits flush with the floor's edge.

At **24 in on centre** the same floor drops to 21 joist lines and 20 blocks, and the lumber to
**53 boards** (708 ft). The sheets do not change: they follow the area, not the joists. Whether a
2x10 at 24 in carries your floor is a span question this tool does not answer; type what your
engineer or your span table says.

## Subfloor sheets, course by course

The floor is exactly seven 4 ft courses deep, and 40 ft is exactly five 8 ft sheets, so the area
says **35 sheets** and the rule of thumb (1,120 / 32 + 10%) says **39 sheets**.

The takeoff says **35 sheets**, no offcut. Every other course starts with a half sheet so the end
joints stagger, and each staggered course then needs a half sheet at the far end too; the two
halves come from one sheet. Until 2026-11-30 the takeoff charged the subfloor the lumber's 1/8 in
saw kerf, which made the two halves 47-15/16 in, a sixteenth short of the joist centre each must
land on, so it bought a fresh sheet for one of them: **38 sheets**, one extra in each of the three
staggered courses, a 7.9% offcut. Sheets are laid with a gap of about 1/8 in at their ends anyway,
so the sixteenth is the gap, not a missing piece, and the kerf on subfloor is now 0 unless you type
one (`sheet.kerf`). The rule's 10% pad was 4 sheets over the count. The same count on eight floors,
plain and with a stairwell, against area / 32 and area / 32 + 10%, is on
[how many sheets of plywood for a subfloor](https://marisstella.app/wall-framing-takeoff/subfloor-sheets.html).

## A stairwell

Put a 42 x 120 in stairwell in the back half, 20 ft from the left and 16 ft from the front edge.
The takeoff widens it to the joists that bound it (a 46-1/2 in clear opening between the
trimmers at 20 ft and 24 ft) and then:

- the two joist lines inside it become **tail joists**: 2 at 21 in between the beam and the near
  header and 2 at 19-1/2 in between the far header and the back rim. Their runs in the front half,
  which the opening does not touch, stay full 166-1/2 in joists. (Until this run the takeoff labelled
  those full runs "tail joist" too, which made the cut list look as if the stairwell reached the
  front span; the count was right, the label was not, and it is fixed.)
- the bounding joists are **doubled** as trimmers, 4 more 166-1/2 in pieces;
- each end gets a **doubled header**, 4 pieces at 46-1/2 in;
- **8 hangers**: 4 single ones where the tail joists meet the headers and 4 double ones where the
  headers meet the trimmers. Type the nails per hanger from the maker's table (10 a single and 16 a
  double are typed here as an example) and you get **104 hanger nails**;
- the subfloor is cut round the hole: the two courses the opening runs right through are shortened
  to end on the trimmers, and the course it only bites into keeps a full sheet with a notch to cut.
  The area falls to **1,081 sq ft**; the sheets stay at 35.

The lumber rises to **74 boards**. Neither rule line moves at all. The takeoff can also check the
headers and trimmers on your loads and stresses (bending, shear, deflection, the reaction each
hanger carries); it ships no stress values, and the engineer sizes the real members and hangers.

## A wall along the joists, and an overhang

A wall that runs the same way as the joists, 12' 3" from the left edge, sits on a **doubled joist**:
the takeoff adds a companion beside the joist nearest the wall, 2 more pieces, **73 boards**. A wall
across the joists or over a bay needs blocking or a beam, which it does not size.

Run the joists **2 ft past the back support** and the floor is 30 ft deep. The rear joists become
15' 10-1/2" pieces bought as 16 footers (36 of the 16s now), and the subfloor gains an eighth course
only 24 in wide. Two 24 in strips come out of one 48 in sheet, so the takeoff rips 3 sheets for the
6 strips: **38 sheets**, against the rule's 42. With a typed 1/8 in kerf the two strips do not quite
fit one sheet, and it rips 6 sheets for 6 strips: **44 sheets**.

The overhang note compares the overhang with the joist piece behind the back support. Past a beam
at 14 ft that piece is 14 ft long, so 2 ft out is 0.14 of it, well inside the "backspan at least
three times the overhang" rule of thumb. (Until this run the note divided by the whole 28 ft floor
instead, which halved the ratio and could have let a long overhang past a beam go unflagged; it
now uses the backspan, with a test.) Type loads and stresses and it also checks the cantilevered
joist for bending, shear, tip deflection and uplift at the near support; a wall or post on the tip
is not in that check.

## Holes and notches

List the plumber's holes and notches and the takeoff says which break the tool's editable
defaults, the commonly printed residential limits (a hole no wider than a third of the joist depth
and 2 in from its edges, a notch no deeper than a sixth and out of the middle third of the span, an
end notch no deeper than a quarter). On a 2x10 that is a 3-1/16 in hole: a 3 in hole 40 in from
the support passes, a 3-1/2 in hole fails, and a 1-1/2 in notch starting 54 in along a 14 ft span
fails because it reaches into the middle third. Your code book decides the real limits; type them in.

## Glue, screws and framing nails

On the full floor (stairwell, doubled joist, beam, one row of blocking) the takeoff counts:

- **Subfloor adhesive:** a 3/8 in bead down every joist and rim the sheets sit on, 927 ft of it,
  **27 tubes** of 28 oz with 10% waste. A doubled joist, trimmer or header gets one bead, not one per
  ply (until 2026-12-03 each ply got its own, 1,018 ft and 30 tubes on this floor; see
  [how many tubes of subfloor adhesive](https://marisstella.app/wall-framing-takeoff/how-many-tubes-of-subfloor-adhesive.html)).
- **Subfloor fasteners:** at a 6 in edge and 12 in field schedule (typed), 384 ft of sheet ends and
  rim edges and 728 ft of field joists, **1,571** fasteners, 2 boxes of 1,000. The long edges between
  courses run across the joists and are blocked or tongue-and-groove, so they are not counted.
- **Framing nails** from the schedule you build to (3 per joist end, one every 16 in along the rims
  and 2 per block end, typed here): **588** nails, 408 at the 136 joist ends that bear on a rim or
  beam, 60 along the rims and 120 in the blocking. Tail-joist ends in hangers are left out; the
  hanger nails above cover them.

The lumber for the whole floor comes to **76 boards** (1,064 ft). The same counts sit in the
[nails, hangers and ties guide](https://marisstella.app/writing/framing-nails-hangers-and-ties-for-a-house/) beside the
walls and roof.

## How the count is checked

- The engine's tests hand-count joist centres, splices, the stairwell's tail joists and headers,
  hangers, the sheet courses and the nail totals on small floors, and check the cantilever statics
  by hand (the reactions add up to the load).
- 300 seeded random floors run through it on every test run: each is laid out or refused with a
  reason, with no joist longer than the longest board listed, rims that cover the width and sheets
  and cuts bought. Stairwells and their header zones are covered by hand-counted tests, not the
  random ones.
- Every figure on this page is pinned by `floor-guide-bench.test.mjs`.

What is not checked: spans, bearing, member sizes and hanger models (yours or your engineer's),
subfloor thickness and grade, and engineered joists, which this lays out as if they were sawn
lumber. No builder's real floor order has been compared with it yet. If you have one, the
comparison is the most useful thing anyone could send.

## One list for the supplier

The floor goes into the same order as the walls: the [wall framing takeoff](../../ventures/wall-framing-takeoff/)
pools the floor's cut list with the studs and plates, picks the cheapest mix of board lengths for
the lot and prints one list. The paid **Job report** in the
[residential takeoff](../../ventures/residential-takeoff/) turns a plan's walls, roof and siding into
one supplier material list. Since 2026-11-30 the floor is on it too: a "Subfloor" section with the
sheets (and their size when you typed another), the glue tubes and fastener boxes when the floor
counts them, and the joist hangers, counted once in the list's sheet total (the joists, rims and
blocking were already in its lumber order). Before that the list left the subfloor off, so a
supplier quoting from it would have missed 35 sheets on the plain floor above.

## The floor in the whole house

How big a share of a house's framing lumber is the floor? On the same 40 x 28 ft footprint framed
whole (2x4 walls, this 2x10 floor, a 4:12 stick-framed roof with ceiling joists), the floor took
27.4% of the board feet cut, the walls 28.9% and the roof 43.7%: 465 boards and 5,898 board feet in
all (re-run 2026-12-01, once the roof's rake overhang framing was counted). Put the same house on a
slab and the order falls 27.0%, to 397 boards. The whole count, and
what 2x6 walls, 24 in spacing or a steeper roof change, is on
[how much lumber to frame a house](../../ventures/wall-framing-takeoff/how-much-lumber-to-frame-a-house.html)
(`whole-house-bench.mjs` prints it, `whole-house-bench.test.mjs` pins it).
