---
kind: polish
topics: [product-build]
date: 2026-11-29
---

# Polish 2026-11-29: a colleague's reply goes onto the buyer's RFQ (Job Shop Quote)

Track: polish/0. Job Shop Quote is bet #2. This is product code. Item 1 of
`polish-2026-11-29-jobshop-turned-quote-line.md`: "a colleague at the buyer's company replying
still opens a new RFQ; a text-only follow-up sends no notice". The second half had already landed
(`notify.ts` mails "A reply was added to an RFQ by email" for a text-only reply, with a test), so
this run did the first half only.

## What was weak

Buyers hand an RFQ on: "Sam in purchasing will confirm quantities." Sam replies from their own
address, and the thread rule (`threadParent`) only accepted the RFQ's sender, so Sam's "rev C is
the one, 200 pcs" opened a second RFQ that the estimator had to spot and copy over by hand. The
same rule also missed the buyer's own reply when it came through a mailing service whose envelope
sender is a bounce address, because only `envelopeFrom ?? headerFrom` was compared.

## What changed (`apps/jobshop-quote`)

- `src/shared/colleague.ts` (new, pure): `isColleague(rfqSender, verifiedSender)` is true for
  another address at the RFQ sender's exact domain (a subdomain or a look-alike suffix does not
  count), when that domain is not a free mailbox provider (`FREE_MAIL_DOMAINS`: gmail.com,
  outlook.com, yahoo.com, icloud.com, proton.me and about 30 more, so two gmail.com strangers are
  never "colleagues"). 4 unit tests.
- `services/inbound/index.ts`: `threadParent` takes the *verified* sender (the From header when
  DMARC or an aligned DKIM passed, else the envelope when SPF passed; null with no Cloudflare
  results) and returns `{ rfqId, fromAddress, colleague }`. Same sender as before; the verified
  address equal to the RFQ's sender (the bounce-envelope case); or a verified colleague. A claimed
  but unverified colleague, or a failed DMARC check, opens a new RFQ as before. The reply's text,
  intake note and arrival notice name the colleague.
- `docs/EMAIL.md`, "A later email in the thread", describes the rule.

Safety: widening who can add to an RFQ is the risk here, so a colleague must be *verified*, not
just "did not fail DMARC" (which the same-sender rule accepts). The allowlist and daily cap still
run first, the RFQ must still be new or extracted, and a stranger also needs the RFQ's Message-ID.
No AI call happens at intake.

## Measured

| | result |
|---|---|
| `tsc --noEmit`, biome | clean |
| `colleague.test.ts` | 4 pass |
| `inbound-thread` + `inbound-email` worker tests | 31 pass (3 new: colleague joins; unverified, DMARC-failed, subdomain and gmail.com pairs open new RFQs; bounce envelope finds the sender's RFQ) |
| `pnpm test` (jobshop-quote) | 1,053 unit (98 files) + 359 worker (59 files) pass |

## Still weakest, next

1. Carried: the appended text is only read on a fresh "Read with AI"; parts the estimator already
   edited are not diffed against the change. A "changes since the last read" hint would help.
2. Carried: the turning guide prices its pin by the foot with whole bars; the stills shop prices
   303 by the pound. A per-foot bar row in the stills shop would let the turned still show the
   parts-per-bar line.
3. Carried: the quote-line stills cut off the Machine select ("Okuma LB30…") at 1280 px.
4. `FREE_MAIL_DOMAINS` is a fixed list; a shop whose buyers use a regional ISP mailbox could see two
   unrelated people treated as colleagues there (each still verified and allowlisted). A per-shop
   "treat this domain as personal mail" setting would close it if it ever shows up.
