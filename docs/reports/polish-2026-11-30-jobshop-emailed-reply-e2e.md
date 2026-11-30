---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: an e2e helper that emails the app, and the threaded-reply flow end to end (Job Shop Quote)

Track: polish/0. Job Shop Quote is bet #2. Item 2 of
`docs/reports/polish-2026-11-29-jobshop-machine-select.md`: "the stills have no still of the 'New
since the last read' card; an e2e helper that posts a raw reply to the inbound handler would let the
stills show the threaded-reply flow end to end."

## What was missing

RFQs by email (`services/inbound`) and the "New since the last read" card were tested only at the
worker level (`test/worker/inbound-*.test.ts`) and in pure functions. No browser test had ever put
an email through the worker's `email` handler and looked at what the estimator then sees, so the
stills could not show it either.

## What changed

- `test/e2e/helpers.ts`: `rawEmail` (a plain-text RFC 5322 message) and `deliverEmail`, which posts
  it to the dev server's local email trigger, `/cdn-cgi/handler/email?from=&to=`. The
  `@cloudflare/vite-plugin` forwards that path to Miniflare, which runs the worker's own `email`
  export, the path Email Routing takes in production. No route was added to the app, so there is
  nothing new to reach in production. A 200 means accepted; a 400 carries the `setReject` text.
- `test/e2e/vite.e2e.config.ts`: `INBOUND_EMAIL_DOMAIN: "rfq.e2e.test"` for the e2e server only.
  That domain is reserved and nobody owns it, and the e2e server is on localhost.
- `test/e2e/24-emailed-rfq-reply.spec.ts`: the shop turns on its address in the UI. Mail to an
  unknown address is refused ("No such RFQ address"). The emailed RFQ is read and its bracket
  confirmed. Then the buyer's reply in the thread ("make that 200 pcs") lands on the same RFQ, and
  the card shows only the new line (the quoted email is not repeated) and names BRK-1001 as kept
  as it is. A stranger who cites the same Message-ID gets an RFQ of their own, not an edit to
  Dana's.
- `docs/EMAIL.md`, Tests: how the helper works.

## Why no still yet

The helper is the first half of the item. I chose not to take the still, because it would be
untrue on the marketing site today:

- the hosted app has RFQs by email switched off (`wrangler.jsonc` `INBOUND_EMAIL_DOMAIN: ""`, and
  the site's `launch.inboundEmail` is false and prints `INBOUND_OFF` wherever email intake comes up);
- the offline server reads with the fake model, so the card's heading says "New since the last AI
  read", while the hosted app reads by rules (AI reading is off too, `AI_OFF`).

When `JOBSHOP_INBOUND_EMAIL` is turned on, the still is about ten lines in `capture.stills.ts`
using `deliverEmail`, shown only under `ctx.launch.inboundEmail`. If AI reading is still off then,
it also needs the rules reader in the e2e server (a `testFakes.rfqReader` switch the server can
set), so the heading reads "rule reader".

## Measured

| | result |
|---|---|
| new spec | 1 pass (2.8 s) |
| same spec with the reply match turned off in `services/inbound` (`if (match && false)`) | fails: the card is not found; source restored |
| full e2e suite (`pnpm test:e2e`) with the inbound domain on | 31 pass (2.2 min) |
| `tsc --noEmit`; biome on the changed files | clean |

## Still weakest, next

1. Carried: the stills have no still of the "New since the last read" card. The helper is now in
   place, and the still waits on inbound email being on in the hosted app (above).
2. Carried: `FREE_MAIL_DOMAINS` is a fixed list; a per-shop "treat this domain as personal mail"
   setting would close the regional-ISP case if it ever shows up.
3. New: `deliverEmail` sends no `Authentication-Results`, so the e2e suite cannot reach the
   sender-allowlist "unverified" refusal or a colleague's reply. Both are covered in the worker
   tests. A helper option that adds the header would let a spec show the allowlist card's
   "Refused" list in the browser.
