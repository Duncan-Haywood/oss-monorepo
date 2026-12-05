---
kind: polish
topics: [product-build]
date: 2026-11-29
---

# Polish 2026-11-29: a reply with the model goes onto its RFQ (Job Shop Quote)

Track: polish/0. Item 5 of `polish-2026-11-28-jobshop-cad-hand-part.md`. Items 1 and 4 of that
note (the material hint and the `AI_OFF` wording) were taken by PR #20256, opened by a parallel
session two minutes before this run's push; this run dropped its own copy of them and took this
item instead. Job Shop Quote is bet #2. This is product code.

## What was weak

Customers often send the RFQ, then the STEP model or a revised drawing in a reply ("forgot the
model, attached"). Each inbound message became its own RFQ, so the estimator got two RFQs for one
job: the parts on the first, the file that measures them on the second.

## What changed

`apps/jobshop-quote`:

- `services/inbound/index.ts`: `threadParent(ctx, orgId, inReplyTo, references, sender)` finds an
  emailed RFQ whose own Message-ID is the reply's In-Reply-To or in its References (newest first,
  at most 20 ids), that is still `new` or `extracted`, and whose `from_address` is the same sender.
  `receiveEmail` uses it when the reply has readable files and its DMARC check did not fail.
- `services/rfq/index.ts`: `addFollowUpFiles` stores the reply's files on that RFQ, skipping any
  whose SHA-256 the RFQ already holds (a redelivery, or the original drawing re-attached), up to the
  10-file cap; links new STEP/DXF files to parts with `linkPartsToGeometry`; and adds an intake
  note ("A later email in this thread from … added …", plus the reply's own skipped-file notes
  prefixed "Later email:").
- `ReceiveResult` gains `followUp`; a redelivery returns `duplicate: true`.
- `docs/EMAIL.md` describes the rule. Tests: `test/worker/inbound-thread.test.ts` (3).

Why the sender must match: the inbound address has no secret beyond its token, and Message-IDs
travel in every quoted reply. Requiring the RFQ's own sender (and a DMARC check that did not fail,
on top of the shop's allowlist when it has one) keeps a forward from a colleague or a stranger
holding an old Message-ID from adding files to a customer's RFQ. Those still open a new RFQ.

## Measured

| | result |
|---|---|
| jobshop-quote `tsc --noEmit` | clean |
| worker suite (`vitest.worker.config.ts`) | 344 pass (58 files) |
| `inbound-thread` + `inbound-email` | 25 pass |

## Still weakest, next

1. A follow-up that adds files sends no "new RFQ by email" notice (`notify.ts`); members who
   turned that on might want "files added to RFQ …" instead.
2. A reply with text only (no files) still opens a new RFQ; it could become a note on the parent.
3. The home band is long at 1280 px (carried over): crop the customer-page phone still at the
   accept button.
4. No still of win/loss by customer or shop load (carried over).
