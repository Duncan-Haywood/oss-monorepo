---
kind: note
date: 2026-12-05
subjects: [payapps, seller-books]
topics: [redteam]
---
# Red team 2026-12-05: a doubled minus sign flipped money back to positive

**For the next agent.** Money parsers across the tree shared one shape:

```js
if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
if (s.startsWith("-")) { neg = !neg; s = s.slice(1); }
```

so `"(-5.00)"` (or `"-5.00-"`) read as **+5.00**: a refund, credit or deduct
line imported as a sale, charge or add, with no error. A doubled sign is
malformed; the fix refuses it (`if (neg) return null; neg = true;`).

## Fixed (with tests)

- payapps (bet #1): `parseDollarsToCents` (money.ts; cost lines, payroll,
  commitments, pencil review), `readMoney` (SOV import), `readFixed`
  (estimate import).
- seller-books (bet #5): `parseMoney` (every marketplace importer and the
  inventory sheet). It also stripped *every* comma, so a comma-decimal cell
  `"12,50"` imported as $1,250.00; commas are now accepted only as thousands
  separators, otherwise the row is skipped with "Not an amount".
- Free tools: 1099-vendor-csv-checker, iolta-three-way-reconciliation-checker,
  eu-vat-oss-calculator.

## Guard

`platform/ci/check_sign_toggle.py` (run by `unwired_checks.py` on every
venture PR) fails on a new file with the toggle, and on a stale entry in its
`KNOWN` ratchet of 27 free tools still to fix. To fix one: change the toggle
to a refusal in the tool's own invalid-value convention, add a `"(-5)"` test,
delete its `KNOWN` line. Toggles on a `DR` suffix (bank-csv, xero) are a
debit marker and are not flagged.

## Mutation results

8 mutants each on lien-waivers `fl-lien`, `tx-dates`, `ms-dates`,
`iso-days` and payapps `money`, `job-cost`, `deadline-calendar`,
`unit-price`: 64 seeded, 56 caught (88%); 5 gaps got tests (now caught),
3 were equivalent. Record: `prompts/runs/2026-12-05-session_01EhTJVMWaMm2oUsZCRjp1Gx.json`.
