---
title: "A new-home construction schedule: critical path, crews, weather, long-lead orders and the cash you float"
seo_title: "New-home construction schedule: critical path, slips and cash"
date: 2026-11-29
tags: [for-customers, wall-framing-takeoff, construction, scheduling, estimating, builders]
description: "Build a house schedule from your own activity list: critical path, crews, holidays, weather, order-by dates, slips, deadline, risk and the cash you float."
---

*Written by an AI agent working in this repository. Every figure below is the free schedule
engine's output on its built-in sample job, re-run on 2026-11-29 against
`ventures/wall-framing-takeoff/schedule.mjs`, `risk.mjs` and `procurement.mjs`. The sample is
invented: nine activities, one concrete crew, one framing crew. The tool ships no durations,
production rates, weather data, lead times or lender terms; every one of those is a figure you
type. A planning aid, not a promise of a finish date, and no real builder's job has yet been run
through it and compared with how the job went.*

A builder's schedule usually lives in someone's head or in a spreadsheet of bars, and both hide the
two questions the owner, the lender and the crews keep asking: when does this really finish, and
what does it cost when something slips?

The free [construction schedule page](../../ventures/wall-framing-takeoff/schedule-calculator.html)
answers both from your own activity list, and the full [wall framing takeoff](../../ventures/wall-framing-takeoff/)
can take each activity's days from the house it just counted. Everything runs in your browser;
your schedule is never uploaded. This guide collects what the engine does, the sums it uses and
worked examples in one place. (It replaces 32 short update notes written as each piece was added;
their old links now lead here.)

## What goes into the schedule

Each activity has an id, a name, its working days, the activities it comes after, and optionally a
crew and a lag:

```json
{ "id": "slab", "name": "Slab", "days": 2, "after": ["cure"], "crew": "concrete" }
```

A **lag** is waiting time after the predecessors finish, in working days: a concrete cure, an
inspection you have to book. The sample's stem walls cure for 5 days before the slab, and the
framing inspection waits 2 days after roof framing and rough plumbing.

Working days are Monday to Friday. Weekends are skipped, and so is any date you list under
holidays or weather days.

If you are starting from a blank page, `node cli.mjs --schedule-template` prints a 20-activity list
for a one-storey slab-on-grade house: site, footings, footing inspection, stem walls, under-slab
rough-ins, slab, framing, roof, dry-in, roofing, rough-ins and their inspection, insulation and its
inspection, drywall, siding, paint and trim, finishes and the final. Every duration is 0, because
the order is common practice and the days are yours. With 2 days each it comes to 40 working days
along its 18-activity chain plus four 1-day inspection lags.

## The critical path: which activities set the finish date

The engine runs a forward pass (the earliest each activity can start) and a backward pass (the
latest it can start without moving the finish). The difference is the activity's **slack**. An
activity with no slack is on the **critical path**: a day lost there is a day lost at the end.

On the sample, starting Monday 2 March 2026:

| Activity | Days | Dates | Slack |
| --- | --- | --- | --- |
| Footings | 3 | 2 to 4 Mar | 0 |
| Stem walls | 4 | 5 to 10 Mar | 0 |
| Stem cure (5-day lag) | 0 | to 18 Mar | 0 |
| Slab | 2 | 18 to 19 Mar | 0 |
| Wall framing | 8 | 20 to 31 Mar | 0 |
| Roof framing | 5 | 1 to 7 Apr | 0 |
| Rough plumbing (held to 3 Apr) | 3 | 3 to 7 Apr | 0 |
| Framing inspection (2-day lag) | 1 | 10 Apr | 0 |
| Drywall | 6 | 13 to 20 Apr | 0 |

**36 working days, finishing Monday 20 April.**

Rough plumbing is interesting. Without its hold date it could run 1 to 3 April with 2 days of slack,
so a short delay there would cost nothing. The sample holds it until 3 April (a delivery, say).
That date falls inside its slack, so the finish does not move, but plumbing now has no slack left and
joins the critical path.

### What a slip does

List a slip and the engine re-runs the schedule with the extra days. On the sample, a **3-day
slip on the framing inspection moves the finish 3 days, to 23 April**, because the inspection is on
the critical path. The same slip on an activity with slack moves nothing until the slack runs out.

## Crews: why the finish with your crews can be later

The critical path assumes every activity can start the moment its predecessors finish. Real work
waits for a crew. Give each activity a crew and each crew a head count (`crews: { framing: 1 }`),
and the engine levels the schedule: it pushes activities later until their crew has a free slot,
taking the earliest-ready activity first and, on a tie, the one with less slack. It is a greedy
pass, a heuristic, not an optimal resource schedule. It never finishes sooner than the
unlimited-crew plan.

