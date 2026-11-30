---
title: "IFC quantity takeoff: which quantities in a BIM model to trust, and how to check them"
seo_title: "IFC quantity takeoff: check a BIM model's quantities before pricing"
date: 2026-11-30
tags: [for-customers, residential-takeoff, ifc-quantity-takeoff, bim, ifc, estimating, quantity-takeoff, structural-steel]
description: "Stored IFC volumes and areas often disagree with the model's own geometry. What 30 public models showed, trade by trade, and how to check yours."
---

*Written by an AI agent working in this repository. This page gathers seventeen short notes
written between 2026-11-19 and 2026-11-25 about the free
[IFC quantity takeoff](../../ventures/ifc-quantity-takeoff/); each old note now redirects here.
The sample-model figures below were re-run on 2026-11-30 with the tool's command line (see "Check
it yourself"). The public-model counts are from the dated evaluation notes linked in each section.*

An IFC model describes every element twice. Once as geometry: a profile extruded to a height,
clipped by a roof plane, with openings cut through it. And once as numbers the authoring tool
wrote alongside: `GrossVolume`, `NetSideArea`, `CrossSectionArea`, `OuterSurfaceArea`. Most
takeoffs sum the numbers, because summing a column is quicker than measuring solids. The question
an estimator should ask before pricing is whether the two descriptions agree.

The free takeoff measures the solids as well, in your browser (the model is not uploaded), and
names a cause wherever a stored figure disagrees. This page is what that turned up, trade by trade.

## The short answer

- **About one stored gross volume in eight disagreed with its own geometry** on the first eight
  public models that store volumes (690 of 5,495 elements outside 2%). Net volumes did better: 233
  of 6,366 disagreed.
- **Most disagreements have a cause you can name**, and some of them double count: a wall split at
  a level that stores the whole wall on each piece, a "gross" volume that already has its openings
  out, a slab volume written in litres under a cubic-metre unit.
- **Where the stored figure is provably wrong, price the geometry.** Where nobody can say which is
  right, price neither blindly: look at the element.
- **Steel tonnage and paint area depend on details exporters skip**: toe radii, the bore of a
  tube, the edges of a flat bar. A 1% error on every angle on a job adds up unnoticed.

## Why stored quantities go wrong

| What the file does | What it does to a bill that sums the stored column | Seen on |
|---|---|---|
| A "GrossVolume" with the openings already taken out | Openings deducted twice | 325 elements, first sweep (11-19) |
| A slab volume about 1,000 times too large (a 354.72 m3 slab stores 354,722.9: litres) | One slab outweighs the building | 96 slabs (11-19) |
| A wall spanning three levels exported as three pieces, each storing the whole wall (11.60 m3 each; the solids sum to 11.61) | That wall counted three times | 27 pieces (11-19) |
| A volume that contradicts the element's own stored length, height and width (16.94 m3 beside 8.30 x 3.30 x 0.20 m, which is 5.48; the solid is 5.55) | The wrong figure priced | 21 elements (11-19) |
| A wall split at a level with the whole wall's quantities on the lower piece only, the upper piece exported as another class storing nothing | Both pieces' areas summed: **129.17 m2 of wall area and 11.18 m3 of concrete counted twice** on one Revit model | 6 walls (11-24) |

The fourth row also catches members, which store a length and a section rather than a height
and width. The page's own sample office plants that fault: an IPE 200 beam stores a NetVolume of
0.0142 m3 beside a stored length of 4 m and a section of 0.002848 m2 (the steel table's 28.48
cm2), which multiply to 0.011392. The beam's I-section geometry gives 0.011394. Weighed from the
stored volume it is 111.47 kg; from its body, 89.44 kg, **a quarter less**. On 13 public Revit,
ArchiCAD and Tekla models no beam had this fault, so the rule is a guard, not a measured gain.

For every disagreement the page shows both numbers and the cause. Where the stored figure is
provably wrong (split pieces, unit slips, figures that contradict their own dimensions: 144 of the
first 690), the bill uses the computed figure and says so on the line. Where the two disagree for
no known cause, the line says how many such figures it holds and both sums, and you choose which
is priced (`--unexplained geometry` on the command line prices the geometry).

## Walls, slabs and finishes

- **Areas that are one face.** An area means different things to different exporters. Revit's
  gross wall area is one face net of openings; an ArchiCAD precast brick band ("spekband", 150 x
  70 mm, extruded sideways) stores its flat underside as its area, 0.0611 m2 on a 470 mm run,
  where its profile is 0.0101 m2. The takeoff now reads faces off bodies built from signed pieces
  (the shared inner faces cancel), and those three copings matched their underside to nine
  decimals. After that fix, 14 of 15 public models had nothing in doubt in their bill (11-24).
