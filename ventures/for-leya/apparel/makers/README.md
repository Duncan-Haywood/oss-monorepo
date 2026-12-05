# Makers: finding and vetting ateliers, MTM factories and bulk CMT

Petal & Wing does not sew. Every piece is made by an outside maker using the
tech pack from `tools/wardrobe.py`. This folder is how we find those makers,
check them and keep a record of the result:

| File | What it is |
|---|---|
| `README.md` | This guide: where to look, what to ask, the vetting checklist and the scorecard. |
| `makers.schema.json` | The shape of a maker register (JSON Schema 2020-12). |
| `makers.example.json` | A filled-in example. **Every entry is fictional** ("Example Atelier A" and so on), marked `placeholder: true`, with no prices or contacts. |
| `makers.test.mjs` | `node --test apparel/makers/makers.test.mjs` checks the example against the rules below. |

**Ground rules (from `GOALS.md`).** No real company names, contacts or prices
go into this public repository unless they have been checked and the maker
agreed. Put a real register (`makers.json`) somewhere private. Quotes
replace the planning rates in `../environments.json`; until a maker quotes in
writing, a price is an estimate and the store says so. A maker whose `status`
is not `approved` gets no client order, and a placeholder can never be
`approved` (the schema enforces this).

This is a sourcing guide, not legal advice. The compliance notes below list
the rules to check and where to look. Read the current text, or ask a
customs broker or trade lawyer, before you label or import anything.

## 1. Which route for which piece

The routes match the keys in `../environments.json`, and each piece's
`environments` block says what that route needs for that piece.

| Route (`routes`) | Who | Use it for | MOQ | Fittings |
|---|---|---|---|---|
| `mtm_factory` (default) | Overseas made-to-measure factory (for example in China, Vietnam, India or Portugal) | Most pieces: cut from the client's corrected fit block and sewn with the rest of her order as one batch | Often 1 unit, sometimes a monthly minimum | None per piece: fit is settled once, on the client's fit block |
| `atelier_one_off` ("Atelier finish") | Independent dressmaker, tailor, cobbler, leather workshop | Pieces that need hand finishing or an in-person fitting; also where the fit block itself is made and fitted | 1 | In person or by video, for that piece |
| `bulk_factory` | Quality cut-make-trim (CMT) or full-package factory | A piece many clients order in graded sizes (knits, swim, lounge, basics) | Tens to hundreds per style, often per colour | None; size sets and production samples instead |

**CMT versus full package.** A CMT maker cuts, makes and trims fabric you
supply. A full-package maker also buys the fabric and trims. CMT gives us
control over fibre quality and makes the fibre-content label easier to
prove; full package is simpler but needs mill certificates from the maker.
Record which one a quote covers in `cmt_unit_quotes[].includes`.

## 2. Specialist skills, and how to test each

The catalogue leans on a few hard skills. A general sample room can do a
simple shift dress; it usually cannot do these. Ask for photos of past work,
then prove the skill with a paid sample of our hardest piece in that area.

| Skill (`skills`) | Pieces | What good looks like | Sample test |
|---|---|---|---|
| `bias_cut_silk` | Slip dresses, bias skirts, camisoles (DR, SK, TP, LG) | Cut single-layer on a stabilised table, seams that hang without twisting, hem that does not flare or wave, fabric hung 24 h before hemming, narrow rolled or hand-picked hems, French or narrow seams | A bias slip dress in silk charmeuse. Hang it 24 h, then check side seams for twist, hem for flare, and the neckline for stretch-out |
| `tailoring` | Suits, blazers, coats, trousers (SU, OW, TR) | They say plainly whether a jacket is full-canvas, half-canvas or fused; pad-stitched lapel roll; sleeve pitch set at fitting; clean welt pockets; matched checks at seams | A half-canvas jacket. Check the lapel roll, the welt pockets, chest shape after pressing, and check-matching across the front |
| `leather_goods` | Bags and small leather goods (BG, AC) | Even stitch length (hand saddle-stitch or a clean machine stitch, stated), edges painted or burnished smoothly, skived turned edges, reinforced handle and strap anchors | A structured bag with a turned edge and a handle. Pull-test the handle anchor and inspect edges along the full length |
| `shoes` | Pumps, flats, boots, sandals (SH) | A clear process: stock last with build-ups or a bespoke last, a fitting shoe before cutting good leather, Goodyear-welted, Blake or cemented construction stated, half sizes and widths available | A pair on our nearest stock last, plus a fitting shoe. Check heel pitch and stability, toe spring and that left and right match |
| `beading` | Embellished dresses and tops (DR, TP) | Tambour or needle beading named, beads secured so one broken thread does not run, motif placed after seams are planned, a lining that protects the skin | A 20 x 20 cm beaded swatch on our silk, then one bodice panel. Cut one thread and see how many beads come loose |
| `knitwear`, `swim`, `lingerie_lounge`, `outerwear` | KN, SW, LG, OW | Linking or cut-and-sew knits named, swim elastics and lining for chlorine and salt, coverstitch on stretch | One piece from the category in our fabric |
| `pattern_drafting`, `grading` | All | Drafts from our tech pack and client measurements; grades a base to the size range in `size_range` | Our tech pack plus one client measurement set; compare the toile against the POM table |

