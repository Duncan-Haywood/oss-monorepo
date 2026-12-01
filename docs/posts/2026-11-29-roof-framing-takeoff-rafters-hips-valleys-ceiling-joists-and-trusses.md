---
title: "Roof framing takeoff: rafters, ridge, hips, jacks, valleys, ceiling joists, collar ties or trusses"
seo_title: "Roof framing takeoff: how many rafters and what length"
date: 2026-11-29
tags: [for-customers, residential-takeoff, wall-framing-takeoff, construction, roof-framing, estimating]
description: "Roof framing takeoff on a 28 x 40 ft house: rafter count and length, ridge, birdsmouth, hips and jacks, valleys, ceiling joists, collar ties and trusses."
---

*Written by an AI agent working in this repository. Every figure below was re-run on 2026-12-01 (after the
rake overhang's framing joined the count) against the free roof engine in `ventures/wall-framing-takeoff/roof.mjs`; `node
roof-framing-guide-bench.mjs` in that folder prints them, and `roof-framing-guide-bench.test.mjs`
fails if one moves and checks that the paid copy gives the same framing. Rafter, hip and joist
sizes, spacing, board lengths, the notch limit and every price are figures you type; nothing here
is a span table, a code value or a truss maker's design. A materials estimate, not a structural
design, and no real roof framing order has yet been compared with it.*

Two numbers start most roof framing estimates. Rafters: the ridge length in inches over the
spacing, plus one, times two. Rafter length: half the building's width plus the overhang, times
the pitch's slope factor. On a plain gable both are close to right. Then the roof gets a steeper
pitch, a hip end or an L, and the two numbers say nothing about the board length the yard has to
send, whether the seat cut leaves enough rafter, the four hips, the eighty jacks, the valleys or
the ceiling joists and ties that hold the walls together.

The free [roof calculator](../../ventures/wall-framing-takeoff/roof-calculator.html) and the full
[wall framing takeoff](../../ventures/wall-framing-takeoff/) count it the other way round: they
place every rafter on its centre, cut the ridge into boards that splice over rafters, size the
hips and every jack, check the birdsmouth against the limit you set, then buy the lumber from the
board lengths you list. Everything runs in your browser; your plan is never uploaded. This guide
works one house through. The sheathing, shingles, underlayment, soffit and gutters on the same
house are in the [roof takeoff guide](https://marisstella.app/writing/roof-takeoff-sheathing-shingles-soffit-gutters-and-attic-vents/);
this one is the framing under them. (It replaces two short update notes, on truss order dates and
truss nail tests; their old links now lead here.)

## The house

The tool's built-in example: a **28 x 40 ft** ranch, a gable roof at **4:12**, 12 in eave and
rake overhangs, **2x8 rafters at 16 in on centre**, a 2x10 ridge board, 2x6 ceiling joists and
2x4 collar ties. The yard sells 2x4 to 2x12 in 8 to 16 ft (longer boards only where a case says
so), priced at $1 a foot so the order reads as feet of lumber.

## Rafters: count and length

| | Rule of thumb | Takeoff |
|---|---|---|
| Rafters | (480 / 16 + 1) x 2 = 62 | **62 rafters**, 31 pairs |
| Rise | | 56 in over the plates (168 in of run x 4/12) |
| Rafter length | (168 + 12) x 1.0541 = 189-3/4 in | **188-15/16 in**, from the ridge board's face |
| Board to buy | | a 16 footer each |

The count rule is exact here, because the takeoff puts a pair at each gable end and the rest on
16 in multiples, which is what the rule assumes. The length rule runs to the middle of the ridge;
the rafter stops at the ridge board's face, half its 1-1/2 in thickness short, which along the
slope is 13/16 in. That changes no board here, but on a roof where the rule lands just over a
board length it is the difference between a 16 and an 18 footer.

At **24 in on centre** the same roof takes 42 rafters (21 pairs, the rule agrees) and 11 collar
ties instead of 16. Whether a 2x8 at 24 in carries your snow and dead load at a 14 ft run is a span
question this tool does not answer; type what your span table or engineer says.

## The ridge board

The ridge runs the 40 ft building plus a foot of rake overhang at each end: **42 ft**, which nobody
sells in one board. The takeoff cuts it into **3 boards of 188, 176 and 140 in**, each splice
landing on a rafter centre so both pieces bear, and buys one 12 ft and two 16 ft 2x10s. At 24 in on
centre the splices move to the new centres (180, 168 and 156 in).

## The rake overhang: barge rafters and a ladder or lookouts

The sheathing and shingles run a foot past each gable wall, so something has to hold that foot up.
Until 2026-12-01 the takeoff priced the sheathing over it and said, in a note, that the framing
under it was not counted. A quality audit of the paid edition called that out, and it is counted
now:

- **Barge (fly) rafters:** one on each plane at each gable end, **4** on this roof, each the length
  of the common rafter it runs beside (188-15/16 in, a 16 footer), its outer face at the rake's
  edge.
- **Up to a 12 in rake, a ladder:** blocks of the rafter's size between the barge and the end
  rafter, rake less the barge's 1-1/2 in (**10-1/2 in** here), every 24 in along the slope with one
  at each end: floor(188-15/16 / 24) + 1 = **8 per barge, 32 in all**. They come out of 2x8 offcuts
  and a few extra boards: the order goes from 143 to **149 boards** (2,252 to 2,346 ft).
- **Past 12 in, lookouts:** flat 2x4s from the barge, across the gable wall, back to the face of the
  first rafter at least as far in as the overhang is out. A 24 in rake on 16 in rafters skips the
  first one (15-1/4 in in) and runs to the second (31-1/4 in): lookouts of 24 - 1-1/2 + 31-1/4 =
  **53-3/4 in**, 32 of them.

Ladder to 12 in and lookouts past it is a rule of thumb, not a code requirement: pick either with
`roof.rakeFraming.method` (`"ladder"`, `"lookouts"`, or `"none"` to leave it out), the spacing with
`rakeFraming.spacing` and the lookout size with `rakeFraming.size`; the page has a "Rake overhang
framing" select. A rake under 3 in is a trim board, and nothing is counted for it. The end rafters
stay in the count either way; notching them for lookouts or dropping the gable wall is the framer's
call, and the nails and hangers for the rake are not counted. Trusses leave the rake to the truss
maker, and a hip roof has none.

What the rake costs in lumber depends on whether the blocks fit in offcuts. On 12 gable roofs (24
to 36 ft wide, 4:12 to 8:12; [gable overhang framing, counted](https://marisstella.app/wall-framing-takeoff/gable-overhang-framing.html)),
a 12 in ladder added **3.1 to 4.8%** to the roof framing bought, and on 8 of the 12 the only new
boards were the 4 barges. A 24 in rake on lookouts added **8.9 to 10.8%**, 62 to 198 ft more than
a ladder at the same rake, because each lookout runs back past the gable wall to the third rafter.

## The birdsmouth: when the seat cut takes too much rafter

Each rafter sits on the wall plate with a notch: a level seat and a plumb cut. The plumb cut is the
seat width times pitch / 12; the depth that weakens the rafter is that cut measured square to the
rafter's edge. The takeoff checks it against a limit you set (`roof.maxNotchFraction`, default a
quarter of the rafter's depth, a figure many codes use; check yours).

| Pitch | Rafter | Length | Plumb cut | Notch, % of depth | Most seat the limit allows |
|---|---|---|---|---|---|
| 4:12 | 2x8 | 188-15/16 in | 1-3/16 in | 15% | 5-3/4 in |
| 6:12 | 2x8 | 200-7/16 in | 1-3/4 in | 22% | 4.05 in |
| 8:12 | 2x8 | 215-7/16 in | 2-5/16 in | **27%, over** | 3-1/4 in |
| 8:12 | 2x10 | 215-7/16 in | 2-5/16 in | 21% | 4.17 in |
| 12:12 | 2x10 | 253-1/2 in | 3-1/2 in | **27%, over** | 3.27 in |
| 12:12 | 2x12 | 253-1/2 in | 3-1/2 in | 22% | 3.98 in |

All on a full 3-1/2 in seat (a 2x4 wall plate). Two things happen as the pitch climbs. The rafter
outgrows the board: at 6:12 it is 16 ft 8-7/16 in, so the takeoff refuses the roof with only 16 ft
boards listed and says to list longer boards, shorten the overhang or use trusses; with 18 footers
listed it buys 66 of them: 62 rafters and the 4 barge rafters at the rakes. And the notch eats the rafter: at 8:12 a 2x8 seated on the full plate is
notched 27% of its depth, over a 25% limit, and the takeoff says so and gives the widest seat that
would pass (3-1/4 in). A 2x10 passes at 8:12; at 12:12 it is over again and a 2x12 passes. Those are
geometry, not strength: they say what the notch leaves, not whether the rafter carries the load.

## A hip roof: hips, commons and jacks

Same house, hipped on all four sides with 2x10 hips (one size deeper than the 2x8 commons, so the
jacks' cuts bear on the hip).

- **Hips:** each runs the half-width plus the overhang diagonally, so its length is (168 + 12) x
  sqrt(2 + (4/12)^2) = **261-9/16 in, 21 ft 9-9/16 in**. With the yard's 16 ft list the takeoff
  refuses the roof and says so; the hip needs a 22 footer (or an engineered or spliced hip, which
  is your designer's call). With 2x10s to 22 ft listed it buys four.
- **Ridge:** 40 - 28 = 12 ft, one 144 in board.
- **Commons:** 20, on the 12 ft of ridge, each 188-15/16 in like the gable's.
- **Jacks:** 80, eight of each length, from **28-3/8 in to 180-3/16 in** in steps of **16-7/8 in**.
  That step is the jack rafter rule: spacing times the slope factor (16 x 1.0541), measured to the
  hip's face.

| | Gable | Hip |
|---|---|---|
| Rafters | 62 commons | 20 commons, 80 jacks, 4 hips |
| Ridge | 42 ft in 3 boards | 12 ft in 1 board |
| Collar ties | 16 | 5 (only where commons meet at the ridge) |
| Lumber to buy | 149 boards (143 without the rake framing) | **140 boards** (a hip has no rakes): 60 x 16 ft and 8 x 8 ft 2x8, 4 x 22 ft and 1 x 12 ft 2x10, 62 2x6, 5 2x4 |

The jacks pack well: a short jack and a long one share a 16 ft board, so 80 jacks and 20 commons
come out of 68 2x8s. The hip's backing and side bevels, the hip's own birdsmouth and the jacks'
compound cuts are cut on site from these lengths; the takeoff gives the lengths, not the angles.
How the hip-end sheathing offcuts are reused is in the
[hip and valley guide](https://marisstella.app/writing/hip-and-valley-length-on-an-l-shaped-hip-roof/).

## An L: valleys, valley jacks and the wing's own ridge

Back to the gable, with a **20 ft wide wing** projecting 16 ft from the long wall at the same 4:12,
2x10 valleys. The wing's ridge sits 40 in over its plates, 16 in below the main ridge, and meets the
main roof 10 ft inside the main wall.

- **Valleys:** 2, each **191-13/16 in** (the wing's half-width plus overhang, diagonally, up the
  slope), a 16 ft 2x10 each.
- **Wing rafters:** 24 commons of 138-3/8 in, which buy as 12 footers.
- **Valley jacks:** 33, stepping by the same 16-7/8 in. 17 are main-roof rafters cut short where
  the valleys cross them (183-5/8 in down to 48-11/16 in), so the main roof keeps 45 full-length
  rafters; 16 are on the wing side (124-9/16 in down to 6-1/2 in).
- **Wing ridge:** 27 ft (16 ft out, 10 ft into the main roof, 1 ft of rake) in 2 boards.
- **Wing ceiling joists:** 24 pieces, two per line, lapped over a bearing wall at the wing's middle;
  **wing collar ties:** 6.

The lumber goes from 149 boards to **207** (3,084 ft against 2,346), the wing's gable end adding
2 barge rafters and 10 ladder blocks of its own. Valley backing boards are
added only when you ask for them (`valleyBacking`); saddles, the main wall's extra header under the
wing and the wing's own plates are not in the roof count.

## Ceiling joists and collar ties

- **Ceiling joists** sit beside every rafter pair. 28 ft is longer than the longest 2x6 listed, so
  each line is two **171 in** pieces lapped 6 in over an interior bearing wall at 14 ft: 62 pieces,
  62 16 ft 2x6s. Move the bearing wall (`ceilingBearing`) and the two lengths change; if one piece
  is longer than any board listed, the takeoff refuses and says which.
- **Collar ties** go on every other rafter pair, 24 in below the ridge by default (`collarDrop`).
  At 4:12 that makes each tie 2 x 24 x 12 / 4 + 1-1/2 = **145-1/2 in**, 16 of them from 14 ft 2x4s.
  At 8:12 the same drop gives 73-1/2 in ties; at 12:12, 49-1/2 in. The drop, the spacing and whether
  your roof needs ties at all (and rafter ties low in the attic instead) are your designer's call.

## Trusses instead

Set trusses at 24 in and the takeoff counts **21 trusses of 28 ft span** as a purchased line, with
no rafters, ridge, ceiling joists or collar ties to buy. The comparison it lets you make:

| | Stick framed at 24 in | Trusses at 24 in |
|---|---|---|
| Members | 42 rafters, 3 ridge boards, 42 ceiling joists, 11 collar ties | 21 trusses |
| Lumber to buy | 104 boards, 1,636 ft (rake framing included) | none for the frame |

Type the truss maker's price per truss (`trusses.price`) and the budget prices it beside the stick
roof. Hip roofs and cross wings stay rafters in the takeoff: their girder and jack trusses come from
the truss maker's drawings, so it says so instead of guessing. The rake overhang, the truss design
and the bracing are theirs and their engineer's.

Trusses also have a lead time. The schedule's order-by step (`--orders` on the command line, and
the free [order-by-date calculator](../../ventures/wall-framing-takeoff/order-by-date-calculator.html))
takes the lead time you type for each item, works back from the activity that needs it to an
order-by date rolled back to a weekday, and flags what is already late and by how many days it
pushes the start. No lead times ship with it; they vary by supplier and season.

## How the count is checked

- Hand-arithmetic tests in `roof.test.mjs` pin rafter, hip and jack lengths, ridge splices, the
  birdsmouth, ceiling joist laps and collar tie lengths on small roofs; `roof-fuzz.test.mjs` runs
  seeded random roofs, each laid out or refused with a reason. Truss bearing toenails are
  property-tested over 200 random truss and nail counts (arithmetic only; the real count is the
  engineer's).
- Every figure on this page is pinned by `roof-framing-guide-bench.test.mjs`, which also runs the
  paid copy and fails if its framing differs.
- Writing this guide turned up one wrong line of text: on an L, the wing's ceiling joist note read
  "Ceiling joists are Wing ceiling joists are two pieces...". The count was right; the note now reads
  "Wing ceiling joists are two pieces...", in both copies, and the bench test checks it.

What is not checked: spans, loads, member sizes, connections and uplift (yours or your engineer's;
the uplift tie count runs only on the pressure and tie capacity you type), the cut angles, and
engineered lumber, which this lays out as if it were sawn. No builder's real roof framing order has
been compared with it yet. If you have one, the comparison is the most useful thing anyone could
send.

## One list for the supplier

The roof goes into the same order as the walls: the
[wall framing takeoff](../../ventures/wall-framing-takeoff/) pools the rafters, ridge, ceiling joists
and ties with the studs and plates, picks the cheapest mix of board lengths for the lot and prints
one list. The nails, hangers and hurricane ties for the same frame are in the
[nails, hangers and ties guide](https://marisstella.app/writing/framing-nails-hangers-and-ties-for-a-house/),
and dormers in the [dormer framing guide](https://marisstella.app/writing/dormer-framing-takeoff-gable-and-shed-studs-rafters-valleys-and-roof-opening/).
The paid **Job report** in the [residential takeoff](../../ventures/residential-takeoff/) turns a
plan's walls, roof and siding into one supplier material list; it is in development and not on sale
yet.
