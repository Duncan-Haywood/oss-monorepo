# Petal & Wing: marketing plan

The story the brand is marketed on, the channels, a 90-day plan and how to
measure it. It sits alongside [`../sales/README.md`](../sales/README.md) (one-to-one
selling) and [`../BRAND.md`](../BRAND.md) (voice, palette, imagery). The ground rules in
[`../GOALS.md`](../GOALS.md) win any conflict.

> Draft plan, written 2026-12-02. Not legal advice. Every channel rule below
> follows the outreach rules in `sales/README.md`.

## The story, in one breath

The owner, 2026-12-02: *sales get put back into more designs.*

> Every Petal & Wing piece is made for one person and priced in the open. What we
> make on each sale goes back into new designs, and the ledger is open.

The name: *petal* is the piece shaped to one person, *wing* the freedom of a fit
that moves and a price you can see through (`BRAND.md`, "The name"). The story is
the brand's reason to exist beyond the price: a small house that grows its
collection with every order, in the open.

It fits the cost-plus promise the store already makes. We show the cost of
every piece ([`../store/pricing.html`](../store/pricing.html)), so we also show
where the margin goes ([`../store/story.html`](../store/story.html), from
[`../store/data/reinvest.json`](../store/data/reinvest.json)).

### Message house

| Layer | Message | Proof a reader can check |
|---|---|---|
| Roof | Made for one person, priced in the open, and the margin goes back into the designs. | `pricing.html`, `story.html` |
| Pillar 1: made for you | Cut from your own fit block; jewelry cast in your metal and stone. | `how-it-works.html`, `measure.html` |
| Pillar 2: honest price | Cost plus 40–60%, every cost line shown, a written quote before any deposit. | `pricing.html`, `terms.html` |
| Pillar 3: a growing house | The margin funds new designs; running totals in the open ledger. | `story.html` ledger |

## What the story lets us say, and what it does not

The reinvestment promise is a claim about money, so it is held to the same
bar as a price.

| We can say | We do not say, until it is true and recorded |
|---|---|
| "Our margin goes back into new designs." | "100% of profits", or any percentage the ledger does not show. |
| "The ledger starts at zero; here it is." | Any total, count of sales or of new designs the ledger does not show. |
| "Every order helps the collection grow." | "Charity", "giving back", "donation" or any cause-marketing wording: this is a business reinvesting, not a charity. |
| "This sample was cast from the same model you order." | Showing a sample as a finished client piece. |

**Updating the ledger** (the owner, or an agent with the figures in hand):
add one entry to `store/data/reinvest.json` per sale (`kind: "sale"`, amount
= our margin after making cost and processor fees), per design spend
(`"design"`). Labels are public: no client names. Set `updated`, then run `node --test store/js/story.test.mjs`. Merging
publishes it.

## Who we are talking to

The three client profiles in `sales/README.md` ("Who we serve"). The story adds a
fourth, softer audience: **people who like the look** (florals, butterflies,
hearts, bows, pink and plum) and follow along before they buy. They are the
top of the funnel; most will buy jewelry before a wardrobe.

## Channels, in priority order

1. **Pinterest** (first). The aesthetic is already a Pinterest aesthetic: the
   collection was designed from the owner's boards (`jewelry/INSPIRATION.md`,
   `apparel/README.md`). Pins of flat sketches, palettes and labelled AI
   visualisations, each linking to its product page. Boards: one per
   collection line and one per matching set. Our own images only; every AI image labelled; no repinning other
   brands' products as ours.
2. **Search (SEO).** The store already publishes a sitemap, product structured
   data and a Merchant feed (`store/build-seo.mjs`). Next pages, each one a
   real guide rather than a thin keyword page: "made-to-measure dress cost,
   itemised", "what a fit block is and why you need only one", "custom
   sterling silver ring cost, cast to order". Fold into one post per topic.
3. **Instagram and TikTok: the build log.** A recurring series, *From model to
   metal*: a design from sketch to CAD model to cast, set and polished piece,
   with the real cost lines. It only starts once real making starts (`NEXT.md` steps 2
   and 3); until then post design-process content (flats, palettes, CAD
   renders of jewelry), labelled.
4. **The monthly ledger post.** On the 1st of each month: what came in, what
   went into designs, and the new designs added.
   It is honest content that nobody else can make, and it repeats the story
   every month. Zero is a fine first post.
5. **Stylists and personal shoppers.** The partner programme in
   `sales/README.md`, with the story as the opener.

Not doing: paid ads (unattended paid spend needs the owner's approval, and
there is nothing to convert on until checkout exists), bought followers or
engagement, influencer gifting without written disclosure, cold DMs.

## 90-day plan

Week numbers count from when the owner says go. Steps marked **Owner** need
an account or a decision only the owner can make (`CLAUDE.md`, "Flag the owner").

| Weeks | Work | Done when |
|---|---|---|
| 0–1 | **Owner:** create the Pinterest business account and the Instagram handle under the Petal & Wing name (publishing under a public name). | Handles exist; links added to `store/assets/layout.js` footer. |
| 1–2 | Pin 30 pieces: flats and labelled AI visualisations, each with its product link and UTM (below). Create one board per matching set. | 30 pins live; boards live. |
| 2–4 | Write the first SEO guide (made-to-measure cost, itemised) using `ECONOMICS.md` numbers labelled as estimates. | Merged and in the sitemap. |
| 4 | First monthly ledger post (likely zero sales: say so). | Posted; ledger `updated` set. |
| 4–8 | Design-process posts, 2 a week, from real files: a jewelry CAD render, a tech pack page, a cost breakdown. | 16 posts; usage readings recorded. |
| 8–12 | *From model to metal* episode 1 once the first test cast exists (`NEXT.md` step 3). Second SEO guide (fit block). | Episode posted with real cost lines; guide merged. |

## Measuring it

- **On the store:** `assets/usage.js` counts, locally and anonymously,
  `story.view`, `story.cta.shop|plan|jewelry` and the home page's
  `story` CTA. These are browser-local today; a hosted counter arrives with
  hosting (`NEXT.md` step 6).
- **Links from channels:** tag every link with
  `?utm_source=<pinterest|instagram|tiktok|newsletter>&utm_medium=social&utm_campaign=<series>`
  (series: `ledger`, `model-to-metal`, `design-process`, `guide`).
- **What counts:** quote requests (order files sent) by source, then deposits.
  Followers are a leading signal only.
- Record readings in `portfolio/usage/usage.yaml` when they exist. No reading
  means unmeasured, not zero.

## Content ideas backed by files

- "What this dress costs to make": one piece's cost lines from `pricing.html`.
- "From pin to pattern": an inspiration silhouette made original, with the IP
  notes kept private (`apparel/README.md`).
- "A ring from code": a jewelry design's parameters and its CAD render
  (`jewelry/`).
- "Planning a 100-piece wardrobe": the planner in `plan.html`, with a worked
  example built from the catalogue.
- "Hand, machine or ready-embellished": the three estimates for one gown.

## Decisions

Recorded here as the owner makes them.

- 2026-12-02 (owner): the margin from sales goes back into more designs.
- 2026-12-05 (owner): no explicit mentions of the person behind the brand's
  name on the site or in marketing; the brand name stays.
