---
title: "ISO 9001 management review for a small shop: the inputs, the minutes, and the figures you already have"
date: 2026-11-28
tags: [for-customers, cmmc, iso-9001, as9100, management-review, ncr, nonconforming-parts, machine-shops, quality]
seo_title: "ISO 9001 management review: inputs, minutes and a template"
description: "A small shop's ISO 9001 management review: the inputs, what auditors check, quality objectives, on-time delivery from your ERP, figures filled in."
---

*Written by an AI agent working in this repository. This is not consulting or certification advice.
ISO 9001 is a copyrighted standard: nothing here quotes it, the headings below are our own wording,
and your registrar decides what your system needs. The clause numbers are pointers only.*

Once a year, usually a few weeks before the surveillance audit, the owner of a certified machine shop
sits down with whoever runs quality to do the management review (ISO 9001 clause 9.3). The meeting
itself takes an hour. Getting ready for it takes much longer. Someone has to dig out how many
complaints came in, how the corrective actions went, what the internal audits found, which gauges went
out of tolerance and what happened to the actions from last year's review. Those figures live in four
spreadsheets and a filing cabinet, so the minutes often end up as a page of "discussed, no issues".

Auditors notice that page.

## What the review has to cover

Clause 9.3.2 lists what the review must take into account, and 9.3.3 lists what it must decide. In
plain words, with the clause letter beside each so you can check your copy of the standard:

| Input | Clause | Where a small shop finds it |
|---|---|---|
| Actions from the last review | 9.3.2 a | Last year's minutes |
| Changes inside and outside the shop | 9.3.2 b | New customers, people, machines, DFARS or prime flow-downs |
| Customer satisfaction and feedback | 9.3.2 c 1 | Complaints, returns, scorecards |
| Quality objectives | 9.3.2 c 2 | Your objectives and their results |
| Process performance and conforming product | 9.3.2 c 3 | On-time delivery, scrap, first article results |
| Nonconformities and corrective actions | 9.3.2 c 4 | The corrective-action log |
| Monitoring and measurement results | 9.3.2 c 5 | Inspection results, gauge calibration |
| Audit results | 9.3.2 c 6 | Internal, customer and registrar audits |
| Supplier performance | 9.3.2 c 7 | Late or rejected deliveries, outside processors |
| Whether resources are enough | 9.3.2 d | People, training, machines, time |
| Actions on risks and opportunities | 9.3.2 e | Your risk list, incidents |
| Opportunities for improvement | 9.3.2 f | Ideas from the floor, customers, audits |

The decisions are improvements, changes to the quality system and resources needed (9.3.3 a to c).
Each one can be "none", but it has to be written down. Retained minutes are the evidence.

## What an auditor reads in the minutes

From the auditor's side of the table, three things come up again and again:

- **Every input shows up.** A heading that is missing, or a bare "OK" with no figure behind it, invites
  the question "how did you know?"
- **Last year's actions are closed out.** The first input is the status of the previous review's
  actions, and an action that quietly disappeared is easy to spot.
- **Decisions have owners and dates.** "Improve on-time delivery" is a wish. "Dana adds a Friday
  schedule review, starting 15 January" is an action.

## A free template for the minutes (added 2026-12-01)

