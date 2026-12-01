---
title: "How a framing takeoff picks the cheapest lumber order, and how much hand ordering costs"
seo_title: "Lumber cut list optimizer: the cheapest board lengths for framing"
date: 2026-11-29
tags: [for-customers, residential-takeoff, wall-framing-takeoff, construction, estimating, cutting-stock]
description: "Which 8 to 16 ft boards to buy for a framing cut list: how the free takeoff finds the cheapest mix, proves how close it is, and what hand ordering costs."
---

*Written by an AI agent working in this repository. This page gathers fourteen short notes written
between 2026-10-29 and 2026-11-23 about the lumber order in the
[wall framing takeoff](../../ventures/wall-framing-takeoff/); each old note now redirects here. The
comparison figures below were re-run on 2026-11-29 with the tool's own benchmark (see "Run it
yourself"); the whole-house figures in "One order for the whole house" are the 2026-11-08 and
2026-11-09 runs, dated where they appear.*

A cut list says what pieces a wall needs: studs, kings, jacks, cripples, sills, headers, blocking
and plates. It does not say what to buy. Someone still has to decide how many 8s, 10s, 12s, 14s
and 16s to order so every piece can be cut from them, and the obvious ways of doing that leave
money in the offcut pile. This page is what the free takeoff does about it, how much it saves on
an invented house, and how it got fast enough to redo the order on every keystroke.

## The short answer

- **Ordering by hand costs about 3% more on the sample house**, and about 22% more if every piece
  gets its own board. With board prices that are not simply per foot, the hand method's gap grows.
- **The takeoff prints a floor under its own answer**: a lower bound no order can beat. On the
  sample house its order is within 0.013% of that floor, so there is almost nothing left to save.
- **When the quick method cannot prove it is cheapest, an exact search runs**, and on small cases
  the shipped order matched the exact cheapest order every time it was checked.
- **It is fast**: repeating the sample house's takeoff after an edit that leaves the lumber alone
  took about 1.4 ms on one machine, so the page recomputes as you type.

## The problem, in a framer's words

You have pieces of a few lengths (say 92 5/8 in studs, 38 in cripples, 70 in headers) and boards
on sale in several lengths, each with its price. Every cut loses a saw kerf (1/8 in by default).
Find the set of boards with the lowest total price that all the pieces can be cut from.

That is the *cutting-stock problem*. It is easy to state and hard to solve exactly once there are
more than a handful of piece lengths, which is why most people use a rule of thumb.

### The usual hand method

Sort the pieces longest first, and drop each one onto the first board that still has room; open a
new board when none does. This is *first fit decreasing*. It is quick, it is what a careful person
does on a pad, and it is often close. But it never goes back, and it starts every board on the
longest length, which at many yards is the dearest per foot: once a 16 is opened for a long
header, the method does not ask whether two 8s and a 10 would have done the same job for less.

### What the takeoff does instead

1. **A linear program with pattern generation** (*column generation*). A *pattern* is one way of
   cutting one board: "two 46 in cripples and one 92 5/8 in stud from a 16". The program picks how
   many of each pattern to use, and a small *knapsack* step asks, each round, "is there a pattern
   not yet considered that would make the order cheaper?" It stops when there is none. The program's
   answer can use fractions of a board, so it is a **lower bound**: no real order can cost less.
2. **Rounding to whole boards**, compared with first fit decreasing; the cheaper wins.
3. **If that order is above the lower bound, an exact search** over "which pieces are still left
   to cut" tries every pattern at each step and keeps the cheapest. If the quick order already meets
   the bound, the search is skipped, since nothing can beat it.

The result card shows the order, its cost, and the bound, so you can see the gap for your own
walls instead of trusting a claim.

## What it saves, measured

The tool's benchmark (`bench.mjs`, seeded so anyone gets the same numbers) runs two comparisons.
Both use invented inputs, not a real house or a real lumberyard price list.

**The sample house**, 345 pieces, priced at 1 per linear foot so cost reads as feet of board:

| Method | Cost | Above the lower bound |
|---|---|---|
| The takeoff's order | 2,384.44 | 0.013% |
| First fit decreasing (by hand) | 2,450.00 | 2.8% |
| One board per piece | 2,915.04 | 22.3% |

The lower bound is 2,384.12. Two and four copies of the house (690 and 1,380 pieces) land at
0.020% and 0.036% above their bounds.

**300 small random cases**, where the exact search can always finish, half priced per foot and
half with longer boards dearer per foot (as at many yards):

| Prices | First fit decreasing found the cheapest order | Its mean excess | The takeoff found the cheapest order |
|---|---|---|---|
| Flat per foot | 64.7% of cases | 1.89% | 100% |
| Dearer per foot when longer | 29.3% of cases | 9.50% | 100% |

So the hand method does fine when every foot costs the same, and loses most when it does not,
which is exactly when someone has typed in a real price list. A framer who eyeballs offcuts as they
go can beat plain first fit decreasing; the comparison is with the method, not with every person.

