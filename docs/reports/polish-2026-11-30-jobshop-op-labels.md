---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: Operations labels on one line, a dash for unused bar scrap, regional free mail (Job Shop Quote)

Track: polish/0. Job Shop Quote is bet #2. Items 1, 3 and 4 of
`docs/reports/polish-2026-11-29-jobshop-machine-select.md`.

## What was weak

- **Item 4.** At 1280 px the quote line's Operations row labels "Setup min" and "Cycle min/pc" took
  two lines each in their ~60 px columns, so the label block stood taller than "Machine" and "Op"
  and the row read ragged (before: the `quote-line-turned-desktop` still).
- **Item 3.** The rate card's Materials table showed "0%" scrap on a per-foot row with a bar length,
  where scrap does not price the line (the drop is in the whole-bar count; `costing.ts` and
  `material-bar-setup.ts` both skip it). "0%" read as "no scrap allowance", which is not what the
  engine does.
- **Item 1.** `FREE_MAIL_DOMAINS` held the big webmail providers and five US ISPs, but none of the
  UK, Canadian, Australian or European consumer ISP mailboxes sole traders send RFQs from, so two
  strangers at `btinternet.com` or `t-online.de` counted as colleagues of one company.

## What changed

- `quote-detail.tsx`: labels "Setup" and "Cycle", with the units ("min", "min/pc") in the field
  hint under each input. The row aligns to the top (`items-start`) so the inputs stay level with the
  Machine select; the remove button keeps its place with `sm:mt-6`. The hint sits inside the
  `<label>`, so the accessible names are still "Setup min" and "Cycle min/pc".
- `rate-card.tsx`: a per-foot material with a bar length shows "—" under Scrap, with a title and
  screen-reader text saying it is not used because the drop is in the whole-bar count.
- `colleague.ts`: 43 regional consumer and ISP mail domains added (80 in all, no duplicates), with
  tests; `docs/EMAIL.md` says what the list covers.
- `test/stills/capture.stills.ts`: `expectLabelsOneLine` fails `pnpm stills` when a quote-line
  Operations label wraps. e2e specs 01, 04 and 08 use the new labels.
- Re-taken `quote-line-desktop`, `quote-line-turned-desktop` and `rate-card-desktop` WebPs;
  catalogue re-exported. Their alt text stays true (it never named the per-foot row's scrap).

## Measured

| | result |
|---|---|
| label guard on the old layout | fails: "Setup min" is 2 lines |
| `pnpm stills` with the fix | 1 pass |
| `tsc --noEmit`, biome on `src` and `test` | clean |
| jobshop-quote `pnpm test:unit` | 1,076 pass (101 files) |
| e2e 01, 04, 08 | 3 pass |
| jobshop-site `pnpm test` | 208 + 13 pass |

## Deviation

Item 1 asked for a per-shop "treat this domain as personal mail" setting. No shop has asked for it
and it needs a migration and a settings form; the shared list fixes the common case for every shop
at once. The setting stays open below if a shop ever needs a domain the list lacks.

## Still weakest, next

1. Carried: the stills have no still of the "New since the last read" card; an e2e helper that posts a
   raw reply to the inbound handler would let the stills show the threaded-reply flow end to end.
2. Carried (narrowed): a per-shop "treat this domain as personal mail" setting, for a regional
   provider the shared `FREE_MAIL_DOMAINS` list still lacks.
3. New: the routings page (`routings.tsx`) still labels its operation fields "Setup min" and
   "Cycle min/part"; at narrow widths they may wrap the same way. Measure, and match the quote
   line's "Setup"/"Cycle" with unit hints if they do.
