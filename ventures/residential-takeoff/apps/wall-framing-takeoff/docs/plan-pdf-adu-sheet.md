# Find walls on a real residential plan, wall by wall (2026-12-05, residential-plan-wall-bench)

Until now `findWalls` (`planpdf.mjs`) had been measured on one real sheet, the VA's care-home
prototype (`plan-pdf-real-sheet.md`). That is a commercial building, and it was judged by eye: recall
was never counted. The 2026-12-01 quality audit named this as the bet's first gap ("measured on one
commercial sheet, never on a residential permit set ... That is the bet's wedge; measure it first").
This is that measurement, and the fix it led to.

## The sheet

City of Escondido, Pre-Approved ADU program, **Plan 1**, sheet **A1-101 "Floor plan with covered front
porch"** (page 11 of the 38-page public plan set dated 10/08/2024, PDF from Bluebeam, 36 x 24 in at
1/4" = 1'-0"), read from <https://www.escondido.gov/DocumentCenter/View/7245/PAADU-Planset-1> on
2026-12-05 (sha256 `a72b9817…14bf4e`, in `planpdf-adu-bench.mjs`). A one-bedroom, 22 x 22 ft detached
ADU, drawn by an architect for permit: exterior walls as a grey stud fill with a hatched band and
finish lines, interior partitions as grey fills, a bath with a hatched sound wall, a bifold laundry, a
bypass bedroom closet, a water-heater closet and a coat closet by the front door. The sheet says the
plans "are public domain". The PDF (11.6 MB, and 11.5 MB with the one page split out) is not
committed: the bench fetches it or takes a local path.

Why this sheet: it is a real permit set a remodeler or ADU builder would be handed, it was reachable
from the session, and it is public domain. California cities publish dozens of these (Los Angeles,
LA County, Santa Ana, Escondido, Placer), so more sheets of the same kind are within reach.

## How it was measured

1. **The truth.** The plan's 12 walls traced by hand as centre lines (`TRUTH` in the bench, 140.2 ft):
   four exterior walls, the partition between kitchen/living and bath, closet and bed (doors 5 and
   6 in it), the bath-to-closet sound wall, the closet front, the laundry's side wall, the
   water-heater closet's two walls and the coat closet's two. A wall broken by a door is one wall, as a
   framer lays it out. Each line was placed on a 300 dpi render (`pdftoppm -r 300`), checked against
   the drawn faces to about 1 in. One was corrected after a first run put it 3 in off (the coat
   closet front, 858 to 860.9 in; its faces are at 858.9 and 862.9 in).
2. **The run.** `node planpdf-adu-bench.mjs <pdf>` reads page 11, sizes it by `planUnderlay` and runs
   `findWalls` with a box dragged round the plan (dimension strings left out, as a user would).
3. **The score** (`score` in the bench, tested by hand in `planpdf-twins.test.mjs`). A found wall lies
   on a traced one when it is within 2 degrees of parallel and both ends are within 3 in of the traced
   line. Per traced wall, the union of what lies on it is *covered* (recall); anything past that,
   a second copy of the same wall, is *doubled*; what lies on no traced wall is *false*.

This is one reader's trace of one sheet. It is a ground truth for this sheet, not a sample of plans.

## Results

**Scale.** Read right: 1/4" = 1'-0", from the printed note, with 39 of the sheet's 73 dimension strings
agreeing.

| | Before | After `mergeTwins` |
|---|---|---|
| Walls found | 49 | 30 |
| Centre line found | 409.6 ft | 241.1 ft |
| Traced walls covered (recall) | 99.3% (139.2 of 140.2 ft) | 99.6% (139.6 ft) |
| Doubled (second copies) | 159.5 ft | 0 ft |
| On no wall | 110.2 ft | 100.8 ft |

