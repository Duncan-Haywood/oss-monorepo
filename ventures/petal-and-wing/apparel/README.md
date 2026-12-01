# Petal & Wing: made-to-measure wardrobe

A library of piece specs (`pieces/*.json`, 189 as of 2026-12-01). From it the tools generate:

- **Tech packs** (PDF): the document you send a maker. Each one holds the flat sketches, materials and trims list, construction notes, quality checks, a graded measurement chart, tailoring options, and costing for each production route.
- **A catalogue** (`catalog.xlsx`) with estimated cost and price for every piece.
- **The Wardrobe Builder** (`wardrobe-builder.html`), where a client picks pieces, tailors them and sees a price at cost plus 40–60%.
- **Client order packs**: one tech pack per order line, with the client's options, colour, quantity and body measurements applied, plus the order's one-time charges.

## How a client's wardrobe is made

1. **Fit the client once.** On her first garment order she gets a **fit block**: a measurement review, a bodice, skirt and trouser block toile, one fitting, and the corrected block saved. It is charged once per client ($250–600 of cost before markup) and reused for every later piece, so no piece needs its own toile.
2. **Generate each piece's pattern from the fit block.** On the default route that costs $5–25 a piece (pattern, marker and cutting plan).
3. **Sew the whole order as one batch** at an overseas made-to-measure factory, with one batch setup per factory order ($80–200: combined marker, cutting plan, QC check and one consolidated shipment) and consolidated freight of $6–18 a piece. Import duties depend on the destination and are quoted separately.
4. **Atelier finish is the upgrade**, for pieces that need hand finishing: a local dressmaker or tailor at $45–75 an hour, with a fitting for that piece.

## Production routes

| Route | Use it for | Pattern/setup | Freight per piece | Lead time |
|---|---|---|---|---|
| **Made-to-measure factory** (`mtm_factory`, the default) | Every piece of a client's order, cut from her fit block and sewn as one batch | $5–25 a piece, plus one batch setup per order | $6–18 (consolidated air freight) | 3–6 weeks |
| Atelier finish (`atelier_one_off`) | Pieces that need hand finishing or an in-person fitting | $40–120 a piece (pattern adapted from the fit block, one fitting) | $0–10 (local delivery) | 2–6 weeks |
| Bulk factory (`bulk_factory`) | A piece many clients order, in graded sizes | $400–1,200 a style, spread over the run (default 50) | $2–8 | 6–12 weeks |

The rates are planning assumptions in `environments.json`. Replace them with real quotes as soon as you have makers (`tools/rfq.py`). Every tech pack, the catalogue and the store's pricing recompute from that file. `ECONOMICS.md` has the per-piece and 100-piece-wardrobe figures these rates give.

Markup is applied on cost, including the one-time charges: +50% markup is a 33% gross margin.

## `environments.json`

