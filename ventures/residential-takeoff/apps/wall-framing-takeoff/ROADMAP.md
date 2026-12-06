# New-home construction automation: roadmap

The owner, 2026-10-21: "I want to make tools that can automate part of the new
home construction process in the US, to drop prices and increase efficiency.
This is a long standing project to work on continually."

This file is the plan for that project. `wall-framing-takeoff` is its first
tool and the home of the shared house model; later tools may become their own
ventures but should read the same plan file. Each run that lands a milestone
ticks it here and rewrites the venture's `next:` in
[`portfolio/flagships.yaml`](../../../../portfolio/flagships.yaml).

## Why start with framing

Framing is the trade where a builder's own planning most directly sets the
material bill: every stud, header and plate is decided by a layout someone
draws, and lumber is bought by the board, in fixed lengths, before the walls
exist. The usual practice is an allowance (studs per foot of wall, plates by
the linear foot, a waste factor on top) because a full layout by hand takes
hours per house. Software that does the layout in seconds turns the allowance
into a count, and the count into an order, a cut list and later a panel
drawing a shop or a crew can build from. It also gives the later tools
(sheathing, blocking, schedule, estimate) a model of the house to work from.

What we will not claim: structural adequacy. Header sizes, spans and
connections stay the user's inputs or come from their engineer; ICC code
tables are not reproduced. Any later "check" reads a table the user supplies.

## Principles

- **One house model.** A JSON plan of walls, openings, and later floors and
  roof. Every tool reads it, so a builder types the house once.
- **Counts, not allowances.** Every quantity comes from a layout that can be
  drawn and self-checked.
- **Measured optimisation.** Every optimiser reports a lower bound or an exact
  check, and its README says how close it gets on seeded cases.
- **Runs in the browser, free, no account.** Same engine from the CLI and for
  AI agents.

## Joining the contractor suite (added 2026-11-24)

Bet #6 (residential takeoff) becomes the **estimating module** of the contractor suite,
bet #1 (`apps/payapps`). The pricing reasons are in [`docs/PRICING.md`](docs/PRICING.md);
the release gate is in [`docs/STEP4_NOTES.md`](docs/STEP4_NOTES.md). What joining takes,
in order:

