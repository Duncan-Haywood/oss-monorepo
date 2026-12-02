# Für Leya

The brand (a play on *Für Elise*), always written with the umlaut. Its first collection is **Petal & Wing**. The repo folder and the site path are `for-leya` (`https://marisstella.app/for-leya/`; renamed from `petal-and-wing` on 2026-12-02, and the old path redirects).

A girly, made-to-order line: flowers, butterflies, hearts and bows, made for
one person and priced in the open at cost plus 40-60%.

- **[store/](store/)**: the custom-order storefront, selling to the UK in
  pounds. Jewelry is the home page: every piece turns in 3D, switches metal and
  can be tried on with the phone camera (`js/viewer3d.js`, `js/tryon.js`).
  Clothing: configure each piece, measure from a phone, plan a 100-piece
  wardrobe and request a quote. Static HTML and ES modules; run
  `node store/build.mjs` after the catalogue changes. Brief: [GOALS.md](GOALS.md).
- **[marketing/](marketing/README.md)**: the marketing plan. The story: our
  margin on each sale goes back into new designs and Leya's dream wardrobe,
  shown in an open ledger on `store/story.html` (`store/data/reinvest.json`).
- **[apparel/](apparel/README.md)**: 189 made-to-measure piece specs with
  tech packs, graded measurements, tailoring options, costing by production
  route (atelier one-off, made-to-measure factory, bulk) and client order
  packs.
- **[jewelry/](jewelry/README.md)**: 138 original sterling silver ring, cuff
  and bangle designs, each one code that builds casting-ready STLs.
  `jewelry/catalog.json` lists them for the storefront.

Every price is a planning estimate until a maker quotes in writing. Not
professional tailoring, legal or financial advice.

Licence: all rights reserved ([LICENSE](LICENSE)).
