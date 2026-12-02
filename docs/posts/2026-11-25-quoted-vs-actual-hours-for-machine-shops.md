---
title: "Quoted vs actual hours: your finished jobs already know how far off your quotes are"
seo_title: "Estimated vs actual hours for machine shops: free quote calibration"
date: 2026-11-25
updated: 2026-12-02
tags: [for-customers, jobshop-quote, machine-shop-guides, cnc, quoting, job-costing]
description: "Paste your job history and see, per machine, how far quoted setup hours and cycle times ran from actuals, what that cost, and the factor for the next quote."
---

Every machine shop quote is a guess at two numbers: how long the setup will take and how long each part will sit in the machine. Most job-shop ERPs then record what actually happened, in a report usually called estimate vs actual, job costing or variance. That report is rarely read back into the next quote. If setups on one mill run long every time, the quotes for that mill are wrong in the same direction every time.

The new **[quoted vs actual hours](https://marisstella.app/machine-shop-guides/quote-vs-actual.html)** page reads that history. Paste a CSV, or open the export, with one row per job: quoted and actual setup hours, quoted and actual cycle minutes per part, and if you have them the machine, the quantity and whether the quote was won or lost. Column names are matched loosely (`Est Setup (min)`, `Actual Cycle Time (hrs)` and `Work Center` all work), and the page tells you which column it read as what before you trust the answer. Nothing is uploaded.

## What it tells you, per machine

- **Median actual ÷ quoted.** 1.25 means the typical setup took a quarter longer than quoted. This is the median, not the average, so one scrapped-and-rerun job does not drag every future quote up. Those jobs are listed separately as "worth a look".
- **The middle half.** The 25th to 75th percentile of the ratios. If that range is narrow, the estimates are consistently off and one factor fixes most of it. If it is wide, the estimates are scattered, and it is better to find what the slow jobs had in common.
- **Hours missed.** Actual minus quoted, with cycle time multiplied by quantity so a 200-piece run counts for more than a one-off. Enter your shop rate and it becomes dollars.
- **Win rate**, counting quotes that never became jobs. A machine that runs over its quotes and wins nearly every job is probably priced low.
- **A factor** for the next quote, offered once a group has 5 jobs and labelled "rough" below 15. One link carries it into the [job-shop quote calculator](https://marisstella.app/machine-shop-guides/job-shop-quote-calculator.html), which now has setup and cycle-time factor fields that scale your raw estimate before it is priced.

## An invented example

The page's example button loads 14 invented rows for two machines, a vertical mill and a lathe. On the mill, setups ran a median of 1.25 times the quote and every job's cycle time ran over, by a median of 10%. On the lathe, the quotes were slightly generous. Added together, the 11 finished jobs took 5.7 more hours than were quoted, about $542 at an example rate of $95 an hour. One mill setup took 2.25 times its quote. One factor across both machines would have hidden both of these things, which is why the page splits the results by machine. These numbers are made up to show the method, not to say what shops in general do; the page ships no benchmark.

## Why it's built like this

The numbers that matter are the ones in your own history. A generic cycle-time table cannot know your fixtures, your operators or your customers' tolerances. So the page has no built-in rates, and the tests fail if a dollar figure appears in its text outside the invented example. The method is short enough to check by hand. It lives in `calibrate.mjs` in the [source](https://github.com/duncan-haywood/oss-monorepo/tree/main/ventures/machine-shop-guides), and its tests work the medians, quartiles and quantity-weighted hours out by hand.

## Then send the quote

A price is not a quote until the buyer has it. The [job-shop quote calculator](https://marisstella.app/machine-shop-guides/job-shop-quote-calculator.html) now ends with a **customer quote** section. You add your shop's details, the customer, their RFQ reference, the part number and revision, material and finish, lead time, how long the price holds, and your payment and shipping terms. It then writes the quote: price each and extended price at every quantity break, as a standalone HTML file to print to PDF, or as plain text to paste into your reply.

A few things are deliberate:

- **Your cost lines stay off it.** Material, setup, machining and markup are your numbers, not the buyer's. The tests fail if any of them show up in the document.
- **Price each is rounded up to the cent**, and the extended price is that price times the quantity. A buyer who checks the arithmetic gets the same total you did, and the quote never comes in below the calculated price.
- **It names the revision.** A quote that doesn't say which drawing revision it priced can end up being held to a later one. Before you send, a check lists anything a buyer would send back: no revision, no validity period, no lead time, no material, or a larger lot that costs less in total than a smaller one (a buyer will order the bigger lot).
- **Customer details stay put.** Nothing is uploaded. If you tick the box, your shop's name, contact details and standard terms are kept in your browser for the next quote. Customer and part details never are.

## Which kinds of job you win

A shop-wide win rate hides the useful part. Winning 40% overall can mean winning most milled brackets and almost no weldments. If so, the weldment rates are probably too high, or those buyers are shopping on price. The question to ask your history is which kinds of job you win, not just how often.

The RFQ-to-quote assistant described below (in development) now answers that from your own records. If you save routings, the named operation lists you reuse for a family of parts, its win/loss page shows the win rate for each routing and each part family. The rules are simple enough to check by hand:

- **A quote counts once per routing it used**, however many of its lines used it. A line counts as using a routing when it has that routing's operations in the same order, on the same machines, with the same operation labels. Editing a cycle time after applying a routing still counts.
- **Lines that match no saved routing get their own row**, so jobs quoted from scratch don't vanish from the totals.
- **Expired quotes are shown but not counted** in the rate, and a row with fewer than five decided quotes is marked "few". A 100% win rate on two quotes is noise.
- **The CSV export names the routings** on each quote, so you can make the same pivot table in a spreadsheet and check the page against it.

Routings are matched as they are saved today. If you change a routing's operations, older lines that used the old version stop matching it.

## A lead time from your own backlog

The lead time on a quote is usually a habit: "3 weeks ARO" on every quote, or the estimator's feel
for how busy the floor is. Both go wrong the same way. When the mill is booked solid, the shop
promises a date it can't make; when it is quiet, the quote says three weeks for a job that could
ship in five days. The hours to get it right are already in your won quotes: each one has the setup
and cycle time it was priced on, per machine.

Job Shop Quote, the assistant described below, now adds a **shop load** page (2026-11-27). It takes
the won jobs not yet marked shipped and puts them on your machines in due-date order, at the hours a
day you say each machine runs, Monday to Friday. Each part's operations run in the order the quote
lists them, so the turning has to finish before the milling starts. Each job shows the day its
machine work would be done and is flagged if that day is after its due date. Each machine shows its
open hours and the day it is booked until. On a draft quote, a card plans every quantity break
behind all of those jobs and prints the day, the working days and a "weeks ARO" figure you can type
into the quote.

An invented example, worked by hand in the tests: a mill runs 8 hours a day and has two days of
open work. A new quote for 200 parts at 4 minutes each, with a one-hour setup and 3% expected
scrap, means 207 starts and 14.8 hours of machining, so it would come off the mill on day four,
about a week out. At 10 parts the same quote is done on day three.

It is an estimate, not a schedule, and the page says what it leaves out: holidays, work already done
on a job that is under way (every open job counts in full until it ships), and finishing and outside
services, which carry no time in a quote, so add their days. It doesn't guess. A machine with no hours a
day, an operation with no cycle time, or a won quote with several quantity breaks and no quantity
saved is listed as "can't plan" with the reason, and takes no capacity.

## EDM burn times are where the gap is widest (added 2026-11-29)

Burn hours on a sinker or wire EDM are quoted from a rate (cubic inches an hour roughing, square
inches an hour finishing) that changes with the electrode, the steel, the depth and how well a rib
flushes, so one rate typed in for every job drifts further from the actuals than a mill's cycle time
does. The new guide,
[How to quote sinker EDM](https://marisstella.app/jobshop/how-to-quote-sinker-edm), works a made-up
P20 mold insert with a ribbed cavity through the method: roughing by the volume left after rough
milling, finishing by the cavity's surface area, the electrodes as sets of graphite and graphite-mill
time that wear out after a set number of parts, and burn time at an unattended rate against setup at
an attended one. In it, billing the 151.4 minutes of burn at the attended rate instead of the
unattended one raises a 25-insert order from $368.69 to $482.24 an insert, and pricing the electrodes
as one share a part charges 2.75 sets on an 8-insert order that burns 2. Every rate and price in it
is invented to show the arithmetic, and its table is priced to the cent the app gives, both ways, by
a test in its code. Put the sinker in your job history as its own machine, and the comparison above
shows how far its burn rates run from what the jobs took.

## Clock it on the floor, per operation (added 2026-12-01)

The page above needs an "actual" column, and many small shops do not have one: the hours are on a paper traveler, or nowhere. [Job Shop Quote](https://jobshop-quote.marisstella.app/sign-up?from=blog%2Fquoted-vs-actual-hours) now keeps it for you. The traveler it prints for a won quote already has a QR code beside each operation; the page that code opens on a phone now has a clock under the "mark done" button. The machinist taps "Start the clock on Op 20" when the setup begins and "Stop" when the operation ends. Starting another operation, on this job or the next, stops the one running, the way a punch clock does, so nobody has to remember to stop.

On the won quote, a "Time on the floor" card lists every operation with the time the quote planned for it (setup plus cycle time multiplied by parts started, the same figure the shop load books) beside the time clocked, and the percent over or under. Take an invented bracket, 10 parts: Op 10 quoted at 60 minutes of setup plus 8 a part is 140 minutes; clocked at 90 and then 80 minutes, it took 170, 21% over. Op 20 quoted at 60 minutes and clocked at 45 is 25% under. The job's total counts only operations that were both quoted and clocked, 215 against 200 minutes, so 8% over, and an operation nobody timed cannot make the quote look better than it was. A clock left running for more than 12 hours is flagged, and the office can delete a wrong stretch.

It is on every plan, including the free Early access plan. It does not run payroll.

## Feed it back into the next quote and the routing (added 2026-12-02)

A clocked time only helps if the next quote uses it. Two buttons now carry it forward. On the next quote of the same part, "Use clocked cycle times" in the part's history copies the won line with each finished operation's cycle time as the floor ran it: the clocked minutes less the quoted setup, divided by the parts started. In the invented bracket above, 170 minutes clocked on Op 10 for 10 parts, less the 60-minute setup, is 11 minutes a part where the quote said 8.

Most shops start a new part from a saved routing (the "6061 brackets" list of operations), not from the last quote, so a wrong cycle time in the routing comes back on every new part number. A won job built from a routing now gets an "Update the saved routings" card under "Time on the floor". It lists each operation of the routing with its cycle time today beside the clocked one, or says why it keeps its own: the job dropped that operation, nobody clocked it, a clock is still running, or it was not marked done. "Save" writes only the cycle times. Setups stay as they are, because one job's clock cannot tell a long setup from slow cycles. If the job added or removed operations, each routing operation is still matched to the job's operation on the same machine with the same label, in order. If someone edited the routing after the card loaded, the save is refused rather than overwriting their change.

One job is one data point. Save from a job that ran normally, not the one where the fixture broke. The free page above is still the place to see the spread across many jobs before you trust a single one.

## Where this is going

The RFQ-to-quote assistant for small CNC and fabrication shops ([Job Shop Quote](https://jobshop-quote.marisstella.app/sign-up?from=blog%2Fquoted-vs-actual-hours), free Early access plan; paid plans not on sale yet) is meant to do this comparison every time a job closes. That way the next quote starts from how your shop actually runs, not from how it ran when the rates were last set. The clock above records the actuals; this free page is the manual version of the comparison.

*Not engineering, financial or legal advice. Check what it says against your own records before you change a price.*
