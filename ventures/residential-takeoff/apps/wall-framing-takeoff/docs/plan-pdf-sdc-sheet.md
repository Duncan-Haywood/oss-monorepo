# Find walls on a second drafter's sheet, wall by wall (2026-12-06, second-drafter-sheet)

The first residential bench (`plan-pdf-adu-sheet.md`, Escondido ADU Plan 1) measured one architect's
linework. Its "Next" asked for a second sheet in another drafter's style, traced the same way, so the
bench is not one office's habits. This is that sheet, what it found, and the fix it led to.

## The sheet

County of San Diego, Planning & Development Services, standard building plans: **"Detached Dwelling
Unit (Plan C - 1200 SF)"**, sheet **A1 "Floor Plan"** (page 4 of the 13-page set, form PDS 675), read
from <https://www.sandiegocounty.gov/content/dam/sdc/pds/bldg/adu_info/pds675_24x36.pdf> on 2026-12-06
(sha256 `2e57608c…7f5a20`, in `planpdf-sdc-bench.mjs`; 19 MB, not committed). The County's plans page
offers the set (and CAD files) free for anyone building a detached ADU or house in the unincorporated
county; its sheets carry a release-of-liability note, not a copyright notice.

How it differs from the Escondido sheet:

| | Escondido Plan 1 (A1-101) | San Diego County Plan C (A1) |
|---|---|---|
| Drawn in | Bluebeam (from an architect's CAD) | AutoCAD LT 2023, plotted by `pdfplot16.hdi` |
| Scale | 1/4" = 1'-0" | 3/8" = 1'-0" |
| Page | 36 x 24 in, upright | 36 x 24 in, turned 270 degrees |
| Exterior walls | grey stud fill, hatched band, finish lines (4+ parallel lines) | 2x6 as two face lines 6 in apart with a diagonal hatch |
| Partitions | grey fills | 2x4 two lines 4 in apart, cross-hatched; plumbing walls 2x6 |
| Furniture | little | beds, nightstands, desk, sofa, dining table and chairs, all drawn |
| Size | 1 bed, 22 x 22 ft, 12 walls | 2 bed, 2 bath, 34 x 35 ft, 17 walls |

The scale was read right from the printed note (3/8" = 1'-0"), and the page turn was applied.

## How it was measured

The same method as the Escondido bench, with one change in how the truth was placed:

1. **The truth.** 17 walls as centre lines (`TRUTH` in the bench, 237.9 ft): the four exterior walls,
   eleven partitions and the 4 ft pony wall at the kitchen bar, which a framer frames. A wall broken by
   a door is one wall. Which lines are walls was judged by eye on a 160 dpi render with a 10 in grid.
   Each centre line was then set midway between that wall's two face lines, read from the PDF's own
   coordinates (so to a hundredth of an inch, not to a click). The faces are exact here because
   the sheet draws each wall as exactly two lines. The pairing does the same thing, so the truth's
   positions are not independent of what is scored: the *choice* of which lines are walls is.
2. **The run.** `node planpdf-sdc-bench.mjs <pdf>` reads page 4, sizes it by `planUnderlay` and runs
   `findWalls` with a box round the plan, the dimension strings left out.
3. **The score.** `score` from `planpdf-adu-bench.mjs`, unchanged: within 2 degrees and 3 in of a traced
   line counts, per wall the union is *covered*, a second copy is *doubled*, the rest is *false*.

One reader's trace of one sheet: a ground truth for this sheet, not a sample of plans.

## Results

| | Before | After (returns) |
|---|---|---|
| Walls found | 37 | 37 |
| Centre line found | 330.1 ft | 340.3 ft |
| Traced walls covered (recall) | 94.8% (225.6 of 237.9 ft) | 99.1% (235.9 ft) |
| Doubled (second copies) | 0 ft | 0 ft |
| On no wall | 104.3 ft | 104.3 ft |
| Doors joined | 0 | 1 (the closet's bypass door) |

**Before: 16 of 17 walls found, and found once each.** The four exterior walls came in whole, at their
true centres, each once: two face lines, so no twins to merge. 15 walls were covered 85% or more. The
miss was **bedroom 1's closet front** (17% covered): a 24 in return off the exterior wall, an 8 ft
bypass door and a 26 in return at the hall end. The left return's centre line measured just under
24 in, and `findWalls` dropped every pair under 2 ft as a jamb or a text mask. With one side gone there
was no gap to bridge, so the 149 in wall came in as a 26 in stub, and the takeoff lost its header,
kings and jacks as well as the wall.

**The fix: a return.** A pair 1 to 2 ft long (`RETURN_MIN` = 12 in) is now kept only when all three of
these hold:
- one of its ends lands on a wall already found (it is carried there the way any end is);
- a found wall of the same thickness (within 1 in) lies in line with it, a door's width away
  (`GAP_MIN` to `GAP_MAX`, `facesAcrossGap`);
- the door-gap bridge then actually joins the two.

Any other short pair stays dropped. The walls are bridged among themselves first, so a short piece
that is not joined never stands in another opening's way. That ordering matters: the first version
broke Escondido's one joined door, because a short piece sat in that gap. A first try that only
lowered the 2 ft cut to 20 in fixed the closet too, but it also joined a kitchen counter across the
room as a 154 in "wall" with a door (13.3 ft more false line). The thickness test is what stops the
counter. Tested on made-up pages in `planpdf-returns.test.mjs` (the closet front comes in as one
wall with a 100 in door; a short piece with no wall in line, one that touches no wall, and a 12 in
counter end are all still dropped). The first test fails on the code before this change.

**The other two benches, re-run with the change:**

- **Escondido Plan 1:** unchanged (30 walls, recall 99.6%, 103.5 ft on no wall, 1 door).
- **VA Small Home prototype** (`planpdf-real-bench.mjs`): wall counts unchanged (146 and 149). Page 43
  joins 22 doors (was 15) and page 47 joins 19 (was 10). Each of the 16 new openings was checked by eye
  on a 300 dpi crop, and all are real: the resident rooms' 4 ft doors off the corridors and sitting
  alcoves, where a short stub between two doors or beside a toilet room used to be dropped, and the
  pantry door. Without the change each of those came in as two walls with no door: no header, and
  two extra end studs.

**What is still found that is not a wall (104.3 ft),** largest first. Nearly all of it is
furniture and casework, which this drafter draws and Escondido's mostly did not:

| What | Length |
|---|---|
| The living room's sectional sofa | 20.3 ft |
| Kitchen casework (the refrigerator run's edge, the bar top, the sink counter, the sink) | 19.6 ft |
| Beds and nightstands in both bedrooms | 18.8 ft |
| The 18'-0" dimension line, paired with the console table beside it | 14.4 ft |
| Bedroom 2's sliding closet doors, bedroom 1's closet shelf | 13.0 ft |
| The dining table and chairs | 11.2 ft |
| Bedroom 2's desk | 7.0 ft |

Every one of these is a pair of parallel lines 3 to 14 in apart, which is what a wall is to the pairing.
Two things set them apart on this sheet. The furniture prints in grey and the walls in black. And the
real walls are all exactly 4 or 6 in thick, while 10 of the 20 false finds are 8.4 to 14 in. Neither
is read yet: the PDF reader keeps no stroke colour, and the thickness test would need care on sheets
whose exterior walls are drawn 8 to 12 in with finishes.

**With the swing-arc doors merged (PR #21828, same day).** The two changes don't overlap, and their
door counts add up. This sheet joins 3 doors (the closet's, plus 2 read from swing arcs on whole
walls). Escondido joins 5, VA page 43 joins 25 and page 47 joins 21. Walls, recall and false length
are as in the table above.

## Grey line work left out (2026-12-06, furniture-casework-grey)

The PDF reader (`geometry.mjs`, shared with the free PDF Plan Takeoff) now keeps each painted
segment's lightness, 0 for black to 255 for white: the stroke or fill colour (`G g RG rg K k`, and
`SC sc SCN scn` after a device grey, RGB or CMYK `CS`), laid over white paper at the opacity the
graphics state sets (`gs` with `/CA` or `/ca`). A colour space the reader can't name, a pattern or a
spot colour reads as black, so nothing is left out on a guess.

This sheet does not print its furniture in a grey colour. Every line on page 4 is drawn in black;
the furniture layers are plotted at **40% and 30% opacity** (`/GS1 gs` with `/CA 0.4`, `/GS2` with
`/CA 0.298`), which AutoCAD writes for a layer's transparency setting. Read that way, the box round the
floor plan holds 1,124 ft of stroke at full ink, 374 ft at lightness 153 (40%) and 333 ft at 179 (30%),
plus 517 ft of black fill edges (the wall hatching).

`findWalls` now leaves out of the pairing any stroke more than 64 lighter (`FAINT_STEP`) than the
sheet's line ink, where the ink is the darkest lightness that, with all darker strokes, carries 30% of
the stroked length in the box (`faintAbove`). Fills are left alone, because many drafters print a wall's
poché grey on purpose. The left-out strokes still count as something drawn in a door gap. A sheet drawn
all in one grey or one colour loses nothing, because then the ink is that grey.
`findWalls(..., { faint: false })` turns it off for an A/B run.

| Sheet | Walls | Centre line | On no wall | Recall | Doors joined |
|---|---|---|---|---|---|
| San Diego County Plan C, before | 37 | 340.3 ft | 104.3 ft | 99.1% | 3 |
| San Diego County Plan C, after | **22** | 259.4 ft | **23.4 ft** | 99.1% | 3 |
| Escondido Plan 1 | 30, unchanged | 243.8 ft | 103.5 ft | 99.6% | 5 |
| VA prototype p. 43 (`--compare faint`) | 146 to 145 | 2,009 to 1,891 ft | not traced | not traced | 25, unchanged |
| VA prototype p. 47 | 149 to 148 | 1,875 to 1,835 ft | not traced | not traced | 21 to 23 |

On this sheet the sofa, beds, nightstands, dining set, desk and kitchen casework are gone and every
traced wall is still found, each in one piece. The 23.4 ft left is the 18'-0" dimension line paired
with its neighbour and the closet doors and shelf, which are drawn at full ink.

Escondido draws nothing screened back, so nothing changes there.

The VA sheet draws a few strokes at lightness 141. On page 43 the largest change is an 82 ft "wall"
along the bottom edge of the paved entry court, where the slab's grey edge paired with the last paving
stripe. It is gone, and checked by eye on a 300 dpi crop it was not a wall. Two walls that each came in
twice, once off a grey line between their faces, now come in once (the north range at y 631 and 637,
and the vestibule's south wall). One new 50 in piece shows up across the vestibule's outer door
opening, on top of the wall already found there: a false find of about 4 ft. Page 47's two extra doors
were checked by eye on a 300 dpi crop. One is real: the swing door in the north range at grid (1021, 630),
joined now that the wall it sits on comes in once rather than twice. The other is the vestibule door
counted a second time, on that false 4 ft piece.

Tests: `planpdf-faint.test.mjs` (a made-up sheet with black walls and grey furniture in two forms: a
grey stroke colour, and black at `/CA 0.4`. Four walls are found and six lines left out. The same
furniture in black, or with `faint: false`, pairs as seven walls, and a sheet drawn all in grey loses
nothing. Plus `faintAbove` cases.) In `ventures/pdf-plan-takeoff/engine.test.mjs`: lightness from each
colour operator, `gs` opacity, `q`/`Q`, unknown spaces and patterns read as black, and a form taking
the colour it was placed with.

## Repeat it

```
curl -L -o pds675_24x36.pdf https://www.sandiegocounty.gov/content/dam/sdc/pds/bldg/adu_info/pds675_24x36.pdf
node planpdf-sdc-bench.mjs pds675_24x36.pdf        # add --json for the found walls
node planpdf-adu-bench.mjs PAADU-Planset-1.pdf     # Escondido, unchanged
node planpdf-real-bench.mjs prototype_res_small_house_model.pdf   # VA, door counts above
node planpdf-real-bench.mjs --compare faint prototype_res_small_house_model.pdf   # VA, grey filter on vs off
```

## Next

- Furniture and casework drawn at full ink (the closet doors and shelf here, the casework on the VA
  sheet): weigh the sheet's common wall thicknesses. The grey-stroke half is done (above).
- The VA vestibule's door sill (two lines across the opening) pairs as a 4 ft wall and takes a copy of
  the door: a piece lying wholly inside an already found wall's band could be dropped.
- The County publishes seven more plans in the same set (A to H). They are the same drafter, so
  they add plan variety, not drafting variety; a third office's sheet is still worth more.
