---
kind: note
date: 2026-11-29
---
# Red team 2026-11-29: PayApps GC-portal CSVs ran formulas from a GC's SOV text

Target: `ventures/payapps/apps/payapps/src/shared/gc-export/` (bet #1, the files a subcontractor
takes to a GC's Procore, Trimble Pay, Textura or GCPay portal). Four campaigns, 32 mutants: 25
caught, 6 equivalent (xlsx column widths and an erased TypeScript type), 1 gap (the Trimble Pay file
name's 60-character cap had no test; it does now). Catch rate 0.962 before, 1.0 after.

## Real defect: CSV formula injection

`procore-invoice.ts` and `procore-placement.ts` each had a private `csvCell` that quoted commas and
quotes but did not neutralise a cell starting with `=`, `+`, `-` or `@`. The placement sheet writes
the GC's own Procore SOV position descriptions, so text another company typed, such as
`=HYPERLINK("http://...","Open")`, became a live formula when the sub opened the CSV in Excel or
Sheets. The worker's `services/export/csv.ts` and `company-export.ts` already guarded this with the
same regex, copied twice.

## Fix and guard

- `src/shared/csv-safe.ts` (`formulaSafe`): one copy of the rule (apostrophe before formula-like
  text; a plain number such as `-12.50` stays a number). Both Procore sheets, `csv.ts` and
  `company-export.ts` now call it.
- `src/shared/csv-safe.test.ts` walks `src/` and fails when any file defines its own `csvCell`
  without calling `formulaSafe`. Two files are exempt by name, with the reason in the test:
  `trimble-pay-sov.ts` and `il-ctp.ts` build files only a portal importer reads (Trimble Pay Bulk
  upload, IDOL's CTP Full Import), where an apostrophe would be stored in the value. A new exemption
  has to be added there, with its reason, by whoever writes the next importer file.

## For the next run

- The importer exemption is a judgement: if Trimble Pay or IDOL is found to strip a leading
  apostrophe, drop the exemption and guard those files too.
- `.xlsx` writers (`xlsx-write.ts`) write inline strings, never formulas, so they need no guard.
