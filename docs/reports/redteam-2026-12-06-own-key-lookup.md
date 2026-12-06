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

The repository already had a guard for this class: `platform/ci/inherited_keys.py`
(red team 2026-11-11), a ratchet with a baseline that `run_venture_tests.py`
runs over the ventures a PR touches. It missed every case here for two reasons:

- it scanned only `.mjs` and `.js`, so the paid apps' TypeScript was never read;
- a map declared with a type annotation (`const KINDS: Record<string, K> = {`)
  did not count as a map.

Both are fixed. On main's copy it now flags `WORKSHEET_KINDS[a.kind]` twice
in `scope-worksheet.ts`. The fixes here removed 10 baseline lines. The 165
TypeScript lookups it newly sees are baselined, mostly UI label and tone maps
indexed by server-typed values, so a new one fails CI and fixing an old one
deletes its line.

(This run first wrote a separate lint, `check_own_key_lookup.py`, before CI's
stale-baseline test pointed at the existing guard; it was dropped in favour of
extending that guard.)

**Next run:** the baseline now holds 448 lookups. The ones on input paths are
worth fixing first: `ventures/*/packages/qbo-sync/src/qbo.ts`
`QBO_BASE_URLS[opts.environment]` and `ventures/payapps/.../lib/ocr.ts`
`MIME[image.format]`. `python3 platform/ci/inherited_keys.py --list <slug>`
lists them.
