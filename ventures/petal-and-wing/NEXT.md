# Petal & Wing: road to the first paying client

The steps are in order, and each one unblocks the next. "First paying client"
means a real client has paid a deposit through the owner's hosted checkout,
against a price backed by a maker's written quote. Numbers come from
[`ECONOMICS.md`](ECONOMICS.md). Rules come from [`GOALS.md`](GOALS.md): prices
stay estimates until a maker quotes, there is no fabricated social proof or
suppliers, and no secrets go in the tree.

**Owner** marks a step only the owner can do (money, accounts, signing, a
public name). Every other step is agent or repository work.

**The production model these steps build towards** (`apparel/README.md`,
`ECONOMICS.md`): a client is fitted once, on a **fit block** (a bodice,
skirt and trouser block toile, one fitting, the corrected block saved). Every
piece is then a pattern generated from her block, cut and sewn by an
**overseas made-to-measure factory** as one batch per order. **Atelier
finish** by a local maker is the upgrade for hand finishing. Heavily
embellished pieces offer hand, machine or ready-embellished methods.

## Jewelry first: road to the first UK sale (added 2026-12-02)

The store now leads with jewelry, sold to the UK in pounds (owner,
2026-12-02). Jewelry needs no fitting and no factory batch, so it is the
shorter road to a first sale. Steps, in order:

1. **Test casts (agent prepares, Owner orders).** Order 3 to 5 representative
   pieces from a UK caster that hallmarks: `jewelry/vendors.yaml` lists
   Cooksongold, which records "hallmarking GBP 6 inc VAT per item" and 10–13
   working days. Use one statement ring, one stud pair, one pendant, one cuff
   and one tiara. Their STLs come from `jewelry/src/build.py <slug>`. Check them
   against the kill criteria in `VENTURE.yaml` (porosity, broken prongs).
2. **Sponsor's mark (Owner).** To have pieces hallmarked and sell them as
   silver or gold in the UK, the business registers a sponsor's mark with a UK
   Assay Office (London, Birmingham, Sheffield or Edinburgh). Some casters
   hallmark under their own mark for trade customers: ask the caster first.
3. **Prices from real quotes (agent).** Replace the casting and setting
   planning rates in `jewelry/costs.json` with the test-cast invoices, rerun
   `make_store_catalog.py` and the store build, and note which numbers are
   quote-backed.
4. **Exchange rate and VAT (Owner).** Confirm the planning rate in
   `store/config.json` (`gbpPerUsd`), or move costs to pounds once the caster
   is UK-based. Register for VAT when the threshold or the processor requires
   it, then set `vatRegistered` and add VAT to displayed prices.
5. **Checkout link and contact address (Owner)**: as in step 5 below, the same
   link serves jewelry.
6. **Photographs (agent, after step 1).** Photograph the test casts, label them
   as photographs of samples, and add them beside the CAD renders.
7. **Try-on tuning (agent).** Calibrate the placement heuristics in
   `store/js/tryon.js` on real phones (`jewelry/AR_TRYON.md`, "unverified").

## Status today (2026-12-01)

Built: 189 piece specs, tech packs, the RFQ tool (`apparel/tools/rfq.py`),
the maker vetting guide, the store pages and libraries, the wardrobe
planner, the order-intake API (not deployed), and the Nova Canvas lookbook
script (`apparel/tools/lookbook.py`, never run against Bedrock). The costing
in `apparel/environments.json`, `wardrobe.py` and `store/lib/pricing.mjs`
follows the fit-block model: MTM factory as the default route, order-level
charges for the fit block and batch setup, and an embellishment-method
option on 41 pieces.

Not done: no factory, workshop or maker has quoted, no fit block has been
made, there are no pattern files, `checkoutUrl` and `contactEmail` are
`null`, the order-intake API is not deployed, and no client exists. The
storefront itself is published with the catalogue at
https://marisstella.app/petal-and-wing/ (the old `/petal-and-wing/` path 301s there);
step 6 below is the planned move to its own AWS hosting.

## 1. Decide the commercial terms (Owner, about 1 day)

- **Payment rail for physical goods.** `mrr.yaml` names Paddle, which is
  built for software and digital goods. Confirm in writing that it accepts
  made-to-order clothing and a service membership. If it does not, pick a
  processor that does and record the choice in `portfolio/monetization/`.
- **Deposit and stage payments.** `ECONOMICS.md` §3 shows that a 30% deposit
  does not cover a 50% factory deposit at any markup from 40 to 60%. The
  recommended fix is to bill the **fit block as its own first stage, paid in
  full** ($375 to $900 at +50%), then the wardrobe batch with its deposit;
  stage payments (30/40/30) or capsules are the alternatives. The change
  lands in `store/config.json` and `store/terms.html`, which other owners
  hold.
