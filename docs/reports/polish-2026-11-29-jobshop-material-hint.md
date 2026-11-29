---
kind: polish
topics: [product-build]
date: 2026-11-29
---

# Polish 2026-11-29: the "suggested" material hint only on a real suggestion (Job Shop Quote)

Track: polish/0. Items 1 and 4 of `polish-2026-11-28-jobshop-cad-hand-part.md`. Job Shop Quote is
bet #2.

## What was weak

1. On the RFQ page, "Suggested from the grade; check it" showed under Rate-card material whenever
   an unconfirmed part had a material saved. A hand-added part (origin `user`), or an extracted part
   whose material the estimator changed and saved, was told the app had suggested a material it
   never suggested. Only `extractRfq` sets a material by `matchMaterial`, and only on `origin: "llm"`
   parts (model or rule reader).
2. The site's `AI_OFF` sentence (FAQ, quoting module, compare page, llms-full.txt) listed the rule
   reader's labels as "Part number, Qty, Material, Finish, Due". `shared/rule-reader.ts` also reads
   DWG NO, Rev, Description and Tolerances, so the page undersold what the free path reads.

## What changed

- `shared/extraction.ts`: `isSuggestedMaterial(part, shownMaterialId, activeMaterials)` is true only
  for an extracted, unconfirmed part whose shown choice equals its saved material and whose saved
  grade text still matches that material by `matchMaterial` (the worker's own rule, over active
  rate-card rows as the worker uses). Unit test covers hand-added, confirmed, changed-unsaved,
  changed-and-saved, no-match and empty cases.
- `client/routes/rfq-detail.tsx`: the hint uses it.
- `apps/jobshop-site/src/site/pages.ts`: `AI_OFF` lists "Part number or DWG NO, Rev, Description,
  Qty, Material, Finish, Tolerances, Due". `catalogue-export/` regenerated.

## Measured

See the run record (`prompts/runs/`) `notes` for the typecheck, unit and lint output.

## Still weakest, next

1. The home band is long at 1280 px (carried over): crop the customer-page phone still at the
   accept button.
2. No still of win/loss by customer or shop load (carried over).
3. Inbound email: a later email in the same thread with the model attached could add the file to
   the existing RFQ instead of making a new one (check `createEmailedRfq` threading first).
4. Found on the way: the "AI-extracted" badge shows on parts the rule reader filled (both are
   `origin: "llm"`), though no AI read them while `launch.aiReading` is false. A "read by rules"
   badge needs the origin split (or a flag from `RULES_NOTE`) carried to the part.
