# jobshop-site: marketing site for the job-shop RFQ-to-quote product

The public site for bet #2 in `portfolio/monetization/bets.md` (oss-monorepo): AI RFQ-to-quote for CNC
and fabrication job shops. The product itself is built in the sibling app `apps/jobshop-quote`; this
app is only the marketing pages and the early-access form.

> **Name.** The site uses the app's own name, "Job Shop Quote" (`SITE_NAME` in `src/site/config.ts`),
> so the pages and the sign-up a visitor lands in agree. It is descriptive and not cleared as a
> trademark. ("RFQ Desk" was the placeholder before 2026-11-27.)

> **Served at `https://marisstella.app/jobshop/`** by the catalogue build, from the committed static copy
> in `catalogue-export/` (`pnpm export:catalogue`; `platform/pages/jobshop-site.mjs` copies it in; a unit
> test fails when the copy drifts). The sibling CMMC product is linked at `https://marisstella.app/cmmc`
> (`CMMC_SITE_URL`, apps/cmmc-site) and labelled "coming" everywhere.

## The launch switch

`LAUNCH` in `src/site/config.ts` says what the hosted app does today, and the copy follows it:

| Field | Now | What it changes |
| --- | --- | --- |
| `appUrl` | `https://jobshop-quote.marisstella.app` | Sign in / Start free links, the privacy and terms links |
| `open` | `true` | Early-access pages, form and thank-you page gone; "Start free" everywhere; site privacy notice says the site stores nothing |
| `aiReading` | `false` | Every description of AI reading says it is not switched on yet (owner sets `JOBSHOP_ANTHROPIC_API_KEY`) |
| `inboundEmail` | `false` | The "forward the RFQ" step says to upload instead |
| `paidPlans` | `false` | Paid plans read "Coming" / "Not on sale yet." |

Flip a field when the app changes, then `pnpm export:catalogue` and commit `catalogue-export/`. With
`open: false` the site is the pre-launch early-access site below (the Worker in `src/worker/`).

## Pages

