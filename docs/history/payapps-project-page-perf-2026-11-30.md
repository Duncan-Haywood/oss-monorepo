# PayApps signed-in pages: the PDF reader and the cash report load only where used (perf, 2026-11-30)

Bet #1 (`portfolio/monetization/bets.md`). The 2026-11-27 pass
(`payapps-app-first-load-perf-2026-11-27.md`) made the sign-in page light by loading each signed-in
page on first visit. This pass looks at what those page chunks pull in. The org dashboard is the
first page a new subscriber reaches after signing in, and it was downloading the submittals page,
the whole in-browser PDF reader and the cash report to show four alert boxes and a form.

## Reading (before)

`pnpm build` in `ventures/payapps/apps/payapps` on main at `f9fd8ca5c`. For each route chunk the
router imports lazily, the gzip -9 bytes of its whole static import closure (the chunk, the chunks
it imports, recursively, entry and shared chunks included), from the emitted `import ... from "./x.js"`
statements. A one-off client build with source maps (not committed) said which sources sit in
which chunk.

Three import edges did most of the damage:

1. `components/submittals-to-chase.tsx` (an alert on the org page) imported `localToday`, a one-line
   date helper, from `pages/submittals.tsx`. That made the org page statically import the whole
   submittals page chunk, and with it the PDF reader the submittals page uses for spec books.
2. `shared/sov-import/index.ts` (the schedule-of-values import on the project page) and
   `shared/insurance-exhibit.ts` (the insurance-exhibit reader on the project and insurance pages)
   statically imported the PDF modules (`pdf/reader`, `pdf/text`, `pdf/fonts`, `pdf/images`,
   `sov-import/pdf`, `sov-import/ocr`: about 33 kB gz) that only run once a user picks a PDF.
3. `shared/cash-report.ts` holds both the whole cash report and nine small pay-terms and day-count
   helpers (`addDays`, `daysBetween`, `payDueOn`, `parsePayTermsDays`, ...). Eight modules imported
   only the helpers, so every page using an RFI, punch list, schedule, follow-up email or pay-terms
   field downloaded the cash report chunk: 28 kB gz, mostly `public-jobs.ts` (118 kB of source)
   and `lien-deadline.ts`.

## Change

1. `localToday` moves to `src/client/lib/local-today.ts`; the submittals page re-exports it.
2. `importSovFile` imports `./pdf` when the file is a PDF; the unused value re-exports of
   `importSovPdf` and `tablesFromText` from the index are dropped (tests import them from `./pdf`).
   `exhibitLinesFromPdf` imports `pdf/reader`, `pdf/text` and `sov-import/ocr` on its first call.
   Both functions were already async, so no caller changes.
3. The nine helpers move to `src/shared/pay-dates.ts`, unchanged; `cash-report.ts` imports and
   re-exports them, so every existing import still resolves. The light modules (rfi, closeout,
   schedule, follow-up-email, estimate-email, punch-list) and three client files import
   `pay-dates` directly. `pay-dates.test.ts` pins that the re-exports are the same functions.

## After

Closure gzip -9 bytes per page (entry and `api` chunk, 118 kB together, included in every row):

| page | before | after | change |
| --- | ---: | ---: | ---: |
| org (dashboard after sign-in) | 262,110 | 182,782 | -30% |
| pay application | 256,585 | 210,177 | -18% |
| insurance | 203,724 | 157,311 | -23% |
| project (job) | 284,048 | 259,749 | -9% |
| crews, estimates, RFIs, owner payment, lower-tier waivers | 121-175 k | each -27 k | -16 to -18% |
| submittals | 195,116 | 197,155 | +1% (finer chunks) |
| sign-in (entry) | 94,378 | 94,430 | +52 bytes |

All scripts together: 531,372 -> 533,734 bytes gz (55 -> 60 files); the bytes moved, they were not
deleted, and the PDF reader is still there for the user who picks a PDF.

Wait time: both `dist/client` builds served by one Node server (gzip, `/api/*` answering 401),
Chromium with 150 ms round trip, 1.6 Mbit/s down, CPU 4x slower and the service worker blocked;
load the sign-in page, then time `import()` of the route chunk (what a client-side navigation to
that page fetches). 7 runs each, before and after interleaved, median:

| page | before ms | after ms |
| --- | ---: | ---: |
| org | 1,221 (1,192-1,234) | 836 (813-857) |
| pay application | 1,329 (1,324-1,356) | 1,017 (1,006-1,024) |
| insurance | 918 (904-933) | 716 (699-732) |
| project | 1,391 (1,377-1,395) | 1,267 (1,257-1,275) |

The first run of this bench left the service worker on and measured almost nothing (262 -> 237 ms
for org): `src/client/pwa/service-worker.ts` precaches every script on install, so after the first
page load the chunks come from its cache. The gain is therefore for the first signed-in session (a
new subscriber's first dashboard, while the service worker's install is still downloading the
precache over the same connection) and the first visit after each deploy, which changes every
hashed chunk name. Repeat visits on one deploy were already served from the cache.

## Verification

- `pnpm typecheck` clean; `biome check` clean on every changed file.
- `pnpm test:unit`: 1,950 passed, 4 skipped (189 files; one more file than before, the new
  `pay-dates.test.ts`). The PDF paths run through the new dynamic imports in
  `sov-import.test.ts`, `pdf.test.ts`, `scan.test.ts`, `ocr.test.ts` (via `importSovFile`) and
  `insurance-exhibit.test.ts` (via `exhibitLinesFromPdf`). `every-module-tested.test.ts` caught
  the new module before its test existed.
- `pnpm test:worker`: 709 passed (112 files); the Worker imports `cash-report` for the cash
  page, the weekly digest and QuickBooks, and gets the same functions through the re-export.

## Not changed (ranked, for the next run)

1. **Done 2026-12-01** (`payapps-sw-after-sign-in-perf-2026-12-01.md`: the worker registers only once signed in; signed-out first visit 706,594 -> 126,779 bytes gz). **The service worker precaches all 1.76 MB (534 kB gz) of scripts on the first visit**, sign-in
   page included. On a slow link that competes with the sign-up itself. Deferring the install until
   after sign-in, or precaching only the pages a role can open, would cut it; it changes offline
   behaviour (`service-worker.ts` header), so it needs the offline flows checked.
2. **The project page still loads the cash report chunk (28 kB gz)**, because `LienDeadlinePanel`
   needs `lien-deadline.ts` and `public-jobs.ts`. `public-jobs.ts` is 118 kB of state rule tables;
   a project page only needs its own state's rules, which could come from the API.
3. **Done the same day** (`payapps-org-page-alerts-perf-2026-11-30.md`: org page 190,687 -> 159,039 bytes gz).
   **`pages/insurance.tsx` and `pages/documents.tsx` are imported by the org page** for their alert
   boxes (`InsuranceAlert`, `DocumentsAlert`), so the org page still carries both pages
   (insurance 7 kB, its requirements component 4.5 kB, the exhibit reader 7 kB gz). Moving the
   alerts into components would cut another ~20 kB gz from the dashboard.
4. **Prefetch on intent** (the 2026-11-27 list's item 1) is still open.
5. The submittals page grew 2 kB gz (more, smaller chunks after the split); not worth chasing.
