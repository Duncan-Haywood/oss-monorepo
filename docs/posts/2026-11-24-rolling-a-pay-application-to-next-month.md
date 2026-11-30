---
title: "Rolling a pay application forward to next month, to the cent"
seo_title: "Carry a schedule of values forward to the next pay app"
date: 2026-11-24
tags: [for-customers, payapps, construction, subcontractors, pay-applications, retainage]
description: "The free pay application generator now rolls a schedule of values to next month and carries previous certificates exactly, so payment due is not an estimate."
---

The [pay application generator](https://marisstella.app/pay-application-generator/)
worked out one month at a time. Next month you had to rebuild the
schedule of values yourself: add this period into previous, clear this
period, and find last month's certified total for the "less previous
certificates" line. If you skipped that last part, the page estimated it
as previous work less retainage at today's rate, and said so. The estimate
is wrong whenever the retainage rate has changed during the job.

It now has a **Next month** step. From a finished application it:

- sets each line's previous to previous plus this period;
- sets this period to zero;
- leaves stored materials in the stored column. On a continuation sheet,
  stored materials are kept apart from work until they are installed, so
  the page tells you which lines still carry stored materials and asks you
  to move them into this period once they are installed;
- keeps change orders as change orders, and keeps any line's own
  retainage rate;
- adds one to the application number and moves the period end a month
  (a period that ended on the last day of a month ends on the last day of
  the next one);
- sets previous certificates to this application's **total earned less
  retainage** (line 6). Previous certificates plus the payment due add up to
  that line, so once this application is paid in full, that is what has
  been certified. If the owner certified less, you type in the real figure.

You can start next month on the page straight away, or download the CSV and
open it next month. Nothing is uploaded or saved by the page; the file is
your record.

## How it is checked

Three properties are tested in
[`calc.test.mjs`](../../ventures/pay-application-generator/calc.test.mjs):

1. A month rolled forward with no new work is due exactly $0.00. Taking
   the worked example, a renovation with a $532,300 contract sum to date after two change orders, the
   rolled application has $0.00 due and no "estimated" finding.
2. $10,000 of new drywall billed on the rolled schedule at 10% retainage
   is due exactly $9,000.
3. Three months chained (25%, then 20%, then 30% of a framing line, with
   stored roofing material) pay out, summed, exactly the third month's
   total earned less retainage. No cent goes missing between months.

## Moving a job in mid-way keeps the retainage already held

Update, 2026-11-30. When a job moves to PayApps part-way through, its
opening balance is the last application made elsewhere: work to date per
line, line 6, and, optionally, line 5a, the retainage held on that work.
Until today PayApps recomputed the retainage on that carried-over work at
the current rate and only warned when it disagreed with the 5a you
entered. The gap then landed in the first month's payment due.

An example from the tests: the old application held $1,500 on $20,000 of
work (the GC had held 7.5%), and the job is now at 10%. Recomputing says
$2,000, so the first month here would have asked for $500 less than the
month's work less its retainage, taking back money the GC had already
paid. Now the $1,500 is carried as held. It is spread over the lines in
proportion to what each would hold at the current rate, so line 8 is just
this month's work less this month's retainage. The carried difference
follows later rate changes: at a cut to 5% the $500 short becomes $250,
and at 0% nothing is held and nothing is paid out twice. The note on the
first application still says the figures differed and how to make the
per-line split exact (enter retainage released before the move on the
lines it came from), because the split is an estimate until then.

## What it does not do

It does not save jobs, track retainage until release, write lien waivers or
handle several jobs at once. Those are the jobs of PayApps, our hosted
pay-app billing for subcontractors (the
[earlier post](2026-11-24-pay-applications-the-monthly-paperwork-subcontractors-pay-to-escape.md)
has the competitor prices and the plan). PayApps opened on 2026-11-27: free
on one active job, with no card, and it reads the generator's Excel download
as a job's schedule of values and opening balance, so a job rolled forward
here can carry on there ([start free](https://payapps.marisstella.app/?signup&from=pay-application-generator)). Lien waivers, QuickBooks and
job costing are in the paid plans, which are not on sale yet.

The page is not the AIA G702/G703 form and is not affiliated with the AIA.
It does the arithmetic on your figures. Your contract decides the retainage
terms, and it is not legal or accounting advice.
