// Public pages: the one list behind scripts/build.ts (one HTML file per route, sitemap.xml,
// robots.txt, llms.txt, llms-full.txt). Same shape as apps/grants' PUBLIC_ROUTES.
// Copy rules: honest summaries only (no invented stats, customers or claims); titles must be unique.
// Titles and descriptions follow the launch switch (LAUNCH in ./config): an open site says "free to
// start", a closed one "in development", and the early-access pages exist only while closed.

import { EARLY_ACCESS_PLAN, formatUsd, PLANS } from "@shared/plans";
import { CONTENT_DATE, LAUNCH, type Launch, SITE_NAME } from "./config";
import { legalDoc } from "./legal";
import { MODULES, MODULES_DATE } from "./module-data";

export type StructuredData =
  | "organization"
  | "website"
  | "software"
  | "product"
  | "faq"
  | "module-faq";

export interface PublicRoute {
  path: `/${string}`;
  /** Full document title, unique per page. */
  title: string;
  /** Meta / OG description, roughly 70-160 characters. */
  description: string;
  /** Short label for breadcrumbs and llms.txt. */
  label: string;
  changefreq: "weekly" | "monthly" | "yearly";
  priority: number;
  lastmod: string;
  structuredData?: readonly StructuredData[];
  /** Pages that exist but should not be indexed (thank-you page). Left out of sitemap and llms.txt. */
  noindex?: boolean;
  /** Early-access pages: built only while the site is closed (LAUNCH.open false). */
  closedOnly?: boolean;
}

/** The module landing pages (./module-data.ts): one per built part of the app. */
export const MODULE_ROUTES: readonly PublicRoute[] = MODULES.map((m) => ({
  path: m.path,
  label: m.label,
  title: `${m.title} · ${SITE_NAME}`,
  description: m.description,
  changefreq: "monthly",
  priority: 0.8,
  lastmod: MODULES_DATE,
  structuredData: ["module-faq"],
}));

const fromPrice = formatUsd(Math.min(...PLANS.map((p) => p.monthlyPrice)));

