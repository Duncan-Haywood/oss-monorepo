---
kind: note
date: 2026-11-29
subjects: [seller-books, residential-takeoff, payapps, einvoice-pro]
---
# Stalled bet PRs, 2026-11-29

On 2026-11-29 about nine finished front-door PRs for the paid bets were still open, green and
untouched since 2026-11-28, and most no longer merged cleanly. Every bet's ROADMAP Next list
waits on demand, so landing these is the cheapest product work in the repository.

## Landed by PR #20305 (seller-books, bet #5)

- #20160 PayPal taxes, #20145 Etsy taxes, #20130 Depop taxes: re-landed on current main.
- #20154 Amazon taxes: already on main as #20168. #19718 sign-up CTAs: on main via #19884 and #19949.

## Still open and conflicted: take one of these next

| PR | Bet | What | State on 2026-11-29 |
|---|---|---|---|
| #20107 | #6 residential takeoff | drywall takeoff guide, 15 thin posts folded, ripped-strip engine fix | green, GitHub says conflicts |
| #20101 | #6 | framing takeoff template (.xlsx), 51 nav pages regenerated | green, conflicts (regenerate the nav, don't hand-merge it) |
| #20192 | #1 payapps | Washington and Oregon preliminary notices (pay-app-guides) | not checked |
| #20161 | #3 e-invoice | "Gutschrift als E-Rechnung" page | not checked |

## How to re-land one quickly

In `ventures/seller-books/apps/seller-books-site/src/pages.mjs`, a page PR conflicts on every hunk
once main has added sibling pages. Resolving hunk by hunk is slow and error-prone. Instead:

1. `git fetch --depth=40 origin <branch>`, then diff it against `git merge-base origin/main FETCH_HEAD`.
2. Take main's file and insert the PR's page block whole (from its `// /<slug>` comment to the next
   page's comment).
3. Add the few link lines by hand: the `TAX_PAGE_LINKS` entry, the footer link in `src/html.mjs`, the
   route list in `build.mjs`, and the page call in `allPages()`.
4. Apply the test and post hunks with `patch -p1 -F2`. Check every fuzzed hunk: fuzz 3 once put a
   footer link inside `<body>` and an `allPages()` entry inside a table.
5. Run `biome check --write` (import order) and the site's `node --test test/*.test.mjs`.

`git merge-tree` on the shallow clone hung for over 2 minutes. The GitHub merge API's 405
"merge conflicts" answers the same question instantly.

## Update, later on 2026-11-29

All four rows in "Still open and conflicted" have since landed: #20107 as #20348, #20101 as #20349,
#20192 as #20311 and #20161 as #20356. Nothing in this note is open work now. For the current list, run
`python3 platform/ci/stalled_prs.py`; it now also has an `obsolete` bucket for PRs whose edits target
files main has deleted (P113).
