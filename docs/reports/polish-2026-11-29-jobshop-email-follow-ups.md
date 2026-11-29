---
kind: polish
topics: [product-build]
date: 2026-11-29
---

# Polish 2026-11-29: a follow-up email joins its RFQ instead of opening a second one (Job Shop Quote)

Track: polish/0. Item 5 of `polish-2026-11-28-jobshop-cad-hand-part.md`. Job Shop Quote is bet #2.
Items 1 and 4 of that note were taken by PR #20256, opened minutes before this run's first copy of
the same fix. That copy was reverted on this branch, so this PR carries only item 5.

## What was weak

Buyers often send the RFQ first and the model later ("here's the STEP for BRK-1001", "add qty
200"). Every message to the shop's inbound address became a new RFQ, so the estimator got a
second, partless RFQ holding the file, and the part they had already extracted never got the
STEP measurements.

## What changed (`apps/jobshop-quote`)

- `src/shared/reply-thread.ts`: `parentMessageIds` (In-Reply-To first, then References newest to
  root), `sameSender` (by domain), `newReplyText` (the text above "On ... wrote:",
  "-----Original Message-----" or an Outlook From/Sent block, with `>` lines dropped).
- `rfqs.follow_up_message_ids` (migration 0048) and `addEmailedFollowUp` in `services/rfq`. It
  adds the files (STEP/DXF linked to parts by `linkPartsToGeometry`), appends the new text under a
  `--- Follow-up email from <sender> ---` line and adds an intake note. Nothing already on the RFQ
  changes.
- `services/inbound`: a message whose thread names a non-archived emailed RFQ (its own Message-ID
  or an earlier follow-up's) from the same sender domain, and that did not fail DMARC, goes to that
  RFQ. A redelivery is a no-op. The arrival notice says "RFQ follow-up by email".
- docs/EMAIL.md ("Follow-ups join their RFQ") and the ROADMAP Done list.

Why a domain match and not just the thread: a Message-ID is not a secret. Without the match,
anyone who learned the address and one Message-ID could add files to a customer's RFQ. With it,
they need an address at the buyer's domain as well, and the existing allowlist and sender checks
still apply. A reply from anyone else opens its own RFQ, which is what happened before.

## Measured

| | result |
|---|---|
| `pnpm typecheck`, `pnpm test` (jobshop-quote) | clean; 909 unit + 345 worker pass |
| new tests | `reply-thread.test.ts` (3), `inbound-follow-up.test.ts` (4) |
| `run_venture_tests.py jobshop-quote` | ok |
| biome | clean |

No screenshot: this is inbound email, which is off in the hosted app (`JOBSHOP_INBOUND_EMAIL`).

## Still weakest, next

1. The home band is long at 1280 px (carried over): crop the customer-page phone still at the
   accept button.
2. No still of win/loss by customer or shop load (carried over).
3. An estimator forwarding the customer's follow-up still opens a new RFQ: a forward has its own
   Message-ID chain. A "Move files to RFQ ..." action on a partless emailed RFQ would cover it.
4. A follow-up to an extracted RFQ adds text the parts don't yet reflect ("add qty 200"). The RFQ
   page could flag "new email since extraction" next to "Read again".
