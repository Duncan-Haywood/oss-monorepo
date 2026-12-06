# Retail Pilot Intel

Privacy-first retail analytics for small-format pilot stores (initial target: ~10 m² leather boutique, Italy).

**Not published:** the docs app is passcode-gated and left out of the public site build (`EXCLUDED_SLUGS` in `platform/pages/build.mjs`), so there is no live page on marisstella.app.

**Stack:** TypeScript monorepo (pnpm), TSX documentation site, Node 22+ with built-in SQLite.

## Documentation (TSX)

```bash
pnpm install
pnpm docs:dev      # http://localhost:5173 — private docs (passcode: pilot-docs)
pnpm docs:build    # → apps/docs/dist
pnpm docs:export   # build for one-off HTML (see docs/README.md)
pnpm portal:dev    # http://localhost:5174 — sales demo portal (passcode: atelier-demo)
pnpm portal:build  # → apps/portal/dist
```

Deploy the private docs site to its own free-plan Cloudflare Worker (optionally behind Cloudflare Access) — see `apps/docs/DEPLOY.md`.

### Sales / marketing demo walkthrough

1. Run `pnpm portal:dev` and open http://localhost:5174
2. Passcode: `atelier-demo` (or set `VITE_DEMO_PASSCODE`)
3. Sign in as **Owner** — Business value is first in the nav; ROI banner on Overview
4. Tour order for stakeholders: **Business value** → **Overview** → **Products** (SKU gap) → **Experiments** → **Trust** (privacy gate)
5. Use the **Presenter guide** at the bottom of each page for talking points
6. Optional live Overview KPIs: `pnpm bootstrap`, then `pnpm exec tsx packages/analytics/src/cli.ts serve-kpis` (add `--store <id>` once the database holds more than one store), then `VITE_PILOT_API_URL=http://127.0.0.1:8787 pnpm portal:dev`. Unset the env var to keep illustrative `demoStore` numbers.

