---
kind: polish
topics: [product-build]
date: 2026-11-30
---

# Polish 2026-11-30: PayApps' lien waiver card fits a phone, and gets a phone still

Track: polish/0. Item 2 of `docs/reports/polish-2026-11-30-payapps-qbo-sent-clock.md` (bet #1,
`ventures/payapps`). Slug `payapps-waiver-phone`.

## What looked weak

The lien waiver still (796 px) was the last card on the site shown below half size on a phone
(311 px, 39%). Capturing a phone version showed the real defect behind it: in the app, at 390 px,
the waiver table ran 130 px past the right edge of its card. The "Sent on" date was cut in half,
and the PDF, Mark sent and Delete buttons were off the card. Lien waivers are a Crew-plan (paid)
feature, and marking a waiver sent from the job site is exactly the phone use.

A first capture also came out cut in the wrong place: `phoneCardShot` measured the card, then took
a full-page screenshot, and a full-page capture of a mobile viewport re-lays out the page, so a card
low on it (the waivers) moved about 260 px from where it was measured.

## What changed

- `apps/payapps/src/client/components/waivers.tsx`: below `sm` (640 px) each waiver row is a
  wrapped block: kind on its own line, amount and status under it, then the actions. At `sm` and up
  it is the same table as before (the laptop still re-captured byte-identical).
- `apps/payapps/test/stills/capture.stills.ts`:
  - `phoneCardShot` scrolls the card to the top (8 px gap) and cuts in viewport coordinates, with
    no full-page resize; it fails if the cut is taller than the viewport.
  - It fails if a card's content spills past its edge (`overflow-x: visible` and
    `scrollWidth > clientWidth`). On main's waiver card it fails with "runs 130 px past its edge";
    cards that scroll sideways on purpose (`overflow-x: auto`) are not flagged.
  - New still `lien-waivers-phone` (748 x 694): the card cut at the waiver list (notice and two
    waivers); the statutory form below is left to the laptop still.
- `apps/payapps-site/src/site/pages.ts`: `SHOT_LIEN_WAIVERS.phone`; the alt text says the form is on
  the laptop still. `pnpm export:catalogue` re-run.

## Measured

Catalogue export served locally under `/payapps/`, Chromium, 2x:

| | before | after |
|---|---|---|
| waiver table past its card, app at 390 px | 130 px | 0 |
| lien waiver still, features and lien-waiver-software pages, 390 px | 796 px still at 311 px (39%) | 374 px still at 311 px (83%) |
| same, 1280 px | laptop still, 798 x 825 | unchanged |
| `scrollWidth` at 390 / 1280 | 390 / 1280 | 390 / 1280 |
| other committed stills changed | n/a | 0 (`pay-app-2-desktop` render noise reverted; QuickBooks and change order phone stills same bytes) |

Checks: `pnpm stills` 1 passed (and failed as intended on main's waiver markup); payapps-site
`test:unit` 57 passed, `typecheck` clean; apps/payapps `tsc --noEmit` clean; biome clean on the
three changed files. No e2e spec covers the waiver card besides the stills run.

## Still weakest, next

1. Carried: the home page's screenshot section has no Crew-plan feature; the QuickBooks phone still
   and the new lien waiver phone still could pair there.
2. Carried: the change order phone still's description column wraps to three lines. The change
   order card also scrolls sideways by 6 px at 390 px (it is `overflow-x-auto`, so the new spill
   check does not flag it); the same stacked-row layout as the waivers would fix both.
3. Carried: the QuickBooks phone still's payment row wraps ("2026-10-24 · / 10418" and "In /
   QuickBooks").
4. Carried: the QuickBooks "Sent on" date uses `toLocaleDateString()` while the payment row shows
   ISO. One card, two date formats.
5. New: on a phone the waiver's "Sent on" date input sits under the status, indented by the amount's
   width; it could start at the row's left edge.
6. Carried: a sent waiver's date can only be corrected by "Mark draft" then marking it sent again.
   Low priority.
