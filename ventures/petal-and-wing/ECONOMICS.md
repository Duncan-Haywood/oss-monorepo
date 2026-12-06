# Petal & Wing: unit economics

Planning numbers for the custom-order model: every piece is made to order
for one client, and the price is the estimated making cost plus a stated
markup of 40 to 60% (`GOALS.md`). Nothing is held in stock, so the business
has no inventory risk. It does carry fitting, remake and cash-timing risk.

**The production model (revised 2026-12-01).** A client is fitted once: a
**fit block** (measurement review; a bodice, skirt and trouser block toile;
one fitting; the corrected block saved) is charged on her first garment
order. Every later piece is a pattern generated from that block, so no piece
needs its own toile. The **default route is an overseas made-to-measure
factory** that sews the whole order as one batch, with one **batch setup**
per factory order and consolidated freight shared per piece. **Atelier
finish** (a local maker, with a fitting per piece) is the upgrade for hand
finishing. The bulk factory is for runs of one style. Pieces with heavy
hand embellishment offer a choice of **embellishment method**.

> **These are estimates, not results.** Every cost below comes from the
> planning rates in `apparel/environments.json` and the ranges in each
> `apparel/pieces/*.json`. No maker, factory or embroidery workshop has
> quoted any piece, no client has ordered, and no membership exists. Each
> number changes when a real quote lands (`apparel/tools/rfq.py quotes`).
> Assumptions that are not in a repo file are marked **[A]**. Not financial
> advice.

Snapshot: 189 piece specs, computed 2026-12-01 with `wardrobe.py`
(`cost()`, `price()`, `order_level()`) and cross-checked against
`store/lib/pricing.mjs` `orderTotals()`, which matched to the dollar. Rerun
the commands in [Reproduce](#reproduce) after any change to pieces or rates.

## 1. Cost and price per piece, by production route

Unit cost at quantity 1 with default tailoring options (hand embellishment
where a piece has it). Per-piece costs exclude the order-level charges in
section 2.

| Route | Median cost (low to high) | Middle 50% of pieces (mid cost) | Mean mid cost | Labour share of cost |
|---|---|---|---|---|
| **Made-to-measure factory (default)** | $133 to $423 | $180 to $458 | $562 | 54% |
| Atelier finish | $416 to $1,062 | $472 to $1,193 | $1,799 | 77% |
| Bulk factory (run of 50) | $162 to $501 | $208 to $536 | $722 | 58% |

Labour share is total labour over total cost, summed over all 189 pieces at
mid estimates.

What each route's per-piece cost includes beyond materials, trims, labour
and overhead (`environments.json`):

| Route | Pattern/setup per piece | Freight per piece | Lead time |
|---|---|---|---|
| MTM factory | $5 to $25: pattern generated from the fit block, marker and cutting plan; no toile | $6 to $18: consolidated air freight for the batch (duties quoted separately) | 3 to 6 weeks |
| Atelier finish | $40 to $120: pattern adapted from the fit block, one fitting | $0 to $10: local delivery | 2 to 6 weeks |
| Bulk factory | $400 to $1,200 per style, spread over the run of 50 | $2 to $8 | 6 to 12 weeks |

On these planning rates a bulk run is not cheaper per piece than the MTM
factory (median mid cost $328 against $285), because its labour rate and
per-style setup are higher. Bulk only makes sense for a style many clients
order in graded sizes.

The mean sits far above the median because of embellished pieces: 19 specs
(beaded and sequinned gowns, a beaded bustier, two bags and a shoe) carry at
least 3,000 labour minutes at the high end. The dearest, DR-115, has a mid
cost of about $5,142 on the MTM route with hand embellishment and $20,824
with atelier finish. **Use the median for planning and quote the embellished
pieces individually** (section 1a).

Median price per piece at each markup (median mid cost x (1 + markup)):

| Route | +40% | +50% (default) | +60% |
|---|---|---|---|
| MTM factory | $399 | $427 | $456 |
| Atelier finish | $1,037 | $1,111 | $1,185 |
| Bulk factory | $459 | $491 | $524 |

Mean mid cost by category (MTM / atelier finish): dresses $1,244 / $4,204
(pulled up by the gowns), outerwear $489 / $1,047, bags $426 / $1,390, tops
$378 / $1,263, lounge $351 / $681, shoes $330 / $1,078, suits $286 / $731,
skirts $216 / $506, trousers $195 / $479, accessories $119 / $307, knits
$119 / $294, swim $94 / $242.

Where the cost goes. Materials and trims average about $172 a piece on every
route (the spec sets them, not the route). On the MTM route labour is 54% of
cost, so **the factory labour rate and the minutes per piece still decide
most of the estimate**, and the first factory quotes matter more than any
fabric negotiation.

### 1a. Embellishment method

41 pieces (22 dresses, 9 shoes, 6 bags, 3 tops, 1 lounge piece) carry an
`embellishment_method` option, added by `wardrobe.py embellish-options`:

| Method | What the maker does | Median mid cost of the 41 (MTM) | Same, atelier finish |
|---|---|---|---|
| Hand (default, as specified) | The factory's embroidery workshop hand-sews the beads, sequins, crystals or embroidery | $1,142 | $3,913 |
| Machine | Multi-head machine embroidery plus hot-fix crystals; hand-finish edges and focal stones | $824 | $2,065 |
| Ready-embellished | Pre-beaded or sequinned fabric, or beaded lace appliques, hand-tacked at seams | $855 | $1,966 |

Machine and ready-embellished cut the piece's embellishment minutes to 30%
and 20% of the hand estimate and add $15 to $60 or $40 to $180 of trims.
Labour never drops below 30% of the spec's own minutes (`labour_floor_pct`);
that floor binds for 28 of the 41 pieces on the machine method and 30 on
ready-embellished, at the low or high end. Examples at +50% on the MTM
route: DR-115 is $2,603 to $12,824 by hand, $1,070 to $6,819 by machine and
$1,112 to $6,148 ready-embellished; DR-134 is $2,066 to $10,129 by hand and
$857 to $5,307 by machine. Hand embellishment is the biggest single
estimate risk, so it is the first thing to get quoted.

**Markup is not margin.** A +40/50/60% markup gives a gross margin of
28.6/33.3/37.5% of price. That is below the repository's 40% product-margin
floor (`portfolio/monetization/mrr.yaml`). The owner set cost plus 40 to 60%
for this venture on purpose, as the value proposition, so the pieces stay
there. The margin target has to be met by the recurring services in
section 5, which are not priced at cost plus.

## 2. A 100-piece wardrobe: P&L at +40/50/60%

The wardrobe is the planner's default 100-piece plan (`store/js/plan.js`
`buildPlan` with `DEFAULT_ANSWERS`: work 30, day 30, evening 15, travel 15,
resort 10, temperate climate, no budget). It contains 26 tops, 20 dresses,
14 trousers, 10 knits, 6 suits, 6 skirts, 6 outerwear, 3 bags, 3 shoes,
3 lounge, 2 accessories and 1 swim piece; 11 of them have the
embellishment option. Totals are summed line by line with `orderTotals()`,
which adds the order-level charges, so these are the figures the cart would
show for a first order.