Built docs are verified in CI and uploaded as a GitHub Actions artifact. On push to `main`, they are also published to **private GitHub Pages** when enabled (see [Hosting docs](#hosting-docs-private)). Passcode gate + `noindex` by default.

Long-form commercial viability reports live as native TSX JSX in `apps/docs/src/pages/commercial-viability/`.

## Hosting docs (private)

The TSX docs site is a static Vite build (`apps/docs/dist`) with hash-based routing — no server rewrites required.

Production builds gate the site with a passcode (`VITE_DOCS_PASSCODE`, default `pilot-docs`). Local `pnpm docs:dev` skips the gate unless you set `VITE_DOCS_GATE_ENABLED=true`.

### GitHub Pages (recommended, repo-private)

1. **Settings → Pages → Build and deployment:** set **Source** to **GitHub Actions**.
2. **Settings → Pages → Visibility:** set **Private** (requires GitHub Pro, Team, or Enterprise on the account/org).
3. Set repository secret `DOCS_PASSCODE` (recommended for production builds).
4. Push to `main` — workflow `.github/workflows/deploy-docs.yml` builds and deploys automatically.
5. Open the URL under **Settings → Pages** or the `github-pages` environment on the latest workflow run.

Only people with access to this repository can view private Pages. The client passcode adds a second layer for shared links.

### Cloudflare (external stakeholders; replaced Vercel on 2026-11-24)

`apps/docs/wrangler.toml` serves the built docs from a free-plan Cloudflare Worker,
`retail-pilot-intel-docs`, on its workers.dev address. The `deploy-cloudflare` job in
`.github/workflows/priv-retail-pilot-intel-deploy-docs.yml` publishes it on a manual run, or on every
docs push once the repository variable `RETAIL_PILOT_INTEL_DOCS_CLOUDFLARE=true`. For a login in
front of the passcode, add a Cloudflare Access application for that host (free up to 50 users).

### Local / LAN preview

```bash
pnpm docs:build
docker compose up docs   # http://localhost:8080
```

More detail: `apps/docs/DEPLOY.md`, `docs/HOSTING.md`, and `docs/README.md`.

## Quick start

```bash
pnpm install
pnpm bootstrap     # sample edge + POS events → SQLite + report
pnpm run ci        # typecheck, lint, build, bootstrap smoke test
```

## Repository layout

```
apps/docs/              TSX documentation site (Vite/React)
apps/portal/            Sales demo portal (illustrative data, or live KPIs via VITE_PILOT_API_URL)
packages/schemas/       Event types + JSON Schema
packages/edge/          Door-counter CSV import; on-device vision (stub)
packages/pos/           POS CSV import
packages/analytics/     SQLite rollups & reports
scripts/ci.ts           TypeScript CI orchestrator
.github/workflows/      CI + deploy-docs (GitHub Pages)
docker/                 nginx config for private docs serve
```

## What to build first (ROI)

For the Italy leather boutique pilot, delivery order follows **profit impact per euro of build**, not sensor count. **Start at ranks 1–3** (door+POS, desirability gap, upsell) — at the pilot assumptions (€180 to €450 order value, 55% to 70% margin) covering a Core subscription takes about 0.5 to 2.5 extra sales a month.

1. **Door + POS join** — conversion % and revenue per entrant (ranks 1, 4, 5)
2. **SKU desirability gap + upsell** — margin, cash recovery, and AOV (ranks 2–3)
3. **Experiments** — measurable € lift per change (rank 6)
4. **Window / outdoor funnel** — only after in-store baseline is trusted (rank 8)

Full matrix with scores, monthly € math, and payback: `pnpm docs:dev` → **ROI & priorities** (`/roi`).

**Business plan** (market, pricing, unit economics): `pnpm docs:dev` → **Business plan** (`/business-plan`).

**GTM & target customers** (ICP, personas, digital-first channels): `pnpm docs:dev` → **GTM** (`/gtm`).

**Sales demo** (scripted walkthrough + portal guide): `pnpm docs:dev` → **Sales demo** (`/demo`).

## A day's conversion from two exports

A store with a beam, thermal or stereo door counter and a till that exports CSV
gets its conversion rate with no camera and no hand-written JSON:

```bash
pnpm exec tsx packages/edge/src/cli.ts --counter-csv counter-export.csv --date-order dmy
pnpm exec tsx packages/pos/src/cli.ts --file till-export.csv
pnpm exec tsx packages/analytics/src/cli.ts sync
pnpm exec tsx packages/analytics/src/cli.ts report --date 2026-08-19
```

The counter importer (`packages/edge/src/counter-csv.ts`) finds its columns by
name, in English or Italian (`Data;Ora;Ingressi;Uscite` and `date,time,in,out`
both work): one date-time column, or a date plus a time or an hour range
(`09:00-10:00`). Slash dates need `--date-order dmy` or `mdy` and are refused
without it. Times without an offset are the store's (`--tz`, default
Europe/Rome); intervals without an end are `--interval` minutes (default 60).
Counts must be whole numbers; a blank, negative or decimal count is reported,
not read as zero. Re-importing an export replaces its rows rather than adding
them. Two doors are summed; the same door and hour twice is reported. Limits:
it has been run on the fixture in `packages/edge/fixtures/` and the cases in its
tests, not yet on a named vendor's real export, and a 15-minute and an hourly
export of the same day would both be counted.

## Phase 1 (technical)

- Door counts → aggregate entries (no identity): today from a people counter's own CSV export; the indoor camera is still a stub
- POS ingest → normalized `SaleEvent`
- Join funnel → conversion and revenue-per-entry KPIs

## Known gaps

From the quality audit of 2026-11-19 ([`portfolio/quality/audits/2026-11-19-retail-pilot-intel.json`](../../portfolio/quality/audits/2026-11-19-retail-pilot-intel.json)):

- Fixed since the audit: daily KPIs now use the store's local day (Europe/Rome by default, `--tz` to change; 23 h and 25 h on clock-change days) and one store at a time (`--store ID` on `report` and `serve-kpis`). A database holding two stores, or one day's sales in two currencies, gets an error (HTTP 409 from the KPI API) instead of a summed number. Hourly buckets are still not built.
- Fixed since the audit: a negative `unit_price_cents` line is a discount and is netted into its receipt's total; a receipt with any rejected row is reported and not imported (it used to be stored at full price without its bad discount line); a receipt with a negative net total is a refund and is reported, not imported. Revenue is net of in-basket discounts, not of later refunds.
- Fixed since the audit: `pnpm bootstrap` reports its sample entry and sale (`report --include-synthetic`, labelled as a pipeline check); real reports and the KPI API still leave synthetic events out.
- Fixed since the audit: the sales pages count gross profit, not revenue. At the pilot assumptions (€180 to €450 order value, 55% to 70% margin) one sale earns €99 to €315, so Core (€149 to €249 a month) takes about 0.5 to 2.5 extra sales a month (`apps/docs/test/pricing-claims.test.mjs`).
- The door camera is a stub; door counts come from a people counter's CSV export (since 2026-12-04, re-audit defect 0 of [`2026-12-01-retail-pilot-intel-reaudit.json`](../../portfolio/quality/audits/2026-12-01-retail-pilot-intel-reaudit.json)). SKU gap, upsell and experiments are demo data only.
- Fixed 2026-12-01: the privacy page covers Italian workplace camera rules (Statuto dei Lavoratori, art. 4: union agreement or Ispettorato authorisation before a camera that can see staff), guarded by `apps/docs/test/privacy-page.test.mjs`.

From the re-audit of 2026-11-28 ([`portfolio/quality/audits/2026-11-28-retail-pilot-intel-reaudit.json`](../../portfolio/quality/audits/2026-11-28-retail-pilot-intel-reaudit.json)):

- Fixed in the same PR: a POS `closed_at` with no UTC offset is read as the store's wall-clock time (Europe/Rome; `--tz` or `STORE_TZ` on the POS CLI), not the importing server's zone; a currency that is not a three-letter ISO 4217 code is rejected instead of becoming EUR.
- Fixed in the re-audit of 2026-12-01: a semicolon- or tab-delimited export (and Excel's byte-order mark) imports; a header without the required columns gets one issue naming them instead of every row reported "missing"; a malformed JSON file in the inbox is named, left in place and the rest still sync; a day whose clocks change at midnight (Havana, Santiago) starts at the jump, as Python's zoneinfo says.
- Still open: headers must be the English names above and amounts integer cents, so an Italian till's own headers and euro decimals ("285,00") still need mapping before import.

## License

All rights reserved — see [`LICENSE`](LICENSE).
