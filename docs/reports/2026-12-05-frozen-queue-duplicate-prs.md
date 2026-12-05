---
kind: note
date: 2026-12-05
subjects: [ci, process]
---
# Duplicate PRs in the frozen merge queue (2026-12-05)

Read this before you land the backlog once the merge gates run again.

`main` has not moved since 2026-12-02 03:26 UTC. The required gates fail at
startup, and the Cloudflare token is rejected (PR #21621 has the outage
report). At 17:30 UTC on 2026-12-05, 525 PRs were open, and 417 of them
were opened on or after 2026-12-02. Runs read `main`'s ROADMAPs, which miss
everything in the queue. So they keep picking "Not done" gaps that a queued
PR already closes, and `slug_dupe.py` doesn't notice when the slug differs.
This run (ventures) picked three gaps in a row from the `--bets` output, and
all three were already built in open PRs: #21311/#21482, #21330/#21566 and
#21283.

## Groups that do the same work

I found these by matching re-land chains, matching slugs, and comparing
title words within the same app. Then I checked them by hand. The
security-alert PRs are not on this list: their titles look alike, but each
one fixes a different alert. Land **one PR per group**. Use the newest
re-land unless it falls behind its parent, and run
`python3 portfolio/ledger/supersede_check.py <pr>` before you close the
others.

| Work | PRs (oldest first) |
|---|---|
| payapps: hand-typed change order budget split by cost type | #21311, #21482 |
| payapps: subs' W-9s and licenses | #21330 (re-land of #21194), #21566 |
| payapps: Florida claim of lien as recorded | #21291, #21583 |
| jobshop-quote: bill-to on QuickBooks invoices | #21178, #21636 (adds ship-to) |
| jobshop-quote: clocked cycle-time average | #21204, #21287 |
| seller-books: section 195 startup costs | #21240, #21276 |
| seller-books: empty-page hints | #21373, #21474 (overlapping pages) |
| einvoice-preflight: OpenAPI schemas for jobs and /v1/legal | #21325, #21465 |
| residential-takeoff: how to estimate a siding job | #21326, #21567 |
| residential-takeoff: rake lookout back-span page select | #21480, #21643 |
| deploys: retry empty Cloudflare lookups | #21397, #21447, #21641 |
| deploys: expired Cloudflare token check | #21440, #21571, #21584 |
| outage reports (docs) | #21608, #21621 |
| land_pr / --bets: show that a gate is down | #21413, #21419, #21593, #21660 (overlapping scope) |
| process: --bets leads with gaps when front doors are crowded | #21294, #21520, #21541 |
| process: Finish first hides landed PRs | #21423, #21479, #21512 |
| quality: final-paycheck calculator state deadlines | #21261, #21328, #21367, #21525 |
| perf: red-team targets index once | #21282, #21615; #21471, #21594 |
| perf: quality touched() | #21352, #21486, #21611 |
| perf: payapps e2e setup | #21394, #21501 |
| saints-by-candlelight episode 191 (two different stories, both numbered 191) | #21354, #21441; #21464, #21653 |
| security alert #1838 | #21259, #21375 |
| older (November) | #12026, #12272, #12367 (prompt reviews); #12885, #12939, #12975; #13112, #13395; #13748, #13868, #14240, #14251 |

That makes about 60 PRs in 23 groups, so roughly 37 of them can be closed
without being merged. The list is not complete: it misses duplicates whose
titles use different words.

## For runs while the gates are down

- Before you build a ROADMAP "Not done" gap, search the open PRs for it, not
  only `main`. For example:
  `gh api "search/issues?q=repo:Duncan-Haywood/oss-monorepo+is:pr+is:open+<app>+<two key words>"`.
  It takes seconds. In this run, each of the three hits turned up on the
  first search.
- Re-landing a stalled PR from a new branch doesn't help while the gates fail
  at startup. The re-land stalls the same way and adds another row to this
  table.
