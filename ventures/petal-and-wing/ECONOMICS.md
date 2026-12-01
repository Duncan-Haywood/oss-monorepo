# Petal & Wing: unit economics

Planning numbers for the custom-order model: every piece is made to order
for one client by an outside maker, and the price is the estimated making cost
plus a stated markup of 40 to 60% (`GOALS.md`). Nothing is held in stock, so
the business has no inventory risk. It does carry fitting, remake and
cash-timing risk, and its capacity is bounded by makers' hours and the
owner's.

> **These are estimates, not results.** Every cost below comes from the
> planning rates in `apparel/environments.json` and the ranges in each
> `apparel/pieces/*.json`. No maker has quoted any piece, no client has
> ordered, and no membership exists. Each number changes when a real quote
> lands (`apparel/tools/rfq.py quotes`). Assumptions that are not in a repo
> file are marked **[A]**. Not financial advice.

Snapshot: 189 piece specs, computed 2026-12-01. Rerun the commands in
[Reproduce](#reproduce) after any change to pieces or rates.

## 1. Cost and price per piece, by production route

Unit cost at quantity 1 with default tailoring options. Python figures come
from `wardrobe.py cost()` and the 100-piece figures from `store/lib/pricing.mjs`,
which matches the Python to the cent (parity test).

| Route | Median cost (low to high) | Middle 50% of pieces (mid cost) | Mean mid cost | Labour share of cost |
|---|---|---|---|---|
| Atelier / tailor one-off | $729 to $2,141 | $915 to $2,239 | $3,364 | 78% |
| Made-to-measure factory | $307 to $925 | $420 to $932 | $1,358 | 66% |
| Bulk factory (run of 50) | $160 to $493 | $203 to $531 | $717 | 59% |

The mean sits far above the median because of 19 hand-embellished pieces
(beaded and sequinned gowns, a beaded bustier) with at least 3,000 labour
minutes at the high end. The dearest, DR-115, has a mid cost of about $38,900
on the atelier route. **Use the median for planning and quote the embellished
pieces individually.**

Median price per piece at each markup (median mid cost x (1 + markup)):

| Route | +40% | +50% (default) | +60% |
|---|---|---|---|
| Atelier one-off | $2,003 | $2,147 | $2,290 |
| MTM factory | $862 | $924 | $986 |
| Bulk factory | $452 | $485 | $517 |

Mid cost by category (atelier / MTM): dresses $7,751 / $3,053 (pulled up by
the gowns), bags $2,636 / $1,059, tops $2,434 / $970, shoes $2,078 / $837,
outerwear $1,829 / $891, suits $1,384 / $617, lounge $1,208 / $620, skirts
$985 / $457, trousers $949 / $432, accessories $670 / $300, knits $642 / $292,
swim $560 / $251.

Where the cost goes. On the atelier route materials and trims average about
$172 a piece. Labour is 78% of cost and the setup charge (pattern, toile,
fitting) adds $150 to $450 per style. **The labour-rate and minutes
assumptions decide nearly everything**, so the first maker quotes matter more
than any fabric negotiation.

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
3 lounge, 2 accessories and 1 swim piece. Totals are summed line by line with
`orderTotals()`, so these are the figures the cart would show.

**Default plan, all pieces on the atelier route (low to high):**

| | +40% | +50% | +60% |
|---|---|---|---|
| Price to client | $154,785 to $520,130 | $165,841 to $557,282 | $176,897 to $594,434 |
| Maker cost | $110,561 to $371,522 | same | same |
| Gross profit | $44,224 to $148,609 | $55,280 to $185,761 | $66,337 to $222,913 |
| 30% deposit | $46,436 to $156,039 | $49,752 to $167,185 | $53,069 to $178,330 |

Cost breakdown: materials and trims $8,301 to $20,470, setup $15,000 to
$45,000, and 1,310 to 2,303 maker hours (after the route's efficiency
factor).

**The same plan on the MTM-factory route:** price $65,674 to $232,912 at +50%
($61,296 to $248,440 across 40 to 60%), cost $43,783 to $155,275, gross profit
$21,891 to $77,637 at +50%.

**Mixed routing** (dresses, suits and outerwear at an atelier, everything else
MTM factory), which is the likely real case: cost $83,860 to $287,000; price
$117,404 to $401,800 at +40%, $125,790 to $430,500 at +50% and $134,176 to
$459,200 at +60%; gross profit $41,930 to $143,500 at +50%.

**A budget-capped "core" wardrobe.** With a budget set, the planner swaps the
dearest pieces for the cheapest similar piece in the same category. Its floor
for 100 pieces (it can go no cheaper) is $58,199 to $171,753 at +50% on the
atelier route and $25,341 to $78,339 on MTM. A $250,000 budget gives
$74,501 to $214,720 (atelier). The unconstrained default plan picks several
embellished pieces: the five dearest (four gowns and a beaded bustier) make
up 43 to 49% of its estimate (DR-134 alone is $20,571 to $74,259). **The
budget-capped core wardrobe costs the client about a third of the default
plan.**

What the P&L leaves out **[A]**:
- card or processor fees of about 3% of price, which cut gross profit by 3%
  of revenue;
- shipping and insured delivery between maker, studio and client;
- duties if a maker is abroad (see `apparel/makers/README.md`, "Compliance");
- remakes: alterations for fit are included (`GOALS.md`), so set aside a
  fit-risk reserve of 5 to 10% of cost until real remake rates are known;
- the owner's own hours (section 4).

At +50%, after a 3% fee and an 8% fit reserve, the gross margin is about
33% - 3% - 5% = 25% of price. On the mixed-route wardrobe that is roughly
$31,000 to $108,000 of contribution.

## 3. Deposit cash flow

The store takes a 30% deposit (`store/config.json` `depositPct`). Makers
normally want money up front too. **[A]** Assume 50% of cost at order and 50%
on delivery, plus the setup charge with the first half.

Per $1,000 of price (cost = 1,000 / (1 + markup)):

| Stage | +40% (cost $714) | +50% (cost $667) | +60% (cost $625) |
|---|---|---|---|
| Client deposit 30% in | +300 | +300 | +300 |
| Maker 50% out | -357 | -333 | -313 |
| **Cash after order** | **-57** | **-33** | **-13** |
| Maker balance out at delivery | -357 | -333 | -313 |
| Client balance 70% in before shipping | +700 | +700 | +700 |
| **End (gross profit)** | **+286** | **+333** | **+375** |

**The 30% deposit does not cover a 50% maker deposit at any markup in the
range.** On a $165,841 wardrobe at +50% the owner would be about $5,500 out of
pocket from order to delivery, and about $18,600 at the high estimate. Fixes, in
order of preference:

1. **Release production in capsules** of 10 to 20 pieces. Each capsule takes
   its own deposit, and the first fitting proves the pattern before the rest
   are cut. This caps the exposure at about 3% of one capsule's price
   (roughly $550 to $1,100 at the low estimate for 10 to 20 pieces of the
   default plan at +50%) and limits remake risk.
2. **Stage payments** to match `store/lib/order.mjs` statuses: 30% at
   `deposit_paid`, 40% at `fitting` sign-off, 30% before `shipped`. This
   needs a terms and checkout change (not owned here; see `NEXT.md`).
3. **Negotiate maker terms of 30/70**, which is easier on the MTM route with
   repeat volume.
4. Raise the deposit to 35 to 40% on the atelier route only.

The client never pre-pays more than the work in progress. The worst case is
a client who abandons the order after the toile: the deposit covers the setup
charge on the atelier route ($150 to $450 a style, versus a 30% deposit of
$644 on a median $2,147 piece).

## 4. Capacity limits

| Limit | Planning figure | Effect |
|---|---|---|
| Maker hours | 1,310 to 2,303 hours per default wardrobe (atelier). **[A]** About 1,600 productive hours per full-time maker each year | Each wardrobe takes 0.8 to 1.4 maker-years. Delivering one in 6 months needs 2 to 3 makers in parallel. |
| Lead time per piece | 2 to 6 weeks atelier, 3 to 6 MTM (`environments.json`) | One capsule a month is a realistic pace. A full wardrobe takes about 6 to 9 months. |
| Fittings | **[A]** Consultation 3 h; measuring 2 h; about 20 min of fitting per piece (33 h per wardrobe, batched into 6 to 8 sessions); QA 15 min a piece (25 h) | About 100 to 150 owner hours per wardrobe. |
| Owner time | **[A]** About 1,000 hours a year for clients | **About 6 to 10 wardrobes a year with no staff.** Beyond that, the next hire is a fitter or stylist, not a developer. |
| Setup per style | One toile per style on the atelier route | A 100-piece plan with 100 distinct styles carries 100 setups ($15k to $45k). Repeating a proven style across colourways (the planner allows up to 3) is the cheapest saving available. |
| Embellishment | 19 pieces at 3,000+ maker minutes (high end) | Specialist hand-work is the scarcest skill (`apparel/makers/README.md` §2). Quote and schedule these first. |

Revenue at that ceiling: 6 to 10 mixed-route wardrobes a year at +50% is
about $0.75M to $4.3M of price and $250k to $1.4M of gross profit (low to high
estimates). The binding constraint is people, not demand modelling. Partial
wardrobes and capsules (10 to 30 pieces) use the same owner hours per piece
and are the likelier first orders.

## 5. Recurring revenue: a wardrobe membership

The repository's north star is $10k MRR (`mrr.yaml`). One-off wardrobes are
lumpy, so the membership turns a finished wardrobe into a monthly service.
**The pieces stay inside the custom model**: every new piece is still made to
order and billed at cost plus a stated markup. The membership sells the
service around them, which is what a client with 100 made-to-measure pieces
actually needs.

**Wardrobe Care** **[A]** (all figures are assumptions to test, not offers):

| Included each year | Cost to us (mid) | Basis |
|---|---|---|
| Re-measure and fit check, twice a year | $15/mo | 2 x 1.5 h owner or fitter time at $60/h **[A]** |
| Alterations for body change or wear, up to 8 maker hours | $60/mo | 8 h at $90/h, the atelier labour midpoint (`environments.json`: $1 to $2/min) |
| Seasonal refresh: 4 styling sessions to plan the season's 3 to 6 new custom pieces | $50/mo | 4 x 2 h at $75/h **[A]** |
| Off-season storage and care of up to 40 pieces | $40/mo | **[A]** Share of a climate-controlled unit plus cleaning |
| Collection and return, 4 times a year | $15/mo | **[A]** $45 each way, insured courier |
| Processor fees | 3.5% of fee | **[A]** |
| **Total cost to serve** | **about $180 + 3.5%** | |

| Price | Gross margin | Members for $10k MRR |
|---|---|---|
| $300/mo | 37% (below the 40% floor) | 34 |
| **$350/mo** | **45%** | **29** |
| $450/mo | 57% | 23 |

The working price is **$350 a month**, or **$450** with the member rate
below. Member perk: new pieces at the bottom of the band (+40% instead of
+50%). This lowers piece margin only, never below the stated range, and it
gives members a reason to order their refresh pieces through us. For example,
4 refresh pieces a year at the MTM median ($616 mid cost, so $2,464 of
cost) bring in about $3,450 of revenue at +40%, about $985 of it gross
profit, on top of the fee.

**Can it reach $10k MRR?** It needs about 29 members at $350. If half of
finished wardrobe clients join **[A]**, that is about 58 wardrobes, roughly
6 to 10 years at the owner-only capacity in section 4. **Wardrobes alone are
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

1. **Real labour quotes**, since labour is 66 to 78% of cost. Run
   `rfq.py packet` on 3 to 5 anchor pieces and get quotes first (`NEXT.md`).
2. Embellishment minutes for the 19 heavy pieces.
3. Remake rate after the first fittings, which replaces the 5 to 10% reserve.
4. Maker payment terms, which decide the cash gap in section 3.
5. Membership take-up, which is unknown until it is offered.

## Reproduce

From `ventures/petal-and-wing/`:

```bash
# Section 1: per-route medians, means and quartiles over every piece
python3 - <<'EOF'
import sys, statistics as st; sys.path.insert(0, "apparel/tools"); import wardrobe as w
ps = w.load()
for env in w.ENV_ORDER:
    c = [w.cost(p, env) for p in ps]
    mid = [(x["low"]["unit_cost"] + x["high"]["unit_cost"]) / 2 for x in c]
    q = st.quantiles(mid, n=4)
    print(env, len(ps), "median %.0f p25 %.0f p75 %.0f mean %.0f" % (st.median(mid), q[0], q[2], st.mean(mid)))
EOF

# Section 2: the planner's default 100-piece wardrobe, priced by store/lib/pricing.mjs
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
for (const route of ["atelier_one_off", "mtm_factory"]) for (const m of [0.4, 0.5, 0.6]) {
  const t = orderTotals(p.items.map(it => ({ piece: it.id, route, qty: 1 })), cat.env, m, 0.3, raw);
  console.log(route, m, t.cost.map(Math.round), t.price.map(Math.round), t.deposit.map(Math.round));
}'
```

The Node snippet writes the catalogue to `/tmp` so that `store/data/catalog.json`
is not changed. The committed one was built from 81 pieces and is stale
against the 189 specs now in `apparel/pieces/`.
