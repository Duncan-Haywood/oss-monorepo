---
kind: milestone
date: 2026-11-30
---
# PayApps outbound part 1: a named list from Washington's public-works filings (2026-11-30)

For the next run that works on PayApps demand (bet #1) or on outbound for any bet.

## What exists now

`ventures/sales-agent/sources/wa-public-works.mjs` (with the PayApps offer and README in `ventures/payapps/outbound/`) joins two data.wa.gov datasets through the Socrata SODA API:
L&I Intent Project Details (`t9je-9qwa`, one row per prevailing-wage intent, with the filer's business email
and phone) and the contractor registrations (`m8qx-ubtq`, trade, entity type, status, keyed by UBI). It keeps
subcontractors (the filer's UBI is not the prime's) and ranks them. The CSV's headers are the sales agent's
(`ventures/sales-agent/research.mjs` aliases), so `node ventures/sales-agent/cli.mjs --crm <csv> --offer
ventures/payapps/outbound/offer.json --out <dir outside the repo>` turns it into ranked briefs and drafts.
Checked end to end on 2026-11-30: the top 300 rows gave 25 ranked accounts (the default `--top`) and 18 shared
inboxes dropped; with no offer file the drafts carry placeholders and fail the sales agent's checks, as they
should.

## Figures (counts only)

Window 2025-11-30 to 2026-11-30: 103,850 intents, 6,969 subcontractors, 3,537 kept, 2,135 with a $50,000+
subcontract, 2,475 with an address at their own domain. The full breakdown is in
`ventures/payapps/outbound/README.md`.

## Things that cost time or will bite

- **Pages of 50,000 rows were cut off** ("terminated") through the session proxy; 5,000 works. The fetch retries
  a dropped body up to four times.
- **The registration's trade is useless for targeting**: 2,493 of 3,537 kept companies are registered
  "General". Trades per company are in `h95x-vpyj` (journey-level trades and wages per intent); that is part 2.
- **`cntrct_amt` is the sub's own subcontract** (filled on 67% of sub filings); `amount` is the prime contract.
- **Score ties at the caps** hid size: by job count the top was McKinstry and Lakeside Industries (large
  firms). Ties now go to the smaller filer.
- **The sales agent writes `sales-agent-out/` in the working directory by default.** Run from the repo, that
  puts business contacts in the tree; pass `--out` outside it. (Deleted the one copy this run made before any
  commit.)
- **RCW 42.56.070(8)** bars agencies from handing out lists of individuals for commercial purposes. The tool
  drops individuals and exports no principal names; the first send is the operator's decision (README,
  "The legal footing").

## Next

Part 2: trades from `h95x-vpyj`. Part 3: other states whose public-works filings are open data. Then, once the
owner switches on sending, tag the offer link `from=outbound/wa-public-works` and re-weight on replies.
