# Find walls on a real plan PDF (2026-11-29, find-walls-real-sheet)

Up to now `findWalls` (`planpdf.mjs`) had only been run on made-up test sheets. This is the first
measurement on a real vector plan, and the change it led to.

## The sheet

"Prototype: Residential: Small Home Model", Department of Veterans Affairs, Office of Construction
and Facilities Management, November 2016 (PDF from InDesign, 50 pages), read from
<https://www.wbdg.org/FFC/VA/VAHP/prototype_res_small_house_model.pdf> on 2026-11-29 (sha256
`44c25f44…64ce3`, in `planpdf-real-bench.mjs`). Pages 43 and 47 are two floor plans of a
12-resident single-storey care home (about 131 x 112 ft), exported from CAD to 17 x 11 in sheets at
1/16" = 1'-0". Walls are drawn as two face lines over grey and coloured room fills. Door leaves are
drawn at 45° with their swing arcs, the clerestory boundary and upper cabinets as dashed lines,
and the patio and entry slabs as hatching. It is a commercial building, not a house, and so a
harder test than a typical residential set: denser casework, more doors, and slab edges that line
up with exterior walls. The PDF is not committed: it is the VA's publication, served by WBDG, and
whether a federal contractor's drawing is public domain was not checked. The bench fetches it or
takes a local path.

Why this sheet: public permit sets were not reachable from the session (fema.gov and
law.justia.com 403; nrel.gov, cga.ct.gov and several state sites gave no answer). WBDG answered,
and this was the only real vector floor plan found there in the time.

## How it was measured

1. `node planpdf-real-bench.mjs <pdf>` reads each page, sizes it by `underlayScale` and runs
   `findWalls` with a box dragged round the building (`SHEETS` in the bench).
2. Each run's centre lines were drawn over a 300 dpi render of the page (`pdftoppm -r 300`, then an
   SVG overlay screenshotted in Chromium) and judged by eye. The finds the change dropped were
   cropped at 600 dpi and checked one by one.

This is one reader's visual audit, not a hand-labelled ground truth. **Recall was not counted
wall by wall.** The "missed" list below is what a pass over the overlays turned up, so it is a
lower bound.

## Results

**Scale.** Page 43: 1/16" = 1'-0", confirmed by all 11 of the sheet's dimension strings. Page 47:
the same scale from the note, with no confirmation from the dimension strings. Both are right (the
dimension chains add up on the overlay).

**Before the change** (pairs as found by `pairDoubleLines`, joined): page 43, 175 walls (2,094 ft
of centre line); page 47, 166 walls (2,032 ft).

The false finds were these:

| Kind | Page 43 | Page 47 | Cause |
|---|---|---|---|
| Closet and linen door leaves at 45° (2 to 2.8 ft) | 6 | 4 | a leaf edge paired with a swing arc that the PDF draws as straight pieces, so the curve test does not skip it |
| Lines across door openings (thresholds) | 3 | 0 | a threshold line paired with a nearby face |
| Garage shelving | 2 | 0 | one dropped by the change, one still found |
| A 48 ft leader line through the dining room | 1 | 1 | the leader paired with room-fill edges and dashes |
| Dining room fill edge and dashed clerestory boundary | 1 | 1 | dashes 15 in apart or less merge into one run |
| Vestibule door jamb | 1 | 1 | |
| A switch symbol paired with the Den's wall face | 0 | 1 | (and that face was then used up, so the Den's top wall was missed) |
| Kitchen counters and upper cabinets (dashed) | about 7 | about 7 | still found after the change, see below |
| Patio and entry slab edges carried on from exterior walls | 3 | 3 | still found after the change |
| A linen-closet door leaf drawn level | 1 | 0 | still found after the change |
| Roof-line marker bar | 1 | 1 | still found after the change |

Real walls missed before the change (on both pages): short returns and jambs under 2 ft (dropped
by design); the Den's top wall on page 47 (above); walls broken at doors come in as pieces, as
documented. No whole room's walls were missing.

## The change: drop pairs whose faces are mostly not drawn