| Path | What |
| --- | --- |
| `/` | The estimator's RFQ backlog; quote from email or drawing using your own rates |
| `/how-it-works` | Rate table → RFQ in → read and self-check → priced by your rules → estimator sends |
| `/pricing` | Free Early access plan + paid plans from $199/mo (not on sale yet), cost-plus (see `docs/PRICING.md`) |
| `/for-cmmc-shops` | No CUI / ITAR / EAR drawings during early access; CMMC workspace "coming" |
| `/compare` | Machine shop quoting software compared: spreadsheet, Paperless Parts, QuotedPart, JobBOSS², ProShop, with each price's source and read date (`ALTERNATIVES` in `src/site/pages.ts`; re-check a price before changing it), and what this app does not do |
| `/machine-shop-hourly-rate` | Guide: work out a machine shop hourly rate from your own costs, worked example computed in `src/site/shop-rate.ts` (numbers made up, labelled so) |
| `/machine-shop-markup` | Guide: markup against margin (exact conversion table), separate markups for labor, material and outside services, lot and line minimums, and the CNC guide's made-up bracket priced under four markup policies (split card, rate at cost with a 25% labor markup, pass-through, one flat markup), with the margin over the shop's full cost. `src/site/markup-example.ts`; every policy is priced to the cent by the app's costing engine in `apps/jobshop-quote/test/unit/site-markup-example.test.ts` |
| `/how-to-quote-sheet-metal` | Guide: quote a laser-cut, bent part from its DXF flat pattern (cut length and pierces at the shop's speed, bends, sheets from the nest, outside finish, quantity breaks). The made-up bracket in `src/site/sheet-metal-example.ts` is checked to the cent against the app's DXF suggestions, nester and costing engine by `apps/jobshop-quote/test/unit/site-sheet-metal-example.test.ts` |
| `/how-to-quote-welding` | Guide: quote a weldment (cut list, weld length at the travel speed, the operator factor, fit-up and the fixture, wire and gas from the fillet size, outside finish, quantity breaks). The app does not compute weld times; the made-up cart frame in `src/site/welding-example.ts` is priced to the cent by the app's costing engine in `apps/jobshop-quote/test/unit/site-welding-example.test.ts` |
| `/how-to-quote-powder-coating` | Guide: quote in-house powder coating (the coated area from the part's size, powder from the area as 192.2 ÷ (specific gravity × mils) sq ft a lb, divided by the transfer efficiency with only the reclaimed share of the overspray added back, masking per cap, hanging plus a share of a wash rack, spray minutes from the area, a share of an oven batch, the colour change, oven warm-up and first-piece check as setups, a recoat allowance as fallout, quantity breaks, and the oven batches the starts actually fill). The app does not measure area or compute powder; the made-up guard panel in `src/site/powder-coating-example.ts` is priced to the cent by the app's costing engine as customer-supplied parts, in a custom colour and in a standing black, in `apps/jobshop-quote/test/unit/site-powder-coating-example.test.ts` |
| `/how-to-quote-heat-treating` | Guide: quote heat treating in your own furnace or as a heat treater (the part's weight from its size, parts per load as the lesser of the furnace's rated load ÷ weight and the basket spots, the soak from the thickest section, each part's share of a hardening and a temper load, the recipe, temper set-up and first-piece check and cert as setups, re-treats as fallout, the line minimum as the lot charge, then a load check of whole loads run against shares charged). The made-up 4140 shaft in `src/site/heat-treating-example.ts` is priced to the cent by the app's costing engine in `apps/jobshop-quote/test/unit/site-heat-treating-example.test.ts`; the page's own figures in `test/unit/heat-treating-guide.test.ts`. |
| `/how-to-quote-anodizing` | Guide: quote anodizing on your own line or as an anodizer (the anodized area from the part's size, amps per part at the shop's current density, parts per load as the lesser of the rectifier's amps ÷ amps per part and the rack spots, each part's share of a load through the line and the dye and seal tanks, power from amps × volts × minutes, chemistry and dye by area, the bath check, colour check and first-piece check as setups, strip-and-redo as fallout, the line minimum as the lot charge, then a load count of whole loads run against shares charged). The made-up 6061 housing in `src/site/anodizing-example.ts` is priced in clear and black to the cent by the app's costing engine in `apps/jobshop-quote/test/unit/site-anodizing-example.test.ts`; the page's own figures in `test/unit/anodizing-guide.test.ts`. |
| `/how-to-quote-plating` | Guide: quote barrel zinc plating as a plater or on your own line (priced per hundred, not per part: a hundred parts' area and weight, hundreds per barrel load as the lesser of the barrel's weight limit and the rectifier's amps ÷ amps per hundred, minutes under current from the thickness by Faraday's law, zinc held by the coating, each hundred's share of a load through the line and a relief-bake oven, the bath check, first-piece check and oven loading as setups, rework and loss as fallout, the line minimum as the lot charge, then barrel and oven load counts of whole loads run against shares charged). The made-up steel pins in `src/site/plating-example.ts` are priced as plated and baked to the cent by the app's costing engine in `apps/jobshop-quote/test/unit/site-plating-example.test.ts`; the page's own figures in `test/unit/plating-guide.test.ts`. |
| `/how-to-quote-metal-stamping` | Guide: quote stamped parts (the strip layout two ways round: pitch = part along the strip + web, strip width = part across + two carriers, steel a part, yield and skeleton; coil steel by the pound on the pitch × width blank with coil ends as scrap; the die set as a setup-only operation and the press run at 1 ÷ strokes a minute; tumble, outside zinc plating with its lot charge, setup strips as fallout; the price per thousand, the price each to the tenth of a cent the app quotes, and what whole-cent rounding would have added; the die quoted on its own or spread over the forecast, and what a dropped program leaves unpaid). The made-up bracket in `src/site/stamping-example.ts` is priced to the cent by the app's costing engine in `apps/jobshop-quote/test/unit/site-stamping-example.test.ts`, with and without the die; the page's own figures in `test/unit/stamping-guide.test.ts`. |
| `/how-to-quote-tube-bending` | Guide: quote bent tube parts (the centerline length from the drawing's legs to the intersection points less the bend gain, 2 × CLR × tan(angle ÷ 2) − CLR × angle, at each bend; the clamp grip trimmed after bending and the saw kerf as the cut allowance; cut lengths per 20 ft stick and the drop; the die set and springback trials as setup; a cycle from a load time plus seconds per bend; trim, drill, a check fixture, an outside electropolish with its minimum, fallout and quantity breaks). The app does not develop centerlines or time a bender; the made-up stainless seat-back frame in `src/site/tube-bending-example.ts` is priced to the cent by the app's costing engine, with whole sticks and by the length used, in `apps/jobshop-quote/test/unit/site-tube-bending-example.test.ts` |
| `/how-to-quote-hardware-insertion` | Guide: quote self-clinching nuts, studs and standoffs and a loose-screw kit (stocked hardware per piece with a loss allowance, a non-stock item charged as its whole box once per job, the press timed one hardware type per pass with its tooling as setup, counting and bagging, a first-piece push-out check, the finish before the hardware). The app does not read hardware tables or time a press; the made-up aluminum chassis panel in `src/site/hardware-example.ts` is priced to the cent by the app's costing engine in `apps/jobshop-quote/test/unit/site-hardware-example.test.ts` |
| `/how-to-quote-assembly` | Guide: quote a build-to-print assembly (split the bill of materials into made, bought and customer-supplied parts; each made part on its own line at quantity per assembly × assemblies; bought parts with a loss allowance; the build added up from timed steps; kitting and the first build once per lot; inspection and the box per assembly; the roll-up to a price per assembly). The app has no bill of materials or parent line and does not time a build; the made-up conveyor idler in `src/site/assembly-example.ts` is priced line by line to the cent by the app's costing engine in `apps/jobshop-quote/test/unit/site-assembly-example.test.ts`, with the shortfall when a made part is counted once per assembly |
| `/how-to-quote-wire-edm` | Guide: quote wire EDM work (cut length from the profiles and a lead-in per start, cut area × an area speed for the main cut, skim passes from the length at a linear speed, threading and slug removal per start, wire, filters and resin per burn hour, the work around the wire: squaring, start holes, an outside heat treat with its minimum, grinding, inspection). Burn time bills at the wire's unattended hourly rate and its setup at the rate card's setup rate; the same job at the attended rate is priced beside it. The app does not compute EDM times; the made-up D2 die insert in `src/site/wire-edm-example.ts` is priced to the cent by the app's costing engine, both ways, in `apps/jobshop-quote/test/unit/site-wire-edm-example.test.ts` |
| `/how-to-quote-sinker-edm` | Guide: quote sinker (ram) EDM work (the roughing burn from the volume left after rough milling at a removal rate, the finishing burn from the cavity's surface area at an area rate for the finish, electrode changes and pick-ups per part, dielectric, filters and power per burn hour, the graphite and graphite-mill time per electrode set with one set burning a fixed number of parts, typed as the first set less one share on the lot and one share per part; squaring and rough milling, an outside polish with its minimum, inspection). Burn time bills at the sinker's unattended hourly rate and its setup at the rate card's setup rate; the same job at the attended rate is priced beside it. The app does not compute EDM times or electrodes; the made-up P20 mold insert in `src/site/sinker-edm-example.ts` is priced to the cent by the app's costing engine, both ways, in `apps/jobshop-quote/test/unit/site-sinker-edm-example.test.ts` |
| `/how-to-quote-waterjet-cutting` | Guide: quote waterjet cutting (path length per profile with a lead-in at each pierce, each profile at the cut speed its edge quality needs, pierce time, garnet and wear parts as a cost per jet-on minute, the part's share of the plate with a skeleton allowance, a reamed bore and deburring after the jet, an outside anodize with its minimum). The same job with every profile at the slow speed is priced beside it, and the app's own "Cut from DXF" suggestion for the part (one speed, no lead-ins) is printed and checked. The made-up 6061 flange plate in `src/site/waterjet-example.ts` is priced to the cent by the app's costing engine in `apps/jobshop-quote/test/unit/site-waterjet-example.test.ts` |
| `/how-to-quote-surface-grinding` | Guide: quote surface grinding (stock per face split into roughing, finishing and spark-out passes, strokes per pass from the face width and a coarse or fine crossfeed, minutes per stroke from the length plus overtravel at the table speed, a wheel dress per face, handling on the chuck, edges ground square, and the saw, mill and outside heat treat with its lot minimum around it). The same job with twice the grind stock is priced beside it. The app does not compute grinding times; the made-up A2 die plate in `src/site/grinding-example.ts` is priced to the cent by the app's costing engine, both ways, in `apps/jobshop-quote/test/unit/site-grinding-example.test.ts`, which also checks that the app's tolerance check reads the plate's 0.750 ±0.0002 callout as precision |
| `/how-to-quote-cylindrical-grinding` | Guide: quote OD grinding between centers and centerless throughfeed (between centers: the stock on the diameter halved to the stock per side, roughing, finishing and spark-out passes at a radial infeed, the work rpm from surface speed × 12 ÷ (π × diameter), the traverse per revolution, a pass from the ground length plus overtravel, a dress share and the handling, plus center drilling on the lathe; centerless: the throughfeed π × regulating wheel diameter × rpm × sin(tilt), passes from the diameter removed per pass, a long setup and no center holes; then the quantity where centerless becomes the cheaper quote). The made-up 4140 pin in `src/site/cylindrical-grinding-example.ts` is priced both ways to the cent by the app's costing engine, crossover included, in `apps/jobshop-quote/test/unit/site-cylindrical-grinding-example.test.ts`; the page's own figures in `test/unit/cylindrical-grinding-guide.test.ts`. |
| `/how-to-quote-gear-hobbing` | Guide: quote hobbed spur gears one blank at a time and stacked on the arbor (sizes from the diametral pitch: pitch diameter = teeth ÷ P, outside diameter = (teeth + 2) ÷ P, whole depth 2.25 ÷ P; the hob's approach √(h × (D − h)) and an overtravel on every cycle; hob rpm from surface speed, the work turning once per teeth ÷ starts hob turns, the axial feed per work revolution; a longer setup and load for the stack, a last stack that is not full paying the whole approach; the lathe blank, broached keyway, deburr and measurement over pins, an outside black oxide with its minimum, hob regrinds as a bought cost a gear; then the quantity where stacking becomes the cheaper quote). The app has no gear model; the made-up 1045 gear in `src/site/gear-hobbing-example.ts` is priced both ways to the cent by the app's costing engine, crossover included, in `apps/jobshop-quote/test/unit/site-gear-hobbing-example.test.ts`; the page's own figures in `test/unit/gear-hobbing-guide.test.ts`. |
| `/how-to-quote-plasma-cutting` | Guide: quote CNC plasma cutting (path length per profile with a lead-in at each pierce, holes timed at their own slower speed, pierce time, consumables as a cost per start plus a cost per arc-on minute, the part's share of the plate with a skeleton allowance, grinding the dross, an outside galvanize with its minimum). The same plate with its bolt holes drilled instead of cut is priced beside it, and the app's own "Cut from DXF" suggestion for the part is printed and checked. The made-up A36 base plate in `src/site/plasma-example.ts` is priced to the cent by the app's costing engine, both ways, in `apps/jobshop-quote/test/unit/site-plasma-example.test.ts` |
| `/how-to-quote-laser-cutting` | Guide: quote fiber laser cutting of flat sheet parts (path length per profile with a lead-in at each pierce, holes at their own slower speed, pierce time, an etched part number, nozzle wear per pierce and assist gas per beam-on minute, breaking the parts out of their tabs, the oxide stripped from an oxygen-cut edge before powder coat, the sheet share with a skeleton allowance, an outside powder coat with its minimum). The same part is priced cut with oxygen and with nitrogen, and the app's own "Cut from DXF" suggestion is printed and checked. The made-up 10 ga mounting plate in `src/site/laser-example.ts` is priced to the cent by the app's costing engine, both gases, in `apps/jobshop-quote/test/unit/site-laser-example.test.ts` |
| `/how-to-quote-cnc-routing` | Guide: quote CNC router work in plastic and wood sheet (passes from the depth per pass, a ramp per contour per pass, a pocket as its area over the stepover, holes drilled on the router, loading and tool changes once per sheet shared over its parts, whole sheets bought at the parts per sheet the app's nest gives, bit wear per spindle minute, a bench operation for tabs and edges), with the price jump one part past a full sheet. The app's own "Cut from DXF" suggestion for the part is printed and checked. The made-up HDPE access panel in `src/site/router-example.ts` is priced to the cent by the app's costing engine and nested by its nest in `apps/jobshop-quote/test/unit/site-router-example.test.ts` |
| `/how-to-quote-5-axis-machining` | Guide: quote 5-axis machining against 3-axis (count the faces with features, 3+2 or simultaneous, the dovetail's taller blank and the ops to prepare and cut it off, CAM programming as its own setup-only line at its own rate, each op at its machine's rate, every quantity both ways). The made-up 6061 housing with features on five faces in `src/site/five-axis-example.ts` is priced on a 3-axis VMC with a setup per face and on a 5-axis machine in one clamping, to the cent of the app's costing engine, with the quantity where the cheaper routing changes, in `apps/jobshop-quote/test/unit/site-five-axis-example.test.ts` |
| `/how-to-quote-tooling-and-nre` | Guide: quote tooling, fixtures and NRE (what counts as tooling, three ways to price it: its own one-time line, folded into the lot, spread per part over the forecast; what each has recovered after every repeat lot; what to write on the quote). Tooling goes on a quote as setup-only operations on an engineering rate and the mill plus bought items as extras per lot. The made-up housing, fixture and form tool in `src/site/tooling-example.ts` are priced to the cent by the app's costing engine, every method, in `apps/jobshop-quote/test/unit/site-tooling-example.test.ts` |
| `/how-to-quote-cnc-turning` | Guide: quote a turned part (rpm from surface speed, minutes per pass from the feed per revolution, roughing passes from the radial stock and depth of cut, the time between cuts, parts per bar after the cut allowance and remnant, whole bars against the length used, setup, secondary ops, an outside passivation, fallout and quantity breaks). The app does not compute lathe times; the made-up stainless pin in `src/site/turning-example.ts` is priced to the cent by the app's costing engine, both with whole bars and by the length used, in `apps/jobshop-quote/test/unit/site-turning-example.test.ts` |
| `/how-to-quote-swiss-machining` | Guide: quote a Swiss-type lathe job against a CNC lathe and mill (what on the drawing decides the machine, ground bar and the Swiss's longer remnant, each cut's rpm held to the spindle's or live tool's limit, the sub-spindle overlapped with the main side so the cycle is the longer side plus the pick-off, hours of setup, every break on both routings). The app does not compute cycle times or pick the machine; the made-up stainless pin in `src/site/swiss-example.ts` is priced on both routings to the cent of the app's costing engine, with the quantity where the Swiss starts to quote lower, in `apps/jobshop-quote/test/unit/site-swiss-example.test.ts` |
| `/how-to-quote-outside-processing` | Guide: quote heat treat, anodize, plating and black oxide sent to a vendor (the price in the vendor's unit, a per-lb price as finished weight × $/lb, the larger of per-part × parts started and the lot minimum, where each minimum stops binding, freight and certificates, the outside-service markup, quantity breaks), next to the "naive" quote that multiplies per-part prices by the quantity. The made-up steel block in `src/site/outside-processing-example.ts` is priced to the cent by the app's costing engine, both ways, in `apps/jobshop-quote/test/unit/site-outside-processing-example.test.ts` |
| `/how-to-estimate-cnc-machining-time` | Guide: build a cycle time up from rpm and feed (surface speed, chip load), the removal rate (width × depth × feed, kept at a measured path share), roughing from volume removed, drilling with peck retracts, tapping, and the typed finishing, tool-change and load times. The made-up manifold block in `src/site/cycle-time-example.ts` is checked against the app's own roughing, drilling and tapping suggestions in `apps/jobshop-quote/test/unit/site-cycle-time-example.test.ts` |
| `/machining-material-cost` | Guide: size the blank from the part's envelope, weigh it (density, g/cm³ to lb/in³), and price it the four ways a shop buys stock: plate by the pound or hundredweight, bar by the foot used, whole bars, a precut piece; then starts at the fallout, the supplier minimum and the material markup. The made-up 6061 bracket in `src/site/material-cost-example.ts` is priced through the real engine to the cent in `apps/jobshop-quote/test/unit/site-material-cost-example.test.ts` |
| `/how-to-quote-a-blanket-order` | Guide: quote a blanket order (a year's parts taken in releases) three ways: each release as its own run, the year run once and held (money tied up in the stock at a monthly carrying rate × the average months held, (releases − 1) ÷ 2, plus storage and every release's packing as extras per lot), and the mistake, the plain yearly price charged for release-sized runs, set against what those runs cost. Prints the carrying rate where running once stops paying, the stock stranded if the buyer stops half way, and the terms a blanket quote needs (release schedule, what the price assumes, finished-goods and material liability, a cap on stock run ahead, end of term, material price review, revisions). The made-up bracket in `src/site/blanket-example.ts` is priced to the cent by the app's costing engine, all three lines, in `apps/jobshop-quote/test/unit/site-blanket-example.test.ts` |
| `/how-to-quote-first-article-inspection` | Guide: what an AS9102 first article is (Forms 1 to 3) and is not (the first-piece check), the work it takes, when a new or partial one is due, and how to put it on the quote. The anodized bracket from `src/site/quote-example.ts` is priced with no report, a full one and a partial one at 1, 10 and 100 in `src/site/fai-example.ts`, and `apps/jobshop-quote/test/unit/site-fai-example.test.ts` checks every variant against the real engine to the cent (times and rates made up, labelled so) |
| `/machining-tolerances` | Guide: a tolerance read as its zone, the four bands (standard, close, tight, precision; rules of thumb, labelled so), callouts as RFQs write them read into zones, the ISO 2768-1 linear table to 400 mm, ISO 286 fits (H7 at 18-30 mm), and where tight tolerances cost money on a quote line. The callout table is in `src/site/tolerance-example.ts`, and `apps/jobshop-quote/test/unit/site-tolerance-example.test.ts` runs every callout through the app's reader (`src/shared/tolerance.ts`) |
| `/machine-shop-quote-template` | Guide: what goes on a quote and why, what stays off it (cost basis), nine terms as decisions (not wording), a filled-in example at the CNC guide's engine-checked prices and `machine-shop-quote-template.csv` to download (plain values, no formula cells), all from `src/site/quote-template.ts` |
| `/quantity-price-breaks` | Guide: set quantity breaks from the shop's own costs. The CNC guide's made-up bracket at eight breaks (the most one line carries), each price split per part into setup, run time, material and the anodize, with the setup share, the long-run floor, where the material minimum and the vendor's lot charge stop applying, an order between two breaks priced three ways, and releases as separate lots. All from `src/site/quantity-breaks.ts`; every break and the in-between order are checked to the cent against the app's costing engine in `apps/jobshop-quote/test/unit/site-quantity-breaks.test.ts` |
| `/rfq-review-checklist` | Guide: 21 checks on an RFQ before it is priced (documents and revisions, the part, quantity and timing, quality paperwork, terms and restrictions), each with the question and why it matters; names ISO 9001 / AS9100 clause 8.2.3 without claiming the list meets it; says for 11 checks what the hosted app does today; `rfq-review-checklist.csv` to download (plain values). All from `src/site/rfq-checklist.ts`, tested in `test/unit/rfq-checklist.test.ts` |
| `/how-to-price-a-rush-job` | Guide: cost a rush line by line (the operations on overtime at a second rate for the same machine, the bumped job torn down and set up again, same-day material as a per-order extra, the vendor's expedited finish with its own lot minimum) and set it against a flat surcharge. The CNC guide's made-up bracket, normal and rush, in `src/site/rush-example.ts`, priced to the cent by the app's costing engine in `apps/jobshop-quote/test/unit/site-rush-example.test.ts`; the app has no rush switch and the page says so |
| `/cnc-quoting-software`, `/sheet-metal-quoting-software`, `/step-file-quoting`, `/repeat-part-quoting`, `/material-price-tracking`, `/online-quote-acceptance`, `/quote-follow-up-software`, `/quote-win-rate-tracking`, `/job-traveler-software`, `/certificate-of-conformance-software`, `/first-article-inspection-software`, `/quickbooks-invoices-from-quotes`, `/machine-shop-lead-time`, `/drawing-tolerance-check`, `/machine-shop-rate-spreadsheet` | A landing page per built module, aimed at the search a buyer makes for that job: what it does in the hosted app today, what it does not do yet, the guides on the topic, three FAQs (FAQPage JSON-LD), links to the other modules. Data in `src/site/module-data.ts` (every bullet from the app's ROADMAP "Done" list; `test/unit/modules.test.ts` checks each module against it), rendered by `src/site/modules.ts`, listed on `/how-it-works`. Parts built but switched off in the hosted app (AI reading, inbound email, the live QuickBooks connection) get no page until they are on; the QuickBooks import file needs no connection and has one |
| `/how-to-quote-castings` | Guide: quote machining on customer-supplied castings, forgings or bar (receiving and layout from cast datums as operations, castings to ask for at the shop's fallout plus expected casting rejects, who pays for a bad casting: a stated defect charge for the work before the defect shows, or the rejects folded into fallout, impregnation with its lot minimum, a handling charge, the lost material markup, terms for the quote). The made-up A356 pump housing in `src/site/castings-example.ts` is priced to the cent by the app's costing engine three ways (defects billed, rejects absorbed, machined from 6061 billet) in `apps/jobshop-quote/test/unit/site-castings-example.test.ts` |
| `/faq` | FAQ (FAQPage JSON-LD built from the same list) |
| `/early-access` | Closed site only: the form (posts to `/api/early-access`, stored in D1) |
| `/early-access/thanks` | Closed site only: after a successful post (noindex, not in the sitemap) |
| `/privacy` | Open: the site stores nothing, links the app's policy. Closed: privacy notice for the form |
| `/terms`, `/refunds`, `/acceptable-use` | The app's own Terms of Service, Refund Policy and Acceptable Use Policy (`apps/jobshop-quote/docs/legal/*.md`), bundled in `src/site/legal-docs.ts` by `pnpm sync:legal` and rendered as plain HTML by `src/site/legal.ts` (safe Markdown subset, `src/site/markdown.ts`, copied from payapps-site), so Paddle's website review finds them on the merchant domain. Footer and pricing link them; `test/unit/legal.test.ts` fails when the copy drifts from the app's files. After editing a document: `pnpm sync:legal && pnpm export:catalogue` |

## How it's built

Same conventions as apps/grants' marketing site (`apps/grants/docs/SEO.md`), without React: the site
is plain HTML generated at build time, ships no JavaScript and works as a plain form post.

- `src/site/routes.ts` is the one list of public pages (title, description, sitemap data, JSON-LD
  kinds), like grants' `PUBLIC_ROUTES`.
- `src/site/pages.ts` renders each page body with an escaping `html` template tag (`src/site/html.ts`);
  `src/site/layout.ts` adds the head tags (canonical, OG/Twitter, JSON-LD), header and footer.
- `src/site/build.ts` builds everything as a map of files: page HTML, `sitemap.xml`, `robots.txt`
  (same named AI crawlers as grants, all allowed on pages, disallowed on `/api`), `llms.txt`
  ([llmstxt.org](https://llmstxt.org)) and `llms-full.txt`. `scripts/build.ts` writes it to `dist/`
  with `public/` (styles, favicon, og.png, `_headers`).
- JSON-LD: `WebPage` everywhere, `BreadcrumbList` below home; home adds `Organization`, `WebSite` and
  `SoftwareApplication` (open: only the free plan as an offer, pointing at sign-up; closed:
  `creativeWorkStatus: "In development"`; never ratings); pricing adds a `Product` with only the free
  offer (paid prices aren't on sale, so they aren't marked up as offers); FAQ adds `FAQPage`.
- Styling: `public/styles.css`, grants' "Juniper & Sandstone" palette (`apps/grants/docs/DESIGN.md`),
  system fonts, no inline styles; CSP `script-src 'none'`.
- `src/worker/` is the Worker: static assets for everything, except `/api/*` (`run_worker_first`).

## Early-access form

`POST /api/early-access` (`src/worker/early-access.ts`, contract in `src/shared/early-access.ts`):

- Same-origin only (Origin, or `Sec-Fetch-Site: same-origin`); form-encoded or multipart; 16 KB cap.
- Rate limit: 5 posts per IP per minute (`EARLY_ACCESS_LIMITER`, Workers Rate Limiting).
- Honeypot field `website`: filled → nothing stored, normal response.
- Valid → upsert into D1 `early_access_requests` (one row per address, `submit_count` bumped) and
  303 to the thank-you page. The response is identical for new and repeat addresses.
- Invalid → 400 with the form re-rendered, errors inline and the visitor's values refilled (escaped).
- Stored: the form fields, `consent_text_version` (`CONSENT_VERSION`), the source path and, if the
  `IP_HASH_SALT` secret is set, a salted SHA-256 of the IP. Raw IPs are never stored.

**Not tenant data:** these are prospects, with no org. They aren't covered by tenant export/deletion;
deletion is by request to hello@marisstella.app (the privacy page says so):

```bash
pnpm exec wrangler d1 execute DB --remote --command \
  "SELECT created_at, email, name, shop, role, processes, rfqs_per_week, quoting_today, notes, status FROM early_access_requests ORDER BY created_at DESC"
pnpm exec wrangler d1 execute DB --remote --command "DELETE FROM early_access_requests WHERE email = 'someone@example.com'"
```

### Email (why there is no double opt-in yet)

No email service is configured for this app, and none is added unconfigured. So nothing is sent: the
site says "we'll be in touch by email", and replies are sent by hand from hello@marisstella.app. The
consent wording is narrow (early access only), which is what makes a hand reply fine. Before any
automated email, add grants' double opt-in (pending → confirmed with a hashed, single-use token,
confirm on POST not GET, resend limits; `apps/grants/docs/EMAIL_MARKETING.md`) on Cloudflare Email
Service like grants' transactional mail.

## Copy rules

- Every page states what is open in the status strip (`statusLine`): open, the free plan, paid plans
  not on sale yet. Say only what the hosted app does today; anything built but switched off
  (`LAUNCH`) is called "not switched on yet" wherever it is described. Before launch: "in
  development", prices "proposed".
- No testimonials, customer counts, logos, ratings, results or time-saved figures. There are none.
  `test/unit/site.test.ts` fails on the usual phrases.
- Never claim certification, CMMC/ITAR/FedRAMP compliance, or that controlled drawings may be sent.
- Describe the product as it is designed (see `apps/jobshop-quote`); say "planned" for anything not
  built (e.g. STEP files, ERP connections). Keep `/how-it-works` in step with that app.
- The illustration on the home page is labelled sample data.

## Commands

```bash
pnpm build                      # dist/ (BASE_PATH=/jobshop for production links; SITE_URL overrides the URL)
pnpm typecheck
pnpm test:unit                  # form contract, plan markup band, every page's SEO and copy rules
pnpm test:worker                # the form route against local D1 in workerd
pnpm db:migrate:local && pnpm dev   # wrangler dev at http://localhost:8787
pnpm exec biome check --write <files>   # from the repo root config
```

## Owner console API

`GET {base}/api/admin/metrics?days=30` (total, by day, by source page) and
`GET {base}/api/admin/accounts?limit=50` (newest requests: email, name, source page, date) serve the owner
console (`apps/admin`) in the `packages/admin-metrics` contract (`src/worker/admin.ts`); `{base}` is
`BASE_PATH` (e.g. `/jobshop`). They answer only `Authorization: Bearer <ADMIN_SERVICE_TOKEN>`, a Worker
secret of at least 32 characters, never committed; unset, they are closed. Every read writes a row to
`admin_audit_log` (`migrations/0002_admin_audit_log.sql`). The list is single opt-in, so `confirmed` and
the per-day `verified` counts are null, and there is no unsubscribed count (deletion is by email request). `ADMIN_METRICS_TOKEN` (same rules) is the agents' read-only credential: `/metrics` only; `/accounts` answers 403.

## Deploying (not set up yet)

There is no deploy workflow for this app yet. To deploy under marisstella.app/jobshop:
1. `BASE_PATH=/jobshop pnpm build` (files land in `dist/jobshop/`, so assets are served at
   `/jobshop/...`; `run_worker_first` already covers `/jobshop/api/*`), deploy with
   `--var BASE_PATH:/jobshop` and the route `marisstella.app/jobshop*`. Checked locally with `wrangler dev --var BASE_PATH:/jobshop`.
2. `wrangler d1 create jobshop-site`, `pnpm db:migrate:remote`, `wrangler secret put IP_HASH_SALT`.
   Optional: `ADMIN_SERVICE_TOKEN`, `ADMIN_METRICS_TOKEN` (set by the `set-admins` workflow; see "Owner console API").
3. Add the app's lines to the host's root `robots.txt` (the portfolio site's `HOSTED_APPS`), since
   crawlers only read the root file; `dist/robots.txt` is the reference.
