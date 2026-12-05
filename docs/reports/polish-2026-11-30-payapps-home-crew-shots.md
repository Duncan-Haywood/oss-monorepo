---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps' home page shows the Crew plan in its screenshots

Track: polish/0. Item 1 of `docs/reports/polish-2026-11-30-payapps-qbo-sent-clock.md` (bet #1,
`ventures/payapps`). Slug `payapps-home-crew-shots`.

## What looked weak

The home page's "What it looks like in the app" section showed only the Free/Solo surfaces (pay
app, summary, job, cash, change orders). The two features that make a sub step up to the Crew plan,
lien waivers and the QuickBooks Online sync, were stilled already but only appeared down the
features page. A visitor deciding whether a paid plan is worth it never saw them on the home page.

## What changed

- `apps/payapps-site/src/site/pages.ts` (`appShots`): a new row under its own `h3`, "On the Crew
  plan: lien waivers and QuickBooks", with one sentence tying it to the sample job (application #1
  after the GC's check) and a link to pricing. The lien waiver card sits beside the two QuickBooks
  cards stacked (before and after Send). No new stills: the existing ones, with their alt text,
  captions and phone variants.
- `src/site/styles.css`: `.shots-sub` (space above the sub-heading) and `.shots-stack` (the stacked
  right column). It reuses `.shots-pair`.
- `test/unit/example.test.ts`: the home page carries the row, in order, with the pricing link.
- `catalogue-export/` regenerated (`pnpm export:catalogue`): `index.html`, `styles.css`,
  `llms-full.txt`.

## Measured (local catalogue export, Playwright, Chromium)

| | before | after |
|---|---|---|
| Crew-plan features shown on the home page | 0 | 2 (3 stills) |
| Crew row column heights at 1280 px (left / right) | n/a | 637 / 577 px |
| Sideways scroll at 390 px and 1280 px | none | none |

Checks: `pnpm test:unit` 58 passed (10 files), `pnpm typecheck` clean, catalogue export test passes.

## Still weakest, next

1. Carried: the lien waiver still is the last card under 50% on a phone (311 px of 796, 39%). It now
   also shows on the home page, so a phone capture of the notice and the two waiver rows matters more.
2. Carried: the change order phone still's description column wraps to three lines.
3. Carried: the QuickBooks phone still's payment row wraps ("2026-10-24 · / 10418" and "In /
   QuickBooks"); the row could stack amount under the date on narrow screens.
4. Carried: the "Sent on" date uses `toLocaleDateString()` while the payment row shows ISO
   (2026-10-24); one card, two date formats. Pick one.
5. Carried: a sent waiver's date can only be corrected by "Mark draft" then marking it sent again.
   Low priority.
