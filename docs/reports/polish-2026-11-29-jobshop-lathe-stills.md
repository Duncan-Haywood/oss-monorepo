---
kind: polish
topics: [product-build, design]
date: 2026-11-29
---

# Polish 2026-11-29: the lathe gets a job in the Shop load still (Job Shop Quote)

Track: polish/0. Job Shop Quote is bet #2. Item 1 of
`polish-2026-11-29-jobshop-stills-markup.md`: "Shop load in the stills has one busy machine and an
idle lathe. A turned part on the lathe (a 303 stainless bar job) would show two machines loaded."

## What was weak

The Shop load still (on `/machine-shop-lead-time`) is the picture for "how loaded are my machines".
It showed the Haas mill holding both open jobs and the Okuma lathe "free", even though the stills
shop's rate card lists 303 stainless bar and a lathe. A prospect sees one machine and one material
doing everything, and the Win/loss "By material" table had a single row.

## What changed

- `apps/jobshop-quote/test/stills/capture.stills.ts`: the won quote Q-1002 for Sample Fluidics is
  now FTG-220, a sensor port fitting turned from a 1 in by 1.75 in blank of 303 stainless bar,
  "Op 10 turn" on the Okuma lathe, 45 min setup and 6 min a part, quantities 25 and 100 (it was
  SP-220, a milled 6061 plate). The loop of extra quotes takes an optional material, round-bar blank,
  machine and op label; the plate quotes are unchanged. The script asserts FTG-220's qty 25 total
  ($508.00) on screen, and that Shop load shows each machine with one job.
- `src/shared/costing.test.ts`: "prices the marketing stills' turned fitting at the stills shop's
  markups (hand-checked)", worked by hand in the comments: $20.32 / $17.37 a part ($508.00 /
  $1,737.00). The test matched on its first run.
- `apps/jobshop-site/src/site/pages.ts`: alt text for the quote log, Win/loss and Shop load stills
  carries the new figures; `module-data.ts`'s Shop load caption names the two jobs.
  `catalogue-export/` regenerated (`pnpm export:catalogue`). `quote-line-desktop.webp` came out of the
  rerun with no pixel over 40 levels different (encoder noise) and was restored, not committed.

## Measured

| | before | after |
|---|---|---|
| Shop load: Haas VF-2 | 26.8 h, 2 jobs, 1.7 working days | 11 h, 1 job, 0.7 working days |
| Shop load: Okuma LB3000 lathe | free | 10.8 h, 1 job, 1.3 working days |
| Win/loss "By material" rows | 1 | 2 (6061-T6 plate 1-1; 303 stainless 1-0) |
| Win/loss won / markup on won quotes | $1,228.25 / 22.8% | $1,071.50 / 22.7% |
| Quote log won / quoted (sent) | $664.75 / $2,124.85 | $508.00 / $1,968.10 |
| `pnpm stills` | | 1 passed (twice) |
| jobshop-quote `costing.test.ts` | 67 | 68 pass |
| jobshop-site tests (unit 200, worker 13) | | pass |
| `tsc --noEmit` (jobshop-quote), `biome check` on changed files | | pass |

The 10.8 h is 100 x 6 min + 45 min setup = 645 min; the 11 h is 50 x 12 min + 60 min = 660 min.

## Still weakest, next

1. The home page's "after sent" strip (landed in parallel, `polish-2026-11-29-jobshop-after-sent-strip.md`)
   now shows these stills as thumbnails; its item 1 (a cropped `*-thumb` still of Shop load's
   Machines table so the two loaded machines read at thumbnail size) is the natural next step.
2. The Win/loss still is cut at the viewport and ends on the "By machine" heading, which now has two
   rows to show (mill and lathe). Scrolling the shot down a little, or a second still, would show
   them.
3. Carried: a colleague at the buyer's company replying still opens a new RFQ; a text-only follow-up
   sends no notice (`polish-2026-11-29-jobshop-text-reply.md`).
4. Win/loss is "few" on every row (3 decided quotes): leave it, as the last note argued.
