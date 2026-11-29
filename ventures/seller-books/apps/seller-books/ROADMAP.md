# Seller Books — Roadmap

Status: **live on the Free plan** at https://seller-books.marisstella.app (deploys on every merge,
`../../DEPLOY.md`). Paid plans are dark until the Paddle account is verified. No customers yet. What is
built is listed in [README.md](README.md); how it works in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Added 2026-11-28 so `platform/ci/roadmap_claim.py seller-books` has a Next list to read.

## Done (recent)

- Lot split by value, part 2 (2026-11-29, lot-split-sheet-lots): the sourcing-sheet import reads an expected
  price column (expected price, list price, asking price and the like; a bare "price" or "sale price" is not
  taken) onto each item, and a lot column: rows with the same lot name (case and spacing ignored) and date
  become one lot. Its cost is the "lot cost" column when the sheet has one (once or repeated; differing values
  skip the lot), else the costs on its rows add up to its total, shared by every item when some rows have none
  (the haul's receipt on its first row) or kept per item when every row has one. Shared costs are split by
  expected price when every item has one, else evenly, by the lot page's own function; the preview says how
  each lot's cost was read, and a lot already in the books under the same name and date is left alone on
  re-import. The "Add a lot" form takes lines pasted from a spreadsheet (tab-separated, a header row left
  out; `src/shared/lot-lines.ts`). Tests: `test/unit/inventory-sheet-lots.test.ts`,
  `src/shared/lot-lines.test.ts`, `test/worker/inventory-import.test.ts`.
- Receipt photo into a lot (2026-11-29, receipt-photo-ocr): "Fill from a receipt photo" on the "Add a lot" form reads
  the photo in the browser (Tesseract WebAssembly served under `<base>/ocr/`), fills the total, date, store and lot name
  with the lines they came from, and keeps the photo as the lot's receipt (README, "purchase receipts").
- Purchase receipts (2026-11-28, purchase-receipts): receipts on a lot (covering its items) or a loose item, in D1
  with expense receipts' checks and one shared storage allowance (migration 0019); "Receipts for what you paid" on the
  Inventory page counts the year's purchases with and without one and names the costliest without; the year-end ZIP's
  `purchase-receipts/` folder and the shop export list them. The site's cost-of-goods page says what Publication 583
  asks of inventory records.
- Lot cost split by expected price (2026-11-28, lot-cost-by-value): a lot splits its cost evenly or by
  what each item should sell for (`services/books/lots.ts`, migration 0018), matching the
  cost-of-goods guide's worked lot to the cent; even until every shared item has a price.

- Discogs (2026-11-29, discogs-mapped-import): a column-mapped platform for record sellers
  (docs/IMPORTERS.md, "Discogs"), its tax counted as the seller's with a facilitator caveat on the sales tax
  report, and a site page at /platforms/discogs. The column suggester, for every platform, now files a tax on
  the marketplace's fee as a fee and never offers a rate or a facilitator-tax column as money. Next, if
  sellers ask: a fixed importer once a real Discogs orders export's header row is seen.

## Next

- Sourcing-sheet lots, part 2: a lot whose items sit on rows with
  different purchase dates (a haul bought over a weekend) read as one lot, if sellers ask
- Lot split by value, part 3: a per-lot note when its split changed after one of its items sold in a year
  the seller has marked filed (`filed-inventory`), if sellers ask
- Purchase receipts, part 3 (part 2, a receipt photo read in the browser into the "Add a lot" form and kept as the
  lot's receipt, done 2026-11-29, receipt-photo-ocr): attach a receipt from the sourcing-sheet import's row; measure the
  reading on real thrift, estate-sale and wholesale receipt photos (the only photo tested is made up) and on HEIC
  files from desktop browsers, if sellers ask
- Paid plans on: once the owner verifies Paddle, set the billing secrets and the site's launch switch
  (docs/BILLING.md) — owner step
