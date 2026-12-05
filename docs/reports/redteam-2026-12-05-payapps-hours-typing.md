---
kind: note
date: 2026-12-05
---
# Red team 2026-12-05: PayApps billing, lien dates, cash report, Textura, hours

Purple-team run on bet #1 (PayApps). Record: `prompts/runs/2026-12-05-session_01E5sJKjVNvaqq1h3DStSbZo.json`.

## Campaigns (89 mutants, 12 files)

| File | Seeded | Caught | Escaped (triage) |
|---|---|---|---|
| billing `period.ts`, `paddle-webhook.ts`, `entitlement.ts`, `grace.ts` | 32 | 32 | 0 |
| billing `checkout-token.ts` | 8 | 7 | 1 equivalent (random buffer size) |
| lien-waivers `ms-dates.ts`, `fl-notice.ts`, `az-notice.ts` | 24 | 24 | 0 |
| `shared/csv-safe.ts` | 1 | 1 | 0 |
| `shared/cash-report.ts` | 8 | 5 | 2 gap, 1 equivalent (tie-break on an already sorted, stable sort) |
| `shared/gc-export/textura-billing.ts` | 8 | 5 | 2 gap, 1 equivalent (type-only line; `tsc` fails on it) |
| `shared/hours.ts` | 8 | 7 | 1 gap |

Catch rate 94% before, 100% of non-equivalent mutants after the new tests (`redteam.py rerun`).
The billing and lien-deadline packages are the best-guarded code this track has measured.

## Real defect, patched

`src/client/components/il-ctp-section.tsx`: three hours inputs in the Illinois Certified Transcript
of Payroll section (double-time hours, hours on other projects per day, overtime on other projects)
displayed `formatHours(saved)` and saved `parseHours(text) ?? 0` on every keystroke. Typing "1.5"
went "1" → "1." (re-rendered as "1") → "15": **15 hours** in a file filed with the Illinois
Department of Labor. A typo saved 0 hours with no warning, and `inputMode="numeric"` hid the decimal
key on phones. Fixed by using `HoursCell` (keeps the typed text, red border on a bad value), which
gained an optional `max` for the two weekly totals.

## Guard left behind

`src/shared/hours.test.ts`, "enters hours in the browser only through HoursCell": fails when any
client `.tsx` other than `hours-cell.tsx` shows `formatHours(...)` in a `value={...}` or falls back
from `parseHours(...) ??`. It failed on the old file and passes now.

## For the next run

The same "controlled input that re-formats a parsed value" shape can exist for money
(`MoneyInput` handles it) or percentages; a grep for `value={` next to a `format*(` call in
`src/client` is a cheap place to start.
