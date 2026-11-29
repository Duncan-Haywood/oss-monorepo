---
kind: polish
topics: [product-build]
date: 2026-11-29
---

# Polish 2026-11-29: the "Suggested from the grade" hint stops flagging the estimator's own pick (Job Shop Quote)

Track: polish/0. Items 1 and 4 of `polish-2026-11-28-jobshop-cad-hand-part.md`. Job Shop Quote
is bet #2.

## What was weak

1. Under "Rate-card material", the part form said "Suggested from the grade; check it" whenever
   an unconfirmed part had a material, including one the estimator picked by hand and saved
   without confirming, and on parts typed in by hand. The app was labelling a person's own
   choice as its guess.
2. The site's "AI is off" sentence (`AI_OFF`, shown on the FAQ, compare and CNC quoting pages and
   in `llms-full.txt`) said the rule reader reads only "Part number, Qty, Material, Finish, Due".
   `src/shared/rule-reader.ts` also reads drawing numbers (DWG NO), Rev, Description, Tolerances
   and "Please quote 25 pcs of BRK-1001 Rev B" lines, so the page undersold what works today.

## What changed

- `apps/jobshop-quote/src/shared/extraction.ts`: `isGradeSuggestion(part, materials)` is true
  only for an unconfirmed part from extraction (`origin === "llm"`) whose stored material is what
  `matchMaterial` picks from the part's material text against the active rate card. The form
  (`rfq-detail.tsx`) shows the hint only then, and only while the select still shows that
  material. Unit test in `extraction.test.ts`.
- `apps/jobshop-site/src/site/pages.ts`: `AI_OFF` lists the labels the rule reader actually
  reads; `catalogue-export/` regenerated (4 files).

## Measured

| | result |
|---|---|
| jobshop-quote `pnpm typecheck`, `pnpm test:unit` | clean, 907 pass |
| e2e `01-rfq-to-quote` (asserts the hint on an extracted part) | 1 pass |
| jobshop-site typecheck, unit | clean, 186 pass |
| biome | clean |

## Still weakest, next

1. The home band is long at 1280 px (carried over): crop the customer-page phone still at the
   accept button.
2. No still of win/loss by customer or shop load (carried over).
3. Inbound email: a later email in the same thread with the model attached could add the file to
   the existing RFQ instead of making a new one (check `createEmailedRfq` threading first).
4. The grade hint is computed against today's rate card, not the one at extraction: a material
   added after extraction that the grade now matches better hides the hint. Harmless (no false
   claim), but a stored `materialSuggested` flag would be exact if it ever matters.