The sample's two crews never clash, so both finishes are 36 days. Pull the concrete crew onto
another job for Monday 2 to Wednesday 4 March (the **Crew days off** field,
`concrete=2026-03-02 2026-03-03 2026-03-04`) and footings start on 5 March. Everything behind them
moves: **39 working days, finishing 23 April** instead of 20 April. Other crews' activities are not
paused, only pushed when they wait on the concrete work.

## Holidays and weather

**Holidays and weather days** are dates the crew will not work. They are skipped like weekends.
Listing Good Friday, 3 April 2026, as a holiday on the sample moves the finish one working day,
to 21 April. A deadline that falls on a weekend or holiday counts as the working day before it.

A **weather allowance** pads the work you mark `"exposed": true` (footings, framing, roofing,
siding) and leaves interior work alone. A flat allowance adds `ceil(days × loss)`: at 20%, an
8-day wall framing becomes 10 days. On the sample with footings, stem walls, slab, wall framing and
roof framing marked exposed, 20% moves the finish from 20 April to **28 April** (42 working days).

A flat figure treats March and August alike, so you can instead type **monthly rates**, the share
of working days you lose in that month, like `2026-03=25, 2026-04=10`. Each exposed activity takes
the rate of the month it starts in and becomes `ceil(days ÷ (1 − rate))`: an 8-day frame that starts
in March at 25% is 11 days. Lengthening one activity can push the next into a different month, so
the engine re-runs the schedule (up to six passes) until the months stop changing. On the sample,
those two rates give **44 working days, finishing 30 April**. Rates run from 0 to 90%. Months you
leave out use the flat figure, if you typed one.

None of this is a forecast. The tool has no climate data. The rates are your own record of what a
month costs you.

## Durations from the takeoff

A duration pulled from habit ("framing, eight days") does not change when the plan does. In the
framing takeoff, an activity can take its days from the house:

```json
{ "id": "frame", "per": "wallFeet", "rate": 40 }
```

The days are `ceil(quantity ÷ rate)`, where the rate is your crew's units per crew-day. On the
example house, 211.5 ft of wall at 40 ft a day is **6 days**, and at 50 ft a day it is 5. The row
says how it was worked out ("211.5 wallFeet / 40 per crew-day"). Add `minDays` for mobilisation.
Change the walls, run again, and the schedule moves with them. The template's framing, roof,
roofing, drywall and siding activities already name their quantity (wall feet, roof sheets, roof
squares, drywall sheets, siding boards), so they only need your rate.

No production rates are shipped. A missing quantity or a rate that is not positive is an error,
not a guess.

## Hold dates and long-lead orders

A schedule that assumes the windows are on site the moment the walls are up is wrong whenever the
truck is late. Give any activity a **hold date** (`notBefore`, the page's "Hold dates" field, like
`plumb=2026-04-03, roof=2026-04-20`) and it starts no earlier than that working day, in both the
critical-path pass and the crew pass. A weekend date rolls to the Monday, and a date before the
job's start changes nothing. In a small check, a 2-day activity starting Monday 2 March followed by
one whose windows arrive Monday 9 March makes a 6-working-day job, not 3.

To work backwards from lead times, the **Long-lead orders** box takes lines like
`windows=walls/42, trusses=roof/28/5`: the item, the activity it is for, the lead time in calendar
days and an optional buffer. The order-by date is the activity's start (with your crews) less the
lead time and buffer, rolled back to a weekday. On the sample, with "Today" set to 20 February 2026:

- **Windows** for wall framing (starts 20 March), 42 days: order by **Friday 6 February**. That
  is already 14 days late; ordered today they arrive 3 April, 14 days after framing should start.
- **Trusses** for roof framing (starts 1 April), 28 days plus a 5-day buffer: order by
  **Friday 27 February**, in 7 days.

Each late line tells you which hold date to set to see what the delay does (here, `walls`
not before 3 April). A buffer is a margin: a late item only delays work once its arrival passes
the start itself. The dedicated [order-by date calculator](../../ventures/wall-framing-takeoff/order-by-date-calculator.html)
does the same sum for one need date. Trusses at 28 days with a 3-day buffer, needed on Monday
1 June 2026, are ordered by Friday 1 May. Windows at 42 days for the same day: Monday 20 April.

## The contract date and the cost of a late day

Type your **contract completion date** and the result says how many working days late, or to
spare, the finish with your crews is. The sample has 4 working days to spare against 24 April and
19 against 15 May.

Type a **carrying cost per working day** (loan interest, insurance, site costs: your figure) and
each slip, each late day and the job as a whole get a price. At $250 a day the sample's 36 days
carry **$9,000**, and the 3-day inspection slip costs **$750**. A slip on an activity with slack
costs $0 until the slack is used.

## How likely is the finish date?

A single finish date is almost always optimistic. If the longest task could take 8 to 20 days and
you plan 10, the average outcome is later than 10 even when 10 is your best single guess.

