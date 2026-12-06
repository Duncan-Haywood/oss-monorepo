# Petal & Wing brand guide

The guide for anyone writing copy, choosing colours or making images for Petal & Wing.
The ground rules in [`GOALS.md`](GOALS.md) win any conflict with this file. The CSS
implementation is [`store/assets/theme.css`](store/assets/theme.css), documented in
[`store/STYLE.md`](store/STYLE.md); this file explains the choices and the words around them.

## 1. Who we are, in one line

> Clothes and jewelry made for one person, from good materials, at cost plus 40–60%,
> with the cost shown.

Petal & Wing makes made-to-measure apparel and custom jewelry to order. A client chooses a
piece, tailors it, gives her measurements once and is fitted once for her fit block, and a
maker builds every piece from that block. The price is
the estimated making cost plus a stated markup, not a luxury multiple.

## 2. The name

**Petal** is the made thing: soft, exact, grown to its own shape. Every piece starts as a
pattern or a CAD model fitted to one person, the way a petal fits its flower.

**Wing** is the freedom the fit gives: clothes that move with you, and a price you can see
through. Wings also carry the idea of something light being carried a long way, from a
client's inspiration board to a maker's bench and back to her.

**The ampersand** joins the two halves of the business, apparel and jewelry, and the two
people every order needs: the client and the maker. In the wordmark the `&` is set in the
italic display face and the accent colour (`.brand__amp`).

How to write it:

- Always **Petal & Wing**, with the ampersand and both capitals. Never "Petal and Wing",
  "P&W", "PetalWing" or all caps in running text.
- In URLs, file names and code, the brand slug `petal-and-wing` (the site lives at `/petal-and-wing/`; the old `/petal-and-wing/` path redirects there). Use `petal-and-wing` only for things named after the collection itself, such as a design slug or a collection download.
- The visual motif is the `.ornament`: a petal between two wings. Use it at most once per
  screen, under a hero heading.

## 3. Voice and tone

**Voice (constant):** a skilled maker talking to a client at a fitting. Warm, precise,
unhurried, honest about money and time.

| We are | We are not |
|---|---|
| Precise: "a 2 cm hem allowance", "3 to 6 weeks" | Vague: "premium quality", "fast" |
| Open about cost: "cost plus 50%, shown on every piece" | Coy: "price on request" as a status signal |
| Warm and plain: "We'll check the fit with you before we cut the final cloth." | Gushing: "You'll be OBSESSED!!" |
| Confident about craft | Boastful about status, exclusivity or celebrities |
| Careful with claims: "estimate", "planning range" | Certain where we aren't: "guaranteed", "exact price" |

**Tone (shifts with the moment):**

- *Browsing and product pages:* evocative but concrete. One sensory line, then facts
  (fabric, construction, lead time, price range).
- *Configuring and measuring:* coaching. Short steps, second person, reassurance about
  what can be changed later.
- *Checkout and deposit:* plain and exact. What the deposit is, what happens next, what is
  and isn't refundable.
- *Order updates:* calm and specific. Name the stage (fit block and patterns, fitting,
  production, finishing, shipped) and the next date we expect. Say "fit block" for the
  one fitting toile a client has on her first order; don't describe a toile per piece.
- *Problems and delays:* own it first, then the fix, then the new date. No euphemisms.

Mechanics: sentence case for headings and buttons; British/Commonwealth "colour" and
"visualisation" in UI copy (the existing tokens and labels already use them), but
"jewelry" as the product word (it is the nav label and page name); numerals for
measurements, prices and weeks; en dash for ranges ("40–60%", "3–6 weeks"); no
exclamation marks except in a direct quote.

## 4. Palette

These are the tokens in `store/assets/theme.css`. Use the semantic names in code
(`--accent`, not `--pw-plum-700`), so dark mode follows.

### Brand colours

