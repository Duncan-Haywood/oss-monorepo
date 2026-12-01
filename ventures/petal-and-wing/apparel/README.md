# Petal & Wing: private made-to-measure wardrobe atelier

A base library of 100 piece specs. From it the tools generate:

- **Tech packs** (PDF): the document you send a maker. Each one holds the flat sketches, materials and trims list, construction notes, quality checks, a graded measurement chart, tailoring options, and costing for each production route.
- **A catalogue** (`catalog.xlsx`) with estimated cost and price for every piece.
- **The Wardrobe Builder** (`wardrobe-builder.html`), where a client picks pieces, tailors them and sees a price at cost plus 40–60%.
- **Client order packs**: one tech pack per order line, with the client's options, colour, quantity and body measurements applied.

## Production routes

| Route | Use it for | Setup per style | Lead time |
|---|---|---|---|
| Atelier / tailor one-off | Bespoke one-offs with fittings (the main case) | $150–450 (pattern, toile, fitting) | 2–6 weeks |
| Made-to-measure factory | Base pattern adjusted to client; repeats of a proven style | $60–200 | 3–6 weeks |
| Bulk factory | A piece many clients order; graded sizes | $400–1,200, amortised over the run | 6–12 weeks |

The rates are planning assumptions in `environments.json`. Replace them with real quotes as soon as you have makers. Every tech pack and the catalogue recompute from that file.

Markup is applied on cost: +50% markup is a 33% gross margin.

## Commands

```bash
python3 tools/wardrobe.py validate                 # check every spec
python3 tools/wardrobe.py render                   # out/html/<id>.html tech packs
node tools/pdf.mjs out/html                        # -> out/pdf/<id>.pdf
python3 tools/wardrobe.py selector                 # out/catalog.xlsx + out/wardrobe-builder.html
python3 tools/wardrobe.py order examples/sample-order.json   # client order pack
node tools/pdf.mjs out/orders/<client>/html        # order tech packs as PDF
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
4. Run `validate`, then `render`.

## What this is not

- **Not pattern CAD.** These are not DXF or CLO3D pattern pieces. The atelier or factory drafts the pattern from the tech pack and client measurements, which is standard practice. Pattern files can be added per piece once a maker has drafted them.
- **Not quotes.** Costs are estimate ranges until a maker quotes.
