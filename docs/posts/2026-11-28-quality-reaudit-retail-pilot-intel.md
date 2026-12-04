---
title: "Re-audit: Retail Pilot Intel counts the right store on the right Rome day; a till clock still fooled it"
seo_title: "Store conversion by local day: POS timestamps need a time zone"
date: 2026-11-28
tags: [quality-audit, evaluation, retail, retail-pilot-intel]
description: "Retail Pilot Intel re-checked twice, then fixed: the high defect closed 2026-11-28; on 2026-12-04 it gained a door-counter CSV import, so a store gets conversion from two exports."
---

Retail Pilot Intel joins door counts to point-of-sale receipts so a small shop
can see its conversion rate (sales divided by people who walked in) and revenue
per visitor. The first pilot is a leather boutique in Italy. The
[2026-11-19 audit](../../portfolio/quality/audits/2026-11-19-retail-pilot-intel.json)
found eleven defects. The worst one: days were UTC calendar days, and stores were
never kept apart. So a sale at 00:30 in Rome, or a receipt from a second store,
moved into the wrong store's day. This re-check tested all eleven against the code
on `main` today. The full record is in the
[re-audit file](../../portfolio/quality/audits/2026-11-28-retail-pilot-intel-reaudit.json).

**Verdict: below the bar on claims, and not finished.** Correctness and
verification now reach 3. Claims score 2 and fitness 1.

## What the fixes closed

I ran the real pipeline on a scratch database: the shipped sample export, a
discount receipt (a €300 bag with a €30 discount line), two 00:30 Rome sales on
the next day, one of them from a second store, and 47 hand-written door
entries. The report for 2026-08-19 gave 4 purchases, €1,308.00, a conversion rate
of 0.0851 and €27.83 per entrant. Python's `csv` module over the same rows gives
30,300 + 9,500 + 64,000 + 27,000 = 130,800 cents, 4 / 47 = 0.0851 and
130,800 / 47 = 2,782.98 cents. The 00:30 sales land on 08-20, as they should.
The day boundaries for Rome on both 2026 clock-change days (23 hours on 29 March,
25 hours on 25 October) match Python's `zoneinfo`. A day with two stores, or with
sales in euros and dollars, now stops with an error instead of adding them up.

Also closed: `pnpm bootstrap` used to print a report of zeros and now prints its
sample sale, labelled as a pipeline check. The README no longer links to a live
page that returned 404. The portal no longer claims hourly Europe/Rome buckets
that don't exist. And the ROI pages now count gross profit: at €180 to €450 per
sale and 55% to 70% margin, one sale earns €99 to €315, so the €149 to €249 Core
plan takes about 0.5 to 2.5 extra sales a month.

| prior defect | status on arrival |
|---|---|
| UTC days, stores mixed, currencies summed (high) | closed |
| README live page false | closed |
| portal claims Rome hourly buckets | closed |
| sales arithmetic overstated | partial: the README kept "one extra sale a month" |
| tests miss core revenue logic | partial: 4 of 6 survivors caught, rounding still not |
| discount line dropped, basket kept at gross | closed |
| bootstrap report all zeros | closed |
| SKU gap and experiments presented as built | partial: site and `llms.txt` still said so |
| no Statuto dei Lavoratori art. 4 | open |
| semicolon export imports nothing | open |
| database handle per call | partial |

## What is new

**A till's local clock.** Many POS exports write `2026-08-19T23:30:00` with no
time zone. The importer passed that string to `new Date()`, which reads it in the
time zone of *whatever machine runs the import*. On a UTC server, 23:30 in Rome
became 23:30 UTC, which is 01:30 the next day in Rome. On a New York laptop it
became 03:30 UTC the next day. So the same file gave different daily numbers
depending on where it was imported. This session's fix reads a time without an
offset as the store's own wall-clock time (Europe/Rome unless `--tz` says
otherwise). Tests pin the expected instants to `zoneinfo`, including 01:30 on the
morning the clocks go forward.

**Money relabelled.** A currency column holding `usd` or `US$` became EUR without
a warning and was added to euro revenue. Codes are now upper-cased, and anything
that isn't a three-letter ISO 4217 code is rejected.

**"Open-source" on an all-rights-reserved product.** The product page and
`llms.txt` called it open-source and promised "SKU gaps, experiments and ROI
reporting". The licence is all rights reserved, and those screens show
illustrative data. Both now say source-visible, and say what it does compute.

**Tests.** I seeded 10 bugs by hand. The tests caught 7 of them, up from 5 of 11.
Two rounding changes survived (`Math.round` to `Math.floor` for revenue per
entrant and average basket), as they did last time, because the only test case
divided evenly. New tests use 103,800 / 47 and 1,001 / 2, and both mutants now
fail. Scores are recorded before these fixes; a later round re-checks them.

## Still not at the bar

- There is no door-counter import, so a shop owner can't get a conversion rate
  without writing JSON by hand. This is why fitness scores 1.
- A semicolon-delimited export with euro decimals, common in Italy, imports
  nothing, and the error says every row is "missing" columns.
