# Manufacturing and fulfilment

How a Petal & Wing order becomes a cast, set, finished and shipped piece, with as
little human work as possible and never below cost. Machine-readable vendor
data: [`vendors.yaml`](vendors.yaml). Researched 2026-12-01.

**How this was checked.** Web search only. Every vendor host (i.materialise,
Shapeways, Sculpteo, Craftcloud, Kaprielian, Stuller, EasyPost docs) failed
DNS from the research sandbox, so "seen" below means *seen in a search snippet
of the vendor's own page on 2026-12-01*. No accounts, uploads or contact.
Anything marked **unverified** must be confirmed before money moves.

## Vendors by step

### Casting from STL

| Vendor | Metals | Channel | Quote API | Individuals | Lead | Notes |
|---|---|---|---|---|---|---|
| [i.materialise](https://i.materialise.com/) | 925, 14k/18k yellow/white/red | **REST API** ([docs](https://i.materialise.com/api/docs)) + portal | **Yes**: Pricing API and Pricing-by-Model-ID; API Code + tool ID from a registered account; sandbox | Yes | silver 6-10, gold 10-13 (red 12-15) bd | Upload, price and Cart Item Creation APIs; checkout is on the site. No setting |
| [Materialise OnSite](https://onsite.helpjuice.com/en_US/summary-api-documentation) | unverified for precious metals | API | Yes: client ID/secret → token, model → quotation → order | unknown | - | Industrial; ask if jewellery metals are on it |
| [Shapeways](https://www.shapeways.com/blog/cast-metals-back-on-shapeways-self-serve) | brass, bronze, 925, copper, yellow/white/rose gold, **vermeil** | portal; OAuth2 API ([docs](https://developers.shapeways.com/)) | **unverified**: portal indexed, no 2025-26 changelog | Yes | - | Cast metals back on self-serve 2025-02-26; new owners 2025. Only old prices seen ($28/cm³ + $45, undated): not used |
| [Sculpteo](https://www.sculpteo.com/developer/webapi/) | precious metals **unverified** | API + portal | Yes: `price_by_uuid`; partner account by contacting them | Yes | - | Good API; confirm silver first |
| [Craftcloud](https://craftcloud3d.com/) | "precious metals" group | portal | **No public API found** (2018 unofficial gem only) | Yes | - | 150+ shops compared; ask for partner API |
| [Kaprielian](https://www.kaprielian.com/print-and-cast) | 925, gold, platinum | portal instant estimate, email | No | unknown | - | Final price confirmed by staff; also sets stones |
| [Quality Casting PriceItNow](https://mjsa.org/publications/mjsa-journal/quality-casting-priceitnow) | 28 metals | portal | No (web drag-and-drop) | for jewellers | - | Includes finishing |
| [Hoover & Strong](https://www.hooverandstrong.com/) | 925, 10/14/18k, Pd, Pt | phone 800-759-9997, email | No | unknown | PDF | Setting **gold/platinum only**. Starting prices seen: wax sprue $4.20, silver model sprue $20, RTV/VLT mould $30, melee set $3.89, centre $9.49, hand polish $30 |
| [Stuller CAD/CAM](https://www.stuller.com/cadcam-services) | 925, gold, Pt | portal upload, email | No (quote + render "within 24 hours") | **Trade** | - | Sets stones |
| [Cooksongold](https://www.cooksongold.com/precious-metal-casting) (UK) | 925, gold, Pt (recycled) | portal | No | Yes | 10-13 working days | No minimum; billed on actual weight incl. sprue; hallmark £6 inc VAT |
| [Weston Beamor](https://make.works/companies/weston-beamor) (UK) | precious metals | email/phone | No | unknown | project | Minimum from £40 |

Not candidates: **Treatstock** (no API docs, no precious-metal evidence),
**Xometry** and **Protolabs** (no silver/gold casting found). **Lost Wax
Cast** and **Castimize**, named in an earlier run, returned nothing in
2026-12-01 searches: **unverified, do not use** until a URL is confirmed.

### Stone setting
No self-serve upload service was found that sets stones. Options: Kaprielian
and Stuller (set after casting), Hoover & Strong (gold only, list prices
above), or a local setter. Cast-in-place CZ (stone-in-wax) can remove the
setting step for heat-tolerant CZ; no vendor confirmed it as a service, so ask.

### Plating and vermeil
US "vermeil" needs sterling plus at least 2.5 µm of at least 10k gold (FTC
Jewelry Guides). Shapeways lists **vermeil** as a cast material: the only
one-stop option found (thickness unverified). Mail-in:
[Quick Jewelry Repairs](https://quickjewelryrepairs.com/repair/plating/)
(2.5 µm on sterling **from $201**, rhodium from $69; repair-priced, so
emergency only). [Curteis](https://www.curteis.com/plating-service/) lists a
2.5 µm option (UK). **No economical US trade plater was verified**: the
biggest sourcing gap.

### Finishing
Bundled with the caster (i.materialise/Shapeways finishes, Cooksongold
polishing tiers, Hoover & Strong hand polish from $30). No separate finishing
API exists.

### Findings, chains, ear posts
- [Stuller](https://www.stuller.com/services/e-commerce-business/api-documentation):
  **Product API** (real-time price and stock) and **Order API** (submit orders,
  check status) at `api.stuller.com`; developer login under My Account; trade
  account. The only B2B supplier found with an order API.
- [Rio Grande](https://www.riogrande.com/): portal; business account for
  wholesale; no API/EDI found.
- [Halstead](https://www.halsteadbead.com/): portal; wholesale with resale
  certificate; $50 order minimum (US).

### Stones
Stuller (API, trade). [Otto Frei](https://www.ottofrei.com/products/round-cubic-zirconia-1mm-8mm-lab-created)
round CZ 1-8 mm in packs of 100 ($11.00-$21.75 range across sizes; 5/10%
volume discounts). [Fire Mountain Gems](https://www.firemountaingems.com/jewelry-supplies/supplies-by-type/gemstones/cubic-zirconia/)
(tiered). [Chatham](https://chatham.com/pages/lab-grown-gems) lab coloured
stones, wholesale only. Fancy-cut CZ (pear, marquise, heart) from a US
wholesaler: **not verified**; stock them in bulk rather than per order.

### Packaging
[Arka](https://arka.com/products/custom-jewelry-boxes): web tool + proof, no
API found: buy in bulk and hold stock. [Branvas](https://www.branvas.com/api-integration)
advertises jewellery fulfilment "via API or CSV" (title only seen).

### Shipping labels and insurance
| Service | API | Jewellery insurance |
|---|---|---|
| [EasyPost](https://docs.easypost.com/) | API key; rates + labels | **Conflicting**: support lists jewellery as not insurable; marketing says covered to $5,000 |
| [Shippo](https://docs.goshippo.com/) | API token | XCover to $10,000; **25% deductible** on US jewellery |
| [ShipStation v2](https://docs.shipstation.com/openapi/labels) | API key; `insurance_provider`, `insured_value` | Jewellery terms not found |
| [JM Shipping Solution](https://docs.jewelersmutual.com/) | bearer token; shipment-quote API | Built for jewellery; free sign-up, no quotas; covered scan to scan |
| [USPS](https://www.usps.com/ship/insurance-extra-services.htm) | via the above | Priority includes $100; Registered Mail to $50,000 (counter only) |

## Recommended fulfilment design

**Primary and fallback per metal**

| Line | Cast | Set | Plate | Fallbacks |
|---|---|---|---|---|
| Sterling | i.materialise (API quote) | in-house/contract setter, or cast-in-place CZ | - | Shapeways → Kaprielian/Quality Casting (portal) → Cooksongold (UK) |
| Vermeil | Shapeways vermeil (one stop) | as sterling | Shapeways | i.materialise silver + trade plater (to source) |
| Solid 10/14/18k | i.materialise 14/18k (API); 10k via Shapeways or Hoover & Strong | Hoover & Strong (gold setting list prices) or Stuller | - | Stuller CAD/CAM → Kaprielian |

Findings and stones: Stuller Order API primary, Rio Grande/Halstead portal
fallback, held as stock. Labels: Shippo or EasyPost for rates and labels;
JM Shipping Solution for insurance on anything over the carrier's $100.

**Automation now vs later**
- *Automatable now (once keys exist):* i.materialise price checks per
  STL/material/quantity; Stuller price, stock and orders; label purchase,
  tracking webhooks, insurance quotes.
- *Portal or email with a robot:* Kaprielian, Quality Casting, Hoover &
  Strong, Stuller CAD/CAM, platers. An order state machine sends a templated
  email with the STL link, chases at 2 and 5 business days, and after a
  missed SLA re-quotes the next vendor in the list. A human reads replies
  until the parser is trusted.
- *Needs the owner:* every account, card, resale certificate and the first
  paid sample per vendor and metal (quality gate before going live).

**Never sell at a loss.** Before checkout is accepted, the shop takes the
live quote (API) or the last invoiced quote for that design and metal
(portal vendors, re-quoted if older than 30 days or metal spot moved more
than 5%), adds stones, setting, plating, findings, packaging, label,
insurance and payment fees from [`costs.json`](costs.json), and blocks the
order if the price is below cost plus the minimum margin.

**Getting real quotes (owner steps)**
1. Register at i.materialise and request an API Code and tool ID; test on the
   sandbox with one `*_no-gems.stl` and one `*_with-gems.stl` in silver and
   14k (Upload Model API, then Pricing by Model ID, quantities 1, 5, 20).
2. Create a Shapeways account and an API app (OAuth2); confirm the API still
   answers and whether vermeil thickness is ≥2.5 µm.
3. Open a Stuller trade account (EIN/resale certificate), create a developer
   login, and ask whether CAD/CAM jobs can go through the Order API.
4. Upload the same two STLs to Kaprielian and Quality Casting web estimators
   and ask Hoover & Strong by phone for silver/gold casting and setting rates.
5. Sign up for JM Shipping Solution and Shippo/EasyPost; get written jewellery
   coverage terms.

**Batch and gang casting**
Published evidence is thin. Hoover & Strong's list shows the mechanism: an
RTV/VLT mould at $30 once, then injected waxes at $4.20 each, instead of a
printed wax per piece (earlier run: about $31.50 printed; not re-seen today).
Shapeways historically charged a per-part handling fee and minimum per-part
price, so small parts gain little from quantity. Casting houses bill a
per-casting charge plus metal (forum reports), and metal is the same per gram
in a batch. **Rule:** a bulk discount equals the measured difference between
the quote for N and N × the single quote, from real quotes only; until one
exists, offer no bulk discount.