/** Every route for a launch state, closed-only pages included (the Worker renders the form page). */
export function allRoutes(launch: Launch = LAUNCH): readonly PublicRoute[] {
  const open = launch.open;
  return [
    {
      path: "/",
      label: "Home",
      title: `${SITE_NAME} · Quote RFQs from email or drawings with your own rates`,
      description: open
        ? `${SITE_NAME} prices machined and fabricated parts from your shop's own rate card and builds the quote PDF for your estimator to check. Free to start.`
        : `${SITE_NAME} (in development) reads RFQ emails and PDF drawings and drafts quotes priced with your shop's own rates, for your estimator to check and send.`,
      changefreq: "weekly",
      priority: 1,
      lastmod: CONTENT_DATE,
      structuredData: ["organization", "website", "software"],
    },
    {
      path: "/how-it-works",
      label: "How it works",
      title: `How it works · ${SITE_NAME}`,
      description: open
        ? `How ${SITE_NAME} turns an RFQ into a quote: your rate card, the parts and CAD files, pricing by your rules, and your estimator's check before sending.`
        : `How ${SITE_NAME} will turn an RFQ into a draft quote: your rate table, reading and double-checking the drawing, pricing by your rules, and your estimator's review.`,
      changefreq: "monthly",
      priority: 0.9,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/pricing",
      label: "Pricing",
      title: `Pricing · ${SITE_NAME}`,
      description: open
        ? `Start free on the Early access plan, up to ${EARLY_ACCESS_PLAN.rfqsPerMonth} RFQs a month. Paid plans from ${fromPrice} a month, sized by RFQs quoted, priced from what it costs to run.`
        : `Early access is free while ${SITE_NAME} is in development. Proposed plans from ${fromPrice} a month, sized by RFQs quoted, priced from what it costs to run.`,
      changefreq: "monthly",
      priority: 0.9,
      lastmod: CONTENT_DATE,
      structuredData: ["product"],
    },
    {
      path: "/for-cmmc-shops",
      label: "For CMMC-conscious shops",
      title: `For defense and CMMC-conscious shops · ${SITE_NAME}`,
      description: `What ${SITE_NAME} means for shops that handle CUI or export-controlled drawings today, and the CMMC workspace we're building alongside it.`,
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/compare",
      label: "Compare",
      title: `Machine shop quoting software compared · ${SITE_NAME}`,
      description: `Paperless Parts, QuotedPart, JobBOSS², ProShop or a spreadsheet: published prices with sources, what each fits, and where ${SITE_NAME} fits.`,
      changefreq: "monthly",
      priority: 0.8,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/paperless-parts-alternative",
      label: "Paperless Parts alternative",
      title: `Paperless Parts alternative for smaller job shops · ${SITE_NAME}`,
      description: `Paperless Parts and ${SITE_NAME} side by side from each product's own pages: price, processes, ERP links, CUI and ITAR, and when each fits.`,
      changefreq: "monthly",
      priority: 0.8,
      lastmod: "2026-12-01",
    },
    {
      path: "/jobboss-alternative",
      label: "JobBOSS\u00b2 alternative",
      title: `JobBOSS\u00b2 alternative for quoting-first shops · ${SITE_NAME}`,
      description: `JobBOSS\u00b2 and ${SITE_NAME} side by side from each product's own pages: what each is, price, getting started, estimating, RFQ reading and connections.`,
      changefreq: "monthly",
      priority: 0.8,
      lastmod: "2026-12-01",
    },
    {
      path: "/fulcrum-alternative",
      label: "Fulcrum alternative",
      title: `Fulcrum alternative for quoting-first shops · ${SITE_NAME}`,
      description: `Fulcrum and ${SITE_NAME} side by side from each product's own pages: what each is, price, trial, launch, estimating, AI, accounting and connections.`,
      changefreq: "monthly",
      priority: 0.8,
      lastmod: "2026-12-01",
    },
    {
      path: "/proshop-alternative",
      label: "ProShop alternative",
      title: `ProShop alternative for quoting-first shops · ${SITE_NAME}`,
      description: `ProShop and ${SITE_NAME} side by side from each product's own pages: what each is, price, implementation, estimating, AI, CUI and connections.`,
      changefreq: "monthly",
      priority: 0.8,
      lastmod: "2026-12-01",
    },
    {
      path: "/quotedpart-alternative",
      label: "QuotedPart alternative",
      title: `QuotedPart alternative: two quoting tools compared · ${SITE_NAME}`,
      description: `QuotedPart and ${SITE_NAME} side by side from each product's own pages: price, trial, drawing reading, ERP connections, ITAR and where data lives.`,
      changefreq: "monthly",
      priority: 0.8,
      lastmod: "2026-12-03",
    },
    {
      path: "/e2-shop-system-alternative",
      label: "E2 Shop System alternative",
      title: `E2 Shop System alternative: where E2 stands · ${SITE_NAME}`,
      description: `E2 is for existing customers and JobBOSS\u00b2 is ECI's go-forward ERP, per ECI's own pages. Three ways E2 shops go next, and where ${SITE_NAME} fits.`,
      changefreq: "monthly",
      priority: 0.8,
      lastmod: "2026-12-01",
    },
    {
      path: "/mrpeasy-alternative",
      label: "MRPeasy alternative",
      title: `MRPeasy alternative for job shops quoting new parts · ${SITE_NAME}`,
      description: `MRPeasy and ${SITE_NAME} side by side from each product's own pages: price per user, how a quote is worked out, trial, AI and connections.`,
      changefreq: "monthly",
      priority: 0.8,
      lastmod: "2026-12-02",
    },
    {
      path: "/global-shop-solutions-alternative",
      label: "Global Shop Solutions alternative",
      title: `Global Shop Solutions alternative for quoting · ${SITE_NAME}`,
      description: `Global Shop Solutions and ${SITE_NAME} side by side from each one's own pages: price, getting started, estimating, AI and connections.`,
      changefreq: "monthly",
      priority: 0.8,
      lastmod: "2026-12-05",
    },
    {
      path: "/machine-shop-hourly-rate",
      label: "Machine shop hourly rate",
      title: `How to work out a machine shop hourly rate · ${SITE_NAME}`,
      description:
        "Work out a CNC or machine shop hourly rate from your own costs: machine ownership, overhead, operator burden and billable hours, with a worked example.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/machine-shop-markup",
      label: "Machine shop markup and margin",
      title: `Machine shop markup and margin: how much to mark up · ${SITE_NAME}`,
      description:
        "How much markup a machine shop puts on material, labor and outside processing, markup against margin, and what four markup policies do to one quote.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-cnc-machining",
      label: "How to quote a CNC machining job",
      title: `How to quote a CNC machining job · ${SITE_NAME}`,
      description:
        "Quote a machined part step by step: blank and material, setup, cycle time, outside processes, fallout, markup and quantity breaks, with a worked example.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-sheet-metal",
      label: "How to quote sheet metal and laser cut parts",
      title: `How to quote sheet metal and laser cut parts · ${SITE_NAME}`,
      description:
        "Quote a laser-cut, bent part from its DXF: cut length, pierces, bends, sheets from the nest, outside finish and quantity breaks, with a worked example.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-welding",
      label: "How to quote welding and fabrication jobs",
      title: `How to quote welding and fabrication jobs · ${SITE_NAME}`,
      description:
        "Quote a weldment: cut list, weld length and travel speed, operator factor, fit-up and fixture, wire and gas, outside finish and quantity breaks, worked through.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-powder-coating",
      label: "How to quote powder coating",
      title: `How to quote powder coating jobs · ${SITE_NAME}`,
      description:
        "Quote in-house powder coating: area, powder from film and transfer efficiency, masking, wash, spray, oven batches, colour change and quantity breaks.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-heat-treating",
      label: "How to quote heat treating",
      title: `How to quote heat treating jobs · ${SITE_NAME}`,
      description:
        "Quote heat treating: part weight, parts per furnace load, soak from the thickest section, a share of each load, lot charges, re-treats and a load check.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-black-oxide",
      label: "How to quote black oxide",
      title: `How to quote black oxide: per part vs per pound · ${SITE_NAME}`,
      description:
        "Quote hot black oxide on steel parts: parts per basket by weight, each part's share of a trip, pickling scaled parts, lot charges and per-pound price lists.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-chem-film",
      label: "How to quote chem film",
      title: `How to quote chem film: per part vs per rack · ${SITE_NAME}`,
      description:
        "Quote chem film on aluminum parts: area, parts per rack and load, racking time, each part's share of a load, dip time, lot charges and per-rack price lists.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-bead-blasting",
      label: "How to quote bead blasting",
      title: `How to quote bead blasting, masking included · ${SITE_NAME}`,
      description:
        "Quote glass bead blasting: nozzle minutes from the area, handling per part, masking bores and threads, lot charges and per-square-inch price lists.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-plating",
      label: "How to quote plating",
      title: `How to quote plating jobs · ${SITE_NAME}`,
      description:
        "Quote barrel zinc plating: price per hundred, barrel loads by weight and amps, plating time from the thickness, relief bakes, lot charges and quantity breaks.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-passivation",
      label: "How to quote passivation",
      title: `How to quote passivation jobs · ${SITE_NAME}`,
      description:
        "Quote stainless passivation: parts per basket, each part's share of a trip down the line, citric vs nitric, lab tests, lot charges and quantity breaks.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-anodizing",
      label: "How to quote anodizing",
      title: `How to quote anodizing jobs · ${SITE_NAME}`,
      description:
        "Quote anodizing on your own line: area, amps per part, parts per load from the rectifier and racks, dye and seal, power, lot charges and quantity breaks.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-metal-stamping",
      label: "How to quote metal stamping",
      title: `How to quote metal stamping jobs · ${SITE_NAME}`,
      description:
        "Quote stamped parts: strip layout, pitch and width, steel per part, strokes a minute, die set, plating, price per thousand and who pays for the die.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-tube-bending",
      label: "How to quote tube bending",
      title: `How to quote tube bending · ${SITE_NAME}`,
      description:
        "Quote bent tube parts: centerline length less the bend gain, the clamp grip, parts per stick, die set and springback setup, seconds per bend, worked through.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-plate-rolling",
      label: "How to quote plate rolling",
      title: `How to quote plate rolling: pre-bend or trim · ${SITE_NAME}`,
      description:
        "Quote a rolled plate shell: developed length from the mean diameter, pre-bent ends or trimmed flats, roll passes, the seam weld, and when pre-bending pays.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-assembly",
      label: "How to quote an assembly",
      title: `How to quote an assembly · ${SITE_NAME}`,
      description:
        "Quote a build-to-print assembly: made parts at quantity per assembly, bought parts with a loss allowance, the build timed step by step, and the roll-up.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-hardware-insertion",
      label: "How to quote hardware insertion and kitting",
      title: `How to quote hardware insertion and kitting · ${SITE_NAME}`,
      description:
        "Quote self-clinching nuts, studs and standoffs: hardware by the piece or the box, a loss allowance, one press pass per type, screw kits and quantity breaks.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-wire-edm",
      label: "How to quote wire EDM work",
      title: `How to quote wire EDM work · ${SITE_NAME}`,
      description:
        "Quote wire EDM: cut length and area, area speed, skim passes, start holes, an unattended burn rate, heat treat and quantity breaks, worked through.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-sinker-edm",
      label: "How to quote sinker EDM",
      title: `How to quote sinker EDM and ram EDM work · ${SITE_NAME}`,
      description:
        "Quote sinker (ram) EDM: roughing by volume, finishing by area, electrode sets and their wear, an unattended burn rate, outside polish and quantity breaks.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-waterjet-cutting",
      label: "How to quote waterjet cutting",
      title: `How to quote waterjet cutting · ${SITE_NAME}`,
      description:
        "Quote waterjet cutting: path and pierces, cut speed by edge quality, abrasive and wear parts per minute, plate share, secondary ops and quantity breaks.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-surface-grinding",
      label: "How to quote surface grinding",
      title: `How to quote surface grinding · ${SITE_NAME}`,
      description:
        "Quote surface grinding: stock per face, roughing, finishing and spark-out passes, strokes from the crossfeed, table speed, dressing and quantity breaks.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-cylindrical-grinding",
      label: "How to quote cylindrical grinding",
      title: `How to quote cylindrical and centerless grinding · ${SITE_NAME}`,
      description:
        "Quote OD grinding between centers and centerless: stock per side, passes, work rpm and traverse, throughfeed rate, dressing, setups and where centerless wins.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-deburring",
      label: "How to quote deburring",
      title: `How to quote deburring: hand or vibratory · ${SITE_NAME}`,
      description:
        "Quote deburring from edge length and hole edges, or by the bowl load: parts per load, cycle and handling shared, media per load, and where the bowl wins.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-saw-cutting",
      label: "How to quote saw cutting",
      title: `How to quote saw cutting: time a cut, price a blank · ${SITE_NAME}`,
      description:
        "Quote bar sawn to length: cut time from the section area, index and bar load, kerf and facing on every piece, and why a flat price per cut loses on large bar.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-gear-hobbing",
      label: "How to quote gear hobbing",
      title: `How to quote gear hobbing: cycle time and stacking · ${SITE_NAME}`,
      description:
        "Quote hobbed spur gears: hob approach from the whole depth, cycle time from the feed and teeth, stacked blanks, hob regrinds, and where stacking pays.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-thread-rolling",
      label: "How to quote thread rolling",
      title: `How to quote thread rolling vs single-point threading · ${SITE_NAME}`,
      description:
        "Quote external threads cut or rolled: passes and returns on the lathe, stud rpm from the dies, rolling blank diameter, die life, setups and where rolling wins.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-broaching",
      label: "How to quote broaching",
      title: `How to quote broaching: push broach vs single point · ${SITE_NAME}`,
      description:
        "Quote keyway broaching: push broach passes and shims, single-point strokes on the lathe, a broach bought for the job, and the quantity where it pays.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-honing",
      label: "How to quote honing",
      title: `How to quote honing: stock, hone time and stones · ${SITE_NAME}`,
      description:
        "Quote a honed bore: hone minutes from the stock on diameter, stone wear a part, a finish-bore pass to leave less, and the quantity where it pays.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-gun-drilling",
      label: "How to quote gun drilling",
      title: `How to quote gun drilling vs peck drilling · ${SITE_NAME}`,
      description:
        "Quote a deep hole: peck cycle time with full retracts, gun drill time, tool wear a part, the setup, and the quantity where gun drilling beats pecking.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-titanium-machining",
      label: "How to quote titanium machining",
      title: `How to quote titanium machining vs aluminum · ${SITE_NAME}`,
      description:
        "Quote a titanium part from the parts up: bar by weight, removal rate, finishing feed, end mill wear, setup, and why a flat aluminum multiplier underprices.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-plastic-machining",
      label: "How to quote plastic machining",
      title: `How to quote plastic machining: PEEK vs acetal · ${SITE_NAME}`,
      description:
        "Quote a plastic part from the parts up: plate by weight, cutting time, a stress-relief anneal and second setup, fallout, and why a material swap underprices.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-small-hole-edm",
      label: "How to quote small-hole EDM",
      title: `How to quote small-hole EDM: burn time and tubes · ${SITE_NAME}`,
      description:
        "Quote small holes in a hardened part: burn minutes a hole, tube electrode wear, an EDM shop's price a hole and minimum, and where sending out pays.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-stainless-steel-machining",
      label: "How to quote stainless steel machining",
      title: `How to quote stainless machining: 303 vs 304 vs 316 · ${SITE_NAME}`,
      description:
        "Quote a stainless part: bar by weight, slower cuts, end mill wear, passivation, and the same block priced in 6061, 303, 304 and 316 at three quantities.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-brass-machining",
      label: "How to quote brass machining",
      title: `How to quote brass machining: C360 vs 12L14 · ${SITE_NAME}`,
      description:
        "Quote a brass turned part: whole bars by the foot, faster lathe minutes, no plating, where brass stops being cheaper than plated steel, and the chips.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-laser-marking",
      label: "How to quote laser marking",
      title: `How to quote laser marking: cycle time and fixtures · ${SITE_NAME}`,
      description:
        "Quote laser marking and engraving: mark time from a test mark, handling one at a time or on a fixture plate, serials and code checks, and where a plate pays.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-plasma-cutting",
      label: "How to quote plasma cutting",
      title: `How to quote plasma cutting · ${SITE_NAME}`,
      description:
        "Quote CNC plasma cutting: path and pierces, holes slower than outsides, consumables per start and per minute, plate share, dross and quantity breaks.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-laser-cutting",
      label: "How to quote laser cutting",
      title: `How to quote laser cutting · ${SITE_NAME}`,
      description:
        "Quote fiber laser cutting: path and pierces, slower holes, oxygen or nitrogen, gas per minute, tabs and oxide, sheet share and quantity breaks, worked through.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-cnc-routing",
      label: "How to quote CNC routing",
      title: `How to quote CNC routing · ${SITE_NAME}`,
      description:
        "Quote CNC router work in plastic and wood sheet: passes by depth, pockets by stepover, per-sheet loading, whole sheets from the nest and bit wear.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-5-axis-machining",
      label: "How to quote 5-axis machining",
      title: `How to quote 5-axis machining · ${SITE_NAME}`,
      description:
        "Quote 5-axis machining against 3-axis: setups per face, 3+2 in one clamping, dovetail stock, CAM programming and the quantity where the cheaper machine changes.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-cnc-turning",
      label: "How to quote CNC turning and lathe parts",
      title: `How to quote CNC turning and lathe parts · ${SITE_NAME}`,
      description:
        "Quote a turned part: rpm and feed per rev, roughing passes, cycle time, parts per bar after the cut allowance and remnant, whole bars, and quantity breaks.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-swiss-machining",
      label: "How to quote Swiss machining",
      title: `How to quote Swiss machining and Swiss-type turning · ${SITE_NAME}`,
      description:
        "Quote Swiss-type lathe work: sub-spindle overlap, spindle limits, ground bar and remnant, setup, and the quantity where a CNC lathe quotes lower.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-quote-outside-processing",
      label: "How to quote outside processing",
      title: `How to quote outside processing and heat treat · ${SITE_NAME}`,
      description:
        "Quote heat treat, anodize, plating and black oxide sent to a vendor: per-part and per-lb prices, lot minimums, freight, certs, markup and quantity breaks.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/how-to-estimate-cnc-machining-time",
      label: "How to estimate CNC machining time",
      title: `How to estimate CNC machining time for a quote · ${SITE_NAME}`,
      description:
        "Estimate CNC cycle time: rpm and feed from surface speed and chip load, removal rate, roughing from volume removed, drilling with pecks, tapping, tool changes.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/quantity-price-breaks",
      label: "How to set quantity price breaks",
      title: `How to set quantity price breaks on machined parts · ${SITE_NAME}`,
      description:
        "Set quantity breaks from your own costs: setup per part, where each minimum ends, the price floor and orders between breaks, worked at eight quantities.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: "2026-11-28",
    },
    {
      path: "/machine-shop-quote-template",
      label: "Machine shop quote template",
      title: `Machine shop quote template (free CSV) · ${SITE_NAME}`,
      description:
        "What goes on a CNC or fabrication quote and why, what stays off it, the terms to decide once, a filled-in example and a free template to download.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/rfq-review-checklist",
      label: "RFQ review checklist",
      title: `RFQ review checklist for machine shops (free CSV) · ${SITE_NAME}`,
      description:
        "What to check on an RFQ before you quote: drawings and revisions, material, tolerances, finishes, quantities, certs, first article, flowdowns and terms.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
    },
    {
      path: "/machining-material-cost",
      label: "How to calculate material cost for machining",
      title: `How to calculate material cost for a machining quote · ${SITE_NAME}`,
      description:
        "Price CNC material from the blank: size and weigh it, price it by the pound, the foot, whole bars or the piece, then fallout, minimums and markup.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: "2026-11-28",
    },
    {
      path: "/how-to-price-a-rush-job",
      label: "How to price a rush job",
      title: `How to price a rush job in a machine shop · ${SITE_NAME}`,
      description:
        "Cost a rush or expedite order line by line: overtime rate, the bumped job's setup, same-day material, expedited finishing, and why a flat fee misprices it.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: "2026-11-28",
    },
    {
      path: "/how-to-quote-a-blanket-order",
      label: "How to quote a blanket order",
      title: `How to quote a blanket order in a machine shop · ${SITE_NAME}`,
      description:
        "Price a year's parts taken in releases: each release as its own run or the year run once and held, what holding costs, and the terms a blanket quote needs.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: "2026-11-30",
    },
    {
      path: "/machine-shop-minimum-charge",
      label: "How to set a minimum charge",
      title: `Machine shop minimum charge: how to set one · ${SITE_NAME}`,
      description:
        "Material minimums, vendor lot charges and a line minimum: which sets the price of a 1-part order, and how to work out your minimum from per-order office time.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: "2026-11-28",
    },
    {
      path: "/how-to-quote-first-article-inspection",
      label: "How to quote first article inspection",
      title: `How to quote first article inspection (AS9102) · ${SITE_NAME}`,
      description:
        "Price an AS9102 first article: ballooning, measuring, the three forms and certs, a partial FAI after a revision, and what it adds per part at 1, 10 and 100.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: "2026-11-28",
    },
    {
      path: "/machining-tolerances",
      label: "How tolerances change a machining quote",
      title: `Machining tolerances: quoting tight tolerances · ${SITE_NAME}`,
      description:
        "Read a tolerance as a zone, the four bands from standard to precision, ISO 2768 and H7 fits in inches, and where tight tolerances add cost on a quote.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: "2026-11-28",
    },
    {
      path: "/how-to-quote-tooling-and-nre",
      label: "How to quote tooling and NRE",
      title: `How to quote tooling, fixtures and NRE charges · ${SITE_NAME}`,
      description:
        "Price a fixture or form tool as a one-time NRE line, in the lot, or spread over the forecast, and what each recovers by the repeat order. Worked example.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: "2026-11-29",
    },
    {
      path: "/how-to-quote-castings",
      label: "How to quote machining castings",
      title: `How to quote machining customer-supplied castings · ${SITE_NAME}`,
      description:
        "Quote machining on customer castings: no material line, how many castings to ask for, who pays for porosity, handling, and billet compared. Worked example.",
      changefreq: "monthly",
      priority: 0.7,
      lastmod: "2026-11-29",
    },
    {
      path: "/faq",
      label: "FAQ",
      title: `Frequently asked questions · ${SITE_NAME}`,
      description: `Answers about ${SITE_NAME}: what it reads, who sets the prices, whether it sends quotes, your drawings and AI training, ERP links and the free plan.`,
      changefreq: "monthly",
      priority: 0.7,
      lastmod: CONTENT_DATE,
      structuredData: ["faq"],
    },
    ...MODULE_ROUTES,
    {
      path: "/early-access",
      label: "Early access",
      title: `Request early access · ${SITE_NAME}`,
      description: `Ask to try ${SITE_NAME} on your own RFQs while it's in development. Early access is free, up to ${EARLY_ACCESS_PLAN.rfqsPerMonth} RFQs a month.`,
      changefreq: "monthly",
      priority: 0.8,
      lastmod: CONTENT_DATE,
      closedOnly: true,
    },
    {
      path: "/early-access/thanks",
      label: "Request received",
      title: `Request received · ${SITE_NAME}`,
      description: `Thanks for asking about ${SITE_NAME} early access. Here is what happens next.`,
      changefreq: "yearly",
      priority: 0.1,
      lastmod: CONTENT_DATE,
      noindex: true,
      closedOnly: true,
    },
    {
      path: "/privacy",
      label: "Privacy",
      title: open
        ? `Site privacy notice · ${SITE_NAME}`
        : `Early-access privacy notice · ${SITE_NAME}`,
      description: open
        ? `This site stores nothing that identifies you: no forms, no cookies, only cookieless visit counts. The ${SITE_NAME} app has its own privacy policy.`
        : `What ${SITE_NAME} stores when you request early access, why, where it is kept, and how to have it deleted.`,
      changefreq: "yearly",
      priority: 0.3,
      lastmod: CONTENT_DATE,
    },
    // The app's own legal documents (./legal), for customers and a payment provider's website review.
    {
      path: "/terms",
      label: "Terms of Service",
      title: `Terms of Service · ${SITE_NAME}`,
      description: `The terms a shop accepts to use ${SITE_NAME}: you check each quote, plans and billing, your content, confidentiality, liability and the law.`,
      changefreq: "yearly",
      priority: 0.3,
      lastmod: legalDoc("terms").version,
    },
    {
      path: "/refunds",
      label: "Refund Policy",
      title: `Refund Policy · ${SITE_NAME}`,
      description: `${SITE_NAME}'s refund policy: a free plan to try first, a full refund within 30 days of your first paid payment, and cancel any time.`,
      changefreq: "yearly",
      priority: 0.3,
      lastmod: legalDoc("refunds").version,
    },
    {
      path: "/acceptable-use",
      label: "Acceptable Use Policy",
      title: `Acceptable Use Policy · ${SITE_NAME}`,
      description: `What ${SITE_NAME} may not be used for: unchecked quotes, drawings you may not share, CUI or ITAR data, spam, or getting round its limits.`,
      changefreq: "yearly",
      priority: 0.3,
      lastmod: legalDoc("acceptable-use").version,
    },
  ];
}

/** The pages a launch state builds: closed-only pages drop out once the site is open. */
export function publicRoutes(launch: Launch = LAUNCH): readonly PublicRoute[] {
  if (launch.open && !launch.appUrl) {
    throw new Error("An open site needs LAUNCH.appUrl: sign-up is its only call to action");
  }
  return allRoutes(launch).filter((r) => !(launch.open && r.closedOnly));
}

/** The pages the current launch switch builds. */
export const PUBLIC_ROUTES: readonly PublicRoute[] = publicRoutes(LAUNCH);

export function getRoute(path: string, launch: Launch = LAUNCH): PublicRoute {
  const route = allRoutes(launch).find((r) => r.path === path);
  if (!route) throw new Error(`No public route ${path}`);
  return route;
}