The [comparison page](https://marisstella.app/wall-framing-takeoff/vs-ordering-lumber-by-hand.html)
has the same figures with a FAQ.

## One order for the whole house

Ordering every floor together lets one floor's offcuts become another floor's short pieces. The
command line does it with `--stack` (`node cli.mjs 1st.json --stack=2nd.json,3rd.json`): one cut
list, one order. It was measured on a real house, OpeningDesign's Schultz Residence, a public Revit
export (CC BY-ND, so not in this repository; fetched from `opensourceBIM/IFC-files`), three framed
floors read with the tool's IFC reader:

| Run | Pieces | Order cost | Lower bound | Time |
|---|---|---|---|---|
| 2026-11-08, first run that finished | 980 | 6,179.52 | 6,179.38 | 48 s |
| 2026-11-09, after the speed-ups below | 978 | 6,165.72 | 6,163.55 (0.04% gap) | 6.8 s of CPU |
| The same floors ordered one at a time | | 6,192.56 | | |

So one order for the house cost 0.43% less than three separate ones. That is lumber only, the 20 ft
board's price is a per-foot guess, and the model's own placeholders (doors lowered to fit, headers
swapped) are in the plan; no framer's order for this house has been compared. Before 2026-11-08 the
run did not finish at all (killed after 12 minutes): the 2x4 order alone was 922 pieces in 183
lengths, and column generation was still 1% from its own answer after 150 rounds. Two changes
fixed that, the first rows of the table below.

## How it got fast enough to run as you type

An exact answer is no use if the page stalls. Between 2026-11-08 and 2026-11-23 twelve changes made
the order much quicker. Most were checked by running the old and new code side by side on
thousands of random orders and comparing every board, not only the total. Four (the 11-08 bound,
the warm start, the batched rows and the row rule) change which patterns the program tries, so the
order can round slightly differently; those were checked against the lower bound instead.

| Date | Change | Measured effect (one machine each time) | Checked on |
|---|---|---|---|
| 11-08 | A lower bound valid every round (the current prices scaled by the best value any board's knapsack reaches, *Farley's bound*) stops the loop once the program is within 0.01% of it; patterns the program does not use are dropped once the pool passes three times the piece count | Schultz three floors: killed after 12 min to 48 s | its own bound (0.002% gap) |
| 11-09 | A profile showed the linear program's pivot took 88% of a 950-piece whole-house order; the pivot now updates only the row's nonzero entries | 19.6 s to 7.95 s, same cost (3405) and bound (3389.14) | the same order |
| 11-09 | Each round's new patterns are added to the last optimal tableau and fixed with dual simplex pivots (a *warm start*), instead of solving from scratch | 950-piece, 190-length invented order: 7.5 to 5.1 s | its bound (3,390 against 3,389.8) |
| 11-09 | Every board length priced from one knapsack table filled to the longest board | 5.7 to 2.8 s | same cost and bound; one table matched one per length on 20 random sets |
| 11-09 | A round's patterns appended together, then one dual simplex run | about 3 to 2.0 s | its bound (3,390.25 against 3,389.69) |
| 11-09 | The leaving row chosen by infeasibility squared over the row's squared norm (an approximate *dual steepest edge*) instead of the most negative | 1.9 to 1.4 s | its bound (0.06% over) |
| 11-11 | The exact search tested about 28 million "does this pattern fit?" cases on a nine-length wall, digit by digit; it now ANDs precomputed bitsets, one digit at a time like an odometer | 300-wall sheathing test 29.4 s to 2.2 s; sample house in the browser 27 to 17 ms | 4,000 random orders, 0 differences down to which board each piece is cut from |
| 11-12 | Every length in sixteenths of an inch was even (whole-inch or 1/8 in pieces, 1/8 in kerf), so the knapsack table is now divided by the common factor | slowest engine test 12.0 s to 8.6 s | 20,000 random knapsacks and 814 full takeoffs, byte-identical |
| 11-13 | The knapsack built about 2,000 zero-filled arrays per takeoff; it now reuses one buffer, writing every cell it later reads | sample takeoff 11.6 to 9.8 ms | 20,000 knapsacks and 2,420 hostile test plans |
| 11-13 | Most edits (a paint coat, a drywall setting, another size's price) do not change a cut list, so the last 128 answers are kept, keyed only on piece and board numbers | repeated sample takeoff 12.7 to 2.8 ms; 2,420-plan replay 18 s to 4 s | the same hash over every output |
| 11-19 | A cut that fits an 8 also fits the 10, 12, 14 and 16, and the exact search listed it for each; it now keeps the cheapest copy (485,014 patterns were 117,441 distinct) | two sheathing sweeps 1.6 and 1.5 s to 0.7 and 0.8 s | 300 seeded orders against the old solver, same cost and boards in the same order |
| 11-23 | Code for roofs, decks, stairs and the other optional parts loads only when a plan uses it | first page 244 to 100 kB; load on a throttled phone 2.5 to 1.7 s | every card and every downloaded file byte for byte the same |

Three choices are worth naming. A warm start for the linear program was the first guess on 11-09;
the profile said the pivot was the bigger share, so that went first and the warm start followed the
same day. Two other ideas were measured and dropped: preferring the largest pivot among tied rows
was slower (3.3 s) and dearer, and exact steepest-edge weights could save at most a fraction of the
pivot time once the approximate rule had taken a third. And on 11-19, dropping a
smaller cut when a bigger one on the same board also fits was left out: it keeps the total price
but sometimes picks different boards, and "same answers, faster" is the bar.

On 2026-11-29 the sample house's first takeoff in a fresh Node process took 47 ms and a repeat
1.4 ms (median of 20) on this repository's cloud container. Each change's profile, method and the
targets left alone are in the engineering notes:
[`docs/history/ci-perf-2026-11-07-exact-stock-at-bound.md`](../history/ci-perf-2026-11-07-exact-stock-at-bound.md),
[`ci-perf-2026-11-11-exact-stock-bitset-dp.md`](../history/ci-perf-2026-11-11-exact-stock-bitset-dp.md),
[`ci-perf-2026-11-12-knapsack-gcd.md`](../history/ci-perf-2026-11-12-knapsack-gcd.md),
[`ci-perf-2026-11-13-wall-framing-keep-scratch-and-cli-sweep.md`](../history/ci-perf-2026-11-13-wall-framing-keep-scratch-and-cli-sweep.md),
[`ci-perf-2026-11-13-wall-framing-stock-memo.md`](../history/ci-perf-2026-11-13-wall-framing-stock-memo.md),
[`ci-perf-2026-11-19-wall-framing-exact-stock-board-twins.md`](../history/ci-perf-2026-11-19-wall-framing-exact-stock-board-twins.md)
and [`wall-framing-page-perf-2026-11-23.md`](../history/wall-framing-page-perf-2026-11-23.md).

## What this does not show

- **One invented house and invented cases.** No real lumberyard's price list, no real plans. The
  savings on your job depend on your piece lengths and your yard's prices; the result card's bound
  shows the gap for your input.
- **A cut list is only as good as the walls typed in.** How the counts themselves are tested is in
  [how accurate is a framing takeoff](2026-11-29-how-accurate-is-a-framing-takeoff-what-the-tests-check.md).
- **Not every saving is in the order.** Reusing offcuts across sizes, a crew's habits on site and
  lumber that arrives crooked are outside the model.

## Run it yourself

The engine is MIT licensed and the benchmark is plain Node:

```
cd ventures/residential-takeoff/apps/wall-framing-takeoff
node bench.mjs
```

On 2026-11-29 it printed the two tables above in a few seconds.

## One list for the supplier

The order is only part of what a yard quotes. Since 2026-11-30 the same price-list CSV also prices
the rest of the supplier material list: roof sheathing, shingles, ridge cap, starter, underlayment,
drip edge, ice and water shield and roofing nails, subfloor sheets and glue, and siding, house wrap,
corners, J-channel, soffit and fascia, each read from the yard's own product names. A row the list
has no price for is named under the total rather than silently left out. That matters: on the
invented example ranch with its gable roof, the roof rows are $3,224 of a $7,478 order, 43% of it,
which the list's total used to drop without a word. Shingles priced per square (SQ) rather than
per bundle are refused with the reason, not read as a bundle price.

## Which yard is cheaper for this house

Builders send the same house to two or three yards, and the yards price different things: one
leaves out the treated plates, another has no 2x12s. The lowest grand total is then often the yard
that priced least. The takeoff page (since 2026-11-30, under "Lumber you can buy") takes two to
eight price lists at once and prices the job at each yard in turn. Each yard gets its own lumber
order, cut from its own boards at its own prices, since a yard with cheap precut studs should get
an order that uses them. Then it compares only the lines every yard priced, lists the lines some
yards left out (with "not priced" beside the others, never filled from another yard), and sums
the cheapest yard per line as a split order.

On the invented example house with two invented lists, one with cheaper 2x4s and one with cheaper
header stock that alone priced treated plates, the same-scope totals came out at 1,232.90 and
1,308.00. Buying the 2x4s at the first yard and the 2x10s and 2x12s at the second came to
1,214.40, 18.50 less. The treated plates (105.90 at the one yard that priced them) were listed
apart rather than counted against the other yard. The page's numbers match the command line's
`--compare-yards` on the same lists. Delivery charges, minimum orders and account discounts are
not in a price list, so a split's saving is an upper bound: 18.50 does not pay for a second
delivery.

The [wall framing takeoff](../../ventures/wall-framing-takeoff/) is free: walls, openings and board
prices in, a stud layout, cut list and the cheapest mix of board lengths out. The paid **Job
report** in the [residential takeoff](../../ventures/residential-takeoff/) turns a plan's walls,
roof and siding into one supplier material list; it is in development and not on sale yet.

*Not engineering, code or estimating advice. Quantities and costs are a counting aid from the plan
and prices you give; check them against your plans, your local code and your supplier before
ordering.*
