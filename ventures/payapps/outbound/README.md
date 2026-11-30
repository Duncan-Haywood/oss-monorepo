# PayApps outbound: Washington public-works subcontractors

The list builder is a sales-agent list source, `ventures/sales-agent/sources/wa-public-works.mjs` (any
construction product can use it); this directory holds PayApps' side: the offer and the figures.

Part 1 of outbound for bet #1 (PayApps). The product is live and free on one job, but nobody has been
asked to use it. This builds the list of who to ask, from the state's own records, and hands it to the
sales agent's research step, which drafts first touches into an approval queue. **Nothing here sends
anything.** Sending under the portfolio's name is an owner step (`prompts/goals.md`, pivot point 7, and
"Owner-only actions").

## Why these companies

Every contractor working on a Washington public works job files a *Statement of Intent to Pay Prevailing
Wages* with Labor & Industries before it is paid, and L&I publishes the filings as open data
([`t9je-9qwa`, "L&I Intent Project Details"](https://data.wa.gov/d/t9je-9qwa), updated daily, attributed
to L&I, with the filer's business email and phone as filed). A filing whose company is not the prime
contractor is a subcontractor on a public job. Those subs:

- bill a GC monthly against a schedule of values, with retainage held under RCW 60.28;
- must file certified payroll online in L&I's system at least monthly, which PayApps writes as the
  PWIA XML file (`apps/payapps/ROADMAP.md`, "Certified payroll, part 3c");
- work for several GCs a year, each with its own billing format.

## What the list holds (read 2026-11-30)

`node ventures/sales-agent/sources/wa-public-works.mjs --summary` on 2026-11-30, window 2025-11-30 to 2026-11-30: 103,850 intents read;
**6,969 subcontractors** filed at least one; **3,537 kept** (two or more public jobs in the year, an active
registration, a business entity, an email on file). Dropped: 2,819 with a single job, 437 with no
registration matched by UBI, 105 individuals (sole proprietors filing under their own name), 71 with an
inactive registration. Of the kept companies:

| Public jobs in the year | Companies | Subcontracts of $50,000+ | Companies | GCs that hired them | Companies |
| --- | ---: | --- | ---: | --- | ---: |
| 2 | 880 | none | 1,402 | 1 | 606 |
| 3 to 5 | 1,107 | 1 | 640 | 2 to 3 | 1,397 |
| 6 to 10 | 701 | 2 to 4 | 921 | 4 to 9 | 1,001 |
| 11 to 25 | 565 | 5 or more | 574 | 10 or more | 533 |
| 26 or more | 284 | | | | |

2,475 of the 3,537 (70%) filed an address at their own domain; the rest use a mailbox provider. 2,135
companies (60%) had at least one subcontract of $50,000 or more, the size that is usually billed monthly
with retainage. The registration's trade says little (2,493 are registered "General"), so the list ranks
on the filings, not the trade. These are counts from the state's data, not a forecast of replies.

## How it ranks

A judgment about who feels the pay-app pain most, written in `WEIGHTS` in `ventures/sales-agent/sources/wa-public-works.mjs`, not a
measured conversion rate: a point per public job (up to 10), three per subcontract of $50,000+ (up to 10),
two per GC that hired them (up to 5), four for a filing in the last 90 days, one for lower-tier work, and
ten off for a company with over 60 jobs of which under a tenth are $50,000+ (per-ticket trades such as
saw cutting, trucking and ready-mix). Equal scores put the smaller filer first. Revisit the weights once
replies and sign-ups tagged `from=outbound/wa-public-works` can be counted.

## Run it

```
node ../../sales-agent/sources/wa-public-works.mjs --out ~/prospects/wa.csv  # the list, written outside the repository
node ../../sales-agent/sources/wa-public-works.mjs --summary                 # counts only, safe to paste anywhere
node ../../sales-agent/cli.mjs --crm ~/prospects/wa.csv --offer offer.json --top 50 --out ~/prospects/drafts
```

Options: `--days 365`, `--min-jobs 2`, `--suppress file` (one email, domain or UBI per line: customers,
anyone who asked to stop), `--include-individuals`. `SOCRATA_APP_TOKEN` is optional (a higher rate
limit). A full run reads about 104,000 intents and 7,000 registrations in about 70 API calls and takes a
few minutes (pages of 5,000 rows: larger ones were cut off mid-body through this session's proxy). Copy `offer.example.json` to `offer.json` and fill in the sender, the operator's
legal name and postal address. Give the sales agent an `--out` outside the repository too: its default
writes into the working directory.

The CSV's first columns are the ones `ventures/sales-agent/research.mjs` reads (Company name, Email,
Industry, Country/Region, Website; `score` lands as its fit score; it drops shared inboxes such as
`office@`, so fewer rows reach a draft than the list holds), followed by the evidence for each row:
public jobs, subcontracts of $50,000+, the median subcontract, GCs, agencies, the latest job and GC, and
the dataset and intent each fact came from, so a person can check it before writing.

## The legal footing, and what stays with the owner

- **Source.** Official open-data APIs (Socrata SODA) that the state publishes for reuse; no website is
  read, nothing is scraped, no address is guessed, no list is bought.
- **Washington's list rule.** RCW 42.56.070(8) bars an agency from giving out "lists of individuals
  requested for commercial purposes". L&I publishes these filings itself, and this tool drops
  individuals (sole proprietors under their own name) by default and exports no principal's name, only
  the business and the contact it filed. Whether a commercial mailing to the published business contacts
  is acceptable is the operator's call before the first send; this is not legal advice.
- **CAN-SPAM** (US, B2B): every message names the sender and the operator's postal address, has an
  honest subject and a working unsubscribe honoured within ten business days; the sales agent's drafts
  carry the footer and its suppression list. All recipients are US businesses.
- **Nothing personal in the tree.** The tool refuses to write the list inside a git working tree; the
  tests use invented companies; the committed figures above are counts only.
- **No sending.** Drafts go to the sales agent's approval queue. Turning on any send is the owner's.

## Next

- Part 2: each company's trades from the wages it filed ([`h95x-vpyj`](https://data.wa.gov/d/h95x-vpyj),
  journey-level trades by intent), so the first line can name the trade; the registration's trade is
  "General" for most.
- Part 3: the same list for other states that publish public-works filings as open data, ranked by how
  many subs file (the state ranking in `docs/reports/2026-11-27-state-certified-payroll-filing-systems.md`).
- The sign-up tag `from=outbound/wa-public-works` on the offer's link once a send is switched on, so the
  weights can be checked against what happened.