| Field | What it holds |
|---|---|
| `markup` | `low`, `default` and `high` cost-plus markup (0.4, 0.5, 0.6). |
| `environments.<route>` | Per route: `label`, `who`, `labour_rate_per_min` [low, high], `efficiency` (multiplier on the spec's labour minutes), `setup_per_style` and `setup_covers`, `freight_per_unit` and `freight_covers`, `overhead_pct`, `lead_time_weeks`; `default_run_qty` on the bulk route. |
| `default_route` | The route a line uses when it names none: `mtm_factory`. `wardrobe.py`, `store/lib/pricing.mjs` and the cart all read it. |
| `environments.<route>.freight_per_unit` | Freight added to every unit's cost on that route, [low, high]. |
| `order_level.fit_block` | One-time charge, `cost` [250, 600], added once per client on her first garment order when the order has a piece in one of `applies_to_categories` (garments, not shoes, bags or accessories). |
| `order_level.batch_setup` | One-time charge, `cost` [80, 200], added once per factory order for each route in `applies_to_routes` (`mtm_factory`, `bulk_factory`) that the order uses. |
| `labour_floor_pct` | 0.3. Tailoring options can cut labour minutes (a simpler finish, machine embellishment) but never below this share of the spec's own minutes. |
| `embellishment_methods` | The embellishment-method option: `baseline_minutes` per category (plain-construction minutes), `min_embellishment_minutes` (300), and `methods` (`hand`, `machine`, `ready`), each with `labour_share` (share of the embellishment minutes kept), `cost_delta` (extra trims, [low, high]) and maker `instructions`. |

Order-level charges are computed by `wardrobe.py` `order_level(lines, pieces, first_garment_order=True)` and `store/lib/pricing.mjs` `orderLevel()`. `orderTotals()` and `cartTotals().orderLevel` show them as their own lines at the order's markup; they are never spread into a piece's price. A returning client's order passes `first_garment_order=False` (`firstGarmentOrder: false` in the store; `"first_garment_order": false` in an order file for `wardrobe.py order`) and carries no fit block.

## Embellishment methods

Pieces with substantial hand embellishment (the spec names beads, sequins, crystals, pearls or embroidery, and its mid labour minutes exceed the category baseline by at least 300) get an `embellishment_method` tailoring option, 41 pieces as of 2026-12-01:

- `hand` (default): hand-sewn as specified, by the factory's embroidery workshop.
- `machine`: multi-head machine embroidery and hot-fix crystals; keeps 30% of the embellishment minutes and adds $15–60 of trims.
- `ready`: pre-beaded or sequinned fabric, or beaded lace appliques; keeps 20% of the minutes and adds $40–180.

`python3 tools/wardrobe.py embellish-options` adds or refreshes that option on every qualifying spec from `environments.json`. It is idempotent: it rewrites only specs whose option changed and prints the ids it changed, so a second run reports 0. Rerun it after editing `embellishment_methods` or adding embellished pieces, then `validate`.

## Commands

```bash
python3 tools/wardrobe.py validate                 # check every spec
python3 tools/wardrobe.py embellish-options        # add/refresh the embellishment-method option (idempotent)
python3 tools/wardrobe.py render                   # out/html/<id>.html tech packs
node tools/pdf.mjs out/html                        # -> out/pdf/<id>.pdf
python3 tools/wardrobe.py selector                 # out/catalog.xlsx + out/wardrobe-builder.html
python3 tools/wardrobe.py order examples/sample-order.json   # client order pack, with fit block and batch setup lines
node tools/pdf.mjs out/orders/<client>/html        # order tech packs as PDF
python3 tools/rfq.py packet examples/sample-order.json       # RFQ packet for makers
node tools/flatcheck.mjs DR-001                    # preview a piece's flat sketches
```

Requires Python 3 with `jsonschema` and `openpyxl`, plus Node with Playwright (Chromium) for PDFs.

## Adding a piece (for example from a Pinterest pin)

1. Copy the closest base piece to a new id, for example `DR-021.json`.
2. Change the details, materials and flats. Set `inspiration.source` to the pin URL.
3. In `inspiration.ip_notes`, record what makes it your own design:
   - no logos or monograms;
   - no signature hardware;
   - no protected bag or shoe shapes (Birkin/Kelly, quilted flap with interlaced chain, red soles, woven-leather intrecciato and similar);
   - no copyrighted prints.

   Garment cuts are generally free to reuse. Those brand features are not.
4. Run `embellish-options` if the piece is embellished, then `validate`, then `render`.

## What this is not

- **Not pattern CAD yet.** These are not DXF or CLO3D pattern pieces. Until parametric patterns exist, the factory or atelier drafts each pattern from the tech pack and the client's corrected fit block. The plan (`NEXT.md`) is to generate patterns in Seamly2D or Valentina from a client measurement file and export DXF for the factory's cutter.
- **Not quotes.** Costs are estimate ranges until a maker quotes.
