---
kind: polish
topics: [product-build]
date: 2026-11-29
---

# Polish 2026-11-29: the quote line's Machine select reads in full (Job Shop Quote)

Track: polish/0. Job Shop Quote is bet #2. Item 1 of
`docs/reports/polish-2026-11-29-jobshop-per-foot-stills.md`: "the quote-line stills cut off the
Machine select ("Okuma LB30…") at 1280 px."

## What was weak

At 1280 px the quote line's left column is about 470 px wide, and the Operations row split it
`1.2fr 1.2fr 0.8fr 0.8fr auto`. The Machine select got about 125 px, so "Okuma LB3000 lathe" showed
as "Okuma LB30" in the app and in the turning guide's screenshot. Every shop with a machine name
longer than about ten characters saw the same. The Extras form below had the same trouble: its
four-column desktop grid in a half-width box clipped the placeholders to "$/p" and "$/lc".

## What changed

- `quote-detail.tsx`, Operations row: `minmax(12rem,2fr) minmax(0,1.4fr) minmax(0,0.8fr)
  minmax(0,0.8fr) auto`. The Machine select gets at least 192 px; Op, Setup and Cycle share the
  rest. The phone layout (two columns) is unchanged.
- `quote-detail.tsx`, Extras form: the Label field takes its own row at every width (it did on
  phones already), so the $/pc and $/lot fields and the Add button fit on the row below.
- `test/stills/capture.stills.ts`: `expectSelectUnclipped` measures the selected option's text in the
  select's own font against its width less padding and a 24 px allowance for the arrow, on both
  quote-line stills. A clipped Machine select now fails `pnpm stills` instead of shipping.
- Re-taken `quote-line-desktop` and `quote-line-turned-desktop` WebPs; catalogue re-exported. The alt
  text already named the full machine, so it stands.

## Measured

| | result |
|---|---|
| guard on the old layout | fails: 56 px short |
| guard at `minmax(11rem,…)` | fails: 5 px short (text touched the arrow), so 12rem |
| `pnpm stills` with the fix | 1 pass |
| `tsc --noEmit`, biome on changed files | clean |
| jobshop-quote `pnpm test:unit` | 1,072 pass (101 files) |
| jobshop-site `pnpm test` | 208 + 13 pass |

## Still weakest, next

1. Carried: `FREE_MAIL_DOMAINS` is a fixed list; a per-shop "treat this domain as personal mail"
   setting would close the regional-ISP case if it ever shows up.
2. Carried: the stills have no still of the "New since the last read" card; an e2e helper that posts a
   raw reply to the inbound handler would let the stills show the threaded-reply flow end to end.
3. Carried: the rate card shows "0%" scrap on a per-foot row with a bar length, where scrap does not
   price the line (the drop is in the whole-bar count); "n/a" or a dash would say so.
4. New: the Operations row's "Setup min" and "Cycle min/pc" labels now wrap to two lines at 1280 px;
   shorter labels ("Setup", "Cycle") with the unit in a hint would keep the row on one line.
