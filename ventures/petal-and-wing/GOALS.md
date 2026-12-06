# Petal & Wing: goals and build brief

**What it is.** A custom-order e-commerce brand for clients who want pieces
made for them: jewelry (parametric CAD, `jewelry/`, built in a sibling
session) and a made-to-measure wardrobe of up to ~100 one-off pieces
(`apparel/`). Excellent materials and making, priced transparently at
**cost plus 40–60%** instead of luxury markups (owner, 2026-12-01).

**The customer journey (what the store must do):**

1. Browse collections (apparel by category and occasion; jewelry).
2. Configure a piece: tailoring options, colour, quantity (apparel);
   size, metal and stone (jewelry). See a live price range.
3. Optionally plan a whole wardrobe: a guided 100-piece plan built from
   the catalogue.
4. Give measurements once (guided, phone-friendly), saved to a profile.
   On her first garment order she is fitted once for a **fit block**
   (a bodice, skirt and trouser block toile, one fitting); the corrected
   block is reused for every later piece, so no piece needs its own toile.
5. Request a quote. The store sends the order (or, until the owner's
   contact and checkout links are set, downloads it). A maker quotes in
   writing; once the client accepts, she pays a deposit (default 30%)
   through the owner's hosted checkout link, and the balance on
   completion. Estimates are never charged as prices.
6. Track the order: deposit, fit block and patterns, fitting (the fit
   block on a first order, or an atelier-finish piece), production,
   finishing, shipped.
7. Behind the scenes, every order produces maker-ready files: apparel
   tech packs (`apparel/tools/wardrobe.py order`) and jewelry CAD. By
   default an overseas made-to-measure factory cuts each piece from a
   pattern generated from the client's fit block and sews the order as one
   batch; atelier finish by a local maker is the upgrade for hand
   finishing (`apparel/README.md`, "Production routes").

## Ground rules (liability lines, not style)

- **Prices are estimates until a maker quotes.** Every price shown says
  so. Never present an estimate as a fixed quote.
- **AI images are labelled** "AI visualisation" wherever they appear.
- **No fabricated social proof**: no reviews, testimonials, client
  counts, press logos, media-mention badges, awards or celebrity mentions.
- **No fabricated suppliers**: no real factory or atelier names, prices
  or contacts that have not been checked. Use clearly marked placeholders.
- **No brand names, logos or protected designs** in products or copy.
- **Bespoke terms in plain words**: made-to-order pieces are not
  returnable for change of mind, but alterations for fit are included.
  Legal pages are drafts for review and say so.
- **Privacy, stated honestly.** The store is local-first: the cart,
  measurements and profile live in the visitor's browser
  (`localStorage`) until they send an order. Say that, and no more.
- **Disclaimer** on every page (footer, via `assets/layout.js`):
  "Not professional tailoring, legal or financial advice. Prices and
  lead times are planning estimates until confirmed in writing."
- No secrets, keys or account IDs in the repository. Payment and AWS
  settings come from CI or config set outside the tree.

## Architecture (decided; build to it)

- `store/`: a static site with plain HTML, CSS and ES modules. There is
  no framework and no build step beyond `node store/build.mjs`, which
  writes `store/data/catalog.json`. It is hostable on S3 + CloudFront
  (owner hosts on AWS) or any static host.
  - `store/lib/*.mjs`: pure logic (catalogue, pricing, cart,
    measurements, order, images). Works in the browser and in Node, and
    each module has `*.test.mjs` tests (`node --test`).
  - `store/assets/theme.css`: design tokens (light and dark), type and
    components. `store/assets/layout.js` renders the header, nav and
    footer (with the disclaimer and privacy line).
    `store/assets/usage.js`: anonymous, local-only event counts with an
    opt-out (pattern: `ventures/fifo-pick-evidence/usage.js`).
  - `store/config.json`: `depositPct`, `markup` (0.5), `checkoutUrl`
    (null until the owner sets it outside the repo), `contactEmail`
    (null).
  - Pages are `store/*.html`. Each page loads `theme.css`, `layout.js`
    and its own `store/js/<page>.js`.
  - `store/api/`: the order-intake API as AWS Lambda handlers (Node 20,
    no dependencies) with an in-memory store for tests and a DynamoDB
    adapter interface. Nothing deploys from here.
- **Pricing must match the Python exactly.** `store/lib/pricing.mjs`
  ports `cost()`, `price()` and `order_level()` (as `orderLevel()`) from
  `apparel/tools/wardrobe.py`, with a parity test against values the
  Python prints. Order-level charges (the fit block once per client, a
  batch setup once per factory order) are their own lines in
  `orderTotals()` and `cartTotals().orderLevel`, marked up like any
  line, never spread into a piece's price.
- **Escape everything.** Catalogue text goes into the DOM only through an
  `esc()` helper or `textContent`. Flats are SVG from our own specs:
  insert them only after the sanitizer in `store/lib/images.mjs` strips
  `<script>`, `on*=` attributes and `href`.
- Images: `store/lib/images.mjs` looks up AI images in
  `store/data/images.json` (written by the lookbook CI job) and falls
  back to the piece's flat sketch.

## File ownership

Each task owns the files named in its brief. Read anything; write only
your own files. Don't run git. If you need a change in someone else's
file, say so in your final notes.
