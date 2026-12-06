---
kind: note
date: 2026-12-06
---
# Red team 2026-12-06: CMMC scoping-worksheet import, and lookups Object.prototype passes

**Target:** `ventures/cmmc/apps/cmmc/src/shared/` (bet #4), the scoring and
scoping-worksheet modules.

## Campaigns

| File | Seeded | Caught | After fix |
|---|---|---|---|
| `controls/scoring.ts` | 8 | 8 | 8 |
| `scope-worksheet.ts` | 8 | 4 | 8 |

The four escapes were all field-length caps (`str(v, 200)` and the 2000
default). They are real gaps: `POST /assets/import` takes a whole file and
skips the 200-character zod caps that `POST /assets` applies, so the parser's
caps are the only ones on that path. `scope-worksheet.test.ts` now pins each
cap.

## The defect class

`MAP[v.key] ? v.key : fallback` is a common way to normalise a value from a
form, a shared link or a saved file. On a plain object (and on
`Object.freeze({...})`) the lookup also finds inherited members, so
`"constructor"`, `"toString"`, `"__proto__"` and `"hasOwnProperty"` count as
known choices:

- **CMMC asset import:** a worksheet file with `"kind": "constructor"` made
  `planAssetImport` throw (`kind.label` is undefined on `Object`), so preview
  and apply returned 500.
- **The free worksheet** (`machine-shop-guides/scope.mjs`) kept that kind and
  wrote it into the file the paid import reads.
- **Vehicle depreciation:** `vehicleClass=toString` was treated as a known
  class other than "passenger", so the 280F caps were skipped. A $50,000 car
  at 100% business use showed $50,000 of first-year depreciation.

The same idiom appeared 14 more times across 11 files (babysitting-business-kit,
wage garnishment, wedding timeline, clothing-design-studio, devsec-toolkit,
lawn-care, quickbooks import, einvoice-pro's admin plan field). All of them
now use `Object.hasOwn`.

## Guard

`platform/ci/check_own_key_lookup.py` fails on the idiom anywhere under
`ventures/` and `platform/` (about 26,000 files in about 6 s), unless the line
uses `Object.hasOwn` or is marked `// own-key-safe`. `unwired_checks.py` runs
it with no workflow edit. On its first run it found 17 lookups (3 by hand
before the lint, 14 by the lint); it is green after the fixes.

**Not covered:** a lookup that is not written as that exact ternary (for
example `const k = MAP[v.key]; if (!k) ...` followed by use of `v.key`), and
`in` checks (`v.key in MAP`), which have the same flaw. Widening the lint to
these would flag many safe lines, so it is left for a later run that can
triage them.
