# Seller Books: marketing site + early-access list

> **Provisional product name.** "Seller Books" is a working name (it matches the sibling app
> `apps/seller-books`). It has not been checked for trademark or domain conflicts. Change it in one
> place, `SITE_NAME` in `src/content.mjs`, plus the favicon title and `wrangler.jsonc` `EMAIL_FROM`.

Marketing site for bet #5 (reseller profit and Schedule C books; oss-monorepo
`portfolio/monetization/bets.md`): true profit across eBay, Poshmark, Mercari, Whatnot, Depop and
Etsy — fees, cost of goods, mileage, a Schedule C worksheet. The product is built separately in
`apps/seller-books`; this app only explains it and runs the early-access list.

## What's here

| Path | What |
| --- | --- |
| `src/content.mjs` | Every word that matters: name, summary, platforms, features, Schedule C lines, tiers, FAQ |
| `src/pages.mjs`, `src/html.mjs` | Page bodies and the shared HTML shell (title, description, canonical, OG/Twitter, JSON-LD) |
| `build.mjs` | Prerenders `dist/`: pages, `sitemap.xml`, `robots.txt` (AI crawlers named), `llms.txt`, `llms-full.txt`, `_headers` |
| `src/worker.mjs` | Cloudflare Worker: static assets + `/seller-books/api/early-access/*` |
| `src/early-access.mjs`, `migrations/` | Double opt-in list on D1 (docs/EARLY_ACCESS.md) |
| `src/inventory-sheet.mjs` | The free inventory spreadsheet (`.xlsx`, written by `build.mjs`, nothing committed): the app's sourcing-sheet import columns, profit per sale, a Year summary of Part III lines 35, 36 and 41. `test/inventory-sheet.test.mjs` checks the headers against the importer's source and, where `soffice` is installed, recalculates the example in LibreOffice |
| `docs/PRICING.md` | Proposed tiers and the reasoning |

