# Detention Pond Sizer

A free browser tool and CLI for site civil engineers, land planners and builders: **enter the drainage area, the
curve number and time of concentration before and after development, a small and a large design storm and the basin
footprint, and get the orifice diameter, the weir length and crest, and the basin depth that keep each storm's
post-development peak outflow at its pre-development peak.** NRCS curve-number runoff, the NRCS triangular unit
hydrograph and level-pool routing. Nothing is uploaded.

**Live tool:** https://marisstella.app/stormwater-detention-sizer/ ·
**Guide:** [how to size a detention pond](how-to-size-a-detention-pond.html)

After using this, you can **lay out a basin and its two-stage outlet before a full model run, and check a model
someone else ran**: in the built-in example (5 acres, CN 61 to 85, 100 x 60 ft bottom, 3:1 sides), a 4.6 in
orifice and a 1.10 ft contracted weir at 2.05 ft hold the 2-year peak to 0.77 cfs and the 100-year to 8.30 cfs in a basin
5.26 ft deep, and the tool warns that the weir's 2.21 ft head is past the range of the weir formula, so the second
stage should be checked as an orifice. The example's storm coefficients are illustrative and belong to no real place.

## Model

- Rain, per storm: an alternating-block hyetograph from intensity = a / (t + b)^n (in/hr, t in minutes) over the
  storm duration, or a 24-hour depth (the NOAA Atlas 14 point value) spread by an NRCS Type I, IA, II or III 24-hour
  distribution (`--smallPattern II --smallDepth 3.5`). The distributions are the 0.1-hour WinTR-20 tables in
  `nrcs-distributions.mjs`, interpolated linearly for other steps; an NRCS storm needs a 24-hour duration.
- Runoff: NRCS curve number on cumulative rain, Q = (P - Ia)² / (P - Ia + S), S = 1000/CN - 10, Ia = 0.2 S.
- Unit hydrograph: NRCS triangular, Tp = Δt/2 + 0.6 Tc, qp = PRF x A(sq mi) / Tp (PRF 484 by default), base set
  so it carries exactly 1 inch; ordinates are step means of the triangle, so volume is conserved exactly.
- Basin: rectangular bottom with side slopes z:1, exact prismoidal storage L W h + (L + W) z h² + 4/3 z² h³.
- Outlet: circular orifice at the invert, Cd A √(2g(h - d/2)) above the crown and scaled by (h/d)^1.5 below it;
  sharp-crested weir by Francis, Cw L' (h - crest)^1.5, Cw 3.33, with L' = L - 0.2 H for a contracted weir (two end
  contractions, the default: a notch or riser slot) or L' = L for a suppressed one (`--weirType suppressed`). L' is held
  at L/2 past H = 2.5 L so the rating keeps rising. A finding warns when the large storm's head exceeds L/3, the usual
  limit of Francis's formula (Brater and King, *Handbook of Hydraulics*); there the opening acts as an orifice.
- Routing: storage-indication (modified Puls), each step solved for the level by bisection (no table interpolation).
- Sizing: orifice by bisection so the small storm's peak out equals its allowable; weir crest at that storm's peak
  level; weir length by bisection so the large storm's peak out equals its allowable; depth = the highest peak level
  of any storm + freeboard.
  Allowable = the pre-development peak of the same storm unless entered.
- Checks: time step against NEH-630 ch. 16's unit duration D = 0.133 Tc (from Tp = D/2 + 0.6 Tc and Tc + D = 1.7 Tp,
  post-development Tc); an orifice under 3 in; an orifice search that hits its 96 in bound (the small storm does not
  control the low outlet, so the diameter is not a design value).

Not modelled: Atlas 14 temporal-distribution quartiles and the newer Atlas 14-based NRCS distributions (NOAA_A to D
and regional ones), the curvilinear (rather than triangular) unit hydrograph, multiple subareas and reaches, infiltration,
tailwater, barrel or culvert control, the emergency spillway, water-quality and channel-protection volumes, metric units.

## Known gaps

From [quality round 108](../../portfolio/quality/audits/2026-11-26-stormwater-detention-sizer.json), after the
2026-11-27 fix (contracted weir, H/L warning, NEH step check, orifice-cap finding, tests for each warning):

- **No orifice or riser-slot model for the upper stage.** When the weir head passes L/3 the tool warns but still
  sizes a weir; the example's own second stage (2.21 ft over a 1.10 ft slot) is such a case. A rectangular-orifice
  stage, with the transition from weir to orifice flow as the water tops the opening, is the next fix.
- ~~No NRCS Type II/III 24-hour distribution~~: Types I, IA, II and III added 2026-11-29 (quality fix).

## Spec sources

The professional who would sign this off: a licensed civil (water resources) engineer; none has yet. Rules: USDA NRCS National Engineering Handbook part 630,
chapter 4 (the Type I, IA, II and III 24-hour distributions, as the 0.1-hour WinTR-20 tables; two independent copies,
USEPA/Data-Processing-for-SWC-and-SWMM-CAT and an extract of the WinTR-20 3.30.1 installer, agree to every digit, and
the tests pin TR-55 table B-2's tabulated hours), chapter 10 (runoff equation; TR-55 eq. 2-3) and chapter 16 (triangular unit hydrograph, PRF 484); Chow, Maidment and
Mays, *Applied Hydrology* (1988), sections 8.2 (level-pool routing) and 14.4 (alternating-block storm). Tests pin
hand calculations (runoff at CN 80 and 61, unit hydrograph peak for 1 sq mi, basin volume, orifice and weir flows),
the exact linear-reservoir solution, mass conservation and an independent RK4 integration (peaks within 0.5 %).
**Unverified** against HydroCAD, HEC-HMS or a reviewed design.

## Run

Open `index.html` through any static server. CLI: `node cli.mjs [--areaAc 8 --postCN 90 ...] [--csv]`.
Tests: `node --test detention.test.mjs page.test.mjs usage.test.mjs`.

## Disclaimer

**No warranty.** This tool is provided free and as-is, without warranty of any kind, express or
implied. It is not engineering, legal or code-compliance advice, and it does not replace a licensed
professional engineer. **You are responsible for reviewing and verifying its output before relying on it**,
and for meeting any obligation it helps you prepare for. To the maximum extent permitted by law, the authors
accept no liability for any loss or damage arising from its use.

Independent of software makers, agencies and standards organisations.

**Privacy.** Nothing is uploaded. Anonymous feature counts (`pond_sized`, `example_loaded`,
`report_downloaded`) are kept only in local storage, can be switched off on the page, and honour Do Not Track.

**Best-effort hosting, no SLA.** These tools are free, experimental, and may be slow, broken, moved, or
taken offline without notice. Do not use this as a system of record.

Free to use and source available (FSL-1.1-MIT, see `LICENSE`). Optional support:
[GitHub Sponsors](https://github.com/sponsors/Duncan-Haywood).
