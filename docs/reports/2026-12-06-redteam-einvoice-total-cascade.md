---
kind: note
date: 2026-12-06
---
# Red team 2026-12-06: e-invoice checker, one bad line gave three findings

Target: `ventures/einvoice-preflight` (bet #3), and its moved copy under
`ventures/einvoice-pro/apps/einvoice-preflight`.

## Mutation campaigns

| file | seeded | caught | escaped |
| --- | --- | --- | --- |
| `tax.mjs` | 10 | 10 | 0 |
| `linenet.mjs` | 8 | 5 | 3 (2 equivalent, 1 gap, now guarded) |
| `xmlvalues.mjs` | 8 | 8 | 0 |
| `korea.mjs` | 8 | 8 | 0 |

The gap: `taxGroups` opened a VAT group for a line with an unreadable net but a
rate (an empty 7% group), or one with no rate (a group keyed `null`). A test in
`breakdown.test.mjs` now pins this.

## Real defect: totals judged from lines already reported as unreadable

A line with an unreadable quantity (INV-009), unit price (INV-010) or VAT rate
(INV-011) is left out of the summed net and the per-rate VAT. The checker then
also judged the invoice totals against those partial sums, and told the user to
"Set net total to 0.00" (INV-014) and "Set tax total to 0.00" (INV-018) on an
invoice whose totals were right. Repro on `main` before the fix:

    lines: [{ quantity: 2, unit_price: 100, tax_percent: "19%", net: 200 }]
    totals: { net: 200, tax: 38, gross: 238 }
    -> INV-011, INV-018 "Set tax total to 0.00"

A negative unit price advised "Set tax total to -38.00". The same logic sat in
the browser checker, the einvoice-pro copy and the Python CLI (`checks.py`).

Fix: the line's own finding is reported once. The net and tax totals are not
judged while any line is unreadable, as unattributed header adjustments were
already handled. Two German pages that listed the extra INV-014 in their
measured tables (`e-rechnung-rabatt.html`, `e-rechnung-pflichtangaben.html`)
now show the single line finding. Their bound tests caught the change.

## For the next run

- The official-rules columns on those pages were not re-measured here
  (slimdom/fontoxpath not installed). The fix only removes built-in findings,
  so those columns should not move.
- `eval/page-cli-parity.mjs` was not re-run with the official rules. The JS
  and Python checkers got the same change.