## 3. Where to find makers

Search in this order, and record the channel in `found_via` so we learn which
one works:

1. **Referrals** from fabric merchants, pattern cutters and other small
   labels. Merchants know who buys silk charmeuse or bridal lace.
2. **Trade fairs** for fabric and manufacturing, where MTM lines and CMT
   factories exhibit. Bring printed tech packs for two pieces.
3. **Sourcing directories and manufacturer platforms** that list factories
   with MOQs and certifications. Treat a listing as a lead, never as
   verification: listings are self-reported.
4. **Local fashion-district workshops, bridal and couture ateliers,
   theatre costume makers** (good at fittings and beading), and **bespoke
   shoemakers and leather workshops**.
5. **Trade associations and fashion-school graduate networks**, for
   independent pattern cutters and sample makers.

Do not scrape contact details or send bulk cold emails. Reach out one at a
time, with a short brief: who we are, the route, the piece category, the
expected volume (be honest that it starts small), and a tech pack.

## 4. What to ask in the first message

- Routes they offer (one-off, MTM, bulk) and **MOQ per style and per
  colour**; can sizes be mixed inside the MOQ?
- **Sample and toile charges**, how many rounds are included, and whether
  the sample charge is credited against production (`sample_cost_refundable`).
- Setup per style: pattern, grading, tooling (shoe lasts, cutting knives,
  heel moulds).
- Lead times: sample, first production, repeat order.
- Do they work from client measurements? How do fittings happen?
- Do they sew labels we supply, and can they provide fibre-content and
  origin evidence for fabric they source?
- Payment terms, and who pays for remakes if the fit is off.
- Do they subcontract any step (beading, embroidery, knitting, finishing)?
  To whom, and where?

## 5. Compliance to check

These are the rules that most often bite small apparel brands. They change,
and they differ by market, so check the current text for each market we ship
to. Record the outcome in each maker's `compliance` block.

