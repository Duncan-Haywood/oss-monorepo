---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps QuickBooks section shows the invoice sent and the payment applied

Track: polish/0. Item 4 of `docs/reports/polish-2026-11-30-payapps-waiver-qbo-stills.md` (bet #1,
`ventures/payapps`). Slug `payapps-qbo-sent-still`.

## What looked weak

The features page's QuickBooks Online section (and its module page,
`quickbooks-retainage-invoicing`) showed only the invoice preview, before anything is sent, with a
"No billing email on the invoice" note. The loop the bullets sell (the invoice goes over, the check
you record is applied to it in QuickBooks) had no picture, and the note read like a gap.

## What changed

- `apps/payapps/test/stills/capture.stills.ts`: after the job, cash and change order stills (so
  they don't change), the GC billing contact (Accounts Payable, `ap@builders.example`) is added on
  the job page; the preview still now asserts and shows "Billing email on the invoice:
  ap@builders.example". Then it presses Send to QuickBooks (the offline fake gateway), asserts
  "as invoice PAE-2409-01 for $52,560.00", sends payment 10418, asserts "In QuickBooks", and
  captures `quickbooks-sent-desktop` (700 x 171).
- `apps/payapps-site/src/site/pages.ts`: a feature's `shot` may be a list, shown in order;
  QuickBooks shows the before (preview) and the after (`SHOT_QUICKBOOKS_SENT`), with alt text that
  reads every figure. The preview's alt text now names the billing email.
- `test/unit/example.test.ts` pins both stills under `#quickbooks`. `pnpm export:catalogue` re-run.

## Measured

| | before | after |
|---|---|---|
| QuickBooks stills (features + module page) | 1 (preview) | 2 (preview, sent + payment applied) |
| preview's billing email line | "No billing email" note | `ap@builders.example` |
| `scrollWidth` features at 390 / 1280 px | 390 / 1280 | 390 / 1280 |
| other stills changed by the re-capture | n/a | 0 (lien waiver re-encode was byte noise, reverted) |

Checks: `pnpm stills` 1 passed; payapps-site `test:unit` 57 passed (img sizes match the WebP
headers; every committed still is shown); payapps-site `typecheck` and apps/payapps `tsc --noEmit`
clean; biome clean on the changed folders.

## Still weakest, next

1. Carried (PR #20555 in flight): no fixed "today" on the e2e server. The sent still now also reads
   "Sent on 11/30/2026" and the payment "2026-11-30", where the worked example has #1 paid in
   October; a fixed clock and a payment date typed in the capture would line them up.
2. Carried: the home page's screenshot section has no paid-plan (Crew) feature; the two QuickBooks
   cards (318 and 171 px tall) stacked are about the waiver card's height cropped to its rows, so a
   pair could sit there now.
3. New: the sent still could also show a closed short pay as a credit memo (the third bullet), if
   the capture closes a small backcharge on a later application.
