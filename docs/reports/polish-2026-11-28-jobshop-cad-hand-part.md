---
kind: polish
topics: [product-build]
date: 2026-11-28
---

# Polish 2026-11-28: a hand-entered part gets its STEP/DXF measurements (Job Shop Quote)

Track: polish/0. Item 1 of `polish-2026-11-28-jobshop-how-it-works.md` (the CAD gap, first
recorded in `polish-2026-11-27-jobshop-shots.md`). Job Shop Quote is bet #2. This is product
code, not page polish. The note had carried it as "worth a ventures run" for two runs, and it is
the hosted app's main path while AI reading is off.

## What was weak

The site says the app "measures STEP and DXF files". But a part got its file's measurements
only from `extractRfq` (part number in the file name) or `measureFile`. A part typed in by hand
never did, and after the RFQ was made the RFQ page had no way to add a file. While
`launch.aiReading` is false, most parts are typed in by hand.

## What changed

`apps/jobshop-quote`:

- `services/rfq/index.ts`: `linkPartsToGeometry(ctx, orgId, rfqId, { partIds?, fileIds? })`
  links parts that have no file to a measured file by `geometryFileFor`, the rule extraction
  uses. It never touches a part that already has a file. Callers: `addPart`, `updatePart` (only
  when the part number changes and the patch doesn't set the file), `addFiles` (the new files)
  and `measureFile`. `measureFile`'s own copy of this logic is gone.
- `geometryFileId` is now in `rfqPartPatchSchema`. `assertGeometryFile` accepts only a measured
  file on the same RFQ in the same org (400 otherwise).
- `rfq-detail.tsx`: an "Add drawings or CAD files" upload under Source, using the existing
  `POST /rfqs/:id/files`. Each part gets a "CAD file" select (measured files plus "none"), sent
  only when changed. The PartForm key includes `geometryFileId`, so a link made by the server
  shows up.
- Tests: `test/worker/cad-hand-parts.test.ts` (4) and `test/e2e/19-cad-hand-part.spec.ts`.

`apps/jobshop-site`: "how it works" step 2 now says a model can arrive after the parts and how it
gets linked. `catalogue-export/` regenerated.

## Measured

| | result |
|---|---|
| `pnpm typecheck && pnpm test` (jobshop-quote) | 869 unit + 330 worker pass |
| e2e 01, 04, 19 | 3 pass (19 is new) |
| jobshop-site unit | 185 pass |
| `run_venture_tests.py jobshop-quote` | ok |

The part card after a STEP was uploaded to a hand-entered part:
[still](img/polish-2026-11-28-jobshop-cad-hand-part.png).

## Still weakest, next

1. Found on the way: "Suggested from the grade; check it" shows under Rate-card material for a
   material the estimator picked by hand on an unconfirmed part (the hint checks
   `part.materialId && !confirmed`, not whether the reader set it). Show it only for `origin === "llm"`
   or when the material came from `matchMaterial`.
2. The home band is long at 1280 px (carried over): crop the customer-page phone still at the
   accept button.
3. No still of win/loss by customer or shop load (carried over).
4. `AI_OFF` lists only "Part number, Qty, Material, Finish, Due"; the rule reader also reads
   revision, tolerances, description and DWG NO (carried over).
5. Inbound email: a later email in the same thread with the model attached could add the file to
   the existing RFQ instead of making a new one (check `createEmailedRfq` threading first).