**Order-level charges** (marked up like any line, `order_level()`):

| Charge | Cost | Price at +50% |
|---|---|---|
| Fit block (once per client, first garment order) | $250 to $600 | $375 to $900 |
| Batch setup (once per factory order) | $80 to $200 | $120 to $300 |
| **Total for a first MTM order** | **$330 to $800** | **$495 to $1,200** |

**Default plan, whole wardrobe on the MTM factory route as one batch (low
to high):**

| | +40% | +50% | +60% |
|---|---|---|---|
| Price to client | $25,644 to $93,743 | $27,475 to $100,439 | $29,307 to $107,135 |
| Cost (pieces + fit block + batch setup) | $18,317 to $66,959 | same | same |
| Gross profit | $7,327 to $26,784 | $9,158 to $33,480 | $10,990 to $40,176 |
| 30% deposit | $7,693 to $28,123 | $8,243 to $30,132 | $8,792 to $32,141 |

Cost breakdown: materials $6,277 to $13,572, trims $2,023 to $6,897, labour
$6,777 to $34,762 (941 to 1,655 factory hours after the route's efficiency
factor), overhead $1,809 to $6,628, per-piece patterns $500 to $2,500,
freight $600 to $1,800, and the fit block plus batch setup $330 to $800.
The one-time charges are about 1 to 2% of the order's cost.

**The same plan with machine embellishment** on its 11 embellished pieces:
cost $14,882 to $53,325; price $20,834 to $74,655 at +40%, $22,322 to $79,987
at +50% and $23,811 to $85,320 at +60%. Ready-embellished gives $22,784 to
$79,125 at +50%.