`faceCover` (in `planpdf.mjs`) measures, for each paired centre line, how much of its length each
side's face is actually drawn along. It counts the box's lines that run parallel within a degree and
sit 1 to 7.75 in to that side (half the pairing's 2.5 to 14 in, with some slack), and takes the
smaller side. A real wall's faces run nearly its whole length; a tee or a window jamb breaks them for
a few inches. `findWalls` now drops a pair under 30%, and returns how many in `thin`.

The finds it dropped, checked one by one at 600 dpi: page 43, 6 door leaves, 3 threshold lines, 1 shelf, the leader, the fill edge, the jamb and 1 real wall; page 47, 4 door leaves, the leader, the fill edge, the jamb and the switch-symbol pair. (The bench's `thin` count is one higher on each page, 15 and 9, because on each page one dropped pair lay along a wall that stayed, so the overlay shows no change there.)

| | Page 43 | Page 47 |
|---|---|---|
| Walls before → after | 175 → 161 | 166 → 158 |
| Dropped that were not walls | 13 | 8 |
| Dropped that were real walls | 1 | 0 |

The one real wall lost is the 5.7 ft back wall of the cart alcove on page 43. The alcove floor is
filled in the same grey as the wall, and the face on that side is drawn along only 30% of the
wall, so the sheet itself barely shows it. The threshold (30%) was chosen on page 43 and then
checked on page 47, which is a variant of the same building, so page 47 is not a truly independent
test.

Still wrong after the change: kitchen counters and dashed upper cabinets (their faces are drawn,
just not as walls), patio and entry slab edges collinear with an exterior wall (the face merge
joins them across gaps up to 15 in), the level linen-closet door leaf on page 43, the roof-line
marker, and garage shelving on page 43. The sketch is still a draft to check against the drawing.

## Next

- ~~Run `faceCover` on the candidate pairs inside the pairing, before the greedy pick, so that a bad
  pair (the switch symbol on page 47) cannot use up a real wall's face.~~ Done 2026-11-29
  (pairing-face-check, below).
- ~~Slab edges carried on from an exterior wall: stop a merged face run where the other face ends.~~
  Done on made-up sheets 2026-11-30 (slab-edge-face-stop, below); re-benched on this sheet and judged
  by eye 2026-12-06 (slab-edge-real-rebench, below).
- A residential permit set, ideally a CC-licensed or public-domain house, when one is reachable, to
  count recall wall by wall against a hand-traced ground truth.

Tests: `planpdf-facecover.test.mjs` (made-up faces: full, a tee break, a quarter-drawn dashed side,
a 1.8 in door leaf, one-sided lines, lines past the ends, a 45° wall). The existing
`planpdf.test.mjs`, `planpdf-filled.test.mjs` and `pdf-takeoff-walls.test.mjs` pass unchanged.

## Follow-up, 2026-11-29: the face check inside the pairing

`pairDoubleLines` (`dxf.mjs`) takes pairs greedily, most overlap first, each face line used once.
It now takes an optional `accept` test on each centre line before the pair is taken; a pair turned
down leaves both lines free for the next candidate. `findWalls` passes `faceCover >= 30%` as that
test, so the switch-symbol pair on page 47 can no longer use up the Den wall's face. The DXF import
passes no test and pairs exactly as before (asserted in `planpdf-pairing.test.mjs`).

`planpdf-pairing.test.mjs` reproduces the page 47 case on a made-up page: a 20 ft wall whose inner
face stops 40 in short and a dashed run (6.1 in dashes every 21 in, merged into one 216 in run) 6 in
outside the outer face. The dashed run overlaps the outer face further, so it was paired first; on
the old code the wall was missed, now it is found on its true centre line and `thin` is 1.

**Not measured on the real sheet.** wbdg.org answered 403 through the session's proxy on
2026-11-29, so `planpdf-real-bench.mjs` was not re-run and the page 43 and 47 counts above are the
pre-change figures. Expect page 47 to gain the Den's top wall; any other change in the counts is
unknown until the bench is run. `thin` now counts pairs turned down (2 ft or longer), and one face
line can be turned down with more than one partner, so it may read higher than before for the same
sheet.

## Re-bench, 2026-11-29 (real-sheet-rebench): the pairing check measured, and doors read as windows

wbdg.org answered again (through a redirect to its S3 bucket; the file's sha256 matches the copy
above), so the bench was run at each change since the first measurement: the face check
(`d9316287a^`), the face check inside the pairing (`d9316287a`), the door-gap bridge (`37a5d2587`) and
cased openings (`eae8e1549`). Each run's walls and openings were drawn over a 200 dpi render of the
page and checked by eye, as before.

| Change | Page 43 walls | Page 47 walls |
|---|---|---|
| Face check (the first measurement's end state) | 161 | 158 |
| Face check inside the pairing | 161 (the same walls) | 159 |
| Door-gap bridge | 148 | 149 |
| Cased openings | 148 | 149 |

**The pairing check** added one wall on page 47, (1161, 1278) to (1289, 1278) in grid inches, 10.7 ft:
the Den's top wall, as predicted. Page 43's walls are identical before and after.

**The door-gap bridge** joined 13 openings on page 43 and 10 on page 47, but read them as **2 doors
and 11 windows, and 0 doors and 10 windows**. Cased openings joined none (no gap on either page was
empty). The sheet draws no windows at all, and every "window" is a door: a resident room's door, a
linen closet's pair, the vestibule's two doors, the laundry, the soiled utility room, the den. The cause, read off
the drawn pieces in each gap:

- the swing arc is drawn as ten straight 7.5 in chords, not a curve, so the arc test does not see it;
- the two rooms' fills meet on the wall's centre line, so a fill edge runs right across the doorway,
  inside the band and over 80% of the gap, which is exactly what the window test takes for glass;
- the door leaf is drawn: one or two straight lines, a door's width long (48.2 in in a 48 in gap; 48.2
  in in a 56 in gap that runs on 8 in past the door to a jamb stub), standing off the wall at 90° from
  a point in the opening.

On the takeoff, a 36 in door read as a window gains a 36 in sill, four 31.5 in cripples and 36 in of
bottom plate run across the doorway (measured with `takeoff` on a 33 ft wall), and the opening
schedule lists a window that is not there.

**The change:** `bridgeDoorGaps` now looks for a leaf before the window test: a straight line with
one end in the opening's band (2 in of slack past each end of the gap) and the other out of it, at
30° or more to the wall, 0.4 to 1.2 times the gap long (`LEAF_MIN`, `LEAF_MAX`; 0.4 so each leaf of a
pair of doors counts). A jamb line stays inside the band and so is never a leaf.

**After the change:** page 43, 13 doors, 0 windows: 12 are real doors, and the 13th is between the
laundry's wall and the roof-line marker's bar, which is itself a false wall (listed above as still
found; it was joined as a door before this change too). Page 47, 10 doors, all real. `planpdf-real-bench.mjs`
now prints the openings by kind.

**Not counted:** how many of the sheet's doors were joined. Most of its doors are not, because they
sit at the end of a wall beside a corner, with no wall in line beyond them to join to; those come in
as walls with a gap, as before. No real window has been through the bridge, so the window test's
precision on a real sheet is still unknown; the made-up glazing tests still pass.

Tests: `planpdf-doors.test.mjs` (a doorway drawn as this sheet draws it, chord arc and fill edge on
the centre line, is a door; the leaf alone from either jamb, either way, and at an angle; a leaf in a
gap that runs past the door to a stub; glass with a short, level or too-long line beside it is still
a window).

## Follow-up, 2026-11-30 (slab-edge-face-stop): a face stopped where the other face ends

The slab edges in the first table ("patio and entry slab edges carried on from exterior walls", 3 per
page) come from the face merge: `pairDoubleLines` first joins the runs on one line across gaps up to
15 in, so a slab edge drawn in line with an exterior wall's outer face becomes part of that face. The
pair's centre line averages the two faces' ends, so the wall ran on past the building's corner by half
the slab edge's length (a 120 in edge: 57 in), more than `joinEnds` cuts back (24 in).

**The change:** `pairDoubleLines` takes `capOverhang`. When one face runs on past the other's end by
more than the pair's spacing plus an inch, it is stopped one spacing past that end, at each end and on
either face. A mitred corner's outer face overhangs the inner by exactly the spacing, so mitred and butt
corners come out as before, and the averaged end lands on the corner's centre. `findWalls` sets it; the
DXF import does not, and pairs as before. The face check (`accept`) is still asked about the whole,
uncapped pair: a first version asked it about the capped centre line, and on
`planpdf-pairing.test.mjs`'s page that shortened the dashed pair just enough (29% to 31% drawn) to be
taken, so the cap would have changed which pairs are found as well as where they end.

**Measured:** made-up sheets only (`planpdf-slab.test.mjs`): a 20 x 15 ft building with 6 in walls
and a 10 x 5 ft patio whose edge touches, or sits 8 in off, the bottom right corner gives the same four
corner-to-corner walls as the building alone; both new findWalls tests fail with the cap off. The VA
sheet was not re-benched: wbdg.org answered 403 through the session's proxy on 2026-11-30. Whether the
3 slab finds per page go away, and whether any real wall is shortened, is unknown until
`node planpdf-real-bench.mjs` is run again. `planpdf-pairing.test.mjs`'s wall, whose outer face runs
40 in past the inner face's end, now starts 6 in past the inner face rather than 20 in.

**Still open** (closed 2026-12-04, below): a wall that changes thickness with one face flush (one long face, two shorter faces at
different spacings) pairs the long face once, so the thinner part is still missed; the stopped-off
remainder of the face is not offered to the pairing again, because on `planpdf-pairing.test.mjs`'s page
that remainder paired with the dashed run and passed the face check.

## Follow-up, 2026-12-04 (planpdf-thickness-step): a wall that changes thickness with one face flush

A 2x6 plumbing wall run on as a 2x4, or an exterior wall furred out for part of its length, is drawn as
one long face and two shorter faces at two spacings on the same side. The pairing used each face once, so
the long face went to one part (the cap stopped it there) and the other part was missed.

**The change:** `pairDoubleLines` takes `stepFaces` (with `capOverhang`; `findWalls` sets both, the DXF
import neither). A face already paired may pair again when the new partner is on **the same side** as its
first one and the new pair, once capped, overlaps what the face has used by no more than the two spacings
plus an inch (the caps leave each pair its spacing past the step). A partner on the other side is never
taken, since a face has a wall on one side only: that is what kept the stopped-off remainder out of the
pairing before (the dashed run in `planpdf-pairing.test.mjs`), and that test still passes unchanged. Where
one face holds two pairs, both centre lines end at the step, halfway between the partners' facing ends,
so the length is counted once. Each wall found now carries its own pair's thickness rather than the mean
(it sets how far `joinEnds` reaches).

**Measured:** made-up sheets only (`planpdf-step.test.mjs`): a 20 ft wall 6.5 in thick for 10 ft and 4.5 in
for the rest gives two walls, 120 in each, on their own centre lines, meeting at the step (240 in in all;
before, one 123.25 in wall); the same with faces drawn either way; a building with one stepped wall joins
every corner; a line outside the face along the remainder is not taken; two full-length lines on the same
side are not both taken. On 500 seeded plans with one wall thickness (and 2,000 in a scratch run) the
pairing's output is identical with and without `stepFaces`. The real sheets were not re-run: wbdg.org
answered 403 through the session's proxy on 2026-12-04. Neither VA plan is known to have a flush step,
so the counts there are expected to hold; that is unchecked.

**Re-landed 2026-12-06 (reland-21562), with three guards from the first residential sheet.** The change
waited two days unmerged, and meanwhile `planpdf-adu-bench.mjs` (Escondido ADU Plan 1, scored wall by
wall, `plan-pdf-adu-sheet.md`) landed. On that sheet the option as written made things worse: 30 -> 34
walls, recall 99.6% -> 99.4%, and centre line on no wall 100.8 -> 115.0 ft. The extra pairs were short
stretches (door jambs, hatch lines; a 12 in span passes the overlap test trivially), partners at the
same spacing as the first, and jumps from a 3 in to a 12 in "wall" across layered finish lines. A second
pair on a face is now taken only when (1) each part runs at least `stepMin` (24 in) past the other and
(2) the two spacings differ by 0.5 to 4.5 in (furring up to 2x4 -> 2x8). Re-measured: 30 walls, recall
99.6% (139.6 of 140.2 ft), 103.5 ft on no wall. The 2.7 ft left over comes from two second pairs on the
rear exterior wall, where the finish lines sit 8 to 11 in off the outer face along different stretches
and look like a 2x4 -> 2x6 step. Telling those apart needs the short jog line a real step draws; not done.
The made-up stepped-wall tests pass unchanged, and three new ones cover the guards.

**Still open:** a step with **neither** face flush (both faces jog) is two walls drawn apart and was found
before; a step whose two partner faces overlap along the wall (a counter edge inside a thin wall's face)
is decided by the greedy order, most overlap first.


## Re-bench, 2026-12-06 (slab-edge-real-rebench): the slab-edge cap judged on this sheet

The cap from 2026-11-30 (`capOverhang`) had only been measured on made-up sheets: wbdg.org refused
that session, and the 2026-12-05 counts (145 and 147 walls) were never looked at. This run fetched the
same copy (sha256 matches `SHA256` in the bench) and compared `findWalls` with the cap on and off on
both pages. `findWalls` now takes `capOverhang: false` for exactly this, and the bench prints the
difference: `node planpdf-real-bench.mjs --compare cap <pdf>` (`--compare swings` and
`--compare cased` work the same way for the other two switches).

| Page | Cap off | Cap on (main) | Walls only one side finds |
|---|---|---|---|
| 43 (with garage) | 145 walls, 2,016 ft | 146 walls, 1,968 ft | 32 off, 33 on |
| 47 (no garage) | 149 walls, 2,009 ft | 149 walls, 1,824 ft | 21 off, 21 on |

Most of the walls "only one side finds" are the same wall with one end moved. The cap mostly cuts
line, not walls: 48 ft and 185 ft less centre line. Each find that changed by more than 2 ft was drawn
over a 300 dpi render (`pdftoppm -r 300`, cap-off walls in red under cap-on walls in blue) and the
ones that looked doubtful were cropped from the raw render with no overlay and judged by eye.

**What the cap took away, and whether it should have:**

| What | Page 43 | Page 47 | Right to drop? |
|---|---|---|---|
| Patio slab edges carried on from the top and left exterior walls (the "3 slab finds per page" in the first table) | -209 in, -212 in, and the patio's inner edge stub | -206 in, -209 in | yes: slab, not wall |
| Entry slab edge carried on along the bottom exterior wall past the building's corner | (line kept, see below) | -479 in | yes |
| A "wall" paired from the building's outer face and the entry slab's edge line just below it (staff lounge to soiled) | no | -444 in (506 to 62 in) | yes: the real wall above is found on its own |
| Fill edges over the open dining room, top and bottom (no wall drawn; the counters stop the face) | -162 in, -156 in | the same, about -150 in each | yes |
| Foyer's top edge, open to the corridor (only the fill edge is drawn from about x 1,380 in) | -164 in | -164 in | yes |
| Receiving's right side, a single thin line with no second face (the delivery side) | no | -194 in | yes: not drawn as a wall |
| The garden's thin double band along the entry (a thin double line drawn across the garden's edge) | -70 in | no | **no**: this is a drawn element and the cap cut it short |
| Ends moved 2 to 36 in where a joint re-snapped (TLTs, kitchen, pantry, Resident 12) | about 15 walls | about 8 walls | mostly neutral |

On page 43 the bottom exterior wall comes out as two walls meeting at x 1,304 in (where the entry slab
starts) instead of one from x 920 in, and the garage's right wall as two walls meeting at y 1,449 in;
the wall count goes up by one for that reason.

**Verdict:** the cap does what it was built for on a real sheet. Every slab-edge find in the first
table is gone, and the other line it removes is, with one exception, fill edges and single lines that
were never walls. The one real loss is 70 in off the garden's thin band on page 43. Net, about 42 ft (page 43)
and 185 ft (page 47) of false centre line are gone for under 6 ft of real line lost.

**Not judged:** the 62 in that is left of the staff-lounge pairing on page 47 is a window's sill line
paired with the slab edge, a false find the cap does not reach; the left 100 in or so of the foyer's
top edge on page 43 (about x 1,280 to 1,380 in) was not cropped. This is one reader's visual audit, as
before, not a hand-labelled ground truth, and recall is still not counted wall by wall on this sheet
(the ADU sheet in `plan-pdf-adu-sheet.md` is where that count lives).
