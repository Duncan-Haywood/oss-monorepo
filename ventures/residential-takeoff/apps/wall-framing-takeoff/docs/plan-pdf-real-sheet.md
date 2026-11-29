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
- Slab edges carried on from an exterior wall: stop a merged face run where the other face ends.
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
