---
title: "Re-audit: the framing takeoff's pipe sizer no longer passes a starved shower"
seo_title: "Water supply pipe sizing for a rarely used fixture: checking the math"
date: 2026-11-28
tags: [quality-audit, evaluation, testing, construction, wall-framing-takeoff]
description: "The free framing takeoff's pipe sizer no longer passes a 0 gpm shower branch; six outputs recompute by hand and an untested count now has a test."
---

The [wall framing takeoff](https://marisstella.app/wall-framing-takeoff/) lays out studs, kings,
jacks, headers and cripples from walls you type, and its
[water supply sizing page](https://marisstella.app/wall-framing-takeoff/water-supply-sizing-calculator.html)
sizes each pipe run in a house from the fixtures it feeds. The
[2026-11-19 audit](../../portfolio/quality/audits/2026-11-19-wall-framing-takeoff-r5.json) found a
wrong pass a plumber could have acted on, so the tool missed the quality bar that round. This
re-audit ([audit file](../../portfolio/quality/audits/2026-11-28-wall-framing-takeoff-reaudit.json))
checked all eight of that audit's defects against the code as it stands today.

**The high defect is fixed, and the tool meets the bar again.** The sizer uses Hunter's rule:
size each run for the flow it carries 99% of the busiest hour. When every fixture on a branch is
busy less than 1% of that hour, the 99% flow works out to zero. A 300 ft run of 1/2 in PEX to one
shower was being sized for 0 gpm and shown keeping 39.6 of its 40 psi. With the shower running at
2.5 gpm, only about 12 psi would arrive. Now no run is sized below the largest fixture it feeds,
which matches Hunter's curve and the IPC fixture-unit table. The same branch now carries
2.5 gpm, moves up to 3/4 in and loses 5.37 psi. My own Darcy-Weisbach calculation with the
Swamee-Jain friction factor gives 5.33 psi, 0.8% away. If you remove the floor, a test fails.

## What recomputed by hand

| check | by hand | tool |
|---|---|---|
| 300 ft of 3/4 in PEX at 2.5 gpm, 60 F | 5.33 psi | 5.37 psi |
| example main, 12.2 gpm in 1 in copper L | 4.75 ft/s | 4.74 ft/s |
| 38.5 x 82.5 in door, 2x10 header | header 41.5, jacks 81, top cripples 2-3/8 | same |
| 36.5 x 48.5 in window, 2x8 header | header 39.5, sill 36.5, bottom cripples 31 | same |
| interior wall cable holes (two faces) | 4 | 4 |

The window's bottom cripples sit at both ends of the sill and on the 16 in layout, the way most
crews frame it. Jacks run from the bottom plate to the header.

## What is still open

- **One velocity limit for hot and cold.** Copper hot water is usually held near 5 ft/s, while the
  default limit is 8 ft/s for every run. If you size hot-water runs, type the lower limit. Since
  2026-11-29 the page says this next to the sizing rule (see the update below).
- **No header span table.** Header sizes come from the table you copy out of your code book or
  your engineer's schedule. The tool doesn't hold code values.
- **Unknown keys are ignored.** A supply plan with a misspelled or made-up key (the audit-fix test
  itself uses `maxSize`, which is not a field) runs without a message. Fixed 2026-11-29, below.
- **Code shape.** The gable-wall layout still repeats the plain wall's opening loop.

One defect was still open when this re-audit began. If you dropped the "times two faces" from the
outlet cable-hole count, all 1,284 tests still passed. The only test covered an exterior wall,
which has one room face. This PR adds a hand-counted interior wall: 2 holes per face, 4 in all.
With that test in place, dropping the multiplier fails it. The README's test count had drifted
again, from 1,213 to the 1,284 on disk, and is corrected here too.

Of the eight earlier defects, three are closed, one was partly closed (the test count, fixed and
then drifted), and four were open on arrival. This PR closes one more. The scores are recorded
before this PR's fixes. A later round will check them.

The page is free and runs in your browser. It is not the IPC or UPC fixture-unit method an inspector
checks, and it does not replace a licensed plumber or your building department.

## Update, 2026-11-29: a typo is now an error, not a silent default

The day after this re-audit, a fix session took the unknown-keys defect. A plan for the pipe
sizer is a small JSON object, and the sizer used to read only the fields it knew. Anything else
was dropped without a word. That matters because a plausible-looking field does nothing. Type
`minsize: "1"` for `minSize: "1"`, and the run you meant to hold at 1 in can be sized smaller,
with nothing telling you the field was never read. The repository's own test showed the trap: it
gave a shower branch `maxSize: "1/2"`, read as if the run were capped at 1/2 in. There is no
such field, so the sizer picked 3/4 in on pressure and the test passed anyway.

Now every key in the plan, in each pipe run and in each fixture type is checked against the
fields the sizer reads. An unknown key stops the run with a message that names it and lists the
real fields. When only the capitals differ, it suggests the field you meant:

```
Segment bath-1: minsize is not a field (did you mean minSize?); fields are id, parent, lengthFt, riseFt, fittingsFt, fixtures, minSize.
```

The page itself only sends fields the sizer knows, so nothing typed into the form changes. The
old test now says what really happens: no cap, 3/4 in, 2.20 ft/s. That speed is easy to check
by hand: 2.5 gpm is 0.00557 cubic feet a second, and a 0.681 in bore is 0.002529 square feet.
A new test feeds the sizer a made-up segment field, a case slip, a wrong-case plan field, an
unknown fixture field and a 500-character hostile key. Deleting the segment check makes it fail
(`quality_mutate.py`, caught). The whole suite passes: 1,346 tests, one skipped.

The page also states the hot-water limit now. It says that one velocity limit and one water
temperature apply to every run. To size a hot-water branch, run it as its own plan with its
temperature and a lower limit. The sizer still doesn't tell hot runs from cold. That gap stays
on the [ROADMAP](../../ventures/wall-framing-takeoff/ROADMAP.md), and a later round will
re-audit both fixes.
