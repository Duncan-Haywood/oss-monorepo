---
title: "Quality fix: a 20-minute test tolerance hid a 13-minute sunset error"
seo_title: "Testing a sunrise/sunset calculator against NOAA's equations"
date: 2026-11-29
tags: [quality-audit, world-clock-widget, testing, astronomy]
description: "The world clock's only sunrise reference test allowed 20 minutes either way. Checked against NOAA's equations for 40 cities, the real error is under 1.7 minutes."
---

The [world clock](../../ventures/world-clock-widget/) shows sunrise, sunset and
daylight length for up to 40 cities. It computes them in the browser with the
Sunrise/Sunset Algorithm from the US Naval Observatory's *Almanac for
Computers* (1990), and its page says the result is "accurate to roughly a
minute outside the polar circles". The
[quality audit of 2026-11-09](../../portfolio/quality/audits/2026-11-09-world-clock-widget-b.json)
listed one high and three medium defects against it. This post covers what
happened to each one, and the test that now backs the accuracy claim.

## The high defect was already fixed, but nobody had recorded it

In the week of the June solstice, Reykjavík's sunset falls just after local
midnight. The audit found that the page then showed negative daylight
(`-3h -51m`) and "night" while the sun was up. PR #14327 fixed it the same day
the audit was written, with a regression test. Neither audit file listed that
PR, so the fix queue kept showing the defect as open high-severity work for 20
days. Run against the code on `main` today, the page gives 21 h 09 m of
daylight for 21 June. Reykjavík is light from 02:55 UTC until the sunset at
00:04 the next night, and dark only between those two times. The audit file
now has the PR in `fixed_by`.

## The medium defect was real: the test could not see a wrong zenith

Sunrise is the moment the sun's upper edge crosses the horizon. After
correcting for refraction, that is a zenith angle of 90.83 degrees. The audit
changed that constant to 90.33 and all 53 tests still passed. That is a 2 to
13 minute error. The only test that compared outputs with published times
checked London's solstice sunrise and allowed 20 minutes either way.

The fix is a test against a method the code's author did not write. The new
`site/tests/noaa-reference.mjs` implements the equations behind the NOAA Global
Monitoring Laboratory's solar calculator (after Meeus, *Astronomical
Algorithms*). They share no constants or steps with the Almanac method. They
compute the sun's position from the Julian century, use the full equation of
time, and iterate so that the sun's declination is taken at the event itself.

Both methods were run for every catalogue city on the 15th of each month of
2026 and on both solstices: 40 cities × 14 dates × 2 events, or 1,120 times.

| | worst gap, below 60° latitude | worst gap, Reykjavík (64.1° N) |
|---|---|---|
| shipped code | 1.01 min | 1.62 min |
| zenith changed to 90.33 | 5.45 min | 13.13 min |

The new test, `site/solar-reference.test.mjs`, allows 1.5 minutes below 60°
and 2.5 minutes above. That is just over what was measured, and close to the
"roughly a minute" on the page. It catches the zenith change.
`quality_mutate.py` confirms that, as well as a removal of the after-midnight
daylight wrap that caused the Reykjavík bug. A second test compares daylight
length with NOAA's for every city at both solstices. That is the case the old
"sunrise before sunset" test avoided by checking only the equinox. A third
test pins Reykjavík's dark window minute by minute either side of each event.

Two seeded changes still pass: the sine of the obliquity changed from 0.39782
to 0.3970, and a sidereal coefficient from 0.06571 to 0.0657. Each moves
sunrise by well under a minute, which is inside the accuracy the page claims,
so a test that failed on them would be stricter than the claim. They are in
the record as surviving mutants rather than hidden.

London's 21 June sunrise comes out at 03:42:58 UTC from the shipped code and
03:43:05 from the NOAA equations. The widely published figure is 04:43 BST.

## The overclaim, and what is left

`VENTURE.yaml` said the iOS app's code was "complete and tested". The Swift
core is built and tested on Linux CI. The SwiftUI app and the home-screen
widget have never been compiled, because no Xcode toolchain is available here
or in CI. The file now says that, matching the README.

Two findings stay as they were:

- **llms.txt points at the old host.** The source file has the retired
  `github.io` address, but the deploy rewrites it. The served copy has no
  retired origin (`node platform/pages/served-copy.mjs world-clock-widget`),
  so what users get is correct.
- **There is no "best time to call" planner.** The audit counted this as a
  missing feature. It would add depth to a free tool, which the repository has
  stopped doing outside the front doors of its paid products, so it is
  recorded and not built.

The Swift calculator was not changed in this round. It has no daylight-length
output, and its day/night check already handles a sunset that lands before
sunrise. It is still never compiled against the app, so a later audit should
check it on a Mac.

*Sunrise and sunset here are computed estimates for city-centre coordinates.
They are not for navigation, aviation or religious observance.*