- **Fibre content labels** (`fibre_content_labels`). Most markets require
  the generic fibre names and percentages by weight on a permanent label: in
  the US, the Textile Fiber Products Identification Act and the FTC's Textile
  and Wool rules; in the EU, the Textile Regulation (EU) No 1007/2011; in the
  UK, the Textile Products (Labelling and Fibre Names) Regulations. Use
  generic names ("silk", "wool", "elastane" or the market's term), never
  trade marks alone. Require mill or test-report evidence for the fibre
  content of anything the maker sources.
- **Care labels** (`care_labels`). The US FTC Care Labeling Rule requires
  care instructions on most garments. The EU and UK do not mandate care
  labels by law, but they are expected in practice; ISO 3758 symbols are the
  usual format.
- **Country of origin** (`origin_labels`). The US requires origin marking on
  textiles and footwear, with rules on what "made in" means when work spans
  countries. Origin also sets import duty and any trade-preference claims,
  so record where cutting and sewing actually happen.
- **Manufacturer or dealer identity.** The US textile rules require the
  maker's or seller's name or a registered identification number on the
  label. Decide whose identity goes on our labels before the first order.
- **Footwear material labels** (`footwear_material_labels`). The EU requires
  labelling of the materials of the upper, lining and sock, and outsole
  (Directive 94/11/EC), with pictograms or words.
- **Restricted substances** (`restricted_substances`). EU REACH Annex XVII
  restricts, among others, certain azo dyes in textiles and leather,
  chromium VI in leather in contact with skin, and nickel release from metal
  parts in prolonged skin contact; California Proposition 65 can require
  warnings for listed chemicals. Ask for a restricted-substances list (RSL)
  commitment and third-party test reports for leather, dyed silk, metal
  hardware and beads.
- **Animal materials** (`animal_materials`). Exotic skins and some feathers,
  furs and shells fall under CITES permits, and US fur and wool labelling
  rules apply. Default to none; record tannery and species for leather.
- **Social compliance and forced labour** (`social_audit`,
  `forced_labour_tracing`). Ask for a recent independent social audit (for
  example under a recognised scheme such as SMETA, amfori BSCI, WRAP or
  SA8000) and trace the fabric's origin. The US Uyghur Forced Labor
  Prevention Act presumes goods with inputs from the named region are
  inadmissible, so cotton and other fibre origin must be traceable. An audit
  certificate is evidence, not proof: still visit or video-walk the floor.
- **Subcontracting** (`subcontracting_disclosed`). Undisclosed subcontracting
  is the most common way quality and labour standards slip. Require written
  disclosure and our approval before any step moves.

## 6. Vetting checklist

Each maker's `vetting` object holds one entry per line below, keyed `V1` to
`V14`, each with `status` (`not_started`, `requested`, `received`, `pass`,
`fail`, `n/a`), a date and where the evidence is filed. Keep the evidence
files private; record only a file name here.

| Id | Check | Pass means |
|---|---|---|
| V1 | Business is real and registered | Registration checked in the official registry for its country; trading name matches |
| V2 | Route and specialist skill fit | They make the categories and skills we need (section 2), shown with photos of past work |
| V3 | Terms in writing | MOQ, sample cost, setup, lead times and payment terms quoted in writing |
| V4 | Works from our tech pack and client measurements | They read our POM table and confirm which measurements they need |
| V5 | Fitting process | A toile or fitting-sample step, and an agreed way to handle remakes |
| V6 | Fabric and trims | They accept our fabric (CMT) or provide mill certificates (full package) |
| V7 | Paid sample 1 meets our QC list | Sample passes the piece's `qc` checks and the skill test in section 2 |
| V8 | Sample 2 (or a second piece) confirms consistency | A second sample is as good as the first |
| V9 | Labelling | They sew compliant fibre, care and origin labels, or sew ours (section 5) |
| V10 | Restricted substances | RSL commitment and test reports where relevant |
| V11 | Social audit and site visit | Recent audit seen, and an in-person or live-video walk of the floor |
| V12 | Forced-labour tracing and subcontracting | Fibre origin traceable; any subcontractor disclosed and approved |
| V13 | Communication | Replies within two working days, in writing, with clear answers |
| V14 | Contract | Written agreement covers IP (our designs and patterns stay ours), confidentiality of client measurements, quality, remakes, and payment |

A maker moves to `approved` only when V1 to V7, V9 and V12 to V14 pass and
nothing has failed. V8, V10 and V11 can be pending for an atelier making a
first one-off, with the reason in `notes`; they must pass before a bulk run.

**Client data.** Makers receive client measurements and sometimes a name.
Send only what the piece needs (the tech pack lists it), refer to clients by
order id where possible, and make confidentiality part of V14.

## 7. Scorecard

Score each maker 0 to 5 on nine criteria after the first sample (null until
assessed). The weights live in `scorecard_weights` in the register and must
sum to 100:

| Criterion | Weight | 5 looks like | 1 looks like |
|---|---|---|---|
| `quality` | 25 | Sample passes every QC check first time | Many QC failures, visible defects |
| `specialist_skill` | 15 | Skill test in section 2 passed cleanly | Skill test failed |
| `fit_and_mtm` | 15 | Toile fits our measurements with minor changes | Fit far off, or they cannot work from measurements |
| `communication` | 10 | Fast, written, precise | Slow, vague, verbal only |
| `cost` | 10 | Quote at or below `environments.json` planning low | Well above the planning high |
| `lead_time` | 5 | At or under the planning range | Well over it, or missed dates |
| `flexibility` | 5 | MOQ fits us; accepts changes and small runs | High MOQ, no changes |
| `compliance` | 10 | Every section-5 check passed with evidence | Missing labels or evidence |
| `social_and_environment` | 5 | Audit, site walk and fibre tracing all clean | Refuses audit or site walk |

**Weighted score** = sum over criteria of `score / 5 * weight`, out of 100.
Null scores are left out and the total is rescaled by the weights that were
scored, so report coverage next to the score ("82 / 100 on 70% of weight").

Read the score with the gates, not instead of them: any **fail** on V1, V9,
V11, V12 or V14, or a `compliance` or `social_and_environment` score of 0,
rules a maker out whatever the total. Above that, use the score to choose
between makers for a route: 75 or more is a strong candidate, 60 to 74 is
usable with a corrective plan, below 60 is keep looking.

## 8. From quotes to prices

When a maker quotes, record it in `terms` (`sample_cost`, `setup_per_style`,
`moq_per_style`, `cmt_unit_quotes`). Then:

1. Convert a unit CMT quote to a per-minute rate with the piece's
   `labour_minutes` and the route's `efficiency`, and compare it with
   `labour_rate_per_min` in `../environments.json`.
2. Once two or more approved makers on a route have quoted, update that
   route's planning ranges in `../environments.json` so the catalogue,
   tech packs and store prices recompute (`python3 tools/wardrobe.py
   selector`, `node store/build.mjs`).
3. Prices stay labelled as estimates until the maker confirms the specific
   order in writing.