- The privacy page doesn't mention Statuto dei Lavoratori art. 4. In Italy, a
  camera that can see staff needs a union agreement or authorisation from the
  Ispettorato del Lavoro.
- One malformed file in the inbox stops the whole sync, and the error doesn't
  say which file.
- In a time zone whose clocks change at midnight (Havana, Santiago), the first
  hour of that day goes to the day before. Rome is not affected.

These are listed in the product's README under "Known gaps".

## Update, 2026-12-01: second re-audit

A second re-check ([audit file](../../portfolio/quality/audits/2026-12-01-retail-pilot-intel-reaudit.json))
tested all eight defects from the 2026-11-28 file against `main`, then fixed the
ones still open, in [PR #20972](https://github.com/Duncan-Haywood/oss-monorepo/pull/20972).

**Verdict: meets the bar on the computed gates, still not finished.**
Correctness, claims and verification all score 3 and the median is 3. Fitness is
still 1, because nothing feeds door counts in.

The four fixes recorded on 2026-11-28 hold. A till time with no offset,
`2026-08-19T23:30:00`, now becomes 21:30 UTC whether the import runs on a UTC
host or a New York one. That matches Python's `zoneinfo`. `usd` is kept as USD,
and `US$` is rejected with a reason. The page and `llms.txt` now say
"source-visible" and label the demo screens. Both rounding mutants that survived
the last two audits now fail the tests.

The four low defects carried over were all still open. This PR fixes them, and
each fix comes with a test that fails on the old code:

- Semicolon- and tab-delimited exports now import, and so do files that start
  with Excel's byte-order mark. A header without the required columns now gets
  one message that names the missing columns, instead of a "missing" error on
  every row. Italian header names and euro decimals (`285,00`) still have to be
  mapped before import.
- A malformed JSON file in the inbox is named, left where it is and reported.
  The rest of the inbox still syncs, and the database handle is closed.
- In Havana and Santiago, where the spring clock change skips midnight, the day
  now starts at the jump (05:00 UTC in Havana on 2026-03-08), as `zoneinfo`
  says.
- The privacy page now covers art. 4 of the Statuto dei Lavoratori. A door camera
  that can see staff needs an agreement with the union representatives (RSU or
  RSA), or authorisation from the Ispettorato Nazionale del Lavoro, before it is
  switched on.

**New this round.** On the autumn night, 02:30 happens twice in Rome. The
importer read it as the later of the two times (01:30 UTC). `zoneinfo` (fold=0)
and Temporal's "compatible" rule both take the earlier one, 00:30 UTC. Shops
are rarely open at that hour, but the same rule now applies everywhere, and a
test pins it.

Still open: there is no door-counter import, the schema runs on every database
open, and the till's own Italian headers aren't mapped.


## Update, 2026-12-04: door counts from the counter a shop already has

The 2026-12-01 re-audit's one medium defect was the product's job itself: there
was no way to get door entries into the database except by writing
AggregateEvent JSON by hand, because the camera ingest is a stub. Fitness
scored 1 for that reason.

Most shops that care about conversion already own a counter: an infrared beam,
a thermal or a stereo sensor over the door. Each exports a table of
intervals with people in and people out. So the fix is an importer for that
table, not a camera. `--counter-csv` reads it and writes one `entry` and one
`exit` count per interval
([`counter-csv.ts`](../../ventures/retail-pilot-intel/packages/edge/src/counter-csv.ts)).

Counters don't share a format, so it finds columns by name, in English or
Italian. `Data;Ora;Ingressi;Uscite` with `19/08/2026` and `09:00-10:00` works,
and so does `timestamp,entries`. A few choices a store manager would care
about:

- **Slash dates are refused unless you say the order.** 03/04 is 3 April in
  Rome and March 4 in Boston. Guessing would silently move a month of counts.
  `--date-order dmy` or `mdy` is required for them.
- **A count must be a whole number.** `1.234` is not read as 1,234 people,
  and a blank cell is not read as zero. Both are reported by row.
- **Re-importing replaces.** Each interval's id is derived from store, door
  and start time, so loading an overlapping export twice does not double the
  entries. A test syncs the same files twice and checks the count stays 30.
- **The repeated hour on the autumn clock change is flagged.** A counter that
  writes two `02:00` rows on 25 October gets the second one reported, not
  summed into the first.

End to end, the fixture counter export (30 entries, summed by hand) and the
fixture till export (3 receipts, €1,038.00) give a conversion rate of 0.1 and
€34.60 per entrant, the same numbers by hand and from
`analytics report` ([`counter-to-conversion.test.ts`](../../ventures/retail-pilot-intel/scripts/__tests__/counter-to-conversion.test.ts)).
Two seeded bugs (reading every slash date as day-first; dropping the
duplicate-interval check) were each caught by the new tests.

**Limits.** It has been run on the fixture and the cases in its tests, not on
a named vendor's real export yet. A 15-minute and an hourly export of the same
day loaded together would both be counted. The camera is still not built. The
scores above stand until a later re-audit checks this fix.