**Every real wall was found.** Recall was never the problem on this sheet: all 12 traced walls are
covered over 93% of their length or more (the laundry wall's last 3 in is the low one).

**Every exterior wall came in three times.** That was the problem. An exterior wall here is drawn with
four or more parallel lines (finish, sheathing, the stud's faces, the hatched band's edges), and
`pairDoubleLines` pairs them two by two, so one wall came back as two or three centre lines under an
inch apart. Loaded as a sketch, that is three copies of each wall: a stud count and a sheathing order
about three times the house. The new `mergeTwins` step folds a shorter wall into a longer parallel one
when both its ends are under 3 in (`TWIN_MAX`, and under the walls' thickness) from the longer's line
and at least half its length runs alongside: no two real walls stand that close (a 2x3 and its finish
is about 3-1/2 in). The longer wall keeps its line and is stretched over the shorter's ends.

**Why not merge up to a whole wall thickness.** That was the first try, and it is what took the false
length lowest (81.8 ft). On the VA sheet it also folded plumbing chases: a chase is two thin walls with a
gap, the pairing finds one centre across both and one on a thin wall about 4 in off, and those are two
walls a framer builds. Seven such merges on page 43 and nine on page 47, checked on 300 dpi crops of the
toilet-room chases. At 3 in, page 43 loses one wall (a true copy, 0.0 in apart; 145 to 144 walls, 1,876
to 1,865 ft) and page 47 none (147 walls).

**What is still found that is not a wall (100.8 ft),** largest first: a dimension line with its
extension line outside the right wall (22.7 ft, plus 5.2 ft where the closet wall's line runs on to
it); the laundry's bifold opening lines and a line along the top of the alcove 3 in inside the
exterior wall (17.1 ft); the leader from the kitchen's keynote tags (A05 to X27) down the cabinets
(14.8 ft); the bedroom closet's dashed shelf line (6.9 ft); the entry door's leaf (6.0 ft); the tub's
edges (5.6 ft); an outdoor symbol (B38) outside the plan (5.4 ft); the range (5.0 ft); the coat
closet's partition paired a second time 6 in off (3.7 ft, more than `TWIN_MAX`, so kept); the
washer/dryer divider (3.4 ft); a counter (2.6 ft); a bench (2.5 ft). These are the sketch's "correct
it" list. The box
could be dragged tighter than the dimension line, which removes the largest one.

**Openings.** One door was joined by the door-gap bridge. On this sheet doors 1, 3, 5, 6 and the
bypass closet come in as wall with no opening: the walls arrive whole, so there is no gap to bridge,
and the swing arcs sit beside the wall, not in a gap. Not done: reading an opening from a swing arc
that touches a whole wall.

## Repeat it

```
curl -L -o PAADU-Planset-1.pdf https://www.escondido.gov/DocumentCenter/View/7245/PAADU-Planset-1
node planpdf-adu-bench.mjs PAADU-Planset-1.pdf          # add --json for the found walls
node planpdf-real-bench.mjs prototype_res_small_house_model.pdf   # the VA sheet, before/after counts above
```

## Next

- ~~The openings above: a swing arc against a whole wall read as a door in it.~~ Done 2026-12-06, below.
- ~~The doors with no arc: a bifold (two short leaves at an angle) or a bypass pair (two leaves along the
  wall) on a whole wall.~~ Done 2026-12-06 for this sheet's three, below; a bifold drawn as folded
  leaves is still not read (this sheet has none, despite the earlier notes).
- A second residential sheet of another drafter's style (LA's standard plans, Santa Ana's), traced the
  same way, so the bench is not one architect's linework. Done 2026-12-06: San Diego County's Plan C,
  `plan-pdf-sdc-sheet.md` (that change leaves this sheet's counts as they were).
- The false finds: dimension and leader lines (thin, with arrowheads or ticks at their ends) are the
  largest share here.

## 2026-12-06: stepped walls (reland-21562)

`stepFaces` (a wall that changes thickness with one face flush, `plan-pdf-real-sheet.md`) was first run
on this sheet on 2026-12-06. Without its guards it cost recall (99.6% -> 99.4%) and added 14.2 ft of
false centre line. With the guards (both parts at least 24 in, spacings 0.5 to 4.5 in apart) this sheet
reads 30 walls, recall 99.6%, 103.5 ft on no wall (was 100.8 ft). The sheet has no flush step, so this
measures only the option's cost here, not what it finds.

## 2026-12-06: doors read from a swing arc on a whole wall (door-swing-arc-whole-wall)

**The gap.** On this sheet the walls are drawn whole through the doorways, with the door drawn on
top, so `bridgeDoorGaps` had no gap to bridge: the four swing doors came in as plain wall, and a
sketch loaded from them framed no header, kings or jacks there. A framer reads such a door off its
swing, and that is what `swingArcDoors` (`planpdf.mjs`) now does.

**How the arcs are drawn here.** Not as curves. Each swing arc is twelve straight 4.4 to 4.8 in
chords with no curve flag (door 5: from (1025.0, 282.4) to (989.0, 246.4), centre (989.0, 282.4),
radius 36.0 in), so the reader cannot rely on the PDF's Bezier flag. `swingArcs` chains short pieces
(up to 16 in, curve or straight) end to end while they bend the same way by under 30 degrees, and keeps
a chain whose points sit on one circle that it sweeps 40 to 110 degrees of. A whole circle (the sink,
the toilet, the range) sweeps too far; a leaf or jamb meeting the arc at a right angle ends the chain.

**The rule.** An arc of radius 18 to 48 in whose centre (the hinge) and one end (the latch) both lie
within the wall's band (half its thickness plus 3 in) and length, with the other end at least 60% of
the radius off the wall, is a door on that wall from hinge to latch. A door already bridged from a gap
is not counted twice; two leaves that meet are one opening.

**Scored.** The four swing doors were traced from their arcs' end points in the PDF and checked on a
150 dpi render (`DOORS` in the bench; `scoreDoors` matches an opening when both its ends are within
3 in of a traced door's):

| | Before | After |
|---|---|---|
| Swing doors placed (of 4) | 0 | 4 |
| Openings on no traced door | 1 | 1 |
| Walls, recall, false line | 30, 99.6%, 103.5 ft | unchanged |

Door 2 (the water-heater closet's outside door) is drawn swung only 45 degrees open, which is why the
sweep floor is 40, not 70. The one wrong opening is the old one: a 119 in "door" bridged on the false
wall the kitchen counter's edge makes. Not found, because they have no arc: the coat closet's bifold
(door 3), the laundry's bifold (4) and the bedroom closet's bypass pair (7).

**The VA sheet, judged by eye** (`planpdf-real-bench.mjs`): page 43 goes from 15 to 18 doors and page
47 from 10 to 12. All five new ones were looked at on 600 dpi crops (page 43 at grid (1276, 1291),
(1409, 1106), (1649, 1291); page 47's two are the same two exterior doors): three exterior doors with a
sidelight beside them and a pantry door, every one a real door. Walls unchanged on both pages.

Tests: `planpdf-swing.test.mjs` (made-up pages: curve and straight chords, either face and hand, a door
drawn 45 degrees open, circles, small, far and half-turn arcs left alone, an arc with its latch off the
wall, `swings: false`, a bridged door not doubled, a pair of doors as one opening, the takeoff gaining
the door's header, and the bench's door score).

## 2026-12-06: doors drawn part open, and the bypass closet (bifold-bypass-doors)

**What the three missing doors really are.** Read from the PDF's own line work and 400 dpi crops,
not from the earlier notes: door 3 (the coat closet) is one 30 in swing leaf drawn 20 degrees open,
a 1.4 in thin rectangle hinged at the lower jamb stub (grid (862.6, 430.4)) with a three-chord arc
from its end back to the upper stub at y 400.4. Door 4 (the laundry) is a pair of 30 in leaves drawn
the same way, hinged at x 922.2 and 982.2 and meeting at 952.2 on the 3.5 in filled band across the
alcove (y 224.1). Neither is a bifold: the earlier notes called them that. Door 7 (the bedroom closet)
is a true bypass pair: two 37.5 x 1.7 in rectangles, 1000.4 to 1037.9 and 1034.9 to 1072.4 along the
closet front, 1.7 in apart across and overlapping 3 in. Their outer edges are what paired into the
closet front's wall across the opening, which is why it came in whole.

**The rules.** `leafDoors`: a straight line 18 to 48 in long, one end inside a wall's band (the
hinge), the other off it and at least 8 degrees off the wall, is a door from the hinge to the latch
point (the hinge moved one leaf length along the wall) when short pieces on the leaf's circle meet it
at both ends: one at the latch whose other end is on the leaf's side of the wall (the coat closet's
jamb stub has an end line across the wall exactly at the latch, running the other way), and one at
the leaf's free end. It hangs the door the way `swingArcDoors` does, so a pair is one opening and a
door already read from its arc is not doubled. `bypassDoors`: two lines parallel to the wall inside
its band, ends matching within 0.5 in and 1 to 2.5 in apart, are a leaf; leaves in a row along the
wall, each staggered across by at least 3/4 of a leaf thickness and overlapping the last by 0.5 in up
to half a leaf, are one door over the run.

**The false door the overlap floor removes.** The first version let leaves butt (up to a 1 in gap)
and found a 125 in "bypass door" on the front exterior wall: its finish lines are broken at each
window into pieces that butt end to end, and the pieces 1.44 and 2.0 in apart pair into leaf-like
strips, staggered 1.16 in. Bypass leaves always overlap so the closet closes; requiring 0.5 in of
overlap removed it. The window sashes on this sheet are single lines 0.72 in apart with ends about
an inch off each other, so they never pair as leaves.

**Scored** (`DOORS` in the bench now has seven doors; doors 3, 4 and 7 traced from the coordinates
above):

| | Before | After |
|---|---|---|
| Doors placed (of 7) | 4 | 7 |
| Openings on no traced door | 1 | 1 |
| Walls, recall, false line | 30, 99.6%, 103.5 ft | unchanged |

The laundry pair sits on the filled band across the alcove, which `TRUTH` (judged 2026-12-05) counts
as a false wall although it is drawn the same way as the coat closet front, which `TRUTH` keeps. A
pair of doors hung there needs a header either way, so the door is traced; the wall is left as it was
judged, and re-judging it is open.

**The VA sheet** (`planpdf-real-bench.mjs`, the copy measured 2026-11-29, re-fetched 2026-12-06):
page 43, 146 walls and 18 doors, and page 47, 149 walls and 12 doors, before and after alike. So
nothing on that sheet reads as a part-open leaf or a bypass pair; it neither gains a door nor a false
one. Re-run after merging main (which had since added short returns): 25 and 21 doors on main and
with this change alike. The San Diego County ADU sheet (`planpdf-sdc-bench.mjs`, the second
drafter's sheet main added the same day) gives byte-identical bench output with and without it: its
bypass closets are drawn with a gap in the wall, which `bridgeDoorGaps` already reads.

Tests: `planpdf-leaf.test.mjs` (made-up pages: a leaf 10, 20 and 60 degrees open on either hand, with
curve or straight chords; a pair meeting; a leaf drawn as a rectangle; no arc, only half an arc, a
jamb line at the latch and a leaf under 8 degrees all left alone; a bypass pair and a three-leaf
closet, butted strips, window sashes, a lone leaf and leaves off the wall left alone; the
`bypass: false` and `swings: false` switches; the takeoff gaining the bypass door's header).
