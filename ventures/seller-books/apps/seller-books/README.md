# Seller Books

Profit and Schedule C books for resellers on eBay, Poshmark, Mercari, Whatnot, Depop, Etsy, Shopify,
Amazon (FBA or shipped yourself), TikTok Shop, Walmart Marketplace (its reconciliation report), Square (a card reader or the Square app at a market or flea
market, from its Transactions CSV), PayPal (sales paid by PayPal off the marketplaces, from its Activity
download) Venmo (a local or Facebook Marketplace sale paid by Venmo, from its monthly statement CSV) and Cash App (the same, from its activity CSV); Grailed,
StockX, Vinted, Reverb, Discogs, OfferUp, TCGplayer and any other marketplace import from their own CSV with the seller matching its columns once
(the choices are saved for the next file); plus the sales made off them (cash at a market or flea market, Facebook
Marketplace, a local pickup paid by Zelle), which are typed in one at a time. You import the
marketplaces' own reports, track cost of goods per item and per lot (a lot's cost split evenly or by what each item should sell for; a sourcing sheet with a lot column and an expected price column imports its lots already split, a haul bought over a weekend with its cost on one day's rows read as one lot), and log mileage (typed in, or read from
a mileage tracker app's CSV export). The app then shows
profit by platform and month, a stock report (how long unsold items have sat, sell-through, days to sell by
platform, whether each lot has paid for itself, and profit and return on cost by where items were bought, and a "price an item" table that turns what each platform actually took from the seller's own orders into what an item nets there and the price that clears a target profit) and builds a Schedule C **worksheet** (not a filing, not tax advice),
line 30 included when the seller saves the space they use at home (inventory stored at home is the usual
reseller case), by the simplified method or by Form 8829 from the home's actual costs and depreciation, filled
line by line with the carryovers named (last year's Form 8829 lines 43 and 44 offered for this year's lines 25 and 31) and the simplified figure beside it. The quarterly estimates page turns the
profit to each Form 2210 period's end into what to have paid by each 1040-ES due date, by the regular and
the annualized (Schedule AI) methods (an estimate, not tax advice), on any of the five filing statuses (a separate
return with its own brackets, $75,000 prior-year AGI limit and $125,000 Additional Medicare threshold; a qualifying
surviving spouse on the joint table); the owner's own figures there (wages,
last year's tax, the payments sent) are saved to the shop for its owner and admins. An owner or admin can ask for a
reminder email a week before each due date, carrying what is still to pay by then; a date already covered
sends nothing, and each email has a one-click stop link. The same dates and amounts come as a private calendar link
(`/api/calendar/<token>.ics`, per owner or admin, shown once, reset or turned off on the page) that Google Calendar,
Apple Calendar or Outlook subscribes to; each refresh works the amounts out again (`src/shared/estimate-ics.ts`,
`services/books/estimate-calendar.ts`). A full-year California resident's Form 540-ES figures (last year's California tax
and AGI, withholding, exemptions, 540-ES payments sent) are saved beside them (`/reports/estimated-tax/california/:year`,
`services/books/ca-estimate-settings.ts`), and the calendar link then lists California's April, June and January
dates with their amounts too (September asks for nothing). Once a due date has passed short, the page also shows the underpayment
penalty so far (Form 2210, Part III: each shortfall at the IRS underpayment rate for each quarter, for the days
it stays unpaid, later payments applied to the earliest date first, by the regular or the annualized installments,
whichever is lower) and what 30 more days unpaid would add (`src/shared/penalty-2210.ts`, ported from
ai-bookkeeper's tested engine). It takes each payment typed in as sent by its date.
Each expense can carry its receipts (up to five photos or PDFs, 10 MB each, kept in the app's database; a file whose first
bytes are not what its name says is refused), downloaded from the expense's row and, for a year, in the year-end ZIP's `receipts/`
folder, each named by the expense's date, vendor and amount (`src/shared/receipts.ts`, `services/books/receipts.ts`).
The stock bought for resale carries its receipts the same way (purchase receipts): on a lot, where one estate-sale or
pallet receipt covers every item in it, or on an item bought on its own. The Inventory page counts the year's purchases
that have a receipt behind their cost and lists the costliest that do not, and the year-end ZIP has them in
`purchase-receipts/`, named by purchase date, vendor and amount (`services/books/purchase-receipts.ts`, migration 0019).
A file the seller put together after the fact (a statement line, a listing, a dated note) can be marked as a rebuilt
record: the panel counts the items with only rebuilt records, and the ZIP puts REBUILT in each such file's name and
lists them in its README (migration 0027). An expense's receipt takes the same mark (a card statement line or an order
confirmation standing in for the vendor's receipt): REBUILT in its `receipts/` name and listed in the README (migration 0030).
A sourcing sheet with a "Receipt" column (each purchase's photo or PDF file name) brings its receipts in with it: the
seller picks those files beside the sheet, and the import keeps each one on the lot its rows make or on the row's first
item, a file shared by several purchases once (`services/importers/inventory-store.ts`, `receiptPlan`).
"Fill from a receipt photo" on the "Add a lot" form reads a photo of the haul's receipt on the seller's own device and
fills in the total, the date, where it was bought and a lot name, each shown with the receipt line it came from; the photo
is then kept as the lot's receipt unless the seller unticks it. The OCR is Tesseract 5 in WebAssembly (tesseract.js,
Apache-2.0, with the English `tessdata_best` model), served by the app under `<base>/ocr/` (`vite.config.ts`), so the
photo is not uploaded to be read and no CDN is fetched; the first read loads about 7 MB. Page segmentation 6 (one block)
keeps a label and its amount on one line: on the test photo, turned 2 degrees, modes 3 and 4 dropped the whole amount
column (`src/client/lib/ocr.ts`). The reading is `src/shared/receipt-read.ts`: a total line (grand total, amount due,
total; never subtotal, savings or item counts), else the card line, else the largest amount marked as a guess; the
first date that is not a return-by date, in the future or over ten years old; the first line that reads as a name.
Tests: `src/shared/receipt-read.test.ts`, `src/shared/receipt-ocr.test.ts` (the real engine on a made-up photo,
`scripts/make-receipt-fixture.mjs`) and `test/e2e/21-receipt-photo.spec.ts` (in Chromium, nothing fetched off the host).
Expenses can be typed in or read from a bank or card statement CSV, each line with a suggested category and
the ones that are really inventory, marketplace fees or fuel left unticked with the reason; a merchant filed
before starts with the seller's own latest category.
The deposits on a bank statement can be checked against the payouts the books expect ("Did I import everything?" on
the Imports page): each deposit that names a platform is set against that platform's sales and shipping, less refunds,
fees and postage, month by month, so a month whose report was never imported shows up as deposits with no sales
behind them; matched deposits are listed and any that is not a payout (a refund of a purchase) can be unticked. The
statement is read on the server and not saved (`src/shared/reconcile-payouts.ts`). Zelle deposits (which carry no
sales report and, by Zelle's FAQ, no 1099-K) are set against the sales typed in as made off the marketplaces, month by
month; each month with Zelle money above them is named, and every deposit that names no platform can be unticked too.
A platform's Form 1099-K can be checked against the books: box 1a (and the monthly boxes) next to the books'
item sales, with and without shipping and the sales tax the platform collected, and the months that do not
match named (nothing typed is saved).
A lot can be split "by each item's price on the receipt" (`splitBy: "receipt"`, each item's `receiptPriceCents`, migration 0022): the lot's cost is the receipt's total, sales tax in and coupons out, shared in proportion to the shelf prices, so each item's part of the tax is in its own cost (IRS Publication 334: sales tax on merchandise bought for resale is part of its cost). Even until every shared item has a receipt price (`test/worker/lot-split-by-receipt.test.ts`).

"Returned to the store" on an item in a lot takes it out and lowers the lot's total by what the store gave back, sales tax included, in one step; the rest of the lot is split again, so the refund comes off the year's purchases and nothing of the item stays in closing inventory (a restocking fee the store kept stays in the lot), and the lot's notes name the return (`POST /api/orgs/:orgId/inventory/items/:id/return-to-store`, `test/worker/return-to-store.test.ts`). A return in a later year than the lot (a December haul taken back in January) leaves the lot and the year it was bought as they are: the item is written off on the day it went back with the refund kept on it, and the refund comes off that year's purchases, line 36 (IRS Publication 334, "Reduce your purchases by any returns").

"Add to cost" on any item still in stock (its own or a lot's) adds materials, parts or hauling put into it after purchase (stain, new pulls, a hauler) to its cost, so they reach cost of goods when it sells and stay in closing inventory while it waits. Each addition is kept apart as materials or other costs (`materials_cents`, `other_costs_cents`, parts of `cost_cents`; migration 0023), so the Schedule C worksheet puts them on Part III line 38 (materials and supplies) and line 39 (other costs) in the year each amount is dated, and line 36 keeps only what it was bought for. Each amount is a dated row (`item_cost_addition`, migration 0024): an item on hand on a day before an amount's date is counted without it, and amounts added before the rows existed count in the year the item was bought (`POST /api/orgs/:orgId/inventory/items/:id/added-cost` with `kind`, `amountCents`, optional `date`, defaulting to the day bought, and `note`, a negative amount taking back a mistake; `GET` lists the amounts and `DELETE .../added-cost/:aid` removes one; a typed cost below what was added is refused; `test/unit/cost-additions.test.ts`, `test/worker/added-cost.test.ts`, `test/e2e/22-added-cost.spec.ts`). On an item in a lot the lot's split shares only the buying cost, so an amount added to one item stays on it.

A stock count on the Inventory page checks the shelves against the books on a chosen day (December 31 for line 41): it lists the items still in stock bought on or before that day, each one found is ticked by hand, by scanning or typing its SKU, or from the downloaded count sheet filled in and read back, and the ones not found leave inventory on the count's date in one all-or-nothing step, as written off or taken for personal use (line 36), with one-click undo (`src/shared/stock-count.ts`, `GET|POST /api/orgs/:orgId/inventory/count`, `POST .../count/undo`).
"Donated" on an item writes it off on the day it was given and keeps what it was worth then (`donated_value_cents`,
migration 0021; `PATCH /api/orgs/:orgId/inventory/items/:id` with `donatedValueCents`, only on a written-off item,
cleared when it goes back in stock). The Schedule C worksheet, its CSV and PDF list the year's donations with cost,
value and the most a charitable deduction can be (IRS Publication 526: the smaller of value and cost for stock
from opening inventory, nothing for stock bought the same year), and warn when one came from opening inventory.
Line 35 is never moved by itself: whether to itemize is the seller's call, and the cost counts once
(`listDonations`, `src/worker/services/books/schedule-c.ts`).
A refunded item that came back goes back in stock from the refund's row, at its cost and dated the return,
without counting as a purchase or changing the year it first sold; the refund's month then shows that cost
coming back in the P&L, the sales ledger and the QuickBooks journal.
Sales tax is never income, and the books say who collected it (`src/shared/sales-tax.ts`): the
marketplaces (eBay, Poshmark, Mercari, Whatnot, Depop, Etsy, Amazon, TikTok Shop) send their sales' tax on
themselves, while the tax on sales the seller rang up (Square, PayPal and Venmo payments, their own Shopify store, a
direct sale typed in with its tax) is theirs to report. The P&L page lists that second part as "Sales tax you
collected", by month and channel with quarter totals and the tax handed back on refunds (Square's refund
rows, direct refunds), and downloads it as `GET .../reports/sales-tax.csv?from&to` to fill a sales tax return
from. Shopify's orders export has one Taxes column, so tax on Shop-channel orders (which Shopify collects)
is in it and the report says to take those out. Nothing decides what a state taxes.
A sales ledger CSV lists every sale, refund and fee behind those figures, one row each, for the seller's records or
their accountant.
The same rows also download as QuickBooks Online journal entries: one balanced summary entry per platform
per month, income and fees on their own accounts and the net on a clearing account per platform, ready for
QuickBooks' journal-entry import.
Shop settings holds the shop's name, a download of every record the shop holds as one JSON file (imports, sales
and fees, charges, inventory, mileage, the vehicle's Part IV details, expenses, home office, filed inventory and the members; owner and admins),
and deleting the shop (the owner, by typing its name; refused while a paid plan is still set to renew, so a
deleted shop is never billed again).
The worksheet also downloads as a PDF, laid out by Schedule C part with the shop's name on it, to print or hand over.
One download, "Everything for your preparer", puts the worksheet, the year's sales ledger, the P&L statement by month (CSV and PDF), the three year-end
lists below, the QuickBooks journal and the year's receipt files in a single ZIP, with a README that says what each file is and which line it
totals to. Three year-end lists sit beside the worksheet, each totalling to its own figure: the closing inventory on
December 31 at cost (Part III line 41), the mileage log with each trip's date, purpose and miles (the business
miles, and each trip's IRS standard mileage rate on its date, totalling to line 9), and every expense with the
line it lands on. Line 9 prices each trip at the IRS business rate in force on the day it was driven (2022 and
2026 changed on July 1); a rate the seller types in replaces it for every trip.
Schedule C Part IV is filled whole, not just line 44a: the seller saves the vehicle's details per tax year (line 43's
date placed in service, odometer readings at the start and end of the year or the year's total miles, commuting miles,
and the yes/no answers to lines 45 to 47b), and the worksheet, its CSV and PDF and the year-end README carry every
line, with 44c worked out as the total less business and commuting miles. It warns when business and commuting miles
exceed the total, when a business trip is logged before the vehicle went into business use, when 47a says "No" with
trips logged, and names the lines still blank (`src/worker/services/books/vehicle.ts`, table `vehicle_year`).
A seller who drives more than one vehicle (up to five a year) adds the others on the same card: each trip, typed in
or imported, names its vehicle (`mileage_trip.vehicle`), each vehicle keeps its own entry and optional name, and
the worksheet splits the business miles by vehicle, puts the lowest-numbered on the form and lists the rest with
the same lines as a statement (`partIVStatement`; "IV statement" rows in the CSV, a statement section in the PDF,
a Vehicle column and each vehicle's miles in the mileage log). Line 9 still counts every vehicle. The statement
is the one the Instructions for Schedule C ask for at line 9 ("attach a statement with the information requested
in Schedule C, Part IV, for each additional vehicle"; same sentence in the 2024, 2025 and 2026 editions), and the
page, CSV and PDF quote it. Part IV is only for a seller not required to file Form 4562; when the year's equipment
makes Form 4562 required (depreciation on equipment placed in service that year, or a section 179 deduction, per
the line 13 instructions), the worksheet warns that every vehicle goes on Form 4562 Part V instead, and names what
Part V asks for a vehicle on the standard mileage rate (`form4562Reasons`, `partIVForm4562` on the worksheet).
Listed property, the third reason, is not detected. A shop with one vehicle sees no change.
Equipment the seller keeps and uses (a camera, label printer, shelving, a laptop) has its own expense category:
$2,500 or less an item lands on line 27b under the de minimis safe harbor, with a reminder of the election
statement the return needs, and anything over it goes through Form 4562: the worksheet works out line 13
from the choice saved on each item (bonus depreciation by default, at 100% after January 19, 2025 and the
phase-down rate before; section 179, held to the shop's profit; or no bonus), the 5- or 7-year MACRS class
(half-year or mid-quarter) and the business-use share, carries it into the later years and counts it in lines 28
to 31 (`src/worker/services/books/depreciation.ts`). A large office or supplies expense that may be equipment is
flagged.

Paid plans follow the state automatic-renewal laws a consumer buyer brings (Colorado C.R.S. 6-1-732,
California's ARL): the renewal terms beside every checkout button and a consent tick the server records,
a one-step "Cancel subscription" on the Billing page, and an email to the owner and admins 26 to 39 days
before each yearly renewal (once a year on a monthly plan); see docs/BILLING.md, "Automatic renewal".

Read `docs/ARCHITECTURE.md` first. `docs/IMPORTERS.md` lists every supported report and how well its columns are
verified.

```bash
pnpm typecheck && pnpm test:unit && pnpm test:worker && pnpm build
```

## Trying it on a sample shop

A new seller without their reports to hand can press "Try a sample shop" on the shops page (`POST
/api/orgs/sample`, `src/shared/sample-shop.ts`, `services/books/sample-shop.ts`). It makes a separate shop
named "Sample shop (made-up data)", so nothing made up can reach the seller's own books or Schedule C, and
fills it through the real importers: a sourcing sheet of nine invented items, then an eBay Transaction report of
seven invented sales (six link to their items by SKU, one has no SKU so the "link sales" step has something
to show), shipping labels and a Promoted Listings fee, plus three expenses and three sourcing trips. The dates
are spread over the current year up to yesterday (last year in the first four weeks of January), so the Profit
& loss page opens on them. It stays inside the Free plan's limits (one platform, under 25 orders a month); no
limit is lifted for it. One per user; deleting it from Shop settings lets the user make another. Every page of
it carries a "Sample shop" banner, and the admin metrics leave sample shops out of the shop counts. Tests:
`src/shared/sample-shop.test.ts`, `test/worker/sample-shop.test.ts` (the P&L totals worked by hand).

## Tests

- `pnpm test:unit` (importers, lots, P&L and worksheet arithmetic) and `pnpm test:worker` (every route in
  workerd, cross-tenant checks included).
- `pnpm test:e2e` runs the browser suite in `test/e2e` (Playwright, Chromium) against the real Worker and
  SPA, offline: a fresh local D1 in `.wrangler/e2e` from the committed migrations, `FAKE_EXTERNALS=true`
  (the signed fake billing provider, mail to an in-memory fake). About 60 s for fifteen specs:
  1. sign-up, a lot with its cost spread over items, the two Etsy reports, an expense and a round trip,
     then the P&L tiles and the Schedule C lines, held to the figures `test/worker/books.test.ts` checks;
  2. the Free plan refusing a second platform, the fake checkout, and the second import once a signed
     webhook confirms the subscription (the spec reads the pending checkout id from the local D1);
  3. two shops in two browsers: every read and write of the other shop's books answers 404;
  4. no shop page wider than a 390 px phone;
  5. invitations: the Free plan refusing one with the reason, a viewer link once Business is confirmed,
     another address refused, the invitee signing up from the link and joining, reading but not writing,
     the link working once, and removal closing the shop to them;
  6. the account-email pages: a password reset from the link (token read from the local D1, as the
     unopenable fake mailbox would have carried it), used once, the old password and the other device's
     session refused; and the confirmation link (signed as Better Auth signs it with the e2e secret)
     confirming the address, a damaged one explained;
  7. the inventory sourcing-sheet import: preview writes nothing and lists skipped lines, the import
     links an earlier Etsy order by SKU, and the same sheet again adds nothing;
  8. expenses from a card statement: suggestions, one line ticked by hand, save, and a re-read that marks
     every saved line as already in the books;
  9. a Poshmark 1099-K checked against the books: a matching box 1a, then a form with a March the books
     lack, named as the month to import;
  10. a home office saved for the year: line 30's arithmetic, held to line 29 with the reason, still there
     after a reload, and removed again.
  11. trips from a mileage tracker's export: business drives listed and the rest left out with the reason,
     missing purposes filled, saved, and every trip marked as already in the log on a second read.
  12. a direct sale typed in, and last year's filed line 41 as line 35 (two specs numbered 12).
  13. a refunded item that came back: "Item came back?" on the refund puts it back in stock, line 41 counts
     it, line 36 leaves it out of purchases, and undo takes it out again.

  14. shop settings: the owner downloads the JSON export (the direct sale in it), then deletes the shop by
     typing its name and lands on the shop list with it gone.
  16. another marketplace's file matched by hand: the column suggestions, the import as Grailed, and the
     saved columns offered for the second file, which adds nothing.

  17. a receipt kept with an expense: attached as a PDF, counted on the row, downloaded byte for byte, a renamed
     web page refused with the reason, and deleted.

  19. a year-end stock count: a SKU scanned, the count sheet downloaded, filled in and read back, the item not
     found written off on December 31 and out of line 41.

  `scripts/e2e-run.sh <spec> -g <name>` runs one; `E2E_SERVER_LOGS=1` shows the server's output. CI runs
  it as the `e2e` job of `seller-books-ci`. It uses the preinstalled `/opt/pw-browsers` Chromium when
  there is one and never downloads browsers itself.

```bash
echo "AUTH_SECRET=$(openssl rand -hex 32)" > .dev.vars
pnpm db:migrate:local
pnpm dev   # http://localhost:5173
```

Status: v0.1, live on the Free plan since 2026-11-27, deployed on every merge to `main` that touches the venture ([docs/DEPLOY.md](docs/DEPLOY.md)). Paid plans are built and dark until the owner sets the Paddle secrets
([docs/BILLING.md](docs/BILLING.md)). Account email (verification, password reset) and its setup: [docs/EMAIL.md](docs/EMAIL.md). See "Gaps / next" in the architecture doc before launch.