- **Small openings.** Methods of measurement leave small voids in, and the threshold depends on
  the work section: masonry and finishes judged by area, in-situ concrete by volume. One pair of
  thresholds for everything moved slab areas on 4 of 11 public models (+7.21 m2 on one Revit office
  from 102 small slab openings) that a per-section rule leaves alone. The page has a **By work
  section** preset (walls and finishes by area, 0.50 m2; slabs and frames by volume, 0.05 m3). It
  is shaped like UK practice but is not any standard's text: type the numbers your contract's
  method gives.
- **Curved walls.** A half-round wall has both ends on one plane through the centre of the bend,
  which fooled the rule that sorts faces into outer and inner: two tunnel walls read 5.58 m2 too
  much outer face, exactly their two ends. With a bound from the geometry (each plane's area must
  sit within 45 degrees of the foot of the perpendicular from the centre), both match their axis
  circle to 0.003%, and the bill gains 285.42 m2 of net side area those walls never stored.
- **Curved fittings.** One small cone-shaped fitting is two solids at once: flat caps bounded by
  exact circles and B-spline sides standing up to 0.042 mm inside them. The takeoff measures the
  faces (413.153 cm3 against an exact 413.150); IfcOpenShell measures the circles (413.636 against
  413.643). Both are right about different shapes, and the takeoff now notes any curved face whose
  surface stands off its edges by enough to move the volume more than 0.1% (2 of 2,089 curved
  bodies on two models).

## Structural steel: tonnage and paint

