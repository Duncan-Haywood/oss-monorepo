# cmmc-site: marketing site for the CMMC Level 1/2 + ISO 9001 workspace

Public site for bet #4 in oss-monorepo `portfolio/monetization/bets.md`: a workspace for small defense
and aerospace machine shops to prepare the SSP, POA&M and SPRS score in-house. The product itself is
`apps/cmmc` (built separately); its sibling for the same shops is the job-shop quoting product
(`apps/jobshop-site`, linked at `https://marisstella.app/jobshop`).

Served at `https://marisstella.app/cmmc` by the catalogue build (`platform/pages/cmmc-site.mjs`, every
merge), as static files. **Open since 2026-11-27:** the app is live at `https://cmmc.marisstella.app`, so
every page links "Start free" to its sign-up; Level 1 is free and the paid plans are "not on sale yet"
until checkout is on.

## The launch switch

`src/launch.mjs` holds `APP_URL` (the app's origin; `null` builds the early-access copy) and
`PAID_PLANS_ON`. The build takes `APP_URL` / `PAID_PLANS_ON=1` from the environment when set
(`APP_URL= node src/build.mjs` builds the early-access copy). Open: no early-access pages or form,
sign-up and sign-in links in the header and every call to action, the app's plans on the pricing page
(`src/plans.mjs`, checked against `apps/cmmc/src/shared/plans.ts` by `test/plans.test.mjs`), a privacy
notice for a site that keeps nothing, and the SPRS calculator scored in the browser (`sprs.js`, built
from `src/sprs.mjs` with the data inlined, applied by `src/sprs-page.js`). `test/site.test.mjs` runs
every check on both states. The catalogue refuses to serve the early-access copy, whose form needs this
site's own Worker.

## Layout

| Path | What |
|---|---|
| `src/site.mjs` | Site name, URLs, sibling link, `STATUS_CHECKED`, the source register (`SOURCES`), consent wording |
| `src/pages.mjs` | Page content: home, Level 1 vs 2 explainer, what it does / does not, security, pricing, early access, privacy, utility pages |
| `src/sprs.mjs` | Free SPRS score calculator at `/sprs-score-calculator`: a plain GET form. Behind the Worker it is scored server-side and written into the static page (`applyToPage`); on the static catalogue copy the same file runs in the browser (`sprs.js` + `src/sprs-page.js`). Requirements and point values are read from `apps/cmmc/src/shared/controls/official-text.json` (the official-text extract); rules match `apps/cmmc` `scoring.ts`, and `test/sprs.test.mjs` pins the same worked examples. Result URLs are `noindex`, `no-store`, and nothing is stored |
| `src/poam-rules.mjs` | `/cmmc-poam-eligible-requirements`: all 110 requirements, family by family, with points and whether an open one may sit on a Level 2 POA&M (32 CFR 170.21), from the same data and `POAM_EXCLUDED` as `sprs.mjs`; counts computed, pinned and cross-checked against the calculator's `poamEligible` in `test/poam-rules.test.mjs` |
| `src/level1-requirements.mjs` | `/cmmc-level-1-requirements`: the 15 Level 1 requirements (FAR 52.204-21) word for word, each with its NIST SP 800-171 counterpart, all 59 SP 800-171A objectives read as FCI (32 CFR 170.15(c)(1)(i)), and an example of the evidence a small shop shows (ours, labelled as such); the free Level 1 plan's front door. Mapping mirrors `apps/cmmc/src/shared/controls/level1.ts`, checked by `test/level1-requirements.test.mjs` |
| `src/level2-requirements.mjs` | `/cmmc-level-2-requirements`: all 110 NIST SP 800-171 Rev. 2 requirements word for word, family by family, each with basic/derived, points and its POA&M verdict (from `sprs.mjs` and `poam-rules.mjs`) and all 320 SP 800-171A objectives, plus one example of evidence per family (ours, labelled). Counts pinned in `test/level2-requirements.test.mjs` |
| `src/requirement-pages.mjs` | One page per Level 2 requirement at a flat path (`/ac-l2-3-1-1` for AC.L2-3.1.1; flat because the catalogue rewrites `/cmmc/x` to `./x`): official text and objectives, points and partial credit, POA&M verdict, the Level 1 requirement it serves and its Rev. 3 fate, all from `level2-requirements.mjs`, `sprs.mjs`, `poam-rules.mjs`, `level1-requirements.mjs` and `rev2-vs-rev3.mjs`; family siblings, neighbours and the Level 2 hub linked both ways. `test/requirement-pages.test.mjs` checks every page against those modules |
| `src/level1-requirement-pages.mjs` | One page per Level 1 requirement at the Level 1 page's own anchor slug (`/ac-l1-b-1-i` for AC.L1-b.1.i), the free plan's front door for searches by requirement id: FAR 52.204-21 text, its SP 800-171A objectives read as FCI and the evidence example, all from `level1-requirements.mjs`, and the Level 2 requirements it matches with their points, from `requirement-pages.mjs`. The Level 1 hub and those Level 2 pages link to it. `test/level1-requirement-pages.test.mjs` checks every page against that data |
| `src/rev2-vs-rev3.mjs` | `/nist-800-171-rev-2-vs-rev-3` and the `nist-800-171-rev2-to-rev3-crosswalk.csv` it links, written by `build.mjs`: each of the 110 Rev. 2 requirements (text from official-text.json) with its Rev. 3 fate (kept, or withdrawn and incorporated into / addressed by which Rev. 3 requirement), the 20 requirements new in Rev. 3 and the ones withdrawn numbers moved into, word for word, ODPs shown as "[Assignment: ...]", and 32 CFR 170.14(c)(3) on why CMMC still assesses Rev. 2. Rev. 3 data is `fixtures/nist-800-171r3/rev3-extract.json`, made by `scripts/extract-rev3.mjs` from NIST's OSCAL catalog (usnistgov/oscal-content, read 2026-11-28; file hash and every count pinned in `test/rev2-vs-rev3.test.mjs`) |
| `src/dfars-clauses.mjs` | `/dfars-cybersecurity-clauses`: FAR 52.204-21 and DFARS 252.204-7008, -7012, -7019, -7020, -7021, -7024 and -7025, each as provision or clause, what it asks, the clocks it starts and what flows down. Every quotation is in `QUOTES` and `test/dfars-clauses.test.mjs` finds it word for word in `fixtures/dfars/` (the eCFR versioner API, 2026-11-01 point in time, read 27 Nov 2026; file hashes pinned); the plain readings are ours and the page says so |
| `src/fci-cui.mjs` | `/fci-vs-cui`: FCI vs CUI, the question that sets the CMMC level. FAR 52.204-21, 32 CFR 2002.4 and DFARS 252.204-7012 definitions and the 32 CFR 2002.20 marking rules quoted word for word (`QUOTES`, checked against `fixtures/dfars/` and `fixtures/cui/`, Part 2002 read from the eCFR versioner API on 28 Nov 2026, hashes pinned in `test/fci-cui.test.mjs`), and seven kinds of shop paperwork sorted FCI / CUI / neither / ask, each reading labelled ours and tied to the quotation it rests on |
| `src/cmmc-timeline.mjs` | `/cmmc-timeline`: the four CMMC phases of 32 CFR 170.3(e) word for word, Phase 1 from the DFARS rule's effective date (`fixtures/cmmc/fr-2025-17359.json`, Federal Register API, 10 Nov 2025) and Phases 2 to 4 by the rule's "one calendar year following" (marked as our arithmetic, since Phase 2 is suspended), DFARS 204.7504's November 2028 switch, how long a status lasts (252.204-7021) and what a shop does now. 170.3 is `fixtures/cmmc/cfr-32-170.3.txt` (eCFR versioner API, 2026-11-01 point in time, read 29 Nov 2026; hash pinned in `test/cmmc-timeline.test.mjs`, which also finds every quotation word for word) |
| `src/crm-reader.mjs` | `/cmmc-customer-responsibility-matrix`: what a provider's customer responsibility matrix is under 32 CFR 170.19(c)(2) (table 4 and paragraph (ii), quoted from `apps/cmmc`'s verified `ESP_QUOTES`; the DFARS 7012(b)(2)(ii)(D) line from `fixtures/dfars/`), and a free reader that runs in the browser on the provider's .xlsx or CSV. The reader is `apps/cmmc`'s own `planCrmImport` with the modules it imports, types stripped at build time by `browserCrmModules()` (Node 22.13+ `module.stripTypeScriptTypes`) into flat `crm-lib-*.js` files; `src/crm-page.js` draws the result, `src/crm-summary.mjs` prices it with `sprs.mjs`'s points and writes the CSV. Open builds only (like the calculator). `test/crm-reader.test.mjs` checks the quotes, runs the shipped modules on the example matrix and resolves every browser import |
| `src/cloud-providers.mjs` | `/cmmc-cloud-service-providers`: "Do you need GCC High for CMMC?" DFARS 252.204-7012(b)(2)(ii)(D) (FedRAMP Moderate or equivalent, and the (c)-(g) incident duties) quoted from `fixtures/dfars/`, table 4 to 32 CFR 170.19(c)(2)(i) cell by cell and (c)(2)(ii) on the SSP and CRM, and six common shop services sorted into its rows (our reading). The 170.19 lines are the app's `ESP_QUOTES` (`apps/cmmc/src/shared/service-providers.ts`, read on eCFR 2026-11-26); `test/cloud-providers.test.mjs` fails if any differs by a character, and checks FAR 52.204-21 has no FedRAMP requirement. Names no product as meeting the rule |
| `src/fips.mjs` | `/fips-validated-encryption-cmmc`: requirement 3.13.11 after the FIPS 140-2 sunset. 32 CFR 170.24's partial credit and 170.21(a)(2)(ii)'s POA&M exception, what a CMVP certificate is and what Active, Historical and Revoked mean, all quoted word for word from `fixtures/fips/` (eCFR versioner API and three csrc.nist.gov pages and the SP 800-171 Rev. 2 PDF, read 29 Nov 2026, hashes pinned in `test/fips.test.mjs`); the score table is `sprs.mjs`'s `deduction()`, the five cryptography requirements come from official-text.json, and the place-by-place checklist is ours. It does not say how an assessor treats a Historical module, because no source here does, and names no product as validated |
| `src/assessment-sheet.mjs` | `/cmmc-self-assessment-spreadsheet` and the free `cmmc-level-2-self-assessment.xlsx` it links, written by `build.mjs` (zero-dependency zip, same writer as seller-books-site): 110 requirement rows, Status list, partial credit, per-row points lost and "must close first", a Score sheet with the SPRS score and the status it supports. Rules from `sprs.mjs`/`poam-rules.mjs`; `test/assessment-sheet.test.mjs` recalculates it in LibreOffice (skipped without `soffice`) against `score()`, and `apps/cmmc/test/unit/assessment-sheet-import.test.ts` imports it with the app's own reader |
| `src/poam-template.mjs` | `/cmmc-poam-template` and the free `cmmc-poam-template.xlsx` it links, written by `build.mjs` with `assessment-sheet.mjs`'s zip and cell helpers: a POA&M sheet whose headers are the ones `apps/cmmc` `poam-import.ts` reads, points and the 32 CFR 170.21 verdict per row from `poamVerdict`, a Summary (close-out date, points open, score, verdict) and a Rules sheet the formulas read. `test/poam-template.test.mjs` recalculates it in LibreOffice (skipped without `soffice`); `apps/cmmc/test/unit/poam-template-import.test.ts` imports it with the app's reader |
| `src/gauge-log.mjs` | `/gauge-calibration-log-template` and the free `gauge-calibration-log-template.xlsx` it links, written by `build.mjs` with `assessment-sheet.mjs`'s zip and cell helpers: a Gauge list sheet whose headers are the ones `apps/cmmc` `gauges-import.ts` reads (its type, status, owner and result lists are the app's labels), two worked-out columns the importer ignores (Recalibrate by, EDATE as the app's `nextDue`; State today, the app's `calState`), a Calibrations history sheet with no Description header so the import never picks it, a Summary and a Read me. Formula cells carry an empty cached result so the app's reader sees blank rows as blank. ISO 9001 is named by clause number and heading only. `test/gauge-log.test.mjs` recalculates it in LibreOffice (skipped without `soffice`); `apps/cmmc/test/unit/gauge-log-import.test.ts` imports it with the app's reader |
| `src/ncr-log.mjs` | `/ncr-log-template` and the free `ncr-log-template.xlsx` it links: an NCR log sheet whose headers are the ones `apps/cmmc` `ncr-import.ts` reads (its where-found and disposition lists are the app's labels up to the bracket), two worked-out columns (Status, the app's `ncrStatus`, a column the import finds and never reads as a record; Days open, matching no hint), a Summary (twelve-month counts, open by stage, pieces by disposition) and a Read me. ISO 9001 8.7 named by number and heading only. `test/ncr-log.test.mjs` recalculates it in LibreOffice; `apps/cmmc/test/unit/ncr-log-import.test.ts` imports it with the app's reader |
| `src/supplier-list.mjs` | `/approved-supplier-list-template` and the free `approved-supplier-list-template.xlsx` it links: a Supplier list sheet whose CMMC headers are the ones `apps/cmmc` `suppliers-import.ts` reads (its level and status lists are the app's labels) and whose ISO 9001 8.4 columns (approval, basis, certificate, re-evaluation) match none of its hints, four worked-out columns (Re-evaluate by; Approval check today; Current through, the app's `supplierCurrency`; Flow-down check today, in `supplierIssues`' order), a Summary and a Read me. `test/supplier-list.test.mjs` recalculates it in LibreOffice; `apps/cmmc/test/unit/supplier-list-import.test.ts` imports it with the app's reader |
| `src/visitor-log.mjs` | `/cmmc-visitor-log-template` and the free `cmmc-visitor-log-template.xlsx` it links: a Visitor log and an Access devices sheet for PE.L1-b.1.ix (3.10.3-3.10.5), each with a worked-out Check column, a Summary and a Read me that maps the six SP 800-171A objectives (read from `apps/cmmc` `official-text.json`) to the sheet that shows each. No app import: it is kept as evidence on the requirement. `level1-requirement-pages.mjs` links it from `/pe-l1-b-1-ix`. `test/visitor-log.test.mjs` recalculates it in LibreOffice |
| `src/incident-plan.mjs` | `/cmmc-incident-response-plan-template` and the free `cmmc-incident-response-plan-template.xlsx`: a Plan sheet (lead, deputy, DIBNet reporter, medium assurance certificate holder and expiry, internal officials, external authorities prefilled with what DFARS 7012 names, test interval, approval, and a procedure per 3.6.1 activity), Contacts, Tests (one row per tabletop or other test), a Summary (gaps that stop approval, last and next test) and a Read me mapping the 14 SP 800-171A objectives for 3.6.1-3.6.3. Phases, test kinds and default authorities are `apps/cmmc/src/shared/incident-response.ts`, checked character for character; the nine DFARS 7012 quotations are checked against `fixtures/dfars/`. `requirement-pages.mjs` links it from `/ir-l2-3-6-1` to `-3`. `test/incident-plan.test.mjs` recalculates it in LibreOffice |
| `src/risk-assessment.mjs` | `/cmmc-risk-assessment-template` and the free `cmmc-risk-assessment-template.xlsx` it links: a Risks register (likelihood x impact on a three-step scale, ours, owner, response, action, acceptance, last assessed), a Vulnerabilities list (severity, a worked-out Fix by from the Settings windows, fix date, rescan, the Risk ID of an accepted finding), a Scans log (scheduled or for a new vulnerability; systems, applications or both), a Settings sheet holding the frequencies SP 800-171A asks to be defined (12 months, 30 days and 15/30/90/180-day fix windows, our defaults), a Summary and a Read me mapping the nine SP 800-171A objectives for 3.11.1-3.11.3 from `official-text.json`. Points and POA&M verdicts on the page come from `sprs.mjs` and `poam-rules.mjs`. Linked from `/ra-l2-3-11-1` to `-3` and home. No app import. `test/risk-assessment.test.mjs` recalculates it in LibreOffice |
| `src/training-records.mjs` | `/cmmc-training-records-template` and the free `cmmc-training-records-template.xlsx` it links: a People sheet whose first nineteen headers are `apps/cmmc` `personnelCsv`'s export header word for word (so `personnel-import.ts` reads each to its field and skips the "Next due" columns), a worked-out Next due per training (the Summary's interval, default `DEFAULT_REFRESH_MONTHS`) and Check today in `checkPersonnel`'s order, a Summary per requirement (3.2.1-3.2.3, 3.9.1-3.9.2) and a Read me mapping the SP 800-171A objectives from `official-text.json`. Linked from the five AT/PS requirement pages. `test/training-records.test.mjs` recalculates it in LibreOffice; `apps/cmmc/test/unit/training-records-import.test.ts` imports it with the app's reader |
| `src/asset-inventory.mjs` | `/cmmc-asset-inventory-template` and the free `cmmc-asset-inventory-template.xlsx` it links: an Asset list sheet whose imported headers are `apps/cmmc` `assetsCsv`'s export header in order (its category and specialized-kind lists are the app's labels, read back by `assets-import.ts`), four columns of its own the import skips (make and model, software or firmware version and last reviewed for 3.4.1, on the network diagram for table 3), a Check today in `checkInventory`'s order, a Summary per category and a Read me with 32 CFR 170.19 table 3 word for word (the app's `CATEGORY_INFO`, checked character for character) and the 3.4.1 objectives from `official-text.json`. Linked from home, what it does and `/cm-l2-3-4-1`. `test/asset-inventory.test.mjs` recalculates it in LibreOffice; `apps/cmmc/test/unit/asset-inventory-import.test.ts` imports it with the app's reader |
| `src/itar-cmmc.mjs` | `/itar-vs-cmmc`: ITAR vs CMMC, who may receive technical data vs how the systems protect it. 22 CFR 120.33, 120.50, 120.54 (the end-to-end encryption carve-out), 120.56, 120.62, 120.63 and 122.1 (registration, even for a manufacturer that never exports), 15 CFR 734.13 and 734.18, and the CUI Registry's Export Controlled category quoted word for word from `fixtures/itar/` (read 29 Nov 2026, hashes pinned in `test/itar-cmmc.test.mjs`, with DFARS 7012 from `fixtures/dfars/`); a seven-row comparison and seven NIST SP 800-171 requirements where the two meet, each linked to its requirement page, all labelled our reading. Classifies nothing and names no product |
| `src/compare.mjs` | `/cmmc-compliance-software-compared`: a spreadsheet, this workspace, FutureFeed, PreVeil Pass, Cuick Trac, Project Spectrum and a consultant, each vendor price cited to its own page read on `COMPARE_CHECKED` ("quote only" where none is published), "two different jobs" (keeping CUI vs the paperwork) and where another option is the better buy. Our prices come from `plans.mjs`; `test/compare.test.mjs` refuses an uncited $ figure and recomputes the derived "about $183/mo" and "$2,200–$5,400 a year" |
| `src/self-vs-c3pao.mjs` | `/cmmc-self-assessment-vs-c3pao`: Level 2 (Self) vs Level 2 (C3PAO), row by row (`ROWS`): who assesses, method and scoring, where results go, what they record, the conditional status, the closeout, the re-evaluation window, evidence and hashing, how long a status lasts, affirmation and what each also covers, each side in 32 CFR 170.16 / 170.17 / 170.21 word for word with our one-line difference; which one a contract asks for (DFARS 252.204-7021(d)(1), 32 CFR 170.3(d) and (e)), when a status is current (7021(a)) and a preparation checklist (ours). Every quotation is in `QUOTES` and `test/self-vs-c3pao.test.mjs` finds it in the saved texts (`fixtures/cfr170/`, `fips/`, `cmmc/`, `dfars/`, hashes pinned), checks that rows marked "the same" differ only in who acts, and that what the page says 170.16 lacks (re-evaluation, hashing, a findings report) is absent from it |
| `src/sprs-submit.mjs` | `/how-to-submit-sprs-score`: getting a score into SPRS, step by step: the PIEE account and SPRS Cyber Vendor User role, a NIST SP 800-171 Basic Assessment (or the DFARS 7019 email route), a CMMC Level 1 or Level 2 self-assessment, and the affirming official. Every quotation is in `QUOTES` and `test/sprs-submit.test.mjs` finds it word for word in `fixtures/sprs/` (DoD SPRS guide texts, downloaded 28 Nov 2026, hashes pinned; PDF hashes in `fixtures/sprs/README.md`) or the DFARS 7019 fixture; the steps are our wording |
| `src/artifact-hashes.mjs` | `/cmmc-artifact-hashing`: the artifact hash list a C3PAO uploads to eMASS (32 CFR 170.17(c)(4)) and the six-year retention (170.16(c)(4), 170.17(c)(4)), every quotation in `QUOTES` found word for word by `test/artifact-hashes.test.mjs` in `fixtures/cfr170/` (eCFR versioner API, 2026-11-01 point in time, read 29 Nov 2026; hashes pinned). A free hasher (open builds only): `src/artifact-hash-page.js` reads the chosen files or folder in the browser, hashes each with Web Crypto SHA-256 and offers the list as CSV (formula cells neutralised; its first three columns are the app's `ARTIFACT_CSV_HEADER`, checked by the test) and a `sha256sum -c` file; nothing is uploaded or stored. Pure helpers in `src/artifact-hash-lib.mjs`, copied beside the page as `artifact-hash-lib.js` |
| `src/build.mjs` | Zero-dependency static build to `dist/`: HTML per page (canonical, OG, JSON-LD), `sitemap.xml`, `robots.txt` (AI crawlers named), `llms.txt`, `llms-full.txt` |
| `assets/shot-*.webp` | Stills of the real app on the home page (open build only), listed with size and alt text in `SHOTS` (`src/pages.mjs`) and copied flat beside the pages. Retake with `node scripts/stills.mjs` in `apps/cmmc` against `pnpm dev` on a fresh local D1: it records an invented shop's Level 2 assessment through the app's API and asserts the score before each shot; `test/site.test.mjs` checks each file's size against `SHOTS` |
| `src/worker.mjs` | Worker entry (default export only; workerd treats named exports as entrypoints) |
| `src/early-access.mjs` | Base-path routing, security headers, double opt-in list in D1 (same design as grants' newsletter) |
| `migrations/` | D1 schema for `early_access_signups` |
| `docs/PRICING.md` | Proposed tiers, competitor anchors, cost floor, owner decision |
| `docs/CLAIMS.md` | What the copy may never say, and how the CMMC status was checked |

Conventions follow `apps/grants`' marketing site (`docs/SEO.md` there): honest copy, one route list behind
pages + sitemap + llms.txt, AI crawlers named in robots.txt, no ratings in structured data. Like the other
non-grants apps it has no `package.json` and no dependencies; the root biome config lints it.

## Commands (from `apps/cmmc-site`)

```bash
node src/build.mjs                       # build dist/ (env SITE_URL, BASE_PATH to override)
node --test test/*.test.mjs              # build/SEO/claims tests + Worker tests (node:sqlite fake D1)
pnpm exec biome check --write .          # lint/format (from the repo root: apps/cmmc-site)
```

Local run (wrangler from grants' install):

```bash
node src/build.mjs
../grants/node_modules/.bin/wrangler d1 migrations apply cmmc-site --local
../grants/node_modules/.bin/wrangler dev --var TOKEN_SECRET:dev --var IP_HASH_SALT:dev
# http://localhost:8787/cmmc/
```

## Early-access flow (double opt-in)

1. `POST /cmmc/api/early-access` (plain HTML form, no JavaScript): validates email + consent, honeypot,
   per-address resend limit (10 min, 5/day) and per-IP limit (10 new sign-ups/hour, salted IP hash).
   Always answers 303 → `/early-access/check-email`, whatever the address's state.
2. One transactional email (Cloudflare Email Service binding `EMAIL`) with the confirm link (7 days,
   only its SHA-256 stored) and a leave link (HMAC with `TOKEN_SECRET`, not stored).
3. Confirm and leave links open a page with a button; the change happens on POST, so link scanners
   cannot confirm or delete.
4. A daily Durable Object alarm (`src/purge-clock.mjs`, not a cron trigger: the account has 5) deletes never-confirmed rows after 30 days.

No email address or token is ever logged.

## Owner console API

`GET /cmmc/api/admin/metrics?days=30` (total, confirmed, by day, by source page) and
`GET /cmmc/api/admin/accounts?limit=50` (newest sign-ups: email, source page, confirmed, date) serve the owner
console (`apps/admin`) in the `packages/admin-metrics` contract (`src/admin.mjs`, which imports that
package's TypeScript source; Node ≥ 22.18 and wrangler both load it). They answer only
`Authorization: Bearer <ADMIN_SERVICE_TOKEN>`, a Worker secret of at least 32 characters set by the
`set-admins` workflow and never committed; unset, they are closed. They work without `TOKEN_SECRET`. Every
read writes a row to `admin_audit_log` (`migrations/0002_admin_audit_log.sql`). There is no unsubscribed
count: leaving deletes the row. `ADMIN_METRICS_TOKEN` (same rules) is the agents' read-only credential: `/metrics` only; `/accounts` answers 403.

## Deploy (owner)

Not needed while the site is open: the catalogue serves the static copy. The Worker below is only
for the early-access copy (its list form and server-side calculator). To deploy it by hand:

1. `wrangler d1 create cmmc-site`, put the id in `wrangler.jsonc`, then
   `wrangler d1 migrations apply cmmc-site --remote`.
2. Onboard the sender domain for Cloudflare Email Service (grants: `scripts/email-sending.mjs`) and set
   `EMAIL_FROM` in `wrangler.jsonc`.
3. `wrangler secret put TOKEN_SECRET` and `wrangler secret put IP_HASH_SALT` (random, 32+ bytes).
   Without `TOKEN_SECRET` the sign-up endpoint answers 503. Optional: `ADMIN_SERVICE_TOKEN`, `ADMIN_METRICS_TOKEN` (above).
4. `node src/build.mjs && wrangler deploy`. The route is `marisstella.app/cmmc*`.
5. Add `/cmmc/api/` and `/cmmc/early-access/` disallow lines and `/cmmc/sitemap.xml` to the host's root
   `robots.txt` (built in oss-monorepo `platform/pages/build.mjs`, `HOSTED_APPS`).

Before launch: click through every source in `src/site.mjs` (direct fetches were blocked when this was
written; facts were confirmed through search) and confirm the `apps/jobshop-site` URL.
