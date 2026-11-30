---
title: "The barn's knee gussets were too small, and the search now shapes the barn"
seo_title: "The barn's knee gussets were too small"
date: 2026-10-30
tags: [shed-designer, structure, gambrel, search, framing]
description: "APA's published capacities put the shed designer's barn knee gussets at 334%. They now reach into the corner, and the search varies the barn's shape and loft."
---

The [shed designer](https://duncan-haywood.github.io/oss-monorepo/shed-designer/)'s gambrel (barn) roof is framed as site-built trusses. Each truss has four chords, joined at the two knees and the peak by 15/32" plywood gussets on both faces. Until today the tool checked the gussets' nails but not the plywood. The handoff note from the lane that built the barn said so, and asked for the plywood check to cite APA's *Panel Design Specification* before it was added.

**The values.** APA's Panel Design Specification (ANSI/APA D510-2020, Table 9) gives capacities for Rated Sheathing 32/16, the span rating 15/32" sheathing carries:

- tension, 1,250 lb per foot of width across the strength axis;
- compression, 3,100;
- shear through the thickness, 62 lb per inch.

These are the 3-ply values, the lowest. PDS Section 4.8 says to assume the lowest construction available for a span rating, and 3-, 4- and 5-ply are all sold as 32/16. They are also the values across the strength axis, the weaker direction, because a knee gusset is loaded at an angle to the grain. PDS Section 4.5.5 reduces bending and tension for strips under 24" wide, to half under 8".

**The method, and whose it is.** PDS gives no value for bending a panel in its own plane, edgewise. So the tool checks the knee moment the way a beam is checked: as the stress at the edge of the gusset's section across the mitre, against PDS's tension and compression capacities used as stresses. That use of PDS's numbers is this tool's choice, not APA's, and the check says so where it shows its working.

**What it found.** The model drew each knee gusset the same depth as the chords. Across the mitre, that is a strip of 15/32" plywood 3-5/8" deep, carrying the whole knee moment between two cut chords. On the 10x10 barn preset it checked at **334%**, and at 60 psf of snow at 717%. The nails had passed, at 71%, because the nail group spreads 10" along each chord. The panel section was the weak link.

**The fix** is what barn builders do anyway: make the gusset bigger than the chords. The tool now lets each knee gusset reach into the inside corner. It uses the shortest reach that brings the section across the mitre to 85% or less, the same margin the tool leaves on the heel nailing, up to the 24" depth PDS 4.4.5 allows without a buckling check. On the preset that is 3-1/4" past the chords' inside edges, and the plywood is at 79%. At 60 psf the reach is 5-3/4" and the plywood is at 82%. The truss detail sheet draws the bigger gusset and says why. The extra plywood comes out of offcuts, so the preset's price did not change. The peak gussets carry only the thrust and a little shear, at 13%.

**The search shapes the barn now too.** It used to take the barn's shape as given. It now tries:

- the lower slope: 18, 20, 22 and 24 on 12;
- where the bend sits: a fifth, a quarter or a third of the width in;
- a loft over none, half or all of the length;

all under the 13 ft peak limit. On any other roof style these knobs are pinned, so no gable is built twice for them.

There is also an opt-in objective, **usable storage**. It counts the room, the roof space where it is open to the room, and the space over a deck. Space over bare ties counts nothing until it is decked. On the 10x10 barn preset, a loft over the whole length instead of none costs $242 more and adds 283 cu ft of storage you can load today.

In a 400-design barn search with the gallery's settings:

- **most volume per dollar:** an 8x12 with no loft, $2,823.87 for 812 cu ft, of which 596 is usable without decking;
- **most usable storage per dollar:** an 8x10 with a full loft, $3,098.62, all 667 cu ft of it usable.

Which one a person wants depends on whether they will deck the ties themselves. The gallery and the search's defaults belong to another lane, which can now pick this objective.

## How the barn, the saltbox and the lean-to got into the search

This section gathers five shorter notes from 2026-10-30 on the shapes the search tries and what the barn needed around it. Prices are the tool's dated listings, before tax, as they were that day.

**Drawing a barn roof: five places that assumed a gable.** Putting the gambrel on the page meant finding everything downstream that drew a roof as two straight slopes. (1) The plan set now has a gambrel section (chords, tie, gussets, loft floor, the knee's height and run, a pitch mark per slope), a roof plan with the knee lines and a truss detail with every cut: the level foot (31 deg off square at 20/12), the knee mitre (16 deg on both chords) and the peak's plumb cut. (2) The gable-wall framing sheet drew a gable line over the studs; a test that checks each stud top against the line over it caught it once it read the line as a polyline. (3) The HOA packet's elevations drew a pentagon and a fascia the barn does not have; they now follow both slopes and say "6/12 roof pitch above the bend, 20/12 below it". (4) Lap siding courses were cut straight to the peak, leaving stripes of bare sheathing under the steep lower slope; each piece now bends at the roof line and the knees. (5) The end-view editor draws the knees, and dragging the peak sets the upper slope. The 10x10 barn starting design (2x4 trusses at 24", a half loft, the door in the gable, primed lap) came to $3,711; under 30 psf of snow its worst check was the loft joist at 88%, and its chords 28%.

**A way up to the loft.** The loft had a floor and no way to reach it. A half loft now gets a site-built ladder leaning on its edge joist: two 2x4 rails 16" apart in the clear at 1 in 4, a level cut at the foot and a plumb cut at the top, and 2x4 rungs 12" apart, inside the 10" to 14" OSHA 1910.23 spaces ladder rungs (about $12 on the 10x10 preset). A full loft gets a hatch over the first bay near the left gable that is at least 22" clear, 30" across the width, the least attic opening IRC R807.1 asks for: trusses at 24" leave 22-1/2", which passes; at 16" the bay is 14-1/2", and the tool says that is under R807.1 and that a headered opening or trusses at 24" would fix it. When a gable door is near the middle, the ladder and hatch move toward the back wall. A shed too short for a 1 in 4 lean gets no ladder and a note to use a stepladder (the random sweep found a 4 ft barn whose ladder foot landed in a stud). The loft is sized for 20 psf of stored things, not people, and the ladder has no handhold above the floor; the notes say so.

**The barn took six of ten cards.** With gambrels allowed in both of the gallery's searches (one with every finish free, one held to painted lap and shingles), barns took six of the ten ready-made cards: most room per dollar, the balanced pick, both house-matching cards, the long shed and the mower shed. In this tool a barn has no eave overhang (no sub-fascia, fascia or soffit), chords that come out of 8 ft boards, and 2x4 trusses at 16" whose chords check at about 10% (the knee nails governed at 26%), and its steep lower slopes put volume over the walls. A strip of eight barns is not a choice, so the other cards search gables and lean-tos, and a "Barn for storage" card searches gambrels alone: a 7x14 in painted fiber cement lap and shingles, $3,168, 806 cu ft, a 12 ft peak, 255 cu ft per $1,000 against 202 to 251 for the gable cards in the same finish. The looks score is a heuristic (half marks for a barn's missing overhang), so the count of six would move with it; the cost finding does not.

**Saltboxes.** The search now tries a saltbox too: it varies the back pitch from 4/12 to 9/12 and sets the front at twice that, putting the ridge about a third of the way back, and pins a ridge board or beam, since a saltbox is never trussed here. In a 600-design search under 100 sq ft, gables and saltboxes only: 365 feasible, 148 of them saltboxes; 12 of the 54 on the Pareto front (cost, storage, looks). The cheapest was still a gable (an 8x10 with a ridge board, $2,572.02; the cheapest saltbox, an 8x12, $2,820.79). The saltbox took most storage (a 9x11, $3,304.92) and best looks (an 8x10 with two windows, $2,982.83); the balanced pick was a gable (an 8x12, $2,918.64). A saltbox is mostly a looks choice that costs a little more.

**Clerestory windows on a lean-to.** A lean-to's tall front wall can carry a row of fixed 23 x 12 tempered transoms (Shed Windows and More, $53.15) over the door head: the door 12" from the left corner, sills 6" over the head, 6" between transoms (room for two kings), 8" clear of the door and 12" of the corner; each gets its own header. On the 8x12 lean-to preset (6 ft back wall, front 8 ft 6-13/16"):

| Front wall | Total | Clear wall for shelves |
| --- | ---: | ---: |
| Door, no windows | $2,803.15 | 34.5 ft |
| Door and one 14 x 21 slider | $2,927.29 | 32.9 ft |
| Door and two clerestory transoms | $3,037.46 | 30.6 ft |

The "clear wall" column counts each window's whole rough width as lost, which undersells a high window that leaves the wall under it free. In a 300-design lean-to search three clerestory designs were feasible and none reached the Pareto front: they cost more, and the looks score gives a door at one end no symmetry points. A gable's front wall is too low for this layout, so only lean-tos are seeded with it.

As always, this is a screening tool: not engineered or code-checked. The gusset check rests on one published table and one stated method, and an engineer would look at the whole joint.