- **Launch markup**: the default +50%, or +40% for the first clients in
  exchange for written permission to photograph their pieces. Real
  photographs then replace AI visualisations, with consent and no
  testimonials invented.
- **One launch city** for fit-block fittings, atelier finish, alterations
  and (later) storage.

Done when the decisions are written in `sales/README.md` "Parameters"
(agent) and the processor account exists (Owner).

## 2. Factory and embroidery workshop quotes (2 to 4 weeks)

1. Pick **5 to 10 representative pieces** that cover the cost range and the
   riskiest skills, for example: a tailored jacket (SU-005 sits near the
   suit median), a trouser (TR-009), a top (TP-005), a dress near the dress
   median (DR-107), a shoe or bag (a specialist trade), and two embellished
   gowns (DR-115 and DR-134 are the widest estimates). For each embellished
   piece, request prices for all three `embellishment_method` choices
   (hand, machine, ready-embellished) so the client can be offered a real
   trade-off.
2. Shortlist 3 to 5 **made-to-measure factories** with an in-house or
   partner **embroidery workshop**, using `apparel/makers/README.md` §2 to
   §6, plus 2 to 3 local makers for atelier finish. Keep the real register
   out of the tree (`makers.json` stays private).
3. Write a sample order with those pieces on `"route": "mtm_factory"` and
   the embellishment choices set per line, then build RFQ packets with
   `python3 apparel/tools/rfq.py packet <order.json>` and send them (Owner,
   or the owner's support address once it is set). Ask each factory to
   quote separately: per-piece pattern and cutting, batch setup, freight per
   piece for a consolidated shipment, MOQ, lead time and payment terms.
   Ask whether they cut from a supplied DXF pattern (step 4).
4. Merge written replies with `rfq.py quotes`, which compares each quote
   with our estimate line by line.
5. Replace the planning rates in `apparel/environments.json` with the
   quoted ones (`labour_rate_per_min`, `setup_per_style`,
   `freight_per_unit`, `order_level.batch_setup`, `embellishment_methods`),
   and rerun `ECONOMICS.md` "Reproduce". Note in that file which numbers
   are now quote-backed.

Done when at least 5 representative pieces, including one embellished
piece, have a written quote from a vetted factory, with lead time, MOQ,
freight and payment terms. The payment terms settle the cash question in
`ECONOMICS.md` §3.

## 3. Trial a fit block with a first client (3 to 6 weeks, overlaps step 2)

- Make one fit block for a real, consenting person: the owner, a consenting
  friend, or the first client (billed at cost if she agrees to be the
  trial). Measurement review, a bodice, skirt and trouser block toile, one
  fitting, and the corrections recorded. The planning budget is the
  `order_level.fit_block` range, $250 to $600 of cost.
- Record the corrections needed against the `apparel/measurements.json`
  guidance, as test data for the measuring flow, and the real hours and
  cost, which replace the planning range.
- Have one or two pieces from step 2 made from the corrected block by the
  factory, and try them on. Record whether they needed alteration and the
  minutes. These replace the 5 to 10% fit reserve in `ECONOMICS.md` §2.
- Approve the factory (`status: approved` in the private register) only
  after a passed sample and the vetting checklist.

Done when one fit block is corrected and saved, one factory is approved,
and one finished sample piece exists. The sample can be photographed,
labelled as a sample.

## 4. Pattern generation from a measurement file (agent, 2 to 3 weeks, overlaps 2 and 3)

The fit-block model only scales if a piece's pattern is generated from the
client's corrected block instead of drafted by hand each time.

1. Set up **Seamly2D or Valentina** (open-source parametric pattern CAD).
   Record each client's measurements in its individual measurement file,
   produced from the store's measurement profile and the fit-block
   corrections.
2. Draft parametric patterns for the bodice, skirt and trouser blocks, then
   for the representative pieces from step 2, so that loading a client's
   measurement file regenerates every pattern piece.
3. **Export DXF for the factory's cutter.** Confirm with the factory which
   DXF flavour and units its cutter and marker software accept, and
   test one export end to end.
4. Store the parametric pattern files per piece under `apparel/` (our own
   drafts only; client measurement files never go in the tree). Update the
   "Not pattern CAD" note in `apparel/README.md` once the first piece has
   a working pattern.

Done when one client measurement file produces DXF patterns for one
garment that the factory cuts without redrafting.

## 5. Checkout link (Owner sets it; the code already handles it)

- Create the hosted checkout or payment-link product for the deposit, and
  set `checkoutUrl` and `contactEmail` **outside the repository** (CI
  variables or deploy-time config, never committed).
- Agent: confirm the cart's deposit amount matches `orderTotals()`
  (including the order-level fit block and batch setup), that the "Prices
  are planning estimates" note shows at checkout, and that the "Request
  your quote" fallback still downloads the order file when the link is
  unset.
- The deposit is charged against a **written maker quote** for that client's
  lines (an RFQ per client), not against the catalogue estimate.

Done when a test payment of the smallest amount, refunded afterwards,
completes end to end (Owner).

## 6. Hosting on AWS S3 + CloudFront

The architecture is decided in `GOALS.md`. Steps:
1. Infrastructure as code (everything as code): a private S3 bucket,
   CloudFront with origin access control, HTTPS, a default root object, and
   cache headers (long for `assets/`, short for `*.html` and `data/`). The
   templates live in the repository, and the account IDs and ARNs live in CI
   variables.
2. A GitHub OIDC deploy role scoped to that bucket and one invalidation. No
   access keys in the tree.
3. Workflow: `node store/build.mjs`, the store tests, sync `store/` to S3,
   invalidate CloudFront. It runs on merge to `main`. **Owner approval**
   is needed before any unattended workflow that touches the AWS account.
4. Domain: a subdomain of an owner-held domain, or the CloudFront address
   until the owner chooses a public name (Owner).
5. Rebuild `store/data/catalog.json` in the deploy step. The committed copy
   has 81 pieces against 189 specs.

Done when the store loads over HTTPS at phone width and in dark mode, the
disclaimer is in every footer, and `robots.txt` and `sitemap.xml` are served.

## 7. Lookbook CI run (Owner grants the role; then the agent)

- A CI job with a Bedrock role (OIDC) runs `apparel/tools/lookbook.py
  product` for the representative pieces first, then the rest in batches.
  The manifest (prompt, seed, model) is committed, and the images go to the
  bucket.
- It writes `store/data/images.json`. `store/lib/images.mjs` already labels
  every image "AI visualisation" and falls back to the flat sketch.
- Review every image by hand before it is published. Reject any image with a
  logo, a lettered monogram or a protected shape (`apparel/README.md`), or
  that misstates the garment.
- Model budget: Nova Canvas is billed per image, so set a cap before the job
  runs (Owner, because it spends paid budget).

Done when the representative pieces show reviewed, labelled AI
visualisations and the remaining pieces still render their flats.

## 8. Legal drafts reviewed (Owner, in parallel with 5 to 7)

`store/terms.html` and `store/privacy.html` are drafts. Have them reviewed
for the launch country. Cover: no returns for change of mind on bespoke
pieces, alterations for fit included, the fit block as a separately billed
first stage, deposit and stage payments, cancellation after the fit block,
import duties on an overseas factory shipment, and sharing measurements with
an overseas factory.

## 9. First conversations (from the end of step 3)

- Follow `sales/README.md`: consultation script, intake questionnaire,
  outreach rules. Show only true facts: real quotes, the sample, labelled AI
  images. No testimonials or client counts.
- **Start with the fit block.** It is a small, paid first step that proves
  the fit before anything else is cut. Then offer the wardrobe as one
  factory batch, or a capsule (10 to 20 pieces) if she wants to see pieces
  before committing; each extra batch adds a batch setup.
- Run `rfq.py packet` on the client's order and quote from the factory's
  reply. The client receives the quote with a deposit link.

**Milestone: first paying client.** The deposit is received for an order
backed by a written maker quote.

## 10. After the first client: the recurring line

- Pilot **Wardrobe Care** (`ECONOMICS.md` §5) with the first clients in the
  launch city. The working price is $350 a month. Membership pieces stay
  made to order at cost plus 40%, cut from the member's saved fit block and
  batched once a season.
- Test the lower "care for an existing wardrobe" tier as the entry point.
  It is the faster route to the 29 members that $10k MRR needs.
- Before taking any client's clothes into storage: insurance, written
  custody terms, and the processor check from step 1.
- Readings of real MRR go in `portfolio/monetization/mrr.yaml`, added by the
  owner only.

## Not owned here (requests to other files' owners)

- `store/config.json`: deposit policy from step 1 (and a possible
  `stagePayments` field or a fit-block-first stage).
- `store/terms.html`: stage payments, and the fit block as a separately
  paid first stage if the owner chooses it in step 1.
- `store/data/catalog.json`: rebuild it (81 pieces against 189 specs).
- `apparel/makers/README.md` §1: still calls the atelier route "the main
  case"; the MTM factory is now the default.