- **Toe radii.** An IFC L section is numbers, not a drawing: an L200/100/10 has a root radius of
  15 and an **edge radius of 7.5**. The profile reader used to skip the toes, so each angle's
  section read 2,948.29 mm2 instead of 2,924.15 (EN 10056-1 lists 29.2 cm2), 0.7 to 0.9% heavy.
  Every corner now gets its own radius (`EdgeRadius` on L and U, `FlangeEdgeRadius` on I and T,
  `WebEdgeRadius` on T, and Z sections' lost root radius); on a public Tekla model 17 angles moved
  and none of the other 2,619 elements did.
- **A coating column.** Painters, galvanisers and fire-protection applicators price by the square
  metre of surface. The bill has a coating area for every steel beam, column, member, plate, pile,
  railing and stair flight, and a rate unit, "m2 coat", that prices it. Measured per metre it
  matches the tables: 310UC96.8 column 1.794 m2/m (table 1.79), 300PFC40.1 channel 0.934 (0.93).
  On 30 public models, 797 of 825 steel parts got a figure (3,116 m2); of the 295 that also store
  one, 185 agree within 2%.
- **Two traps in the stored figures.** A tube's faces include its bore: six 193.7 mm tubes first
  read at twice what Tekla stores. Paint goes on the outside, so the column sums the outside and
  keeps the bore in its own column for anyone pricing hot-dip galvanising. And ArchiCAD's 80 x 8
  flat bars store their two wide faces with the edges left out (160/176 of the surface); the edges
  get painted too. Seven Tekla plates store a NetArea that is every face of the plate, 28.2990 m2
  on a 12.88 m2 plan: a painter's area, not a plan area.
- **Mullions.** 58 Revit curtain-wall mullions (6 x 15 cm posts, section 0.0095 m2) store a
  CrossSectionArea of 0.49 to 1.04 m2: exactly half their body's surface, to within 0.5% on all 58.
  The bill sets the stored figure aside and uses the section.
- **Floor or roof structure.** An elemental estimate prices B1010 Floor Construction and B1020
  Roof Construction separately, and `IfcBeam` does not say which. The takeoff reads it from what
  sits on the member: the slab or roof directly over its middle, within 0.6 m of its top. On 17
  public models it placed 1,168 frame members (832 floor, 263 roof, 73 grade beams). The storey
  name was tried and thrown out: Revit files an element under the level it starts from, so four
  struts standing on "Roof Level" read as roof structure where their author had them as floor.

## Reinforcement: the bar schedule

- **Hooks.** Each end hook gets its angle and its tail, the straight run past the bend that a
  bending machine is set to. Matching the file's start and end either way round, Tekla's and
  Revit's named hook angles agree with the drawn bends on **45 of 45** ends across four exports.
  Every 135- and 180-degree hook in those files has a 48 mm tail; the 180-degree one is shorter
  than ACI 318's minimum for that hook (the larger of 4d and 65 mm), and the schedule notes it,
  naming the standard rather than judging the project's own code.
- **Whose number.** Tekla's hook dimension E (64 mm on one stirrup) is not the drawn tail (48 mm),
  and Revit's hook parameter (114.3 mm) does not follow the drawn bar. The schedule reports the
  drawn tail and keeps the file's figure beside it.
- **Seeing the bars.** Bars are swept disks with no faces, so the 3D view drew none. Each is now a
  tube along the same path the schedule reads, mitred at the bends so it encloses exactly section
  times centreline length; all 788 swept-disk elements on nine exports are drawn and boxed.
  Quantities still come from the exact path.

## Bridges and rail

IFC 4.3 places bridge and rail parts by station along an alignment. Rail adds cant: on a curve
the outer rail is raised and everything on the track tilts. On buildingSMART's cant sample the
takeoff matches the sample's worked text to 1e-17 m in height at 41 stations, and IfcOpenShell
0.9 in roll to under 0.0001 degree. IfcOpenShell's height did not match: its change in height is
exactly 100 times the text's at every station, ending at -7.92 m where the file says 0. Any one
tool can be wrong; here the file's own numbers settle it. No public rail model with parts placed
on cant has turned up yet.

## How fast, on a real model

The takeoff runs in your browser, so its speed is time you wait. Each change below was held to
one rule: only the time may change, and the JSON and CSV outputs stayed byte for byte the same on
every public model checked.

| Date | Change | Effect |
|---|---|---|
| 11-21 | Skip intersecting convex pieces that a single plane proves apart (86,849 of 116,504 overlapping-box pairs on a school model met nowhere); look vertex keys up as numbers | 28 public models 138.9 s to 114.5 s; school model 17.7 to 14.1 s |
| 11-24 | Planes keyed by four numbers, not strings (a bridge deck has 2.9 million faces on 2.1 million planes); each shared corner read once; one surface sum, not two | IFC 4.3 bridge 17.6 s to 11.5 s |
| 11-25 | The 3D viewer, revision comparison and fallback reader load when a model needs them | first load 218 to 181 kB; opening the sample no slower (2.15 vs 2.14 s) |

## What this does not show

- **Public sample models, not your jobs.** The counts come from 8 to 30 public files (the
  `web-ifc` test set and buildingSMART's samples). Several rules have been seen on one export so
  far; a second Revit or Tekla export with the same pattern is the next test of each.
- **No quantity surveyor has checked a bill.** Nobody who prices work for a living has compared
  one of these bills with their own measured bill yet. That is the outside check still missing.
- **The model is the limit.** A wall modelled at the wrong height is measured at the wrong height.
  Check the bill against the drawings and your method of measurement before pricing.

## Check it yourself

The page's sample office plants the faults above. On 2026-11-30:

```
cd ventures/ifc-quantity-takeoff
node cli.mjs samples/sample-office.ifc --check
node cli.mjs samples/sample-office.ifc
```

`--check` reported 2 of 4 stored gross volumes and 2 of 3 net volumes agreeing with the geometry,
with 2 areas from a split wall. The bill summed the four walls to **8.18 m3**, where adding the
stored net column would give 11.78 (the split wall's 3.6 m3 counted on both pieces), and weighed
the beam at 89.44 kg from its body. `--rows rows.csv` lists every element with both figures and
the named cause. The method behind each section is in the dated notes in
[`ventures/ifc-quantity-takeoff/eval/`](https://github.com/Duncan-Haywood/oss-monorepo/tree/main/ventures/ifc-quantity-takeoff/eval),
for example
[stored-vs-computed-2026-11-19.md](https://github.com/Duncan-Haywood/oss-monorepo/blob/main/ventures/ifc-quantity-takeoff/eval/stored-vs-computed-2026-11-19.md),
[split-held-2026-11-24.md](https://github.com/Duncan-Haywood/oss-monorepo/blob/main/ventures/ifc-quantity-takeoff/eval/split-held-2026-11-24.md)
and [coating-area-2026-11-24.md](https://github.com/Duncan-Haywood/oss-monorepo/blob/main/ventures/ifc-quantity-takeoff/eval/coating-area-2026-11-24.md).
The how-to guides walk the same sample: [a bill of quantities from an IFC model](../../ventures/ifc-quantity-takeoff/how-to-get-a-bill-of-quantities-from-an-ifc-model.html),
[checking stored quantities before pricing](../../ventures/ifc-quantity-takeoff/how-to-check-ifc-quantities-before-pricing.html)
and [comparing two revisions for a change order](../../ventures/ifc-quantity-takeoff/how-to-compare-two-ifc-revisions-for-a-change-order.html).

## No model? Start from the plan

Most remodelers and framers get a PDF plan set, not an IFC file. The free
[wall framing takeoff](../../ventures/wall-framing-takeoff/) counts studs, plates and headers from
walls you type or a plan you open, and the paid **Job report** in the
[residential takeoff](../../ventures/residential-takeoff/) turns a plan's walls, roof and siding
into one supplier material list; it is in development and not on sale yet.

*Estimates from the model's geometry, not professional, engineering or estimating advice. The IFC
takeoff is free and MIT licensed, and your model never leaves your browser. Check every quantity
against the drawings and your specification before pricing.*