**Atelier finish on dresses, suits and outerwear**, everything else on the
MTM factory (the upgrade case): cost $48,143 to $144,145; price $67,401 to
$201,803 at +40%, $72,215 to $216,217 at +50% and $77,029 to $230,632 at
+60%; gross profit $24,072 to $72,072 at +50%.

**Every piece with atelier finish:** cost $66,049 to $190,494 (fit block
included; no batch setup); price $99,074 to $285,741 at +50%.

**A budget-capped "core" wardrobe.** With a budget set, the planner swaps the
dearest pieces for the cheapest similar piece in the same category. Its floor
for 100 pieces on the MTM route (it can go no cheaper) is $10,461 to $32,759
at +50%; a $50,000 budget gives $14,973 to $44,026. The unconstrained
default plan picks several embellished pieces: the five dearest (DR-134,
TP-124, DR-117, DR-110, DR-112) make up 28 to 39% of its estimate (DR-134
alone is $2,066 to $10,129). **The budget-capped core wardrobe costs the
client about a third of the default plan.**

What the P&L leaves out **[A]**:
- card or processor fees of about 3% of price, which cut gross profit by 3%
  of revenue;
- import duties and taxes on the factory shipment, which depend on the
  destination and are quoted separately (`environments.json`
  `freight_covers`; `apparel/makers/README.md`, "Compliance");
- delivery from the studio to the client;
- remakes: alterations for fit are included (`GOALS.md`). The fit block
  should cut remakes, but until real remake rates are known set aside a
  fit-risk reserve of 5 to 10% of cost;
- the owner's own hours (section 4).

At +50%, after a 3% fee and an 8% fit reserve, the gross margin is about
33.3% - 3% - 5.3% = 25% of price. On the default MTM wardrobe that is about
$6,900 to $25,100 of contribution.

## 3. Deposit cash flow

The store takes a 30% deposit (`store/config.json` `depositPct`). Factories
and makers normally want money up front too. **[A]** Assume 50% of cost at
order and 50% before shipping.

Per $1,000 of price (cost = 1,000 / (1 + markup)):

| Stage | +40% (cost $714) | +50% (cost $667) | +60% (cost $625) |
|---|---|---|---|
| Client deposit 30% in | +300 | +300 | +300 |
| Maker 50% out | -357 | -333 | -313 |
| **Cash after order** | **-57** | **-33** | **-13** |
| Maker balance out before shipping | -357 | -333 | -313 |
| Client balance 70% in before delivery | +700 | +700 | +700 |
| **End (gross profit)** | **+286** | **+333** | **+375** |

**The 30% deposit does not cover a 50% maker deposit at any markup in the
range.** On the default wardrobe at +50% ($27,475 to $100,439) the owner
would be about $900 to $3,300 out of pocket from order to delivery. Fixes, in
order of preference:

1. **Take the fit block as its own first stage, paid in full** ($375 to $900
   at +50%). It is the step that proves the fit, it is the client's only
   sunk cost if she stops there, and it carries no factory deposit.
2. **Negotiate factory terms of 30/70**, which is easier with repeat
   batches.
3. **Stage payments** to match `store/lib/order.mjs` statuses: 30% at
   `deposit_paid`, 40% at `fitting` sign-off, 30% before `shipped`. This
   needs a terms and checkout change (not owned here; see `NEXT.md`).
4. **Release in capsules.** This caps the gap at about 3.3% of each
   capsule's price, but every extra factory order adds a batch setup ($80 to
   $200 of cost), so five capsules of 20 cost $320 to $800 more than one
   batch of 100. One batch is the default; capsules are for clients who want
   to see pieces before committing.

The client never pre-pays more than the work in progress. The worst case is
a client who abandons the order after the fit block; with the fit block paid
in full as stage 1, nothing is owed to a factory at that point.

## 4. Capacity limits

