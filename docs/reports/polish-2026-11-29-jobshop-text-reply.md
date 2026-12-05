---
kind: polish
topics: [product-build]
date: 2026-11-29
---

# Polish 2026-11-29: a text-only reply goes onto its RFQ (Job Shop Quote)

Track: polish/0. Item 2 of `polish-2026-11-29-jobshop-inbound-thread.md` (item 1 of the same list
is open PR #20259, which this run does not touch beyond the shared follow-up block). Job Shop Quote
is bet #2. This is product code.

## What was weak

Buyers change an RFQ by replying: "make that 200 pcs", "anodize clear", "rev C is the one". After
PR #20258 a reply with files joined its RFQ, but a reply with only text still opened a second RFQ,
and the reply's text with files was dropped. The estimator had to notice the second RFQ, read it
and copy the change across by hand, or quote from stale numbers.

## What changed (`apps/jobshop-quote`)

- `src/shared/reply-text.ts`: `newReplyText` keeps what the buyer wrote above the quoted message.
  It cuts at "On ... wrote:" (also Gmail's wrapped form, with "wrote:" alone on the next line),
  "-----Original Message-----" and an Outlook From/Sent block, and drops `>` lines. Taken from the
  unmerged commit 9b009571b (branch `claude/confident-newton-c2giso`), as that run's note suggested,
  plus the wrapped-header case. 3 unit tests.
- `services/rfq/index.ts`: `addFollowUpFiles` is now `addFollowUp`. Besides files, it appends the
  reply's new text to the RFQ's email text under "--- Later email in this thread from <sender> ---",
  so it shows in the Source card and the next "Read with AI" reads it. Text the body already holds is
  not added again (a redelivery), the body stays within 100,000 characters (a cut is noted), and the
  intake note says what was added. On an RFQ the AI already read, the note adds "Press Read with AI
  again to include it."
- `services/inbound/index.ts`: the thread lookup runs for any reply from the RFQ's sender that did
  not fail DMARC, with or without files. A reply that is only the quoted message adds nothing
  (`duplicate: true`).
- `docs/EMAIL.md`, "A later email in the thread", describes the rule.

The security rules from #20258 are unchanged: same sender only, DMARC not failed, RFQ still new or
extracted, allowlist and daily cap first. A stranger holding a Message-ID still gets their own RFQ.
No AI call happens at intake, so a reply cannot spend the shop's allowance.

## Measured

| | result |
|---|---|
| `tsc --noEmit`, biome | clean |
| `pnpm test` (jobshop-quote) | 916 unit (80 files) + 345 worker (58 files) pass |
| inbound-thread + inbound-email | 26 pass; 1 new worker test, 2 extended |

## Still weakest, next

0. A text-only follow-up sends no "Email me when an RFQ arrives" notice (PR #20259 notifies on files
   added only; merged into this branch, kept as is). A "the buyer replied on RFQ …" notice would fit.
1. The appended text is only read on a fresh "Read with AI"; parts the estimator already edited are
   not diffed against the change. A "changes since the last read" hint on the RFQ would help.
2. A colleague at the buyer's company (same domain, other address) replying still opens a new RFQ
   (carried from #20259's note); the allowlist and DMARC checks would still apply if widened.
3. The home band is long at 1280 px (carried over): crop the customer-page phone still at the
   accept button.
4. No still of win/loss by customer or shop load (carried over).
