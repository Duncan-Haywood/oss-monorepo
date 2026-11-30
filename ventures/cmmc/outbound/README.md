# CMMC Workspace outbound: small manufacturers with DoD contracts

The list builder is a sales-agent list source, `ventures/sales-agent/sources/dod-small-shops.mjs`; this
directory holds CMMC Workspace's side: the offer and the figures.

Part 1 of outbound for bet #4 (CMMC Workspace). The product is live and free at Level 1, but nobody has been
asked to use it. This builds the list of who to ask from the federal government's own award records. **Nothing
here sends anything.** Sending under the portfolio's name is an owner step (`prompts/goals.md`, pivot point 7,
and "Owner-only actions").

## Why these companies

Every DoD contract carries Federal Contract Information, so the contractor must meet the 15 FAR 52.204-21
safeguards and, where the contract calls for CMMC (DFARS 252.204-7021, phased in from 10 November 2025),
affirm a Level 1 self-assessment in SPRS every year. Small machine shops and parts makers are the customers
the product is built for (`apps/cmmc/README.md`): they also answer ISO 9001 or AS9100 questions from primes,
which the Level 2 + Quality plan covers.

USAspending.gov publishes every federal contract award with the recipient's name, UEI, address, NAICS code
and buying office. The source asks its award search (`POST /api/v2/search/spending_by_award/`, no key) for
contracts (types A to D) awarded by DoD to recipients typed "small business" under ten manufacturing NAICS
codes (machine shops 332710, turned parts 332721, aircraft parts 336413, fabricated metal 332999, forging and
stamping 332119, structural 332312, finishing 332811 to 332813, tool and die 333514), groups them by UEI and
ranks by awards, buying commands, awards of $25,000+ and recency.

Two things the API does that the code works around, found on the first run:

- One query returns at most 10,000 records. Aircraft parts (336413) has about 23,500 a year, so a code and
  window over the cap is counted first (`spending_by_award_count`) and read in halves of the window until
  each fits; awards seen in two windows count once.
- DoD publishes contract actions 90 days late, so the newest award in a read on 30 November is from
  September. "Recent" is 180 days, and the award date is the base obligation date, not the performance
  start (which can lie a year ahead).

USAspending has **no email or website**, so the list carries neither: a person finds the contact (the
company's own site, a call) before any draft goes to the sales agent. Nothing is guessed.

## What the list holds (read 2026-11-30)

`node ventures/sales-agent/sources/dod-small-shops.mjs --summary`, window 2025-11-30 to 2026-11-30:
30,712 distinct awards read; **2,316 small-business recipients**; **2,305 kept** (11 outside the US dropped).

| Main NAICS | Companies | DoD awards in the year | Companies | Total obligated | Companies |
| --- | ---: | --- | ---: | --- | ---: |
| 336413 aircraft parts | 1,223 | 1 | 951 | under $25k | 858 |
| 332999 fabricated metal parts | 561 | 2 to 3 | 538 | $25k to $250k | 762 |
| 332710 machine shops | 160 | 4 to 9 | 418 | $250k to $1M | 313 |
| 332119 stamping and forging | 119 | 10 to 49 | 307 | $1M+ | 372 |
| 332312 structural fabrication | 106 | 50 to 199 | 75 | | |
| 332721 turned parts | 71 | 200+ (likely distributors, pushed down) | 16 | | |
| finishing, heat treat, tool and die | 65 | | | | |

The Defense Logistics Agency bought from 1,704 of them, the Navy 404, the Air Force 251, the Army 202; 251
were bought from by two or more commands. 963 had an award in the last 180 days; the latest award of 1,779
(77%) was in 2026. Top states: California 346, Florida 191, Texas 174, New York 139, Pennsylvania 126, Ohio
113. These are counts from the government's data, not a forecast of replies.

## Running it

```
node ventures/sales-agent/sources/dod-small-shops.mjs --out ~/prospects/dod.csv   # about 5 minutes, ~500 requests
node ventures/sales-agent/sources/dod-small-shops.mjs --summary                   # counts only
```

`--naics 332710,332721` narrows the codes, `--days` changes the window, `--suppress file` drops UEIs or names
(one per line). The script refuses to write inside a git working tree: the list holds company names and
addresses. `offer.example.json` is the offer the sales agent's drafts quote; the bracketed fields are filled
by the person who sends.

## Next

- Contacts: the company website from the shop's own SAM.gov entity record (the public Entity API needs a
  `SAM_API_KEY`, an owner step) so the research step can read it; emails are never guessed.
- Subcontractors: most machine shops sell to primes, not DoD. USAspending's subaward reports
  (`spending_by_award` with `subawards: true`) name them under the prime's award; read those for the same
  NAICS once the prime list is in use.
- Tag sign-ups `from=outbound/dod-small-shops` once a send is switched on, and reweigh by replies.
