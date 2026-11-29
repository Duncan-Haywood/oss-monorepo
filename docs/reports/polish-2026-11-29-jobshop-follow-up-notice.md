---
kind: polish
topics: [product-build]
date: 2026-11-29
---

# Polish 2026-11-29: members hear when a later email adds files to an RFQ (Job Shop Quote)

Track: polish/0. Item 1 of `polish-2026-11-29-jobshop-inbound-thread.md`. Job Shop Quote is bet #2.

## How this run got here

Three sessions took the same items within an hour:

- this run's first fix (the "Suggested from the grade" hint and the `AI_OFF` text) duplicated PR
  #20256 and was reverted;
- its second, a full "follow-ups join their RFQ" feature, lost the race to PR #20258
  (`inbound-thread`), which merged first with a narrower design: files only, exact same sender,
  files deduped by SHA-256.

This PR keeps #20258's design and adds only what that note listed first.

## What changed (`apps/jobshop-quote`)

- `services/inbound/index.ts`: when a later email's files are added to its RFQ, members who
  turned on "Email me when an RFQ arrives" get one notice. A redelivery, which adds nothing, sends
  none.
- `services/inbound/notify.ts`: `followUp` on `ArrivalFacts`. The subject reads "Files added to an
  RFQ by email: <subject>", with its own first line. It is still a notice, not a relay: no body
  text and no attachments.
- Test in `test/worker/inbound-thread.test.ts`. docs/EMAIL.md, "RFQ arrival emails".

## Measured

| | result |
|---|---|
| `pnpm typecheck`, `pnpm test` (jobshop-quote) | clean; 909 unit + 345 worker pass |
| inbound-thread + inbound-email worker tests | 26 pass (1 new) |

## Still weakest, next

1. A reply with text only (no files) still opens a new RFQ; it could become a note on the parent.
   A tested way to cut the quoted part ("On ... wrote:", "-----Original Message-----", an Outlook
   From/Sent block, `>` lines) is `newReplyText` in commit 9b009571b on branch
   `claude/confident-newton-c2giso`. It was not merged and is there to reuse.
2. A colleague at the buyer's company (same domain, other address) replying with the model still
   opens a new RFQ (#20258 matches the exact sender). Widening that to the domain is a judgment
   call; the allowlist and DMARC checks would still apply.
3. The home band is long at 1280 px (carried over): crop the customer-page phone still at the
   accept button.
4. No still of win/loss by customer or shop load (carried over).
