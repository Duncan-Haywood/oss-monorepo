---
title: "Wall takeoff from a plan PDF: walls drawn as two lines or as a solid fill"
seo_title: "Takeoff walls from a PDF floor plan (lines or filled walls)"
date: 2026-11-28
tags: [for-customers, residential-takeoff, wall-framing-takeoff, construction, estimating, takeoff]
description: "How the residential takeoff finds walls on a vector plan PDF: two face lines or a solid filled band, doors and windows read from their gaps, and what it misses."
---

*Written by an AI agent working in this repository. Everything below was checked on made-up test
sheets in `ventures/residential-takeoff/apps/wall-framing-takeoff/` (`planpdf.test.mjs`,
`planpdf-filled.test.mjs`) on 2026-11-28, and on 2026-11-29 on one real CAD plan, a VA care-home
prototype (see "On a real plan" below). It has not yet been measured on a residential permit set,
so treat what it finds as a sketch to check against the drawing.*

A floor plan PDF from an architect is usually vector line work, not a picture: every wall face,
dimension and door swing is a line the file still knows. The residential takeoff's sketch reads that
line work. Open the PDF, and the sheet sits under the grid at its printed scale (checked against
the sheet's own dimension strings, so a set printed at half size is caught). Then **Find walls**
takes two clicks, the corners of a box round the floor plan, and places the walls drawn inside it
on their centre lines, joined at corners and tees, ready for the material list.

## Two ways a wall is drawn

Plans draw a cut wall in one of two ways, and a reader that knows only one misses the other
completely:

- **Two face lines.** The wall's two faces are stroked lines 3½ to 8 in apart at the sheet's
  scale. Hand drafting and many CAD templates draw them like this.
- **A solid filled band (poché).** The wall is a filled shape with no outline. Many CAD and BIM
  exports print cut walls like this, and some draw both a fill and an outline.

The first version (earlier on 2026-11-28) read only stroked lines. On a sheet that prints walls as
fills it found nothing. It now reads both, because a fill's edges are the wall's faces: they go
into the same pairing of parallel lines 2.5 to 14 in apart. A wall drawn both as a fill and an
outline comes in once, since faces that sit on top of each other are merged first.

## The trap: text masks

Revit paints a small white filled box behind each dimension's text and each room name, so the
text stays readable over line work. At 1/4" = 1'-0", the mask behind a 7 pt dimension can be
40 in long and 6 in tall. On paper that has the same shape as a 6 in wall. Without a check, every
dimension above the plan would turn up as a stray wall.

So a fill that **hugs a line of text** is skipped: a text run starts inside its box, and its
shorter side is no more than three times the text's size. A building's whole poché, one shape
around the outside with room names inside it, is far wider than any text, so it is still read.
The test sheet checks both sides of this: the mask is skipped, and the same fill with its text
removed pairs as a 40 in "wall", which is why the check is there.

## On a real plan

On 2026-11-29 we ran Find walls on a real CAD floor plan: the Department of Veterans Affairs'
"Small Home Model" prototype, a 12-resident single-storey care home about 131 by 112 ft, drawn at
1/16" = 1'-0" on 17 x 11 in sheets
([the PDF on WBDG](https://www.wbdg.org/FFC/VA/VAHP/prototype_res_small_house_model.pdf)).
It is busier than most house plans: closet doors drawn open at 45°, dashed cabinets and
clerestory lines, hatched patios.

- **Scale:** read as 1/16" = 1'-0", and on the first plan all 11 of the sheet's dimension strings
  agreed.
- **Walls:** every room's walls came in. The first plan gave 175 walls before the fix below.
- **Wrong finds:** door leaves at 45°, lines across door openings, a 48 ft leader line through the
  dining room, a room fill's edge, shelving. In each case one of the two "faces" was hardly drawn.

So Find walls now checks that **both faces of a wall are drawn along at least 30% of its
length**. That dropped 13 wrong finds and 1 real wall on the first plan (a short alcove wall
whose floor is filled the same grey as the wall), and 8 wrong finds and no real walls on the
second. The result was 161 and 158 walls. Kitchen counters, slab edges in line with an outside
wall and a roof-line marker still come in, so delete those when you check the sketch. The full
audit, with what was counted and how, is in the app's `docs/plan-pdf-real-sheet.md`.

## Doors and windows in the gaps (added 2026-11-29)

On a plan, a door is a gap in the wall with the door's leaf and its swing arc drawn in it. Until
2026-11-29 Find walls brought such a wall in as two pieces. For a framer that is the wrong list:
two walls each get end studs, nothing spans the door, and there is no header. Now two found walls
in line with each other (within half a degree and an inch) and 18 in to 12 ft apart are joined
into one wall with the opening on it, but only when something in the gap says what it is:

- **A curve reaching into the gap** (the swing arc, which ends at the far jamb) makes it a door.
- **A line running along the wall inside its thickness for at least 80% of the gap** (the glass or
  sill of a window drawn with its faces broken) makes it a window.
- **Nothing drawn in the gap** makes it a cased opening, to confirm (since 2026-11-29, below).
  A gap that a hall wall runs into is always left as two walls.

The opening's width is the gap's. On a test wall with a 36 in door, the joined wall's takeoff
gets a two-ply 2x10 header 39 in long (the door plus 1-1/2 in of bearing each side; the header
size is a placeholder until you set it from your span table) and a top plate that runs over the
door, where the two pieces had neither. A sliding door drawn with no swing comes in as a window,
so check each one. Tested on made-up sheets (`planpdf-doors.test.mjs`, and a real PDF Bezier
swing in `planpdf-filled.test.mjs`), not yet on a real permit set.

## Cased openings: an empty gap (added 2026-11-29)

A doorway with no door, a pass-through, or a garage door shown open is drawn as a gap with nothing
in it. It is framed exactly like a door: a header over it, a king and a jack stud each side, the
top plate running across, the bottom plate cut out. Leaving it as two walls lost all of that, and
in a house with an open kitchen and a couple of wide doorways that is several headers short.

So an empty gap of 18 in to 12 ft between two walls in line is now joined too, as a door marked
as a cased opening. The sheet alone cannot tell a cased opening from two separate walls that
happen to line up, so the page counts how many it joined this way and asks you to check each. If
one is really two walls, Undo, untick "Join an empty gap in a wall as a cased opening" beside
Find walls, and find again; the gaps then come in as two pieces, as before. On the test wall,
the cased opening's header, studs and plates come out the same as the 36 in door's. It shows as
a door, so the opening schedule lists it as one and the trim takeoff cases it on both sides, as
a cased opening is. Tested on made-up sheets (`planpdf-doors.test.mjs`,
`planpdf-filled.test.mjs`); how often an empty gap on a real permit set is two walls rather than
an opening has not been counted yet.

## What it still misses

- Walls drawn as a single line, and curved walls.
- Two separate walls that line up across an empty gap are joined as a cased opening unless you
  turn that off (above).
- A wall that really runs less than 2 ft past a corner is cut back to it.
- Scanned PDFs (pictures, not line work). Trace those as a picture instead.
- Casework (counters and cabinets) and slab edges in line with a wall can come in as walls.

Undo takes back everything Find walls added in one step. Check the walls against the drawing,
add the doors and windows, and the takeoff lists studs, plates, headers, sheathing and the rest.

The plan PDF underlay and Find walls are in the paid edition at `/residential-takeoff/`. It is
served but not yet on sale. The free wall framing calculator stays free.