| Limit | Planning figure | Effect |
|---|---|---|
| Factory hours | 941 to 1,655 hours per default wardrobe on the MTM route | This is the factory's capacity, not ours. A batch of 100 pieces is a normal order for a made-to-measure factory **[A]**. |
| Lead time | Fit block **[A]** 2 to 4 weeks (toile, fitting, corrections); MTM factory 3 to 6 weeks per batch (`environments.json`); freight and customs **[A]** 1 to 2 weeks | A full wardrobe takes about 2 to 3 months **[A]**, against 6 to 9 months when every piece had its own toile. |
| Owner hours | **[A]** Consultation 3 h; measuring 2 h; fit block fitting 2 h; QA on arrival 15 min a piece (25 h); try-on of the delivered batch 10 min a piece (17 h); RFQ, order and alteration admin about 30 h | About 50 to 80 owner hours per wardrobe. |
| Owner time | **[A]** About 1,000 hours a year for clients | **About 12 to 20 wardrobes a year with no staff.** Beyond that, the next hire is a fitter or stylist, not a developer. |
| Atelier finish | 2 to 6 weeks a piece, with a fitting per piece | Use it for the few pieces that need hand finishing, not as the default; each one adds owner fitting time. |
| Embellishment | 19 pieces at 3,000+ labour minutes (high end); 41 with a method choice | Hand embellishment depends on the factory's embroidery workshop (`apparel/makers/README.md` §2). Quote these first, and offer machine or ready-embellished where the client accepts it. |

Revenue at that ceiling: 12 to 20 default MTM wardrobes a year at +50% is
about $0.33M to $2.0M of price and $110k to $670k of gross profit (low to
high estimates). The binding constraint is the owner's hours and sales, not
making capacity. Partial wardrobes and capsules (10 to 30 pieces) carry the
same fit block and batch setup, so those charges weigh more on small orders,
and they are the likelier first orders.

## 5. Recurring revenue: a wardrobe membership

The repository's north star is $10k MRR (`mrr.yaml`). One-off wardrobes are
lumpy, so the membership turns a finished wardrobe into a monthly service.
**The pieces stay inside the custom model**: every new piece is still made to
order and billed at cost plus a stated markup. The membership sells the
service around them, which is what a client with 100 made-to-measure pieces
actually needs. Because her fit block is on file, a refresh piece needs no
new fitting before it is cut.

**Wardrobe Care** **[A]** (all figures are assumptions to test, not offers):

| Included each year | Cost to us (mid) | Basis |
|---|---|---|
| Re-measure and fit check, twice a year; fit block updated if her measurements change | $15/mo | 2 x 1.5 h owner or fitter time at $60/h **[A]** |
| Alterations for body change or wear, up to 8 local-maker hours | $40/mo | 8 h at $60/h, the atelier-finish labour midpoint (`environments.json`: $0.75 to $1.25/min) |
| Seasonal refresh: 4 styling sessions to plan the season's 3 to 6 new custom pieces | $50/mo | 4 x 2 h at $75/h **[A]** |
| Off-season storage and care of up to 40 pieces | $40/mo | **[A]** Share of a climate-controlled unit plus cleaning |
| Collection and return, 4 times a year | $15/mo | **[A]** $45 each way, insured courier |
| Processor fees | 3.5% of fee | **[A]** |
| **Total cost to serve** | **about $160 + 3.5%** | |

| Price | Gross margin | Members for $10k MRR |
|---|---|---|
| $300/mo | 43% | 34 |
| **$350/mo** | **51%** | **29** |
| $450/mo | 61% | 23 |

The working price is **$350 a month**, or **$450** with the member rate
below. Member perk: new pieces at the bottom of the band (+40% instead of
+50%). This lowers piece margin only, never below the stated range, and it
gives members a reason to order their refresh pieces through us. For example,
4 refresh pieces a year at the MTM median ($285 mid cost, so $1,140 of cost)
bring in about $1,596 of revenue at +40%, about $456 of it gross profit, on
top of the fee. A refresh order of its own also carries a batch setup ($80 to
$200 of cost), so refresh pieces are best batched once a season.

**Can it reach $10k MRR?** It needs about 29 members at $350. If half of
finished wardrobe clients join **[A]**, that is about 58 wardrobes, roughly
3 to 5 years at the owner-only capacity in section 4. **Wardrobes alone are
too slow.** Two ways to widen the funnel that stay inside the custom model:
1. **Capsule clients** (10 to 30 custom pieces) also join, since care and
   alterations matter from the first fitted piece.
2. **Care for an existing wardrobe**: storage, alterations and seasonal
   styling for clothes we did not make, as a lower tier (**[A]** $150 to
   $200 a month, about 40% margin, because it has no refresh sessions). This
   is the entry point, and the refresh pieces are where custom orders come
   from.

