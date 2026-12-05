---
title: "E-invoicing deadlines in the next 14 months: 18 dates, and how sure we are of each"
seo_title: "E-invoicing mandate deadlines Nov 2026 to Dec 2027, by country"
date: 2026-11-02
tags: [for-customers, einvoice-preflight, e-invoicing, mandates, calendar, accountants]
description: "Every dated e-invoicing deadline from 2 November 2026 to the end of 2027 in the mandate table, sorted, with the caveat the table itself records for each."
---

The e-invoice checker's [mandate hub](https://github.com/Duncan-Haywood/oss-monorepo/tree/main/ventures/einvoice-preflight) holds 87 full-date events. Filtering `mandate-dates.json` to 2 November 2026 through 31 December 2027 leaves **18**. Here they are in order. The "how sure" column repeats what the table says about its own source; it is not a legal opinion and not tax advice.

| Date | Country | What | How sure |
|---|---|---|---|
| 15 Nov 2026 | Dominican Republic | Small and micro taxpayers | After a reported final extension; secondary sources, DGII notices unread |
| 31 Dec 2026 | Philippines | First phased deadline | Reported |
| 1 Jan 2027 | Denmark | Bookkeeping Act systems, SAF-T 2.0 | Secondary sources, partly draft |
| 1 Jan 2027 | Norway | Bookkeeping-liable businesses must be able to send B2B e-invoices | Confirmed |
| 1 Jan 2027 | Poland | KSeF, smallest taxpayers | In force, phased |
| 1 Jan 2027 | Portugal | PDF invoices need a qualified signature | "Most sources"; no B2B date |
| 1 Jan 2027 | Slovakia | Domestic B2B and B2G | Vendor guides |
| 1 Jan 2027 | Spain | Verifactu software rules, corporate taxpayers | Delayed to this date |
| 1 Jan 2027 | UAE | Revenue of AED 50 million or more | Upcoming |
| 1 Feb 2027 | Saudi Arabia | ZATCA wave 25, turnover above SAR 187,500 | In force, in waves |
| 1 Apr 2027 | Oman | Supplies above OMR 5 million | Decision reported; pilot |
| 1 Jul 2027 | Spain | Others | Upcoming |
| 1 Jul 2027 | UAE | The rest | Upcoming |
| 1 Sep 2027 | France | The rest of businesses must issue | In force, phased |
| 1 Sep 2027 | Paraguay | Phase-in by taxpayer group | Press reports start dates from June 2026 to September 2027 |
| 1 Oct 2027 | Oman | Others | Pilot; reported |
| 6 Oct 2027 | Spain | B2B, prior-year turnover above 8 million euro | Upcoming |
| 31 Dec 2027 | Malaysia | End of relaxation period | Reported |

## What stands out

- **1 January 2027 is the cliff.** Six countries land on it (Denmark, Norway, Poland, Portugal, Slovakia, Spain) plus the UAE, seven in all. If you invoice across borders, the first week of January is when a format you have never tested starts to matter.
- **Only one is marked confirmed** in the table: Norway. Several rest on vendor guides or press, and the table says so. Treat those as a prompt to check the tax authority's own page, not as the answer.
- **Spain has three separate dates** in the window (1 Jan, 1 Jul and 6 Oct 2027) depending on taxpayer size and which rule you mean. Do not read one date as "Spain".

## For accounting firms: which client starts when (added 1 December 2026)

The list above misses one date the table now carries: **Germany, 1 January 2027**, when businesses with
prior-year turnover above €800,000 must start issuing structured e-invoices for domestic B2B sales. Everyone
else in Germany follows on 1 January 2028, and every German business has had to be able to *receive* them
since 1 January 2025.

For a firm with a few dozen clients, the date a client must start depends on its size, so it is a different
date for each client:

| Country | Above the first threshold | Everyone else |
|---|---|---|
| Germany | 1 Jan 2027 (prior-year turnover above €800,000) | 1 Jan 2028 |
| France | 1 Sep 2026 (large and mid-size, GE and ETI) | 1 Sep 2027 (PME and TPE) |
| Spain | 6 Oct 2027 (prior-year turnover above €8 million) | 6 Oct 2028 |
| Poland | 1 Feb 2026 (sales above PLN 200 million) | 1 Apr 2026; the smallest wave 1 Jan 2027 |
| Belgium | 1 Jan 2026 for every VAT-registered business | same |

Our e-invoice workspace for accountants (in early access, not yet open for sign-up) now puts this date
next to each client. You pick the client's size class once (above or below the threshold, never the turnover
itself), and the client overview shows when that client must start issuing e-invoices. Clients starting
within six months are marked, the CSV export has the date in a column, and the optional weekly or monthly
summary email counts how many clients start soon, without naming them. The dates come from the same sourced
country pages as the table above, such as the [Germany page](https://marisstella.app/einvoice-preflight/germany-e-invoice-mandate.html), and the free
["which mandate applies to me" page](https://marisstella.app/einvoice-preflight/which-e-invoice-mandate-applies.html) answers the same question for one business. They are planning estimates, not tax advice: confirm a client's own
position with the tax authority.

## Put them in your calendar

The same table is published as an `.ics` feed and JSON ([post on the feed](/posts/2026-11-02-a-calendar-feed-of-e-invoicing-mandate-dates)). The [validator](https://github.com/Duncan-Haywood/oss-monorepo/tree/main/ventures/einvoice-preflight) checks an invoice against EN 16931, XRechnung and Peppol rules in your browser; nothing is uploaded.

The window list was generated by filtering the JSON by date; the "what" and "how sure" columns are condensed by hand from each event's `note` and `status` fields.