| Name | Token | Hex | Role |
|---|---|---|---|
| Ivory | `--pw-ivory` | `#fbf7f2` | The page. Most of every screen. |
| Blush 50 | `--pw-blush-50` | `#fbf0ee` | Tinted sections (`--bg-tint`) |
| Blush 100 | `--pw-blush-100` | `#f5e1de` | Selected and hover wash (`--accent-soft`) |
| Blush 300 | `--pw-blush-300` | `#e6b9b3` | Decorative blush (`--blush`): ornaments, illustration |
| Plum 700 | `--pw-plum-700` | `#5a2a4e` | The one accent: primary buttons, links, the `&` |
| Plum 800 | `--pw-plum-800` | `#47203e` | Accent hover and text on blush |
| Ink 900 | `--pw-ink-900` | `#2a2027` | Body text |
| Sage | `--pw-sage` | `#5f7a64` | Success, "ready", order progress |
| Antique gold | `--pw-gold` | `#a5813f` | Jewelry metal accents, sparingly; never body text |
| Rose error | `--pw-rose-err` | `#a3343f` | Errors only |

### Dark mode

Dark mode is a night version of the same room, not a different brand: plum-black ground
(`--bg: #17121a`, `--surface: #211a23`), warm off-white text (`--ink: #f3ebee`), and the
accent lifts to a pale orchid (`--accent: #e3b3cf`) so it keeps contrast. Flat sketches stay
on a near-white card (`--flat-bg: #f7f2ee`) because they are drawn dark-on-white.

### Proportions and rules

- Roughly 80% ivory or surface, 15% blush and line tones, 5% plum. If a screen looks pink,
  there is too much blush.
- Plum is for the single most important action on a screen. Two plum buttons side by side
  means one should be `.btn` or `.btn--ghost`.
- Gold belongs to jewelry: metal swatches, the jewelry eyebrow, a hairline on a jewelry
  card. Apparel pages don't use it.
- Never put text on `--blush` (`#e6b9b3`); it fails contrast. Text on blush washes uses
  `--accent-soft-ink`.
- Estimate badges use `--warning`/`--warning-soft` everywhere a price appears.
- Product colourways come from the piece specs (`colourways`), not from the brand palette.
  The brand frames the clothes; it doesn't dress them.

## 5. Typography

| Role | Face | Token | Notes |
|---|---|---|---|
| Display (h1–h3, wordmark, prices in heroes) | Cormorant Garamond 500/600, italic 500 for accents | `--font-display` | Falls back to Iowan Old Style, Palatino, Georgia |
| Body and UI | Inter 400/500/600 | `--font-body` | Falls back to system-ui |
| Measurements, order ids, CAD values | System mono | `--font-mono` | Tabular figures for tables of numbers |

- Webfonts are optional (`store/STYLE.md` has the `<link>`). Pages must look right on the
  fallbacks, so never rely on a feature only Cormorant has.
- Scale: `--fs-xs` to `--fs-3xl`; display sizes use `clamp()` and are already phone-safe.
- Eyebrows (`.eyebrow`) are small caps-tracked sans (`--tracking-caps`), never serif.
- Italics in the display face mark one word of emphasis per heading at most:
  "A wardrobe cut *for you*".
- Body line length stays under `--maxw-text` (68ch); body line height 1.6.

## 6. Photography and AI imagery

We have no photo shoots yet. Product imagery is (a) our own flat sketches, drawn from the
piece specs, and (b) AI visualisations made by `apparel/tools/lookbook.py` with Amazon
Bedrock (Nova Canvas), run from CI. Both are honest about what they are.

### The non-negotiables

- **Every AI image is labelled "AI visualisation"**: the `.ai-badge` on the image, the
  word in the `alt` text (`store/lib/images.mjs` adds it), and a caption on product pages:
  "AI visualisation of the configured piece. The made piece will differ."
- AI images are never presented as photos of a finished piece, a real client, or a real
  maker's workshop.
- No logos, monograms, brand names or protected designs in any image (the negative prompt
  in `lookbook.py` already excludes them; reject outputs that slip through).
- No image is generated to resemble a real, identifiable person (celebrity, influencer or
  anyone else) unless it is the client's own try-on below.

### Custom models

The brand uses two kinds of "model" in its imagery, and keeps them strictly apart.

**1. The house cast (fictional AI models for the catalogue and lookbook).** A small, fixed
cast of invented people, so the catalogue looks like one brand rather than a hundred
random faces, and so a client sees pieces on bodies like hers.