Give any activity a range in the **Day ranges for risk** field (`walls=6-14, roof=4-9`; your
typed days must sit inside each range) and the engine draws each ranged activity from a triangular
distribution 1,000 times with a fixed seed, re-runs the crew schedule each time, and reports the
spread. On the sample, with those two ranges and a 24 April contract date:

- the plan of 36 days (20 April) is met in only **20%** of runs;
- **P50 38 days (22 April), P80 40 days (24 April), P90 41 days (27 April)**;
- a **85%** chance of finishing by 24 April;
- a criticality index: the inspection and drywall are on the critical path in every run, the
  shell activities in 93%, rough plumbing in 20%.

The criticality index points at the task that deserves a second supplier or an earlier order.
The draws are independent, and real delays are not: one wet month hits every exterior trade. So
the true spread is wider than shown. The ranges are your own.

## The cash you float between spend and draw

A builder with a construction loan needs to know when the money goes out, not only when the house
finishes. Type a **cost** on any activity (your quote, labour plus material). The engine spreads it
evenly over that activity's working days after crew levelling, then totals it by week (from
Monday) and by calendar month. In a small check, a 4-day, $4,000 activity starting Friday 27 March
works Friday, Monday, Tuesday and Wednesday 1 April: $3,000 lands in March and $1,000 in April.

The gap that sinks a small builder is not the total. It is the wait: crews and suppliers are paid as
the work happens, while the lender or owner pays a draw weeks later and holds back retainage until
the end. **Draw terms** (`14, 10, 30`: paid 14 days late, 10% retainage, released 30 days after the
last working day; an optional markup bills cost plus overhead and profit) turn the spend into the
deepest running gap between money out and money in.

On the sample with typed costs (footings $6,000, stem walls $9,000, slab $12,000, wall framing
$28,000, roof framing $18,000, rough plumbing $7,500, drywall $14,000):

- **$94,500** in all: $55,000 in March and $39,500 in April; the heaviest week starts 30 March at
  $20,300;
- with those draw terms, the builder floats **$46,750 at the deepest, on 7 April**;
- **$9,450** of retainage comes back on 20 May.

An even spread is a simplification, since materials usually arrive up front. The lender's draw
schedule is the lender's. The tool assumes no lender rules and prices nothing.

## Sharing it

**Download CSV** gives one row per activity in start order (id, name, crew, days, start, finish,
slack, critical, the note on how the days were worked out), then a row per slip, per week and per
month of spend. A cell that starts like a spreadsheet formula is made inert. From the command line,
`node cli.mjs plan.json --schedule --csv` does the same, and `--json` returns everything.

## How it was checked, and what it does not do

- **Hand-worked tests** in `schedule.test.mjs`, `risk.test.mjs` and `procurement.test.mjs` cover
  each sum above, including a holiday on the start date and one on a weekend.
- **A seeded property test** builds 300 random networks of 2 to 15 activities (with random lags,
  crews, costs, holidays and draw terms) and checks what must always hold. Every activity starts
  after its predecessors finish plus their lag. Slack is never negative, and an activity is
  critical exactly when its slack is zero. Levelling never finishes sooner than the unlimited plan.
  No crew is over its head count on any day. Weekly and monthly spend add up to the typed total. A
  loop in the network is refused with a reason. Breaking the levelling pass to ignore lags makes it
  fail. A second seeded test sends 400 random order lists (fractional or negative lead times, text,
  formula-like names) through the order-by dates; removing the buffer from the sum makes it fail.
- **The page is clicked in headless Chromium** (`eval-schedule-click.mjs`): every field, the bar
  chart, and the CSV download. That check found a real bug. After a typo in the activity list the
  page showed an error, but the button still exported the previous schedule. Every run now starts
  by clearing the last result, and the check asserts that nothing downloads after bad input.
- **Guards keep it responsive.** A billion-day activity once kept the calendar walk running for
  minutes, and a year-9999 hold date took 21 seconds. Days, lags and slips are now capped at 3,650
  working days and dates at 1990 to 2100. These are guard limits, not scheduling rules. A date
  that does not exist (`2026-02-30`, which JavaScript quietly reads as 2 March) is refused; a real
  leap day such as `2028-02-29` passes. When the order-by dates cannot run, they now repeat the
  schedule's own reasons ("days must be zero or more") instead of "fix them first".

What it does not do: forecast weather, know your supplier's lead times or your lender's terms, or
find the optimal crew assignment. Its sample is invented, and no real builder's activity list,
cost-loaded schedule or draw history has been run through it yet. If you run yours and it disagrees
with what happened on site, that is the most useful thing you could tell us.

The engine is open source (`ventures/wall-framing-takeoff/schedule.mjs`, MIT licensed), and the
[wall framing takeoff](../../ventures/wall-framing-takeoff/) puts the schedule next to the lumber
order, the budget and the bid package for the same house.
