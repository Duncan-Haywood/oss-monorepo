---
kind: polish
topics: [product-build]
date: 2026-11-29
---

# Polish 2026-11-29: "New since the last read" on the RFQ page (Job Shop Quote)

Track: polish/0. Job Shop Quote is bet #2; this is product code. Item 1 of
`polish-2026-11-29-jobshop-colleague-reply.md`: "the appended text is only read on a fresh 'Read
with AI'; parts the estimator already edited are not diffed against the change. A 'changes since
the last read' hint would help."

## What was weak

A later email in the thread (`addFollowUp`) appends the buyer's new text to the RFQ's email text and
stores its files, and the intake note says "Press Re-extract". But Re-extract replaces only
*unconfirmed* AI parts (`extractRfq`, "confirmed and hand-entered parts are kept"). A buyer's
"make that 200 pcs" that arrives after the estimator confirmed the part at 100 changes nothing on a
re-read, and the new line sits at the bottom of a long email text box with no marker.

## What changed (`ventures/jobshop-quote/apps/jobshop-quote`)

- `rfqs.read_body_chars` (migration `0050_read_body_chars.sql`): the email text's length each
  read saw (set in `extractRfq` from the row the read used, so a reply arriving mid-read still
  counts as new). Clearing the email text resets it to 0.
- `src/shared/since-read.ts` (pure, 4 unit tests): `sinceLastRead` returns the text appended past
  the mark, files stored after `extracted_at`, and the parts a re-read keeps (confirmed or not
  `origin: "llm"`), or null when nothing is new or the RFQ was never read. RFQs read before the
  column existed have a null mark: only their new files show.
- `RfqDetailDto.sinceRead`, and an amber "New since the last AI read" card (or "rule reader") at the
  top of the RFQ page's left column with the text, the new file names and "It keeps BRK-1001 as
  they are (confirmed or entered by hand): check quantities, revision, material and finish there".
- `docs/EMAIL.md` and the machine-shops customer post (update section) describe it.

Not done: an actual field-by-field diff of a kept part against the new text. That needs a model
call per reply (cost, allowance) or brittle parsing; the hint names the parts and leaves the check
to the estimator, which is the honest version.

## Measured

| | result |
|---|---|
| `tsc --noEmit`, biome | clean (one pre-existing info in `fai-forms.test.ts`) |
| `since-read.test.ts` | 4 pass |
| `inbound-thread.test.ts` | 10 pass (1 new: never read → null; read → null; confirm BRK-1001; reply → text, `BRK-1001-notes.txt`, kept `BRK-1001`; re-read → null) |
| `pnpm test` (jobshop-quote) | 1,062 unit (100 files) + 360 worker (59 files) pass |

No screenshot: the stills run is one long Playwright script, and getting a threaded reply into it
needs the inbound-email path in e2e, which it does not drive today.

## Still weakest, next

1. Carried: the turning guide prices its pin by the foot with whole bars; the stills shop prices
   303 by the pound. A per-foot bar row in the stills shop would let the turned still show the
   parts-per-bar line.
2. Carried: the quote-line stills cut off the Machine select ("Okuma LB30…") at 1280 px.
3. Carried: `FREE_MAIL_DOMAINS` is a fixed list; a per-shop "treat this domain as personal mail"
   setting would close the regional-ISP case if it ever shows up.
4. New: the stills have no still of the "New since the last read" card; an e2e helper that posts a
   raw reply to the inbound handler would let the stills show the threaded-reply flow end to end.
