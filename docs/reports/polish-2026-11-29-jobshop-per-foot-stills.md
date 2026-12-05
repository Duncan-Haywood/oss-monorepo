---
kind: polish
topics: [product-build]
date: 2026-11-29
---

# Polish 2026-11-29: the turned-part still prices bar stock by the foot (Job Shop Quote)

Track: polish/0. Job Shop Quote is bet #2. Item 1 of
`polish-2026-11-29-jobshop-since-last-read.md`: "the turning guide prices its pin by the foot with
whole bars; the stills shop prices 303 by the pound. A per-foot bar row in the stills shop would let
the turned still show the parts-per-bar line."

## What was weak

The `/how-to-quote-cnc-turning` guide teaches bar stock by the foot, parts per bar after the cut
allowance and remnant, and whole bars charged, then shows a screenshot of the app pricing a turned
part by the pound, with a caption apologising for it ("priced by the pound here rather than by the
foot"). The app's per-foot pricing, the feature the guide sells, was in no still at all.

## What changed

- `test/stills/capture.stills.ts`: the stills shop's "303 stainless bar" is now a per-foot row,
  entered through the rate card's real form: $9.50/ft for 0.75 in round (the same $6.20/lb, at 1.532
  lb a foot of 0.75 in round at 0.289 lb/in³), 0.125 in cut allowance, 144 in bars, 3 in remnant,
  $40 minimum. VS-75 (2.25 in blank) is 2.375 in a part, 59 parts a bar. The run asserts the new
  prices and the line "59 parts per bar, whole bars charged" on screen before the shot.
- `src/shared/costing.test.ts`: the hand check for that still, reworked: bars 1 / 4 / 9 at $114.00
  each; $13.46, $11.98 and $11.41 a part at 50, 200 and 500 (was $13.07, $11.60, $11.30).
- `rate-card.tsx`: the Materials table's "Scrap" and "Minimum" headings ran together ("ScrapMinimum")
  and "today" sat against the per-foot row's long Priced text; the Price set, Scrap and Minimum
  columns get left padding and Price set no longer wraps. Visible in the rate-card still and to every
  shop with a long material description.
- `jobshop-site`: new `quote-line-turned`, `rate-card` (and re-taken `quote-line`) WebPs; the alt
  text, the turning guide's caption and the CNC module's caption now describe the per-foot bar and its
  parts-per-bar line; catalogue re-exported.

## Measured

| | result |
|---|---|
| `pnpm stills` | 1 pass (prices and the parts-per-bar line asserted on screen) |
| `costing.test.ts` | 68 pass |
| `tsc --noEmit`, biome on changed files | clean |
| jobshop-site `pnpm test` | pass (unit + worker) |
| jobshop-quote `pnpm test:unit` | 1,062 pass (100 files) |

Before: the materials table header read "ScrapMinimum"; the turned still's breakdown read "0.287 lb
per part at $6.20/lb plus 10% scrap". After: separate headings; the breakdown reads "2.25 in blank +
0.125 in cut allowance = 2.375 in per part at $9.50/ft, bought in 144 in bars (3 in remnant): 59 parts
per bar, whole bars charged, minimum $40.00".

## Still weakest, next

1. Carried: the quote-line stills cut off the Machine select ("Okuma LB30…") at 1280 px.
2. Carried: `FREE_MAIL_DOMAINS` is a fixed list; a per-shop "treat this domain as personal mail"
   setting would close the regional-ISP case if it ever shows up.
3. Carried: the stills have no still of the "New since the last read" card; an e2e helper that posts a
   raw reply to the inbound handler would let the stills show the threaded-reply flow end to end.
4. New: the rate card shows "0%" scrap on a per-foot row with a bar length, where scrap does not
   price the line (the drop is in the whole-bar count); "n/a" or a dash would say so.