Constraints to check before selling it:
- **Alterations and storage are local services.** The membership works only
  where we have a fitter and storage (one city first).
- **Payment rail.** `mrr.yaml` names Paddle. Paddle is a merchant of record
  for software and digital products, so check that it accepts a membership
  for physical services, and the piece checkout, before relying on it. Card
  processors that handle subscriptions for physical services are the
  fallback. This is the owner's decision (`NEXT.md` step 1).
- Storage means holding client property. Insurance and written custody terms
  are needed before the first piece goes into store (draft for legal review).

## 6. What would change these numbers most

1. **Real factory labour quotes**, since labour is 54% of cost on the
   default route. Run `rfq.py packet` on 5 to 10 representative pieces and
   get quotes first (`NEXT.md`).
2. **Embroidery workshop quotes** for the hand-embellished pieces, and
   whether machine or ready-embellished methods are acceptable to clients.
3. The fit block's real cost and how often a block-generated pattern still
   needs alteration, which replaces the 5 to 10% reserve.
4. Freight, duties and factory payment terms, which decide the landed cost
   and the cash gap in section 3.
5. Membership take-up, which is unknown until it is offered.

## Reproduce

From `ventures/petal-and-wing/`:

```bash
# Section 1: per-route medians, quartiles, means and labour share over every piece
python3 - <<'EOF'
import sys, statistics as st; sys.path.insert(0, "apparel/tools"); import wardrobe as w
ps = w.load(); mid = lambda c, k="unit_cost": (c["low"][k] + c["high"][k]) / 2
for env in w.ENV_ORDER:
    c = [w.cost(p, env) for p in ps]; m = [mid(x) for x in c]; q = st.quantiles(m, n=4)
    print(env, "median %.0f to %.0f" % (st.median([x["low"]["unit_cost"] for x in c]), st.median([x["high"]["unit_cost"] for x in c])),
          "p25 %.0f p75 %.0f mean %.0f labour %.2f" % (q[0], q[2], st.mean(m), sum(mid(x, "labour") for x in c) / sum(m)))
emb = [p for p in ps if any(o["id"] == "embellishment_method" for o in p["tailoring_options"])]
for meth in ("hand", "machine", "ready"):
    print(meth, "%.0f" % st.median([mid(w.cost(p, "mtm_factory", selected={"embellishment_method": meth})) for p in emb]))
EOF

# Section 2: the planner's default 100-piece wardrobe, priced by store/lib/pricing.mjs
# (orderTotals adds the fit block and batch setup; wardrobe.py order_level() gives the same)
node --input-type=module -e '
import { readFileSync, readdirSync } from "node:fs";
import { build } from "./store/build.mjs";
import { loadCatalog } from "./store/lib/catalog.mjs";
import { orderTotals } from "./store/lib/pricing.mjs";
import * as plan from "./store/js/plan.js";
import { makePriceOf } from "./store/js/shop.js";
const out = "/tmp/pw-catalog.json"; build({ out });
const cat = loadCatalog(readFileSync(out, "utf8"));
const raw = new Map(readdirSync("apparel/pieces").filter(f => f.endsWith(".json"))
  .map(f => { const o = JSON.parse(readFileSync("apparel/pieces/" + f, "utf8")); return [o.id, o]; }));
const p = plan.buildPlan(cat, plan.DEFAULT_ANSWERS, { priceOf: makePriceOf(cat.env) });
const emb = (q) => q.tailoring_options.some(o => o.id === "embellishment_method");
for (const [name, route, opts] of [["mtm", "mtm_factory", () => ({})], ["atelier", "atelier_one_off", () => ({})],
    ["mtm+machine", "mtm_factory", q => emb(q) ? { embellishment_method: "machine" } : {}]])
  for (const m of [0.4, 0.5, 0.6]) {
    const t = orderTotals(p.items.map(it => ({ piece: it.id, route, qty: 1, options: opts(raw.get(it.id)) })), cat.env, m, 0.3, raw);
    console.log(name, m, t.cost.map(Math.round), t.price.map(Math.round), t.deposit.map(Math.round), t.orderLevel.map(x => x.id));
  }'
```

The Node snippet writes the catalogue to `/tmp` so that `store/data/catalog.json`
is not changed. The committed one was built from 81 pieces and is stale
against the 189 specs now in `apparel/pieces/`.
