---
title: "Quoting a machine shop lead time from shop load: closed days and work already done"
seo_title: "Machine shop lead time over the holidays: weeks ARO from shop load"
date: 2026-11-30
tags: [for-customers, jobshop-quote, machine-shop-guides, cnc, quoting, lead-time]
description: "A lead time from shop load goes wrong two ways: holidays it does not skip and finished operations it still counts. Both worked on made-up orders."
---

"3 weeks ARO" is the promise a job shop makes most often, and in December it is the one most often
broken. The arithmetic behind it is usually working days divided by five: 9 working days of machine
time, finishing and shipping is "2 weeks". That holds in March. In late December it doesn't,
because two or three of those weekdays are days the floor is dark.

## One order, counted both ways

Here is a made-up order, run through the same scheduler
[Job Shop Quote](https://marisstella.app/jobshop/machine-shop-lead-time) uses (the numbers are
checked by a unit test in the app, `src/shared/shop-load.test.ts`):

- The quote is asked for on **Monday 21 December 2026**.
- The one mill that runs it works 8 hours a day and already has **3 days** of open jobs.
- The new part is 40 pieces at 12 minutes each: **8 hours**, one more mill day.
- The estimator adds **5 working days** for anodizing and shipping.

Counting every weekday as a working day, the mill clears its backlog Wednesday the 23rd, runs the
part Thursday the 24th, and the order ships about **Thursday 31 December**: 9 working days, "2
weeks ARO".

Now say the shop is closed on Christmas Eve, Christmas Day and New Year's Day (Friday 1 January
2027 is the federal holiday). The same 9 working days land differently:

| | Every weekday works | Closed 24 Dec, 25 Dec, 1 Jan |
|---|---|---|
| Mill clears the backlog | Wed 23 Dec | Wed 23 Dec |
| New part's machine work done | Thu 24 Dec | Mon 28 Dec |
| Ships, after 5 more working days | Thu 31 Dec | Tue 5 Jan |
| Working days | 9 | 9 |
| Calendar weeks from the first day | 2 | 3 |

The working days did not change; the calendar did. The customer reads "2 weeks" against the
calendar, so a promise counted in working days is three business days late before the first chip.

## Why "weeks" should be calendar weeks

Working days over five and calendar weeks give the same answer whenever nothing is closed: 5
working days from a Monday end that Friday, from a Wednesday the next Tuesday, and both are inside
seven calendar days. (The app checks this for every length from 1 to 40 working days from three
different start days.) They only differ when a holiday sits inside the span, which is exactly when
the customer needs the honest number. So the lead time is counted as calendar weeks from the first
working day to the ship day, rounded up.

## What the app does now

The [Shop load page](https://marisstella.app/jobshop/machine-shop-lead-time) has a list of the days
the shop is closed. An admin types a day and what it is ("Day after Thanksgiving", "Shutdown"),
or adds a year's federal holidays (the 11 legal public holidays of 5 U.S.C. § 6103(a), on the days
they are observed when they fall on a weekend) and then deletes the ones the shop works and adds
the ones it closes that are not federal holidays. The list is a starting point, not a rule.

From then on:

- every open job's finish day and every machine's "booked until" day skip the closed days;
- each quantity break's lead time on a draft quote does too;
- the whole-order lead time names the closed days it skipped, so the estimator sees why December
  reads a week longer, and one click puts that "N weeks ARO" on the quote and its PDF.

## The other half: work already done

Closed days make a backlog look shorter than it is. The opposite error is just as common: a job
whose milling is finished still sits on the mill in the plan until the whole order ships, so the
mill looks booked and every new quote is promised behind work that is already in the done rack.

Another made-up case, also from the unit tests in `src/shared/shop-load.test.ts`:

- One open job, 100 brackets: Op 10 on the mill (60 minutes setup plus 4.2 minutes a part, so 8
  hours on an 8-hour mill), then Op 20 on a lathe that runs two shifts (100 × 4.8 minutes, 8 hours,
  half of a 16-hour lathe day).
- A new quote for 100 pieces of a mill-only part (another 8 hours of mill time).

| | Nothing recorded | Op 10 signed off |
|---|---|---|
| Open job's hours left | 16 h | 8 h (the lathe only) |
| Open job's machine work done | day 2 | day 1 |
| Mill time booked by the open job | 8 h | none |
| New quote's machine work done | day 2 | day 1 |

So the won quote's Job card now records, per part, how far the traveler has got: "None yet",
"Through Op 10", up to "All". Shop load plans only the operations left. A job with every operation
done leaves the machines but stays on the list until it is marked shipped, and each lead time on a
new quote moves up with it. Counting is by whole operation: one that is half run still counts in
full until it is signed off, so the plan stays an upper bound rather than a guess.

## What it still does not know

Parts finished part-way through an operation, half days and second shifts beyond the hours a day
typed per machine. Finishing, outside services and shipping count only as the days the estimator
types.

The free Early access plan includes the shop load and lead times:
[start a shop](https://jobshop-quote.marisstella.app/sign-up?from=post/lead-time-holidays).

*This is an estimate to plan with, not a schedule or a guarantee of a ship date; the shop sets its
own hours, closed days and promises.*
