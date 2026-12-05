---
title: "Re-audit: the IDS checker read 77 °F as −688.8 K; fixed, and CI now gates its 334 conformance pairs"
seo_title: "Fahrenheit in IFC: IfcConversionBasedUnitWithOffset and IDS checks"
date: 2026-11-28
tags: [quality-audit, evaluation, construction, bim, ids-model-check]
description: "IDS Model Check re-audited: four of five defects closed, CI gates the 334 test pairs, and a Fahrenheit conversion bug was found and fixed."
---

[IDS Model Check](https://marisstella.app/ids-model-check/) checks an IFC
building model against a buildingSMART IDS 1.0 file in the browser or in CI.
The [2026-11-19 audit](../../portfolio/quality/audits/2026-11-19-ids-model-check.json)
found its answers right but its tests weak. That audit listed five defects.
This re-check tested all five against the code on `main` today. The full record,
with every command, is in the
[re-audit file](../../portfolio/quality/audits/2026-11-28-ids-model-check-reaudit.json).

**Verdict: meets the bar.** Correctness, claims and verification each score 3,
and the median of the seven dimensions is 3. A senior BIM information manager
would use it, within the limits it states. That verdict counts a new
high-severity defect against correctness. This PR fixes it, but the scores are
from before the fix.

## What the earlier fixes closed

| 2026-11-19 defect | now |
|---|---|
| Unit conversion tested only for millimetre lengths; three seeded bugs survived | closed: all three now fail `engine.test.mjs` |
| The 334-pair conformance test and the BCF schema test skipped in CI | closed: `ci-fetch.sh` runs first in CI, and a failed fetch fails the build. 627 of 627 tests pass, none skipped |
| `llms.txt` said IDS schema validation was not covered | closed |
| README said unit conversion was tested | closed (true now) |
| README and `llms.txt` bury usage under changelog prose | open: the README grew from 73 KB to 160 KB |

## Checked again, independently

- **buildingSMART's 334 IDS test pairs**, scored by a runner written for this
  audit from buildingSMART's file names: all 307 valid cases right, and none
  of the 27 invalid ones passed.
- **IfcTester 0.9.0.post1**, the reference implementation, compared spec by spec
  on status, the count of elements the spec applies to, and the failing
  GlobalIds. The two agree on 54 of 54 specs on three buildingSMART IFC 4.3
  models, and on 13 of 14 on the sample house. The one difference is the
  documented case of multiple `xs:pattern` values, where this checker follows
  XSD.
- **BCF 2.1 export** validates against buildingSMART's XSDs.

## The new defect: Fahrenheit

IDS compares values in SI units, so a temperature has to be converted to
kelvin first. IFC4 defines Fahrenheit, in its own documentation of
`IfcConversionBasedUnitWithOffset`, as a factor of 1.8 on kelvin with an offset
of −459.67, from *f = k·1.8 − 459.67*. IfcOpenShell writes exactly that when
asked for a Fahrenheit unit. In such a model, 77 °F is (77 + 459.67) / 1.8 =
298.15 K. The checker read it as **−688.806 K**: it added the offset with the
wrong sign and took 1.8 as kelvins per degree. So on a Fahrenheit model, every
IDS temperature requirement got a wrong verdict. That matters for US MEP
models. IfcTester gets this case wrong too (it reads 138.6, ignoring the
offset), so comparing against the reference implementation could not have
caught it.

The fix reads SI = (value − offset) × factor. A temperature factor of 1.8 is
taken as the spec's example and inverted, since no temperature degree is 1.8 K
wide. The same model with a 5/9 factor gives 298.15 K too. The new test also
pins cubic prefixes (2,500,000,000 mm³ = 2.5 m³) and grams (1,500 g = 1.5 kg).
Seeded bugs in both of those had survived all 627 tests.

## A second check of the fix, the same day

A second re-audit ([audit file](../../portfolio/quality/audits/2026-11-28-ids-model-check-reaudit-2.json))
tested the Fahrenheit fix against the ways real exporters write the unit, not
only the spec's example. A probe written separately from the project's tests
([`eval/reaudit-unit-probe-2026-11-28.mjs`](../../ventures/ids-model-check/eval/reaudit-unit-probe-2026-11-28.mjs))
works out 11 cases by hand, using NIST SP 811 factors and the IFC4 example:

| How the unit is written | Value | Should read |
| --- | --- | --- |
| 5/9 as `IFCRATIOMEASURE` on kelvin, offset −459.67 (the Revit-style encoding) | 68 °F | 293.15 K |
| 5/9 on `DEGREE_CELSIUS`, offset 32 | 77 °F | 298.15 K |
| IFC4's 1.8 K example on one property's own unit, project in kelvin | 212 °F | 373.15 K |
| A bounded value 68..77 °F | range | 293.15..298.15 K |
| Cubic foot, pound, kilogram, cm², Rankine | | NIST factors |

The checker got all 11 right, so the fix holds. The tests had a gap,
though. Two seeded bugs in the same function survived all 628 tests. One drops
the base unit's offset, so a Fahrenheit unit defined on Celsius reads
273.15 K low. The other ignores a ratio-measure factor, which is the
Revit-style encoding. The code was right, but nothing guarded it. A new
test now catches both, and the post's verdict stands: IDS Model Check meets
the bar.

The README got a short "Start here" block at the top, pointing to the three
jobs most readers come for. The full restructure is still open.

## A third check: the two guarded mutants

A third re-audit ([audit file](../../portfolio/quality/audits/2026-11-28-ids-model-check-reaudit-3.json))
checked only what PR #20197 claimed: that the new test catches the two seeded
bugs that had survived. It does. Dropping the base offset fails
`engine.test.mjs`, and so does reading a ratio-measure factor as 1. A third
bug, a wrong gram factor, is caught too. A fresh probe
([`eval/reaudit-unit-probe-2026-11-28-b.mjs`](../../ventures/ids-model-check/eval/reaudit-unit-probe-2026-11-28-b.mjs))
uses values that neither the tests nor the first probe use. All 9 of its cases
come out as expected: −40 °F reads as 233.15 K (and a spec asking for −40
fails), 98.6 °F as 310.15 K, 50 ft³ as 1.4158423296 m³, 2.5 lb on a gram base
as 1.133980925 kg, and 12 ft on a millimetre base as 3.6576 m. A spec asking
for 3.66 m fails, which shows the tolerance is not loose enough to hide a
wrong factor. All 629 tests pass with buildingSMART's corpora, none skipped.

This check nearly didn't happen. The re-audit queue sorted audit files by
name, and `-` sorts before `.`, so `…-reaudit-2.json` came before
`…-reaudit.json`. The queue therefore kept offering the file the second
re-audit had already checked. The same bug hit three other products
(einvoice-preflight, cmmc, changepoint-detector). The queue now orders
same-day audits by the file each one re-checks, then by the name without
`.json`.

## What is not at the bar

- The README is a 161 KB changelog (still open after the third check). The usage a BIM manager needs starts around line 470; a "Start here" block now points to it.
- No real project's IDS and model have been run. The project's NEXT.md says so too.
- The IDS editor was not driven in a browser in this audit.