- Six to eight cast members, each defined once in a short written brief (age range, skin
  tone, hair, height and build, size range) and a fixed generation seed, kept with the
  lookbook prompts so CI can regenerate them consistently.
- Diverse by design across skin tone, age (20s to 60s), body size (petite to plus, since
  the whole point is made to measure), height and hair texture, and including visible
  disability where it fits the piece naturally. Rotate the cast across categories so no
  one body type owns "evening" and another owns "lounge".
- Each is a character, not a person: given a first name only for internal use, never
  presented as a real model, ambassador or customer, and never given testimonials.
- Every cast image carries the AI label like any other.

**2. The client as her own model (private virtual try-on).** A client can see a piece on
herself: `lookbook.py tryon <her photo> <piece>` puts the piece onto her own photo.

- Only from a photo she sends for that purpose, with her consent recorded on the order.
- Private to her and her order. Never used in the catalogue, marketing, social posts or
  training without her separate written opt-in, and her photo is not committed to this
  repository.
- Labelled "AI visualisation" like every other image, with a line that fit and fabric on
  the made piece will differ from the preview.
- Disclosed to clients in `store/privacy.html`, section "Try-on photos (optional)"
  (provider, consent, retention). The store's image helper refuses try-ons on public
  pages (`store/lib/images.mjs`, `imageFor(..., { private: true })`).

### Art direction

- **Light:** soft natural or window light; warm, not orange. Evening pieces may use
  candle-warm interiors. No hard flash, no neon.
- **Poses:** natural and in motion: walking, turning, sitting, a hand adjusting a cuff.
  No exaggerated fashion contortions, no sexualised framing, nothing that makes the body
  the product rather than the clothes.
- **Bodies:** unretouched-looking skin and real proportions. We don't slim, lengthen or
  smooth bodies to sell a fit we make for real ones.
- **Framing:** the whole garment visible for apparel (full length for dresses and
  trousers); shoulder-to-hip for bags; close detail for shoes and jewelry.
- **Settings:** the occasion settings in `lookbook.py` (salon, terrace, gallery, sunlit
  street, linen bedroom). Quiet backgrounds in ivory, stone, sage and warm wood. No
  recognisable landmarks or shopfronts with signage.
