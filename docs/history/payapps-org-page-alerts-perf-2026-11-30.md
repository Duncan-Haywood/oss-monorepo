# PayApps dashboard: the compliance alerts stop pulling in three whole pages (perf, 2026-11-30)

Bet #1 (`portfolio/monetization/bets.md`). The org dashboard is the first page a new subscriber
reaches after signing in. Item 3 of the "not changed" list in
`payapps-project-page-perf-2026-11-30.md` said it still downloaded the insurance and documents
pages for their one-line alert boxes. It also downloaded the subcontractors' insurance page for a
third one.

## Reading (before)

`pnpm build` in `ventures/payapps/apps/payapps` on main at `2551c780c`, then
`node platform/perf/route-closure.mjs dist/client/assets` (new in this PR; the earlier pass did
the same sum by hand): for each route chunk the entry loads with `import()`, the gzip -9 bytes of
its whole static import closure, entry included.

`org`: **190,687 bytes gz**. Beyond the entry's 119,295 it added the insurance page, the documents
page, the sub-insurance page and what they import: the insurance-exhibit reader, insurance
requirements (component and rules), the renewal-email builders, attachments, follow-up email.

`pages/org.tsx` imported `InsuranceAlert`, `DocumentsAlert` and `SubInsuranceAlert` from the three
page modules, so each page and its whole closure became a static dependency of the dashboard.

## Change

- New `src/client/components/compliance-alerts.tsx` holds the three alerts and what they use: the
  three list queries (`insuranceQuery`, `documentsQuery`, `subCertificatesQuery`) and the two
  status wordings (`statusText`, `documentStatusText`), moved verbatim.
- The three pages import them from there and re-export them, so every existing import (pay
  application, tests) still resolves to the same functions.
- `pages/org.tsx` imports the alerts from the component.
- `test/unit/org-page-imports.test.ts` pins both: the org page imports no other page module, and
  each page's re-export is the same function as the component's.

## After

Same build and command on the branch:

| route | before | after | change |
| --- | ---: | ---: | ---: |
| org (dashboard after sign-in) | 190,687 | 159,039 | **-31,648 (-16.6%)** |
| insurance | 158,792 | 159,967 | +1,175 (one more small chunk) |
| documents | 151,816 | 153,010 | +1,194 |
| sub-insurance | 124,786 | 125,576 | +790 |
| pay-app | 214,858 | 215,869 | +1,011 |
| every other route | | | +2 to +8 bytes |
| all scripts | 544,038 (64 files) | 544,443 (65 files) | +405 |

The bytes a dashboard visit downloads drop by a sixth; the pages that show the alerts' sources pay
about 1 kB each for the extra chunk request.

Verification: `pnpm typecheck` clean; `biome check .` no errors; `pnpm test:unit` 196 files,
2,038 tests passed (4 skipped, as on main), including `insurance-note.test.tsx` and
`documents-note.test.tsx`, which render the moved alerts through the pages' re-exports.

## Not changed (ranked, for the next run)

1. **The org page still carries `components/rfis.tsx` and the `rfi`,
   `lower-tier-waivers` and `follow-up-email` chunks** for `OverdueRfisAlert` and
   `LowerTierToChaseAlert`. Same pattern as here: the alert lives in the same module as the panel.
   Expect a few kB gz each; check with `route-closure.mjs org` before and after.
2. **The service worker precaches every script on the first visit** (item 1 of the earlier list,
   still open; it changes offline behaviour).
3. **The pay application route (215 kB gz) imports the insurance and documents pages** for
   `PayAppInsuranceNote`, `InsuranceBackupOffer` and the documents equivalents. Moving those into
   components would cut the pay-app route by roughly the same 30 kB, but the pay-app page is
   reached after the dashboard, so it is second priority.