Pages: `/` · `/platforms` + one per platform · `/schedule-c-worksheet` · `/1099-k` · `/personal-items-or-business` · `/facebook-marketplace-taxes` · `/poshmark-taxes` · `/whatnot-taxes` · `/stockx-taxes` · `/etsy-taxes` · `/depop-taxes` · `/offerup-taxes` (local cash pickups and shipped sales: the app's invented sheet of shipped OfferUp sales through the column-mapped import, plus one cash sale typed in, worked to Schedule C; the 1099-K counts only shipped sales) · `/vinted-taxes` (no selling fee: the Vinted fee is the buyer's, so the app's invented Vinted sheet, run through the column-mapped import, books nothing on line 10 and the fee column is not suggested as a fee) · `/paypal-taxes` (goods and services or friends and family, the importer's PayPal fixture worked to Schedule C) · `/venmo-taxes` (the importer's Venmo statement fixture worked to Schedule C, fees checked against the statement's own total) · `/zelle-taxes` (no 1099-K from Zelle; an invented September's Zelle deposits run through the app's own deposit check in three steps, `test/zelle-taxes.test.mjs`) · `/square-taxes` (market and pop-up sales: the importer's Square Transactions CSV fixture worked to Schedule C, sales tax and gift cards kept apart) · `/cost-of-goods-sold` · `/storage-unit-taxes` (storage unit, pallet and bins lots: an invented unit's cost split evenly and by expected price through the app's own `allocateLotCost`, `test/storage-unit-taxes.test.mjs`) · `/trading-card-taxes` (sports and Pokémon cards: a collection sold off or cards flipped; an invented hobby box split evenly and by expected price through `allocateLotCost`, and a break's whole box as cost of goods, `test/trading-card-taxes.test.mjs`) · `/unsold-inventory` (stock that sits unsold, breaks, is donated or kept for yourself: an invented year's seven items through the app's own `buildScheduleC`, marked and unmarked, with Publications 526, 334 and 538 quoted, `test/unsold-inventory.test.mjs`) · `/ticket-resale-taxes` (StubHub, SeatGeek and season tickets: an invented ten-game package split per game through `allocateLotCost` and sold as personal capital gains, and an invented broker's year, its sales the app's `ticket-resale-sales.csv` through the column-mapped import, through `buildScheduleC` with an expired pair written off; no ticket site quoted, no fee rate stated, `test/ticket-resale-taxes.test.mjs`) · `/thrift-flipping-taxes` (thrift hauls and bins trips: an invented 2026, two hauls split by expected price through `allocateLotCost`, a piece kept for yourself out of line 36, four sourcing trips priced by `priceMileage` at 2026's two rates, the year through `buildScheduleC`; no thrift chain quoted, fees invented, `test/thrift-flipping-taxes.test.mjs`) · `/estate-sale-flipping-taxes` (three sellers, one search: your own garage sale (personal, off Schedule C), a parent's things sold at their estate sale (IRC § 1014 basis at the date of death, stated as the gift-vs-inherit-basis-calculator states it), and a flipper buying to resell; an invented 2026, a last-day box split evenly and an online estate auction lot (bid, buyer's premium and sales tax) split by expected price through `allocateLotCost`, a rug kept out of line 36, two garage sale finds, four trips through `priceMileage`, the year through `buildScheduleC`; no estate sale company or auction site named, every rate invented, `test/estate-sale-flipping-taxes.test.mjs`) · `/furniture-flipping-taxes` (refinishing: an invented 2026, six pieces with materials and a hauler in each piece's cost and one unsold at year end, Publication 334 on lines 37, 38, 39 and 41 quoted, the year through `priceMileage` and `buildScheduleC`, `test/furniture-flipping-taxes.test.mjs`) · `/vintage-clothing-reseller-taxes` (an invented 2026: a wholesale bale and its freight split by expected price, mending on line 38, a piece kept to wear out of line 36, two pieces unsold at year end; the year through `allocateLotCost`, `priceMileage` and `buildScheduleC`) · `/book-flipping-taxes` (library bag sales and FBA stock: an invented 2026, a $10 bag split evenly through `allocateLotCost`, books at Amazon's warehouse on December 31 kept on line 41 under Publication 538's inventory list, two recycled books in cost of goods sold, one kept out of line 36, a scouting app on line 27b, the year through `buildScheduleC`; no marketplace or app quoted, fees invented, `test/book-flipping-taxes.test.mjs`) · `/consignment-taxes` (consignors: the sale price on line 1 and the shop's split on line 10, not the check; pieces still on the shop's rail on December 31 in line 41 under Publication 538's possession rule as quoted on the book page; a piece the shop donates under the agreement out of stock with no charitable deduction the same year, Publication 526 as quoted on the unsold-inventory page; an invented 2026 of six pieces at a shop keeping 40% through the app's `buildScheduleC` and `listDonations`; the other side, selling for others, named and sent to a preparer with no rule stated, since irs.gov was not reachable; `test/consignment-taxes.test.mjs`) · `/retail-arbitrage-taxes` (store receipts with sales tax and a coupon: an invented 2026, three receipts shared by shelf price through the app's `allocateLotCost` "receipt" split, a return, an item kept out of line 36, one unsold, the year through `priceMileage` and `buildScheduleC`; Publication 334 on sales tax, trade discounts, purchase returns and withdrawals quoted; tax rate and fees invented, `test/retail-arbitrage-taxes.test.mjs`) · `/sneaker-reselling-taxes` (sneakerheads as collectors and resellers: an invented 2026, a release receipt with a pair to flip and a pair to wear shared by retail price through the app's `allocateLotCost` "receipt" split, the worn pair out of line 36, two StockX sales at the Level 1 rates the StockX page quotes (`stockxFees`), an eBay sale with an invented fee, a cash sale, one pair unsold, three trips through `priceMileage`, the year through `buildScheduleC`; a closet pair sold at a loss kept off Schedule C; Publication 334 as quoted on the retail arbitrage page, no new outside source, no eBay sneaker rate stated, `test/sneaker-reselling-taxes.test.mjs`) · `/shipping-costs` (shipping in four places: the buyer's shipping on line 1, labels on line 27b, mailers on line 22, freight in on stock in Part III line 39; an invented 2026, a wholesale box with its freight split evenly through the site's `splitLot`, three sales including a free-shipping one and a counter label, one jacket unsold carrying its freight share into line 41, the year through the app's `buildScheduleC`; Publication 334's freight-in sentence as already quoted on the furniture page, no new outside source, every amount invented, `test/shipping-costs.test.mjs`) · `/year-end-inventory-count` (the December 31 shelf count: an invented shop's seven items through the app's own `expectedOnCount`, `matchCode`, `summariseCount` and `countEffect`, and Part III through `buildScheduleC` before and after the count, two items written off and one kept; the count sheet's columns checked against `COUNT_SHEET_HEADER`; no new outside source, `test/year-end-inventory-count.test.mjs`) · `/reseller-inventory-spreadsheet` (with the two `.xlsx` downloads) · `/mileage-deduction` · `/home-office-and-equipment` · `/reseller-tax-deductions` · `/reseller-sales-tax` (who collects: the SSTGB state chart, resale certificates) · `/quarterly-estimated-tax` · `/reseller-tax-calendar` (every federal date of a reseller's year, from the December 31 count to the next January's payment, worked out to the business day by `src/tax-calendar.mjs` (the app's own 1040-ES date rule, ported and checked against `due-dates.ts`), with `reseller-tax-calendar-2027.ics` written by `build.mjs`; `test/tax-calendar.test.mjs`) · `/self-employment-tax` (Schedule SE line by line from the 2026 form, worked at six profits and with a W-2 job through the app's own `selfEmploymentTax`, `test/self-employment-tax.test.mjs`) · `/qbi-deduction` (the 20% qualified business income deduction on reselling profit: 2026 thresholds and phase-in ranges from Rev. Proc. 2025-32, the $400 minimum, what counts as QBI and the loss carryforward from the Form 8995 instructions; worked at seven profits and two W-2 cases through the app's own `yearTax`, showing that with no other income the taxable-income cap always binds, `test/qbi-deduction.test.mjs`) · `/reseller-llc` (do I need an LLC to resell: a one-owner LLC with no election is disregarded and still files Schedule C with the same self-employment tax, the W-9 takes the owner's SSN or EIN, no EIN without employees or excise tax, two members or spouses outside community property states are a partnership, the S corporation reasonable-compensation rule, California's $800 annual LLC tax as the one state figure; every rule quoted from the IRS and Franchise Tax Board pages read 2026-12-01, the worked $20,000 profit's $2,825.91 through the app's own `selfEmploymentTax`, `test/reseller-llc.test.mjs`) · `/reseller-startup-costs` (starting a reselling business: what was spent before the first sale sorted three ways, stock (Part III, Publication 334), equipment (Publication 583) and startup costs (the $5,000 election and 180 months quoted from the 2025 Schedule C and Form 4562 instructions, IRS Tax Tip 2021-166 marked historical); an invented first year through the app's own `buildScheduleC` with its new `startupCosts` input, a $7,200 and a $53,000 case through `startupCostsForYear`, `test/reseller-startup-costs.test.mjs`) · `/irs-cp2000-letter` (the IRS letter a 1099-K mismatch brings: quoted from the IRS CP2000 page, "IRS audits", "Understanding your Form 1099-K" and Publication 556 read 2026-12-06; an invented year whose gap is refunds, fees and labels, run through the app's own `reconcile1099k` and `buildScheduleC`, `test/irs-cp2000-letter.test.mjs`) · `/reseller-business-loss` (a loss year: line 31 below zero brings line 32 (at risk) onto the worksheet and a warning naming Form 461 and the hobby presumption, quoted from the 2025 Schedule C instructions, Publication 334 and 26 U.S.C. 183(d) read 2026-12-02; an invented first year through the app's own `buildScheduleC`, `test/reseller-business-loss.test.mjs`) · `/quickbooks-for-resellers` (recording marketplace sales in QuickBooks: a bank feed of net payouts against the platforms' own reports, and the summary journal per platform per month through a clearing account; an invented March on eBay and Poshmark through the app's own `buildJournal` and `journalCsvRows`, the CSV rows on the page row for row, no Intuit plan or price quoted, `test/quickbooks-for-resellers.test.mjs`) · `/compare` (the alternatives, each price with its source) · `/seller-ledger-alternative` (Seller Ledger side by side, each fact linked to its dated source, where each fits; `test/seller-ledger-alternative.test.mjs`) · `/a2x-alternative` (A2X, a connector that posts payouts into QuickBooks or Xero, side by side with the app, which keeps the books itself; A2X's entry plans and channels from its own pricing and cost-of-goods pages, read through search excerpts 2026-11-30 and linked; the app's QuickBooks Online journal CSV described as a file to import, checked against `journal.ts`; `test/a2x-alternative.test.mjs`) · `/link-my-books-alternative` (Link My Books, a connector that posts settlements into Xero or QuickBooks, side by side with the app; its price range, channels per plan and cost-of-goods posting from its pricing page, two help-centre articles and Capterra, read through search excerpts 2026-11-30 and linked; order caps per tier not quoted because the excerpts disagree; `test/link-my-books-alternative.test.mjs`) · `/pricing` · `/faq` ·
`/early-access` · `/privacy` · `/terms`, `/refunds`, `/acceptable-use` (the app's own `docs/legal/*.md`, read at build time by `src/legal.mjs` and rendered by `src/markdown.mjs`, for Paddle's website review; `test/legal.test.mjs`) (all under `/seller-books`).

Conventions follow apps/grants' marketing site (`apps/grants/docs/SEO.md`, `EMAIL_MARKETING.md`):
per-page meta + JSON-LD (WebPage, BreadcrumbList, FAQPage, SoftwareApplication without offers or
ratings), llms.txt in llmstxt.org format, the same AI crawler list, a strict CSP, double opt-in with
hashed tokens and a salted IP hash. Unlike grants it ships no JavaScript at all (CSP `script-src 'none'`)
and has no dependencies: plain ESM, `node --test`, Wrangler only to run/deploy.

## Commands (from this directory)

```bash
node build.mjs                          # → dist/
node --test "test/*.test.mjs"           # build/SEO/honesty checks + early-access integration tests
pnpm -w exec biome check apps/seller-books-site
```

Local run (Wrangler from apps/grants' install; no new dependency):

```bash
W=../grants/node_modules/.bin/wrangler
node build.mjs && $W d1 migrations apply seller-books-site --local
$W dev --var SITE_URL:http://localhost:8787/seller-books   # http://localhost:8787/seller-books/
```

Without a `TOKEN_SECRET` and outside production a development secret is used; local `send_email`
writes the message to `.wrangler/tmp/email/`.

## Copy rules (tests enforce most of them: `test/site.test.mjs`)

- One switch, `APP_URL` (with `PAID_PLANS_ON`) in `src/launch.mjs` or the build's env, sets the status
  everywhere: header, footer, every page's closing call to action, the FAQ's availability and price
  answers, the pricing page and `llms.txt`. Before launch (`null`) the site is **early access**: the
  list form, "proposed" prices, nothing sold. Since 2026-11-27 it is set to
  `https://seller-books.marisstella.app` (the app is live there; `../../DEPLOY.md`): every page says
  **open now, free for one platform and up to 25 orders a month**, buttons go to
  `<APP_URL>/signup?from=seller-books-site/<page>`, `/early-access` stays (noindex) for old links, and
  paid plans read "not on sale yet" until `PAID_PLANS_ON`. `normaliseAppUrl` refuses a `workers.dev`
  address (its subdomain names the Cloudflare account), plain http or a path, so a wrong value fails the
  build. `test/launch.test.mjs` builds all three states.
- The pricing page's plans are the app's own: `test/launch.test.mjs` reads
  `apps/seller-books/src/shared/plans.ts` and fails if a price, annual price, order allowance, platform
  limit or feature line differs. Change the app first, then `src/content.mjs`.
- No testimonials, ratings, user counts or savings claims. The one worked example is labelled invented.
- Not tax advice (said on every page). 1099-K only as fact: federal threshold over $20,000 and more
  than 200 transactions, some states lower; never as a scare.
- No platform fee percentages: they change and differ by category. The product reads the fees each
  seller was actually charged.

## Owner console API

`GET /seller-books/api/admin/metrics?days=30` (total, confirmed, unsubscribed, by day, by source page) and
`GET /seller-books/api/admin/accounts?limit=50` (newest sign-ups: email, source page, confirmed, date) serve
the owner console (`apps/admin`) in the `packages/admin-metrics` contract (`src/admin.mjs`, which imports
that package's TypeScript source; Node ≥ 22.18 and wrangler both load it). They answer only
`Authorization: Bearer <ADMIN_SERVICE_TOKEN>`, a Worker secret of at least 32 characters, never committed;
unset, they are closed. Every read writes a row to `admin_audit_log` (`migrations/0002_admin_audit_log.sql`).
Unsubscribed rows stay as suppression records, so they count in `total` and `unsubscribed`. `ADMIN_METRICS_TOKEN` (same rules) is the agents' read-only credential: `/metrics` only; `/accounts` answers 403.

## Hosting and launch checklist

Since 2026-11-27 (seller-books-site-served) the catalogue build serves the open copy at
`https://marisstella.app/seller-books/`: `platform/pages/seller-books-site.mjs` runs this app's
`build()` into a scratch directory on every catalogue build and copies the pages in (no committed
export, so nothing can drift), with root-relative links made relative, `404.html` and `_headers` left
out, its sitemap in the host's sitemap index, and the online sellers page
(`/industries/online-sellers/`) linking it. `platform/pages/check.mjs` holds every page to the
"no warranty" disclaimer the footer now carries. The early-access list API still needs this Worker,
which is not deployed; the open copy has no form, so the static copy needs none of it.

The Worker checklist below applies only if the early-access list is ever wanted again.


Intended URL `https://marisstella.app/seller-books` (provisional, like grants at `/grants`). Before launch:

- [ ] Confirm the product name; update `SITE_NAME`.
- [ ] Route `marisstella.app/seller-books*` to this Worker, and add its disallow + sitemap lines to the
      host root `robots.txt` (built by the portfolio site in oss-monorepo; see apps/grants/docs/SEO.md).
- [ ] `wrangler secret put TOKEN_SECRET`; set `APP_ENV=production` (fails closed without the secret).
- [ ] Optional: `ADMIN_SERVICE_TOKEN`, `ADMIN_METRICS_TOKEN` for the owner console (set by the `set-admins` workflow; below).
- [ ] Onboard the sender domain for Cloudflare Email Service and set a real `EMAIL_FROM`.
- [ ] `wrangler d1 migrations apply seller-books-site --remote`.
- [ ] Reconcile docs/PRICING.md competitor figures with bets.md and the vendors' own pages.
- [ ] CI: no workflow yet; add one running build + tests (and a deploy job) when it goes live.