- **Product shots:** invisible mannequin on pure white, guided by our own front flat.
- **Jewelry:** on a hand, ear or wrist from the house cast, or on stone/linen; metal
  rendered true to the chosen alloy (don't make 9ct look like 18ct).
- **Reject and regenerate** any output with extra fingers, warped faces, garbled text,
  a visible logo, or a garment that doesn't match the spec.

## 7. Collection naming

Collections group pieces; piece ids (`DR-104`, `BG-156`) stay as they are for makers.

**Seasonal and editorial collections** take a botanical or flight word, one or two words,
no year in the display name:

- Petal words (softer, evening and occasion): *Sweet Pea*, *Camellia*, *Dog Rose*,
  *Clematis*, *Ginkgo*.
- Wing words (lighter, travel, day and resort): *Swift*, *Kestrel*, *Updraft*,
  *Migration*, *Plume*.
- Internal id adds the season: `camellia-aw27`, `swift-ss27`.

**Standing categories** use plain words from the schema, because people search for them:
"Evening dresses", "Work trousers", "Resort", "Bags". Don't rename them poetically.

**Piece names** are descriptive first: colour, material, cut, one detail ("Blush satin
column gown with gold floral embroidery"). The poetic name, if any, goes in the eyebrow
("Camellia"), never instead of the description.

**Original motifs** keep the botanical naming the specs already use ("sweet-pea drift",
"dog-rose print") so designers, makers and copy all say the same thing.

**Avoid** names that borrow from real brands, houses, designers, celebrities or
trademarked product lines, and names that imply heritage we don't have ("Maison",
"Since 18xx", "Atelier de Paris").

## 8. Copy: do and don't

| Do | Don't |
|---|---|
| "Estimated $1,240–$1,480. Your maker confirms the price in a written quote before you pay anything." | "$1,240" with no estimate label |
| "Made to your measurements in 3–6 weeks (planning estimate)." | "Ships in 3 weeks, guaranteed." |
| "Cut from your fit block and sewn by a made-to-measure factory, with your whole order made as one batch. Atelier finish by a local maker is available for hand finishing." | "Hand-made in our atelier" or "each piece fitted on you" for a factory-made piece |
| "You're fitted once, for your fit block; every later piece starts from it." | "A toile and fitting for every piece" (only atelier-finish pieces get their own fitting) |
| Name the embellishment method chosen: "hand-beaded", "machine embroidery with hot-fix crystals", "ready-beaded lace appliques" | Calling machine or ready-embellished work "hand-beaded" or "couture hand-work" |
| "Cost plus 50%: the making cost is shown on every piece." | "Luxury for less", "insider prices", "80% off retail" |
| "Alterations for fit are included. Made-to-order pieces can't be returned for a change of mind." | "Easy returns" or burying the no-returns rule |
| "Your cart and measurements stay in this browser until you send an order." | "Bank-level security", "we never store anything" |
| "AI visualisation. The made piece will differ." | "See exactly how it'll look" |
| "Inspired by a long, fluid evening column, with our own embroidery." | "Inspired by [brand]", "a [designer] dupe", "red-carpet look as worn by …" |
| "We'll show you a CAD preview of your ring before it's cast." | "Handcrafted by master jewellers in Florence" (unless a checked, named maker agrees) |
| "Your maker" or a clearly marked placeholder until a maker is confirmed | Invented atelier or factory names |
| "Request your quote" while checkout isn't set up | "Buy now" that can't take money |
| One clear call to action per screen | Countdown timers, fake scarcity ("only 2 left!"), pre-ticked add-ons |

**Never write:** reviews, testimonials, star ratings, client counts, media-mention badges,
press logos, awards, celebrity or influencer mentions, "sustainable" or "ethical" claims
without a named, checkable basis, "conflict-free" or certified-stone claims without the
certificate, or "free" for anything that is priced into the order.

**Every page** keeps the footer disclaimer from `layout.js`: "Not professional tailoring,
legal or financial advice. Prices and lead times are planning estimates until confirmed in
writing."

## 9. How jewelry and apparel share the brand

One brand, one store, one bag, one measurement profile; two crafts.

| | Apparel | Jewelry |
|---|---|---|
| Promise | Cut to your body | Made to your size, metal and stone |
| What the client approves | Her fit block, once, at one fitting (and a fitting for any atelier-finish piece) | CAD preview |
| Accent | Plum | Plum, plus antique gold for metal details |
| Imagery | Flats, product shots, house cast in occasion settings | CAD renders, close-ups on the house cast's hands, ears and wrists |
| Eyebrow words | "Made to measure" | "Made to order" |
| Order stages | Deposit, fit block and patterns, fitting, production, finishing, shipped | Deposit, CAD approval, casting, setting and finishing, shipped |

What they always share:

- The pricing promise (cost plus 40–60%, estimates labelled) and the deposit flow.
- The same type, palette, components, voice and AI rules.
- The same measurement profile: ring size and wrist girth live beside the apparel
  measurements, so one profile serves both.
- Collection names: a collection can hold both (a *Camellia* gown and a *Camellia* pendant
  sharing the motif), which is the main way we cross-sell, by design rather than by
  discount.
- The ampersand: apparel and jewelry are the two halves of the name, so neither is a
  sub-brand. No "Petal & Wing Jewels" or "P&W Atelier".

## 10. Checklist for a new page or campaign

- [ ] Uses `theme.css` tokens only; checked at 375px wide and in dark mode.
- [ ] Every price says "estimate"; the deposit and bespoke-returns terms are stated
      where money is asked for.
- [ ] Every AI image has the badge, the alt text label and a caption where it is the main
      image; house-cast or client try-on only, as in section 6.
- [ ] No reviews, counts, press, awards, celebrities, brands, or invented suppliers.
- [ ] Collection and piece names follow section 7.
- [ ] Footer disclaimer present (via `layout.js`).
