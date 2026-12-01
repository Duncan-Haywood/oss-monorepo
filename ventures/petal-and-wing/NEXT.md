# Petal & Wing: road to the first paying client

The steps are in order, and each one unblocks the next. "First paying client"
means a real client has paid a deposit through the owner's hosted checkout,
against a price backed by a maker's written quote. Numbers come from
[`ECONOMICS.md`](ECONOMICS.md). Rules come from [`GOALS.md`](GOALS.md): prices
stay estimates until a maker quotes, there is no fabricated social proof or
suppliers, and no secrets go in the tree.

**Owner** marks a step only the owner can do (money, accounts, signing, a
public name). Every other step is agent or repository work.

## Status today (2026-12-01)

Built: 189 piece specs, tech packs, the RFQ tool (`apparel/tools/rfq.py`),
the maker vetting guide, the store pages and libraries, the wardrobe
planner, the order-intake API (not deployed), and the Nova Canvas lookbook
script (`apparel/tools/lookbook.py`, never run against Bedrock).

Not done: no maker has quoted, `checkoutUrl` and `contactEmail` are `null`,
nothing is hosted, and no client exists.

## 1. Decide the commercial terms (Owner, about 1 day)

- **Payment rail for physical goods.** `mrr.yaml` names Paddle, which is
  built for software and digital goods. Confirm in writing that it accepts
  made-to-order clothing and a service membership. If it does not, pick a
  processor that does and record the choice in `portfolio/monetization/`.
- **Deposit and stage payments.** `ECONOMICS.md` §3 shows that a 30% deposit
  does not cover a 50% maker deposit at any markup from 40 to 60%. Choose
  one: release production in capsules, stage payments (30/40/30), or a 35 to
  40% deposit on the atelier route. The change lands in `store/config.json`
  and `store/terms.html`, which other owners hold.
- **Launch markup**: the default +50%, or +40% for the first clients in
  exchange for written permission to photograph their pieces. Real
  photographs then replace AI visualisations, with consent and no
  testimonials invented.
- **One launch city** for fittings, alterations and (later) storage.

Done when the decisions are written in `sales/README.md` "Parameters"
(agent) and the processor account exists (Owner).

## 2. Maker shortlist and first quotes (2 to 4 weeks)

1. Pick 5 **anchor pieces** that cover the cost range and the riskiest
   skills: one tailored suit, one trouser, one top near the atelier median
   (about $1,431 mid cost), one shoe or bag (a specialist trade), and one
   embellished gown (the biggest estimate risk; 19 pieces are 3,000+ maker
   minutes).
2. Shortlist 3 to 5 makers for each route, using `apparel/makers/README.md`
   §3 to §6. Keep the real register out of the tree (`makers.json` stays
   private).
3. Build RFQ packets with
   `python3 apparel/tools/rfq.py packet <order.json>` and send them (Owner,
   or the owner's support address once it is set).
4. Merge written replies with `rfq.py quotes`, which compares each quote
   with our estimate line by line.
5. Replace the planning rates in `apparel/environments.json` with the
   quoted ones, and rerun `ECONOMICS.md` "Reproduce". Note in that file which
   numbers are now quote-backed.

Done when at least 3 anchor pieces have a written quote from a vetted maker,
with lead time, MOQ and payment terms. The payment terms settle the cash
question in `ECONOMICS.md` §3.

## 3. Sample toiles (3 to 6 weeks, overlaps step 2)

- Order toiles of 3 anchor pieces (suit, trouser, top) cut to a real
  measurement set: the owner's, or a consenting friend's. Budget **[A]**
  $450 to $1,350 at the atelier setup rate of $150 to $450 a style.
- Fit them. Record the corrections needed against the tech pack and the
  `apparel/measurements.json` guidance, as test data for the measuring flow.
- Record the remake rate and the fitting minutes. These replace the 5 to 10%
  fit reserve and the 20 minutes a piece assumed in `ECONOMICS.md` §4.
- Approve the maker (`status: approved` in the private register) only after
  a passed toile and the vetting checklist.

Done when one maker per route is approved and one finished sample piece
exists. The sample can be photographed, labelled as a sample.

## 4. Checkout link (Owner sets it; the code already handles it)

- Create the hosted checkout or payment-link product for the deposit, and
  set `checkoutUrl` and `contactEmail` **outside the repository** (CI
  variables or deploy-time config, never committed).
- Agent: confirm the cart's deposit amount matches `orderTotals()`, that the
  "Prices are planning estimates" note shows at checkout, and that the
  "Request your quote" fallback still downloads the order file when the link
  is unset.
- The deposit is charged against a **written maker quote** for that client's
  lines (an RFQ per client), not against the catalogue estimate.

Done when a test payment of the smallest amount, refunded afterwards,
completes end to end (Owner).

## 5. Hosting on AWS S3 + CloudFront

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

## 6. Lookbook CI run (Owner grants the role; then the agent)

- A CI job with a Bedrock role (OIDC) runs `apparel/tools/lookbook.py
  product` for the anchor pieces first, then the rest in batches. The
  manifest (prompt, seed, model) is committed, and the images go to the
  bucket.
- It writes `store/data/images.json`. `store/lib/images.mjs` already labels
  every image "AI visualisation" and falls back to the flat sketch.
- Review every image by hand before it is published. Reject any image with a
  logo, a lettered monogram or a protected shape (`apparel/README.md`), or
  that misstates the garment.
- Model budget: Nova Canvas is billed per image, so set a cap before the job
  runs (Owner, because it spends paid budget).

Done when the anchor pieces show reviewed, labelled AI visualisations and
the remaining pieces still render their flats.

## 7. Legal drafts reviewed (Owner, in parallel with 4 to 6)

`store/terms.html` and `store/privacy.html` are drafts. Have them reviewed
for the launch country. Cover: no returns for change of mind on bespoke
pieces, alterations for fit included, deposit and stage payments, and
cancellation after a toile.

## 8. First conversations (from the end of step 3)

- Follow `sales/README.md`: consultation script, intake questionnaire,
  outreach rules. Show only true facts: real quotes, the sample, labelled AI
  images. No testimonials or client counts.
- Offer a **capsule first** (10 to 20 pieces). It uses the same journey,
  needs a smaller deposit, and the first fitting proves the pattern before
  the client commits to a full wardrobe.
- Run `rfq.py packet` on the client's order and quote from the maker's reply.
  The client receives the quote with a deposit link.

**Milestone: first paying client.** The deposit is received for an order
backed by a written maker quote.

## 9. After the first client: the recurring line

- Pilot **Wardrobe Care** (`ECONOMICS.md` §5) with the first clients in the
  launch city. The working price is $350 a month. Membership pieces stay
  made to order at cost plus 40%.
- Test the lower "care for an existing wardrobe" tier as the entry point.
  It is the faster route to the 29 members that $10k MRR needs.
- Before taking any client's clothes into storage: insurance, written
  custody terms, and the processor check from step 1.
- Readings of real MRR go in `portfolio/monetization/mrr.yaml`, added by the
  owner only.

## Not owned here (requests to other files' owners)

- `store/config.json`: deposit policy from step 1 (and a possible
  `stagePayments` field).
- `store/terms.html`: stage payments and cancellation after a toile.
- `store/data/catalog.json`: rebuild it (81 pieces against 189 specs).
