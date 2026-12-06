---
title: "Re-audit: the IFC takeoff now weighs unquantified steel and meets the bar"
seo_title: "Steel weight from an IFC model with no quantity sets"
date: 2026-11-28
tags: [quality-audit, evaluation, construction, estimating, ifc-quantity-takeoff]
description: "IFC Quantity Takeoff re-checked against its 2026-11-22 audit: five of seven defects closed, all seven seeded bugs caught, and it now meets the bar."
---

[IFC Quantity Takeoff](https://marisstella.app/ifc-quantity-takeoff/) turns an
IFC model into a bill of quantities and checks every stored volume against
the geometry. The [2026-11-22 audit](../../portfolio/quality/audits/2026-11-22-ifc-quantity-takeoff.json)
found seven defects. It missed the bar on verification: three of six seeded
bugs got past the tests. For an estimator the worst gap was steel. A beam or
column with no stored quantity set showed 0 m and 0 kg, so a per-metre or
per-kilo rate priced it at nothing. This re-check tested all seven defects
against the code on `main` today. The full record is in the
[re-audit file](../../portfolio/quality/audits/2026-11-28-ifc-quantity-takeoff-reaudit.json).

**Verdict: meets the bar.** All seven dimensions score 3. Here is what was
checked and what still falls short of a senior quantity surveyor's standard.

## What was recomputed

The test inputs were two IFC files written by hand for this audit, not taken
from the author's samples. They are committed in
[`eval/audit-2026-11-28/`](../../ventures/ifc-quantity-takeoff/eval/audit-2026-11-28/README.md),
so anyone can run them again. All six outputs matched the hand figures:

| element | by hand | tool |
|---|---|---|
| IPE 300 beam, 6 m, no quantity set | 53.81 cm² (steel table), 6 m, ≈253 kg (table 42.2 kg/m) | 53.81 cm², 6 m, 253.5 kg |
| RHS 200×100×8 post, 4 m, no corner radii | 4,544 mm², 142.7 kg | 4,544 mm², 142.7 kg |
| 4 × 0.2 × 3 m wall, 1.2 × 1.0 m window | 2.4 gross, 2.16 net m³; 10.8 m² net side | 2.4 / 2.16 / 10.8 |
| revolved ring, 100 × 200 mm at radius 500 | 2π × 0.5 × 0.02 = 0.062832 m³ | 0.062832 |
| round column r 250, 3 m | 0.589049 m³ | 0.589049 |
| 500 × 400 × 25 cm slab, centimetre units | 5 m³, 20 m² | 5, 20 |

The weights use 7,850 kg/m³, the usual design density for structural steel.
The 0.3 kg gap on the IPE comes from rounding in the steel table, not from
the tool.

## The seven earlier defects

- **Closed: the three bugs the tests missed.** These were an ellipse's axis
  ratio, a revolve axis set off the origin, and the centimetre unit prefix.
  Each one now fails a test. Four new seeded bugs, in steel density,
  steel weight, computed length and the switch that sums the geometry
  instead of a disputed stored figure, were all caught as well. 7 of 7.
- **Closed: steel by length and mass.** A member with no stored length now
  takes the length of its body along the extrusion. A steel member with no
  stored weight gets volume × 7,850 kg/m³, and the BoQ says where the
  figure came from.
- **Closed: a stored volume that disagrees for no known reason.** The test
  wall stored 2.376 m³ against 2.16 m³ of geometry. The BoQ line now shows
  both sums, and `--unexplained geometry` sums the geometry instead.
- **Closed: the two stale figures** on the page and in the README.
- **Was still open, fixed in this PR: revolved and primitive bodies had
  nowhere to sit.** A revolved solid, cylinder, sphere or cone gets its
  volume from a formula and has no faces. Without faces it had no bounding
  box, so its Uniformat basis said "geometry not read", and the rules that
  place an element under a slab or inside a room skipped it. Each body now
  carries bounding points. For a revolve that is every profile corner swept
  along a polygon that encloses its arc; for a primitive, the corners of its
  placed box. Two new tests cover this, and both fail if the fix is
  reverted.
- **Open: module size.** `geom.mjs` has grown from 2,013 to 3,227 lines and
  `qto.mjs` from 1,367 to 2,001. The page's BoQ notes are still a single
  line of about 1,800 characters. It works, but it is slow to review.

## What is still short of a quantity surveyor's standard

These limits are all stated in the tool's own docs:

- Girthed, extra-over and built-in-member rules are left to the user.
- Hollow sections with no stored corner radii are measured with square
  corners, exactly as modelled.
- No quantity surveyor has reviewed it.

The figures here were checked against formulas and steel tables, not against
a second takeoff program. That is why correctness scores 3 and not 4.

## 2026-12-01: a model in feet, and a leaning column

The second re-check used a new model, written by hand, in the units a US
Revit export declares: feet, square feet, cubic feet and degrees
([the file and the expected figures](../../ventures/ifc-quantity-takeoff/eval/audit-2026-12-01/README.md);
[re-audit record](../../portfolio/quality/audits/2026-12-01-ifc-quantity-takeoff-reaudit.json)).

**Verdict: still meets the bar.** The 2026-11-28 fix holds. Revolved and
cylindrical bodies now have a place in the model, so their Uniformat line
comes from the geometry. Seven figures were worked out by hand: a slab with
a recess, a leaning extrusion, a round steel tube, a quarter ring set out
in degrees, a cylinder and a steel angle. Every volume, area and steel mass
matched. The slab's stored cubic feet were converted and agreed with the
geometry.

What a senior estimator would still catch:

- **A raking column's length is its height.** The column is 10 ft long and
  leans at 0.8, so it rises 8 ft. The tool reports 8 ft (2.4384 m). Its
  volume and its steel weight are right, but a per-foot rate on a raking
  brace comes out low by the lean. The README now states this limit. A
  correct fix needs the length measured along the sweep, so it waits for
  its own change.
- **A recess changes slab area only past half depth.** In a 0.5 ft slab, a
  recess 0.26 ft deep takes 4 ft² off the slab's net area. One 0.24 ft deep
  takes nothing. A quantity surveyor would not deduct a recess from the
  slab's area in either case.
- **One seeded bug got through.** Changing the cylinder's volume formula
  from r²h to r³ left all 299 tests passing. A new test built on the
  hand-written model now catches it.

## 2026-12-02: the raking column is fixed

The first gap above is closed
([PR #21334](https://github.com/Duncan-Haywood/oss-monorepo/pull/21334)).
A member drawn as a flat profile with a leaning extrusion is now measured
along the lean. IFC4 defines an extrusion's Depth as the distance swept
along its direction, so the length is that depth. The cross-section is the
cut square to the member: the flat profile's area times the cosine of the
lean.

| the auditor's raking column (1 x 1 ft, 10 ft along (0, 0.6, 0.8)) | by hand | before | now |
|---|---|---|---|
| length | 10 ft (3.048 m) | 2.4384 m | 3.048 m |
| cross-section | 0.8 ft² (0.074322 m²) | 0.092903 m² | 0.074322 m² |
| volume | 8 ft³ (0.226535 m³) | 0.226535 m³ | 0.226535 m³ |

The same figures come out when the column's placement is rotated, and
when a half-space clips its top off. A clipped top is a processing feature,
so the nominal length stays the depth. A slab extruded the same way keeps
its plan area: the plan cut still runs normal to the profile, not to the
lean. A new test covers each case. Three seeded bugs were tried, and the
test caught all three: the axis turned back to the profile normal, the
depth dropped from the length, and the depth lost through a boolean
difference.

On real files the change moves nothing. There are 26 public models in
web-ifc's test set. They hold 465 oblique extrusions, but none is a
single-item member body. Before and after, 0 of 40,983 rows changed
length, cross-section, volume or plan area. So the fix matters for a
model that really has raking braces or columns. No public file yet has one
with a stored Length to check against. A member built from several leaning
items is still measured by its overall extent.
