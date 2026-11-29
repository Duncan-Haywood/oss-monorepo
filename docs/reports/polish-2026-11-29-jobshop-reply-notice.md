---
kind: polish
topics: [product-build]
date: 2026-11-29
---

# Polish 2026-11-29: members hear about a text-only reply (Job Shop Quote)

Track: polish/0. Item 0 of `polish-2026-11-29-jobshop-text-reply.md`. Job Shop Quote is bet #2.
Product code.

## What was weak

After PR #20267 a buyer's text-only reply ("make that 200 pcs") went onto its RFQ, but the
"Email me when an RFQ arrives" notice fired only when files were added (PR #20259). The change
that most moves a price arrived silently. Also, the intake note said "Press Read with AI again",
and the notice said "Extract with AI" for an RFQ already read: on an extracted RFQ the button
is labelled "Re-extract" (`src/client/routes/rfq-detail.tsx`), and no button says "Read with AI".

## What changed (`apps/jobshop-quote`)

- `services/inbound/index.ts`: the follow-up notice fires when files *or* new text were added.
  A redelivery and a reply that is only the quoted message still send nothing.
- `services/inbound/notify.ts`: a text-only reply gets the subject "A reply was added to an RFQ by
  email: <subject>" and says its message went onto the RFQ's email text; files plus text say both.
  On an RFQ that was already extracted the notice says to press "Re-extract". The reply's text is
  never in the notice (same relay rule as before: subject and sender defanged, only our link).
- `services/rfq/index.ts`: `addFollowUp` also returns `wasExtracted`; its intake note now names
  "Re-extract".
- `docs/EMAIL.md`, "RFQ arrival emails": the new case.

## Measured

| | result |
|---|---|
| `tsc --noEmit`, biome | clean |
| `pnpm test:unit` | 938 pass (82 files) |
| `pnpm test:worker` | 347 pass (58 files); 1 new test (text-only notice, no buyer text or link in it, quiet on redelivery and quote-only reply), 2 extended |

## Still weakest, next

0. The appended text is only read on a fresh extraction; parts the estimator already edited are
   not diffed against the change. A "changes since the last read" hint on the RFQ would help
   (carried, was item 1).
1. A colleague at the buyer's company (same domain, other address) replying still opens a new RFQ
   (carried); the allowlist and DMARC checks would still apply if widened.
2. The home band is long at 1280 px (carried): crop the customer-page phone still at the accept
   button.
3. No still of win/loss by customer or shop load (carried).