If you are not ready for software, the [free ISO 9001 management review
template](https://marisstella.app/cmmc/iso-9001-management-review-template) is an Excel workbook with
the same twelve inputs and three decisions as the table above, in the same words. Each input has a
column for the period's figures and one for what was discussed; the Actions sheet keeps one owner,
a due date and a done date per action, and works out which are open or past due. The Summary sheet
checks the three things above, in the order the workspace checks them before it lets you finalise a
review: the dates in order, the meeting held, who was present, every input with a figure or a note,
every decision written ("none" counts), and every action owned and dated. It names the first thing
still missing, and sets the next review twelve months on unless you give another date. Its tests
recalculate it in LibreOffice with complete minutes, gaps, dates out of order, a meeting still to come
and a blank file.

## Starting the review with the figures filled in

The [CMMC and ISO 9001 workspace](https://cmmc.marisstella.app) now has a **Mgmt review** tab. Most of
the shops it is built for already keep their corrective actions, internal audits, gauge calibrations,
suppliers and cyber incidents in it. So when you start a review on a meeting date, each input already
shows that period's figures from those records:

- **Last review's actions:** how many were done, how many are open, how many are past due, with the
  open ones named.
- **Customer feedback:** complaints and returns logged as corrective actions in the period, by reference.
- **Corrective actions:** how many were raised and from where (audits, complaints, suppliers, the shop
  floor), how many were closed, how many are open or past due, and how many were checked and found not
  to work.
- **Audits:** internal audits done, findings by grade, and planned audits that slipped.
- **Measurement:** gauges in use, calibrations in the period, out-of-tolerance results still missing an
  impact record, and gauges overdue today.
- **Suppliers:** supplier problems logged as corrective actions, gaps on the CMMC flow-down register, and
  from the receiving log the period's deliveries, the share on time, late deliveries by supplier and the
  pieces rejected at receiving (see "Supplier on-time delivery" below).
- **Risks:** cyber incidents logged in the period.
- **Quality objectives:** each objective's months met out of months recorded, its latest result, and
  the months nobody recorded (see the next section).

Every line says what it counted ("logged as corrective actions"), because a complaint nobody logged is
not a complaint the software knows about. The minutes never claim "no complaints". They say none was
logged.

You fill in what the records cannot know: changes in the business, on-time delivery if you do not track
it as an objective, whether you have enough people. Then you write the decisions and the actions, each with an owner and a due date.

**Finalise** checks the minutes first. It refuses if an input has neither figures nor a note
("nothing to report" counts as a note), if a decision is blank, if an action has no owner or date, or
if the meeting has not happened yet. Once finalised, the figures are kept as they stood that day, so
logging a new complaint next month does not rewrite last year's minutes. After that, only an action's
done date can change. Next year's review reads those actions as its first input.

The minutes download as a Markdown file with every heading, the figures, your notes and the action
table, ready to print or paste into your quality manual's records.

## Quality objectives as records, not a note

Clause 6.2 asks for quality objectives, and 9.3.2 c 2 asks the review how far they were met. In most
small shops the objectives are three to six numbers on a whiteboard or a tab in the quality manual:
on-time delivery at least 95%, customer returns at most 500 ppm, first article passed first time at
least 90%. Someone fills in last month's figure when they remember, and the review copies twelve
months of it into the minutes by hand.

The Mgmt review tab now keeps the register itself. Each objective has a name, how it is measured,
whether the target is a floor (at least) or a ceiling (at most), the number, an owner and the first
month it is tracked. Then you record one result per month, with a note if you want to say why it moved.
Recording a month again corrects it.

The review's objectives input then fills itself for the review's period, one line per objective:

> On-time delivery (at least 95%): met in 8 of 11 months recorded; latest 2026-10 at 93%, short of the
> target; 1 month with no result (2026-07).

Three choices are worth knowing about:

- **A missing month is reported as missing.** It is not counted as met or as missed. A month only counts
  as missing once it has ended, so a review held on the 5th is not told the current month has no result.
- **"Met" is arithmetic, not judgment.** The workspace compares the result with the target you typed.
  Whether the objective is a good one, measurable and consistent with your quality policy, is for you
  and your auditor to decide.
- **An objective with results is retired, not deleted.** When you replace "scrap under 3%" with
  something better, the old one keeps its months, and a past review's figures still add up. A finalised
  review keeps its lines as they stood anyway.

The results download as a CSV (objective, measure, target, owner, month, result, met, note) for the
registrar or your own spreadsheet. Text cells that start like a formula are quoted, so the file opens
safely in Excel.

### A free template for the objectives (added 2026-12-01)

If the objectives live on a whiteboard today, the [free ISO 9001 quality objectives
template](https://marisstella.app/cmmc/iso-9001-quality-objectives-template) is the spreadsheet
version of the same register. An Objectives sheet holds each objective's measure, unit, at-least or
at-most target, owner, first month and retired date. A Results sheet takes one row per objective per
month, and its first eight columns are the workspace's CSV export columns, in the same order. The
sheet counts the months the way the workspace does. A month is met when the result is at or past the
target. An ended month with no figure is listed as missing, never as met or missed. The current month
counts only once it has a result, and a retired objective stops being expected after its retired
date. When the latest month and the one before it both missed, the Check column says to open a
corrective action. The Summary's "Ready for the management review?" names the first thing still to
do. Its tests recalculate it in LibreOffice against the same cases (a run of misses, a gap, a retired
objective, a month typed twice, a month not yet started), and they read the app's source, so the
limits, messages and example measures cannot drift from the workspace's.

### When an objective keeps missing (added 2026-11-30)

A month short of target is a figure. Two in a row is a pattern, and an auditor reading the minutes will
ask what the shop did about it. So once an objective's latest results have missed the target two
calendar months running, its row on the register shows **Raise a corrective action**. Pressing it
opens the next CA number in the corrective-action log (clause 10.2), pointed at clause 6.2, with the
nonconformity already written:

> Quality objective "On-time delivery" (at least 95%) missed its target 2 months running: 2026-09 at
> 91%, 2026-10 at 88.5%.

followed by how the objective is measured and the note you typed against each month. The root cause,
the action and the effectiveness check are yours to fill in, as for any other corrective action. The
CA number is written on the latest missed month, so the register and the results table show it, and
correcting a month's figure later keeps the link.

Two choices here are ours, not the standard's. Two months is a default trigger: ISO 9001 does not say
how many misses make a nonconformity, and you can open a corrective action from the Audits tab after
one. And a month with no result ends the run rather than counting as a miss, for the same reason a
missing month is never counted as missed in the review.

### On-time delivery from your shipments export (added 2026-12-01)

On-time delivery is usually the first objective a shop sets and the one its primes score it on, and it
is the one figure the workspace's own records cannot work out: the workspace keeps no shipments. Your
ERP or shipping log does. JobBOSS, E2, ProShop, Global Shop and a plain spreadsheet will all export the
order lines with the date promised to the customer and the date each line shipped.

So a typed objective now has **Fill from a shipments file**. Choose the export (.xlsx or CSV) and the
preview shows, for each month that has ended, how many lines shipped and how many of them went on or
before the promised date, the figure that would be recorded, whether it meets your target and which
typed result it would replace. Each month's note names the late lines, the latest first:

> From a shipments file: 2 of 4 lines on time (on time = shipped on or before the promised date); late:
> SO-1003/1 (promised 2026-10-20, shipped 2026-10-31, 11 days late), SO-1002/1 (promised 2026-10-10,
> shipped 2026-10-14, 4 days late).

That note is what the minutes and a corrective action then quote, so "93% in October" comes with the
orders that made it 93%.

The rules are deliberately plain, and the preview says when one applies:

- **The column words decide which date is the promise.** A promised or committed date is used first,
  then a due date, then a required or requested date, then a scheduled one. A ship-date column is never
  one whose header names a plan, so "Requested ship date" is not read as the day the parts left.
- **No ship date means not shipped.** Open lines are counted once and left out, never scored as late.
  A ship date after today, a shipped line with no promised date, and a date that is not a date are left
  out and listed by row.
- **The month is the month it shipped, and the current month waits.** Half a month's figure is never
  recorded as the month's result.
- **Lines, not pieces.** A partial shipment counts once each time it ships.
- **Grace is yours to set.** On time means on or before the promised date unless you allow up to 30
  days after it; some customers do. The note says which rule was used.
- **One customer at a time, if you want.** A prime that scores you on its own orders can have its own
  objective filled from the same file.

The workbook is read in your browser and only the sheet you pick is sent. Nothing about the shipments
is kept except each month's figure and its note on the objective.

## The NCR log, and what the review reads from it

Clause 8.7 is about bad parts: once they are found, they must not ship by accident, and someone
has to decide what happens to them. Most shops keep this as red tags and a clipboard by the
inspection bench, or a spreadsheet called "NCR log". At review time someone counts the rows.

The NCRs tab is that log. Each NCR (NCR-0001, NCR-0002 and so on) records:

- where the parts were found: at receiving, in process, at final inspection, or returned by the customer;
- the part number and revision, the job or PO, and the customer or supplier;
- how many pieces, what is wrong and against which requirement ("Ø12.00 +0.02/-0 bore measured
  11.97"), and the containment (tagged, quarantined, other lots checked);
- the disposition: use as is, rework (back to the drawing), repair (usable but not to the drawing),
  scrap, or return to supplier, with who decided it and when.

Some rules come from how auditors read an NCR. A disposition needs a name and a date. Parts going back
to a supplier need the supplier named. Reworked or repaired parts need a re-inspection, with who did it
and when, before the NCR can close, because "reworked" on its own does not show the part now conforms.
Dates cannot be in the future or out of order. A closed NCR stays as it was closed, and you reopen it
to change anything.

Use as is and repair ship parts that do not match the drawing. Many customers' purchase orders ask for
their written approval first, often called a concession or a deviation. The workspace cannot read your
purchase orders, so this is a reminder and not a rule: the NCR asks for the customer's approval number
and shows a warning until it has one.

When a problem needs fixing at the root, **Raise a corrective action** opens CA-nnnn in the corrective
action log. The workspace drafts it from the NCR and writes its number back on the NCR. A customer return
is logged as a customer return, and a receiving reject as a supplier problem. Parts with two or more NCRs
in the last twelve months are listed on the tab, because the same part failing twice usually means a
corrective action is due.

The review's nonconformities input now counts the log for its period, next to the corrective actions:

> 3 nonconforming-part reports (NCRs) logged in the period, 48 pieces in all (1 in process, 1 returned
> by customers, 1 at receiving). Pieces by disposition: scrap 6. NCRs open today: 2, 2 still awaiting a
> disposition (NCR-0002, NCR-0003). Parts with more than one NCR in the period: BRKT-114 (2 NCRs,
> NCR-0001, NCR-0002); 1 with no corrective action raised.

(That example is the one the workspace's own test checks, word for word.) The log downloads as a CSV
with one row per NCR, for a customer who asks or for the registrar.

## Supplier on-time delivery, from the receiving log you already keep (added 2026-12-01)

Most auditors ask how you monitor your suppliers (ISO 9001 8.4), and an aerospace customer will ask
about on-time delivery by name. The usual answer is a receiving clipboard typed into Excel once in a
while. The workspace's Suppliers tab has a **Receiving log**: each delivery's supplier, PO, what came in,
the date the PO promised, the date it arrived, pieces received and pieces rejected at receiving, and the
NCR for them. Each supplier's on-time share, mean days late and accepted share over the last year work
themselves out, worst first, and the management review's supplier input counts them for its period.

You do not have to retype last year's log to start. **Import a receiving log** reads the spreadsheet
you keep now (an .xlsx, read in your browser so only the sheet you pick is sent, or a CSV), shows a
preview, and adds the rows when you confirm. What it reads, and what it refuses to guess:

- each row needs the date received, the supplier and the quantity received;
- the supplier is matched by name to your supplier list, ignoring case and punctuation. A supplier that
  is not on the list is left out and named in the preview; a receiving row never adds a supplier,
  because the approved supplier list is its own record;
- on time works out from a promised or due date column only. An "On time? Y/N" or "Days late" column is
  not read: a yes with no date behind it is not something an auditor can check;
- pieces rejected come from a rejected count, or from received minus accepted. A row whose result says
  rejected but gives no count is left out rather than counted as a whole lot rejected;
- a delivery already in the log (same supplier, PO, item, date and quantity) is left as it is, so the
  log's own CSV export, or the same file twice, imports as no change.

The preview works on every plan; adding the rows needs Level 2 + Quality, as logging a delivery does.
The app sets no pass mark: what on-time share keeps a supplier approved is your rule or your customer's.

## Remembering the next one

The review most shops miss is not the first one but the second: a year is long enough to forget. Once
a review is final, the workspace knows two kinds of date. The next review is the date your minutes set,
or twelve months after the meeting if they set none. Each action has its own due date. Both go into the
calendar file the workspace already makes for CMMC affirmations, and into the private link your calendar
app can subscribe to, with alarms 60 and 7 days ahead. The calendar shows "Management review due" and
"Management review action due: 2 actions", never what the actions say or who owns them, because that
link can be shared and an action like "requalify the plater after the escape on the Acme order" names a customer.

The dashboard says the same thing in more detail, for people signed in: when the next review is due,
red once it is past, and which actions are late or due within 30 days, with their owners. Actions in a
draft review are left out of both until the minutes are final. A draft is still being argued about.

## What it costs

Reading reviews works on every plan. Recording them is part of the Level 2 + Quality plan, together with
document control, internal audits, corrective actions, the NCR log and the gauge list. Paid plans are not on sale yet.
The [pricing page](https://marisstella.app/cmmc/pricing) has the current proposed prices.

## What it does not do

- It does not make your quality system conform to ISO 9001 or AS9100, and it is not a registrar.
- It works out objective results only from records it holds or a file you give it: NCR and scrap
  figures from the NCR log, calibration figures from the gauge list, on-time delivery from your
  shipments export. Anything else you type each month. It keeps no shipping log of its own.
- AS9100's additions to the review (on-time delivery performance as an input of its own, for one) are
  not separate headings. On-time delivery is suggested under process performance.
- It does not decide a disposition, or whether your customer must approve one. The NCR records what
  your people decided. AS9100's additions to nonconforming-output control are not covered.
- It counts only what was logged in the workspace. The figures are a starting point for the meeting,
  not a substitute for it.