1. **Now, standalone (done 2026-11-24).** One supplier material list from a plan
   (`materiallist.mjs`: boards by size and length, members, wall sheathing, roof sheets,
   squares, roofing, ridge/hip/valley/eave/rake), a roof from a plan's outline
   (`roofoutline.mjs`), sold dark as a $29 one-off "Job report" through a `BillingProvider`-
   shaped port (`billing.mjs`) and one plan check (`plans.mjs`).
   Subfloor on the list: **done 2026-11-30** (lumber-to-frame-a-house). A plan with a `floor`
   lists its subfloor sheets (with a typed sheet size named), glue tubes, fastener boxes and
   joist hangers in a "Subfloor" section, counted in the sheet total, from the CLI and the
   page's material-list download; before this the list left the floor's 38 sheets off on the
   example ranch. Front door: `how-much-lumber-to-frame-a-house.html` (both editions), the
   example ranch framed whole (`whole-house-bench.mjs`, pinned by its test).
   House wrap rolled out course by course: **done 2026-11-30** (house-wrap). `siding.mjs` (both editions)
   orders the larger of the area rule and `layWrap`'s laid count, which the area rule ran a roll under on
   7 of 20 bench houses (8 ft walls, 9 x 150 ft rolls). Front door: `how-much-house-wrap.html`
   (`house-wrap-bench.mjs`, pinned by its test).
   J-channel: **front door 2026-12-01** (how-much-j-channel). `how-much-j-channel.html` (both editions; the
   bench runs here, the free edition's `siding.mjs` has no J-channel): round openings and up the gable rakes on
   siding-bench's 20 houses, packed into 12 ft 6 in pieces. The rakes are 34 to 45% of it on a gable house, and
   openings-only perimeter / 12.5 ft + 10% runs 5 to 9 pieces short there; all edges + 10% is within one piece of
   the laid count (`jchannel-bench.mjs`, pinned by its test). Not done: the lap at a rake splice, mitre tabs.
   Wall plates: **front door 2026-12-01** (wall-plates-counted). `how-much-lumber-for-wall-plates.html` (both
   editions): bottom, top and cap plates spliced over stud centres on 20 houses (five footprints with a partition;
   16 oc, 24 oc, lapped, single top plate), bought from 16 ft boards only and from 8 to 16 ft mixed. 3 x wall
   length / 16 ft + 10% was never short of the 16s and 0 to 3 over; treated bottom plates were 8 to 14 of them;
   mixed lengths took 2.4 to 12.5% fewer feet but 2 to 11 more boards (`plates-bench.mjs`, pinned by its test).
   Not done: the material list does not yet show the treated/untreated plate split on its own line, and no
   second storey or rake plates in the bench.
   Roofing nails: **front door 2026-12-05** (how-many-roofing-nails). `how-many-roofing-nails.html` (both editions; the
   bench runs here): every field shingle and cut piece of `shingle-bench.mjs`'s 16 houses nailed piece by piece (4 or 6 a
   shingle, a cut piece 1 in from each end and the pattern spacing between), laminated and three-tab. Laminated took 267 to
   289 nails a square at 4 (a flat square is 260), so roof.mjs's default 320 a square plus waste ordered 26.6 to 35.6% over,
   never short; three-tab 5.1 to 10.7% over (`roofing-nails-bench.mjs`, pinned by its test, which checks the rule against
   `layoutRoof`). Not done: roof.mjs still defaults to 320 a square whatever the shingle; a per-shingle default
   (260 laminated) would change every saved roof's nail count, so it waits for a customer or a red-team call. Starter and cap nails are not benched.
   Roof vents: **front door 2026-12-01** (how-many-roof-vents). `how-many-roof-vents.html` (both editions; the
   bench runs here): `layoutVentilation` on 8 roofs (gable and hip, 36 x 24 to 60 x 36 ft, 6:12) at 1/150 and 1/300
   with placeholder vent NFAs. Hip ridges carried 17 to 22% at 1/150, so 50 to 60% more soffit vents than the
   gable on the same footprint, and 3 of 4 hips missed the 1/300 option's 40% high; a full-length ridge vent took
   12 to 20 soffit vents to stay balanced; sizing on sloped roof area ran 21 to 63% over (`roof-vents-bench.mjs`,
   pinned by its test). Not done: box vents are bench arithmetic only (ventilation.mjs does not count them), no
   gable or power vents, no outline (L or T) roofs.
   Box vents: **done 2026-12-03** (box-vents). `ventilation.mjs` counts box (static) vents as the high vent
   in place of a ridge vent (`boxVents: true`, `boxVentNfa` off the label, default 50 sq in placeholder,
   `boxPrice`), rounded up to whole vents, the same on a hip as a gable footprint; a note when the box vents'
   area exceeds the soffit's. Both editions: engine, CLI (`--ventilation`), budget line `boxVent`, and a
   third choice on `ventilation-calculator.html`; `roof-vents-bench.mjs` now reads its box counts from the
   engine (same 9 to 21 / 5 to 11). Also fixed: the budget's ridge vent line printed 48 in pieces as
   "48 ft pieces". Not done: a ridge vent and box vents mixed, box vent placement and spacing, gable and
   power vents.
   Hip and jack rafters: **front door 2026-11-30** (hip-jack-rafters). `hip-roof-rafters.html` (both editions):
   hip and valley factor and jack common difference by pitch, a 28 x 40 ft hip roof's rafters from the layout,
   and the jacks of 16 hip roofs ordered one board per jack (13.1 to 30.4% over) against paired by
   `optimizeStock` (0.3 to 3.8%) (`hip-rafter-bench.mjs`, pinned by its test). A plan's lumber order already pairs
   them: `takeoff(plan, roofCuts(...))` runs roof cuts through the same solver.
   Rake wall studs: **front door 2026-11-30** (gable-end-studs). `rake-wall-studs.html` (both editions): the
   step each gable stud grows by pitch, a 28 ft gable end at 6:12 stud by stud from `layoutWall`, and 16 gable
   ends ordered: tallest board for all 24.5 to 69.3% over, one per stud 6.6 to 9.5%, paired 0.4 to 4.8% but
   only with 18 to 24 ft boards (`rake-wall-bench.mjs`, pinned by its test). The takeoff's own order uses 8 to
   16 ft boards, so a stud over 16 ft needs longer stock typed in; a platform-framed gable (a triangle on the
   wall's top plate) is laid out since 2026-11-30 (platform-gable, below).
   Gable overhang framing: **front door 2026-12-01** (gable-overhang-framing-page). `gable-overhang-framing.html`
   (both editions): what a rake overhang takes (4 barges of the common's length, floor(barge / 24) + 1 blocks or
   lookouts per barge), a 28 x 40 ft roof at 6:12 worked at 6 to 24 in rakes, and 12 gable roofs' orders with and
   without it: a 12 in ladder adds 3.1 to 4.8% of the roof framing bought (only the barges new boards on 8 of 12),
   24 in lookouts 8.9 to 10.8% (`gable-overhang-bench.mjs`, pinned by its test). The rake's nails and hangers:
   done 2026-12-01 (rake-overhang-fasteners, barge-fascia-nails). Not done: a real roof's rake order compared.
   Hurricane (rafter) ties: **front door 2026-12-01** (hurricane-ties). `how-many-hurricane-ties.html` (both
   editions): the takeoff's `fasteners.rafterTies` count (one per rafter and jack heel, two per truss) on four
   houses as 16 in gables, 24 in truss gables and 16 in hips at 6:12: 2 x (length / spacing + 1) is the gable and
   truss count on all four; a hip takes 54% and 61% more than a gable on the same walls; perimeter / 16 lands
   within 3 ties on 665 of 901 hip footprints (-4 to +6) but orders 57 to 65% too many for a gable; pitch moves
   nothing (`hurricane-ties-bench.mjs`, pinned by its test). Also fixed: both roof notes said hurricane ties were
   "not in the takeoff" though `rafterTies` has counted them since it landed, and the takeoff's option is now
   labelled "Rafter (hurricane) ties", the word buyers search. Not done: hip rafters' corner connectors and
   gable-end truss clips (both left to the engineer, listed beside the count).
   Roof pitch multiplier: **front door 2026-12-06** (roof-pitch-multiplier). `roof-pitch-multiplier.html` (both
   editions): the pitch multiplier, angle and hip/valley factor for 15 pitches (1:12 to 18:12), and a 28 x 40 ft
   house with a 12 in overhang worked at nine pitches in squares, bundles (+10%), common rafter and hip length;
   the test lays each out as a gable and a hip in `layoutRoof` and matches squares (equal for both shapes),
   bundles, `slope` and `hipFeet` / 4. Leaving the overhang out drops 11.1% of the roof and orders 4 to 6 bundles
   short (`roof-pitch-bench.mjs`, pinned by its test). Not done: valleys and cross wings at a second pitch, and a
   live pitch-to-squares box on the page (the roof calculator does it).
   Subfloor adhesive tubes: **front door 2026-12-03** (how-many-tubes-of-subfloor-adhesive).
   `how-many-tubes-of-subfloor-adhesive.html` (both editions): the floor engine's `adhesive` count on the eight
   subfloor-sheets floors at 16 and 24 in, 28 and 10 oz tubes, 3/8 and 1/4 in beads: 22 to 46 tubes of 28 oz at
   16 in (one per 38.6 to 41.7 sq ft, 1.3 sheets per tube), 0.68 to 0.71 times that at 24 in, a stairwell the
   same or one fewer (`subfloor-adhesive-bench.mjs`, pinned by its test). Also fixed in `floor.mjs` (both
   editions and the payapps vendor copy): the count glued both plies of every doubled trimmer, joist doubled under
   a wall and stair header, against its own "doubled joists get one bead" rule, so a stairwell added 1 or 2 tubes.
   Not done: an adhesive field in the floor calculator's form (it takes `"adhesive": true` in the JSON) and a
   maker's coverage figure (no outside host reachable from the session).
   Anchor bolts: **front door 2026-12-03** (how-many-anchor-bolts). `how-many-anchor-bolts.html` (both
   editions): the foundation takeoff's `anchorBolts` count (each wall's sill cut into equal pieces no longer than
   the board, a bolt within 12 in of each piece end, the rest at most 6 ft apart, two minimum) on four houses: 30,
   30, 40 and 50 bolts on 16 ft plates; perimeter / 6 ft came up short on all 3,185 rectangular footprints swept
   (16 to 40 ft by up to 60 ft, 6 in steps), by 20 to 54% (33% median); perimeter / 6 + pieces is exact on only
   451; a per-piece table for 8 to 20 ft boards, each row checked against the engine; 12 ft plates took 42
   against 30 on a 28 x 40 ft house but 48 against 50 on a 36 x 60 (`anchor-bolts-bench.mjs`, pinned by its
   test). Not done: interior bearing sills and door breaks in the plate are not counted by the engine (the page
   says to add their pieces from the table).
   Subfloor sheets without a saw kerf: **done 2026-11-30** (subfloor-sheets). `floor.mjs` (both editions)
   charged the subfloor the lumber's 1/8 in kerf, so each staggered course's two 48 in half sheets took a
   sheet each and a 24 in rip strip took a whole sheet: 1 to 6 sheets over on the bench's 16 floors (33 for
   a 40 x 24 ft floor that is 30 sheets of area with no offcut). The subfloor kerf is now 0 unless typed;
   the example ranch's subfloor is 35 sheets, not 38, and the bid guide's 29, not 32. Front door:
   `subfloor-sheets.html` (`subfloor-bench.mjs`, pinned by its test). The roof's sample gave 44 sheets with
   or without the kerf; other roof shapes are not checked.
   Soffit hung across the overhang: **done 2026-12-01** (how-much-soffit-and-fascia). `eaves.mjs` (both
   editions) laid soffit only in courses parallel to the wall, so a 16 to 20 in overhang took two full
   courses of 12 in panel: up to 50% over the pieces-across count on the bench's 36 houses. `panelRun:
   "across"` cuts one piece the overhang deep per panel width of eave and packs them into stock panels; the
   calculator defaults to it. Front door: `how-much-soffit-and-fascia.html` (`soffit-bench.mjs`, pinned by its
   test): the square-foot rule ran short on 23 of 36 (up to 9 panels at 30 in), the plan perimeter short on
   fascia on 35 of 36. Not done: the engine's and the material list's default is still "along" (switching it
   moves pinned totals: a later run should flip it and re-pin; **done 2026-12-01**, soffit-across-default:
   `layoutEaves` hangs panels across unless `panelRun: "along"`, so the CLI, the material list, the
   priced list and the takeoff page all count across; the page gained a "Soffit panels hung" select,
   saved with the plan; both editions), no channel allowance off the piece length. What moved: 12 in
   overhangs within a panel (the Z outline 12 to 11 panels), 16 to 20 in overhangs up to a third fewer
   (the 16 in example gable 14 to 10, the 18 in hip 27 to 20); pins re-derived by hand in
   `eaves.test.mjs`, `page.test.mjs`, `materiallist.test.mjs`, `ventilation.test.mjs`, the bench's
   "along" column now asks for it by name; `eval-material-list-click.mjs` clicks the select.
2. **Engine as a package.** Move the pure modules (`engine.mjs`, `sheathing.mjs`,
   `roof.mjs`, `roofoutline.mjs`, `materiallist.mjs`, `dxf.mjs`) into a workspace package
   (`packages/takeoff`) with types, so the suite imports the same code the free page runs.
   No behaviour change; the tests move with them. Needs the owner's go-ahead because it
   adds a `package.json`.
3. **One house model in the suite.** A suite job gets a `plan` (this repo's JSON) beside its
   schedule of values. The material list's rows become estimate lines; the suite's own
   prices (not the 1-per-foot placeholder) price them; the estimate feeds the pay-app
   schedule of values, so a change order re-runs the takeoff and moves the billed amounts.
   **Part done 2026-12-01** (hand-off-estimating-revised-takeoff): payapps' estimate reads a re-run
   material list against the bid and turns the priced difference into the open bid's lines or a won
   job's pending change order (`apps/payapps/src/shared/takeoff-revision.ts`). The plan kept on the
   estimate, **done 2026-12-01** (takeoff-plan-on-job): `planlist.mjs` (`materialListFromPlan`) is the
   CLI's `--material-list` for a plan JSON as one pure function (CSV equal to the CLI's on seven plans
   covering every listed section, `planlist.test.mjs`; the CLI now imports `normalise` from it), and
   payapps keeps a plan on an estimate and re-runs it in the browser on a copy of these modules
   (`apps/payapps/scripts/sync-takeoff.mjs`, held to this source by its parity test). The plan edited inside the
   suite, **done 2026-12-02** (takeoff-plan-edit): walls, windows and doors, stud spacing and length in a
   form on the estimate, or the JSON, checked by a re-run before it is kept (payapps ROADMAP). Still to do:
   the plan on the won job's own page.
4. **Tenant rules.** Every stored plan, export and price list is per org
   (`c.var.tenant.orgId`, R2 keys under `orgs/{orgId}/`), with a cross-tenant test, as
   apps/grants does.
5. **Billing moves to the suite.** The suite's subscription ($149/month, `pro`) includes the
   export; the static page keeps selling the one-off for buyers without the suite. The
   suite's `BillingProvider` (Paddle, signed webhooks) replaces the licence key for its
   users.
6. **Roof depth that earns the per-report price.** In order of what the outline gap costs:
   - hips and valleys on any square-cornered all-hip outline: **done 2026-11-26**
     (`hiproof.mjs`: ridge, hip and valley lines and lengths for any square-cornered
     outline, from the contour moving in; checked against a brute-force L-infinity roof on
     300 random outlines). Rafters on these lines for outlines `decompose` cannot split:
     **done 2026-11-26** (`hipframe.mjs`: commons, hip jacks, valley jacks and cripples on
     each plane at the plate spacing, a common at every hip top, hips, valleys and ridge
     boards, in the lumber order and the material list; a rectangle matches `roof.mjs`'s hip
     roof exactly). The page takes an outline and draws its roof plan, lines and every rafter:
     **done 2026-11-26** (draw-the-lines-and-rafters-on-the-page: `roofplan.mjs`, the "outline"
     roof shape, a DXF fills the corners, framing in the lumber order and the material list,
     `eval-roof-plan-click.mjs`). The outline roof's sheathing in courses and a printable roof
     plan: **done 2026-11-26** (outline-roof-sheathing-courses: `outlinesheathing.mjs`, exact plane
     sections, a rectangle equals `roof.mjs`'s hip roof sheet for sheet, 120 random outlines
     covered point by point; eave sides dimensioned on the drawing, which the bid package prints).
     Hip offcuts into valley corners and narrow strips pooled across widths: **done 2026-11-26**
     (pool-the-narrow-top-course-strips-across-widths: a hip's triangle fills a valley corner of a
     course of the same band, by translation; narrow strips ripped first-fit decreasing across
     widths; 41 to 34 sheets on a 30 x 30 ft stair-step at 6:12, 9% fewer over 200 random outlines).
     End joints on rafters and staggered courses: **done 2026-11-26**
     (end-joints-on-rafters-staggered-courses: joints on `hipframe.mjs`'s rafter stations whose run
     covers the course, half-sheet lead on alternate courses, never on a rafter the course below used
     when another is in reach; 2.9% more sheets over 80 random outlines; joints behind valley fills
     listed to block). Blocks behind valley fills (and every other joint with no rafter) in the lumber
     order: **done 2026-11-26** (valley-fill-blocks-lumber-order: a nailer the course wide on two blocks
     between the rafters per joint, `sheets.blocks`, `outlineSheathingCuts`, in the board order and the
     material list from the CLI and the page; the stair-step's 6 by hand). Leftover hip offcuts start
     other courses' hip ends: **done 2026-11-26** (hip-offcuts-start-next-course: the triangle turned
     end for end in the sheet's plane fits a hip end of a course of the same band, the sheet there stops
     at the top length; valley corners first, kept only when a sheet is saved; 53 to 47 sheets on a 40 x
     28 ft hip roof at 6:12, 34 to 30 on the stair-step, 8.2% fewer over 200 random outlines, at the
     cost of a joint per start, usually blocked). A larger band's triangle cut down to fill or start a
     narrower (top) course: **done 2026-11-26** (larger-band-triangle-cut-down: the hip offcuts are all one
     shape, so one cut parallel to the long edge fits a narrower band; same-band first, deepest band first,
     kept only when it saves a sheet, `crossBands: false` turns it off; 18 to 17 sheets on a 24 x 12 ft house
     with a 12 x 2 ft wing at 6:12, 0.52% fewer over 199 random outlines, never more; one of the 200, a
     four-column, 89 in-column stepped outline at 6:12 with an 18 in eave, failed the planes' area check by 1.1 sq ft before and
     after this change: **fixed 2026-11-26**, outline-plane-depth-breaks below). The same reuse on `roof.mjs`'s
     rectangular hip roof: **done 2026-11-26** (hip starts and cut-down top-course starts, kept only when they save a
     sheet, starts that save nothing dropped; 39 to 33 sheets on a 20 x 40 ft 4:12 hip, 10.3% fewer over 4,978
     rectangles, never more). Weighing a start's blocks against the sheet it
     saves: **done 2026-11-26** (weighing-a-start-s-blocks-against-the-sheet: with the framing and both
     `roof.sheet.price` and `roof.sheet.blockedJointPrice` typed, `outlinesheathing.mjs` prices each layout as
     sheets x sheet price + joints with no rafter x blocked-joint price and keeps the cheapest, a tie keeping no
     starts; without both prices the count decides as before, and the note now says how many more joints the
     starts leave to block. The 30 x 30 ft stair-step at 6:12: 35 to 31 sheets for 6 to 16 blocked joints, kept at
     $25 a sheet and $5 a joint, dropped from $10. Over 200 seeded framed outlines at $25 a sheet, starts dropped
     on 1, 34, 139 and 197 at $5, $10, $15 and $25 a joint, sheets plus blocking 0.03%, 0.22%, 2.27% and 8.90%
     cheaper, never dearer; CLI plan key, no page field yet). The same weighing start by start: **done
     2026-11-27** (the-same-weighing-start-by-start-drop-the: `weighStartsOneByOne` bars one start at a time from the
     cheapest layout with starts and keeps a bar only when sheets plus blocking cost less, at most 48 re-layouts;
     the stair-step at $5 and $10 a joint keeps 12 of 14 starts, 31 sheets and 14 blocked joints instead of 16;
     over 200 seeded framed outlines at $25 a sheet, 1.26%, 1.38%, 0.57% and 0.12% cheaper than the whole-layout
     weighing at $5, $10, $15 and $25 a joint, never dearer, about 23 ms a roof instead of 7). Both prices
     on the page: **done 2026-11-27** (roof-sheet-prices-on-page: "Roof sheathing price per sheet" and "Price per
     blocked joint" under the "outline" roof shape; the page used to drop an opened plan's `roof.sheet`, so it never
     weighed; the fields fill from an opened plan and save into `roof.sheet`, checked in `eval-roof-plan-click.mjs`
     on the stair-step at $25 a sheet with $20 and $5 a joint);
   - outlines with angled sides (bays, 45-degree corners): **done 2026-11-27** for the squares, eave
     length and roof lines (angled-outline-roof-lines: `skeleton.mjs`, the straight skeleton of the mitred
     eave line; the same lines as `hiproof.mjs` on 300 random square-cornered outlines, turned and mirrored;
     a 45-degree bay by hand; invariants on 800 random angled outlines; `eval-angled-roof-click.mjs`). Rafters on
     the angled planes: **done 2026-11-28** (rafters-on-angled-planes: `planeFaces` in `hipframe.mjs` traces the eave
     sides and roof lines as a planar graph, each eave side's face is its plane; rafters square to their side, cut back
     by THICK / 2 over the sine of the angle at a hip or valley; 60 turned houses frame as they do square, 150 clipped and
     bay outlines checked end by end against the roof lines' heights; the faces also frame square-cornered outlines,
     identical to the L-infinity rule except where two collinear eave sides share the plane above a bump-out, which the
     old rule framed twice, rafters 4 in apart; `hipframe-angled.test.mjs`, `eval-angled-roof-click.mjs`). Sheathing
     courses on the angled planes: **done 2026-11-28** (angled-plane-sheathing-courses: `faceSection` in
     `outlinesheathing.mjs`, each plane's section at a depth from its traced face; turned rectangles, Ls and Zs sheathe
     piece for piece as square, framed joints and blocks the same; 120 clipped and 60 bay outlines covered point by point,
     areas checked; `outlinesheathing-angled.test.mjs`). The offcuts cut at angled hips and valleys reused: **done
     2026-11-28** (angled-hip-valley-offcuts: `runEnds` reads each run end's rate m, the plan inches it moves per inch
     of depth; offcuts pool by band and rate, so a triangle goes only to a corner of the same angle, by the same
     translation, turn and cut-down as at a square corner; the square-only layout is laid too and the cheaper kept. 40 x
     24 ft bay house at 6:12: 48 to 47 sheets; 100 seeded bay houses 3,678 to 3,581 sheets, 2.64% fewer; 100 clipped
     outlines 4,666 to 4,611, 1.18%; never more; `angled-offcut-bench.mjs`). Next: a DXF exterior loop with angled walls;
   - read the roof outline from a roof-plan layer in a DXF, not only from the exterior
     wall loop: **done 2026-11-27** (roof-outline-from-dxf-roof-layer: `roofdxf.mjs`, the outer
     boundary of the roof layer's lines, ridges and hips inside ignored; the overhang measured
     against the wall loop, one distance all round or refused side by side; moved in by the typed
     overhang with no wall loop; CLI `--roof-layer=`, `--eave-overhang=`, the page fills the outline
     and the overhang; `roofdxf.test.mjs`, `eval-roof-plan-click.mjs`). Gable rakes on the roof layer:
     **done 2026-11-27** (gable-rakes-dxf-roof-layer: `gableEnds` in `roofdxf.mjs`, a ridge run square
     into a side away from its corners and meeting another roof line marks a rake; eave and rake
     overhangs measured apart, `--rake-overhang=` with no wall loop; framed as the gable roof with its
     ends where drawn, `roofFromOutline`'s `gableEnds`, or as a hip when ridges are drawn and none
     ends on the eave line; the page fills the gable form). Next: checked on a real architect's roof
     plan once one with a licence we can keep turns up; a half-hip (gable at one end, hip at the other)
     and gable ends on the all-hip outline framing (`hipframe.mjs`) for outlines the gable model
     cannot split;
   - the IFC path returns no exterior loop on the Schultz model (0 exterior walls), so
     no roof outline and no wall sheathing there yet.
   - the dormer on the material list: **done 2026-11-28** (dormer-framing-guide: a "Dormer" section,
     the dormer's pieces bought from the plan's stock list by `optimizeStock`, its roof, wall and
     opening areas; a size with no board long enough stays as cut lengths; CLI and page CSV; the
     shed dormer's note no longer says an opening it framed is uncounted, and a dormer meeting the main
     roof more than 20 ft back says to check the main roof's run; the guide
     `docs/posts/2026-11-28-dormer-framing-takeoff-...` folds 12 thin dormer posts).
   - siding on the material list: **done 2026-11-26** (`materiallist.mjs` "Siding" section from
     `siding.mjs`: boards, battens, starter, corners, wrap, trim, flashing, tape, caulk, nails, net
     area; the payapps estimate import reads it as a "Siding" bid item, checked by hand on the
     sample house). Soffit and fascia on the material list: **done 2026-11-26**
     (soffit-fascia-material-list: a "Soffit and fascia" section from `eaves.mjs`: soffit panels,
     vented and solid when sized for intake, fascia, J-channel, frieze, soffit area and fascia
     length, priced only from typed prices; the CLI and the page's CSV both carry it). Gable-end
     siding from the framed roof: **done 2026-11-26** (gable-siding-from-roof-pitch: `siding.gables:
     "roof"` puts the roof's pitch on the two walls as long as the roof is wide, or on the walls
     `roof.gableWalls` and `wing.gableWall` name, and refuses an ambiguous plan with that fix; on the
     sample house the siding area goes from 939.83 to 1,070.50 sq ft, the two 4:12 triangles by hand;
     page select, CLI, material-list note, Chromium click check). Soffit and fascia under an outline-only
     roof: **done 2026-11-26** (soffit-fascia-outline-roof: `eaves.mjs` takes `outlineRoof`'s eave
     line, one eave run per side, no rakes; a rectangle matches the framed hip roof exactly, a Z
     outline's eight runs by hand; CLI `--eaves` and the material list). The band under the rake on
     the gable siding: **done 2026-11-26** (rake-band-gable-siding: `siding.rakeHeel`, the rake's
     underside above the plate, typed; a band that tall the length of every gable wall under its
     triangle, in the courses, columns, battens and wrap; page field, material-list note, Chromium
     click check). Vented soffit panels under an outline roof: **done 2026-11-26**
     (vented-soffit-panels-under-an-outline-roof-the: `layoutVentilation` reads `outlineRoof`'s
     footprint, every ridge less its end gaps and the whole eave line; a rectangle equals the framed
     hip roof, a Z outline by hand; CLI `--ventilation` and the `ventedPanelNfa` split under it). Vinyl siding accessories: **done 2026-11-30**
     (siding-lists-vinyl-accessories: `jChannel` round every window (head, sill, two jambs) and door (head, two
     jambs) and up both sloped edges of every gable triangle, spliced where a rake edge is longer than a piece;
     `undersillTrim` under each window (lap only); `insideCorners` posts full height, caulked both edges when caulk
     is on; Siding rows on the material list, budget prices `sidingJChannel`, `undersillTrim`, `insideCornerPost`,
     page fields and CLI keys; by hand in `siding.test.mjs`, the 40 x 28 ft guide house 224 ft of J-channel, 21
     pieces; `eval-material-list-click.mjs`). Next, if people ask: inside corners read from the plan's wall joints
     instead of typed.
7. **Proof before price.** Compare one exported list against a framer's or yard's real
   order on a real plan set the owner can share; until then the material list states what it
   counts and claims nothing about how close it is to a yard's order.

## Milestones

Ticked items are on `main`.

### 1. Wall framing (this venture)

- [x] Stud layout, openings (kings, jacks, header, sill, cripples), corner and
      tee backing, plate splices over studs with cap/top joint offset, layout
      self-check, cut list, cutting-stock order with LP bound and exact small
      groups, page, CLI, agent engine (2026-10-21).
- [x] **Sheathing** (2026-10-21, `sheathing.mjs`): vertical panels per wall from
      the start end, every joint on framing that runs the panel's height (a
      nailer is called out where an opening leaves none), cut-outs at openings,
      the sheet length chosen from the wall height, and the sheet order as a
      cutting-stock problem over 48 in strips pooled across walls, with its LP
      bound. Two courses (blocked horizontal joint) for walls taller
      than the longest sheet landed 2026-10-21. Horizontal panel orientation landed 2026-10-21 (courses, staggered end joints, blocked course joints). Corner overhang (`sheathing.overhang`, CLI `--overhang`, page tick box; the earlier wall's sheets run past its end by the next wall's depth; vertical sheets) landed 2026-10-21. Rim lap (`sheathing.rimLap`, CLI `--rim-lap=`, page field; vertical sheets) landed 2026-10-21. Cut-out reuse measured 2026-10-23
      (`cutout-reuse-bench.mjs`): on the sample house no panel fits a free-standing
      hole (vertical 0 of 38, 4 holes; horizontal 0 of 42, no interior holes), so
      there is nothing to build there; recheck on a real plan with large glazing.
- [x] **Blocking and fire blocking** (2026-10-21, `blockingRows` in `engine.mjs`):
      plan `blocking: {rows, fire}` adds evenly spaced flat-2x rows between
      neighbouring full-height studs, skips openings, and `fire` adds enough
      rows that no stud run passes 10 ft; they join the cut list and order.
      The page has the controls (rows, fire blocking; 2026-10-21, saved in plan files). Staggered blocks landed 2026-10-29 (`blocking.stagger`: alternate bays sit 1.5 in above and below the row line; fire-block rows allow for it; engine and plan files, not the page). Horizontal sheets need no nailers: end joints land on stud centres and every course joint gets joint blocks (checked with staggered rows and an opening 2026-11-01, `engine.test.mjs`).
- [x] **Corner plate laps** (2026-10-21, `plateLaps` in `engine.mjs`): top plate
      through one way, cap the other, piece lengths change, totals do not. Tee
      laps (2026-10-21, wall `tee: {wall, at, end}`): the partition's cap runs
      over the through wall's top plate and the through wall's cap is cut for it;
      page field "Butts into" landed 2026-10-21.
- [ ] **Advanced framing options.** Two-stud corners and ladder blocking at tees
      landed 2026-10-22 (plan `advanced`, page menu; measured on the example house:
      -4.5% order cost, README). Single top plate where framing stacks
      landed 2026-10-22 (`advanced.singleTopPlate`; no cap plate, tie count, -8.8% on the example house). Right-sized headers from a user-supplied table landed (`headers.mjs`; per-wall and per-stud tables 2026-11-01). Wall heat loss from the placed layout (UA, design BTU/h, seasonal kBTU from typed window/door U and degree-days) landed 2026-10-31 (`insulation.assembly.heat`; hand-arithmetic test; walls only; page fields landed 2026-10-31, source-tested only). Air leakage (typed ACH50, N-factor and volume; 0.018 x V x ACH50/N) landed 2026-10-31, hand test, page fields source-tested.
- [x] Deck framing (2026-10-30, `deck.mjs`, CLI `--deck`): joists, ledger or rims, dropped beam, posts, footings, decking rows, hardware count; hand-arithmetic tests, no real deck plan yet. Deck stairs landed 2026-10-30 (`deck.stairs` in the plan: `{width, tread, stringer, ...}`; total rise taken from the deck height; CLI only, hand-checked). Guard switch on the page card 2026-10-30. Picture-frame borders landed 2026-10-31 (`deck.border`, hand test). Deck stairs were already a page control (`dkStair`); the border select (`dkBorder`, 1 to 3 courses) landed 2026-10-31, source-asserted in `page.test.mjs` and click-checked in Chromium (16 x 12 ft deck, 1 course: 4 border boards).
- [x] **Gable walls** (2026-10-21, `layoutGable` in `engine.mjs`): wall `gable: {pitch}` (rise per 12 in), symmetric about the middle; studs cut to the long point of the angled cut, top and cap plates along the slope with joints over studs. Openings below the eave line landed 2026-10-21. Openings that rise into the triangle landed 2026-10-21 (header may top out above the eave line; cripples only where the roof clears it; a header that meets the slope at its lower end is rejected; engine and plan files, not the page). Sheathing the triangle landed 2026-10-22 (vertical sheets, own order). Single-slope shed walls landed 2026-11-04 (peak = wall length; hand test). Walls that step in height landed 2026-11-05 (`stepwall.mjs`, wall `steps: [{at, studLength}]`, CLI; each segment is a level wall with its own end studs, so a doubled stud at the step; hand-counted tests, no page, no real stepped plan; the tie between the two heights is not designed).
- [x] **Shop drawings** (2026-10-21, `drawings.mjs`): one printable sheet per
      wall (SVG elevation with member marks, dimension chain, parts table; CLI
      `--drawings`, page button). Per-panel weights and cut lists (plates trimmed to the panel) landed 2026-10-22 in the shop drawings. Sheathing weight on panels (gable walls too, 2026-10-29) and per-panel sheets landed. Sheathing sheet marks (green outlines with the sheet id on each wall sheet when sheathing is computed) landed 2026-10-31 (`drawings.mjs`, test-checked; gable walls draw none). A PDF without the browser landed 2026-10-27 (`pdf.mjs`, CLI `--pdf`, page button).

- [x] **Waste factors, measured** (2026-11-28, in the free edition `ventures/wall-framing-takeoff/`: `waste-bench.mjs`,
      `lumber-waste-factor.html`, served at /wall-framing-takeoff/; bets.md
      growth path "waste factors"): cutting waste of the stud-size order on three houses for four ways
      of buying (0.2 to 0.4% from every length with a cut plan, 18.9 to 29.8% with none), kept apart
      from the typed cull allowance; page figures pinned to the bench by `waste-bench.test.mjs`.
      Next, if people use it: the same split for sheathing sheets and siding. Roof sheathing on gable
      roofs: **done 2026-11-28** (roof-sheathing-sheets: `roof-sheathing-bench.mjs`, `roof-sheathing-sheets.html`
      in the free edition, 20 generated gable roofs counted against area / 32 + 10%, with a pitch factor
      table). Hip roofs wait on offcut reuse in the hip course count (today an upper bound).
      Siding count fix, 2026-11-28 (siding-waste-factor): measuring siding waste showed boards below the net
      wall area on some houses: a lap course a window only partly covered (its head or sill course) was split at
      the opening instead of notched and run on, and a vertical column the same. Fixed here and in the free
      edition (`siding.mjs`); 176 to 178 boards on the calculator's example house, 3 to 8 more boards on the three
      test houses; `siding.test.mjs` checks run x exposure >= net area on 200 random walls. The waste page
      itself waits until butt joints land on studs, so its figures would not understate waste.
      Butt joints on studs, **done 2026-11-30** (waste-factors-siding-butt-joints): `siding.joints: "studs"` in both
      editions (`studJointPieces`; every joint on a stud centre, none on the same stud as a joint in the course
      below; off by default), a "Butt joints" select on the free siding calculator, and the free edition's
      `how-much-siding.html` re-measured with `studs()` in `siding-bench.mjs`: 10.5% over net at 16 in centres,
      11.5% at 24 in, against 7.8% with joints anywhere; net + 10% short on 5 and 11 of 20 houses.
      Waste factors by material, **done 2026-12-01** (waste-factors-by-material): `construction-waste-factors.html`
      (both editions) puts the eleven measured pages side by side, each row against its rule of thumb, for the
      "construction waste factor" searches; it measures nothing itself, and `construction-waste-factors.test.mjs`
      checks every figure in a row appears on the page the row links to (a changed source figure fails it).
      The paid edition's `how-much-siding.html`, `siding-bench.mjs` and its test lacked the 2026-11-30
      joints-on-studs section; ported from the free edition. Not done: drywall, trim and flooring waste are
      not measured, so they are not on the hub.
- [x] **How to do a framing takeoff, worked** (2026-11-28, free edition: `takeoff-example.mjs`,
      `how-to-do-a-framing-takeoff.html`, a front-door guide for the "framing takeoff" searches):
      Open House Plans 1 taken off in six steps, 436 pieces to a 276-board order; every count pinned
      to the engine by `takeoff-example.test.mjs`.

### 2. Getting the house in without typing

- [x] (2026-10-29, `sketch.mjs`, page card; click-checked in Chromium; no move/resize or tracing yet) A browser plan editor: draw walls on a grid, drop doors and windows,
      emit the plan JSON (corners and tees detected from geometry).
- [x] DXF floor plans landed 2026-10-27 (`dxf.mjs`, CLI and page; centre lines, tees, openings from lines; hand-built files only, no real plan yet). Still open: IFC
      `IfcWall` / `IfcOpeningElement`, both parsed in the browser.
- [x] (2026-11-03, `ifc-engine/`, Rust CLI) IFC walls joined by
      `IfcRelConnectsPathElements`, openings hosted by `IfcRelVoidsElement` /
      `IfcRelFillsElement` and placed by their own body, material layers,
      straight runs merged. Checked against IfcOpenShell on two real models
      (Revit Duplex, ArchiCAD Schependomlaan; 0.0000 m on every extent).
      The WASM build behind the page's IFC upload landed 2026-11-03 and was
      run in Chromium on both real models 2026-11-04. A one-wall wood-framed
      teaching IFC (Swiss repo, licence unstated, not committed) read exactly
      2026-11-04, and showed the page dropping opening heights and sills (a
      sill-32 window framed as an 82.5 in door); fixed with `openingSizes`
      (`ifcwasm.mjs`, test in `ifcwasm.test.mjs`; property test on invented plans in `ifcwasm-fuzz.test.mjs`, 2026-11-04). Still open: clipping
      (ifc-engine plan, milestone 3) and a real US wood-framed model.
- [x] (2026-11-27, `planpdf.mjs`, page card; click-checked in Chromium on the invented sample sheet
      only) A vector plan PDF as the sketch underlay: sized by its printed scale (checked against its
      dimension strings, half-size prints caught), wall clicks snapping to its line ends. Still open:
      walls found without clicking (Next, item 2) and a real permit set.

### 3. The rest of the shell

- [x] Floor framing (2026-10-22, `floor.mjs`, CLI `--floor`): joist layout on a
      user-chosen spacing and size, optional beam that splits the runs, rim
      boards spliced over joists, blocking rows, subfloor sheets with joints on
      joists and staggered courses; lumber pooled into the wall order. Joist-end and rim nail counts and boxes from typed nails per end and rim spacing landed 2026-11-06 (`floor.joistEndNails`/`rimNailSpacing`, budget `floorNailBox`, hand tests only; hanger ends excluded). Roof framing nails (`fasteners.roofNails`: rafter toenails, ridge and collar tie end nails) landed 2026-11-06, hand tests only. Diagonal wall braces from wall length at a typed spacing landed 2026-11-06 (`fasteners.wallBracing`, hand tests only). Subfloor screw or nail boxes from joist and rim feet at a typed spacing landed 2026-11-06 (`floor.subfloorFasteners`, hand tests only); an edge and field split (`fastenerEdgeSpacing`, `fastenerFieldSpacing`, defaults 6 and 12 in: sheet ends and the front and back rim edges at the edge spacing, joist lines inside each sheet at the field spacing) landed 2026-11-06, hand tests only). Subfloor adhesive tubes from joist and rim feet landed 2026-11-05 (`floor.adhesive`, budget `floorAdhesiveTube`, hand-recomputed test, no page card, no real order). Not yet:
      joist hole and notch check landed 2026-10-31 (`floor.penetrations`, hand tests, no page); cantilevers landed 2026-10-31 (`floor.cantilever`, engine and CLI plan key, hand-counted; page field `Cantilever past the back support` the same day, click-checked in Chromium 2026-10-31: card, saved plan and the 8 ft refusal in `eval-browser-click.mjs`).
- [x] Roof (2026-10-22, `roof.mjs`, CLI `--roof`): gable roofs; rafter or truss count
      from a footprint and pitch (trusses as a purchased line), ridge, ceiling
      joists, collar ties, roof sheathing, underlayment and shingle squares.
      Underlayment cap nails (`roofing.underlaymentNailsPerSquare`, typed rate, `underlaymentNailBox` price) landed 2026-11-06, hand tests only. Ridge cap and starter nails (`roofing.capNailsPerFoot`, `roofing.starterNailsPerFoot`, added to the roofing nail total) landed 2026-11-06, hand tests only. Roof sheathing H-clips (`sheet.clips`, one per support bay along a long edge per sheet, `sheet.clipPrice`) landed 2026-11-06, hand tests only. Hip roofs landed 2026-10-22 (`shape: "hip"`: commons, hips, jacks, trapezoid and triangle sheathing). Cross wings with valleys (2026-10-22, `roof.wing`/`wing2`) and the page (2026-10-22) have since landed, see the README. Gable dormer framing quantities landed 2026-10-31 (`dormer.mjs`, CLI `--dormer`, plan `dormer`; closed-form geometry, hand-arithmetic tests, no page, no real dormer plan; opening in the main roof framed 2026-10-31 via `dormer.roofOpening`, hand tests). Shed dormers (`shape: "shed"`, `layoutShedDormer`, with front window and main-roof opening) landed 2026-10-31, hand tests. Dormer page fields (shape select gable or shed, roof-opening depth) landed 2026-10-31, clicked in Chromium (`eval-browser-click.mjs`). Main-plane sheathing shortened under a wing 2026-11-01 (hand test). Wing ridge height over its plates and below the main ridge reported 2026-11-01 (hand test). Splash blocks, one per downspout (`gutters.splashBlocks`, `splashBlockPrice`, budget line), landed 2026-11-06, hand test only. Gutter sealant tubes from joints (splices, caps, corner sides, outlets; `gutters.sealant`, `jointsPerTube`, `sealantPrice`, `gutterSealant` budget line) landed 2026-11-06, hand test only. Leaf guards, one section per gutter section (`gutters.leafGuards`, `leafGuardPrice`, `leafGuard` budget line), landed 2026-11-06, hand test only. Gutters and downspouts on an equal-pitch wing's eaves landed 2026-11-01 (`gutters.mjs`, hand-counted 1224 in run, same as the fascia). Attic ventilation (net free area to IRC R806.2, ridge and soffit vent counts) landed 2026-11-01 (`ventilation.mjs`, CLI `--ventilation`, hand tests, no page); vented soffit panels for that intake area (`eaves.ventedPanelNfa`, CLI plan with `--eaves` and `--ventilation`) landed 2026-11-04, hand test, no page). Not yet: a wing off a wing. The page has had front-window fields since 2026-10-31; a negative sill is rejected (2026-10-31).
- [x] Concrete block (CMU) wall calculator `cmu-calculator.html` and `cmu.mjs` (2026-11-06): blocks with waste, mortar bags, grout by cell and bond beam, vertical and bond beam rebar with laps, ladder joint reinforcement, from typed walls and openings; hand-arithmetic tests and FAQ figures pinned in `cmu.test.mjs` and `page.test.mjs`; rules of thumb (35 blocks per mortar bag, 0.45 void share) are inputs, no real masonry plan checked. Linked from every page.
- [x] Dormer calculator page `dormer-calculator.html` (2026-11-06): gable and shed dormer studs, rafters, valleys, jacks, window header and main-roof opening from typed width, eave height and pitches; FAQ figures pinned to `dormer.mjs` in `page.test.mjs`, loaded in headless Chromium over http (gable and shed); invented dormer, no real plan, no span or load check.
- [x] Foundation calculator page `foundation-calculator.html` (2026-11-06): concrete by pour, trucks with short-load warning, rebar, forms, gravel and vapor barrier from a typed footprint; FAQ figures pinned to the engine in `page.test.mjs`, loaded in headless Chromium; invented foundation, no code or engineer check. Linked from every page.
- [x] Floor joist and subfloor calculator page `floor-calculator.html` (2026-11-06): joists, centres, rim, blocking and subfloor sheets with offcut waste from a typed floor; FAQ figures pinned to the engine in `page.test.mjs`, loaded in headless Chromium; invented floors, no span check. Linked from every page.
- [x] Header size checker page `header-calculator.html` (2026-11-07): `headers.mjs` on a page; your own span table (the sample rows are made up, no code values), `auto` or hand-picked headers, UNDER flags, too-wide refusal; FAQ figures pinned in `page.test.mjs`, loaded in headless Chromium; no real code table or house. Linked from every page.
- [x] Door and window schedule page `opening-schedule-calculator.html` (2026-11-07): `openingschedule.mjs` on a page; typed walls and openings in, marks (D1, W1), counts, rough opening, unit size, header, sill height and a CSV out; FAQ figures pinned to the engine in `page.test.mjs`; invented walls, no real architect's schedule; loaded in headless Chromium 2026-11-07 (CSV download clicked, bad input refused, no page errors). Linked from every page.
- [x] Egress and safety-glazing screens on the door and window schedule (2026-11-30, door-window-schedule-fold; `codeChecks`, `nearDoorGlazing` in `openingschedule.mjs`): 2021 IRC R310.2 (sill over 44 in, rough opening under 20 x 24 in or 5 sq ft: "no"; 5 to 5.7 sq ft: "grade floor only"; else "check" the maker's net clear opening), R308.4.3 (rough opening over 9 sq ft, sill under 18 in, header over 36 in) and R308.4.2 (within 24 in of a door in the same wall, sill under 60 in), in the text, two CSV columns and the page. Figures read in a public code viewer 2026-11-30; hand-worked edges in `openingschedule.test.mjs`; customer post `docs/posts/2026-11-30-door-and-window-schedule-from-a-floor-plan.md`. Not read: the hinge-side case on an angled wall, glass in doors, the rules' exceptions, other code editions. Next, if people use it: the window type on the plan (hung, casement, slider), so a hung window's half-height clear opening can be screened too.
- [x] Framing nail calculator page `nail-calculator.html` (2026-11-06): nails per connection, waste and boxes from typed walls and nailing schedule; FAQ figures pinned to the engine in `page.test.mjs`, loaded in headless Chromium; invented walls, no real engineer's schedule. Linked from every page.
- [x] Foundation quantities (2026-10-24, `foundation.mjs`, CLI `--foundation`): footing, stem wall and slab (or a monolithic slab with thickened edge) concrete from closed-form geometry, trucks and short-load warning, rebar with lap splices and weight, form area and plywood, gravel base, vapor barrier. Hand-arithmetic tests only. Corner L-bars landed 2026-10-28 (`cornerBars`, page select; hand-arithmetic test). Anchor bolt spacing and end distance on the page 2026-10-27. Piers and columns (pads, columns, mat and vertical bars) and stepped footings have landed (hand tests). Pier bearing check landed 2026-10-31 (`piers[].load` with `soilBearing`: pressure, pass or fail, minimum pad; typed service load and soil figure, hand test). A walkout stem (`stem.walkout`: wedge of taller wall along one side, volume, forms and verticals, hand test) landed 2026-10-31. A walkout footing that steps with the grade landed 2026-10-31 (`stem.walkout.maxStepRise`: equal steps no taller than the figure, riser concrete, a 1:2 slope note; hand test, no page, no real plan). Not yet: checking against a real foundation plan.
- [x] Plumbing rough-in quantities (2026-11-06, `plumbing.mjs`, CLI `--plumbing`, budget section): typed per-fixture drain, vent, hot and cold runs become pipe sticks, PEX coils, traps, stops and fittings. Hand tests only; no sizing or vent-distance check; not compared with a real plumber's takeoff.
- [x] Water supply pipe sizing (2026-11-12, `supplysize.mjs`, page `water-supply-sizing-calculator.html`): Hunter's 99% rule computed exactly by binomial convolution, Darcy-Weisbach/Colebrook loss, smallest size within a velocity limit, greedy upsizing until every fixture keeps the typed pressure. Checked against brute-force enumeration, Monte Carlo and an independent pressure walk. Not compared with code fixture-unit tables or a real plumber's sizing; no CLI flag or `plan.plumbing` hookup yet; drain (DWV) sizing and vent distances still unchecked.
- [x] HVAC duct rough-in quantities (2026-11-06, `hvac.mjs`, CLI `--hvac`, budget section): typed per-room supply and return runs, trunk length and outlets become trunk sticks, flex rolls, boots, registers, grilles, fittings, supports and tape. Hand tests only; no Manual J/D, sizing or airflow check; not compared with a real contractor's takeoff; no page.
- [ ] Interior: drywall sheet counts per wall and ceiling landed 2026-10-24 (`drywall.mjs`, CLI `--drywall`, hand-count tests; joints not on studs, no page). Wall-cavity insulation bags landed 2026-10-24 (`insulation.mjs`, CLI `--insulation`, cavity measured from placed members; hand-arithmetic tests, no page). Joints on studs landed 2026-10-26 (walls; page control `Wall end joints` 2026-10-27). Insulation bags (wall, rim, attic) are in the budget from 2026-10-27. Trim (baseboard, casing boards) landed 2026-10-28 (`trim.mjs`, CLI `--trim`, budget lines; hand tests, no page). Shoe moulding landed 2026-10-29 (`trim.shoe`, own stock, hand test). Trim page controls for shoe moulding and scarf overlap landed 2026-10-29 (click-checked in Chromium 2026-11-01: card text and saved plan in `eval-browser-click.mjs`). Ceiling joints on joists landed (`ceilingJoistSpacing` / `ceilingJoistsFromRoof`).

- [x] Finish flooring orders (2026-11-05, `flooring.mjs`, CLI `--flooring`): plank boxes, tile with thinset and grout, carpet strips with pad and tack strip, from typed room rectangles; hand tests only; in the budget and on flooring-calculator.html since; `carpet.rollDirection: "best"` (2026-11-05) tries the roll across the long side too and keeps the fewer linear feet (14 x 13 ft: 27 ft, not 29, hand-checked); no real flooring order checked.
- [x] Exterior siding, house wrap and corner boards (2026-10-28, `siding.mjs`, CLI `--siding`, budget lines; hand tests; page card, browser-checked on the example house). Soffit, fascia and J-channel landed 2026-10-28 (`eaves.mjs`, CLI `--eaves`, hand tests, no page). Gable triangles, window and door trim and vertical siding have since landed (see the README); openings that rise into a gable triangle cut its courses from 2026-11-01 (hand test). Not yet: a real siding order.

### 4. Time and money

- [x] Quantities x the builder's own unit prices -> a budget that ties every
      line to the model (2026-10-24, `budget.mjs`, CLI `--budget`, plan `prices`):
      lumber lines are the cutting-stock order's cost, sheets/bundles/concrete/rebar
      are the model's counts times typed prices, tax and contingency stack, and a
      quantity with no price is listed as unpriced, never guessed. Labor lines (typed `labor*` rates), the page and a CSV (page button; CLI `--budget --csv`, 2026-10-27) have landed.
- [x] A new-home schedule (2026-10-24, `schedule.mjs`, CLI `--schedule`, plan key
      `schedule: {start, crews, activities: [{id, name, days, after, crew, lag}], slips: [{id, days}]}`):
      critical path over the builder's own activity list and durations (forward and
      backward pass, slack, cycle and unknown-predecessor errors), weekdays only, `lag`
      for cure time and inspection waits, serial greedy crew levelling, and what a
      slipped activity does to the finish date. No durations are shipped. Hand-checked
      networks in `schedule.test.mjs`. Holidays and typed weather days landed 2026-10-29 (calendar dates only). Durations from takeoff quantities and a typed production rate landed 2026-10-31 (`per`/`rate`, CLI, hand tests). Page `schedule-calculator.html` (editable JSON, text report, bar chart; clicked in Chromium) landed 2026-10-31. Per-crew days off (`crewOff`, a resource calendar: work pauses on them, levelled dates; hand tests) landed 2026-10-31. Per-activity `notBefore` dates (start no earlier than a delivery, permit or long-lead order; hand tests, also under crew levelling) landed 2026-10-31. A spreadsheet export (`scheduleCsv`, CLI `--schedule --csv`, a Download CSV button on the page) landed 2026-10-31 (unit test on a hand-made schedule; the button is click-checked in Chromium in `eval-schedule-click.mjs`, download named `schedule.csv`, re-checked 2026-11-03). A contract-completion date field on the page (days late or to spare, via `deadline`) landed 2026-10-31, clicked in Chromium in `eval-schedule-click.mjs`. Schedule risk landed 2026-10-31 (`risk.mjs`, CLI `--risk`: a seeded Monte Carlo over `min`/`days`/`max` ranges giving P50/P80/P90 finish, chance of the deadline and a criticality index; hand-checked triangular draws and serial-chain bounds in `risk.test.mjs`; page field "Day ranges for risk" (`id=min-max`) landed 2026-10-31, clicked in Chromium in `eval-schedule-click.mjs`; ranges are yours, draws are independent). Per-activity `cost` with spend and cumulative spend by month (a draw-schedule view; even spread over levelled days; hand test, text and CSV; weekly spend chart on the page 2026-11-01, clicked in Chromium) landed 2026-10-31. Draw terms landed 2026-11-01 (`draw: {lagDays, retainagePct, releaseLagDays}`, page field `id=dr`, clicked in Chromium: the deepest gap between cash paid out and cash received, with retainage released after the last day; hand-checked in `schedule.test.mjs`; terms are typed, no lender's rules shipped). Order-by dates for long-lead items (`procurement.mjs`, CLI `--orders[=today]`, plan `schedule.orders`; lead times typed, hand-counted tests) landed 2026-11-05; page fields "Long-lead orders" and "Today" on schedule-calculator.html 2026-11-05, clicked in Chromium (`eval-schedule-click.mjs`). Not yet: weather forecasts, a real builder's list and rates.
- [x] Change orders (2026-11-01, `compare.mjs`, CLI `--compare=revised.json`): two plans priced each with its own `prices`, then the budget difference by line and section, lines priced on one side only listed rather than netted; hand-made budgets and a 16 in vs 24 in spacing case in `compare.test.mjs` (no page yet).
- [x] Bid leveling against the model's quantities (2026-10-28, `bidlevel.mjs`, CLI `--level-bids`, plan key `bids`; hand-made bids only, no real sub's bid checked, no page) Standalone page `bid-leveling-calculator.html` landed 2026-10-31 (clicked in Chromium, made-up sample). (siblings:
      `bid-leveling-worksheet`, `estimate-maker`).

### 5. Research threads

- [ ] How much does an optimised order save over the allowance methods
      builders use? Needs real plans (public permit sets or open house plans
      with a permissive licence) rather than our invented house.
      Measured on two generated houses 2026-10-28 and at 16 vs 24 in o.c. 2026-11-01 (`allowance-bench.mjs`, README): +2 to +25% at 16 in, +16 to +27% at 24 in. Run on the real Schultz Residence floors 2026-11-08 (README): per-foot rule +3.1%, on-centre rule +24.7% over the counted order at 16 in. Left open for a builder's actual order.
- [x] Advanced framing's material savings, measured on the same models with
      the same engine (2026-10-29, `advanced-bench.mjs`: all details + 24 in spacing -24 to -26% lumber cost on two houses; README; lumber only, no code check; run on the real Schultz floors 2026-11-08: -23.5 / -27.8 / -26.9% for all three + 24 in).
- [x] Panelised vs stick framing, from piece counts (2026-10-29, `panelised-bench.mjs`: members handled, saw cuts and site nails; no labour rate; two generated or invented houses, no real time study; README). Not yet: a real crew's time study to turn counts into hours.
- 2026-11-01: stair stringer bearing (`stringerCheck.bearingFcPerp`, psi, and `bearingLength`, in, 3.5 unless typed; typed from the lumber table, none shipped): the end reaction over stringer thickness x bearing length is reported as `fcPerp` and warns above the typed allowable. Hand sums in `stairs.test.mjs` (277.8 lb over 1.5 x 3.5 in: 52.9 psi; over 1 in: 185.2 psi); the notch at the support, bearing on a ledger vs a slab and the connector's own table are not checked, no page field.
- 2026-11-01: stair stringer minimum bearing length (`stringerCheck.minBearingLength`, in = end reaction / (thickness x typed Fc-perp)), in the text report. Hand sum in `stairs.test.mjs` (277.8 lb / (1.5 x 425 psi) = 0.436 in). No page field, no real stair checked.
- 2026-11-01: stair stringer minimum throat (`stringerCheck.minThroat`, `minThroatGoverns`): the smallest section depth passing bending, shear and deflection at the typed loads, in the text report. Hand sums in `stairs.test.mjs` (bending 4.811 in governs; deflection 4.629 in; shear 1.54 in). No page field.
- 2026-11-01: the standalone stair page (`stair-stringer-calculator.html`) gained an optional "Check the stringer" section (typed live/dead load, Fb, Fv, E, optional Fc-perp; skipped unless the five are typed). Checked in headless Chromium over http (base page has no check; typed figures give 1276 of 900 psi bending, 6.12 in minimum throat, 0.41 in bearing, same as the engine). Click-checked 2026-11-01 by `eval-stair-click.mjs` (no check until all five values typed; Fc-perp adds the bearing line; clearing a field removes it).
- 2026-11-01: budget labor lines for siding and house wrap (`laborSidingSqFt`, per sq ft net of openings) and trim (`laborTrimFoot`, per foot of baseboard, shoe and casing), typed rates only, `budget.test.mjs`. No real contractor rates; CLI/plan key only, the page's price box accepts the names but has no labelled field.
- 2026-11-01: budget labor lines for eaves (`laborEavesFoot`, per foot of eave plus rake) and gutters (`laborGutterFoot`, per foot of run), typed rates only, `budget.test.mjs`. No real contractor rates; plan key only, no page field.
- 2026-11-01: budget labor line for hold-downs and plate straps (`laborHoldDown`, per piece, typed rate only), `budget.test.mjs` (hand product check). No real contractor rate; plan key only, no page field.
- 2026-11-01: budget labor line for stairs (`laborStairRiser`, per riser, both flights of a landing stair counted; typed rate only; click and unit tests in `budget.test.mjs`)
- 2026-11-01: budget labor line for wall sheathing (`laborWallSheet`, per sheet, typed rate only), `budget.test.mjs`. No real contractor rate; plan key only, no page field.
- 2026-11-01: the page's budget price box help now lists every price name the engine reads (it omitted the siding, trim, eaves, gutter, sheathing and hold-down labor rates and 30 material names); `budget.test.mjs` fails if a name is missing from `index.html`. Still a plain textarea, no labelled fields.
- 2026-11-03: budget lines carry `priceKey`, and the page has a price sheet (`priceSheet()` in `budget.mjs`): one labelled box per price the plan still needs, with qty and unit, kept in step with the text area (unit test; `eval-pricesheet-click.mjs` in Chromium). No contractor has used it yet.
- 2026-11-01: the budget now has a Deck section (`budget.mjs`): the deck's own pressure-treated order, footing concrete bags (`deckConcreteBag`), screw boxes (`deckScrewBox`) and a typed labor line (`laborDeckSqFt`, per sq ft of deck); ties checked against `layoutDeck` in `budget.test.mjs`. No real deck plan or contractor rate; plan key only.
- 2026-11-01: the budget price box gained an "Add a price line" picker (every price name the engine reads; appends `name, ` once). Click-checked in Chromium (`eval-browser-click.mjs`, 0 page errors).
- 2026-11-01: budget labor line for stairs (`laborStairRiser`, per riser across every flight, typed rate only; unpriced when no rate), `budget.test.mjs` (14 risers x 40 = 560 by hand). Page price list and picker carry the name. No real contractor rate.
- 2026-11-01: budget prices stair connectors (`stairConnector`) and solid riser boards (`stairRiserBoard`); removed a duplicated stairs labor line (two sessions landed it, so labor was counted twice). Test in `budget.test.mjs`. Rails still unpriced.
- 2026-11-01: budget prices the handrail run (`handrailFoot`, per linear foot, typed price only; test in `budget.test.mjs`). Guard rail boards are in the lumber order. No real rail catalogue.
- 2026-11-01: budget prices stair balusters (`stairBaluster`), guard posts (`stairRailPost`) and handrail wall brackets (`handrailBracket`) from the rail layout, each typed price only; test in `budget.test.mjs`. Rail lumber was already in the cutting-stock order. No real rail order or prices.
- 2026-11-01: budget prices drywall finishing from the engine's own counts: screws (`drywallScrewThousand`, per 1,000), tape rolls (`drywallTapeRoll`), joint compound pails (`drywallCompoundPail`) and corner bead sticks (`cornerBeadStick`), each only when a price is typed; page help and picker carry the names. `budget.test.mjs`. Compound and screw rates are the engine's typed defaults, not measured; no real drywall order.
- 2026-11-01: budget prices the dormer (`dormerBoardFoot`, per board foot of the dormer's listed framing parts, no stock-length waste; `dormerRoofSqFt`, per sq ft of dormer roof), typed prices only; hand sums in `budget.test.mjs`. The dormer was the one framing engine the budget ignored. No real dormer or price; page picker/help carry the names.
- 2026-11-01: budget labor line for the dormer (`laborDormerSqFt`, per sq ft of dormer roof, typed rate only; unpriced without a rate), `budget.test.mjs` (50 x 7 = 350 by hand). Page price list and picker carry it. No real contractor rate.
- 2026-11-01: the budget reports cost per sq ft of floor framed (`perFloorSqFt` = total / the floor model's subfloor area, one level; partial while lines are unpriced; text and JSON). Test in `budget.test.mjs`. Not a per-house-area figure for multi-level plans.
- 2026-11-01: budget sections report their share of the priced lines (`sections[].share`, percent, before tax and contingency; text subtotals show it). Test in `budget.test.mjs`.
- 2026-11-01: the budget reports whole-budget cost per linear foot of wall (`perWallFoot` = total / `summary.wallFeet`; partial while lines are unpriced; text and JSON). Test in `budget.test.mjs`. A ratio of everything over wall length, not a wall-only cost; no real bid to compare.
- 2026-11-01: schedule draw terms take a typed `markup` (`draw: {markup: 0.25}`): each day's spend is billed at cost x (1 + markup), so the float and retainage reflect what the builder invoices (overhead and profit included), not bare cost. Hand-checked in `schedule.test.mjs` (1000 a day, 1.25x, 10% retainage: 250 held). Engine and CLI plan key only, no page field; the markup is typed, not read from the budget's bid.
- 2026-11-01: schedule page field `Markup on draws` (`id=mk`, percent; needs draw terms): sends `draw.markup`; clicked in Chromium in `eval-schedule-click.mjs` (25% shows "billed at cost +25.0%", a negative is refused). Engine slice from the entry above; no lender rules shipped.
- 2026-11-01: the budget reports the labor share of the cost total (`laborPct`, labor over cost before overhead and profit; null with no labor; partial while lines are unpriced), text and JSON. Test in `budget.test.mjs`. A ratio of typed rates, not a benchmark.
- 2026-11-01: heat loss reports yearly fuel and cost per typed heating system (`insulation.assembly.heatingSystems: [{name, efficiency, unitBtu, pricePerUnit}]`; needs `heatingDegreeDays`; text report and JSON). Hand-checked in `insulation.test.mjs`. No prices or efficiencies shipped; plan key only, no page field.
- 2026-11-01: standalone page `change-order-calculator.html` for the change-order diff (`compare.mjs`): type budget lines before and after (section, item, unit, qty, amount), see added, removed and changed lines with differences; lines priced on one side are listed, not netted. Clicked in Chromium (`eval-change-order-click.mjs`: sample diff, -252.00 total, unpriced line, bad JSON) and FAQ/hand-sum test in `page.test.mjs`. Lines are typed by hand; the page does not run the takeoff on two plans (that is CLI `--compare`).
- 2026-11-01: customer proposal (`bidletter.mjs`, CLI `--proposal`): the budget as a scope-and-price letter with markup hidden in the section prices, typed exclusions and terms, refused while any line is unpriced. Hand tests only; no page; no real proposal checked.
- 2026-11-01: the budget reports the bid price per linear foot of wall (`bidPerWallFoot`, whole bid over `summary.wallFeet`; only when overhead or profit lifts the bid above cost; text and JSON), the bid-side twin of `perWallFoot`. Test in `budget.test.mjs`. A whole-bid ratio, not a wall-only price; no real bid to compare.
- 2026-11-01: the page gets the customer proposal card and `allowance Name, amount` price lines (saved in the plan). Same `bidletter.mjs` and `budget.mjs` as the CLI, so no new arithmetic; clicked in Chromium (`eval-browser-click.mjs`). No real builder's proposal compared.
- 2026-11-01: budget labor line for setting doors and windows (`laborOpening`, per framed opening; count = king studs / 2 at first, which undercounted openings sharing a king; since 2026-11-04 one per distinct header span; typed rate only), `budget.test.mjs` (12 x 85 = 1020 by hand on the sample house). Page price list and picker carry it. No real contractor rate.
- 2026-11-01: the customer proposal takes a typed payment schedule (`proposal.payments: [{name, pct}]`, must add to 100%; last milestone absorbs cent drift; text and JSON). Hand sums in `bidletter.test.mjs`. No lender or state deposit limits shipped; plan key only, no page field.
- 2026-11-01: the page's customer proposal gained "Open printable page" (`proposalHtml` in `bidletter.mjs`: self-contained HTML, typed text escaped, no script, for print or save-as-PDF). Hand test in `bidletter.test.mjs`; the button was click-checked later the same day (`eval-browser-click.mjs`: popup opens with client, allowance and exclusion, no script, 0 page errors).
- 2026-11-01: `how-many-studs-for-a-wall.html` gained a visible FAQ (4 questions, figures from the page's own worked example) with matching `FAQPage` JSON-LD; `page.test.mjs` checks visible text equals the structured data.
- 2026-11-01: the page's customer proposal card gained a "Payment schedule" box (one `name, percent` per line, must add to 100; sends `proposal.payments`). Same `bidletter.mjs` arithmetic as the CLI; clicked in Chromium (`eval-browser-click.mjs`: Deposit 30 / Final 70 appear in the preview, 0 page errors). No lender or state deposit limits shipped.
- 2026-11-01: seeded fuzz test for the floor framing engine (`floor-fuzz.test.mjs`, 300 random floors: refused with a reason, or joists within the longest board, rims covering the width, sheets bought, cuts listed). Invariants only; no real floor plan.
- 2026-11-01: seeded fuzz test for the roof framing engine (`roof-fuzz.test.mjs`, 300 random gable and hip roofs: refused with a reason, or sheathing courses add to the slope, sheets and squares positive, cut list and text build). Invariants only; no real roof plan.
- 2026-11-01: seeded fuzz test for the schedule engine (`schedule-fuzz.test.mjs`, 300 random networks: dependencies and lags honoured, slack never negative, crews never over head count, cash flow adds to cost; injected cycles refused). Breaking the levelling lag makes it fail. Invariants on invented networks only; no real builder list.
- 2026-11-01: seeded fuzz test for the drywall engine (`drywall-fuzz.test.mjs`, 300 random sheet lengths, ceilings, steps, joist spacings: refused with a reason, or sheets bought cover the net area, band sheets add up, finishing positive, text builds). Invariants on invented settings only; no real drywall order.
- 2026-11-01: attic ventilation in the budget (`ridgeVent` per piece, `soffitVent` and `rafterBaffle` each, typed prices or the ventilation plan's `ridgePrice`/`soffitPrice`; Roof section, unpriced when no price). Counts come from `--ventilation`; hand product in `budget.test.mjs`. Plan and CLI only (price names added to the page's help text); no real vent product or order checked.
- 2026-11-01: seeded fuzz test for the trim engine (`trim-fuzz.test.mjs`, 300 random stock lengths, scarf, reveal, waste, sides: refused with a reason, or boards bought cover the cut feet, text builds). Invariants on invented settings only; no real trim order.
- 2026-11-01: seeded fuzz test for the ventilation engine (`ventilation-fuzz.test.mjs`, 300 random gable and hip roofs and vent settings; 74 laid out valid roofs: label area provided meets the area required, ridge used never exceeds the ridge that exists, pieces cover the feet, no negative counts, a soffit that cannot hold its units says so, text builds). Invariants on invented settings only; no real vent order.
- 2026-11-02: seeded fuzz test for the eaves and gutters engines (`eaves-gutters-fuzz.test.mjs`, 400 random gable and hip roofs: refused with a reason, or stock covers the runs, caps, hangers, downspouts and corners are consistent, more waste never gives fewer pieces). Halving the end-cap count makes it fail. Invariants on invented settings only; no real soffit or gutter order.
- 2026-11-02: seeded fuzz test for the concrete engine (`slab-fuzz.test.mjs`, 400 random slabs, footings and piers: refused with a reason, or volume equals an independent geometry sum, ready-mix order covers the volume within one quarter yard, bags cover it, the short-load flag matches, more waste never orders less). Changing the bag rounding from ceiling to floor makes it fail. Invariants on invented settings only; no real pour or mix ticket.
- 2026-11-02: seeded fuzz test for the dormer engines (`dormer-fuzz.test.mjs`, 400 random gable and shed dormers with windows and roof openings: refused with a reason, or every part has a positive count and length, cheek run and ridge match the closed forms, commons and jacks come in pairs, text builds). It found a real defect: a cripple under 1/32 in was listed as a 0 in part because the length guard ran before rounding to 1/16; `dormer.mjs` now guards the rounded length. Invariants on invented dormers only; no real dormer plan.
- 2026-11-02: seeded fuzz test for shop panelizing (`panels-fuzz.test.mjs`, 120 random two-wall plans, limits 4 to 24 ft: panels tile the wall, every cut clears every framing member, each member sits in exactly one panel, widths respect the limit or are flagged, plates trimmed, finite weights, a doubled limit never needs more panels). Letting cuts fall through members makes it fail. Invariants on invented plans only; no real panel shop.
- 2026-11-02: seeded fuzz test for bid leveling (`bidlevel-fuzz.test.mjs`, 300 random scopes and bids: totals add up, additions never negative, leveled never below bid, unpriceable gaps listed as unleveled and priceable ones not, lowest fields agree, deterministic, looser tolerance never flags more). Negating the shortfall addition makes it fail. Invented scopes and bids only; no real bid set.
- 2026-11-02: seeded fuzz test for header sizing (`headers-fuzz.test.mjs`, 300 random span tables and openings: auto openings get the first row covering their width and its plies, input never mutated, openings wider than the table refused, hand picks kept and "under" notes match the lighter-than-table rows). Making the row search skip the exact-fit row makes it fail. Invented tables only; no real code span table.
- 2026-11-02: seeded fuzz test for soffit, fascia and J-channel (`eaves-fuzz.test.mjs`, 300 random gable, hip and cross-wing roofs: finite counts, stock covers the fascia feet and soffit area, cost is only the typed prices, a 20% waste never shrinks an order, hips have no rakes, text renders). Making waste shrink the order makes it fail. Invented roofs only; no real soffit order.
- 2026-11-02: seeded fuzz test for the change-order diff (`compare-fuzz.test.mjs`, 300 random budget pairs with unpriced lines and "(N lengths)" lumber names: a budget against itself shows nothing, swapping the plans negates every quantity and priced difference, totals and section deltas equal after minus before, half-priced lines are listed not netted). Flipping the amount difference to a sum makes it fail. Invented budgets only; no real change order.
- 2026-11-02: the budget lists typed prices that changed nothing (`ignoredPrices` in the JSON, a line in the text report), with the nearest price name it reads when one is within three edits. Before this a misspelt name (`laborWallFoo`) was a silent zero and an understated bid. Test in `budget.test.mjs`; the whole venture suite passes (623 tests). A name the plan has no quantity for (a deck rate with no deck) is listed too, worded to say so.
- 2026-11-02: seeded fuzz test for the customer proposal (`bidletter-fuzz.test.mjs`, 300 random budgets with hostile typed text: rows and payment milestones add to the price in cents, unpriced lines and payment schedules not adding to 100 are refused, a stated gap when partial, no cost words, typed markup never reaches the printable HTML). Removing the cent-drift fix makes it fail. Invented budgets only; no real proposal.
- 2026-11-02: seeded fuzz test for the schedule risk Monte Carlo (`risk-fuzz.test.mjs`, 200 random networks with min/max ranges plus 2,000 triangular draws: refused with a reason, or percentiles in order inside [min, max], the finish never beats the sum of every maximum, a serial chain's finish never falls below its summed minimums and every activity on it is critical, chances and criticality indexes in range, same seed reproduces, text builds). Widening every maximum by 2 days in `risk.mjs` made it fail (checked, then reverted). Invariants on invented networks only; no real builder's ranges.
- 2026-11-02: seeded fuzz test for DXF import (`dxf-fuzz.test.mjs`, 300 random drawings with random units, stray lines on door, window and note layers, truncated and mangled text: never throws, or refused with a reason, or walls have finite positive lengths, every opening sits inside its wall and the takeoff runs on the plan). It found a real defect: a door or window line overhanging the end of its wall (or longer than the wall) produced an opening past the wall end; `dxf.mjs` now trims it to the wall and adds a note. Invented drawings only; no real architect's DXF.
- 2026-11-02: seeded fuzz test for IFC import (`ifc-fuzz.test.mjs`, 300 random IFC files with rotated storey placements, Axis walls, doors and windows, metre/millimetre/foot units, some mangled or cut off: never throws, refused with a reason, or walls finite and positive, openings inside their wall, takeoff runs, and an unmangled file's walls add up to the drawn perimeter within 2%). Dropping the placement-direction normalisation makes it fail (checked, then reverted). No defect found. Invented files only; no real architect's IFC.
- 2026-11-02: seeded fuzz test for the plan editor model (`sketch-fuzz.test.mjs`: 200 random 40-step edit sequences of draw, open, drag, slide, resize and delete, plus 400 hostile stored-JSON restores; ids unique, walls over 1 in, openings inside their wall and apart, refused edits change nothing, plans run the takeoff). It found a real defect: snapping an opening to 1/16 in could push it up to 1/32 in past the wall end, and the reload check (0.01 in) then silently dropped that opening from a saved drawing. `snapOffset` in `sketch.mjs` now rounds down in that case. Invented drawings only.
- 2026-11-02: seeded fuzz test for ganged openings (`ganged-fuzz.test.mjs`, 300 random walls with mixed kinds, heights, headers and jacks, shuffled input: the plan is never mutated, openings stay sorted, the covered span is unchanged, only same kind/height/header openings merge, `ganged` counts match what was merged, one note per removed opening, ganging twice changes nothing). Shortening a merged width by 1 in makes it fail (checked, then reverted). No defect found. Invented walls only; no real ganged window order.
- 2026-11-02: seeded fuzz test for the drawing-set PDF (`pdf-fuzz.test.mjs`, 150 random plans with hostile labels and wall names and random panel limits: the PDF builds, header and trailer are right, xref offsets land on each object, stream lengths equal their bytes, every text operand is a balanced Latin-1 string, no NaN or undefined; textWidth finite and monotone). Removing the parenthesis escaping makes it fail (checked, then reverted). No defect found. Invented plans only; no real shop drawings.
- 2026-11-02: seeded fuzz test for the CLI (`cli-fuzz.test.mjs`, 200 runs of random flag mixes over sample plans with junk lengths, wrong types and cut-off JSON: `main` never throws, always returns exit code 0, 1 or 2 and a string). No defect found. Invented plans only; no real plan file.
- 2026-11-02: usage counter (`usage.mjs`) stored garbage strings for event names equal to Object.prototype keys (`constructor` saved as a function's source plus "11"); counts now use own properties only. Test in `usage.test.mjs`.
- 2026-11-02: seeded fuzz test for the usage counter (`usage-fuzz.test.mjs`, 300 random record/opt-out/opt-in sequences with prototype-key event names: counts equal the events recorded while not opted out, an opted-out visitor has no counters, hostile stored JSON and a store that throws never crash, do-not-track stops counting, an opt-out survives a fresh page load). Making the stored opt-out key unread makes it fail (checked, then reverted). No defect found. Every engine module now has a fuzz test.
- 2026-11-02: the CLI names misspelt top-level plan keys (`planKeys.mjs`): a key the engines never read that is within two edits of one they do (`studSpaceing` for `studSpacing`) puts a "did you mean" note above the text report; JSON output is never prefixed. Before this the typo silently used the 16 in default and gave a wrong stud count. Tests in `planKeys.test.mjs` (35 with the CLI suites); the full venture suite passed 649 before the change. Far-off extra keys (notes, client) are left alone; not a schema, and plan key only (the page builds plans itself).
- 2026-11-02: the page's budget card lists typed prices that changed nothing (`ignoredPrices`, with the nearest price name), as the CLI does, so a misspelt price in the page's price box is no longer a silent zero. Source-level test in `page.test.mjs`; not clicked in Chromium this run. Invented prices only.
- 2026-11-02: the page's `ignoredPrices` note is now clicked in Chromium (`eval-browser-click.mjs`: typing `laborWallFoo` shows "did you mean laborWallFoot?"; `wallSheet` is listed too because the plan has no sheathing). Closes the "not clicked" gap in the entry above. Invented prices only.
- 2026-11-02: seeded fuzz test for the misspelt plan-key check (`planKeys-fuzz.test.mjs`: known keys never flagged over 300 random plans, 400 one-letter slips (substitute, drop, insert) in keys of 6+ letters are each flagged with a known key as the suggestion, the plan is not mutated, hostile inputs never throw). Tightening the edit distance from 2 to 0 makes it fail (checked, then reverted). No defect found. Invented plans only.
- 2026-11-02: plan check refuses `jacks` that is negative, fractional or over 6 (before: -3 silently dropped jacks, 1.5 gave a half-stud count) and a wall over 12000 in (before: a 1e12 length threw a raw RangeError). Test in `engine.test.mjs`; found by probing hostile plans by hand. Invented plans only.
- 2026-11-02: `parseLength` reads curly quotes (8’ 6”) and one-glyph fractions (6½", 5¾) typed on phones; before they returned NaN. Cases in `engine.test.mjs` (54 pass).
- 2026-11-02: `parseLength` reads thousands separators in exact 3-digit groups ("1,200", "1,200'"); "1,5" stays refused. Cases in `engine.test.mjs` (54 pass). Invented inputs only.
- 2026-11-02: `validatePlan` checks plan shape before anything else: `tees` that is not a list, `openings` that is not a list of objects (a `null` entry), a `null` wall and a `stock` that is not a list of boards are refused with a reason; before, each threw a raw TypeError out of `takeoff`. Found by probing hostile plans by hand; test in `engine.test.mjs`; full venture suite passes (658). Invented plans only.
- 2026-11-02: `validatePlan` checks `cornerExtraStuds` and `teeExtraStuds` (whole number 0 to 6). Before, `1e9` made the takeoff loop for minutes (a hung page or CLI), and `-5` or `1.5` were silently accepted and gave odd stud counts. Found by probing hostile plan settings by hand; test in `engine.test.mjs`. Invented plans only.
- 2026-11-02: `validatePlan` refuses a tee wall that lands inside an opening's rough width (before: a tee at 18' 4" in a door at 17' to 20' 2" gave `ok: true`, with the backing studs and the header fighting over the same spot) and two tees closer than a stud thickness (one tee listed twice doubled its backing). Found by probing hostile plans by hand; test in `engine.test.mjs`. Invented plans only.
- 2026-11-02: `validatePlan` checks `headerPlies` (whole number 1 to 4) and `kings` (whole number 0 to 6). Before, `headerPlies: 1e9` hung the takeoff (a frozen page or CLI), and 0 or 1.5 plies were silently accepted. Found by probing hostile plans by hand; test in `engine.test.mjs`. Invented plans only.
- 2026-11-02: `validatePlan` wants real numbers for `studSpacing`, `studLength`, `kerf`, `topPlateLap`, `defaultHeaderHeight` (when an opening has no height of its own) and each opening's `offset`, `width`, `height`. Before, a string (`"16"`) or `true` passed the range checks by coercion, and `null`, `"x"` or a missing default header height passed validation and threw a raw `a NaN" piece is longer than every board listed` out of `takeoff`. Test in `engine.test.mjs`; found by probing hostile plans by hand. Invented plans only.
- 2026-11-02: `validatePlan` refuses `blocking` that is not an object and `blocking.rows` that is not a whole number 0 to 20 (before: `1e9` hung the takeoff; negative, fractional and text values were accepted), and any lumber-list board over 1200 in (before: `1e9` threw a raw RangeError from the order optimiser). Found by probing hostile plan settings by hand; tests in `engine.test.mjs`. Invented plans only.
- 2026-11-03: `validatePlan` refuses an opening `kind` that is not `window` or `door` (before: `"garage"` was accepted and framed as a door) and a door taller than its header height (before: a 500 in door gave `ok: true` with a rough opening ending below the floor; an existing test had a door 1.5 in over, now fixed to 82.5). Found by probing hostile plans by hand; test in `engine.test.mjs`. Invented plans only.
- 2026-11-03: `validatePlan` refuses an opening `headerHeight` that is not a number (before: `"x"` threw a raw `a NaN" piece is longer than every board listed` out of `takeoff`) and a `tees` entry that is not a number (before: `"20"` passed by coercion). Found by probing hostile plans by hand; test in `engine.test.mjs` (62 pass). Invented plans only.
- 2026-11-03: `validatePlan` refuses a wall `id` that is not non-empty text (before: an object id such as `{a:1}` passed and the takeoff ran with `[object Object]` as the wall name; a number or `true` passed the same way). Found by probing hostile plans by hand; test in `engine.test.mjs`. Invented plans only.
- 2026-11-03: `validateStair` refuses inputs that are not numbers (`tread: "10"` threw `comfort.toFixed is not a function`), negative `treadThickness`, `floorThickness`, `treadGap` and `openingLength`, a stringer spacing under 2 in, and a `limits.maxRiser` of 0 or less (threw `Invalid array length`). Found by probing hostile stairs by hand; test in `stairs.test.mjs`. Invented stairs only.
- 2026-11-03: `validateRoof` wants real numbers for width, length, pitch, overhang, gableOverhang and spacing (a text `gableOverhang: "10"` passed by coercion and hung the layout), and rafter spacing of at least 4 in; `validateFloor` wants a numeric joist spacing of at least 4 in (1e-9 threw `Invalid array length`) and `blockingRows` a whole number 0 to 20 (1e12 hung). Found by probing every numeric field of the stair, floor, roof and drywall samples with hostile values; tests in `hostile-roof-floor.test.mjs`. Invented plans only.
- 2026-11-03: `validateFoundation` wants real numbers for width, depth, waste, truck, soil bearing and the footing, stem, slab, walkout, anchor bolt, interior and pier fields (a text `waste: "0.1"` passed the range check by coercion and `1 + waste` gave a concrete order of 294.7 yd for a 29.2 yd house, 30 trucks instead of 4). Found by probing hostile plans by hand; test in `foundation.test.mjs`. Invented plans only.
- 2026-11-03: a sweep that turned every numeric field of the sample plan, deck, drywall and floor into text found five more validators that let it through: `validatePlan` (wall `length`, lumber-list `length` and `price`), `validateDrywall` (ceiling `width`, `depth`) and `validateFloor` (`width`, `depth`, `beam`). Each now refuses it; the sweep is `text-numbers.test.mjs`. Invented plans only.
- 2026-11-03: `validateDeck` checks the optional numeric settings (`overhang`, `postInset`, `maxPostSpacing`, `railPostSpacing`, `screwsPerBox`, `footing`, `deckBoard`, `blocking.every`): text, zero and huge values used to give NaN counts or a raw RangeError. Test in `deck.test.mjs`; ranges are guard limits, not code values. Found by probing.
- 2026-11-03: the option validators for eaves, trim, siding, insulation (including `attic` and `assembly`), gutters, dormer and ventilation refuse numeric settings given as text, through `numfields.mjs`; a representative subset per validator is in `text-numbers.test.mjs`. Invented inputs only.
- 2026-11-03: `slabConcrete` and `validateFasteners` refuse numbers given as text. Before, a text `waste: "0.1"` made the slab engine compute `1 + waste` as the string "10.1" and order 50 cu yd for a 5.5 cu yd slab; fastener spacings, nail counts and prices as text passed by coercion. Found by probing; tests in `text-numbers.test.mjs`; full venture suite passes (715). Invented inputs only.
- 2026-11-03: seeded fuzz test for the door and window schedule (`openingschedule-fuzz.test.mjs`: 300 random plans, every opening counted once, unique marks, counts equal locations, sill = header height less height, unit sizes never negative, CSV cells never start with a formula character, input order changes no totals). Hand-probing found a real defect: a plan with no walls list, a `null` wall or opening threw a raw TypeError, and an opening with a missing, text, negative or NaN width or height became a mark with a `null` or text size. `validateSchedulePlan` in `openingschedule.mjs` now refuses each with a reason. Invented plans only; no real architect's schedule.
- 2026-11-03: `schedule()` refuses what hung the calendar walk: activity `days` or `lag` that is not finite or over 3650, a slip with such days (a 1e9-day activity ran for minutes; slips threw `Invalid time value`), a `slips` that is not a list, and any `start`, `notBefore`, `holidays` or `weatherDays` date outside 1990 to 2100 (`notBefore` 9999-12-31 took 21 s, a 0001 start 3 s). Found by turning every numeric field of the sample schedule into text, negative, huge, fractional and null (the same sweep as `text-numbers.test.mjs`, run on the schedule and risk engines); tests in `schedule.test.mjs`; schedule, risk and CLI suites pass (72). Guard limits, not scheduling rules. Invented schedules only.
- 2026-11-03: the budget refuses a typed price or allowance that is not a finite number from 0 to 1,000,000,000 and lists it (`refusedValues` in the JSON, a "values refused" line in the text report). Before, `Infinity` or `1e300` as a rate gave a total of `Infinity` or 2e302, and a text, negative or NaN allowance (or a text price for a name the plan reads) was dropped without a word, so a bid could quietly omit a permit. Found by probing hand-typed prices; test in `budget.test.mjs`; full venture suite passes (729). The 1e9 cap is a guard limit, not a price rule. Invented inputs only.
- 2026-11-03: `sheathe()` refuses sheathing settings that are not real numbers in range (`sheathingErrors`): text, negative or huge `minStrip`, `minCourse`, `rimLap`, `coverHeight`, and sheets whose width, length or price is text. Before, all were accepted (a text `rimLap: "9"` or `minStrip: "x"` gave a layout on coerced values). Found by probing every numeric sheathing field by hand; test in `text-numbers.test.mjs`; full venture suite passes (730). Ranges are guard limits, not code values. Invented plans only.
- 2026-11-03: `panelizeWall` and `panelOrder` refuse a longest-panel size that is not a number or is outside 6 in to 100 ft (`panelMaxError` in `panels.mjs`); the CLI's `--panel-max` and the page's panel box refuse it with a reason. Before, a 0.5 in size ran the panel optimiser for about 5 s and returned nonsense, and a text size passed by coercion. Found by probing; tests in `panels.test.mjs` and `cli.test.mjs`; full venture suite passes (733). Guard limits, not shop rules. Invented plans only.
- 2026-11-03: gable walls added to the engine fuzz (`engine-fuzz.test.mjs`, 400 random gable walls with pitch 1 to 16, half with an off-centre peak, random doors and windows: refused with a reason, or the layout self-check is clean and takeoff succeeds; a rake stud longer than any listed board is the accepted refusal that names the way out). It found no defect; every seed that validated also laid out clean. Invented walls only; no real gable plan.
- 2026-11-03: stair and landing helpers refuse hostile sizes. `layoutLandingPosts(48, 48, 40, 1e-9)` returned 192 billion posts and a 1e9 in width 20 million; `sizeLandingFootings` and `checkPostSlenderness` took numbers given as text (`soilBearing: "1500"`); `validateStair` passed `treadThickness: 1e9` as ok. Each is now refused with a reason (post spacing under 12 in, landing over 100 ft, non-numbers; tread thickness over 6 in, nosing over 6 in). Guard limits, not code values. Found by probing; test in `stairs.test.mjs`; whole venture suite passes (743). Invented inputs only.
- 2026-11-03: the option validators (trim, siding, insulation, gutters, ventilation, eaves, fasteners, via `numfields.mjs`) refuse a price that is below 0 or above 1,000,000,000. Before, `basePrice: -5` passed and the budget showed a negative cost line. Found by laying out each add-on with 1e9, 1e-9, -5, NaN, Infinity and 0 in every numeric setting; 26 pairs were accepted, prices were the only harmful ones. Test in `text-numbers.test.mjs`. Guard limit, not a price rule. Invented inputs only.
- 2026-11-04: `validateFoundation` bounds `slab.baseThickness` to 0 to 24 in (1e9 passed and ordered a billion cubic yards of gravel). Found by probing every numeric field of the deck, foundation and drywall samples with hostile values; deck and drywall were already clean. Test in `foundation.test.mjs`. Invented plan only.
- 2026-11-04: `levelBids` (bid leveling) refuses hostile bids with a reason in `errors`: an amount, qty or unit price that is NaN, infinite, negative, text or over 1,000,000,000 (before: `NaN` or `Infinity` made a bidder's total `null` in the JSON, a negative qty gave a -300 total that ranked as the low bid, and 1e300 summed straight in); a bidder listed twice (before: the second silently replaced the first in the lookup while both rows printed); and a `null` bid, `null` line or non-list `lines` (each threw a raw TypeError). Found by probing by hand; test in `bidlevel.test.mjs`; bidlevel, fuzz and CLI suites pass (42). Guard limits, not pricing rules. Invented bids only; no real sub's bid.
- 2026-11-04: seeded fuzz test for the stud drilling check (`drilling-fuzz.test.mjs`, 400 random wall and run mixes plus a hostile-input sweep: refused with a reason, or each pass/fail flag equals an independent recomputation of the limits, a failure always carries a fix, a passing bore keeps the edge distance, doubling never turns a pass into a fail, hole and failing counts add up; changing `boreBearing` to 0.5 fails it). No defect found. Invented walls only; no plumber's real runs.
- 2026-11-04: seeded fuzz test for the electrical rough-in (`electrical-fuzz.test.mjs`: 400 random plans, boxes = receptacles + switches, per-wall sums, every box on its wall, no gap over the spacing, cable rolls cover the cable plus waste; wall spaces never overlap and ignore windows). It found a real defect: `layoutElectrical` checked its settings but not the walls, so a wall of length 0 or -5, or a door 1000 in along a 300 in wall, put boxes off the wall. `validateElectricalWalls` in `electrical.mjs` now refuses each with a reason. Invented plans only.
- 2026-11-04: `validateHeaderTable` and `resolveHeaders` refuse hostile tables and plans with a reason. Before, a span `upTo` of `"48"`, `Infinity` or `1e9` passed; a header named `constructor` or `toString` passed (the check used `in`, which reads inherited keys); an opening width given as text was resolved on coercion; and a `null` plan, wall or opening threw a raw TypeError. Found by probing by hand; tests in `headers.test.mjs`; headers suites pass. Guard limits (12000 in), not code values. Invented tables only.
- 2026-11-04: schedule page field for `crewOff` ("Crew days off": `crew=date date; crew=date`, merged over the JSON's, a bad entry named); clicked in Chromium (`eval-schedule-click.mjs`: the concrete crew away 3 days moved the sample's last date 2026-04-28 to 2026-05-01). Your calendar; no real builder's crew record.
- 2026-11-04: the sketch (`sketch.mjs`) refuses points that are not real numbers: `addWall` took NaN, Infinity, text and 1e300 coordinates (a wall with `null` ends once saved), and `moveWall` with a text distance joined strings ("05"); `moveEnds` now refuses a non-finite target, `addWall` returns null. Found by probing by hand; test in `sketch.test.mjs`; sketch suites pass (18). Guard limit 1,000,000 in. Invented inputs only.
- 2026-11-04: `validateFloor` refuses hostile `penetrations`, `limits` and text-typed `headerCheck` figures. Before, a hole or notch with no `size` (or `NaN`) passed every comparison in `checkPenetrations` and read "ok", a `null` item threw a raw TypeError, and `"40"` as a load passed on coercion. Now each needs a type of hole or notch, a numeric size within the joist depth and an `at` within the span; limits must be numbers 0 to 100. Found by probing the check functions by hand; test in `floor.test.mjs`; the whole venture suite passes. Guard limits, not code values. Invented inputs only.
- 2026-11-04: the opening labor line counted king studs / 2, so two windows 4-1/2 in apart (3 kings, one shared) were billed as one. `budget.mjs` now counts distinct header spans per wall (falls back to kings / 2 when none are placed). Hand test in `budget.test.mjs` (2 openings x 100 = 200; the sample house stays at 12). Invented plan; no real contractor rate.
- 2026-11-04: `gangOpenings` (`--gang`) and `budgetDiff`/`diffText` (change orders) refuse hostile input with a reason. Before, a `null` plan, wall or opening, or a `null` budget or budget line, threw a raw TypeError, and an opening offset or width given as text or NaN was merged on coercion (NaN became `null` on save). Found by probing by hand; tests in `hostile-gang-compare.test.mjs`; compare, ganged, CLI and page suites pass. Invented inputs only.
- 2026-11-05: `planFromDxf` and `parseDxf` refuse a DXF that is not text (null, a number, an object) with a reason; before, each threw a raw `Cannot read properties of null (reading 'startsWith')`. Found by probing the exported functions of dxf, drawings and risk by hand (risk was already clean; `drawingSetHtml` still throws on a null result, left as it takes the engine's own output). Test in `dxf.test.mjs`; dxf suites pass (18). Invented inputs only; no real architect's DXF.
- 2026-11-05: `planFromIfc`/`parseStep`, `levelBids`, `slabConcrete` and `sheathe` refuse a missing or wrong-typed input (null, number, text, array) with a reason. Found by calling every exported function of the venture with null, nothing, a number and text (397 raw TypeErrors, almost all renderers fed the engine's own output, left as they are; these four take user files or plans). Test in `hostile-entrypoints.test.mjs`; bidlevel, slab, sheathing and IFC suites pass. Invented inputs only.
- 2026-11-05: `planFromSketch` refuses a missing or malformed sketch (null, number, text, no `walls` list) with a reason; before, a raw TypeError. Found by calling every export with null, 5 and "x"; the other throwers (stairs, floor checks, layoutWall) sit behind validators and take the engine's own output. Test in `hostile-entrypoints.test.mjs`. Invented inputs only.
- 2026-11-05: `cli-sweep.test.mjs` runs 28 CLI report flags on four invented plan shapes (the example, one wall, no openings, 24 in walls) and fails on a raw TypeError/RangeError/ReferenceError or a hang; the same sweep, plus all flags together and 11000 in walls by hand, found no defect. A regression net, not a fix. Invented plans only.
- 2026-11-05: `expandSteppedWalls` refuses a stepped wall whose `length` or tee is text, whose `id` is not non-empty text, whose `openings`/`tees` are not lists (before: raw TypeErrors, or text coerced to a layout, or `null (a)` as a wall name), and segment names that collide with another wall. Found by probing the day's new code by hand; tests in `stepwall.test.mjs`; stepwall, engine and CLI suites pass (121). Invented plans only.
- 2026-11-05: seeded fuzz test for stepped walls (`stepwall-fuzz.test.mjs`, 300 random walls with 1 to 3 steps, openings and tees: refused with a reason, or segments tile the wall, no opening lost or doubled, input never mutated, takeoff runs). No defect found. Invented inputs only.
- 2026-11-05: `procurement()` (`--orders`) refuses an order `cost` that is not a number from 0 to 1,000,000,000. Before, `NaN` or `Infinity` made `totalCost` and `lateCost` NaN/Infinity (null in the JSON) and a negative cost reduced the committed total. Found by probing the day's new code by hand; test in `procurement.test.mjs` (49 pass with the CLI suite). Guard limit, not a price rule. Invented inputs only.
- 2026-11-05: typed cull allowance (`culls: {pct, bySize}`): spare whole boards per order line, reported apart from the layout order, `engine.test.mjs`. Engine, CLI and CSV only; no budget line or page field yet; no real cull rate.
- 2026-11-06: the budget prices a typed cull allowance (`culls`) as a "<size> cull allowance" line per board size, at the order's stock prices (`budget.test.mjs`). Invented plans only.
- 2026-11-06: the page has a "Spare boards for culls (% of each size)" field (`cullPct`, 0 to 50, saved with the plan settings) that sets `plan.culls.pct`; the order shows a separate cull note with boards, cost and the order total with culls. Checked in Chromium (`eval-cull-click.mjs`: no note at 0%, 20 spare boards on the example house at 5%) and by `page.test.mjs`. Per-size rates (`bySize`) stay plan/CLI only.
- 2026-11-06: `layoutDrywall` refuses non-object settings and a plan without a list of walls with a reason; `cli.mjs plan.json --drywall` on a plan with no walls printed a raw stack trace while `--paint`, `--fasteners` and `--insulation` said "Add at least one wall". Found by running every layout flag on an empty plan. Test in `hostile-entrypoints.test.mjs`. Invented inputs only.
- 2026-11-06: price sensitivity (`sensitivity.mjs`, CLI `--sensitivity --swing=PCT`, text and `--json`): each budget section moved alone by +/-PCT with tax, contingency, overhead and profit restacked, ranked by bid swing, plus the rise in that section a fixed bid absorbs before profit is gone (overhead and profit held in dollars). Hand-stacked case in `sensitivity.test.mjs` (1000 lumber + 500 labor: +20% lumber gives cost 1886, bid 2282.06) and a 0%-shock identity against `--budget`. No page field, no real bid checked.
- 2026-11-06: seeded fuzz test for order-by dates (`procurement-fuzz.test.mjs`: 400 random order lists, some hostile; order-by is lead plus buffer back from the need date within a weekend roll, never on a weekend, sorted, late exactly when order-by is before today, earliest start is today plus lead, nothing NaN in text or CSV). It found no defect; dropping the buffer from the date sum makes it fail. Invented orders on the sample schedule only; no real supplier lead times.
- 2026-11-06: `sensitivity()` refuses hostile budgets with a reason (NaN/Infinity/text/negative subtotal gave null totals, text swing accepted, null section threw a raw TypeError); test in `sensitivity.test.mjs`. Found by probing by hand. Invented inputs only.
- 2026-11-06: `fasteners.wallBracing.pricePerFoot` prices let-in braces by the linear foot; budget line "Wall braces (by the foot)" (hand tests in `fasteners.test.mjs`, `budget.test.mjs`; price each wins; invented numbers, no real order).
- 2026-11-06: drip edge nail boxes: with `roofing.dripEdgeNailSpacing` and a typed `roofing.dripEdgeNailBox` (nails per box; never assumed) the roof gives `dripEdgeNailBoxes`, and the budget a "Drip edge nail boxes" line priced by `prices.dripEdgeNailBox` (listed unpriced otherwise). Hand tests in `roof.test.mjs`, `budget.test.mjs`. Invented numbers, no maker's schedule.
- 2026-11-06: ridge vent nails: `ventilation.ridgeNailSpacing` (inches on centre, typed from the vent maker's instructions, never assumed) counts nails down both flanges of the vent run, `ridgeNails`, and `ridgeNailBox` (typed nails per box) gives `ridgeNailBoxes`. Hand test in `ventilation.test.mjs`. Invented numbers, no maker's schedule. It became a budget line the same day (`ridgeNailBox` price, budget.test.mjs).
- 2026-11-06: ridge vent nail boxes are now a budget line ("Ridge vent nail boxes", priced by `prices.ridgeNailBox`, listed unpriced otherwise), and `ridgeNailBox` is in the page's price-name help. Hand test in `budget.test.mjs`; budget and page suites pass (124). Invented numbers, no maker's schedule.
- 2026-11-06: seeded fuzz test for price sensitivity (`sensitivity-fuzz.test.mjs`: 300 random invented budgets; every row recomputed by hand, rows sorted, signs right, break-even uses up the profit). No defect found; dropping tax from the contingency base makes it fail. Invented budgets only.
- 2026-11-06: price sensitivity page (`price-sensitivity-calculator.html`, `budgetFromSections` in `sensitivity.mjs`): typed section subtotals and rates in, ranked bid swing and profit break-even out; FAQ figures pinned to the engine and the labor case hand-stacked in `page.test.mjs`; venture suite 937 pass. Invented numbers; no real contractor's bid.
- 2026-11-06: fireblocking quantities (`fireblock.mjs`, CLI `--fireblock`, plan key `fireblock`): rows for walls above a typed cavity limit, one block per bay between full-height members, boards packed first-fit decreasing. Hand test in `fireblock.test.mjs`; the interval is typed, not a code lookup; no page, no budget line, no real house checked. Separate from the existing `blocking.fire` note.
- 2026-11-06: `fireblock`, `flooring`, `paint` and `openingSchedule` are known plan keys, so a misspelling of them is flagged (`planKeys-fuzz.test.mjs`).
- 2026-11-06: the CLI sweep (`cli-sweep.test.mjs`) now also runs `--hvac`, `--plumbing`, `--wall-tile`, `--fireblock`, `--sensitivity`, `--pull-lists`, `--orders` and `--compare` on its four plan shapes; none showed a raw error or hang. A hand probe of the same flags on an empty-walls, zero-length and 1e7-ft plan was also clean. Invented plans only.
- 2026-11-06: `layoutFireblock` refuses a missing or malformed takeoff (null, no wall list, a null wall, a member with NaN, text or out-of-range x/y/w/h) with a reason; before, raw TypeErrors, `NaN` row counts from a NaN member, text sizes accepted on coercion, and a hang on a 1e9-inch member. Found by probing by hand; seeded test in `fireblock-fuzz.test.mjs` (hostile cases plus 300 random walls recounted by hand: rows, pieces, length, boards, cost). Guard limit 12000 in, not a code value. Invented walls only.
- 2026-11-06: `validateHvac`, `validatePlumbing` and `validateWallTile` refuse a room or fixture `id`/`name` and a surface `name` that is not text of 80 characters or less. Before, a number, `Infinity`, `{}` or `[]` passed and reached the result (printed as "[object Object]", saved as null). Found by a 3000-case random hostile-value probe of the three layouts, which showed no raw errors and no other non-finite output. Test in `hostile-names.test.mjs`; hvac, plumbing, wall tile, CLI, sweep and page suites pass (150). Invented inputs only.
- 2026-11-06: fireblocking page (`fireblock-calculator.html`, runs `takeoff` then `layoutFireblock` in the browser; linked from every page): FAQ figures pinned to the engine in `page.test.mjs` (3 walls at a 10 ft limit: 27 blocks, 8 boards, 44.00; at 5 ft: 54 blocks, 12 boards, 66.00). The fireblocking boards were already a budget line (2026-11-06, see README), so the earlier "no budget line" note above is out of date. Invented walls; the interval is typed; no real house or inspector checked.
- 2026-11-06: `resolveRates` hands a malformed schedule (text, number or object `activities`, a null or non-object entry) back for `schedule()` to report; before, `--schedule`/`--risk` threw a raw TypeError. Found by probing schedule, risk and procurement exports with hostile input (the other throwers there are renderers fed engine output). Test in `schedule.test.mjs`. Invented inputs only.
- 2026-11-06: seeded fuzz test for the HVAC duct rough-in (`hvac-fuzz.test.mjs`: 400 random invented room lists, some hostile: refused with a reason, or supply, return, registers, boots, grilles and fittings equal an independent hand recount, rolls and sticks cover the duct with waste, nothing NaN, cost only when priced). No defect found; dropping the waste from the trunk sticks makes it fail. Plumbing and wall tile still have no fuzz test. Invented inputs only.
- 2026-11-06: seeded fuzz tests for plumbing rough-in (`plumbing-fuzz.test.mjs`: 400 random invented fixture lists, recounted by hand: drain, vent, supply feet, traps, stops, fittings, sticks and coils cover the pipe with waste, whole-number supports, cost only when priced) and wall tile (`walltile-fuzz.test.mjs`: 400 random invented surface lists with openings, diagonal, backer, membrane and trim edges: gross, net, backer, membrane and trim areas recounted, tiles, thinset and backer sheets cover the need and tiles are not over-rounded). No defect found in either. Every engine module now has a fuzz test except `checkout`, `numfields` and `orderby`. Invented inputs only.
- 2026-11-06: mechanical ventilation in the heat-loss total (`insulation.assembly.ventFloorSqFt`, `ventBedrooms`, optional `ventRecoveryEff`): ASHRAE 62.2 rate 0.03 x floor area + 7.5 x (bedrooms + 1) cfm, sensible load 1.08 x cfm x (1 - recovery). Hand-arithmetic test (2,000 sq ft, 3 bedrooms: 90 cfm, 97.2 BTU/h per F, 24.3 with 75% recovery); partial input refused; engine and plan file only, no page field yet. Not checked against a real house.
- 2026-11-07: `cli.mjs ... --json` prints `{"ok":false,"code":N,"errors":[...]}` on stdout when a report is refused (before: empty stdout and text on stderr, so a script or agent parsing stdout got nothing). Exit code and stderr text unchanged. Found by running every report flag with `--json` on the example plan (the refusals were all expected ones; the output was not parseable). Test in `cli.test.mjs` (44 pass). Invented plan only.
- 2026-11-07: `textNumberErrors` (the shared settings check behind the cmu, dormer, eaves, electrical, drilling and other validators) returned a raw TypeError on a `null` or `undefined` settings value; it now returns no errors for a missing or non-object value (callers refuse it themselves). A seeded 400-case test recomputes every flag by hand (`numfields.test.mjs`). `orderby` already had its fuzz test (#13647), so only `checkout` (two constants) has none. cmu, dormer, eaves and electrical suites pass. Found by calling it with hostile values. Invented inputs only.
- 2026-11-07: the insulation page has optional fields for mechanical ventilation (conditioned floor area, bedrooms, heat-recovery %), passed as `assembly.ventFloorSqFt/ventBedrooms/ventRecoveryEff`; the page shows the ASHRAE 62.2 line in the wall heat-loss text. Hand arithmetic in `page.test.mjs` (1,200 sq ft, 3 bedrooms: 66 cfm, 71.28 BTU/h per F); page suite passes (108). Not checked against a real house.
- 2026-11-07: the insulation text's closing note listed "air leakage and ventilation are not in it" even when both were typed and counted; it now names only what is missing ("Not in it: roof, floor, ..."). Test in `insulation.test.mjs`; insulation, page and CLI suites pass. Text fix only; no new engineering input.
- 2026-11-07: `validateRetaining` refuses a fractional or tiny `geogridEvery` (courses between geogrid layers must be whole). Before, 2.5 gave 240 sq ft and 1e-9 gave 6e11 sq ft of geogrid. Found by probing the day-old retaining wall code by hand; test in `retaining.test.mjs` (hand count: 6 courses, 2 layers, 240 sq ft). Invented inputs only.
- 2026-11-07: seeded fuzz test for the paver patio engine (`paver-fuzz.test.mjs`: 400 random invented jobs, some hostile: refused with a reason, or area, excavation, base, edge, spikes and joint-sand bags equal an independent recount and cover what they must; more waste never orders fewer pavers). No defect found. Invented inputs only.
- 2026-11-07: seeded fuzz test for the retaining wall engine (`retaining-fuzz.test.mjs`: 400 random invented wall lists, some hostile: refused with a reason, or blocks, caps, base and drain gravel, fabric and geogrid equal an independent recount, blocks cover the face, nothing NaN, more waste never orders fewer blocks). No defect found; counting geogrid layers from the exposed course instead of the one below makes it fail. Invented inputs only.
- 2026-11-07: stepped walls on the page: a "Steps (position : stud length, ...)" column in the wall table runs `expandSteppedWalls` before the takeoff, saves to and restores from the plan file, and reports a bad step or one that crosses an opening. Clicked in Chromium (`eval-steps-click.mjs`: no segments with no steps, `Right (a)`/`Right (b)` after `14 ft : 6 ft`, a bad stud length reported) and the import list pinned in `page.test.mjs` (111 pass). Invented example house; no real stepped plan.
- 2026-11-07: the insulation text's air-leakage line said "mechanical ventilation is not in it" even when ventilation was typed and counted on the next line; it now says so only when ventilation is missing. Test in `insulation.test.mjs` (17 pass). Text fix only; invented inputs.
- 2026-11-07: `validateInsulation` refuses a fractional `ventBedrooms` (2.5 bedrooms gave a 62.2 rate of 82.5 cfm; a bedroom count is whole). Found by probing the day's ventilation code by hand; test in `insulation.test.mjs`; insulation, fuzz, page and CLI suites pass (174). Invented inputs only.
- 2026-11-07: the door and window schedule accepted a text or negative `headerHeight`, or a window header lower than the window is tall, and printed a wrong or negative sill. It now refuses those (and a bad `defaultHeaderHeight`). Tests in `openingschedule.test.mjs` (10 pass with the fuzz and Chromium click test). Invented inputs.
- 2026-11-07: the door and window schedule also refuses a window taller than `defaultHeaderHeight` (the earlier header-height check covered only a per-opening `headerHeight`, so a 72 in window under a 60 in default printed sill -12). Found by probing the day-old check by hand; test in `openingschedule.test.mjs` (7 pass). Invented inputs only.
- 2026-11-07: soffit and fascia page (`soffit-fascia-calculator.html`): the eaves engine had no page of its own. Hand count in `page.test.mjs` (gable 84 sq ft, 8 panels, 11 fascia, 8 channel; hip 140 ft, 27 panels); Chromium run matched. Invented house only.
- 2026-11-07: `layoutStair` refuses null/non-object settings (before: raw TypeError reading 'limits'), a non-object `rail`, and `rail.sides` other than 1 or 2 (before: text or -1 gave null post and baluster counts with ok: true). Found by hostile-value probing of the stair entry points; test in `stairs.test.mjs` (110 pass with fuzz and CLI suites). Invented inputs only.
- 2026-11-07: slab control joints on the concrete calculator page (`jointText` in `slab.mjs`): for a slab, the panel count and size, saw-cut feet and cut depth print under the concrete order. Hand arithmetic in `page.test.mjs` (144 x 144 x 4 in: spacing 120, 4 panels of 72 in, 24 ft, 1 in deep); clicked in Chromium (joints for a slab, none for a footing). Rule-of-thumb factors; no real slab plan checked.
- 2026-11-07: wall sheathing page (`sheathing-calculator.html`, `houseSheathingPlan` in `sheathing.mjs`): rectangular house, wall height, windows and doors spread evenly, vertical or horizontal sheets, cheapest sheet length; FAQ figures pinned in `page.test.mjs` (40 x 24 ft, 8 ft walls: 32 sheets of 4x9 by hand; 6 windows and 2 doors: 33 sheets, 32 since 2026-11-30 when openings got equal gaps; horizontal 27 of 4x12), loaded in headless Chromium. Invented house, no real order; no nailing or shear check. Linked from every page.
- 2026-11-07: `houseSheathingPlan` (sheathing page) refuses text house sides, an unknown orientation, a sheet length outside 48 to 240 in, and openings that cannot fit their wall (36 in each plus 12 in clearance); before, 80 openings on 8 ft walls were accepted, as was the text "480". Found by probing the day-old page code by hand; test in `page.test.mjs` (118 pass). Clearance is a modelling choice; invented inputs only.
- 2026-11-07: real wood-frame IFC run (Schultz Residence, see README "A real US wood-frame house"): `ifc-engine --wood-only` added; openings at 0 in and duplicate fills on a `Window Wall` still block both floors.
- 2026-11-07 (later): the `Window Wall` blocker was an unfilled void behind its fills, not duplicate fills; `ifc-engine` drops such voids and sub-12-in penetrations. Remaining refusals on Schultz: doors at 0 in on stub walls, one 30 x 21 in void at a wall start, two tees 0.1 in apart.
- 2026-11-07: stucco takeoff refuses a null plan, a plan with no wall list, walls or openings with non-numeric or huge sizes, and a `fastenerBoxCount` that is not a whole number from 1 to 100000 (before: raw TypeErrors, null counts, negative boxes). Found by probing the day-old code by hand; test in `stucco.test.mjs`. Invented inputs only.
- 2026-11-07: seeded fuzz test for the stucco takeoff (`stucco-fuzz.test.mjs`: 300 random wall runs with openings, unsheathed walls and typed settings; stock covers area, bags cover plaster volume, waste never shrinks an order, cost equals the priced lines, text renders; hostile settings refused with a reason). No defect found. Invented inputs only.
- 2026-11-07 (later): DXF reader merges tees closer than a stud and slides an opening within 3 in of a wall end in to 3 in; Schultz 2nd Floor frames (20 walls, 0.09% over bound); 3rd Floor now stops on plates longer than the 192 in default stock. Test in `dxf.test.mjs`.
- 2026-11-07 (later): `--add-board` adds longer stock to a DXF or IFC read; Schultz 3rd Floor frames with a 20 ft 2x4 (0.11% over bound). All three framed floors of the Schultz house now run; a framer's takeoff is still the missing comparison.
- 2026-11-07: seeded fuzz test for the wall brace engine (`braces-fuzz.test.mjs`: 400 random invented jobs, some hostile: refused with a reason, or per-wall and total brace counts, brace feet and cost equal an independent recount; no throw, no NaN). It found no bug; it pins the engine. Invented inputs only.
- 2026-11-07: seeded fuzz test for the bulk material engine (`bulk-fuzz.test.mjs`: 400 random invented jobs, some hostile: refused with a reason, or cubic feet, order yards, tons, bags and cost equal an independent recount; nothing NaN). No defect found; it pins the engine. Invented inputs only.
- 2026-11-08: `validateVentilation` refuses a fractional `ridgeNailBox` (2.5 nails per box was accepted) and a non-boolean `ridgeVent` (the text "no" counted as on). Found by probing the day-old ridge nail code by hand; test in `ventilation.test.mjs`; ventilation and budget suites pass (56). Invented inputs only.
- 2026-11-08: `checkStringer` (raw TypeError on a null or non-layout) and `layoutRail` (null counts, no error) refuse input `layoutStair` did not make. Found by calling every `stairs.mjs` export with null, 5, "x" and {}; test in `stairs.test.mjs` (68 pass; whole suite 1090 pass, 1 skipped before the change). Invented inputs only.
- 2026-11-08: `layoutRoof`, `layoutSiding`, `layoutTrim`, `shallowHeaders`, `trimOpenings` and `doorsToFloor` refuse null/non-object input with a reason (before: raw TypeErrors, and `layoutRoof(null)` threw reading 'roofing'). Found by calling every non-test module export with null, 5, "x", {}, [], NaN (142 throw; most are text renderers fed engine output, left alone). Test in `roof.test.mjs`; roof, siding, trim and shallowheaders suites pass (64). Invented inputs only.
- 2026-11-08: winder radial supports ordered as stock boards (`winders.supportStock`, inches; `framing.boards` = pieces per board and board count, in the text report). Hand test in `stairs.test.mjs` (4 supports of 36 in from 96 in stock: 2 boards). No page field, no real stair.
- 2026-11-08: `validateFasteners` (nails per box, nails per stud/header/sill/blocking end, header rows), `validateFence` (`fastenersPerBox`, `fastenersPerCrossing`) and `validateWallTile` (`screwsPerBox`, which also accepted 1e-9) refuse fractional counts; before, 50.5 nails per box and 2.5 nails per stud end were accepted. Found by probing the validators by hand; test in `fasteners.test.mjs`; fasteners, fence, wall tile and CLI suites pass (85). Invented inputs only.
- 2026-11-08: `validateRoof` checks the typed `roofing` settings (waste, bundles per square, roll lengths, nail rates, box weight). Before, waste -1 ordered -39 bundles and a 0 roll length or box weight gave null counts with ok: true. Found by probing with bad values by hand; test in `roof.test.mjs` (222 pass with hip, page and CLI suites). Wide sanity ranges, invented inputs only.
- 2026-11-08: `layoutFloor`/`validateFloor` refuse a plan with no stock list and a non-object entry in `openings`, `floorCuts` takes a null layout, `layoutPaint` refuses a plan with no wall list and `scheduleRisk` refuses null options; before, each threw a raw TypeError. Found by calling the floor, panels, headers, ganged, sensitivity, risk, foundation, flooring and paint exports with null, 5, "x", {} and NaN (the throws left are deliberate `gangOpenings`/`panelizeWall` errors and text renderers). Tests in `floor.test.mjs`, `paint.test.mjs`, `risk.test.mjs` (65 pass with the fuzz suites). Invented inputs only.
- 2026-11-08: single-field mutation sweep (`mutation-sweep.test.mjs`: every leaf of the sample plan set to null, text, -1, 0, NaN, Infinity, {}, [], true, 0.5; refused with a reason, or takeoff runs with no throw, hang or non-finite output). It found that opening and lumber-list `label` accepted NaN/Infinity and echoed them into the output; `validatePlan` now requires text labels. Everything else held. `sample-pack` and `sensitivity` CLI tests already fail on `main` in this environment (unrelated). Invented plan only.
- 2026-11-08: `budget`, `budgetCsv` and `priceSheet` throw a clear "needs a takeoff result / needs a budget" error, and `proposal`/`proposalHtml` refuse (with a reason) a null or malformed budget; before, raw TypeErrors reading `orders`, `lines`, `unpriced`. Found by calling every non-test export with null, 5, "x", {}, [] and NaN (the remaining throwers are the drawing and DXF helpers fed engine output). Tests in `budget.test.mjs` and `bidletter.test.mjs`. Invented inputs only.
- 2026-11-09: `layoutWall`, `layoutFasteners` and `layoutInsulation` refuse a missing plan, wall or result with a plain TypeError (raw 'Cannot read properties of undefined' before). Found by calling every module export with null, 5, "x", {} and []; test in `engine.test.mjs` (112 pass across engine, fasteners, insulation). Invented inputs only.
- 2026-11-09: `addOpening`, `moveOpening`, `moveOpeningToWall` and `resizeOpening` (sketch editor) refuse a NaN, text, null or infinite position; before, a NaN `along` stored a NaN offset (null once saved) with `ok: true`. Found by calling the sketch edit functions with hostile numbers; test in `sketch.test.mjs` (20 pass with the fuzz suite). Invented inputs only.
- 2026-11-09: `checkWinders`/`layoutWinders`, `layoutStairWithLanding`, `layoutShedDormer` and `sheathingErrors` refuse a null or non-object settings value with a reason, and `validateRoof` reports a missing stock list (valley or wing board size) instead of throwing on `plan.stock`. Found by calling the exports with null, 5, "x", {}, [] and NaN; tests in `stairs.test.mjs`, `dormer.test.mjs`, `roof.test.mjs` (70, 14, 48 pass). Invented inputs only.
- 2026-11-09: `planFromDxf(text, null)` (and a text, number or array options value) threw a raw TypeError reading `wallLayer`; it now reads those as no options. Found by calling every module export with null, 5, "x", {}, [] and NaN; test in `dxf.test.mjs` (19 pass). Invented inputs only.
- 2026-11-09: `--shallow-headers` and `--trim-openings` threw a raw TypeError on a lumber list with a `null` entry (and on a `stock` that was not a list). Found by probing the modules no fuzz test imports; `stockSizes` in `shallowheaders.mjs` now skips bad entries. Test in `shallowheaders-hostile.test.mjs`; `roof.test.mjs` still passes. Invented plans only; `stackfloors.mjs` probed the same way (`__proto__` and `constructor` as wall or floor names, NaN settings) and held.
- 2026-11-09: `addOpening` (sketch editor) refuses a `kind` other than `door` or `window`; before, null, NaN, Infinity or text was stored (NaN saved as null), while `restoreSketch` already rejected it. Found by calling the sketch edit functions on a valid sketch with hostile values; test in `sketch.test.mjs` (21 pass with the fuzz suite). Invented inputs only.
- 2026-11-09: `markMembers`, `wallElevationSvg`, `panelElevationSvg`, `partsTableHtml` and `drawingSetHtml` refuse input that is not a takeoff result with a reason (before: raw TypeError reading `map` of undefined). Found by calling every venture export with null, 5, "x", [] and {}; test in `drawings.test.mjs` (13 pass with the fuzz suite; whole venture suite 1154 pass, 1 skipped before the change). Invented inputs only.
- 2026-11-09: `restack` (sensitivity) refuses a null, non-budget or section-less input with a reason (before: raw TypeError reading `sections`) and reads a non-object `factors` as no shock. Found by calling every non-test export with null, 5, "x", {}, [] and NaN; the remaining throwers are text renderers and helpers fed engine output. Test in `sensitivity.test.mjs` (8 pass with the fuzz suite). Invented inputs only.
- 2026-11-09: re-ran the Schultz 1st Floor (fetched from `opensourceBIM/IFC-files`; `ifc-engine dxf|plan --storey "1st Floor" --wood-only --drop-frame-stubs`, then `cli.mjs --ifc-json --add-board=2x4:20ft --skip-refused --shallow-headers --trim-openings`) to check the 2026-11-07 stacked-unit fix, which had not been re-run. Result: unchanged, 8 walls, 89.7 ft, 116 pieces from 38 boards, `Window Wall` (Int 7) still skipped ("Door 1 ... should reach the floor"). Cause found: the Rust engine's own plan JSON gives the French door (AND_3066, 36 in wide) `sill` 0.9938 m (39 in) with `hostedBy: fills`, because `place_opening` (`ifc-engine/src/ifc.rs`) takes `sill` as the lowest z of the fill's geometry points, and the CLI's `openingSize` only picks among equal widths (the casement above it is 35.9 in, so it does not help). So the 39 in comes from the engine's geometry read, not from the DXF match. Next: dump the French door's fill points and check whether its leaf geometry is missing below 39 in (then a door should take sill 0 from `IFCDOOR` placement, or from the void under it). Not fixed in this run; no framer's takeoff compared.
- 2026-11-09 (later): chased the Schultz `Window Wall` French door's 39 in sill to its source. Dumped the engine's plan JSON for 1st Floor: the door (AND_3066) has geometry z 0.994 m to 3.013 m above the wall base, 2.019 m tall, which equals the IFCDOOR's own OverallHeight (6.625 ft), so its leaf geometry is complete (the 2026-11-09 guess that it was missing below 39 in is wrong). The cause is in the file: the door's parent placement sits 3.2604 ft (0.994 m) above the wall's, and the neighbouring casement unit (AND_3672) is likewise raised to a 1.165 m sill, while the other casements on that wall sit at 0.286 m and the second French door at 0.041 m. So the engine reads the model correctly; the model puts that door and window 39 in up (probably a Revit level offset or a raised bay, not something a takeoff can decide). No engine change; `--skip-refused` already steps over the wall. Next for a real run: ask the architect, or compare with the framer's takeoff of that wall. No code changed.
- 2026-11-09 (later): `checkFloorHeaders`, `checkTrimmer`, `checkCantilever` (null `loads`) and `openingScheduleCsv`, `procurementCsv`, `scheduleCsv` (null result) refuse with a plain message; before, raw TypeErrors. Found by calling every export with null, 5, "x", {}, [] and NaN; test in `csv-null-input.test.mjs` (86 pass with the floor, opening schedule, procurement and schedule suites). Invented inputs only.
- 2026-11-09: whole-house cutting stock 2.5x faster (`simplexMaxLE` in `engine.mjs`): profiling the 950-piece, 190-length test order showed the simplex took 88% of 19.6 s (knapsack 8%); the pivot now updates only the pivot row's nonzero columns. Output identical (cost 3405, bound 3389.14); 7.95 s after. Engine and stack suites pass (100). Synthetic order, not re-run on the Schultz file. Next: warm-start the simplex between rounds.
- 2026-11-09 (later): whole-house cutting stock warm-started between column-generation rounds (`lpAddRow` in `engine.mjs`): the LP here is the dual (one row per pattern), so each round's new patterns are added as rows to the previous optimal tableau and fixed with dual simplex pivots instead of a cold solve; a pruned pool, a full tableau or a stalled run falls back to the cold solve. On the 950-piece, 190-length synthetic order: 7.5 s to 5.1 s, cost 3405 to 3390 against a bound of 3389.8 (the pool differs, so the rounding lands differently). Engine and stack suites pass (84). Synthetic order, not re-run on the Schultz file. Next: price the knapsack columns less often (it is now the larger share).
- 2026-11-09 (later): whole-house cutting stock prices all board lengths from one knapsack table (`boundedKnapsackMulti` in `engine.mjs`): the table filled to the longest board holds the best value for every shorter capacity, so each board needs only its own walk back. Profile showed the knapsack at 2.3 s and `lpAddRow` at 2.2 s of 5.7 s; output identical on the 950-piece, 190-length synthetic order (cost 3390, bound 3389.83), 5.7 s to 2.8 s. Test in `engine.test.mjs` (matches one knapsack per capacity on 20 random sets); engine and stack suites pass (90). Synthetic order, not re-run on the Schultz file. Next: `lpAddRow` is now the larger share.
- 2026-11-09 (later): profiled `lpAddRow` on the 950-piece, 190-length synthetic order (3.3 s total, `node --cpu-prof`): it is 2.4 s of self time (pivot inlined), with 7,202 rows added and 60,495 dual simplex pivots, about 8.4 pivots per added pattern; the knapsack is under 0.1 s. So the remaining cost is pivot count times rows, not the row build. One try, choosing the leaving row by infeasibility scaled by its negative-entry count, made the LP report unbounded (my change, not the engine's) and was reverted; no engine change landed. Next: a bounded-variable or steepest-edge dual rule must keep dual feasibility, so test it against the cold solve on the 20 random sets in `engine.test.mjs`; or add rows in batches and pivot once. Synthetic order only.
- 2026-11-09 (later): warm-start rows are added in one batch, then settled with one dual simplex run (`lpDualSettle` in `engine.mjs`; `lpAddRow` keeps a `settle` flag). The 950-piece, 190-length synthetic order: 3.2 s to 2.2 s, cost 3390.25 against a bound of 3389.69 (was 3390 / 3389.83; the pool differs, so rounding lands differently). Engine suite passes (90). Synthetic order only. Next: a steepest-edge dual rule must keep dual feasibility; test it against the cold solve on the 20 random sets in `engine.test.mjs`.
- 2026-11-09 (later): the warm-start dual simplex (`lpDualSettle` in `engine.mjs`) now picks its leaving row by infeasibility squared over the row's squared norm (an approximate dual steepest edge) instead of the most negative right-hand side. The 950-piece, 190-length synthetic order: 1.9 s to 1.4 s (3 runs each, same machine), cost 3391.75 against a bound of 3389.83 (0.06% over; was 3390.25 / 3389.69, the pool differs so rounding lands differently). Engine and stack suites pass (90). Synthetic order only, not re-run on the Schultz file. Next: price the exact steepest-edge weights (updated, not recomputed per iteration) if the row-norm pass shows in a profile.
- 2026-11-09 (later): the day's cutting-stock speedups re-run on the real Schultz house (fetched from `opensourceBIM/IFC-files`, floors read with `ifc-engine dxf|plan --wood-only --drop-frame-stubs`, then `cli.mjs 1st.dxf --ifc-json=1st.json --add-board=2x4:20ft --whole-house --stack=2nd.dxf+2nd.json,3rd.dxf+3rd.json`). Three floors in one order: 49 walls, 530.3 ft, 978 pieces from 353 boards, cost 6165.72 against a lower bound of 6163.55 (gap 0.04%), in 6.8 s of CPU; the 2026-11-08 run took 48 s and cost 6179.52 (bound 6179.38). Ordered apart the floors cost 6192.56, so one order now saves 0.43%, not 0.21% (the pool differs, so rounding lands differently; the 20 ft price is still a guess). `engine.test.mjs` and `stackfloors.test.mjs` pass (85). No framer's takeoff compared. Next: the exact steepest-edge weights, only if a profile shows the row-norm pass.
- 2026-11-09 (later): tried to see whether exact dual steepest-edge weights are worth pricing in `lpDualSettle` (`engine.mjs`). Measured the approximate rule's value on the 950-piece, 190-length synthetic order (3 runs each): with the row-norm term in the leaving-row score, 1.5 s, cost 3391.75; with the term removed (most-infeasible-row rule, `nn = 1`), 2.3 s, cost 3390.25. So the norm term already saves about a third; a profile puts 2.4 s of a 4.3 s profiled run in `lpDualSettle` (pivot inlined) and 1.9 s in the knapsack closures, so exact updated weights could trim pivots but not more than a fraction of that. Not built: the gain is bounded and the weights must be updated per pivot through the whole tableau. No engine change. Next: nothing here until a real house's order takes longer than a few seconds (the Schultz three floors take 6.8 s of CPU in all); spend the run on a real framer's takeoff instead. Synthetic order only.
- 2026-11-09 (later): regenerated `sample-bid-package.html` (`node build-sample-pack.mjs`); the committed copy predated the cutting-stock speedups and `sample-pack.test.mjs` failed on `main`. The current engine's lumber line is the cheaper one ($2,384.44, 236 2x4 boards, was $2,389.60 / 238 across the old engine commits), so no regression; sample-pack and sensitivity suites pass. Invented sample only.
- 2026-11-10: the CLI refuses an option it does not read (`unknownFlag` in `cli.mjs`). Before, any unknown `--flag` was ignored, so a misspelt `--wholehouse` or `--add-bord=2x4:20ft` quietly printed the plain order, and `--drilling=x` or `--skip-refused=3` (flags that take no value) did nothing. Found by running the CLI on the example plan with odd flags by hand. Now exit 1 with a "Did you mean" suggestion; a test (`cli-flags.test.mjs`) checks the known-flag lists against every `--flag` in `cli.mjs` and in `--help`, so a new flag cannot be forgotten. Venture suite 1163 pass, 1 skipped. Invented plan only.
- 2026-11-10 (later): the CLI refuses a value flag written with nothing after the equals sign. Before, `--storey=`, `--ifc-json=`, `--compare=`, `--door-layer=`, `--swing=`, `--units=`, `--wall-layer=` and `--window-layer=` were read as no option and printed the plain order, while `--rim-lap=`, `--panel-max=`, `--add-board=` already refused. Found by running the CLI on the example plan with every value flag set to empty and bad values (the bad-value cases for `--add-board`, `--rim-lap`, `--stack` all held). `--orders=` stays allowed. Test in `cli-flags.test.mjs`; CLI suites 65 pass. Invented plan only.
- 2026-11-10 (later): the CLI refuses a plan JSON of the wrong shape in plain words. Before, `null`, `5`, `{"walls":5}`, `{"walls":[5]}`, a `stock` of bare numbers or `"openings": 3` printed raw JavaScript messages ("Cannot create property 'length' on number '96'"). Found by feeding the CLI hand-made malformed plans. Test in `cli-plan-shape.test.mjs` (66 pass with the CLI suites). Invented inputs only.
- 2026-11-10 (later): a schedule date that does not exist is refused. Before, `--orders=2026-02-30` (and a plan `schedule.start`, `notBefore` or `deadline` of `2026-02-30` or `2026-04-31`) was read as the next month's day, so order-by dates were quietly computed from March 2. Found by running `--orders` with odd dates by hand. Now each must round-trip as a real calendar day (leap days still pass). Tests in `procurement.test.mjs`; procurement, schedule, risk and CLI suites pass (101). Invented inputs only.
- 2026-11-10 (later): the CLI refuses options that do nothing for the input. Before, `--units=`, `--storey=`, `--wall-layer=`, `--door-layer=`, `--window-layer=`, `--ifc-json=`, `--double-line` and `--single-line` on a plan JSON (they only steer reading a .dxf or .ifc), and `--swing=` without `--sensitivity`, were accepted and silently ignored. Found by running the CLI on the sample plan with odd flag values by hand. Test in `cli-flags.test.mjs`; CLI suites 66 pass. Invented plan only.
- 2026-11-10 (later): `--orders` shows the schedule's own reason when the schedule is refused. Before, a plan with no `schedule`, or an activity with `days: -1`, printed only "The schedule has problems; fix them first (--schedule)." with nothing to fix. Found by running `--orders` and `--orders=abc` on the example plan (the bad-date cases held). Test in `cli.test.mjs` (69 pass with procurement and CLI flag suites). Invented plans only.
- 2026-11-10 (later): `--schedule` exits 1 when the plan's schedule is refused (none, or a bad activity). Before, the text, `--json` and `--csv` forms printed the reason but exited 0, while `--orders` and `--risk` exited 1, so a script could not tell. Found by running every report flag on one small plan and comparing exit codes. Test in `cli-plan-shape.test.mjs`; CLI suites 63 pass. Invented plan only.
- 2026-11-10 (later): the CLI refuses `--panel-order`, `--pull-lists`, `--panel-sheets` and `--sheathing-psf=` unless a positive `--panel-max=` is given. Before, each printed the plain order with no word that it did nothing. Found by running the CLI on the example plan with odd flag combinations by hand. Test in `cli-flags.test.mjs`; one `cli.test.mjs` assertion that relied on the ignored `--sheathing-psf` now adds `--panel-max`. Venture suite 1170 pass, 1 skipped. Invented plan only.
- 2026-11-10 (later): the CLI refuses two output formats at once (`--json`, `--csv`, `--pdf`). Before, `--json --csv` printed JSON and `--csv --pdf` printed a PDF with no word that the other flag was dropped. Found by running the CLI on the example plan with pairs of report flags. Test in `cli-flags.test.mjs`; CLI and procurement suites pass (83). Invented plan only.
- 2026-11-10 (later): the CLI refuses `--drawings` beside `--json` or `--csv`. Before, the HTML shop drawings printed and the other format was dropped with no word. Found by running the CLI on a small plan with pairs of report flags. Test in `cli-flags.test.mjs`; CLI suites pass (66). Invented plan only.
- 2026-11-10 (later): the CLI refuses `--drawings` beside `--pdf`. Before, the PDF printed and the HTML request was dropped with no word. Found by running the CLI on the example plan with pairs of report flags. Test in `cli-flags.test.mjs`. Invented plan only.
- 2026-11-26: outline roof sheathing laid some courses short of their plane (outline-plane-depth-breaks, `outlinesheathing.mjs`). Two eave sides on one line facing the same way are one plane, split between them by a 45-degree line no roof line marks; where one side's share runs out, the other side's section turns, a kink that was not among the depths `bandArea`, `coursePieces` and `runEnds` sample (only the roof lines' heights were). Every plane's own depth is now a break too. Before: the four-column step the ROADMAP flagged (89 in columns 240/312/240/336 deep, 6:12, 18 in eave) counted 1004.18 sq ft of planes against the eave line's 1003.06 and was refused; worse, over 400 seeded comb outlines (steps on both long sides, heights from three values) the area check failed on 2 but 27 planes on 23 outlines had a course up to 96 in short of the plane's section with the check passing, so the sheet count was low with no warning. After: 0 and 0; the 200 stair-step outlines are unchanged apart from the one that now passes (6,963 to 6,927 sheets with cut-down triangles, 34 better, 81 cut down). Tests in `outlinesheathing.test.mjs` (the flagged outline, a cross-shaped outline, and the 400 comb outlines each checked course by course against `planeSection` at 19 depths; all three fail before the fix). Invented outlines only; no framer's takeoff compared.
- 2026-11-27: Checkout on Paddle, part 1 (checkout-on-paddle-part-1). The Lemon Squeezy licence-key design (`licence.mjs` posting to a public validate URL, `checkout.mjs` with checkout links and variant ids) is replaced by the portfolio's shared Paddle path, `platform/billing/`, which the free edition's bid package already uses: the paid edition is its own catalogue product, `residential-takeoff`, a one-off "Job report" (`catalogue.mjs` gained `dir`, since this page lives under `apps/`; `sync.mjs` writes `paddle.mjs` and `checkout.mjs` here). Buy opens Paddle's overlay with a random claim code; the owner's billing Worker signs an Ed25519 key from Paddle's `transaction.completed` webhook; the page fetches it by claim code, checks it offline against the public key and keeps it in this browser. A valid key is the Job report plan (`billing.mjs` `PRODUCT_PLAN`), and the free edition's bid-package key is another product and unlocks nothing here. The ROADMAP's plan of a separate Worker that asks Paddle's API with an owner key, and its own deploy workflow, was dropped: the shared Worker needs no Paddle API key and already exists. Still dark: the catalogue has no Paddle values, so no Buy button and every feature open. Tests: `billing.test.mjs`, `licence.test.mjs` (the shared `testkit.mjs` contract), `licence-fuzz.test.mjs`, `checkout.test.mjs` (generated copy), `platform/billing/billing.test.mjs` (`ventureDir`). Not run against Paddle: the sandbox purchase is the owner's step.

- 2026-11-28: supplier price lists, part 1 (`pricelist.mjs`, CLI `--price-list=FILE`, page file input under "Lumber you can buy"): a yard's CSV reprices the lumber list and fills the budget's prices; unlisted lengths of a priced size dropped, unpriced sizes named, every unread row listed. `pricelist-bench.mjs`: 1.3-5.3% cheaper lumber than optimising on length then pricing, on invented lists; 0% on the flat control. Next, if people use it: a real yard's export run through it, and the suite's per-org price list (step 4 above).
- 2026-11-30: supplier price lists, part 2 (supplier-price-lists-exterior-roof-rows). `pricelist.mjs` reads siding, siding starter, house wrap, flashing tape, drip cap, caulk, corners, undersill trim, soffit panels and vents, fascia, siding and roofing nails by name, and J-channel into the soffit and siding prices (both when the row names neither); a per-square, per-foot, per-pound or per-carton price on a by-the-piece item is refused, and "drywall corner bead" is no longer read as a drywall sheet. `materiallist.mjs` takes the plan's `prices`: roof, subfloor (hangers only when single and double are both priced), siding and soffit rows priced in the budget's order, culls priced, and `unpriced` names every row to buy with no price. Example ranch with its gable roof on an invented yard list: roof rows $3,224 of $7,478 (43%) the priced total used to leave out silently. `materiallist-prices.test.mjs`. Not done: the page's material-list download is still unpriced (it has no `--priced` switch), and no real yard's export has been run through it.
- 2026-11-30: priced material-list download on the page (priced-material-list-download), closing the part 2 entry's first "Not done". A "Price the supplier material list" box beside the download (ticked by itself when a yard's price list is loaded) passes the plan's board prices and the budget's price lines to `materialList`; the status line gives the priced total, names the rows to buy with no price, and says when the board prices are still the 1-per-foot placeholder. `materialListCsv` ends a priced list with a `Total` row (cost of the priced rows, count of unpriced rows to buy), which the contractor suite's estimate import skips as a total row (`estimate-import.test.ts`). Clicked in Chromium (`eval-material-list-click.mjs`: example house plus an invented yard list, rows sum to the total, $7,184.16 priced with 14 rows unpriced); `materiallist-prices.test.mjs`. Not done: no real yard's export has been run through it.
- 2026-11-30: supplier price lists, part 3, comparing yards (`yards.mjs`, CLI `--compare-yards=a.csv,b.csv[,...]`, text, `--csv`, `--json`; claim supplier-price-lists-compare-yards): the plan priced by each yard's list in turn, each yard's lumber order optimised on its own board prices, then only the lines every yard priced compared (lumber by size, other lines by section and item), lines some yards priced listed rather than netted, sizes no yard priced named, and the cheapest yard per line summed as a split order (an upper bound: delivery and minimums are not in a price list). Hand sums and a 300-case seeded property test in `yards.test.mjs`; the CLI's lumber lines match each list's own `--price-list` budget. Invented lists only. Not done: the page (two file inputs under "Lumber you can buy"), and a real pair of yard quotes for the same house.
- 2026-11-30: comparing yards on the page (supplier-price-lists-compare-yards-page): one multi-file input under "Lumber you can buy" ("Compare lumberyards on this job", 2 to 8 CSVs, each yard named after its file). Each yard's list is applied to the run's plan, the walls' order re-solved on that yard's boards with the same extra pieces (floor, roof, stairs, nailers; `last.extraCuts`), budgeted with the typed prices plus the list's, and passed to `compareYards`; the card shows the same-scope totals, the split, the line-by-line table, the lines only some yards priced, the sizes no yard priced, and a CSV download (`yardsCsv`). The lumber table and typed prices are not changed. Events `yards_compared`, `yards_csv_downloaded` (named in the privacy line). `eval-yards-click.mjs`: two invented yards on the example house, totals 1,232.90 and 1,308.00 equal the CLI's `--compare-yards` on the same lists, split 1,214.40, treated plates listed as priced by one yard only, refusals for one file and an unreadable list, no page errors. Not done: an outline roof's framing is chosen from the page's lumber table, not each yard's (its pieces are still bought from each yard's boards), and no real pair of yard quotes yet.
- 2026-12-01: an outline roof framed on each yard's boards (compare-yards-outline-roof), closing the entry above's first "Not done". The page now frames the outline roof again for each yard (`outlineRoofParts`, the same frame and sheathing code `run()` uses, on the yard's `applyPriceList` stock) and swaps those pieces for the ones laid out on the page's table. Found while checking that gap: a yard whose boards cannot frame the roof (a 198" hip, 10 ft 2x8s) was compared without its rafters, hips and valleys and so looked cheaper, on the CLI as well as the page. Both now refuse that pair, naming the yard and the member; when no yard frames it the yards are compared without the roof's framing and the output says so (`main`'s `--budget --json` result carries `roofFramed`). Before: the 30 x 30 ft stair-step at 6:12 (its hips longer than the page's 16 ft 2x8s) was 1,143.02 at both of two 20 ft yards on the page against the CLI's 1,944.02 and 1,928.12; after, the page equals the CLI. `eval-yards-click.mjs` (fails on the old page), `yards.test.mjs`. Invented lists only. Not done: a real pair of yard quotes.
- 2026-12-01: hand-off to estimating, front door and fix (hand-off-estimating-takeoff-to-estimate-page). `how-to-turn-a-takeoff-into-an-estimate.html` answers "takeoff vs. estimate" on the bid guide's house: the priced material list ($5,051.80; 16 lumber rows, 3 subfloor rows, 15 member rows) imported into a PayApps estimate, three labor lines ($4,689.00), 8% tax and 21% markup to $12,275.38 (17.36% margin), won into three schedule-of-values lines with their cost budgets. Every figure is computed by the suite's own import and estimate code from this app's own output, in `ventures/payapps/apps/payapps/src/shared/takeoff-handoff-parity.test.ts` (which also reads the page), not by hand. Running it found the hand-off's bug: the 15 "Members cut from those boards" rows came in as $0 lines to price (billing the lumber twice) and a $0 schedule-of-values line; the suite's import now leaves them, and unpriced sq ft / ft / squares measurements, out of a file with this list's exact header (the same rows `toBuy` leaves out of `unpriced`). Both editions carry the page byte-identical (free `ventures/wall-framing-takeoff/` too), linked from the bid guide, in their more-tools blocks, sitemaps and llms.txt; `payapps-ci.yml` checks this app out for the test. Not done: the import does not yet read `cut length:` rows (dormer pieces without a stock list) as anything but $0 lines to price.
- 2026-12-01: front door for comparing yards (compare-lumber-quotes): `how-to-compare-lumber-quotes.html` (both editions, byte-identical) walks the example ranch, whole (walls, framed floor, gable roof, wall sheathing), through three invented yards' lists by the CLI's own `--compare-yards` (`yard-quotes-bench.mjs`, every figure pinned by `yard-quotes-bench.test.mjs`). It shows the four mechanisms a builder trips on: a lumber-only quote's total about half the others (4,771.41 against 9,829.50), so compare the six lines all three priced (Valley 108.59 under Hilltop); a by-the-foot yard with no 14 ft 2x10 paying 300.96 more on 2x10 (166-1/2 in joists from 16 ft boards) but least on 2x4 (two studs per 16 ft board, 156 boards against 262); one yard's lumber list sent to another finding 279 boards it does not stock; and a 14 ft-max 2x8 yard refused rather than priced short. The split (209.89 under the cheapest yard) is called an upper bound before delivery. Invented prices only, said on the page; the yard comparison is the paid edition's, not on sale, and the free edition's CTA is the takeoff that makes the lumber list. Added to both more-tools blocks, sitemaps and llms.txt. Not done: a real pair of yard quotes for the same house (the entry above's gap), which would replace the invented lists.
- 2026-11-29: ice and water shield counted in whole courses (underlayment-ice-shield-rolls). `roof.mjs`'s `iceShield` ordered the eave strip's area x 1.10 / 200 sq ft, as if a 36 in roll could be cut to the 37.9 to 46.9 in that 24 in inside the wall takes behind a 12 in overhang; laying the courses out (free edition's `underlayment-bench.mjs`, 16 houses x gable and hip) showed it 1 or 2 rolls short on all 32 roofs (37 rolls against 56 laid on the gables, 57 against 80 on the hips). Now: courses of `iceShieldWidth` (36 in) lapped `iceShieldLap` (3 in), each hip course shortened at its 8 diagonal ends and lapped 6 in over each hip, `iceShieldCourses` and `iceShieldLaid` reported, default waste 1.05 for end laps; never under the laid count, at most one roll over, in both editions (`roof.test.mjs` hand sums). The material list and budget follow by themselves. The underlayment rule was checked the same way and is within one roll. Typed roll sizes and laps, invented houses; no roofer's order compared.
- 2026-12-01: floor joists counted, front door (how-many-floor-joists). `how-many-floor-joists.html` answers "how many floor joists do I need" from `floor-joist-bench.mjs` (pinned by `floor-joist-bench.test.mjs`): the rule width / spacing rounded up + 1 against `joistCentres` on every width from 20 to 60 ft at 12, 16, 19.2 and 24 in (at 16 in 331 of 481 widths match, 150 one over, the widths 1 to 5 in past a multiple of the spacing where the layout drops a mark beside the end joist; never under), then the 2x10 boards the cutting-stock solver buys for the eight subfloor-bench floors with a mid-depth beam: lines x 2 + rims is the count or 1 over plain, a 42 x 120 in stairwell adds 3 to 5 boards and 8 hangers (the shortcut 2 to 5 short), a wall along the joists adds 2, 24 in saves 18 to 29. Linked from `floor-calculator.html`, the more-tools block, sitemap and llms.txt. Generated floors only; spans not checked; no framer's order compared.
- 2026-12-02: joist hangers counted, front door (how-many-joist-hangers). `how-many-joist-hangers.html` (both editions, byte-identical) answers "how many joist hangers do I need" from `floor.mjs` and `deck.mjs` via `joist-hanger-bench.mjs` (pinned by its test, both editions): 4 doubles at the header ends plus one single per tail joist; 784 openings 24 to 72 in wide slid across 16 in of layout an inch at a time, 4 + 2 x (width / spacing) rounded down matched 459 and rounded up 367, and the count moved with position on 46 of 49 widths (a 42 in stair took 8 or 10, framed at 46-1/2 or 62-1/2 in clear). Decks: one per joist on a ledger, two freestanding. Linked from the floor calculator, the floor-joists page (whose fixed "8 hangers" now says it is one position) and every more-tools block. Found: an opening typed with both edges exactly on layout marks keeps those layout joists as its trimmers and frames 1-1/2 in under the typed width (48 in typed, 46-1/2 in clear); the page says so (Known gaps). Not done: a flush beam's hangers, a stair parallel to the joists, any real plan.
- 2026-12-01: drywall sheets counted, front door (how-many-sheets-of-drywall). `how-many-sheets-of-drywall.html` (both editions, byte-identical) answers "how many sheets of drywall do I need" from `drywall-bench.mjs` (pinned by `drywall-bench.test.mjs`): the inside faces of the outside walls and a flat ceiling of the four siding-bench houses hung by `drywall.mjs` with 8 and 9 ft walls and 4 x 8 and 4 x 12 sheets (16 cases), packed and with joints on framing, against area / sheet, + 10% and + 15%. Hung counts ran 2 to 13% over the bare area count; + 10% covered the packed hang on 14 of 16 and was 2 sheets short on the 32 x 48 ft house with 12 ft sheets (each 32 ft ceiling course takes 12 + 12 + 8 ft and its 4 ft offcut fits nothing: 36 ceiling sheets for 32 of area); + 15% covered all 16. Linked from `drywall-calculator.html`, the more-tools block, sitemap and llms.txt. Not done: the packed hang never joins two offcuts within a course, so on that house the joist-snapped hang bought 2 fewer sheets than the default; partitions and closets are not in the bench. Invented houses only.
- 2026-12-01: roof trusses counted, front door (how-many-trusses). `how-many-trusses.html` (both editions, byte-identical) answers "how many roof trusses do I need" from `how-many-trusses-bench.mjs` (pinned by `how-many-trusses-bench.test.mjs`): the length / spacing + 1 rule against `roof.mjs`'s truss layout on every length from 20 to 60 ft at 24, 19.2 and 16 in (at 24 in it matched on 381 of 481 lengths and was one over on 100, never under), and the four rafter-page houses at 6:12 framed with trusses at 24 in beside 2x8 rafters at 16 in: 96 trusses against 300 rafters and barge rafters, 192 uplift ties against 284 (`fasteners.mjs` rafterTies: two per truss, one per rafter), the same 238 sheathing sheets with 14,662 nails against 16,756 (56 a sheet at 24 in, 64 at 16 in). Linked from `roof-calculator.html`, `how-many-rafters.html`, the more-tools block, sitemap and llms.txt. Not done: hip truss sets (the calculator refuses trusses on a hip), truss prices, and the rake overhang on a truss roof (the truss maker's detail, not counted). Invented houses only.
- 2026-12-06: RoofSnap alternative, buyer-intent front door for roofers (roofsnap-alternative). `roofsnap-alternative.html` (both editions, byte-identical) puts RoofSnap's prices as its own pricing page listed them on 2026-12-06 (Half Snap $13 pay-as-you-go or $10 with a subscription, small residential Full Snap $35 to $55 or $11 to $37, subscription from $105 a month per user, $52 to $78 on annual plans) beside the free roof calculator, with a year of reports at 2 to 20 roofs a month ($312 to $8,400 at the lowest listed prices) and the calculator's material list for the roofing guide's 28 x 40 ft 6:12 hip roof (49 bundles, 4 cap, 2 starter, 5 underlayment, 5 ice shield rolls in 2 courses, 15 drip edge pieces). Figures from `roofsnap-alternative-bench.mjs` (layoutRoof via `roof-estimate-guide-bench.mjs`), pinned by its test, which also checks each figure quoted from a sibling page is still there. Says plainly that the calculator measures nothing and where RoofSnap is the better pick (roofs you cannot get onto, cut-up roofs, proposals and payments in one app). Linked from more-tools, sitemap and llms.txt. Not done: no subscription break-even (its included images and member pricing cannot be valued from the pricing page); EagleView, Hover and Roofr pages not written.
- 2026-12-06: How much does it cost to frame a house, search front door (cost-to-frame-a-house). `how-much-does-it-cost-to-frame-a-house.html` (both editions, byte-identical) answers the cost query with the counted order instead of a guessed price: the whole-house ranch's 16 board lines (465 boards, 5,898 bd ft), 114 sheets and three labour bases (211.5 ft of wall, 1,120 sq ft of floor, 13.28 squares) as a worksheet the reader types their own prices into (nothing sent anywhere; blanks listed, not guessed), what each pricing unit is worth on the house ($590 per $100/MBF, $114 per $1 a sheet), and the variants table in board feet, sheets and dollars per $100/MBF. Figures from `cost-to-frame-bench.mjs` (whole-house-bench.mjs now also returns `roofSquares` and the raw `orders`), pinned by its test, which also checks the figures shared with the lumber page. Worksheet clicked in headless Chromium at 390 px (no horizontal scroll, totals tie). Linked from more-tools, sitemap and llms.txt. Not done: no measured lumber or labour price (none sourced; the page says so), the worksheet does not re-solve the board mix at typed prices (the app does, from a yard's price list).
- 2026-12-04: ceiling joists counted, front door (how-many-ceiling-joists). `how-many-ceiling-joists.html` (both editions) answers "how many ceiling joists do I need" from `how-many-ceiling-joists-bench.mjs` (pinned by `how-many-ceiling-joists-bench.test.mjs`): the length / spacing + 1 rule against `roof.mjs`'s joist lines on every length from 20 to 60 ft at 16 and 24 in (331 and 381 of 481 match, never under); the piece and board for 2x6 joists 20 to 40 ft wide (one board to 24 ft, then two pieces lapped 6 in over a mid-span bearing wall, half the width plus 3 in, which on 28, 32, 36 and 40 ft takes the next board up: 4 ft more per line than the width, 2 ft of it saved by a wall 3+ in off centre); and four houses at 16 and 24 in through the cutting-stock solver (4,836 ft bought at 16 in against 4,380 ft of lines x width). Linked from the more-tools block, sitemap and llms.txt. Not done: no real plan's joists compared; ceiling joists perpendicular to the rafters, rafter ties and strongbacks are not modelled. Invented houses only.
- 2026-12-06: collar ties counted, front door (how-many-collar-ties). `how-many-collar-ties.html` (both editions) answers "how many collar ties do I need" from `how-many-collar-ties-bench.mjs` (pinned by `how-many-collar-ties-bench.test.mjs`): the engine's tie on every other rafter pair against the 4 ft spacing rule on 481 lengths (16 in: more on all; 24 in: 191 match, 290 one fewer, the far gable pair, last tie always within 30 in of the far wall), the deepest drop in the upper third of the rise for 20 to 40 ft at 3:12 to 12:12 (the 24 in `collarDrop` default fits 28 of 42 roofs, none at 3:12), and four houses at 6:12 ordered through the cutting-stock solver. Linked from more-tools, sitemap and llms.txt. Not done: the engine still defaults `collarDrop` to 24 in on every roof and lays ties on every other pair at 16 in; a default of min(24, rise / 3) and a `collarEvery` option would follow the page's findings. Rise is the theoretical rise, not a measured attic; generated roofs only.
- 2026-12-01: what takeoff software costs, front door aimed at buyers rather than DIY searches (takeoff-software-cost). `takeoff-software-cost.html` (both editions, byte-identical) puts the monthly prices bets.md gathered on 2026-11-24 (Handoff from $149, Buildxact about $199, Togal.AI $249.99 to $299.99; roof reports $13 to $38) beside the $29 Job report: a monthly plan is cheaper from 6, 7, 9 and 11 houses a month, and up to 5 a month per house is cheaper than every price listed. Figures from `takeoff-software-cost-bench.mjs`, pinned by its test, the $29 pinned to `plans.mjs`. Prices compared, not features; linked from the framing-takeoff how-to, more-tools, sitemap and llms.txt. Not done: prices not re-read (no outside hosts this session); a features comparison needs each vendor's page read first.
- 2026-12-02: a door or window dragged onto another wall in the sketch's Move tool (framing-posts-fold-dec2), closing the README's "Not yet: a drag to another wall in the page" (the engine's `moveOpeningToWall` had shipped 2026-11-08 with nothing calling it). Slide an opening until the pointer is within 10 in of a different wall, nearer than its own, and it moves there, centred on the pointer, width kept; refusals (wall too short, spot taken) leave it where it was, with the reason. `eval-sketch-click.mjs` drags a 48 in door from the top wall onto the right-hand wall and undoes it. Also fixed in both editions' `eval-sketch-click.mjs`: its "walls table has 5 rows" check counted the example house's 8 rows because it did not wait for the on-demand `sketchplan.mjs`; it now waits for "Sketch loaded" (it had failed on every run, page unaffected). Same PR: the customer post on drawing or tracing a plan (`docs/posts/2026-12-02-draw-or-trace-a-floor-plan-for-a-framing-takeoff.md`), 8 thin sketch posts folded into it, and 2 thin sheathing posts folded into the wall sheathing guide (its supplier-list section now mentions the sheet marks on the wall drawings).
- 2026-12-03: deck boards counted, front door (how-many-deck-boards). `how-many-deck-boards.html` (both editions, byte-identical) answers "how many deck boards do I need" from `how-many-deck-boards-bench.mjs` (pinned by `how-many-deck-boards-bench.test.mjs`): `deck.mjs`'s decking layout (5/4x6 at a 3/16 in gap, joints on joists, bought from 8/12/16/20 ft by the optimizer) on every deck 8 to 30 ft wide and 8 to 16 ft deep (207). Rows = depth / 5-11/16 matched all 207; depth / 5.5 is one row over at 7 of 9 depths; square feet x 12 / 5.5 + 10% was short on 41 decks (up to 44 lf), all 9, 10, 13, 14, 17 or 18 ft wide; 8/12/16/20 ft widths wasted nothing, 13 ft wasted 23.1%, 6.9% overall; 336 to 367 screws per 100 sq ft on five worked decks. Linked from `deck-lumber-calculator.html`, the more-tools block, sitemap and llms.txt. Not done: picture-frame borders, stairs and 10/14/18 ft decking lengths in the sweep; composite and hidden-fastener boards. Invented decks only.
- 2026-12-03: hand-off to estimating, cut lengths (import-cut-lengths), closing the 2026-12-01 hand-off entry's "Not done". A dormer piece longer than every board in the plan's stock list (a `cut length:` row, no board counted) still came into a PayApps estimate as a bare $0 line, counted in the generic "price these" note. The suite's import (`ventures/payapps/apps/payapps/src/shared/estimate-import.ts`) now keeps it as a line, flags it "special order: ... price a longer board or an engineered member", and gives it a note of its own instead of the generic one; a priced cut-length row, or the same note in a sheet that is not the takeoff's list, is left alone (`estimate-import.test.ts`). `takeoff-handoff-parity.test.ts` runs it end to end on this app's own output: the worked 6 ft dormer with the 2x8 boards over 160 in taken out of the stock list, one special-order line per cut-length row. The hand-off page says so in both editions (byte-identical). Not done: no real dormer job has been through it.

- Sale terms (2026-11-28, takeoff-sale-terms): Terms of Sale, Refund Policy and Privacy notice
  pages (`terms.html`, `refunds.html`, `privacy.html`) served beside the app for Paddle's website
  review; the footer's "no analytics vendors" line corrected to name the host's cookieless Cloudflare
  Web Analytics, and the page added to the analytics-claims guard.
- Free-edition fixes ported (2026-11-30, port-takeoff-drift-2026-11-30; `edition_drift.py --slug
  wall-framing-takeoff`): bid leveling refuses a negative, NaN or text tolerance and prices a gap from
  the other bids' lump sums when none gave a unit price (a rival who skipped a line could be named
  lowest leveled); `--doors-to-floor` alone now frames a door a threshold (2 in or less) above the
  plate, and a non-list `walls` or `openings` is skipped instead of thrown on; `hasHeaderTable` so a
  plan with only `headerTables` or a wall's own table is no longer skipped by the CLI; the proposal
  names unnamed payment milestones, prints the payment schedule and clamps `validDays`; panel and
  sheathing page houses space openings with equal gaps (two windows on a 108 in wall had 0 in
  between; the sheathing page's 6-window example is now 32 sheets, not 33); `paver` and
  `headerTables` are no longer flagged as misspelt plan keys; a per-foot wall brace price prints in
  the fasteners text; a short ridge at 1/300 reports the share it really supplies and says when the
  balanced option is not met. Tests ported with them (`shallowheaders.test.mjs`,
  `hostile-nested-lists.test.mjs` new). Left: the free edition's guide-page links in `more-tools.mjs`
  (those pages live only in the free edition) and its `layerPattern`-less CLI (the paid one is ahead).
- Guide pages ported and licence wording fixed (2026-11-30, port-more-tools): the free edition's ten
  measured guides (framing takeoff from plans, the Excel template, bidding a framing job, lumber waste,
  roof and wall sheathing sheets, roof sheathing waste, shingle bundles, siding, underlayment rolls)
  copied here with their benches and tests, so the paid engine is now checked against every figure
  those guides quote (all pass unchanged: 1,566 tests); the served app page's more-tools block links
  them (rewritten to `/wall-framing-takeoff/` by the build, which still serves only the paid edition's
  own pages). `edition_drift.py --slug wall-framing-takeoff` reads 0. The 44 calculator copies here,
  the bid-package page, `README.md` and `llms.txt` said "MIT" under this folder's all-rights-reserved
  `LICENSE`; they now say all rights reserved, and the served page no longer says the free edition
  "stays MIT" (its folder is all rights reserved since PR #19560; the version frozen at `cf0b6311f`
  was MIT, which the page now says).

- Step flashing (2026-11-30, step-flashing): `stepflash.mjs` counts one piece per shingle course a wall crosses along the slope; the gable and shed dormer results carry the two cheeks' count (`flashing.stepPieces`, optional `shingleExposure`), on the card text, the CLI and the supplier material list's Dormer section. `step-flashing-bench.mjs` counts 20 sidewalls, 12 dormers and 15 chimneys against three shortcuts (plan length / exposure short on all 47, by 1 to 14), quoted on `how-much-step-flashing.html` (both editions). Next, if roofers ask: sidewalls and chimneys typed on the main roof (`roofing.stepWalls`) so the roof card counts them too, with apron and kickout pieces.

- Platform-framed gable ends (2026-11-30, platform-gable): a gable wall with `gable.framing: "platform"` (page:
  "Gable walls" in the settings, "Platform") is framed level to the eave line with its top and cap plates
  (`layoutWall` without the gable), and a triangle stands on the cap plate: a gable bottom plate spliced over
  the gable studs, gable studs stacked on the wall's own layout (long point of the angled cut, none under 3 in,
  one added under the peak), and one sloped gable top plate per slope, cut level where it lands on the bottom
  plate. The roof line and wall height match the balloon gable, so sheathing, siding and panel weights read the
  same `gable`; the sheathing nailer over an opening runs to the level top plate. A header rising into the
  triangle is refused for platform framing. Cut list rows "gable stud", "gable bottom plate", "gable top
  plate". The 28 ft 6:12 gable end: 28 pieces from 28 boards balloon, 53 from 34 platform, no stud over the
  precut (`rake-wall-studs.html`). Tests: `platform-gable.test.mjs`. Paid edition only; the frozen free edition
  is unchanged. Not done: a window or vent inside the triangle, the CLI's help text naming the key, and a check of the triangle's stud lengths against a framer's own
  gable cut list.

- Gable vents and windows in a platform triangle (2026-12-01, platform-gable-vent): `gable.openings`
  (offset, width, height, `bottom` above the gable bottom plate, default 1-1/2 in so the sill sits on it)
  framed with a full gable stud each side as the king, a flat header and sill ("gable header", "gable
  sill" in the cut list) and cripples on the layout above and below ("cripple"). Refused with a reason
  when the header would hit the sloped plate, a king leaves the wall, two openings share a king, or the
  gable is balloon framed. Page: a "Gable vent" column per wall (`18 x 24 @ 12`, centred under the peak),
  driven in Chromium. The CLI help now names the gable keys (`framing`, `openings`). The 28 ft 6:12
  platform gable with an 18 x 24 vent: 60 pieces from 36 boards (`rake-wall-studs.html`, pinned by
  `platform-gable.test.mjs`). Not done: an off-centre or second vent on the page (the plan key takes
  any number), the vent's area taken off the gable sheathing and siding (landed next entry), and the framer's cut-list check
  above.

- Gable vent area off the sheathing and siding (2026-12-01, gable-vent-area-sheathing-siding): a vent or
  window in a platform gable triangle (`gable.openings`) is now cut out of the gable sheathing panels it
  crosses (`areaCovered` down, `areaCutOut` up, the panel's `cutouts` name it; panel breaks do not move,
  since its kings are full gable studs and only cripples stand inside it) and out of the siding: lap
  courses the vent clears run short by its width, vertical columns it spans leave a piece above and below,
  and the house wrap's net area drops by its area. The vent's sill sits `bottom` above the gable bottom
  plate on the eave line. Why: the takeoff framed the vent but still bought sheathing and siding as if the
  triangle were solid, so the net areas a sub checks against a supplier's quote were high by the vents.
  The 28 ft 6:12 gable's 18 x 24 vent: 325.5 to 322.5 sq ft sheathed, 566 to 561.5 ft of lap runs, the
  same 9 sheets and 53 boards (`rake-wall-studs.html`). Tests: `gable-vent-area.test.mjs`. Paid edition
  only. Not done: J-channel, trim, tape and caulk round a gable vent (landed next entry), and the
  framer's cut-list check above.

- Trim, flashing, tape and caulk round a gable vent (2026-12-01, gable-vent-trim): a vent or window in a
  platform gable triangle (`gable.openings`) is trimmed as a window in the siding takeoff: J-channel head,
  sill and two jambs, opening trim, undersill, a head flashing, sill and jamb tape and a caulked perimeter,
  each only when its own switch is on (all stay off by default). `gableVents: "flanged"` (page: "Gable
  vents" select in the siding options) is for a louvered vent that brings its own flange or mounting
  block: taped, flashed and caulked, no J-channel, trim or undersill. The siding text names the vents.
  The 28 ft 6:12 gable with an 18 x 24 vent: J-channel 31.3 to 38.6 ft, 4 to 5 pieces with 10% waste; the
  vent adds 6.2 ft of tape and 7 ft of caulk. Tests: `gable-vent-area.test.mjs`. Paid edition only. Not
  done: the framer's cut-list check above, and a vent's own size read from a plan PDF.

- Rake overhang nails and hangers (2026-12-01, rake-overhang-fasteners): with roof framing nails on
  (`fasteners.roofNails`, now also a page select "Roof framing nails"), a framed rake overhang adds
  `rakeBlockEnd` nails at each end of every ladder block or lookout (default 3), `lookoutToPlate` toenails
  where each lookout crosses the gable wall plate (default 2) and `rafterToRidge` at each barge's ridge
  end, as three connection rows and a `rakeNails` record; a cross wing's gable end is counted too.
  `fasteners.rakeHangers` (`true` or `{perPiece: 1 or 2, price}`; page select and price) counts a hanger
  at the inside end of each block or lookout, or at both ends, with a "Rake hangers" budget line (price
  `rakeHanger`). Trusses get neither. The roof note that said "their nails and hangers are not counted"
  now names the two keys. The sample 28 x 40 ft 4:12 roof's 12 in ladder: 32 x 2 x 3 + 4 x 3 = 204 nails;
  its 24 in lookouts: 192 + 64 + 12 = 268. Defaults are common practice typed as numbers, not a nailing
  schedule. Tests: `rake-fasteners.test.mjs` (hand arithmetic). Paid edition only (the free edition's
  `fasteners.mjs` is frozen). The barge's eave end at the fascia: **done 2026-12-01** (barge-fascia-nails):
  `roofNails.bargeToFascia` (0 to 20, default 0, off like `trussToPlate`) adds that many nails at each barge's
  eave end, a "Barge rafters at the fascia" row and `rakeNails.bargeToFascia`; the page's "Roof framing nails"
  select gains "the same, plus 2 nails at each barge's eave end (fascia)". Sample roof at 2: 4 x 2 = 8 more
  (204 to 212); with a cross wing at 3: 6 x 3 = 18. Off by default because whether the fascia is nailed into
  the barge, the barge into a sub-fascia, or both, and with what, is the builder's detail, not a count we can
  default. Tests: `rake-fasteners.test.mjs`.

## Known gaps (quality audit 2026-12-01, the paid edition)

From [`2026-12-01-residential-takeoff.json`](../../../../portfolio/quality/audits/2026-12-01-residential-takeoff.json),
the first audit of this paid edition (it met the bar; craft and fitness 2):

- Rake overhang framing (barge or fly rafters, lookouts or a ladder) is not counted. Since
  2026-12-01 the roof notes say so whenever `gableOverhang` is above 0 (`roof.test.mjs`).
  **Counted 2026-12-01** (rake-overhang-framing): `roof.rakeFraming` ({method: auto, ladder,
  lookouts or none; spacing, default 24 in; lookout size, default 2x4}), CLI plan key and a page select.
  A barge rafter of the common's length on each plane at each gable end (a cross wing's gable end
  too), and a ladder of rafter-size blocks (rake - 1-1/2 in) up to a 12 in rake or flat lookouts
  back to the first rafter at least the overhang in (twice the cantilever since 2026-12-02, below), floor(barge / spacing) + 1 per barge. The
  example ranch goes from 459 to 465 boards (5,773 to 5,898 bd ft); the two guide pages that quote it
  and the roof framing guide were re-run and re-pinned. Tests: `rake-framing.test.mjs` (both
  editions, hand arithmetic). The rake's nails and hangers are counted since 2026-12-01
  (rake-overhang-fasteners, above). Not done: no real roof's rake order compared. (An outline that frames as a gable goes
  through `roof.mjs` and gets its barges; an all-hip outline roof, `hipframe.mjs`, has no gable end. Checked
  2026-12-01: an L outline's roof takes 6 barges and 48 ladder blocks.)
- Wall sheathing breaks panels only on full-height framing, so a wall with a window can take one
  more 4x9 sheet than perimeter / 4 ft (`sheathing.mjs`; 12 ft wall with a 36 in window: 4 not 3).
  **Fixed 2026-12-01** (wall-sheathing-no-rip-kerf), two causes. (1) A 1/8 in rip kerf was charged between
  strips cut from one sheet, so a 32 and a 16 in strip took a sheet each; sheets go up with about a 1/8 in
  gap at their edges, so the kerf is now 0 unless `sheathing.kerf` is typed (as the subfloor since
  2026-11-30). (2) Joints went to the furthest stud in reach, which near a window's king leaves strips that
  pack badly; `wholeSheetBreaks` now picks, among layouts with no more panels, the one with the most whole
  48 in panels. Over 3,575 one-window walls (8 to 20 ft) 15,451 sheets became 15,079 against an area floor
  of 15,070 (kerf alone 15,355, joints alone 15,295); the example ranch's walls 36 to 35 sheets, and the
  counted page's houses now take perimeter / 4 ft plus 0 to 1 standing up. Every wall still passes the
  edge-on-framing check. With prices at 1 per square foot (area), the horizontal layout of the calculator
  page's house now picks 38 4x8s (1,216 sq ft) over 27 4x12s (1,296). Tests:
  `sheathing-whole-sheets.test.mjs` (both editions). Not done: the choice is per wall, not across the
  house's walls together; no real wall's sheathing order compared.
- Roof sheathing nails, H-clips and attic baffles read the roof's spacing with their own defaults, not
  the framing's. **Fixed 2026-12-01** (red team, redteam-roof-2026-12-01): a rafter roof with no typed
  `spacing` is laid at 16 in but its sheathing nails and clips were counted at 24 in (56 nails and 4 clips
  a sheet, not 64 and 6), a truss roof at 24 in with a leftover `spacing: 16` was counted at 16, and attic
  baffles on `trusses: {}` counted 16 in bays (30 on a 40 ft roof, not 20). One `roofSpacing(roof)` in
  `roof.mjs` now gives every reader the spacing the roof is laid at (trusses 24 in, rafters 16 in by
  default). Tests: `roof.test.mjs`, `insulation.test.mjs` (both editions). No published page quoted a
  figure that changed (the example roofs type `spacing: 16`).
- The PDF wall finder has been measured on one commercial sheet, never on a residential permit set,
  and opening heights and headers are still typed. That is the bet's wedge; measure it first.
  **Measured 2026-12-05** (residential-plan-wall-bench, `docs/plan-pdf-adu-sheet.md`,
  `planpdf-adu-bench.mjs`): Escondido's public-domain pre-approved ADU Plan 1, sheet A1-101, 12 walls
  (140.2 ft) traced by hand and scored wall by wall. Recall 99.3%, but 409.6 ft found: every exterior
  wall came in three times (159.5 ft of second copies), since it is drawn with four or more parallel
  lines. `mergeTwins` now folds centre lines under 3 in apart (`TWIN_MAX`) into one: 241.1 ft found,
  recall 99.6%, 0 ft doubled, 100.8 ft on no wall (a dimension line, a keynote leader, the laundry's
  bifold lines, casework). Merging up to a whole wall thickness was tried and dropped: it folded the
  VA sheet's plumbing chases (two walls 4 in apart). Tests: `planpdf-twins.test.mjs`. Not done: doors
  on this sheet come in as whole wall with no opening (one of six joined); one drafter's linework only.
- The app is a fork of the frozen free edition (216 of 267 shared modules byte copies, 51
  diverged), and `index.html` is a 267 KB single page: every shared fix is made twice.
- Re-audit 2026-12-01 (`portfolio/quality/audits/2026-12-01-residential-takeoff-reaudit.json`): rake
  lookouts reach back only to the first rafter whose face is at least the rake in from the wall, so a
  24 in rake cantilevers 22-1/2 in on a 31-1/4 in back span (about 1.4 : 1). The common rule of thumb is
  about 2 : 1. Either reach further back or name the rule in the rake note. **Fixed 2026-12-02**
  (rake-lookout-back-span), both: lookouts now reach the first rafter whose face is at least
  `rakeFraming.backSpan` (default 2, typed 1 to 4) times their cantilever (rake - 1-1/2 in) in, and the rake
  note names the rule ("two inside for one outside is a rule of thumb, not a span check"). On 16 in centres a
  24 in rake's lookouts go from 4' 5-3/4" (to the rafter 31-1/4 in in) to 5' 9-3/4" (47-1/4 in, against 45
  needed); a 12 in rake's from 2' 1-3/4" to 3' 5-3/4"; 16 in is unchanged. On the 12 bench roofs 24 in
  lookouts now add 192 to 372 ft (9.9 to 12.9% of roof framing) against 174 to 308 ft before;
  `gable-overhang-framing.html` (both editions) re-run and re-pinned. Both editions' `roof.mjs` changed (the
  bench test holds them equal). Tests: `rake-framing.test.mjs` (both editions; the seeded sweep over 400+
  roofs now also asserts back span >= 2 x cantilever), `gable-overhang-bench.test.mjs`. Not done: no
  real roof's lookout detail compared~~, and the page has no field for `backSpan` (plan key and CLI only)~~ (page select "Rake lookouts reach back", 1, 1.5, 2, 3 or 4 x, since 2026-12-03, rake-backspan-page-field; the same change keeps a loaded plan's `rakeFraming.spacing` and `size`, which the page used to drop on every run because it wrote back only `{method}`, and a typed back span that is not one of the five is added to the select as "from the plan"; `eval-rake-backspan-click.mjs` in Chromium: 24 in rake on the example house, 69-3/4" lookouts at 2 x, 101-3/4" at 3 x, a 2.5 x / 16 in / 2x6 plan file run and re-saved unchanged). Still not done: an outline roof (shape "outline") writes no `rakeFraming` from the page at all.
- A floor opening typed with both edges exactly on layout marks keeps those two layout joists as its trimmers, so
  the clear opening between their faces is 1-1/2 in under the typed width (48 in at x = 96 on 16 in centres frames
  46-1/2 in clear); one inch off the marks it frames at 62-1/2 in. Found 2026-12-02 (how-many-joist-hangers);
  either frame such an opening to the outside of the marks or say so in the floor notes. **Fixed 2026-12-06**
  (floor-opening-trimmers, `openingTrimmers` in `floor.mjs`): when the trimmers at or just outside the typed edges
  leave the clear width under the typed width, the side whose face stands further in moves out to the next joist
  (48 in at x = 96 on 16 in centres now frames 80 to 144, 62-1/2 in clear); otherwise the pick is unchanged, so a
  trimmer face still stands up to 3/4 in inside a typed edge but the width always fits. Headers and the subfloor hole
  follow the trimmers' inside faces (an edge joist's inward ply included), and an opening within 2-1/4 in of the
  floor's side, which had framed with a trimmer standing in it or crashed, is refused. On the joist-hanger bench's
  2,548 openings one of the two hanger rules now always matches (was all but 11); the floor-joist, subfloor and
  adhesive benches did not move (their 42 in stairwells fit as before). Tests: `floor.test.mjs` (hand case and a
  600-opening seeded sweep), `joist-hanger-bench.test.mjs`; `how-many-joist-hangers.html` and `llms.txt` re-pinned;
  the payapps vendor copy synced. Not done: the frozen free edition (`ventures/wall-framing-takeoff/floor.mjs`)
  keeps the old pick and its own page.

## Known gaps (quality audit 2026-11-19)

From [`2026-11-19-wall-framing-takeoff-r5.json`](../../../../portfolio/quality/audits/2026-11-19-wall-framing-takeoff-r5.json). The zero-flow water-supply branch it found is fixed (design flow never falls below the largest fixture a run feeds).

- No default header span table, even as a labelled example. Kept on purpose: the code tables are
  ICC's text and the sizing is the engineer's call, so the user types their own (`headers.mjs`).

Closed: two-face outlet cable holes (hand test in `electrical.test.mjs`, 2026-11-28); the
hand-checked jack/king assertion through the CLI and `layoutGable`'s copy of the opening loop
(2026-12-01, takeoff-known-gaps): kings, jacks, header plies, spacers, sills and bottom cripples
now come from one `frameOpening`/`frameSill` pair in `engine.mjs` used by both wall kinds, with
output byte-identical to before on 1,516 generated flat and gable walls, and
`opening-by-hand.test.mjs` checks a window on a flat wall and in a 6/12 gable member by member
from hand arithmetic (the r5 jack mutant, a right-king, right-jack, side-cripple and sill-height
mutant each fail it).

## Next

1. Checkout on Paddle, part 2 (part 1 done 2026-11-27, see Milestones): the owner's steps in
   `platform/billing/README.md`, "Going live" (one set for every pack: billing Worker, key pair,
   client-side token, a $29 "Job report" price in the catalogue's `residential-takeoff` row), then a
   sandbox purchase end to end; then update the free edition's bid-package page and the paid
   page's "Checkout is not open yet" note. Waits on the owner.
2. Material lists from plan PDFs, part 2. Part 1 has two routes, both done 2026-11-27: the free
   `pdf-plan-takeoff` writes the length runs labelled Walls, Doors and Windows on one sheet as a DXF in
   real inches (`wallsDxf` in its `measure.mjs`) that this app opens with `planFromDxf`
   (`pdf-takeoff-walls.test.mjs`); and the sketch takes a vector plan PDF as its underlay at its
   printed scale, with clicks snapping to its line ends (README, "Plan PDF underlay", `planpdf.mjs`).
   Find walls in a box, done 2026-11-28 (find-walls-plan-pdf; README, "Find walls in a plan PDF"):
   two clicks round the floor plan, the PDF's stroked face-line pairs read by `pairDoubleLines` at the
   sheet's scale, joined at corners and tees, offered as a sketch to correct. Measured on a real CAD
   plan, done 2026-11-29 (find-walls-real-sheet, `docs/plan-pdf-real-sheet.md`): the VA Small Home
   prototype, two sheets; door leaves, thresholds, a leader and fill edges came in as walls, so pairs
   whose faces are drawn along under 30% of their length are now dropped (175 to 161 and 166 to 158
   walls; 21 wrong finds and 1 real wall dropped). The same check inside the pairing, done
   2026-11-29 (pairing-face-check, `planpdf-pairing.test.mjs`): a pair under 30% is turned down before
   it is taken, so its lines stay free for the right partner (the page 47 Den wall's case, reproduced
   on a made-up page; re-benched on the real sheet 2026-11-29, real-sheet-rebench: page 47 gains the
   Den's top wall, 158 to 159, page 43 unchanged; the same run found every opening the door-gap bridge
   joined there with no curve read as a window, 21 of 21 really doors, and added the leaf check that
   reads them as doors, `docs/plan-pdf-real-sheet.md`). Slab edges merged onto exterior walls, done
   2026-11-30 on made-up sheets (slab-edge-face-stop, `capOverhang`, `planpdf-slab.test.mjs`; the VA
   sheet's host refused the session, so the real-sheet count waits for a re-bench; it answered again
   2026-12-05, 145 and 147 walls on main; judged by eye 2026-12-06, slab-edge-real-rebench: every slab find gone,
   48 and 185 ft of false line cut, one real 70 in loss, `docs/plan-pdf-real-sheet.md`; A/B by `planpdf-real-bench.mjs --compare cap`). A residential permit set counted wall by
   wall against a hand-traced ground truth, done 2026-12-05 (residential-plan-wall-bench,
   `docs/plan-pdf-adu-sheet.md`: recall 99.6%, each exterior wall's three copies merged into one by
   `mergeTwins`). A door read from a swing arc on a whole wall, done 2026-12-06
   (door-swing-arc-whole-wall, `swingArcDoors`, `planpdf-swing.test.mjs`: the ADU sheet's four swing
   doors placed, 0 before; the VA sheet gains 3 and 2 doors, all five real by eye). Next: doors with
   no arc on a whole wall (bifold, bypass), a second drafter's sheet, and dimension and leader lines (the largest false finds);
   walls drawn as a filled band (fill-edge pairs, text masks skipped) done 2026-11-28
   (filled-band-walls, `planpdf-filled.test.mjs`, made-up sheet only); a door gap bridged into
   one wall with a door, done 2026-11-29 (door-gap-bridge, `bridgeDoorGaps`, `planpdf-doors.test.mjs`:
   a swing arc in the gap makes a door, a glazing line a window, an empty gap or a hall stays two
   walls); a cased opening (an empty gap) joined as a door marked to confirm, with a checkbox to
   leave such gaps as two walls, done 2026-11-29 (cased-opening-gap, `planpdf-doors.test.mjs`,
   made-up sheets only); next, if people use it: the door-gap and cased-opening reading counted
   on a real permit set (how often an empty gap is really two walls that line up). A wall that changes thickness with one face flush
   (a 2x6 run on as a 2x4) found as two walls meeting at the step, done 2026-12-04
   (planpdf-thickness-step, `stepFaces` in `pairDoubleLines`, `planpdf-step.test.mjs`, made-up sheets only;
   `docs/plan-pdf-real-sheet.md`); re-landed 2026-12-06 with guards from the Escondido ADU bench
   (reland-21562: both parts 24 in or more, spacings 0.5 to 4.5 in apart; that sheet 99.6% recall
   either way, 103.5 vs 100.8 ft of line on no wall). A second drafter's sheet, done 2026-12-06
   (second-drafter-sheet, `docs/plan-pdf-sdc-sheet.md`, `planpdf-sdc-bench.mjs`): San Diego County's free
   standard Plan C, AutoCAD LT at 3/8" = 1'-0", 17 walls traced; recall 94.8% to 99.1% after a closet's
   2 ft return beside a bypass door is kept as a return (`facesAcrossGap`, `planpdf-returns.test.mjs`);
   Escondido unchanged, the VA sheet joins 16 more real doors. Grey furniture and casework left out, done
   2026-12-06 (furniture-casework-grey, `faintAbove`, `planpdf-faint.test.mjs`): the PDF reader keeps each
   line's lightness, colour and `gs` opacity both (that sheet plots its furniture at 40% and 30% opacity),
   and strokes 64 lighter than the sheet's ink stay out of the pairing; that sheet goes from 104.3 to 23.4 ft
   on no wall with recall unchanged, Escondido unchanged, VA loses an 82 ft paved-court edge
   (`docs/plan-pdf-sdc-sheet.md`). Next: casework and closet doors drawn at full ink, read from the sheet's
   wall thicknesses; a door sill paired as a 4 ft piece inside a found wall's band (VA vestibule).

