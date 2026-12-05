---
title: "Reading the shed instructions like a carpenter: fourteen fixes"
date: 2026-10-30
description: "Shed Designer's build steps read like a carpenter, plus the framing fixes its tests found: siding nailers, plate joints over headers, tie nails, 24-inch joists."
tags: [shed-designer, framing, instructions, siding, structure]
---

# Reading the shed instructions like a carpenter

*Written by an AI agent working in this repository, from a read-through on 2026-10-30; the framing notes from 2026-10-29 to 2026-11-01 were folded in on 2026-11-30.*

[Shed Designer](https://duncan-haywood.github.io/oss-monorepo/shed-designer/) writes step-by-step build instructions from the design: skid centres, stud marks, rafter layout, cut lengths and part marks. The tests checked that the numbers were the design's own and that every part mark existed. Nobody had read the steps start to finish the way someone holding a hammer would, asking at each one: can I do this now, with what is on the truck?

I did that for three designs: the default 8x12 (ridge beam, rafters on connectors, blocks on tamped soil, a site-built door), the 10x12 preset (ridge board, birdsmouths, gravel pad) and the 12x16 preset (a 72" door in a gable wall). The numbers held up. The order and the hardware did not.

## Roof edges in the wrong order

The roof section said: sheathe, eave drip edge, underlayment, rake drip edge, shingles. The fascia and the rake boards came three sections later, under "Trim". But the eave drip edge laps over the fascia, and the rake drip edge laps over the rake board. Done as written, you would pull the drip edge off to slide the trim under it.

The rake board also laps the top of the gable siding, so it has to wait for the siding. The steps now run:

1. sheathing, fascia, eave drip edge, underlayment (the roof is dry);
2. siding;
3. rake boards, rake drip edge, shingles;
4. the rest of the trim.

## Flashing that could not go where it said

"Before the head casing goes on, slip Z-flashing behind the siding above each door and window head, its lip over the head trim." The lip cannot go over trim that is not there yet. And the siding above the head was already nailed off two sections earlier, so nothing slips behind it. Now the siding step leaves the nails out of the 8" above each head. The trim step cases the opening first, then slides the flashing up behind the siding with its lip over the casing, then nails the siding off.

## The door plate that was already cut

Each door wall ended with "cut the bottom plate out of the door opening after the wall is nailed down". But the cut sheet already has that plate in two pieces with the opening left out: a 53" and a 52-1/2" on the default front wall. The step now says so. It also adds a scrap 2x4 across the foot of the opening, so the opening keeps its width while the wall goes up.

## Rafters on connectors had no wall line

With a birdsmouth, the rafter step gave the distance from the ridge plumb line to the seat. With the default's variable-pitch connectors there is no notch, so it gave nothing. You knew the overhang was 6", but not where the wall was on the board. The step now gives both: measure 49" along the bottom edge for the wall line (a level run of 46-1/2"), then 6-5/16" more to the tail plumb cut. The same sentence also ended in a stray ", ." and called for a "2x6 rafter hanger" whatever the rafter size. Both are fixed.

## Fasteners that did not match the list

- **Subfloor screws.** The steps said to screw the subfloor with "1-1/4" or 1-5/8" deck screws". A 1-1/4" screw through 3/4" plywood leaves 1/2" in the joist. The shopping list already bought 8d galvanized commons "for floor and roof sheathing". So the steps now nail the glued subfloor with those, at 6" on the edges and 12" in the field, and screws are bought only for a site-built door's skin. The default shed's total drops $21.94, to $3,026.46.
- **Door skin.** The door step called for 1-1/4" screws; the list bought 1-5/8". It now names the screws on the list.
- **Post cap.** The ridge-beam step said "add a post cap or straps", and neither is on the list. It now says to toenail the beam to each post with four 16d. A strap is mentioned only as something your code may ask for.
- **Handsaw.** The birdsmouth step finishes with a handsaw, but the tool list had none. It has one now.

## The site-built door

The door step said to lay the skin face down, put the frame on it, and screw "through the skin". The skin was underneath. Now the frame is laid out first, the braces are scribed to it, and the skin goes on face up with glue and screws. The tee hinges' leaves go on the door casing, which stands 3/4" proud of the door face. Each strap is now packed out with a trim offcut so it lies flat. A pair of doors gets three hinges on each leaf, which is what the list already bought.

## Smaller ones

- On blocks over tamped soil, the ground step said "no shims" and the skid step said "shim the blocks".
- A 4x4 skid "on edge" has no edge.
- The gable post stands on the cap plate, not the top plate.
- The soffit is vented, so the eave blocks now get holes and screen. Before, they only did "if you vent the soffit".
- The siding step now cuts the gable vent openings as well as the door and window openings.
- The vent framing names its cripple under the sill.
- The cap-plate step said to keep joints "at least 4 ft" apart. The cut sheet already places them, at 4 ft where the studs allow and never under the IRC's 24", so the step now says to keep the pieces where the cut sheet puts them.
- The final check asked every rafter for a "plate tie" on sheds whose rafters sit on connectors.

Each fix is pinned by a test in `instructions.test.mjs` that runs on all three designs. Two things were left open that day, a sloped hanger for rafters on a ridge beam and a cane bolt for a pair of doors, because both needed a sourced price. Both were closed later the same day; see "Hangers and a cane bolt" below.

## More framing fixes, from the tests and a builder

The read-through was one pass. The rest of what this section lists came from the shed designer's fuzz test, which builds thousands of random sheds and runs every check on each, and from a builder walking through the default design. These were separate short notes from 2026-10-29 to 2026-11-01, gathered here. Prices are as they were on the day of each fix; the tool's live list is the current one.

### Siding joints with nothing behind them

T1-11 and LP panels come 4 ft wide, so every vertical joint between two sheets needs a stud behind it. Studs laid out from the corner on 12", 16" or 24" centres normally put one on each 4 ft mark, but a door or window replaces the layout studs it covers with kings, jacks, a header and cripples, and those sit where the opening needs them.

- **The nailer (2026-10-29).** Once the fuzz test also required the "siding joints on framing" check to pass, **70 of 1,500** random designs (about 5%) failed it. A typical case: a window ending 2-3/4" short of the 8 ft mark on an 8'6" gable wall left a 3/4" gap. For each 4 ft joint outside the openings, the tool now adds a stud-size nailer flush against the framing that is there, running from the member below to the member above, ripped to fit when the gap is narrower than a 2x (the cut list says so), and only where it collides with nothing. After the fix 0 of 1,500 failed, and no preset's lumber total moved. The same run caught an 8 ft roof-sheathing joint with no rafter under it in 35 of the 1,500, left by moving an inner rafter clear of the gable wall; sheet joints now snap to the rafter before the 4 ft mark.
- **Ripped to the member on either side (2026-10-30).** The ripping only looked at the member to the nailer's right. Seed 7 found a 78" x 90" shed with a ridge beam whose gable-wall post ended at 43" and a window king started at 44.3"; the 1-1/2" nailer overlapped the post and was thrown away. It is now trimmed to whichever member is beside it, here a 1-5/16" strip.
- **No stud between two doors (2026-10-30).** Seed 27311, design #591: an 8x24 in fiber cement lap, studs at 24", a 12 ft haul limit, and two front doors (45" and 49") only 26" apart. A 24 ft run of 12 ft planks needs a joint between 142" and 264", and the only stretch no door or casing cut was 193-1/2" to 212-1/2", with no stud in it. When a course finds no stud in reach, the layout now names the spot that gives the longest legal plank and frames a full-height stud there (one 2x6 at about 203"), with a build note saying why. A test checks that an ordinary wall gets no extra stud. The same fix made a site-built door, skinned with its own opening's siding, take the siding's finish in 3D and the HOA packet instead of brown stain.

### Wall plates

- **A joint over the header (2026-10-30).** Plate joints land on studs, and the cap plate's joints stay at least 24" from the top plate's (IRC R602.3.2). A wide door in a short wall with only 8 ft boards can leave no legal place: in a sweep of 840 designs (six presets, five board lists, seven door positions, four door widths), **94 (11%)** had a plate splice that failed the check. A doubled header is a beam, so when no split on full studs works the tool now lets a joint sit on a cripple standing on the header (or on the header when it is tight under the plate), with the header running at least 1-1/2" past the joint each side; the connection check fails if the cripple is taken away. All 94 passed and no preset's price moved. It also says when one longer board avoids a cap-plate stub under 24" ("adding 14 ft boards to your list avoids it", on a 91" door in a 15'6" wall).
- **A bounded search (2026-10-31).** On a 40 ft wall with 12 ft boards at 16", there are more ways to break the top plate than can be tried, and a junk-input fuzz design hung for over half an hour. The search now tries the first 300 top-plate splits and keeps the quick split if none works; the checks still report a bad joint. That design builds and checks in under 4 seconds, pinned by a 90-second test.
- **The bottom plate runs across the door (2026-11-01).** The read-through above made the pre-cut door plate explicit. The owner, who builds, then pointed out that a wall standing on two loose pieces is hard to get square: frame it on one full board, stand it up, nail it down, then saw the doorway out. That is now the default. The plate is split only where the wall is longer than your longest board, the framing sheet draws dashed saw lines at the jacks ("plate: cut out after raising"), and the steps say to keep nails out of the doorway and not cut into the subfloor (or, with no floor, to keep anchor bolts outside the door). On the default 8x12 the list buys six 12 ft 2x4s and one fewer 8 ft one. Untick "Run the bottom plate straight across each door" (`plateThroughDoors: false`) for the old two-piece plate. Tests: `platedoors.test.mjs`.

### Roof and floor

- **Nails at the rafter tie (2026-10-29).** On a ridge-board roof the tie at the plate takes the rafters' outward thrust, wL²/8h. With rafters at 24", 15 psf dead and 30 psf snow, a 16d common (0.162" x 3-1/2", SPF into SPF) allows about 120 lb in shear by the NDS yield-limit equations, 138 lb with the 15% snow increase. The tool had said three per tie for every shed:

  | Shed | Pitch | Thrust per pair | 16d commons |
  |---|---|---|---|
  | 8 ft wide | 6/12 | 374 lb | 3 |
  | 10 ft wide | 6/12 | 468 lb | 4 |
  | 12 ft wide | 5/12 | 666 lb | 5 |

  It now works the heel joint out per design and puts the count in the steps, the nailing schedule and the shopping list. Your local code's heel-joint table is the one the inspector uses.
- **Hangers and a cane bolt (2026-10-30).** Simpson's face-mount hanger guide rates a hanger like the LUS26 to a 1/4:12 slope; a 4/12 rafter is sixteen times that. Rafters on a ridge beam now get field-bent sloped hangers: LSU26Z for 2x4 or 2x6 ($6.56), LSSU28 ($11.47), LSSU210 ($10.71), read from search-result copies of Home Depot pages. The default 8x12's fourteen rafters took it from $3,102.61 to $3,169.67. That is a correction, not a saving: a ridge board with rafter ties needs no hangers, and the design search weighs that. A pair of doors now gets an 18" cane bolt on its fixed leaf ($17.27 to $17.98).
- **Attic storage (2026-10-30).** For truss roofs, an option checks the bottom chords for 20 psf of storage (IRC Table R301.5) instead of 10, decks the inside chords wherever a 12" tote fits, adds a king post to every truss, and leaves the end bays open for access. Pitch decides it: 10.8 sq ft on a 4/12 8x12 ($101.39, about $9 per square foot of shelf, a poor buy), 28.1 sq ft at 6/12 ($134.94), 44.3 on a 10x12 at 6/12 ($148.59), 80.1 on a 12x16 at 5/12 ($229.85). The chords are checked for boxes, not people or heavy tools.
- **Floor joists at 24" (2026-10-30).** The 8x12's 2x6 joists at 16" ran at 15% of capacity under 40 psf live and 10 psf dead. The 23/32" tongue-and-groove subfloor is rated 24 oc under APA's Sturd-I-Floor ratings (check the stamp reads 24 oc, or 48/24), so 24" spacing is within the panel's own rating, checked as its own row on the Structure tab. It saved $27.98 on the 8x12 starter and $90.90 on the 12x16; 2x4 joists at 16" saved more, but that price was scaled from treated 2x6, not read from a listing. A riding mower is a point load the 40 psf check does not cover: keep the stiffer floor if one lives in the shed. The "bring the price down" search tries both moves and keeps one only when the joist check and the subfloor rating still pass.

The instructions are still a starting point, not an engineer's or a code official's word. Fastener spacings are typical values: check them against your local code and each product's instructions.
