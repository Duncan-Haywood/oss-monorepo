// Page bodies (the <main> content). Everything renders to static HTML at build time, except the
// early-access page, which the Worker re-renders with the visitor's values when the form has errors.
// Copy rules (see README): say only what the hosted app does today (LAUNCH in ./config says which
// parts are switched on), never claim customers, results, time saved, certifications or compliance.

import {
  CONSENT_TEXT,
  type FieldErrors,
  type FormValues,
  LIMITS,
  PROCESSES,
  RFQ_VOLUMES,
  ROLES,
} from "@shared/early-access";
import { ANNUAL_DISCOUNT, EARLY_ACCESS_PLAN, formatUsd, PLANS } from "@shared/plans";
import {
  EXAMPLE as ANODIZE_EXAMPLE,
  type AnodizeBreak,
  type AnodizeFinishResult,
  type LoadCheck as AnodizeLoadCheck,
  priceAnodizingExample,
} from "./anodizing-example";
import { EXAMPLE as ASM_EXAMPLE, priceAssemblyExample } from "./assembly-example";
import {
  EXAMPLE as BB_EXAMPLE,
  type BbBreak,
  type BbVariantResult,
  priceBeadBlastingExample,
} from "./bead-blasting-example";
import {
  EXAMPLE as BO_EXAMPLE,
  type BoBreak,
  type BoLoadCheck,
  type BoPoundCheck,
  type BoVariantResult,
  largestQuantityInLoads as largestQuantityInBoLoads,
  priceBlackOxideExample,
} from "./black-oxide-example";
import {
  averageMonthsHeld,
  BLANKET,
  breakEvenCarryingBps,
  compareBlanket,
} from "./blanket-example";
import {
  EXAMPLE as BRASS_EXAMPLE,
  BRASS_LB_PER_IN3,
  barVolumePerPartIn3,
  brassChips,
  brassDearerFrom,
  brassToSteel,
  fittingMaterial,
  partVolumeIn3,
  priceBrassExample,
} from "./brass-example";
import {
  EXAMPLE as BROACH_EXAMPLE,
  type BroachBreak,
  type BroachQuote,
  broachPaysFrom,
  quoteRoute as broachQuoteRoute,
  priceBroachingExample,
} from "./broaching-example";
import {
  absorbedFalloutBps,
  EXAMPLE as CAST_EXAMPLE,
  priceCastingsExample,
} from "./castings-example";
import {
  EXAMPLE as CF_EXAMPLE,
  type CfBreak,
  type CfLoadCheck,
  type CfVariantResult,
  lineCentsPerPart as cfLineCentsPerPart,
  largestQuantityInLoads as largestQuantityInCfLoads,
  priceChemFilmExample,
} from "./chem-film-example";
import { appLink, CMMC_SITE_URL, CONTACT_EMAIL, type Launch, PUBLISHER, SITE_NAME } from "./config";
import { EXAMPLE as CYCLE_EXAMPLE, cycleTimeExample, DEEP_HOLE_RATIO } from "./cycle-time-example";
import {
  ALLOY_STEEL_LB_PER_IN3,
  EXAMPLE as CYL_EXAMPLE,
  type CylBreak,
  centerlessFrom,
  DIAMETER_CALLOUT,
  priceCylGrindingExample,
  priceOperations,
} from "./cylindrical-grinding-example";
import {
  EXAMPLE as DEBURR_EXAMPLE,
  type DeburrBreak as DeburrBreakRow,
  priceDeburringExample,
  vibratoryFrom,
} from "./deburring-example";
import { E2_FACTS, E2_MFG_FEATURES, E2_READ, E2_SOURCES } from "./e2-alternative";
import { EXAMPLE as FAI_EXAMPLE, type FaiVariant, priceFaiExample } from "./fai-example";
import {
  crossoverQuantity,
  EXAMPLE as FIVE_AXIS_EXAMPLE,
  type FiveAxisBreak,
  priceRouting,
} from "./five-axis-example";
import { FC_READ, FC_ROWS, FC_SOURCES } from "./fulcrum-alternative";
import {
  CARBON_STEEL_LB_PER_IN3,
  EXAMPLE as GEAR_EXAMPLE,
  type GearBreak,
  type GearQuote,
  quoteRoute as gearQuoteRoute,
  priceGearHobbingExample,
  stackingFrom,
} from "./gear-hobbing-example";
import { GSS_READ, GSS_ROWS, GSS_SOURCES } from "./global-shop-alternative";
import {
  A2_LB_PER_IN3,
  doubleStockVariant,
  EXAMPLE as GRIND_EXAMPLE,
  type GrindFaceTime,
  priceGrindingExample,
  THICKNESS_CALLOUT,
} from "./grinding-example";
import {
  type DrillBreak,
  type DrillQuote,
  EXAMPLE as GUN_EXAMPLE,
  gunDrillPaysFrom,
  quoteRoute as gunQuoteRoute,
  peckRapidTravelIn,
  priceGunDrillingExample,
} from "./gun-drilling-example";
import { EXAMPLE as HW_EXAMPLE, priceHardwareExample } from "./hardware-example";
import {
  EXAMPLE as HEAT_EXAMPLE,
  type HeatBreak,
  type LoadCheck,
  priceHeatTreatingExample,
} from "./heat-treating-example";
import {
  finishBorePaysFrom,
  EXAMPLE as HONE_EXAMPLE,
  type HoneBreak,
  type HoneQuote,
  quoteRoute as honeQuoteRoute,
  priceHoningExample,
} from "./honing-example";
import { type Html, html } from "./html";
import { JB_READ, JB_ROWS, JB_SOURCES } from "./jobboss-alternative";
import {
  dxfMeasures as dxfLaserMeasures,
  dxfSuggestionMinutes as dxfLaserSuggestionMinutes,
  EXAMPLE as LASER_EXAMPLE,
  type LaserResult,
  cutCostPerPartCents as laserCutCostPerPartCents,
  priceLaserExample,
} from "./laser-example";
import {
  EXAMPLE as MARKING_EXAMPLE,
  type MarkingBreak,
  type MarkingQuote,
  quoteRoute as markingQuoteRoute,
  plateFrom,
  priceLaserMarkingExample,
} from "./laser-marking-example";
import { acceptableUsePage, refundsPage, termsPage } from "./legal";
import {
  type MarkupBreak,
  marginFromMarkup,
  markupFromMargin,
  pct1,
  priceAllPolicies,
  RATE_COST_CENTS,
  RATE_MARGIN,
  TABLE_MARGINS,
  TABLE_MARKUPS,
} from "./markup-example";
import {
  LB_PER_IN3_PER_G_PER_CM3,
  EXAMPLE as MATERIAL_EXAMPLE,
  METHODS,
  materialCostExample,
  markupCents as materialMarkupCents,
} from "./material-cost-example";
import {
  BARE_SPACER,
  type MinimumBreak,
  minimumFloor,
  minimumReach,
  OFFICE_RATE_CENTS,
  ORDER_TASKS,
  priceWithMinimums,
  SPACER,
} from "./minimum-charge-example";
import { MODULES } from "./module-data";
import {
  MRP_EXAMPLE_USERS,
  MRP_PLANS,
  MRP_READ,
  MRP_ROWS,
  MRP_SOURCES,
  mrpMonthly,
} from "./mrpeasy-alternative";
import { EXAMPLE as OUTSIDE_EXAMPLE, priceOutsideExample } from "./outside-processing-example";
import { PP_READ, PP_ROWS, PP_SOURCES } from "./paperless-alternative";
import {
  largestQuantityInLoads,
  EXAMPLE as PASS_EXAMPLE,
  type PassBreak,
  type PassLoadCheck,
  type PassVariantResult,
  pricePassivationExample,
  STAINLESS_LB_PER_IN3,
} from "./passivation-example";
import {
  dxfMeasures as dxfPlasmaMeasures,
  dxfSuggestionMinutes as dxfPlasmaSuggestionMinutes,
  EXAMPLE as PLASMA_EXAMPLE,
  type PlasmaProfile,
  type PlasmaProfileTime,
  priceDrilledVariant,
  pricePlasmaExample,
} from "./plasma-example";
import {
  preBendPaysFrom,
  pricePlateRollingExample,
  EXAMPLE as ROLL_EXAMPLE,
  type RollBreak,
  type RollQuote,
  quoteRoute as rollQuoteRoute,
} from "./plate-rolling-example";
import {
  FARADAY,
  EXAMPLE as PLATE_EXAMPLE,
  STEEL_LB_PER_IN3 as PLATE_STEEL_LB_PER_IN3,
  type PlateBreak,
  type PlateLoadCheck,
  type PlateVariantResult,
  pricePlatingExample,
  ZINC,
} from "./plating-example";
import {
  COVERAGE_FT2_PER_LB_AT_1_MIL,
  EXAMPLE as POWDER_EXAMPLE,
  type PowderBreak,
  type PowderColourResult,
  pricePowderCoatingExample,
} from "./powder-coating-example";
import { PS_READ, PS_ROWS, PS_SOURCES } from "./proshop-alternative";
import { BREAK_QUANTITIES, EXAMPLE as BREAKS_EXAMPLE, quantityBreaks } from "./quantity-breaks";
import { priceExample, EXAMPLE as QUOTE_EXAMPLE, startsFor, usdCents } from "./quote-example";
import { CSV_COLUMNS, CSV_FILE, exampleQuote, TERMS_CHECKLIST } from "./quote-template";
import { QP_INTEGRATIONS, QP_PRICE, QP_READ, QP_ROWS, QP_SOURCES } from "./quotedpart-alternative";
import { RFQ_CHECKS, RFQ_CSV_COLUMNS, RFQ_CSV_FILE, RFQ_SECTIONS } from "./rfq-checklist";
import {
  dxfMeasures as dxfRouterMeasures,
  dxfSuggestionMinutes as dxfRouterSuggestionMinutes,
  priceRouterExample,
  EXAMPLE as ROUTER_EXAMPLE,
} from "./router-example";
import { compareRush, type LineBreak, RUSH, rushLine } from "./rush-example";
import {
  flatCoversUpTo,
  priceSawCuttingExample,
  EXAMPLE as SAW_EXAMPLE,
  type SawBreak as SawBreakRow,
} from "./saw-cutting-example";
import { flatBlank, priceSheetExample, EXAMPLE as SHEET_EXAMPLE } from "./sheet-metal-example";
import {
  EMPLOYER_FICA,
  EXAMPLE,
  shopRate,
  US_COMMERCIAL_POWER_CENTS,
  UTILISATION_HOURS,
  usd,
} from "./shop-rate";
import {
  P20_LB_PER_IN3,
  priceSinkerEdmExample,
  EXAMPLE as SINKER_EXAMPLE,
  attendedRateVariant as sinkerAttendedVariant,
} from "./sinker-edm-example";
import {
  EXAMPLE as EDM_HOLE_EXAMPLE,
  type EdmBreak,
  type EdmQuote,
  quoteRoute as edmHoleQuoteRoute,
  priceSmallHoleEdmExample,
  sendingOutPaysFrom,
} from "./small-hole-edm-example";
import {
  type BlockBreak,
  priceStainlessExample,
  EXAMPLE as SS_EXAMPLE,
  material as ssMaterial,
  totalRatios as ssTotalRatios,
} from "./stainless-example";
import {
  priceStampingExample,
  EXAMPLE as STAMP_EXAMPLE,
  type LayoutResult as StampLayoutResult,
} from "./stamping-example";
import {
  priceSwissExample,
  EXAMPLE as SWISS_EXAMPLE,
  type SwissBreak,
  crossoverQuantity as swissCrossover,
  type TimedSwissCut,
} from "./swiss-example";
import {
  priceTappingExample,
  EXAMPLE as TAP_EXAMPLE,
  type TapBreak,
  type TapQuote,
  tapPaysFrom,
  threadMillPaysFromMinutes,
} from "./tapping-example";
import {
  priceThreadRollingExample,
  priceThreadRoute,
  rollingFrom,
  EXAMPLE as THREAD_EXAMPLE,
  type ThreadBreak,
} from "./thread-rolling-example";
import {
  type MaterialResult,
  type MillBreak,
  type MillQuote,
  priceTitaniumExample,
  EXAMPLE as TI_EXAMPLE,
  type MaterialRoute as TitaniumMaterial,
  flatMultiplierTotalCents as tiFlatMultiplierTotalCents,
} from "./titanium-example";
import {
  ISO2768_EDGE_RANGES,
  ISO2768_EDGE_ROWS,
  ISO2768_RANGES,
  ISO2768_ROWS,
  IT_ROWS,
  IT_SIZE_LIMITS_MM,
  inchZone,
  BANDS as TOLERANCE_BANDS,
  CALLOUTS as TOLERANCE_CALLOUTS,
} from "./tolerance-example";
import {
  FORECAST,
  TOOLING,
  TOOLING_MACHINES,
  toolingQuote,
  recovery as toolingRecovery,
} from "./tooling-example";
import { EXAMPLE as BEND_EXAMPLE, priceTubeBendingExample } from "./tube-bending-example";
import { priceTurningExample, EXAMPLE as TURN_EXAMPLE, type TurnBreak } from "./turning-example";
import {
  AL6061_LB_PER_IN3,
  allFineVariant,
  dxfMeasures,
  dxfSuggestionMinutes,
  EXAMPLE as JET_EXAMPLE,
  type JetProfile,
  type JetProfileTime,
  priceWaterjetExample,
} from "./waterjet-example";
import { priceWeldingExample, STEEL_LB_PER_IN3, EXAMPLE as WELD_EXAMPLE } from "./welding-example";
import {
  attendedRateVariant,
  D2_LB_PER_IN3,
  EXAMPLE as EDM_EXAMPLE,
  priceWireEdmExample,
  upToHundredth,
} from "./wire-edm-example";

export interface RenderContext {
  /** "" or a path like "/jobshop": prefixed to every internal link. */
  basePath: string;
  /** What the hosted app does today (LAUNCH in ./config). */
  launch: Launch;
  /** The route being rendered ("/pricing"), so its Start free links say which page sent the visit. */
  page?: string;
}

export const href = (ctx: RenderContext, path: string): string =>
  `${ctx.basePath}${path === "/" ? "/" : path}`;

const check = html`<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/**
 * The app's sign-up address, tagged `from=jobshop-site/<page>` so the app can count which page of
 * this site sent each new account (apps/jobshop-quote/src/shared/signup-source.ts). The home page is
 * `jobshop-site/home`; outside a page render the link carries no tag.
 */
export function signUpLink(ctx: RenderContext): string {
  const url = appLink(ctx.launch, "/sign-up");
  if (!ctx.page) return url;
  const page = ctx.page === "/" ? "home" : ctx.page.replace(/^\/+|\/+$/g, "").toLowerCase();
  return `${url}?from=${encodeURIComponent(`jobshop-site/${page}`)}`;
}

/** The one call to action: sign up in the app once the site is open, else the early-access list. */
export function primaryCta(ctx: RenderContext, cls = "btn btn-primary"): Html {
  return ctx.launch.open
    ? html`<a class="${cls}" href="${signUpLink(ctx)}">Start free</a>`
    : html`<a class="${cls}" href="${href(ctx, "/early-access")}">Request early access</a>`;
}

/** The first sentence of AI_OFF, where the page around it already says what the rule reader does. */
export const AI_OFF_SHORT =
  "Reading RFQ emails and PDF drawings with AI is built but not switched on in the hosted app yet.";
/** Said wherever the site describes AI reading, while the hosted app has it switched off. */
export const AI_OFF = `${AI_OFF_SHORT} Until it is, the app reads them by fixed rules: labelled lines (Part number or DWG NO, Rev, Description, Qty, Material, Finish, Tolerances, Due) and parts tables with a header row, each value shown with the line it came from. You check those and enter the rest yourself.`;
const INBOUND_OFF =
  "RFQs by email to a shop address are not switched on in the hosted app yet: upload the files instead.";

/** Free-plan line under a call to action. */
function freePlanLine(ctx: RenderContext): string {
  const from = formatUsd(Math.min(...PLANS.map((p) => p.monthlyPrice)));
  if (!ctx.launch.open)
    return `In development. Early access is free; proposed plans from ${from} a month.`;
  return `Free Early access plan: up to ${EARLY_ACCESS_PLAN.rfqsPerMonth} RFQs a month, no card. Paid plans from ${from} a month${ctx.launch.paidPlans ? "" : ", not on sale yet"}.`;
}

export function ctaBand(ctx: RenderContext, heading: string, body: string): Html {
  return html`<section class="band band-cta" aria-labelledby="cta-heading">
  <div class="container narrow">
    <h2 id="cta-heading">${heading}</h2>
    <p>${body}</p>
    <p class="actions">${primaryCta(ctx)}</p>
  </div>
</section>`;
}

/**
 * Screenshots of the app itself (public/shots/), captured by `pnpm stills` in apps/jobshop-quote
 * (test/stills/capture.stills.ts) from the real app running offline. The shop, customer and part are
 * made up, and the quote's figures are asserted there against a hand check before the shot is taken.
 * Only what the hosted app does today is shown: the part is entered by hand, not read by AI.
 */
export const SHOTS = {
  quoteLine: {
    file: "quote-line-desktop.webp",
    width: 1280,
    height: 860,
    alt: "Job Shop Quote on a laptop: a draft quote line for part BRK-1001 Rev B, a motor mount bracket in 6061-T6 aluminum plate, from a 4 by 3 by 0.5 inch blank with one operation, Op 10 mill on a Haas VF-2, 60 minutes setup and 12 minutes a part, and black anodize. The price table beside it shows quantities 10, 50 and 100 at $56.35, $33.05 and $31.87 a part ($563.50, $1,652.50 and $3,187.00), with the material, setup, run and finish cost of each, and a breakdown saying which rate each figure came from.",
  },
  quoteLineTurned: {
    file: "quote-line-turned-desktop.webp",
    width: 1280,
    height: 860,
    alt: "Job Shop Quote on a laptop: a quote line for a turned part, VS-75, a valve stem in 303 stainless bar bought by the foot, from a round blank 0.75 inch across and 2.25 inches long with one operation, Op 10 turn on an Okuma LB3000 lathe, 45 minutes setup and 4 minutes a part. The price table beside it shows quantities 50, 200 and 500 at $13.46, $11.98 and $11.41 a part ($673.00, $2,396.00 and $5,705.00), with the material, setup and run cost of each, and a breakdown saying which rate each figure came from, including 2.375 inches of bar a part at $9.50 a foot in 144 inch bars: 59 parts per bar, whole bars charged.",
  },
  quotePhone: {
    file: "quote-phone.webp",
    width: 390,
    height: 327,
    alt: "The same quote line on a phone: the price table for quantities 10, 50 and 100 (material, setup, run, finish and extras; swipe for unit price and total), and the breakdown: 0.585 lb of 6061-T6 a part at $4.50/lb plus 10% scrap, 60 minutes setup and 12 minutes a part at $95.00 an hour, anodize at $3.00 a part with a $150.00 lot minimum, and markups of 25% on labor, 20% on material and 15% on outside services.",
  },
  rateCard: {
    file: "rate-card-desktop.webp",
    width: 1280,
    height: 860,
    alt: "The rate card in Job Shop Quote: two machines (a Haas VF-2 mill at $95.00 an hour and an Okuma LB3000 lathe at $105.00 an hour) and two materials (303 stainless bar at $9.50 a foot in 144 inch bars, and 6061-T6 aluminum plate at $4.50/lb with its density and 10% scrap, each with a minimum charge and the date the price was set), with the forms for adding more.",
  },
  customerPdf: {
    file: "customer-pdf.webp",
    width: 1275,
    height: 750,
    alt: "The top of the quote PDF the customer receives, on the shop's letterhead: a made-up logo (a hexagon and the words Example Precision), the shop's name, address, phone and email, and QUOTE with quote number Q-1001, the date and a valid-until date a month later; prepared for Example Robotics LLC, Dana Example, with a lead time of 3-4 weeks ARO; part BRK-1001 Rev B, motor mount bracket, at 10, 50 and 100 pieces for $56.35, $33.05 and $31.87 each ($563.50, $1,652.50 and $3,187.00); and the shop's terms, Net 30, FOB our dock. No costs, rates or markup appear.",
  },
  customerPage: {
    file: "customer-quote-phone.webp",
    width: 390,
    height: 916,
    alt: "The customer's page for the same quote on a phone, opened from a link with no account: the shop's name and contact lines, the quote number, dates and lead time, a link to the PDF as sent, and an Accept this quote form where the buyer picks 10, 50 or 100 of BRK-1001 at the quoted prices or not ordering the part, sees the total, types their name, email, PO number and a note, and accepts the quote or declines it.",
  },
  quoteLog: {
    file: "quote-log-desktop.webp",
    width: 1280,
    height: 860,
    alt: "The quote log in Job Shop Quote for a made-up shop: totals for open quotes (1), win rate (50%, 1 won of 2 decided), won ($664.75) and quoted ($2,124.85); a follow-up card with one follow-up coming up in the next 7 days and the days-after-sending setting; and four quotes, Q-1004 draft for Example Robotics LLC ($524.72), Q-1003 lost on lead time to Demo Aero Components ($896.60), Q-1002 won from Sample Fluidics Inc. ($664.75) and Q-1001 sent to Example Robotics LLC ($563.50).",
  },
  winLoss: {
    file: "win-loss-desktop.webp",
    width: 1280,
    height: 860,
    alt: "The Win/loss page in Job Shop Quote for a made-up shop over the last 12 months: win rate 67% (2 won of 3 decided), $1,228.25 won, 22.8% markup on cost on the won quotes and 41.2% on the lost one; then win rate and won value by estimator, by customer (Example Robotics LLC and Sample Fluidics Inc. one won each, Demo Aero Components one lost), by markup band (both wins at 15% to 25%, the loss at 35% to 50%) and by material, each row marked few because it rests on under five decided quotes.",
  },
  shopLoad: {
    file: "shop-load-desktop.webp",
    width: 1280,
    height: 860,
    alt: "The Shop load page in Job Shop Quote for a made-up shop: a note that open jobs are won quotes not yet shipped, placed on the machines by due date at each machine's hours a day, an estimate rather than a schedule; a Machines table with a Haas VF-2 at 16 hours a day holding 26.8 hours of open work across 2 jobs and booked 1.7 working days ahead, and an Okuma LB3000 lathe at 8 hours a day holding 14.1 hours across 1 job and booked 1.8 working days ahead; and the three open jobs, Q-1002 and Q-1005 for Sample Fluidics Inc. and Q-1001 for Example Robotics LLC, each with its due date, the day its machine work is done and its hours.",
  },
} as const;

type Shot = (typeof SHOTS)[keyof typeof SHOTS];

/** Stills this wide or narrower are phone screenshots. */
export const PHONE_SHOT_MAX_WIDTH = 430;

function shotImg(ctx: RenderContext, s: Shot): Html {
  return html`<img src="${href(ctx, `/shots/${s.file}`)}" width="${s.width}" height="${s.height}" loading="lazy" decoding="async" alt="${s.alt}">`;
}

/**
 * A still that opens at full size, with a caption. A desktop still runs full width; a phone still
 * (390 px wide) is held to phone size and centred, not blown up to the column's width.
 */
export function shotFigure(ctx: RenderContext, s: Shot, caption: string): Html {
  const cls = s.width <= PHONE_SHOT_MAX_WIDTH ? "shot shot-phone shot-solo" : "shot";
  return html`<figure class="${cls}">
  <a class="shot-link" href="${href(ctx, `/shots/${s.file}`)}">${shotImg(ctx, s)}</a>
  <figcaption>${caption}</figcaption>
</figure>`;
}

/**
 * The home band's "After it's sent" strip: what the app does with a quote once it has gone out, one
 * thumbnail each (the full still opens on click) and the module page that explains it. Three desktop
 * stills side by side at 1280 px take a third of the height one full-width still did.
 */
export const AFTER_SENT = [
  {
    shot: "quoteLog",
    module: "follow-up",
    title: "The quote log.",
    caption:
      "Every quote with its status and value, and the sent quotes due for a follow-up, so an open quote doesn't go quiet.",
  },
  {
    shot: "winLoss",
    module: "win-loss",
    title: "Win/loss.",
    caption:
      "Your win rate and won value by customer, estimator, material and markup, and why you lost.",
  },
  {
    shot: "shopLoad",
    module: "shop-load",
    title: "Shop load.",
    caption:
      "Won jobs placed on your machines by due date, so the next lead time you quote is behind the backlog.",
  },
] as const satisfies readonly {
  shot: keyof typeof SHOTS;
  module: string;
  title: string;
  caption: string;
}[];

function appShots(ctx: RenderContext): Html {
  return html`<section class="band band-muted" id="in-the-app" aria-labelledby="shots-heading">
  <div class="container">
    <h2 id="shots-heading" class="center">What a quote looks like in the app</h2>
    <p class="center shots-lead">Screenshots of ${SITE_NAME} itself. The shop, customer and part are made up; the prices are what the app worked out from the rate card typed in for them.</p>
    <div class="shots">
      <figure class="shot shot-wide">
        <a class="shot-link" href="${href(ctx, `/shots/${SHOTS.quoteLine.file}`)}">${shotImg(ctx, SHOTS.quoteLine)}</a>
        <figcaption>One quote line: the blank, the operation and the finish on the left, every quantity break priced on the right, and under the table which rate each figure came from.</figcaption>
      </figure>
      <figure class="shot shot-phone">
        ${shotImg(ctx, SHOTS.quotePhone)}
        <figcaption>The same line on a phone.</figcaption>
      </figure>
    </div>
    <h3 class="center shots-sub">What your customer gets</h3>
    <div class="shots">
      <figure class="shot shot-wide">
        <a class="shot-link" href="${href(ctx, `/shots/${SHOTS.customerPdf.file}`)}">${shotImg(ctx, SHOTS.customerPdf)}</a>
        <figcaption>The quote PDF on your letterhead: your logo and contact lines, prices for each quantity break, the dates, the lead time and your terms. The costs, rates and markup behind them stay in the app.</figcaption>
      </figure>
      <figure class="shot shot-phone">
        ${shotImg(ctx, SHOTS.customerPage)}
        <figcaption>The link you can send with it: the customer picks a quantity, adds a PO number and accepts, or declines, with no account.</figcaption>
      </figure>
    </div>
    <h3 class="center shots-sub">After it's sent</h3>
    <div class="shot-strip">
      ${AFTER_SENT.map((a) => {
        const m = MODULES.find((x) => x.id === a.module);
        if (!m) throw new Error(`AFTER_SENT names module ${a.module}, which module-data.ts lacks`);
        return html`<figure class="shot">
        <a class="shot-link" href="${href(ctx, `/shots/${SHOTS[a.shot].file}`)}">${shotImg(ctx, SHOTS[a.shot])}</a>
        <figcaption><strong>${a.title}</strong> ${a.caption} <a class="link" href="${href(ctx, m.path)}">${m.label} →</a></figcaption>
      </figure>`;
      })}
    </div>
    <p class="center"><a class="link" href="${href(ctx, "/how-it-works")}">How the price is built, step by step →</a></p>
  </div>
</section>`;
}

/** Illustration only: clearly labelled sample data, not a real customer, quote or result. */
function quoteMock(aiReading: boolean): Html {
  // With AI reading off, the sample shows what the app does today: rates and CAD measurements,
  // with an estimator check, not values read from an emailed drawing.
  const lines = aiReading
    ? [
        {
          part: "Mounting bracket",
          detail: "6061-T6 aluminum · qty 50",
          source: "Drawing p.1",
          price: "Priced from your rates",
        },
        {
          part: "Spacer, Ø0.750 bore",
          detail: "303 stainless · qty 200",
          source: "Drawing p.2",
          price: "Priced from your rates",
        },
        {
          part: "Bore tolerance on spacer",
          detail: "Note unreadable in the scan",
          source: "Flagged",
          price: "Needs estimator",
          flag: true,
        },
      ]
    : [
        {
          part: "Mounting bracket",
          detail: "6061-T6 aluminum · qty 50",
          source: "STEP: blank, 6 holes",
          price: "Priced from your rates",
        },
        {
          part: "Side panel",
          detail: "14 ga CRS · qty 120",
          source: "DXF: cut length, 2 bends",
          price: "Priced from your rates",
        },
        {
          part: "Setup on the 5-axis",
          detail: "No setup time on your rate card",
          source: "Check",
          price: "Needs estimator",
          flag: true,
        },
      ];
  return html`<figure class="mock" aria-label="Illustration of a draft quote, with sample data">
  <div class="mock-head">
    <span class="mock-title">${aiReading ? "Draft quote · RFQ from email" : "Draft quote · 2 parts"}</span>
    <span class="pill pill-warn">Waiting for your review</span>
  </div>
  <ul class="mock-lines">
    ${lines.map(
      (l) => html`<li class="${l.flag ? "mock-line flagged" : "mock-line"}">
      <div><strong>${l.part}</strong><span>${l.detail}</span></div>
      <div class="mock-meta"><span class="${l.flag ? "tag tag-warn" : "tag"}">${l.source}</span><span>${l.price}</span></div>
    </li>`,
    )}
  </ul>
  <figcaption>Illustration with sample data, not a real quote.</figcaption>
</figure>`;
}

export function homePage(ctx: RenderContext): Html {
  const { open, aiReading } = ctx.launch;
  const promises = aiReading
    ? [
        "Prices come from your rate table, not from the AI",
        "Every line shows where it came from: a drawing page or one of your rates",
        "Anything it can't read is flagged for your estimator, never guessed",
      ]
    : [
        "Prices come from your rate table, never from a guess",
        "Every line shows which of your rates it used",
        "Quantity breaks, minimums and markups applied the same way every time",
      ];
  const lead = aiReading
    ? html`Forward an RFQ email or drop in a PDF drawing. ${SITE_NAME} reads the parts, quantities,
      materials and tolerances, prices them with your machine rates, setup charges and markups, and hands
      your estimator a draft quote to check. Nothing goes to a customer until you send it.`
    : html`Set your machine rates, setup charges, material prices and markups once. Add an RFQ's parts,
      attach its STEP or DXF files, and ${SITE_NAME} prices every line from your rates, measures what the
      CAD files can tell it, and builds the quote PDF for your estimator to check and send. Nothing goes
      to a customer until you send it.`;
  const ai = (text: string): string =>
    aiReading ? text : `${text} (AI reading: not switched on yet)`;
  return html`<section class="hero" aria-labelledby="hero-heading">
  <div class="container hero-grid">
    <div>
      <p class="eyebrow"><span class="dot" aria-hidden="true"></span>For CNC and fabrication job shops · ${open ? "Free to start" : "In development"}</p>
      <h1 id="hero-heading">Work through the RFQ backlog without hiring another estimator.</h1>
      <p class="lead">${lead}</p>
      <ul class="checks">${promises.map((p) => html`<li>${check}<span>${p}</span></li>`)}</ul>
      <p class="actions">
        ${primaryCta(ctx)}
        <a class="btn btn-secondary" href="${href(ctx, "/how-it-works")}">See how it works</a>
      </p>
      <p class="fineprint">${freePlanLine(ctx)}</p>
    </div>
    ${quoteMock(aiReading)}
  </div>
</section>

${appShots(ctx)}

<section class="band" aria-labelledby="backlog-heading">
  <div class="container narrow">
    <h2 id="backlog-heading">The quoting pile is the bottleneck nobody hired for</h2>
    <p>In a job shop, quoting usually lands on the owner or one estimator. Every RFQ means opening the
    email, reading each drawing, working out stock, setups and cycle times, looking up material and outside
    processing, and applying your rates. That work happens between running the floor and answering the
    phone, and while RFQs wait, the customers who sent them wait too.</p>
    <p>${
      open
        ? `${SITE_NAME} does the arithmetic and the paperwork${aiReading ? " and the reading" : ""}, so your estimator's time goes on the judgment calls: the tricky features, the quantity breaks, and whether you want the job.`
        : `${SITE_NAME} is being built to do the reading and the arithmetic, so your estimator's time goes on the judgment calls: the tricky features, the quantity breaks, and whether you want the job.`
    }</p>
  </div>
</section>

<section class="band band-muted" aria-labelledby="split-heading">
  <div class="container">
    <h2 id="split-heading" class="center">What it does, and what stays yours</h2>
    <div class="cols-2">
      <div class="card">
        <h3>${SITE_NAME} does the legwork</h3>
        <ul class="checks">
          <li>${check}<span>${ai("Reads RFQ emails and PDF drawings: parts, quantities, material, finish, tolerances and notes")}</span></li>
          <li>${check}<span>${ai("Checks what it read a second time against the drawing and flags anything it can't confirm")}</span></li>
          <li>${check}<span>Measures STEP, IGES, STL and DXF files: blank size, holes, cut length, pierces and bends, for roughing, drilling, cutting and bending times you can correct</span></li>
          <li>${check}<span>Applies your rates, minimums and markups with plain arithmetic: same inputs, same price</span></li>
          <li>${check}<span>Lists the sent quotes due for a follow-up each morning and keeps a log of every call, so no quote goes quiet</span></li>
          <li>${check}<span>Dates every material price, warns when one is past your limit, and lists the open quotes priced before your supplier's price moved</span></li>
          <li>${check}<span>Puts your won jobs on your machines by due date, shows which ones run past their date, and gives each new quote a lead time from your real backlog</span></li>
          <li>${check}<span>Imports your supplier's price sheet showing each price change and the open quotes it touches before you save, and keeps the supplier and date in each price's history</span></li>
        </ul>
      </div>
      <div class="card">
        <h3>Your shop keeps control</h3>
        <ul class="checks">
          <li>${check}<span>Your rate table sets every price; corrections your estimator makes become shop rules</span></li>
          <li>${check}<span>Your estimator reviews every line and decides what gets quoted</span></li>
          <li>${check}<span>Quotes are never sent automatically</span></li>
          <li>${check}<span>Your drawings and rates are never used to train AI models</span></li>
        </ul>
      </div>
    </div>
  </div>
</section>

<section class="band" aria-labelledby="steps-heading">
  <div class="container">
    <h2 id="steps-heading" class="center">From RFQ to quote</h2>
    <ol class="steps">
      <li><h3>Set your rates once</h3><p>Machines and hourly rates, setup charges, material, outside processing, minimums.</p></li>
      ${
        aiReading
          ? html`<li><h3>Send in the RFQ</h3><p>Forward the email or upload the PDF drawings.</p></li>
      <li><h3>Read and double-checked</h3><p>Every value is checked against the drawing; gaps are flagged.</p></li>`
          : html`<li><h3>Add the RFQ</h3><p>Enter the parts and quantities; attach the drawings and any STEP or DXF files.</p></li>
      <li><h3>Priced by your rules</h3><p>Setups, cycle times you can correct, material and outside processing, all from your rates.</p></li>`
      }
      <li><h3>Review and send</h3><p>Your estimator fixes what needs fixing and sends the quote themselves.</p></li>
    </ol>
    <p class="center"><a class="link" href="${href(ctx, "/how-it-works")}">The full walkthrough →</a></p>
  </div>
</section>

<section class="band band-muted" aria-labelledby="status-heading">
  <div class="container narrow">
    <h2 id="status-heading">Where it stands</h2>
    ${
      open
        ? html`<p>${SITE_NAME} is open: any shop can sign up and use it on the free Early access plan. It is
    new. There are no customers yet and no results to quote, so you won't find testimonials or
    time-saved figures here. The first shops on it tell us where it gets things wrong, and that decides
    what gets built next.</p>
    <p>Working today: the rate card (imported from your spreadsheet or entered by hand), parts and
    routings, STEP and DXF measurements, quantity breaks, quote PDFs and quote email, customer links to
    accept or decline, follow-up and expiry reminders, job travelers, and the won/lost log.</p>
    <p>Not switched on yet: ${[
      aiReading ? "" : "reading RFQ emails and drawings with AI",
      ctx.launch.inboundEmail ? "" : "RFQs forwarded by email",
      ctx.launch.paidPlans ? "" : "the paid plans",
      "the QuickBooks Online connection",
    ]
      .filter(Boolean)
      .join(", ")}. Each is built; the hosted app turns it on when it is ready to run safely.</p>`
        : html`<p>${SITE_NAME} is in development. There are no customers yet and no results to quote, so you won't
    find testimonials or time-saved figures here. Early-access shops try it on their own RFQs for free
    and tell us where it gets things wrong, and that decides what gets built first.</p>`
    }
    <p>Shops that handle defense work: read <a class="link" href="${href(ctx, "/for-cmmc-shops")}">what early access means for CUI and export-controlled drawings</a> first.</p>
  </div>
</section>

${ctaBand(
  ctx,
  "Try it on your own RFQs",
  open
    ? `Sign up and set up your rate card. The Early access plan is free, up to ${EARLY_ACCESS_PLAN.rfqsPerMonth} RFQs a month, no card.`
    : `Tell us what you quote and how many RFQs you see. Early access is free, up to ${EARLY_ACCESS_PLAN.rfqsPerMonth} RFQs a month.`,
)}`;
}

export function howItWorksPage(ctx: RenderContext): Html {
  const { open, aiReading, inboundEmail } = ctx.launch;
  const steps: { title: string; body: Html }[] = [
    {
      title: "Set up your rates once",
      body: html`<p>You enter how your shop prices work: each machine or work center and its hourly rate,
      setup charges, material costs or markups, outside processes such as anodizing, plating or heat treat
      with what your vendors charge, minimum order values, quantity breaks and how you round. This rate
      table is the only place prices come from. Not sure what an hour on a machine costs you?
      <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">Work out a machine's hourly rate</a>.</p>
      ${shotFigure(ctx, SHOTS.rateCard, "The rate card: each machine's hourly rate, each material's price, density, scrap and minimum, and the date every price was set. Made-up shop.")}`,
    },
    ...(aiReading
      ? [
          {
            title: "Send in the RFQ",
            body: html`<p>Forward the customer's email to your shop's intake address, or upload the PDF drawings
      directly. It reads email text and PDF drawings, including scans, and CAD files: a STEP solid's size,
      volume and holes, an IGES solid's size and holes, an STL mesh's size and volume, and a DXF flat pattern's cut length, pierces and bend lines. From those it suggests
      the blank, the parts per sheet and, where you have entered the rate, a roughing, drilling, tapping, cutting or bending time, each labelled with
      how it was worked out. Native SolidWorks files are stored but not measured yet.</p>
      ${inboundEmail ? "" : html`<p class="fineprint">${INBOUND_OFF}</p>`}`,
          },
          {
            title: "It reads the drawing, then checks itself",
            body: html`<p>For each part it pulls out material, stock size, features, tolerances, finish, quantity
      and due date. A second, separate pass checks every extracted value against the drawing. A value it
      can't confirm, like a smudged tolerance or a missing material callout, is flagged for your estimator
      with the page it came from. It is never filled in with a guess.</p>`,
          },
        ]
      : [
          {
            title: "Add the RFQ and its files",
            body: html`<p>Paste the customer's email and upload the PDF drawings and any CAD files, or enter
      the parts by hand. The CAD files are measured today: a STEP solid's size,
      volume and holes, an IGES solid's size and holes, an STL mesh's size and volume, and a DXF flat pattern's cut length, pierces and bend lines. From those it suggests
      the blank, the parts per sheet and, where you have entered the rate, a roughing, drilling, tapping, cutting or bending time, each labelled with
      how it was worked out. A model that arrives after the parts were typed in can be uploaded on
      the RFQ page: a file named with a part number is linked to that part, and any part can pick its
      file by hand. Native SolidWorks files are stored but not measured yet.</p>
      ${inboundEmail ? "" : html`<p class="fineprint">${INBOUND_OFF}</p>`}`,
          },
          {
            title: "It fills in what the RFQ states, and shows where",
            body: html`<p>It reads labelled lines (Part number, Rev, Qty, Material, Finish, Tolerances, Due, a
      title block's DWG NO), parts tables with a header row, and lines like "Please quote 25 pcs of
      BRK-1001 Rev B". Each value it takes is shown next to the line it came from, and is kept only if that
      line is really in the RFQ. It stays unconfirmed until your estimator confirms the part. A value it
      can't find is left blank for your estimator, and a price that needs it shows a blocking issue
      instead of a guess.</p>
      <p class="fineprint">${AI_OFF_SHORT} When it is, a second, separate pass checks every value
      against the drawing as well.</p>`,
          },
        ]),
    {
      title: "Priced by your rules",
      body: html`<p>Setup and cycle-time estimates are the hard part of quoting, so ${SITE_NAME} proposes them
      with its reasoning written out (operations, tools, approximate times) for your estimator to accept
      or correct. The dollar figures are then plain arithmetic on your rate table: the same inputs always
      give the same price, and every line shows which rate it used. Corrections your estimator makes are
      saved as rules for your shop, so the next similar part starts closer.</p>
      ${shotFigure(ctx, SHOTS.quoteLine, "A priced line: one operation and a finish on a made-up bracket, every quantity break worked out, and the rate behind each figure listed under the table.")}`,
    },
    {
      title: "Your estimator reviews and sends",
      body: html`<p>The draft quote lists every part, its price build-up and anything flagged. Your
      estimator edits what needs editing and approves it. You then download it as a PDF on your letterhead
      or have ${SITE_NAME} email it from your estimator's send button. It never sends a quote on its own.
      With it can go a link where the customer picks a quantity and accepts, with a PO number, or
      declines; the answer shows on the quote, which is marked won or lost.</p>
      ${shotFigure(ctx, SHOTS.customerPdf, "What the customer receives, on your letterhead: your logo and contact lines, prices for every quantity break, the dates, lead time and terms, and none of the costs, rates or markup behind them. Made-up shop, logo and customer.")}`,
    },
  ];
  const wont = [
    "Make up a dimension, tolerance, material or quantity that isn't on the drawing or in the email",
    "Price anything with a rate you didn't set",
    "Send anything to your customers",
    "Use your drawings, rates or quotes to train AI models",
    "Share one shop's rates or drawings with another shop",
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>How it works</p>
    <h1>From an RFQ in your inbox to a quote your estimator trusts</h1>
    <p class="lead">${
      open
        ? `This is how ${SITE_NAME} works. It is new, and the first shops on it shape what it does next, so details may change; this page will change with them.${aiReading ? "" : ""}`
        : "This is the product we're building. Early-access shops use it on real RFQs and shape what it does first, so details may change; this page will change with them."
    }</p>
  </div>
</section>
<section class="band">
  <div class="container narrow">
    <ol class="walkthrough">
      ${steps.map((s, i) => html`<li><h2><span class="num">${i + 1}</span>${s.title}</h2>${s.body}</li>`)}
    </ol>
  </div>
</section>
<section class="band" aria-labelledby="parts-heading">
  <div class="container narrow">
    <h2 id="parts-heading">Each part of the app</h2>
    <ul>${MODULES.map((m) => html`<li><a class="link" href="${href(ctx, m.path)}">${m.label}</a>: ${m.description}</li>`)}</ul>
  </div>
</section>
<section class="band band-muted" aria-labelledby="wont-heading">
  <div class="container narrow">
    <h2 id="wont-heading">What it will not do</h2>
    <ul class="checks">${wont.map((w) => html`<li>${check}<span>${w}</span></li>`)}</ul>
    <p>Defense work: see <a class="link" href="${href(ctx, "/for-cmmc-shops")}">CUI and export-controlled drawings</a> before sending any.</p>
  </div>
</section>
${
  open
    ? ctaBand(
        ctx,
        "Set up your rate card and quote a real RFQ",
        "Free to start, no card. Tell us what it gets wrong and that is what gets fixed first.",
      )
    : ctaBand(
        ctx,
        "Help decide what it reads first",
        "Tell us the RFQs you get and the way you quote today. Early-access shops set the order of the work.",
      )
}`;
}

export function pricingPage(ctx: RenderContext): Html {
  const pct = Math.round(ANNUAL_DISCOUNT * 100);
  const { open, paidPlans } = ctx.launch;
  const head = open
    ? html`<h1>Free to start. Simple when you grow.</h1>
    <p class="lead">Start on the free Early access plan. ${
      paidPlans
        ? "Move to a paid plan from the billing page in the app when you need more RFQs or people."
        : "The paid plans below are what we will charge; they are not on sale yet, and nobody is moved onto one without choosing it."
    }</p>`
    : html`<h1>Free while it's in development. Simple once it isn't.</h1>
    <p class="lead">Nothing is for sale yet. Early access is free. The plans below are what we propose to
    charge when ${SITE_NAME} is ready, so you can judge whether it would be worth it to your shop.</p>`;
  const notOnSale = !paidPlans;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Pricing</p>
    ${head}
  </div>
</section>
<section class="band">
  <div class="container">
    <div class="plans">
      <article class="plan plan-featured" aria-labelledby="plan-early">
        <p class="pill">Open now</p>
        <h2 id="plan-early">${EARLY_ACCESS_PLAN.name}</h2>
        <p class="price"><span>$0</span> ${open ? "no card" : "while in development"}</p>
        <ul class="checks">
          <li>${check}<span>Up to ${EARLY_ACCESS_PLAN.rfqsPerMonth} RFQs a month</span></li>
          <li>${check}<span>${EARLY_ACCESS_PLAN.seats} people from your shop</span></li>
          <li>${check}<span>Direct line to the person building it</span></li>
          <li>${check}<span>No card, no commitment; leave any time</span></li>
        </ul>
        <p>${primaryCta(ctx, "btn btn-primary block")}</p>
      </article>
      ${PLANS.map(
        (p) => html`<article class="plan" aria-labelledby="plan-${p.key}">
        <p class="pill pill-muted">${notOnSale ? (open ? "Coming" : "Proposed") : "Paid"}</p>
        <h2 id="plan-${p.key}">${p.name}</h2>
        <p class="price"><span>${formatUsd(p.monthlyPrice)}</span> a month</p>
        <p class="fineprint">or ${formatUsd(p.annualPrice)} a year (${pct}% off)</p>
        <p>${p.summary}</p>
        <ul class="checks">
          <li>${check}<span>Up to ${p.rfqsPerMonth} RFQs a month</span></li>
          <li>${check}<span>${p.seats} people from your shop</span></li>
          <li>${check}<span>Your rate table, shop rules and quote history</span></li>
        </ul>
        ${notOnSale ? html`<p class="fineprint">Not on sale yet.</p>` : ""}
      </article>`,
      )}
    </div>
  </div>
</section>
<section class="band band-muted" aria-labelledby="why-heading">
  <div class="container narrow">
    <h2 id="why-heading">How these prices were set</h2>
    <p>Each plan is priced from what it costs us to run: the AI reading each drawing and checking
    itself, hosting and storing drawings, payment fees, a refund reserve and support time, for a shop
    that uses its whole allowance. The price is that cost plus a margin of roughly one and a half to two
    and a half times, and RFQ allowances are set so no plan sells below that.</p>
    <h3>Cancelling and refunds</h3>
    <p>Cancel any time; you keep the paid plan to the end of the period you paid for. If a paid plan is
    not right for your shop, you get a full refund within 30 days of your first paid payment
    (<a class="link" href="${href(ctx, "/refunds")}">Refund Policy</a>). Use of the app is governed by its
    <a class="link" href="${href(ctx, "/terms")}">Terms of Service</a>.</p>
    <h3>What counts as an RFQ</h3>
    <p>One customer request, with any number of parts, up to 10 drawing pages. Bigger packages count once
    per 10 pages. Re-reading, editing and re-pricing the same RFQ doesn't count again.</p>
    <h3>${open ? "Shops on the free plan" : "Early-access shops"}</h3>
    <p>${open ? "We'll tell you about any price change before anything is charged" : "We'll tell early-access shops the final prices before anything is charged"}, and nobody is moved
    onto a paid plan without choosing it.</p>
  </div>
</section>
${ctaBand(ctx, "Start free on your own RFQs", open ? "The Early access plan costs nothing and needs no card." : "Early access costs nothing while it's in development.")}`;
}

export function cmmcPage(ctx: RenderContext): Html {
  const { open } = ctx.launch;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>For defense and CMMC-conscious shops</p>
    <h1>Quoting help, without putting controlled drawings at risk</h1>
    <p class="lead">Many machine shops quote for defense primes and their suppliers. If some of your RFQs
    carry Controlled Unclassified Information (CUI) or export-controlled technical data, here is exactly
    where ${SITE_NAME} stands.</p>
  </div>
</section>
<section class="band">
  <div class="container narrow prose">
    <h2>During early access: don't send CUI or ITAR/EAR drawings</h2>
    <p>${SITE_NAME} early access is not set up to hold CUI or export-controlled technical data. Contractors
    that store covered defense information with a cloud service are expected to use one that meets
    security requirements equivalent to the FedRAMP Moderate baseline
    (<a class="link" href="https://www.acquisition.gov/dfars/252.204-7012-safeguarding-covered-defense-information-and-cyber-incident-reporting.">DFARS 252.204-7012</a>),
    and export-controlled drawings have their own rules. We don't claim either, so please use early
    access only for commercial RFQs and drawings with no CUI or export-control markings.</p>
    <p>If one slips into a buyer's packet anyway, ${SITE_NAME} reads every RFQ's text for CUI banners,
    ITAR and EAR notices and distribution statements B to F, keeps a marked RFQ away from the AI reader,
    and offers to remove the marked file or email text. It reads words, so a drawing with no marking can
    still be controlled: the check is a backstop, not a clearance. It also lists the DFARS
    cybersecurity clauses (252.204-7012, -7019, -7020, -7021, -7025) and the CMMC level a buyer names,
    so you know what the job asks of your shop before you price it.</p>
    <p>If you're not sure whether a drawing is controlled, treat it as controlled and leave it out. ${
      open
        ? "Signing up asks for your name, email and shop, never for drawings."
        : "The early-access form asks only about your shop, never for drawings."
    }</p>

    <h2>Why we're building for these shops anyway</h2>
    <p>CMMC requirements started appearing in Department of Defense contracts on 10 November 2025
    (<a class="link" href="https://meritalk.com/articles/dod-begins-rollout-of-cmmc-on-nov-10-heres-what-you-need-to-know/">MeriTalk</a>);
    check the current rollout schedule for what applies to your contracts. The shops that quote defense
    work are often the same small CNC and fabrication shops that ${SITE_NAME} is for, and they need the
    paperwork side handled too.</p>

    <h2>Also from us: a CMMC workspace for small shops</h2>
    <p>Alongside ${SITE_NAME} we make a separate workspace for CMMC Level 1 and Level 2
    self-assessments: the System Security Plan, the plan of action and milestones, and the SPRS score
    across the NIST SP 800-171 controls. It is open on a free Level 1 plan. It does not certify anyone
    (only an authorized assessor can), and your assessment stays yours to make and sign.</p>
    <p><a class="link" href="${CMMC_SITE_URL}">About CMMC Workspace</a></p>
    <p>Want to hear when either is ready for controlled work? ${
      open
        ? html`Email <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.`
        : "Say so in the notes on the early-access form."
    }</p>
  </div>
</section>
${ctaBand(ctx, "Start with your commercial RFQs", open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * Other ways shops quote, for /compare. Every price is quoted with its source and the date it was
 * read, because most vendors here do not publish a price list and third-party listings disagree
 * (portfolio/monetization/bets.md, "re-check a price on the vendor's page before pricing against
 * it"). A row with no source we could read says so rather than guessing a number.
 */
export interface Alternative {
  name: string;
  kind: string;
  price: string;
  /** Where the price was read; omitted when no price was found. */
  source?: { label: string; url: string; read: string };
  fits: string;
}

export const ALTERNATIVES: readonly Alternative[] = [
  {
    name: "A spreadsheet",
    kind: "Your own Excel or Google Sheets workbook",
    price: "Free, or the cost of the office suite you already have",
    fits: "One estimator, a handful of RFQs a week, and a workbook only they need to understand.",
  },
  {
    name: "Paperless Parts",
    kind: "Dedicated quoting software for machine shops and fabricators",
    price: "No public price list; custom pricing, per the listing",
    source: {
      label: "G2 pricing page",
      url: "https://www.g2.com/products/paperless-parts/pricing",
      read: "2026-11-27",
    },
    fits: "Shops with a steady RFQ flow that want a mature, widely used quoting product and will take a sales call to get a price.",
  },
  {
    name: "QuotedPart",
    kind: "Dedicated quoting software, priced per shop",
    price:
      "$399 a month per shop, or $199 kept for as long as you stay if you subscribe by December 31, as listed",
    source: {
      label: "QuotedPart's home page",
      url: "https://quotedpart.com/",
      read: "2026-12-03",
    },
    fits: "Shops that want a flat per-shop price with unlimited users, or a quote sent straight into their ERP.",
  },
  {
    name: "JobBOSS\u00b2",
    kind: "Job-shop ERP with quoting as one module",
    price: "About $3,000 a year, as listed",
    source: {
      label: "SoftwareConnect",
      url: "https://softwareconnect.com/manufacturing-estimating-quoting",
      read: "2026-11-24",
    },
    fits: "Shops that want quoting, scheduling, job tracking and invoicing in one system and are ready for an ERP rollout.",
  },
  {
    name: "ProShop",
    kind: "Shop-floor ERP and quality system with quoting built in",
    price: "$650 to $715 a month, as listed",
    source: {
      label: "G2 pricing page",
      url: "https://www.g2.com/products/proshop/pricing",
      read: "2026-11-24",
    },
    fits: "Shops that also want paperless work orders, quality records and traceability in the same place.",
  },
];

export function comparePage(ctx: RenderContext): Html {
  const { open, aiReading, paidPlans } = ctx.launch;
  const from = formatUsd(Math.min(...PLANS.map((p) => p.monthlyPrice)));
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Compare</p>
    <h1>Machine shop quoting software, compared honestly</h1>
    <p class="lead">Most CNC and fabrication shops quote in one of three ways: a spreadsheet, the quoting
    module of their ERP, or dedicated quoting software. Here is what each
    costs where a price is published, what it is good at, and where ${SITE_NAME} fits, including what it
    does not do.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The options side by side</h2>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Prices as listed by the source named, on the date given. Vendors change
        prices and most quote by shop size, so check with the vendor before you decide.</caption>
        <thead>
          <tr><th scope="col">Option</th><th scope="col">What it is</th><th scope="col">Price</th><th scope="col">Fits when</th></tr>
        </thead>
        <tbody>
          ${ALTERNATIVES.map(
            (a) => html`<tr>
            <th scope="row">${a.name}</th>
            <td>${a.kind}</td>
            <td>${a.price}${
              a.source
                ? html`<br><span class="fineprint">(<a class="link" href="${a.source.url}" rel="nofollow">${a.source.label}</a>, read ${a.source.read})</span>`
                : ""
            }</td>
            <td>${a.fits}</td>
          </tr>`,
          )}
          <tr>
            <th scope="row">${SITE_NAME}</th>
            <td>Quoting only: prices RFQs from your own rate card and builds the quote</td>
            <td>Free for up to ${EARLY_ACCESS_PLAN.rfqsPerMonth} RFQs a month, ${EARLY_ACCESS_PLAN.seats} people, no card. Paid plans from ${from} a month${paidPlans ? "" : ", not on sale yet"}</td>
            <td>Shops that want quoting help without an ERP project, and want to try it on real RFQs before paying anything.</td>
          </tr>
        </tbody>
      </table>
    </div>

    <h2>What ${SITE_NAME} does today</h2>
    <ul>
      <li>Prices each part from the machines, rates, materials, minimums and markups on your rate card.
      The math is plain arithmetic you can check line by line; no model sets a price.</li>
      <li>Measures CAD files: a STEP or IGES solid's blank size and hole locations (for roughing and
      drilling time at your machine's rates), an STL's size and volume, and a DXF flat pattern's cut
      length, pierces and bend lines (for laser, waterjet, plasma and press-brake time, and parts per
      sheet).</li>
      <li>Imports your rate card and your supplier's price list from a spreadsheet.</li>
      <li>Builds the quote PDF, emails it when your estimator sends it, keeps revisions, and logs each
      quote as won or lost so you can see your win rate by estimator, routing, part family and month.</li>
    </ul>

    <h2>What it does not do</h2>
    <ul>
      <li>It is not an ERP: no scheduling, work orders, inventory, shop-floor tracking or quality records.
      If you need those, JobBOSS\u00b2 or ProShop are built for it.</li>
      ${aiReading ? "" : html`<li>${AI_OFF}</li>`}
      <li>No connection to an ERP yet. A QuickBooks Online connection is built and switches on once Intuit
      approves it.</li>
      <li>Not for CUI or export-controlled drawings during early access (<a class="link" href="${href(ctx, "/for-cmmc-shops")}">why</a>).</li>
      <li>It is new. The products above have years of shops behind them; ${SITE_NAME} does not yet, and we
      won't pretend otherwise.</li>
    </ul>

    <h2>How to choose</h2>
    <ol>
      <li><strong>Count your RFQs.</strong> A few a week rarely justifies more than a good spreadsheet.
      Dozens a week, with parts that repeat, is where quoting software pays for the estimator's time.</li>
      <li><strong>Decide whether you need an ERP.</strong> If you already run one, try its quoting module
      first. If you don't, buying an ERP just to quote is a large project; quoting-only tools are smaller.</li>
      <li><strong>Know your rates first.</strong> Every tool prices from your hourly rates, so a rate that
      is too low gives a wrong quote in all of them (<a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work one out</a>).</li>
      <li><strong>Price it on your own work.</strong> Quote last month's RFQs in any tool you trial and compare
      the numbers with what you actually charged and what the jobs cost.</li>
      <li><strong>Check who owns your data.</strong> Ask whether your drawings are used to train AI models and
      whether you can export your rate card and quote history. (${SITE_NAME}: never used for training,
      and your rate card exports as a spreadsheet.)</li>
    </ol>
    <p>Looking at Paperless Parts in particular? <a class="link" href="${href(ctx, "/paperless-parts-alternative")}">Paperless
    Parts and ${SITE_NAME} side by side</a>, from each product's own pages.</p>
    <p>Weighing JobBOSS\u00b2? <a class="link" href="${href(ctx, "/jobboss-alternative")}">JobBOSS\u00b2 and
    ${SITE_NAME} side by side</a>, from ECI's own pages, and when an ERP is the better buy.</p>
    <p>Weighing ProShop? <a class="link" href="${href(ctx, "/proshop-alternative")}">ProShop and
    ${SITE_NAME} side by side</a>, from ProShop's own pages, and when its ERP and quality system is the
    better buy.</p>
    <p>Weighing Fulcrum? <a class="link" href="${href(ctx, "/fulcrum-alternative")}">Fulcrum and
    ${SITE_NAME} side by side</a>, from Fulcrum's own pages, and when running the whole floor in one system
    is the better buy.</p>
    <p>Weighing QuotedPart? <a class="link" href="${href(ctx, "/quotedpart-alternative")}">QuotedPart and
    ${SITE_NAME} side by side</a>, from QuotedPart's own pages, and where it is ahead today.</p>
    <p>Still on E2? <a class="link" href="${href(ctx, "/e2-shop-system-alternative")}">Where E2 stands, from
    ECI's own pages</a>, and what to weigh before moving to JobBOSS\u00b2 or anything else.</p>
    <p>Looking at MRPeasy? <a class="link" href="${href(ctx, "/mrpeasy-alternative")}">MRPeasy and
    ${SITE_NAME} side by side</a>, from MRPeasy's own pages, with what its per-user plans cost a small shop.</p>
    <p>Weighing Global Shop Solutions? <a class="link" href="${href(ctx, "/global-shop-solutions-alternative")}">Global
    Shop Solutions and ${SITE_NAME} side by side</a>, from its own pages, and when a full ERP is the better
    buy.</p>
    <p class="fineprint">Product names belong to their owners. ${PUBLISHER} is not affiliated with any of them.
    Descriptions are from each product's public listings and may be out of date; tell us at
    <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> if one is wrong and we will fix it.</p>
  </div>
</section>
${ctaBand(ctx, "Try it on last month's RFQs", open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * /paperless-parts-alternative: for an owner or estimator searching for an alternative to Paperless
 * Parts. Every statement about Paperless Parts is from its own pages (./paperless-alternative, with
 * the date read); the page says plainly where Paperless Parts is the better choice.
 */
export function paperlessAlternativePage(ctx: RenderContext): Html {
  const { open, aiReading, paidPlans } = ctx.launch;
  const from = formatUsd(Math.min(...PLANS.map((p) => p.monthlyPrice)));
  const freeRfqs = EARLY_ACCESS_PLAN.rfqsPerMonth;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Compare</p>
    <h1>A Paperless Parts alternative for smaller job shops</h1>
    <p class="lead">Paperless Parts is quoting software built for machine shops and fabricators, with a
    long list of ERP connections and a hosting set-up meant for controlled drawings. It does not publish a
    price. ${SITE_NAME} is smaller: it prices RFQs from your own rate card, publishes its prices, and is
    free to start. Here is how they differ, from each product's own pages, and when each is the better
    pick.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Side by side</h2>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Paperless Parts' column is from its own public pages, read ${PP_READ};
        each row names the page. Vendors change what they offer, so check with them before you
        decide.</caption>
        <thead>
          <tr><th scope="col"></th><th scope="col">Paperless Parts</th><th scope="col">${SITE_NAME}</th></tr>
        </thead>
        <tbody>
          ${PP_ROWS.map(
            (r) => html`<tr>
            <th scope="row">${r.topic}</th>
            <td>${r.paperless}<br><span class="fineprint">(<a class="link" href="${PP_SOURCES[r.source].url}" rel="nofollow">${PP_SOURCES[r.source].label}</a>, read ${PP_READ})</span></td>
            <td>${r.ours({ aiReading, paidPlans, from, freeRfqs })}</td>
          </tr>`,
          )}
        </tbody>
      </table>
    </div>

    <h2>When Paperless Parts is the better choice</h2>
    <ul>
      <li><strong>You quote CUI or ITAR work.</strong> Paperless Parts' security page lists ITAR registration and
      hosting on AWS US GovCloud for that work. ${SITE_NAME} is not for controlled drawings
      (<a class="link" href="${href(ctx, "/for-cmmc-shops")}">why</a>).</li>
      <li><strong>Your ERP is on its list and you want quotes to flow into it.</strong> ${SITE_NAME} has no
      ERP connection.</li>
      <li><strong>You want an established product over a new one.</strong> ${SITE_NAME} is new, and we
      won't pretend otherwise.</li>
    </ul>

    <h2>When ${SITE_NAME} may fit better</h2>
    <ul>
      <li><strong>You want to know the price before a sales call.</strong> Plans and their limits are on
      the <a class="link" href="${href(ctx, "/pricing")}">pricing page</a>, and the free plan takes
      ${freeRfqs} RFQs a month with no card.</li>
      <li><strong>You quote commercial work and run QuickBooks, not an ERP.</strong> A won quote becomes a
      QuickBooks invoice file, a work order number and a
      <a class="link" href="${href(ctx, "/job-traveler-software")}">job traveler</a>; the packing slip and
      <a class="link" href="${href(ctx, "/certificate-of-conformance-software")}">certificate of
      conformance</a> print from the same quote, and an
      <a class="link" href="${href(ctx, "/first-article-inspection-software")}">AS9102 Form 3</a>
      characteristic list is drafted from the drawing PDF.</li>
      <li><strong>You want to check every number.</strong> Prices are plain arithmetic from your
      machines, rates, materials, minimums and markups, shown line by line; no model sets a price.</li>
      <li><strong>You want to try it on last month's RFQs first.</strong> Sign up, load your rate card
      from a spreadsheet, and quote work you have already priced to see whether the numbers agree.</li>
    </ul>

    <h2>Questions to ask in any quoting software demo</h2>
    <ol>
      <li>What does it cost for our number of estimators and RFQs, and what happens at the limit?</li>
      <li>Which of our processes does it time from the CAD file, and which do we type in?</li>
      <li>Can we export our rate card and quote history, and are our drawings used to train AI models?
      (${SITE_NAME}: the rate card exports as a spreadsheet, and drawings are never used for training.)</li>
      <li>Does it connect to the ERP or accounting system we actually run, and in which direction?</li>
      <li>Can we quote controlled drawings in it, and what does the vendor say about that in writing?</li>
    </ol>
    <p>Other options, a spreadsheet, QuotedPart, JobBOSS\u00b2 and ProShop among them, with their published
    prices: <a class="link" href="${href(ctx, "/compare")}">machine shop quoting software compared</a>.
    Before any tool can quote well it needs your real rates:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop hourly
    rate</a>.</p>
    <p class="fineprint">Paperless Parts is a trademark of its owner. ${PUBLISHER} is not affiliated with
    Paperless Parts, and this page is not endorsed by it. Its column quotes or summarises Paperless Parts'
    public pages on the date given and may be out of date; tell us at
    <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> if anything is wrong and we will
    fix it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote last month's RFQs and compare", open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * /jobboss-alternative: for an owner or estimator weighing JobBOSS² (or replacing it) who mainly needs
 * quoting. Every statement about JobBOSS² is from ECI's own pages (./jobboss-alternative, with the date
 * read); the page says plainly that an ERP is the better buy for a shop that needs one.
 */
export function jobbossAlternativePage(ctx: RenderContext): Html {
  const { open, aiReading, paidPlans } = ctx.launch;
  const from = formatUsd(Math.min(...PLANS.map((p) => p.monthlyPrice)));
  const freeRfqs = EARLY_ACCESS_PLAN.rfqsPerMonth;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Compare</p>
    <h1>A JobBOSS\u00b2 alternative for shops that mainly need quoting</h1>
    <p class="lead">JobBOSS\u00b2 is ECI's ERP for job shops: quoting, scheduling, inventory, purchasing,
    shop-floor tracking, quality and job costing in one system, rolled out with a project manager. It does
    not publish a price. ${SITE_NAME} does one part of that, quoting, and carries a won quote onto the floor
    with a traveler and shipping papers. If quoting is where your hours go and you don't want an ERP
    project, here is how they differ, from each product's own pages.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Side by side</h2>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">JobBOSS\u00b2's column is from ECI's public pages for it, read ${JB_READ};
        each row names the page. Vendors change what they offer, so check with them before you
        decide.</caption>
        <thead>
          <tr><th scope="col"></th><th scope="col">JobBOSS\u00b2</th><th scope="col">${SITE_NAME}</th></tr>
        </thead>
        <tbody>
          ${JB_ROWS.map(
            (r) => html`<tr>
            <th scope="row">${r.topic}</th>
            <td>${r.jobboss}<br><span class="fineprint">(<a class="link" href="${JB_SOURCES[r.source].url}" rel="nofollow">${JB_SOURCES[r.source].label}</a>, read ${JB_READ})</span></td>
            <td>${r.ours({ aiReading, paidPlans, from, freeRfqs })}</td>
          </tr>`,
          )}
        </tbody>
      </table>
    </div>

    <h2>When JobBOSS\u00b2 is the better choice</h2>
    <ul>
      <li><strong>You need an ERP, not just quotes.</strong> Inventory, purchase orders, a scheduling board,
      labor time against jobs and estimated-against-actual job costing are what JobBOSS\u00b2 is built for.
      ${SITE_NAME} has none of those.</li>
      <li><strong>You want your accounting inside the same system.</strong> ECI lists accounting in
      JobBOSS\u00b2 itself or a QuickBooks link. ${SITE_NAME} only hands a won quote to QuickBooks as an
      invoice.</li>
      <li><strong>You want a vendor with decades of shops behind it.</strong> ECI's implementation page
      speaks of a process refined over 30 years with over 9,000 job shops. ${SITE_NAME} is new, and we won't
      pretend otherwise.</li>
    </ul>

    <h2>When ${SITE_NAME} may fit better</h2>
    <ul>
      <li><strong>Quoting is the bottleneck, and the rest works.</strong> If jobs run fine on paper
      travelers and QuickBooks but RFQs wait days for a price, a quoting tool fixes the slow part without
      replacing everything else.</li>
      <li><strong>You want to know the price before a sales call.</strong> Plans and their limits are on the
      <a class="link" href="${href(ctx, "/pricing")}">pricing page</a>, and the free plan takes ${freeRfqs}
      RFQs a month with no card.</li>
      <li><strong>You want to start this week, not after an implementation.</strong> Your
      <a class="link" href="${href(ctx, "/machine-shop-rate-spreadsheet")}">rate spreadsheet</a> imports from
      Excel or CSV with a preview of every row, so you can quote from your own numbers the day you sign
      up.</li>
      <li><strong>You still want the paperwork after the win.</strong> A won quote gets a work order
      number, a <a class="link" href="${href(ctx, "/job-traveler-software")}">job traveler</a>, the shop's
      <a class="link" href="${href(ctx, "/machine-shop-lead-time")}">load and lead times</a>, a packing slip,
      a <a class="link" href="${href(ctx, "/certificate-of-conformance-software")}">certificate of
      conformance</a> and a <a class="link" href="${href(ctx, "/quickbooks-invoices-from-quotes")}">QuickBooks
      invoice file</a>.</li>
      <li><strong>You run JobBOSS\u00b2 already and only the estimating hurts.</strong> Price in
      ${SITE_NAME} and key the won job into your ERP. There is no JobBOSS\u00b2 connection, so that step is by
      hand; say so before you count on it.</li>
    </ul>

    <h2>Questions to ask before buying any shop ERP</h2>
    <ol>
      <li>What will it cost for our users and modules, including implementation, training and the yearly
      fee after the first year?</li>
      <li>How long did implementation take for shops our size, and who on our side does the data entry?</li>
      <li>Which of our problems does it fix in the first month, and which wait for the later phases?</li>
      <li>Can we export our parts, routings, rates and quote history if we leave?</li>
      <li>If quoting is the main pain, is there a smaller tool that fixes that first?</li>
    </ol>
    <p>Other options, a spreadsheet, Paperless Parts, QuotedPart and ProShop among them, with their published
    prices: <a class="link" href="${href(ctx, "/compare")}">machine shop quoting software compared</a>.
    Before any tool can quote well it needs your real rates:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop hourly
    rate</a>.</p>
    <p class="fineprint">JobBOSS\u00b2 and ECI are trademarks of their owner. ${PUBLISHER} is not affiliated with
    ECI, and this page is not endorsed by it. Its column quotes or summarises ECI's public pages on the date
    given and may be out of date; tell us at
    <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> if anything is wrong and we will
    fix it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote last month's RFQs and compare", open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * /fulcrum-alternative: for an owner or estimator weighing Fulcrum who mainly needs quoting. Every
 * statement about Fulcrum is from its own pages (./fulcrum-alternative, with the date read); the page says
 * plainly that Fulcrum is the better buy for a shop that wants one system to run the floor.
 */
export function fulcrumAlternativePage(ctx: RenderContext): Html {
  const { open, aiReading, paidPlans } = ctx.launch;
  const from = formatUsd(Math.min(...PLANS.map((p) => p.monthlyPrice)));
  const freeRfqs = EARLY_ACCESS_PLAN.rfqsPerMonth;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Compare</p>
    <h1>A Fulcrum alternative for shops that mainly need quoting</h1>
    <p class="lead">Fulcrum is a cloud system for running a CNC or sheet metal shop: quoting, scheduling,
    job tracking, inventory, purchasing and quality in one place, set up with a Launch Manager after a guided
    demo. It does not publish a price or offer a self-serve trial. ${SITE_NAME} does one part of that,
    quoting, and carries a won quote onto the floor with a traveler and shipping papers. If quoting is where
    your hours go, here is how they differ, from each product's own pages.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Side by side</h2>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Fulcrum's column is from its public pages, read ${FC_READ}; each row names
        the page. Vendors change what they offer, so check with them before you decide.</caption>
        <thead>
          <tr><th scope="col"></th><th scope="col">Fulcrum</th><th scope="col">${SITE_NAME}</th></tr>
        </thead>
        <tbody>
          ${FC_ROWS.map(
            (r) => html`<tr>
            <th scope="row">${r.topic}</th>
            <td>${r.fulcrum}<br><span class="fineprint">(<a class="link" href="${FC_SOURCES[r.source].url}" rel="nofollow">${FC_SOURCES[r.source].label}</a>, read ${FC_READ})</span></td>
            <td>${r.ours({ aiReading, paidPlans, from, freeRfqs })}</td>
          </tr>`,
          )}
        </tbody>
      </table>
    </div>

    <h2>When Fulcrum is the better choice</h2>
    <ul>
      <li><strong>You want one system to run the floor.</strong> Live scheduling, operation-level job
      tracking, inventory and remnants, purchasing, quality checkpoints and estimated-against-actual job
      costing are what Fulcrum is built for. ${SITE_NAME} has none of those.</li>
      <li><strong>You cut sheet and want nesting in the quote.</strong> Fulcrum's quoting page says a DXF
      uploaded on a quote generates a nest and updates material and machine time, and it imports nest results
      from ProNest, Radan, AMNEST and others. ${SITE_NAME} measures a flat pattern but does not nest.</li>
      <li><strong>You want hands-on help moving off old software.</strong> Fulcrum's launch team migrates your
      data and trains your people for a fixed fee. ${SITE_NAME} is self-serve, and new; we won't pretend
      otherwise.</li>
    </ul>

    <h2>When ${SITE_NAME} may fit better</h2>
    <ul>
      <li><strong>Quoting is the bottleneck, and the rest works.</strong> If jobs run fine on paper
      travelers and QuickBooks but RFQs wait days for a price, a quoting tool fixes the slow part without
      replacing everything else.</li>
      <li><strong>You want to know the price, and try it, before a sales call.</strong> Plans and their limits
      are on the <a class="link" href="${href(ctx, "/pricing")}">pricing page</a>, and the free plan takes
      ${freeRfqs} RFQs a month with no card.</li>
      <li><strong>You want to start this week.</strong> Your
      <a class="link" href="${href(ctx, "/machine-shop-rate-spreadsheet")}">rate spreadsheet</a> imports from
      Excel or CSV with a preview of every row, so you can quote from your own numbers the day you sign
      up.</li>
      <li><strong>You still want the paperwork after the win.</strong> A won quote gets a work order
      number, a <a class="link" href="${href(ctx, "/job-traveler-software")}">job traveler</a>, the shop's
      <a class="link" href="${href(ctx, "/machine-shop-lead-time")}">load and lead times</a>, a packing slip,
      a <a class="link" href="${href(ctx, "/certificate-of-conformance-software")}">certificate of
      conformance</a> and a <a class="link" href="${href(ctx, "/quickbooks-invoices-from-quotes")}">QuickBooks
      invoice file</a>.</li>
      <li><strong>You run Fulcrum already and only the estimating hurts.</strong> Price in ${SITE_NAME} and
      key the won job into Fulcrum. There is no Fulcrum connection, so that step is by hand; say so before you
      count on it.</li>
    </ul>
    <p>${SITE_NAME} is not for CUI or export-controlled drawings: quote your commercial work in it and keep
    controlled drawings where they are.</p>

    <h2>Questions to ask before buying any shop system</h2>
    <ol>
      <li>What will it cost for our shop, including the launch fee and the yearly price after the first
      year?</li>
      <li>How long did launch take for shops our size, and how many of our people's hours does it need?</li>
      <li>Which of our problems does it fix in the first month?</li>
      <li>Can we export our parts, routings, rates and quote history if we leave?</li>
      <li>If quoting is the main pain, is there a smaller tool that fixes that first?</li>
    </ol>
    <p>Other options, a spreadsheet, Paperless Parts, QuotedPart, JobBOSS\u00b2 and ProShop among them, with
    their published prices: <a class="link" href="${href(ctx, "/compare")}">machine shop quoting software
    compared</a>. Before any tool can quote well it needs your real rates:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop hourly
    rate</a>.</p>
    <p class="fineprint">Fulcrum is a trademark of its owner. ${PUBLISHER} is not affiliated with Fulcrum, and
    this page is not endorsed by it. Its column quotes or summarises Fulcrum's public pages on the date given
    and may be out of date; tell us at
    <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> if anything is wrong and we will
    fix it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote last month's RFQs and compare", open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * /quotedpart-alternative: for an owner or estimator weighing QuotedPart, the closest rival (quoting
 * software for machine and sheet metal shops, priced per shop). Every statement about QuotedPart is from
 * its own pages (./quotedpart-alternative, with the date read); the page says plainly where QuotedPart is
 * ahead today: ERP connections, an ITAR vault and unlimited users at one price.
 */
export function quotedpartAlternativePage(ctx: RenderContext): Html {
  const { aiReading, paidPlans } = ctx.launch;
  const from = formatUsd(Math.min(...PLANS.map((p) => p.monthlyPrice)));
  const freeRfqs = EARLY_ACCESS_PLAN.rfqsPerMonth;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Compare</p>
    <h1>A QuotedPart alternative, side by side</h1>
    <p class="lead">QuotedPart and ${SITE_NAME} do the same job: turn a drawing and an RFQ into a priced
    quote for a machine or fabrication shop. QuotedPart lists $${QP_PRICE.list} a month per shop, or
    $${QP_PRICE.early} if you subscribe by ${QP_PRICE.earlyUntil}. Here is how the two differ, from each
    product's own pages, including where QuotedPart is ahead.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Side by side</h2>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">QuotedPart's column is from its public pages, read ${QP_READ}; each row
        names the page. Vendors change what they offer, so check with them before you decide.</caption>
        <thead>
          <tr><th scope="col"></th><th scope="col">QuotedPart</th><th scope="col">${SITE_NAME}</th></tr>
        </thead>
        <tbody>
          ${QP_ROWS.map(
            (r) => html`<tr>
            <th scope="row">${r.topic}</th>
            <td>${r.quotedpart}<br><span class="fineprint">(<a class="link" href="${QP_SOURCES[r.source].url}" rel="nofollow">${QP_SOURCES[r.source].label}</a>, read ${QP_READ})</span></td>
            <td>${r.ours({ aiReading, paidPlans, from, freeRfqs })}</td>
          </tr>`,
          )}
        </tbody>
      </table>
    </div>

    <h2>When QuotedPart is the better choice</h2>
    <ul>
      <li><strong>You want won orders to land in your ERP.</strong> QuotedPart's integrations page names
      ${QP_INTEGRATIONS.length} systems, JobBOSS², ProShop, Plex, Epicor Kinetic and Business Central
      among them. ${SITE_NAME} connects to QuickBooks only, and to no ERP.</li>
      <li><strong>You quote ITAR parts.</strong> QuotedPart has an ITAR vault in every plan, with files
      encrypted in the browser before upload (its security page also says it claims no ITAR registration or
      CMMC certification). ${SITE_NAME} is not for CUI or export-controlled drawings.</li>
      <li><strong>Many people quote, and volume is high.</strong> QuotedPart's one price covers unlimited
      users, quotes and parts. ${SITE_NAME}'s plans are sized by RFQs a month and seats, so a busy shop with
      many estimators should compare the two at its own volume.</li>
      <li><strong>You can lock in the early price.</strong> If you subscribe by ${QP_PRICE.earlyUntil},
      QuotedPart's page says $${QP_PRICE.early} a month is kept for as long as you stay.</li>
    </ul>

    <h2>When ${SITE_NAME} may fit better</h2>
    <ul>
      <li><strong>You want to keep quoting without a deadline.</strong> The free plan takes ${freeRfqs} RFQs
      a month with no card, not a 14-day trial; plans and limits are on the
      <a class="link" href="${href(ctx, "/pricing")}">pricing page</a>${paidPlans ? "" : " (paid plans are not on sale yet)"}.</li>
      <li><strong>You want every number to come from your own rate card.</strong> Your
      <a class="link" href="${href(ctx, "/machine-shop-rate-spreadsheet")}">rate spreadsheet</a> imports from
      Excel or CSV with a preview of every row, and each price on a quote is shown line by line from it.</li>
      <li><strong>You want the paperwork after the win in the same place.</strong> A won quote gets a work
      order number, a <a class="link" href="${href(ctx, "/job-traveler-software")}">job traveler</a>, the
      shop's <a class="link" href="${href(ctx, "/machine-shop-lead-time")}">load and lead times</a>, a packing
      slip, a <a class="link" href="${href(ctx, "/certificate-of-conformance-software")}">certificate of
      conformance</a>, a <a class="link" href="${href(ctx, "/first-article-inspection-software")}">first
      article draft</a> and a <a class="link" href="${href(ctx, "/quickbooks-invoices-from-quotes")}">QuickBooks
      invoice file</a>. The three QuotedPart pages we read do not mention these papers; ask it what it
      covers.</li>
      <li><strong>You run on QuickBooks, not an ERP.</strong> Both work with QuickBooks (here, an import file
      for each won quote today); if that is your only system, the ERP list matters less than the price at
      your volume.</li>
    </ul>

    <h2>How to decide between two quoting tools</h2>
    <ol>
      <li>Quote the same five of last month's RFQs in both, from your own rates, and compare each with what
      the job really cost.</li>
      <li>Time how long each takes from drawing to sent quote, including fixing what the AI read wrong.</li>
      <li>Price both at your real volume and number of estimators, for the first year and the second.</li>
      <li>Check that your rate card and quote history export if you leave.</li>
      <li>If you quote controlled drawings, ask each vendor in writing what it supports.</li>
    </ol>
    <p>Other options, a spreadsheet, Paperless Parts, JobBOSS² and ProShop among them, with their
    published prices: <a class="link" href="${href(ctx, "/compare")}">machine shop quoting software
    compared</a>. Before any tool can quote well it needs your real rates:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop hourly
    rate</a>.</p>
    <p class="fineprint">QuotedPart is a trademark of its owner. ${PUBLISHER} is not affiliated with
    QuotedPart, and this page is not endorsed by it. Its column quotes or summarises QuotedPart's public
    pages on the date given and may be out of date; tell us at
    <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> if anything is wrong and we will
    fix it.</p>
  </div>
</section>`;
}

/**
 * /proshop-alternative: for an owner or estimator weighing ProShop who mainly needs quoting. Every
 * statement about ProShop is from its own pages (./proshop-alternative, with the date read); the page says
 * plainly that ProShop is the better buy for a shop that needs an ERP, a quality system or CUI work.
 */
export function proshopAlternativePage(ctx: RenderContext): Html {
  const { open, aiReading, paidPlans } = ctx.launch;
  const from = formatUsd(Math.min(...PLANS.map((p) => p.monthlyPrice)));
  const freeRfqs = EARLY_ACCESS_PLAN.rfqsPerMonth;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Compare</p>
    <h1>A ProShop alternative for shops that mainly need quoting</h1>
    <p class="lead">ProShop is an ERP, quality system and shop-floor system in one, built for aerospace,
    defense and medical machine shops and rolled out over a 16 to 18 week implementation. It does not
    publish a price. ${SITE_NAME} does one part of that, quoting, and carries a won quote onto the floor
    with a traveler and shipping papers. If quoting is where your hours go, here is how they differ, from
    each product's own pages.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Side by side</h2>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">ProShop's column is from its public pages, read ${PS_READ}; each row
        names the page. Vendors change what they offer, so check with them before you decide.</caption>
        <thead>
          <tr><th scope="col"></th><th scope="col">ProShop</th><th scope="col">${SITE_NAME}</th></tr>
        </thead>
        <tbody>
          ${PS_ROWS.map(
            (r) => html`<tr>
            <th scope="row">${r.topic}</th>
            <td>${r.proshop}<br><span class="fineprint">(<a class="link" href="${PS_SOURCES[r.source].url}" rel="nofollow">${PS_SOURCES[r.source].label}</a>, read ${PS_READ})</span></td>
            <td>${r.ours({ aiReading, paidPlans, from, freeRfqs })}</td>
          </tr>`,
          )}
        </tbody>
      </table>
    </div>

    <h2>When ProShop is the better choice</h2>
    <ul>
      <li><strong>You need a quality system as much as quotes.</strong> AS9100, ISO 13485 and ITAR records,
      calibration, inspection and non-conformances live in ProShop next to the work orders. ${SITE_NAME} has
      a certificate of conformance and an AS9102 Form 3 draft, not a quality system.</li>
      <li><strong>You quote or make CUI or ITAR parts.</strong> ProShop's CMMC page describes a hosted
      environment built for controlled unclassified information. ${SITE_NAME} is not for CUI or
      export-controlled drawings.</li>
      <li><strong>You want one system for the whole shop.</strong> Inventory, purchasing, scheduling, tooling
      and job costing are ProShop's job. ${SITE_NAME} has none of those.</li>
      <li><strong>You want a vendor with years of shops behind it.</strong> ProShop's implementation page
      says over 600 shops have been implemented on it. ${SITE_NAME} is new, and we won't pretend
      otherwise.</li>
    </ul>

    <h2>When ${SITE_NAME} may fit better</h2>
    <ul>
      <li><strong>Quoting is the bottleneck, and the rest works.</strong> If jobs run fine on paper
      travelers and QuickBooks but RFQs wait days for a price, a quoting tool fixes the slow part without a
      four-month project.</li>
      <li><strong>You want to know the price before a call.</strong> Plans and their limits are on the
      <a class="link" href="${href(ctx, "/pricing")}">pricing page</a>, priced by RFQs rather than users, and
      the free plan takes ${freeRfqs} RFQs a month with no card.</li>
      <li><strong>You want to start this week.</strong> Your
      <a class="link" href="${href(ctx, "/machine-shop-rate-spreadsheet")}">rate spreadsheet</a> imports from
      Excel or CSV with a preview of every row, so you can quote from your own numbers the day you sign
      up.</li>
      <li><strong>You still want the paperwork after the win.</strong> A won quote gets a work order
      number, a <a class="link" href="${href(ctx, "/job-traveler-software")}">job traveler</a>, the shop's
      <a class="link" href="${href(ctx, "/machine-shop-lead-time")}">load and lead times</a>, a packing slip,
      a <a class="link" href="${href(ctx, "/certificate-of-conformance-software")}">certificate of
      conformance</a>, a <a class="link" href="${href(ctx, "/first-article-inspection-software")}">first
      article draft</a> and a <a class="link" href="${href(ctx, "/quickbooks-invoices-from-quotes")}">QuickBooks
      invoice file</a>.</li>
      <li><strong>You run ProShop already and only want faster estimates.</strong> Price in ${SITE_NAME} and
      key the won job into ProShop. There is no ProShop connection, so that step is by hand; say so before
      you count on it.</li>
    </ul>

    <h2>Questions to ask before buying any shop ERP</h2>
    <ol>
      <li>What will it cost for our users, including implementation, training and the yearly fee after the
      first year, and is a Government option priced differently?</li>
      <li>Who on our side does the work during the implementation weeks, and how much of their time does it
      take?</li>
      <li>Which of our problems does it fix in the first month, and which wait until after go-live?</li>
      <li>Can we export our parts, routings, rates, quality records and quote history if we leave?</li>
      <li>If quoting is the main pain, is there a smaller tool that fixes that first?</li>
    </ol>
    <p>Other options, a spreadsheet, Paperless Parts, QuotedPart and JobBOSS\u00b2 among them, with their
    published prices: <a class="link" href="${href(ctx, "/compare")}">machine shop quoting software
    compared</a>. Before any tool can quote well it needs your real rates:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop hourly
    rate</a>.</p>
    <p class="fineprint">ProShop is a trademark of its owner. ${PUBLISHER} is not affiliated with ProShop,
    and this page is not endorsed by it. Its column quotes or summarises ProShop's public pages on the date
    given and may be out of date; tell us at
    <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> if anything is wrong and we will
    fix it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote last month's RFQs and compare", open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * /global-shop-solutions-alternative: for an owner or estimator weighing Global Shop Solutions who mainly
 * needs quoting. Every statement about it is from its own pages (./global-shop-alternative, with the date
 * read); the page says plainly that a full ERP is the better buy for a shop that needs one.
 */
export function globalShopAlternativePage(ctx: RenderContext): Html {
  const { open, aiReading, paidPlans } = ctx.launch;
  const from = formatUsd(Math.min(...PLANS.map((p) => p.monthlyPrice)));
  const freeRfqs = EARLY_ACCESS_PLAN.rfqsPerMonth;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Compare</p>
    <h1>A Global Shop Solutions alternative for shops that mainly need quoting</h1>
    <p class="lead">Global Shop Solutions is a full manufacturing ERP, from quote to cash, sold per
    concurrent user with an upfront cost and a quarterly fee, and its fast-track implementation aims for
    under six months. It does not publish a price. ${SITE_NAME} does one part of that, quoting, and
    carries a won quote onto the floor with a traveler and shipping papers. If quoting is where your hours
    go, here is how they differ, from each product's own pages.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Side by side</h2>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Global Shop Solutions' column is from its public pages, read
        ${GSS_READ}; each row names the page. Vendors change what they offer, so check with them before
        you decide.</caption>
        <thead>
          <tr><th scope="col"></th><th scope="col">Global Shop Solutions</th><th scope="col">${SITE_NAME}</th></tr>
        </thead>
        <tbody>
          ${GSS_ROWS.map(
            (r) => html`<tr>
            <th scope="row">${r.topic}</th>
            <td>${r.gss}<br><span class="fineprint">(<a class="link" href="${GSS_SOURCES[r.source].url}" rel="nofollow">${GSS_SOURCES[r.source].label}</a>, read ${GSS_READ})</span></td>
            <td>${r.ours({ aiReading, paidPlans, from, freeRfqs })}</td>
          </tr>`,
          )}
        </tbody>
      </table>
    </div>

    <h2>When Global Shop Solutions is the better choice</h2>
    <ul>
      <li><strong>You want one system for the whole business.</strong> Accounting, payroll, inventory,
      purchasing, scheduling, quality and shop floor data collection sit in one database there.
      ${SITE_NAME} has none of those, and hands a won quote to QuickBooks as a file.</li>
      <li><strong>You need EDI, CRM or bank connections.</strong> Its integrations page lists well over a
      hundred applications. ${SITE_NAME} connects to QuickBooks only.</li>
      <li><strong>You want to run it on your own servers.</strong> Global Shop Solutions offers on-premise
      as well as cloud. ${SITE_NAME} is hosted only.</li>
      <li><strong>You want a vendor with decades behind it.</strong> The company has been owned by the same
      family since 1976, by its own about page. ${SITE_NAME} is new, and we won't pretend otherwise.</li>
    </ul>

    <h2>When ${SITE_NAME} may fit better</h2>
    <ul>
      <li><strong>Quoting is the bottleneck, and the rest works.</strong> If jobs run fine on paper
      travelers and QuickBooks but RFQs wait days for a price, a quoting tool fixes the slow part without
      a months-long ERP project.</li>
      <li><strong>You want to know the price before a call.</strong> Plans and their limits are on the
      <a class="link" href="${href(ctx, "/pricing")}">pricing page</a>, priced by RFQs rather than users,
      with no upfront fee, and the free plan takes ${freeRfqs} RFQs a month with no card.</li>
      <li><strong>You want to start this week.</strong> Your
      <a class="link" href="${href(ctx, "/machine-shop-rate-spreadsheet")}">rate spreadsheet</a> imports from
      Excel or CSV with a preview of every row, so you can quote from your own numbers the day you sign
      up.</li>
      <li><strong>You still want the paperwork after the win.</strong> A won quote gets a work order
      number, a <a class="link" href="${href(ctx, "/job-traveler-software")}">job traveler</a>, the shop's
      <a class="link" href="${href(ctx, "/machine-shop-lead-time")}">load and lead times</a>, a packing slip,
      a <a class="link" href="${href(ctx, "/certificate-of-conformance-software")}">certificate of
      conformance</a>, a <a class="link" href="${href(ctx, "/first-article-inspection-software")}">first
      article draft</a> and a <a class="link" href="${href(ctx, "/quickbooks-invoices-from-quotes")}">QuickBooks
      invoice file</a>.</li>
      <li><strong>You run Global Shop Solutions already and only want faster estimates.</strong> Price in
      ${SITE_NAME} and key the won job into your ERP. There is no Global Shop Solutions connection, so that
      step is by hand; say so before you count on it.</li>
    </ul>

    <h2>Questions to ask before buying any shop ERP</h2>
    <ol>
      <li>What is the upfront cost and the quarterly cost for the number of people who will be in the
      system at once, and what do the implementation, data import and training services add?</li>
      <li>Who on our side does the work during the implementation months, and how much of their time does
      it take?</li>
      <li>Which of our problems does it fix in the first month, and which wait until after go-live?</li>
      <li>Can we export our parts, routings, rates and quote history if we leave?</li>
      <li>If quoting is the main pain, is there a smaller tool that fixes that first?</li>
    </ol>
    <p>Other options, a spreadsheet, Paperless Parts, ProShop and JobBOSS\u00b2 among them, with their
    published prices: <a class="link" href="${href(ctx, "/compare")}">machine shop quoting software
    compared</a>. Before any tool can quote well it needs your real rates:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop hourly
    rate</a>.</p>
    <p class="fineprint">Global Shop Solutions is a trademark of its owner. ${PUBLISHER} is not affiliated
    with Global Shop Solutions, and this page is not endorsed by it. Its column quotes or summarises Global
    Shop Solutions' public pages on the date given and may be out of date; tell us at
    <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> if anything is wrong and we will
    fix it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote last month's RFQs and compare", open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * /mrpeasy-alternative: for a job shop owner or estimator weighing MRPeasy who mainly needs quotes for
 * one-off drawings. Every statement about MRPeasy is from its own pages (./mrpeasy-alternative, with the
 * date read); the page says plainly that MRPeasy is the better buy for a shop that needs MRP, inventory
 * and purchasing, or that makes the same products again and again.
 */
export function mrpeasyAlternativePage(ctx: RenderContext): Html {
  const { open, aiReading, paidPlans } = ctx.launch;
  const from = formatUsd(Math.min(...PLANS.map((p) => p.monthlyPrice)));
  const freeRfqs = EARLY_ACCESS_PLAN.rfqsPerMonth;
  const n = MRP_EXAMPLE_USERS;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Compare</p>
    <h1>An MRPeasy alternative for job shops quoting one-off drawings</h1>
    <p class="lead">MRPeasy is MRP and inventory software for small manufacturers, priced per user and
    published on its site. It prices an order from the item's bill of materials, routing and purchase
    terms, which suits shops that make the same products again and again. ${SITE_NAME} prices a new
    drawing from your machines' rates with nothing set up first, and carries a won quote onto the floor.
    Here is how they differ, from each product's own pages.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Side by side</h2>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">MRPeasy's column is from its public pages, read ${MRP_READ}; each row
        names the page. Vendors change what they offer, so check with them before you decide.</caption>
        <thead>
          <tr><th scope="col"></th><th scope="col">MRPeasy</th><th scope="col">${SITE_NAME}</th></tr>
        </thead>
        <tbody>
          ${MRP_ROWS.map(
            (r) => html`<tr>
            <th scope="row">${r.topic}</th>
            <td>${r.mrpeasy}<br><span class="fineprint">(<a class="link" href="${MRP_SOURCES[r.source].url}" rel="nofollow">${MRP_SOURCES[r.source].label}</a>, read ${MRP_READ})</span></td>
            <td>${r.ours({ aiReading, paidPlans, from, freeRfqs })}</td>
          </tr>`,
          )}
        </tbody>
      </table>
    </div>

    <h2>What ${n} users cost on MRPeasy</h2>
    <p>MRPeasy charges per user. For a shop where ${n} people log in (say the owner, an estimator and a lead
    on the floor), the published prices, billed monthly, come to:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${n} users × the per-user price on MRPeasy's
        <a class="link" href="${MRP_SOURCES.pricing.url}" rel="nofollow">pricing page</a>, read ${MRP_READ},
        before tax. Annual billing takes off one month.</caption>
        <thead><tr><th scope="col">Plan</th><th scope="col">Per user</th><th scope="col">${n} users a month</th></tr></thead>
        <tbody>
          ${MRP_PLANS.map(
            (p) =>
              html`<tr><th scope="row">${p.name}</th><td>${formatUsd(p.perUser)}</td><td>${formatUsd(mrpMonthly(p, n))}</td></tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>That buys a whole MRP system, not just quotes, so it is not a like-for-like price. ${SITE_NAME}'s plans
    are on the <a class="link" href="${href(ctx, "/pricing")}">pricing page</a>, sized by RFQs rather than
    users${paidPlans ? "" : "; paid plans are not on sale yet"}.</p>

    <h2>When MRPeasy is the better choice</h2>
    <ul>
      <li><strong>You make the same products again and again.</strong> Once an item has a BOM and a routing,
      MRPeasy prices a repeat order and its lead time from them, books stock and raises the manufacturing and
      purchase orders. ${SITE_NAME} has no inventory or purchasing.</li>
      <li><strong>You need MRP, stock and accounting in one place.</strong> Production planning, lot
      traceability, procurement and finances are MRPeasy's job. ${SITE_NAME} has none of those.</li>
      <li><strong>You sell online as well.</strong> MRPeasy lists Shopify, WooCommerce, Amazon and other
      store connections. ${SITE_NAME} has none.</li>
      <li><strong>You want a vendor with years of customers behind it.</strong> MRPeasy's home page says more
      than 2,400 manufacturers use it. ${SITE_NAME} is new, and we won't pretend otherwise.</li>
    </ul>

    <h2>When ${SITE_NAME} may fit better</h2>
    <ul>
      <li><strong>Most RFQs are new drawings.</strong> A job shop that quotes parts it has never made would
      have to create an item, a BOM and a routing before MRPeasy can estimate it, even for a quote it may
      not win. ${SITE_NAME} prices the part from material, set-up, cycle time and your rates, with nothing
      to set up first.</li>
      <li><strong>Quoting is the bottleneck, and the rest works.</strong> If jobs run fine on paper
      travelers and QuickBooks but RFQs wait days for a price, a quoting tool fixes the slow part.</li>
      <li><strong>You want to start this week.</strong> Your
      <a class="link" href="${href(ctx, "/machine-shop-rate-spreadsheet")}">rate spreadsheet</a> imports from
      Excel or CSV with a preview of every row, and the free plan takes ${freeRfqs} RFQs a month with no card
      and no trial clock.</li>
      <li><strong>You still want the paperwork after the win.</strong> A won quote gets a work order
      number, a <a class="link" href="${href(ctx, "/job-traveler-software")}">job traveler</a>, the shop's
      <a class="link" href="${href(ctx, "/machine-shop-lead-time")}">load and lead times</a>, a packing slip,
      a <a class="link" href="${href(ctx, "/certificate-of-conformance-software")}">certificate of
      conformance</a>, a <a class="link" href="${href(ctx, "/first-article-inspection-software")}">first
      article draft</a> and a <a class="link" href="${href(ctx, "/quickbooks-invoices-from-quotes")}">QuickBooks
      invoice file</a>.</li>
      <li><strong>You run MRPeasy already and only want faster quotes.</strong> Price in ${SITE_NAME} and
      enter the won job in MRPeasy. There is no MRPeasy connection, so that step is by hand; say so before
      you count on it.</li>
    </ul>

    <h2>Questions to ask before buying MRP software for a job shop</h2>
    <ol>
      <li>How do we quote a drawing we have never made: what has to exist in the system before it gives a
      price?</li>
      <li>How many people need a login, and what does that cost once the shop grows?</li>
      <li>Which of our problems does it fix in the first month: quoting, scheduling or stock?</li>
      <li>Can we export our items, routings, rates and quote history if we leave?</li>
      <li>If quoting is the main pain, is there a smaller tool that fixes that first?</li>
    </ol>
    <p>Other options, a spreadsheet, Paperless Parts, QuotedPart, JobBOSS² and ProShop among them, with
    their published prices: <a class="link" href="${href(ctx, "/compare")}">machine shop quoting software
    compared</a>. Before any tool can quote well it needs your real rates:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop hourly
    rate</a>.</p>
    <p class="fineprint">MRPeasy is a trademark of its owner. ${PUBLISHER} is not affiliated with MRPeasy,
    and this page is not endorsed by it. Its column quotes or summarises MRPeasy's public pages on the date
    given and may be out of date; tell us at
    <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> if anything is wrong and we will
    fix it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote last month's RFQs and compare", open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * /e2-shop-system-alternative: for an E2 shop (E2 Shop System, E2 SHOP, E2 MFG) deciding what comes next.
 * Every statement about E2 and JobBOSS\u00b2 is from ECI's own pages (./e2-alternative, with the date read);
 * the page never says E2 is discontinued, because ECI does not say so, and it says plainly when staying
 * on E2 or moving to JobBOSS\u00b2 or another ERP is the better choice.
 */
export function e2AlternativePage(ctx: RenderContext): Html {
  const { open, paidPlans } = ctx.launch;
  const from = formatUsd(Math.min(...PLANS.map((p) => p.monthlyPrice)));
  const freeRfqs = EARLY_ACCESS_PLAN.rfqsPerMonth;
  const features = E2_MFG_FEATURES;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Compare</p>
    <h1>An E2 Shop System alternative: what to do while ECI moves shops to JobBOSS\u00b2</h1>
    <p class="lead">E2 is a job-shop ERP: quoting, scheduling, purchasing, shipping and accounting in one.
    Since ECI bought Shoptech in 2020, its own pages call JobBOSS\u00b2 the go-forward ERP for job
    shops and list E2 MFG as for existing customers. If your E2 contract is coming up, here is where E2
    stands, from ECI's own pages, the three ways shops go from here, and where ${SITE_NAME}, a quoting
    tool rather than an ERP, fits.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Where E2 stands, from ECI's own pages</h2>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Each row is from the ECI page it names, read ${E2_READ}. ECI's pages
        do not say E2 will stop being supported, and neither do we; ask ECI for the dates that apply to
        your contract.</caption>
        <thead>
          <tr><th scope="col">When</th><th scope="col">What ECI's page says</th></tr>
        </thead>
        <tbody>
          ${E2_FACTS.map(
            (f) => html`<tr>
            <th scope="row">${f.when}</th>
            <td>${f.fact}<br><span class="fineprint">(<a class="link" href="${E2_SOURCES[f.source].url}" rel="nofollow">${E2_SOURCES[f.source].label}</a>, read ${E2_READ})</span></td>
          </tr>`,
          )}
        </tbody>
      </table>
    </div>

    <h2>Three ways E2 shops go from here</h2>
    <ol>
      <li><strong>Stay on E2.</strong> ECI's E2 MFG page still offers customer support, and
      <a class="link" href="${E2_SOURCES.events.url}" rel="nofollow">${E2_SOURCES.events.label}</a> list E2
      MFG next to JobBOSS\u00b2. If E2 runs your shop well, nothing on ECI's pages says you
      must move this year. Ask ECI in writing how long your edition will get updates and support.</li>
      <li><strong>Move to JobBOSS\u00b2.</strong> ECI calls it its go-forward ERP for job shops, combining
      JobBOSS and E2 SHOP, and ECI runs migration webinars for it. It is a full ERP with its own price and
      implementation; <a class="link" href="${href(ctx, "/jobboss-alternative")}">JobBOSS\u00b2 and
      ${SITE_NAME} side by side</a>, from ECI's pages, covers that.</li>
      <li><strong>Move to another ERP, or split quoting off first.</strong> Other shop ERPs, such as
      <a class="link" href="${href(ctx, "/proshop-alternative")}">ProShop</a>, sell to the same shops. Some
      shops take the change as the moment to fix the slowest step, quoting, with a smaller tool, and pick
      the ERP afterwards without a backlog of RFQs waiting on it.</li>
    </ol>

    <h2>What E2 does that ${SITE_NAME} does not</h2>
    <p>ECI's E2 MFG page says it includes ${features.slice(0, -1).join(", ")} and ${features[features.length - 1]},
    with advanced scheduling, data analysis and multi-level bills of materials
    (<a class="link" href="${E2_SOURCES.mfg.url}" rel="nofollow">${E2_SOURCES.mfg.label}</a>, read ${E2_READ}).
    ${SITE_NAME} is not an ERP. It has no accounting, purchasing, inventory, scheduling board or
    multi-level bills of materials, and it does not replace E2 for running the shop. It is not for CUI or
    export-controlled drawings.</p>

    <h2>Where ${SITE_NAME} fits</h2>
    <ul>
      <li><strong>Quotes priced from your own rates.</strong> Machine and labor rates, set-up and cycle
      times, quantity breaks, outside services, material, minimums and markups, every price shown line by
      line. Your <a class="link" href="${href(ctx, "/machine-shop-rate-spreadsheet")}">rate
      spreadsheet</a> imports from Excel or CSV with a preview of every row, so if you can get your rates out
      of E2 into a spreadsheet, you can quote from them the day you sign up.</li>
      <li><strong>The paperwork after the win.</strong> A won quote gets a work order number, a
      <a class="link" href="${href(ctx, "/job-traveler-software")}">job traveler</a>, the shop's
      <a class="link" href="${href(ctx, "/machine-shop-lead-time")}">load and lead times</a>, a packing slip,
      a <a class="link" href="${href(ctx, "/certificate-of-conformance-software")}">certificate of
      conformance</a> and a <a class="link" href="${href(ctx, "/quickbooks-invoices-from-quotes")}">QuickBooks
      invoice file</a>, enough for a small shop that keeps its books in QuickBooks.</li>
      <li><strong>Follow-up and win rates.</strong>
      <a class="link" href="${href(ctx, "/quote-follow-up-software")}">Follow-up reminders</a> and a
      <a class="link" href="${href(ctx, "/quote-win-rate-tracking")}">win/loss page</a>.</li>
      <li><strong>A published price.</strong> Free for up to ${freeRfqs} RFQs a month with no card; paid
      plans from ${from} a month${paidPlans ? "" : " (not on sale yet)"}, sized by RFQs quoted, not by users.
      See the <a class="link" href="${href(ctx, "/pricing")}">pricing page</a>.</li>
      <li><strong>Alongside E2, if you stay.</strong> Price in ${SITE_NAME} and key the won job into E2.
      There is no E2 connection, so that step is by hand; count it before you decide.</li>
    </ul>

    <h2>Before you sign anything, get these from ECI or any vendor</h2>
    <ol>
      <li>How long will our E2 edition get updates and support, in writing?</li>
      <li>What does moving to JobBOSS\u00b2 cost for our users: licence, migration, training and the
      yearly fee after the first year?</li>
      <li>Which of our E2 records move across (customers, parts, routings, rates, open jobs, quote history),
      and which we re-key?</li>
      <li>Can we export everything to plain files, now and if we leave later?</li>
      <li>Who on our side does the work during the migration, and how long are we running two systems?</li>
    </ol>
    <p>Other options, a spreadsheet, Paperless Parts, QuotedPart, JobBOSS\u00b2 and ProShop among them,
    with their published prices: <a class="link" href="${href(ctx, "/compare")}">machine shop quoting
    software compared</a>. Before any tool quotes well it needs your real rates:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop hourly
    rate</a>.</p>
    <p class="fineprint">E2, E2 Shop System, E2 SHOP, E2 MFG, JobBOSS\u00b2 and Shoptech are trademarks of
    their owners. ${PUBLISHER} is not affiliated with ECI Software Solutions, and this page is not endorsed
    by it. Its statements about E2 and JobBOSS\u00b2 quote or summarise ECI's public pages on the date
    given and may be out of date; tell us at
    <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> if anything is wrong and we will
    fix it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote last month's RFQs from your E2 rates", open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at a search estimators and owners make ("machine shop hourly rate", "how to calculate
 * CNC shop rate"). Method only: every figure is from the made-up shop in ./shop-rate, computed there,
 * and labelled as made up. No industry averages are quoted, since we have no source we can cite for them.
 */
export function shopRatePage(ctx: RenderContext): Html {
  const e = EXAMPLE;
  const r = shopRate(e);
  const tended = shopRate({ ...e, machinesPerOperator: 2 });
  const naive = shopRate({ ...e, billableHoursPerYear: e.paidHoursPerYear });
  const pct = (f: number) => `${Math.round(f * 100)}%`;
  const pct1 = (f: number) => `${Math.round(f * 10000) / 100}%`;
  const byHours = UTILISATION_HOURS.map((h) => ({
    h,
    r: shopRate({ ...e, billableHoursPerYear: h }),
  }));
  const rows: [string, string, string][] = [
    [
      "Machine ownership",
      `(${usd(e.machinePrice, false)} − ${usd(e.resaleValue, false)} resale) ÷ ${e.yearsOfUse} years`,
      `${usd(r.ownershipPerYear, false)} a year`,
    ],
    [
      "Running the machine",
      "maintenance, tooling, coolant, power",
      `${usd(e.runningCostPerYear, false)} a year`,
    ],
    [
      "Its share of overhead",
      "rent, insurance, office, software",
      `${usd(e.overheadSharePerYear, false)} a year`,
    ],
    [
      "Machine and overhead",
      `${usd(r.machineAndOverheadPerYear, false)} ÷ ${e.billableHoursPerYear.toLocaleString("en-US")} billable hours`,
      `${usd(r.machinePerBillableHour)} an hour`,
    ],
    [
      "Operator, per paid hour",
      `${usd(e.operatorWage)} wage + ${pct(e.laborBurden)} taxes, insurance and benefits`,
      `${usd(r.operatorPerPaidHour)} an hour`,
    ],
    [
      "Operator, per billable hour",
      `${usd(r.operatorPerPaidHour)} × ${e.paidHoursPerYear.toLocaleString("en-US")} paid ÷ ${e.billableHoursPerYear.toLocaleString("en-US")} billable`,
      `${usd(r.operatorPerBillableHour)} an hour`,
    ],
    [
      "Cost of a billable hour",
      "machine and overhead + operator",
      `${usd(r.costPerBillableHour)} an hour`,
    ],
    [
      `Rate at a ${pct(e.margin)} margin`,
      `${usd(r.costPerBillableHour)} ÷ (1 − ${e.margin})`,
      `${usd(r.rateAtMargin)} an hour`,
    ],
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to work out a machine shop hourly rate</h1>
    <p class="lead">The hourly rate on a quote has to pay for the machine, the operator, the building and a
    profit, out of the hours a customer actually pays for. Here is a method that starts from your own
    books, a worked example, and the mistakes that make a rate too low.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in five steps</h2>
    <ol>
      <li><strong>What the machine costs you each year.</strong> Take the installed price, subtract what you
      expect to sell it for, and divide by the years you will run it. Add a year of maintenance, tooling,
      coolant and power for that machine. If you financed it, the interest belongs here too. Power is
      hours run × average draw in kW (well under the nameplate) × your price per kWh; the US average
      commercial price was ${US_COMMERCIAL_POWER_CENTS.value}¢ in September 2026
      (<a class="link" href="${US_COMMERCIAL_POWER_CENTS.url}" rel="nofollow">${US_COMMERCIAL_POWER_CENTS.label}</a>,
      read ${US_COMMERCIAL_POWER_CENTS.read}), and states differ a lot, so use your own bill.</li>
      <li><strong>Its share of overhead.</strong> Rent, insurance, utilities, the office, the estimator, software
      and everything else that does not belong to one machine, split across your machines. Splitting by
      floor space or by the hours each runs is fairer than an even split when machines differ a lot.</li>
      <li><strong>Billable hours, honestly counted.</strong> Not the hours the doors are open: the hours the
      machine spends on work a customer pays for. Setups you don't charge, maintenance, prove-outs, scrap
      remakes and idle time all come out. Your job records are the best source; a guess here moves the
      rate more than any other number.</li>
      <li><strong>The operator.</strong> Wage plus payroll taxes, workers' comp, insurance and benefits gives
      the cost of a paid hour. The employer's Social Security and Medicare alone are
      ${pct1(EMPLOYER_FICA.value)} of wages (<a class="link" href="${EMPLOYER_FICA.url}" rel="nofollow">${EMPLOYER_FICA.label}</a>,
      read ${EMPLOYER_FICA.read}); your payroll reports give the rest as a percentage. The operator is paid for more hours than the machine bills, so spread the
      whole paid year over the billable hours. One operator tending two machines splits that cost between them.</li>
      <li><strong>Add the profit.</strong> Divide the cost of a billable hour by one minus your margin. A 20%
      margin means dividing by 0.8, which is not the same as adding 20%.</li>
    </ol>

    <h2>A worked example</h2>
    <p>One 3-axis mill, one operator, one shift. <strong>Every number here is made up to show the
    arithmetic</strong>; they are not typical figures for any region or trade. Use your own.</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Made-up shop: ${e.paidHoursPerYear.toLocaleString("en-US")} paid operator hours, of which the mill bills ${e.billableHoursPerYear.toLocaleString("en-US")} (${pct(r.utilisation)}).</caption>
        <thead><tr><th scope="col">Line</th><th scope="col">Worked out as</th><th scope="col">Amount</th></tr></thead>
        <tbody>
          ${rows.map((row) => html`<tr><th scope="row">${row[0]}</th><td>${row[1]}</td><td>${row[2]}</td></tr>`)}
        </tbody>
      </table>
    </div>
    <p>Two variations on the same shop show which inputs matter most:</p>
    <ul>
      <li>If the operator tends two such mills, each mill carries half the operator and its cost falls from
      ${usd(r.costPerBillableHour)} to ${usd(tended.costPerBillableHour)} an hour.</li>
      <li>Divide by every paid hour instead of billable hours (the common shortcut of about 2,000 hours a
      year) and the cost comes out at ${usd(naive.costPerBillableHour)} an hour: ${usd(r.costPerBillableHour - naive.costPerBillableHour)} an hour short, on every hour you bill.</li>
    </ul>

    <h2>Utilization moves the rate most</h2>
    <p>The same made-up mill and costs, billing more or fewer of the operator's ${e.paidHoursPerYear.toLocaleString("en-US")} paid hours:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Only billable hours change; the margin stays ${pct(e.margin)}.</caption>
        <thead><tr><th scope="col">Billable hours</th><th scope="col">Utilization</th><th scope="col">Cost an hour</th><th scope="col">Rate at ${pct(e.margin)} margin</th></tr></thead>
        <tbody>
          ${byHours.map(
            ({ h, r: v }) =>
              html`<tr><th scope="row">${h.toLocaleString("en-US")}${h === e.billableHoursPerYear ? " (the example)" : ""}</th><td>${pct(v.utilisation)}</td><td>${usd(v.costPerBillableHour)}</td><td>${usd(v.rateAtMargin)}</td></tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>Almost every cost is fixed for the year, so each hour you cannot bill is paid for by the hours you
    can. A rate set for a busy year loses money in a slow one; set it on the utilization your job records
    show, and rework it when the backlog changes.</p>

    <h2>Mistakes that make a rate too low</h2>
    <ul>
      <li><strong>Counting open hours as billable.</strong> The step above: the rate is only as good as the
      billable-hours figure, so check it against last year's jobs.</li>
      <li><strong>One rate for every machine.</strong> A 5-axis machine and a manual lathe cost very different
      amounts to own. A blended rate overprices the simple work you lose and underprices the complex work
      you win.</li>
      <li><strong>Mixing up margin and markup.</strong> In the example a 20% markup gives
      ${usd(r.rateAtSameMarkup)} an hour, a 20% margin ${usd(r.rateAtMargin)}. Decide which one your
      targets mean.</li>
      <li><strong>Leaving setup in the hourly rate.</strong> Setup time is real machine time. Charging it as its
      own line, or at its own rate, keeps small runs from being priced like large ones.</li>
      <li><strong>Never revisiting it.</strong> Wages, rent and power change. Rework the rate when they do,
      and at least once a year.</li>
    </ul>

    <h2>Where the rate goes next</h2>
    <p>A rate is half of a quote; the other half is how long the part takes
    (<a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote a machining job</a>,
    with this rate in a worked example). In ${SITE_NAME} each machine
    on your rate card has its own hourly rate and, if you want one, a separate setup rate. A quote line is
    then the time on each machine at that machine's rate, plus material, outside processes, minimums and
    your markup, with every figure showing the rate it used. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a> or import your
    existing rate sheet from a spreadsheet.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax or financial
    advice; your accountant can tell you how depreciation, financing and overhead are treated in your own
    books, and those may differ from the simple straight-line figures used here.</p>
  </div>
</section>
${ctaBand(ctx, "Put your rates on a rate card", ctx.launch.open ? "The Early access plan is free and needs no card. Enter each machine's rate once and quote real RFQs from it." : "Early access is free and asks only about your shop.")}`;
}

export interface Faq {
  q: string;
  a: string;
}

/** The FAQ for a launch state (the page and its FAQPage JSON-LD are built from the same list). */
export function faqs(launch: Launch): readonly Faq[] {
  const from = formatUsd(Math.min(...PLANS.map((p) => p.monthlyPrice)));
  if (!launch.open) return [CLOSED_TODAY, ...CORE_FAQS(launch), CLOSED_ERP, closedCost(from), WHO];
  return [openToday(launch), ...CORE_FAQS(launch), openErp(launch), openCost(launch, from), WHO];
}

const CLOSED_TODAY: Faq = {
  q: `Can I use ${SITE_NAME} today?`,
  a: `It's in development. Shops can request free early access and try it on their own RFQs as it comes together; there's nothing to buy yet.`,
};

function openToday(launch: Launch): Faq {
  return {
    q: `Can I use ${SITE_NAME} today?`,
    a: `Yes. Sign up free at ${appLink(launch, "/sign-up")}. The Early access plan covers up to ${EARLY_ACCESS_PLAN.rfqsPerMonth} RFQs a month for ${EARLY_ACCESS_PLAN.seats} people, with no card. It prices the parts you enter, and what it measures from STEP, IGES, STL and DXF files, from your rate card, builds the quote PDF, emails it when your estimator sends it, and keeps the won/lost log.${launch.aiReading ? "" : ` ${AI_OFF}`}`,
  };
}

const CLOSED_ERP: Faq = {
  q: "Does it connect to my ERP or quoting system?",
  a: "Not yet. At first you'll download the quote or copy it across. Tell us which system you use on the early-access form; that decides which connection gets built first.",
};

function openErp(_launch: Launch): Faq {
  return {
    q: "Does it connect to my ERP or quoting system?",
    a: `Not yet in the hosted app: download the quote PDF or copy it across. A QuickBooks Online connection, which turns a won quote into an invoice, is built and switches on once Intuit approves it. Tell us which system you use at ${CONTACT_EMAIL}; that decides what gets connected next.`,
  };
}

function closedCost(from: string): Faq {
  return {
    q: "What will it cost?",
    a: `Early access is free. Proposed plans start at ${from} a month, priced from what it costs to run. Nobody is moved onto a paid plan without choosing it.`,
  };
}

function openCost(launch: Launch, from: string): Faq {
  return {
    q: "What does it cost?",
    a: `The Early access plan is free, with no card. Paid plans start at ${from} a month, priced from what it costs to run${launch.paidPlans ? "" : "; they are not on sale yet"}. Nobody is moved onto a paid plan without choosing it.`,
  };
}

const WHO: Faq = {
  q: "Who is building it?",
  a: `${PUBLISHER}, a small software company that also makes Grant Autopilot for nonprofits.`,
};

const CORE_FAQS = (launch: Launch): Faq[] => [
  {
    q: "Does the AI decide my prices?",
    a: "No. Prices come only from the rates, minimums and markups you set. The AI reads the RFQ and drawings and proposes setups and cycle times with its reasoning shown; your estimator accepts or corrects them, and the dollar math is plain arithmetic on your rate table.",
  },
  {
    q: "How does it price material: by weight, by the bar or by the foot?",
    a: "Whichever way you buy it. Each material on your rate table is priced by weight (your price per lb or per cwt and density, plus scrap), by the stock piece (a sheet or a cut blank), or by length for bar, tube and extrusion: your price per foot or per metre, a cut allowance for kerf and facing, and, if you buy in fixed bars, the bar length and remnant, so a line is charged the whole bars its parts need. You can import these from your supplier's price list as a spreadsheet: before you save, each row shows its price change and the open quotes priced at the old price, and the supplier and the list's date are kept in each price's history. A price per cwt or per metre is kept exactly as your supplier quotes it, so $412.50/cwt prices at $4.125/lb, not a rounded $4.13.",
  },
  {
    q: "What does it read?",
    a: `${launch.aiReading ? "" : "The STEP, IGES, STL and DXF measurements work today; reading email text and PDF drawings with AI is not switched on in the hosted app yet. "}RFQ email text and PDF drawings, including scans, plus STEP and DXF files. A STEP solid gives the blank size and, with your machine's measured removal rate, a roughing time; with your seconds per hole and, if you enter one, your drill feed for each hole's depth, a drilling time that counts a counterbored hole once, flags holes deeper than 3× their diameter and leaves bores over 1 in to you; tick which hole sizes are threaded and, with your seconds per tapped hole, it adds a tapping time. A DXF flat pattern gives a laser, waterjet or plasma cutting time from its cut length and pierces at your cut speed (one per machine, or your own speed for each material and thickness from your cut charts), and a press-brake time from its bend lines; on a material sold by the sheet, with your sheet size and nest gap, it counts how many flat blanks fit on one sheet (a rectangular nest, so a nesting program may fit more, never fewer). An IGES solid gives the blank size and hole locations like a STEP file (no volume: send STEP for that). An STL mesh gives its size and, when closed, its volume; an STL carries no units, so your estimator picks millimetres or inches. Native SolidWorks files are not measured yet.`,
  },
  {
    q: "What happens when a drawing is unclear?",
    a: "The value is flagged for your estimator with the drawing page it came from. It is never filled in with a guess.",
  },
  {
    q: "Will it send quotes to my customers?",
    a: "No. Your estimator reviews and approves every quote and sends it themselves: by email from the app, as a PDF, or copied into your own email or ERP.",
  },
  {
    q: "Will you use my drawings to train AI models?",
    a: "No. Your drawings, rates and quotes are used only to quote for your shop. They are never used to train AI models and never shared with another shop.",
  },
  {
    q: "Can I send CUI or export-controlled (ITAR/EAR) drawings?",
    a: "Not during early access: it isn't set up for controlled data. Use it only for commercial RFQs. The page for CMMC-conscious shops explains why.",
  },
];

export function faqPage(ctx: RenderContext): Html {
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>FAQ</p>
    <h1>Frequently asked questions</h1>
  </div>
</section>
<section class="band">
  <div class="container narrow faq">
    ${faqs(ctx.launch).map((f) => html`<details><summary>${f.q}</summary><p>${f.a}</p></details>`)}
    <p>Something else? Email <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>
  </div>
</section>
${ctaBand(ctx, "Try it on your own RFQs", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free while it's in development.")}`;
}

export interface EarlyAccessState {
  errors?: FieldErrors;
  values?: FormValues;
}

export function earlyAccessPage(ctx: RenderContext, state: EarlyAccessState = {}): Html {
  const errors = state.errors ?? {};
  const v = state.values ?? {};
  const errorCount = Object.keys(errors).length;
  const err = (field: keyof FieldErrors) =>
    errors[field] ? html`<p class="field-error" id="${field}-error">${errors[field]}</p>` : "";
  const aria = (field: keyof FieldErrors) =>
    errors[field] ? html` aria-invalid="true" aria-describedby="${field}-error"` : "";
  const selected = (current: string | undefined, value: string) =>
    current === value ? html` selected` : "";
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Early access</p>
    <h1>Try ${SITE_NAME} on your own RFQs</h1>
    <p class="lead">Free while it's in development, up to ${EARLY_ACCESS_PLAN.rfqsPerMonth} RFQs a month.
    Tell us about your shop and we'll be in touch by email as places open. Please don't attach drawings
    here.</p>
  </div>
</section>
<section class="band">
  <div class="container narrow">
    ${
      errorCount > 0
        ? html`<div class="alert" role="alert"><h2>Please fix ${errorCount === 1 ? "one thing" : `${errorCount} things`}</h2>
      <ul>${Object.entries(errors).map(([k, m]) => html`<li><a href="#${k === "processes" ? "processes-milling" : k}">${m}</a></li>`)}</ul></div>`
        : ""
    }
    <form class="form" method="post" action="${href(ctx, "/api/early-access")}" novalidate>
      <div class="field">
        <label for="name">Your name</label>
        <input id="name" name="name" autocomplete="name" required maxlength="${LIMITS.name}" value="${v.name ?? ""}"${aria("name")}>
        ${err("name")}
      </div>
      <div class="field">
        <label for="email">Work email</label>
        <input id="email" name="email" type="email" autocomplete="email" required maxlength="${LIMITS.email}" value="${v.email ?? ""}"${aria("email")}>
        ${err("email")}
      </div>
      <div class="field">
        <label for="shop">Shop or company</label>
        <input id="shop" name="shop" autocomplete="organization" required maxlength="${LIMITS.shop}" value="${v.shop ?? ""}"${aria("shop")}>
        ${err("shop")}
      </div>
      <div class="field">
        <label for="role">Your role</label>
        <select id="role" name="role" required${aria("role")}>
          <option value="">Choose one</option>
          ${Object.entries(ROLES).map(([k, label]) => html`<option value="${k}"${selected(v.role, k)}>${label}</option>`)}
        </select>
        ${err("role")}
      </div>
      <fieldset class="field"${aria("processes")}>
        <legend>What do you quote? <span class="hint">Choose all that apply.</span></legend>
        ${Object.entries(PROCESSES).map(
          ([k, label]) =>
            html`<label class="choice"><input type="checkbox" id="processes-${k}" name="processes" value="${k}"${v.processes?.includes(k) ? html` checked` : ""}> ${label}</label>`,
        )}
        ${err("processes")}
      </fieldset>
      <div class="field">
        <label for="rfqsPerWeek">RFQs per week, roughly</label>
        <select id="rfqsPerWeek" name="rfqsPerWeek" required${aria("rfqsPerWeek")}>
          <option value="">Choose one</option>
          ${Object.entries(RFQ_VOLUMES).map(([k, label]) => html`<option value="${k}"${selected(v.rfqsPerWeek, k)}>${label}</option>`)}
        </select>
        ${err("rfqsPerWeek")}
      </div>
      <div class="field">
        <label for="quotingToday">How do you quote today? <span class="hint">Optional. A spreadsheet, your ERP, by hand…</span></label>
        <input id="quotingToday" name="quotingToday" maxlength="${LIMITS.quotingToday}" value="${v.quotingToday ?? ""}"${aria("quotingToday")}>
        ${err("quotingToday")}
      </div>
      <div class="field">
        <label for="notes">Anything else? <span class="hint">Optional. What would make this worth it for you?</span></label>
        <textarea id="notes" name="notes" rows="4" maxlength="${LIMITS.notes}"${aria("notes")}>${v.notes ?? ""}</textarea>
        ${err("notes")}
      </div>
      <div class="hp" aria-hidden="true">
        <label for="website">Leave this empty</label>
        <input id="website" name="website" tabindex="-1" autocomplete="off">
      </div>
      <div class="field">
        <label class="choice"><input type="checkbox" id="consent" name="consent" value="yes" required${v.consent ? html` checked` : ""}${aria("consent")}> ${CONSENT_TEXT}</label>
        ${err("consent")}
      </div>
      <p class="fineprint">We store what you enter here to contact you about early access and to decide
      what to build. See the <a class="link" href="${href(ctx, "/privacy")}">privacy notice</a>.</p>
      <p><button class="btn btn-primary" type="submit">Request early access</button></p>
    </form>
  </div>
</section>`;
}

export function thanksPage(ctx: RenderContext): Html {
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Early access</p>
    <h1>Thanks, your request is in</h1>
    <p class="lead">A person reads every request. We'll email you as early-access places open, starting
    with shops whose RFQs match what ${SITE_NAME} can read today. You won't be added to any other list.</p>
    <p>Changed your mind, or want your details removed? Email
    <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.</p>
    <p class="actions"><a class="btn btn-secondary" href="${href(ctx, "/how-it-works")}">Read how it works</a></p>
  </div>
</section>`;
}

export function privacyPage(ctx: RenderContext): Html {
  if (ctx.launch.open) return sitePrivacyPage(ctx);
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Privacy</p>
    <h1>Early-access privacy notice</h1>
    <p class="lead">This covers the early-access form only. ${SITE_NAME} itself will have its own terms
    and privacy policy before anyone uploads a drawing.</p>
  </div>
</section>
<section class="band">
  <div class="container narrow prose">
    <h2>What we store</h2>
    <p>What you type into the form: your name, work email, shop name, role, the kinds of work you quote,
    roughly how many RFQs you get, how you quote today and any notes, plus the version of the consent
    wording you saw and when you sent it. To limit abuse we also keep a one-way hash of your IP address,
    never the address itself.</p>
    <h2>Why</h2>
    <p>To contact you about early access and to decide what to build first. Nothing else: no newsletter,
    no sharing, no selling.</p>
    <h2>Who can see it</h2>
    <p>Only the people who run ${SITE_NAME} can see the list of requests: your name, email address, the
    page you sent the form from, and the date. Each time they view it, that view is logged.</p>
    <h2>Where</h2>
    <p>In a database on Cloudflare, which hosts this site. The site sets no tracking cookies; its only
    third-party script is Cloudflare's cookieless Web Analytics, which counts visits.</p>
    <h2>How long, and how to remove it</h2>
    <p>Until early access ends or you ask us to delete it, whichever comes first. Email
    <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> from the address you signed up with
    and we'll delete your request.</p>
    <h2>Who we are</h2>
    <p>${PUBLISHER}.</p>
  </div>
</section>`;
}

/** The open site has no forms: it stores nothing, and the app's own policy covers the app. */
function sitePrivacyPage(ctx: RenderContext): Html {
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Privacy</p>
    <h1>Site privacy notice</h1>
    <p class="lead">These pages have no forms and set no cookies, so they store nothing that identifies
    you. Visits are counted by cookieless Cloudflare Web Analytics.</p>
  </div>
</section>
<section class="band">
  <div class="container narrow prose">
    <h2>The app has its own policy</h2>
    <p>When you sign up, ${SITE_NAME} stores your account, your shop's rates, RFQs, files and quotes. What
    it keeps, why and for how long is in its
    <a class="link" href="${appLink(ctx.launch, "/legal/privacy")}">privacy policy</a>, alongside the
    <a class="link" href="${appLink(ctx.launch, "/legal/terms")}">terms of service</a>.</p>
    <h2>Hosting</h2>
    <p>The site is served by Cloudflare, which, like any web host, sees the requests your browser
    makes to it.</p>
    <h2>Visit counts</h2>
    <p>Like the rest of marisstella.app, these pages load Cloudflare Web Analytics, which counts page
    views, the page you came from and how fast pages load. It sets no cookies and keeps no identifier for
    you, so the counts are aggregate. Blocking scripts from <code>static.cloudflareinsights.com</code>
    stops it and the pages still work. The site's
    <a class="link" href="https://marisstella.app/privacy/">privacy policy</a> has the details.</p>
    <h2>Earlier early-access requests</h2>
    <p>If you asked for early access through an earlier form and want your request deleted, email
    <a class="link" href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> from the address you used.</p>
    <h2>Who we are</h2>
    <p>${PUBLISHER}.</p>
  </div>
</section>`;
}

/**
 * A guide aimed at the search estimators and owners make when they start quoting or doubt their
 * quotes ("how to quote CNC machining", "machining quote formula", "how to price a machined part").
 * Method plus one made-up job, priced in ./quote-example to the cent the app's engine gives (checked
 * by apps/jobshop-quote/test/unit/site-quote-example.test.ts). No industry figures are quoted.
 */
export function quoteGuidePage(ctx: RenderContext): Html {
  const e = QUOTE_EXAMPLE;
  const r = priceExample(e);
  const [one, ten, hundred] = r.breaks;
  if (!one || !ten || !hundred)
    throw new Error("the quoting guide example quotes three quantities");
  const noFallout = priceExample({ ...e, falloutBps: 0 });
  const hundredNoFallout = noFallout.breaks[2];
  if (!hundredNoFallout) throw new Error("the quoting guide example quotes three quantities");
  const rate = usdCents(e.hourlyRateCents);
  const pctBps = (bps: number) => `${bps / 100}%`;
  const lines: [string, (b: (typeof r.breaks)[number]) => string][] = [
    ["Parts started", (b) => b.starts.toLocaleString("en-US")],
    ["Material", (b) => usdCents(b.materialCents)],
    ["Setup", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Anodize (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const setupShare = (b: (typeof r.breaks)[number]) =>
    `${Math.round((b.setupCents / b.quantity / b.unitPriceCents) * 100)}%`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote a CNC machining job</h1>
    <p class="lead">A machining quote is a handful of numbers added up the same way every time: material,
    setup, run time, outside processes and your markup, priced at each quantity the customer asks for.
    Here is the method, a worked example at 1, 10 and 100 parts, and the mistakes that lose money on jobs
    you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the RFQ for what changes the price.</strong> Material and temper, quantities,
      tolerances tighter than your usual, finishes and platings, certifications, inspection reports and the
      delivery date. Anything missing is a question to the customer, not a guess.</li>
      <li><strong>Price the material from the blank, not the part.</strong> Size the stock you will
      actually cut: the part's envelope plus facing and clamping allowance, rounded to a size you can buy.
      Weight times price per pound, plus a share for saw kerf and drop, or the price of a whole bar or
      plate when that is how you buy it. Keep the supplier's minimum charge. (The
      <a class="link" href="${href(ctx, "/machining-material-cost")}">material cost guide</a> works one
      part through all four ways of buying stock.)</li>
      <li><strong>List the operations and time each one.</strong> For each setup, the minutes to load the
      program, set work offsets, touch off tools and run a first article; for each part, the cycle time
      plus loading and deburring. Programming is real time too: count it once per job as a setup-only
      operation. To build the cycle time up from feeds, removal rate and holes, see
      <a class="link" href="${href(ctx, "/how-to-estimate-cnc-machining-time")}">how to estimate CNC
      machining time</a>.</li>
      <li><strong>Price time at that machine's rate.</strong> Setup minutes ÷ 60 × rate once per lot, cycle
      minutes ÷ 60 × rate for every part started. A rate built from your own costs is the foundation
      (<a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work one out</a>).</li>
      <li><strong>Add outside processes with their lot minimums.</strong> Anodize, plating, heat treat and
      passivation vendors usually charge per part with a minimum per batch, and for small lots the minimum
      is the price.</li>
      <li><strong>Plan for scrap, add markup, and quote every quantity.</strong> Start enough parts to ship
      the order good, add your markup on material and purchased services, apply a minimum per line, and
      repeat the whole sum at each quantity break, since setup and minimums spread differently at each.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName} in ${e.materialName}, two milling setups and a deburr, anodized by a vendor.
    <strong>Every number here is made up to show the arithmetic</strong>; they are not typical prices,
    times or rates for any region or trade. Use your own.</p>
    <ul>
      <li><strong>Blank:</strong> ${e.blank.lengthIn} × ${e.blank.widthIn} × ${e.blank.thicknessIn} in
      at ${e.densityLbPerIn3} lb/in³ = ${r.blankWeightLb.toFixed(2)} lb, at ${usdCents(e.pricePerLbCents)}
      a pound plus ${pctBps(e.scrapBps)} for kerf and facing, with a ${usdCents(e.materialMinChargeCents)}
      minimum.</li>
      <li><strong>Time on the ${e.machineName}</strong> at ${rate} an hour (the rate the
      <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">hourly rate guide</a> works out,
      profit included, so labor carries no further markup):
        <ul>
          ${e.operations.map(
            (o) =>
              html`<li>${o.label}: ${o.setupMinutes} min setup, ${o.cycleMinutesPerPart} min per part</li>`,
          )}
        </ul>
        ${r.setupMinutes} setup minutes for the lot and ${r.cycleMinutesPerPart} minutes per part.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>Fallout:</strong> ${pctBps(e.falloutBps)} of parts started are expected to scrap, so
      each lot starts enough to ship the order good.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and on the outside service;
      a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up bracket at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} ${b.quantity === 1 ? "part" : "parts"}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>Setup is the price of a small order.</strong> The same ${usdCents(one.setupCents)} of
      setup is ${setupShare(one)} of the price of one part, ${setupShare(ten)} at ten and ${setupShare(hundred)}
      at a hundred. That is why the price each falls from ${usdCents(one.unitPriceCents)} to
      ${usdCents(ten.unitPriceCents)} to ${usdCents(hundred.unitPriceCents)}.</li>
      <li><strong>Minimums decide the small lots.</strong> At one and ten parts the anodizer's
      ${usdCents(e.finishingLotChargeCents)} lot minimum is the whole finishing charge, and one part's
      material is the ${usdCents(e.materialMinChargeCents)} minimum, not the few dollars the metal weighs.</li>
      <li><strong>Fallout is not free on small lots.</strong> At ${pctBps(e.falloutBps)} expected fallout,
      shipping one good part means starting ${one.starts}, and shipping a hundred means starting
      ${hundred.starts}. Leave fallout out and the hundred-part line comes to
      ${usdCents(hundredNoFallout.totalCents)} instead of ${usdCents(hundred.totalCents)}:
      ${usdCents(hundred.totalCents - hundredNoFallout.totalCents)} you would otherwise pay for yourself
      when the scrap happens.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Pricing from the finished part.</strong> The customer pays for the blank you cut, not the
      metal left in the part. Price the stock size you will buy.</li>
      <li><strong>Folding setup into the run rate.</strong> A per-part price that hides setup is right at one
      quantity only. Price setup once per lot and the breaks work out by themselves.</li>
      <li><strong>Forgetting the time that isn't cutting.</strong> Programming, first-article inspection,
      deburring, part marking and paperwork take machine or operator time on every job.</li>
      <li><strong>Quoting a reorder at the first order's price.</strong> A repeat job with a proven program
      and fixtures has less setup; a reorder at a smaller quantity may need a higher price each, not the old one.</li>
      <li><strong>No record of how the price was built.</strong> When a customer asks why the price changed,
      or a job loses money, the basis of every figure is what lets you answer. Keep it with the quote.</li>
      <li><strong>Never comparing quotes with actual jobs.</strong> Check the estimated hours against the
      traveler on jobs you win. Times that are always short are a rate problem in disguise.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} prices a quote line exactly this way. Your rate card holds each machine's hourly rate
    (and a setup rate if you use one), your materials by the pound, by the foot or by the stock piece,
    your finishing and outside services with their lot minimums, your markups and line minimum. The
    estimator enters the blank, the operations and their times, and the quantity breaks; the price at each
    break follows, every figure showing the rate it came from, and a line missing a time or a material is
    blocked rather than priced as if it were free. The example above is priced to the cent the app gives
    for the same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a> or
    <a class="link" href="${href(ctx, "/compare")}">compare it with other quoting software</a>. Laser,
    plasma or press-brake work: see <a class="link" href="${href(ctx, "/how-to-quote-sheet-metal")}">how to
    quote sheet metal and laser cut parts</a>; thick plate on a waterjet:
    <a class="link" href="${href(ctx, "/how-to-quote-waterjet-cutting")}">how to quote waterjet
    cutting</a>; plate on a plasma table:
    <a class="link" href="${href(ctx, "/how-to-quote-plasma-cutting")}">how to quote plasma
    cutting</a>; welded frames and fabrications:
    <a class="link" href="${href(ctx, "/how-to-quote-welding")}">how to quote welding jobs</a>; the burrs
    the machining leaves: <a class="link" href="${href(ctx, "/how-to-quote-deburring")}">how to quote
    deburring</a>. What to put on the quote you send, with a template to
    download: <a class="link" href="${href(ctx, "/machine-shop-quote-template")}">machine shop quote
    template</a>. A customer who needs the parts sooner:
    <a class="link" href="${href(ctx, "/how-to-price-a-rush-job")}">how to price a rush job</a>. Orders of
    one or two parts: <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">how to set a
    minimum charge</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax or
    financial advice, and the prices, times and rates in it are made up. Check every quote before you send
    it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next RFQ this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches fabrication shops make ("how to quote laser cutting", "sheet metal
 * quoting", "how to price sheet metal parts"). Method plus one made-up laser-cut, bent and
 * powder-coated bracket, priced in ./sheet-metal-example to the cent the app's DXF suggestions,
 * nester and costing engine give (apps/jobshop-quote/test/unit/site-sheet-metal-example.test.ts).
 * No industry figures are quoted.
 */
export function sheetMetalGuidePage(ctx: RenderContext): Html {
  const e = SHEET_EXAMPLE;
  const r = priceSheetExample(e);
  const [small, mid, large] = r.breaks;
  if (!small || !mid || !large)
    throw new Error("the sheet-metal guide example quotes three quantities");
  const blank = flatBlank(e);
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const lines: [string, (b: (typeof r.breaks)[number]) => string][] = [
    ["Parts started", (b) => b.starts.toLocaleString("en-US")],
    ["Sheets", (b) => b.sheets.toLocaleString("en-US")],
    ["Material", (b) => usdCents(b.materialCents)],
    ["Setup and programming", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Powder coat (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const lastSheetParts = large.starts - (large.sheets - 1) * e.partsPerSheet;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote sheet metal and laser cut parts</h1>
    <p class="lead">A sheet-metal quote comes from the flat pattern: how long the cut path is, how many
    times the head pierces, how many bends, and how many parts nest on a sheet you buy whole. Here is the
    method, a worked example at ${small.quantity}, ${mid.quantity} and ${large.quantity} parts, and the
    mistakes that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the RFQ for what changes the price.</strong> Material, gauge and finish,
      quantities, hardware to insert, weld or powder-coat requirements, flatness and tolerance callouts,
      certifications and the delivery date. A missing gauge or grade is a question to the customer, not a
      guess.</li>
      <li><strong>Measure the flat pattern.</strong> From the DXF: the blank's overall size, the total
      cut length (outline plus every hole and slot), the number of pierces (one per closed contour) and the
      bend lines. A STEP model of a bent part has to be unfolded first; quote from the flat.</li>
      <li><strong>Nest the blank and count sheets.</strong> How many blanks fit on the sheet size you
      stock at the gap your material needs. Material is the number of sheets the lot uses, bought whole,
      unless you have a real use for the remnant.</li>
      <li><strong>Time the cut at your own speed for that material and gauge.</strong> Cut minutes = cut
      length ÷ cutting speed, plus pierces × pierce time. Cutting speed changes several-fold with alloy
      and thickness, so one speed per machine is wrong for most parts; use your machine's cut chart.</li>
      <li><strong>Time the bends and the rest.</strong> Seconds per bend times the bends, a brake setup
      per lot, programming and nesting once per job, deburring and inspection per part, each at that
      machine's or bench's own rate.</li>
      <li><strong>Add outside processes, plan for scrap, add markup and quote every quantity.</strong>
      Powder coat and plating carry lot minimums; start enough parts to ship the order good; repeat the
      sum at each break, since sheets, setups and minimums spread differently at each.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName} in ${e.materialName}, laser cut, bent twice, deburred and powder coated by a vendor.
    <strong>Every number here is made up to show the arithmetic</strong>; they are not typical speeds,
    prices or rates for any machine, region or trade. Use your own.</p>
    <ul>
      <li><strong>Flat pattern</strong> (from the DXF): ${e.flat.widthIn} × ${e.flat.heightIn} in overall,
      ${e.flat.cutLengthIn} in of cut path, ${e.flat.pierceCount} pierces (the outline and six holes),
      ${e.flat.bendLines} bend lines. Rounded up to the next 1/8 in, the blank is ${blank.widthIn} ×
      ${blank.lengthIn} in.</li>
      <li><strong>Material:</strong> ${e.sheetDescription} at ${usdCents(e.sheetPriceCents)} a sheet. A
      rectangular nest at a ${e.sheet.gapIn} in gap fits ${e.partsPerSheet} blanks a sheet.</li>
      <li><strong>${machineName(e.laserMachine)}</strong> at ${rateOf(e.laserMachine)} an hour:
      ${e.laser.cutSpeedInPerMin} in/min in this gauge and ${e.laser.pierceSeconds} s a pierce, so
      ${e.flat.cutLengthIn} ÷ ${e.laser.cutSpeedInPerMin} + ${e.flat.pierceCount} × ${e.laser.pierceSeconds}
      s = ${r.cutMinutesExact.toFixed(3)} min, rounded up to ${r.cutMinutes.toFixed(2)} min a part;
      ${e.laser.setupMinutes} min to load the sheet program, plus a one-time
      ${e.otherOperations[0]?.setupMinutes ?? 0} min to program and nest the job.</li>
      <li><strong>${machineName(e.brakeMachine)}</strong> at ${rateOf(e.brakeMachine)} an hour:
      ${e.flat.bendLines} bends × ${e.brake.secondsPerBend} s = ${r.bendMinutes.toFixed(2)} min a part,
      ${e.brake.setupMinutes} min to set up the tooling and back gauge.</li>
      <li><strong>${machineName(e.otherOperations[1]?.machine ?? 2)}</strong> at
      ${rateOf(e.otherOperations[1]?.machine ?? 2)} an hour: deburr and inspect,
      ${e.otherOperations[1]?.cycleMinutesPerPart ?? 0} min a part.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>Fallout:</strong> ${pctBps(e.falloutBps)} of parts started are expected to scrap.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material,
      ${pctBps(e.outsideServiceMarkupBps)} on the outside service, none on labor (the machine rates are
      taken to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up bracket at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} parts</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>Small lots buy a whole sheet.</strong> ${small.starts} parts need one sheet that holds
      ${e.partsPerSheet}: the ${usdCents(small.materialCents)} sheet is the material charge whether you
      cut ${small.starts} blanks or ${e.partsPerSheet}. At ${large.quantity} parts the same material is
      ${large.sheets} sheets, and the last one carries only ${lastSheetParts} parts.</li>
      <li><strong>The vendor's minimum decides the small lot.</strong> At ${small.quantity} parts the powder
      coater's ${usdCents(e.finishingLotChargeCents)} lot minimum is
      ${Math.round((small.finishingCents / small.costCents) * 100)}% of the cost; at ${large.quantity} the
      per-part charge has long passed it.</li>
      <li><strong>Fixed charges spread out.</strong> The same ${usdCents(small.setupCents)} of setup and
      programming, the first sheet and the coater's minimum are shared by ${small.quantity},
      ${mid.quantity} or ${large.quantity} parts. Together they are why the price each falls from
      ${usdCents(small.unitPriceCents)} to ${usdCents(mid.unitPriceCents)} to
      ${usdCents(large.unitPriceCents)}, while the run time per part stays the same.</li>
      <li><strong>Laser time is short; it still adds up.</strong> ${r.cutMinutes.toFixed(2)} min a part is
      ${usdCents(Math.round((r.cutMinutes / 60) * (e.machines[e.laserMachine]?.hourlyRateCents ?? 0)))} at
      this rate. Leave out the pierces and the cut drops to
      ${(e.flat.cutLengthIn / e.laser.cutSpeedInPerMin).toFixed(3)} min; on thick plate, where a pierce
      takes seconds, the pierces can be most of the cut.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Pricing material by the part's area.</strong> You buy sheets. Unless the skeleton and
      remnant really go back on the rack and get used, the lot pays for the sheets it consumes.</li>
      <li><strong>One cutting speed for everything.</strong> A speed from thin mild steel will badly
      under-time stainless or thick plate. Keep speeds per material and gauge.</li>
      <li><strong>Forgetting pierces.</strong> A part with many small holes can spend more time piercing
      than cutting, especially in thicker material.</li>
      <li><strong>Leaving out programming and nesting.</strong> It is real time on every new part number,
      once per job, not per part.</li>
      <li><strong>Ignoring the brake setup.</strong> A new tool change and back-gauge setup is the same on
      ten parts or a thousand; price it once per lot.</li>
      <li><strong>Quoting from a 3D model nobody unfolded.</strong> The flat pattern sets the blank, the cut
      length and the bends; check the bend allowance your brake actually gives.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} reads an ASCII DXF flat pattern attached to the RFQ by fixed rules in its own code,
    with no AI involved: the overall size, the cut length, the pierces and the bend lines drawn on a layer
    named for bends. On your rate card each machine can carry a cutting speed, a pierce time and seconds
    per bend, and a cutting machine can carry its own speed per material and gauge (typed, or imported
    from your cut chart as a spreadsheet). A quote line then starts with a "Cut from DXF" and a "Bend from
    DXF" operation timed exactly as above, a blank sized from the flat pattern and, for a material you buy
    by the sheet, the parts per sheet from a rectangular nest at your gap. Every figure shows the rate it
    came from, the estimator can change any of them, and nothing is suggested when the drawing was read
    with low confidence or two machines could run the job. The example above is priced to the cent the
    app gives for the same inputs, checked by a test in its code.</p>
    <p>No account needed to try the arithmetic: the free
    <a class="link" href="https://marisstella.app/dxf-nesting/">DXF nesting tool</a> nests your parts in the
    browser and prices the nest from your rates. Flat laser parts with no bends, and oxygen against
    nitrogen: <a class="link" href="${href(ctx, "/how-to-quote-laser-cutting")}">how to quote laser
    cutting</a>. The same flat part made in a progressive die from coil:
    <a class="link" href="${href(ctx, "/how-to-quote-metal-stamping")}">how to quote metal stamping</a>.
    For machined parts, see
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote a CNC machining job</a>;
    for welded assemblies, <a class="link" href="${href(ctx, "/how-to-quote-welding")}">how to quote
    welding and fabrication jobs</a>; for what goes on the quote you send, the
    <a class="link" href="${href(ctx, "/machine-shop-quote-template")}">machine shop quote template</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax or
    financial advice, and the speeds, prices, times and rates in it are made up. Check every quote before
    you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next sheet-metal RFQ this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches fabrication shops make ("how to quote welding jobs", "how to estimate
 * welding cost", "welding cost per inch", "fabrication quote"). Method plus one made-up square-tube
 * cart frame: arc time from the weld length and travel speed, welder time from the operator factor,
 * filler wire from the fillet size, priced in ./welding-example to the cent the app's costing engine
 * gives (apps/jobshop-quote/test/unit/site-welding-example.test.ts). No industry figures are quoted.
 */
export function weldingGuidePage(ctx: RenderContext): Html {
  const e = WELD_EXAMPLE;
  const r = priceWeldingExample(e);
  const [small, mid, large] = r.breaks;
  if (!small || !mid || !large)
    throw new Error("the welding guide example quotes three quantities");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const weldRate = e.machines[e.weld.machine]?.hourlyRateCents ?? 0;
  const weldLaborCents = Math.round((r.weldMinutes / 60) * weldRate);
  const arcOnlyCents = Math.round((r.arcMinutes / 60) * weldRate);
  const grind = e.otherOperations[0];
  const firstArticle = e.otherOperations[1];
  const lines: [string, (b: (typeof r.breaks)[number]) => string][] = [
    ["Material (tube)", (b) => usdCents(b.materialCents)],
    ["Setup, fixture and first article", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Wire and gas", (b) => usdCents(b.extrasCents)],
    ["Powder coat (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote welding and fabrication jobs</h1>
    <p class="lead">A weldment quote is mostly time: cutting and fitting the pieces, building the fixture,
    and the welder's hours, of which the arc is lit for only part. Here is the method, a worked example at
    ${small.quantity}, ${mid.quantity} and ${large.quantity} frames, and the mistakes that lose money on
    jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for what changes the price.</strong> Material and section sizes, every
      weld symbol (type, size, length, all-around), the process and any welding code or procedure it
      calls for, welder qualifications, weld inspection or testing, flatness and finish. A missing weld size
      or code is a question to the customer, not a guess.</li>
      <li><strong>Make the cut list.</strong> Each piece, its length, end cuts (square, miter, cope) and
      section. Add the lengths per section and allow for kerf, squaring cuts and the drop at the end of
      each stick.</li>
      <li><strong>Add up the weld.</strong> Total inches of each weld size from the symbols. Arc minutes =
      weld length ÷ travel speed for that size, position and process.</li>
      <li><strong>Turn arc time into welder time.</strong> Welder minutes = arc minutes ÷ operator factor,
      the share of the welder's time with the arc lit. The rest is positioning, changing angles, cleaning
      between passes and moving the part; use the figure you measure in your own shop.</li>
      <li><strong>Price fit-up, the fixture and the rest.</strong> Fitting and tacking per part, building
      the fixture once per job, saw cuts per piece, grinding, cleaning and inspection per part, each at
      that station's own rate. Add the filler wire (from the weld metal, at your deposition efficiency)
      and shielding gas.</li>
      <li><strong>Add outside processes, markup and quote every quantity.</strong> Galvanizing, powder
      coat and paint carry lot minimums; repeat the sum at each break, since the fixture, the first
      article and the coater's minimum spread differently at each.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A steel ${e.partName}: ${e.tube.pieces} pieces of ${e.tube.description}, sawn, fitted and tacked in
    a fixture, MIG welded, ground and powder coated by a vendor. <strong>Every number here is made up to
    show the arithmetic</strong>; they are not typical speeds, prices, rates or operator factors for any
    process, region or trade. Use your own.</p>
    <ul>
      <li><strong>Material:</strong> ${e.tube.pieces} pieces, ${e.tube.totalLengthIn} in of tube
      (${e.tube.totalLengthIn / 12} ft) a frame, at ${usdCents(e.pricePerFootCents)} a foot plus
      ${pctBps(e.scrapBps)} for kerf, squaring and drop: ${usdCents(small.materialCents)} a frame.</li>
      <li><strong>${machineName(e.saw.machine)}</strong> at ${rateOf(e.saw.machine)} an hour:
      ${e.tube.pieces} cuts × ${e.saw.minutesPerCut} min = ${r.sawMinutes} min a frame (load, measure,
      cut, deburr the end), ${e.saw.setupMinutes} min to set the stop and the miter.</li>
      <li><strong>Fixture, fit and tack</strong> in the ${machineName(e.weld.machine)} at
      ${rateOf(e.weld.machine)} an hour: ${e.weld.fixtureSetupMinutes} min to build the fixture once for
      the job, ${e.weld.fitUpMinutesPerPart} min a frame to load, square and tack.</li>
      <li><strong>Weld out:</strong> ${e.weld.lengthIn} in of ${e.weld.legLabel} in
      fillet at ${e.weld.travelInPerMin} in/min is ${r.arcMinutes.toFixed(2)} arc minutes. At a
      ${pctBps(e.weld.operatorFactorBps)} operator factor the welder spends ${r.arcMinutes.toFixed(2)} ÷
      ${e.weld.operatorFactorBps / 10_000} = ${r.weldMinutesExact.toFixed(3)} min, rounded up to
      ${r.weldMinutes.toFixed(2)} min a frame.</li>
      <li><strong>${machineName(grind?.machine ?? 2)}</strong> at ${rateOf(grind?.machine ?? 2)} an hour:
      grind, clean and inspect, ${grind?.cycleMinutesPerPart ?? 0} min a frame; a
      ${firstArticle?.setupMinutes ?? 0} min first-article check once per job.</li>
      <li><strong>Wire and gas:</strong> a ${e.weld.legLabel} in fillet
      is a triangle of ${(e.weld.legIn ** 2 / 2).toFixed(4)} sq in, so ${e.weld.lengthIn} in of it is
      ${r.weldMetalLb.toFixed(3)} lb of steel at ${STEEL_LB_PER_IN3} lb/cu in. At
      ${pctBps(e.depositionEfficiencyBps)} deposition efficiency that is ${r.wireLb.toFixed(3)} lb of wire
      at ${usdCents(e.wirePricePerLbCents)} a lb (${usdCents(Math.round(r.wireCents))}), plus
      ${e.gasCfh} cu ft/h of gas for ${r.arcMinutes.toFixed(2)} arc minutes, ${r.gasCf.toFixed(2)} cu ft at
      ${usdCents(e.gasPricePerCfCents)} (${usdCents(Math.round(r.gasCents))}): ${usdCents(r.consumablesCents)}
      a frame.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a frame, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and consumables,
      ${pctBps(e.outsideServiceMarkupBps)} on the outside service, none on labor (the shop rates are taken
      to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up cart frame at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} ${b.quantity === 1 ? "frame" : "frames"}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>The operator factor is the biggest single assumption.</strong> Priced on arc time alone,
      the weld would be ${usdCents(arcOnlyCents)} a frame; priced on the welder's time it is
      ${usdCents(weldLaborCents)}. Guess the factor high and every frame you win loses the difference.</li>
      <li><strong>Consumables are small next to labor.</strong> Wire and gas are ${usdCents(r.consumablesCents)}
      a frame against ${usdCents(weldLaborCents)} of welding. A price built up from pounds of wire misses
      most of the cost.</li>
      <li><strong>The fixture and the coater's minimum decide the one-off.</strong> At
      ${small.quantity} frame the ${usdCents(small.setupCents)} of fixture, saw setup and first article and
      the ${usdCents(e.finishingLotChargeCents)} coating minimum are
      ${Math.round(((small.setupCents + small.finishingCents) / small.costCents) * 100)}% of the cost. At
      ${large.quantity} the same setups are ${usdCents(Math.round(large.setupCents / large.quantity))} a frame.
      That is why the price each falls from ${usdCents(small.unitPriceCents)} to
      ${usdCents(mid.unitPriceCents)} to ${usdCents(large.unitPriceCents)}.</li>
      <li><strong>At volume it is run time and tube.</strong> At ${large.quantity} frames, run time
      (${usdCents(large.runCents)}) and tube (${usdCents(large.materialCents)}) are
      ${Math.round(((large.runCents + large.materialCents) / large.costCents) * 100)}% of the cost; a
      faster fixture or a better cut list is where a lower price would come from.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Pricing weld by arc time.</strong> The welder is paid for every minute, not just the
      ones with the arc lit. Measure your operator factor on real jobs and use it.</li>
      <li><strong>One travel speed for every weld.</strong> Weld size, position, process and the number of
      passes change it several-fold; a vertical or overhead weld or a multi-pass fillet is far slower than
      a flat single pass.</li>
      <li><strong>Leaving out fit-up and tacking.</strong> On small weldments it can take as long as the
      welding.</li>
      <li><strong>Forgetting the fixture.</strong> It is real time once per job, and it is the reason a
      one-off costs so much more than the tenth piece.</li>
      <li><strong>Leaving out grinding, cleanup and distortion.</strong> Weld spatter, blending and
      straightening a frame that pulled out of square all take time per part.</li>
      <li><strong>Missing a code or inspection callout.</strong> A welding procedure, qualified welders,
      or visual, dye-penetrant or other testing called out on the drawing add time and paperwork that the
      weld length alone does not show.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not read weld symbols or measure weld length: you work out the times above and
    type them in. Each quote line then carries the tube from your rate card priced by the foot (the
    frame's total length as the blank length, kerf and drop as the row's scrap allowance), one operation
    per station at that machine's rate (saw, fit and tack, weld, grind), the fixture as a setup that is
    charged once per quantity break, wire and gas as an extra per part, and the powder coat as an
    outside service with its lot minimum. Every quantity break then follows, every figure showing the rate
    it came from, and a line missing a time or a material is blocked rather than priced as if it were
    free. The example above is priced to the cent the app gives for the same inputs, checked by a test in
    its code. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For your shop rate itself, see <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how
    to work out a machine shop hourly rate</a>. Laser-cut and bent parts:
    <a class="link" href="${href(ctx, "/how-to-quote-sheet-metal")}">how to quote sheet metal</a>;
    machined parts: <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote a CNC
    machining job</a>; powder coating the frames in house instead of sending them out:
    <a class="link" href="${href(ctx, "/how-to-quote-powder-coating")}">how to quote powder coating</a>;
    a rolled shell and its seam:
    <a class="link" href="${href(ctx, "/how-to-quote-plate-rolling")}">how to quote plate rolling</a>;
    what goes on the quote you send: the
    <a class="link" href="${href(ctx, "/machine-shop-quote-template")}">machine shop quote template</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, does not say what a welding code requires, and the speeds, factors,
    prices, times and rates in it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next weldment this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches machine shops make about burrs ("how to quote deburring", "deburring
 * cost per part", "hand deburring vs vibratory finishing", "tumbling cost"). Method plus one made-up
 * 6061 bracket deburred two ways: by hand, from the edge length, the hole edges and the handling; and
 * in a vibratory bowl, from the parts a load holds, the cycle and load handling shared over them, the
 * media per load and a hand touch-up, with the first load typed as a setup. Priced in
 * ./deburring-example to the cent the app's costing engine gives, with the quantity where the bowl
 * becomes cheaper (apps/jobshop-quote/test/unit/site-deburring-example.test.ts). No industry figures.
 */
export function deburringGuidePage(ctx: RenderContext): Html {
  const e = DEBURR_EXAMPLE;
  const r = priceDeburringExample(e);
  const from = vibratoryFrom(e);
  const [hSmall, hMid, hLarge] = r.handRoute.breaks;
  const [vSmall, vMid, vLarge] = r.vibratoryRoute.breaks;
  if (!hSmall || !hMid || !hLarge || !vSmall || !vMid || !vLarge || from === null)
    throw new Error("the deburring guide example quotes three quantities and has a crossover");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const machine = (i: number) => e.machines[i] ?? { name: "", hourlyRateCents: 0 };
  const rate = (i: number) => usdCents(machine(i).hourlyRateCents);
  const v = e.vibratory;
  const h = r.hand;
  const t = r.vibratory;
  const benchRate = machine(e.hand.machine).hourlyRateCents;
  const bowlRate = machine(v.machine).hourlyRateCents;
  const handPerPartCents = Math.round((h.minutes / 60) * benchRate);
  const vibPerPartCents =
    Math.round((t.bowlMinutes / 60) * bowlRate) +
    Math.round((t.benchMinutes / 60) * machine(v.benchMachine).hourlyRateCents) +
    t.mediaPerPartCents;
  const vibSetupCents =
    Math.round((v.cycleMinutes / 60) * bowlRate) +
    Math.round(
      ((v.trialMinutes + v.loadHandlingMinutes) / 60) * machine(v.benchMachine).hourlyRateCents,
    );
  const machiningRunCents = Math.round(
    (e.machining.cycleMinutesPerPart / 60) * machine(e.machining.machine).hourlyRateCents,
  );
  const [loadsLarge] = r.loads.slice(-1);
  const bowlTypedLarge = v.cycleMinutes + hLarge.quantity * t.bowlMinutes;
  const bowlRunLarge = (loadsLarge ?? 0) * v.cycleMinutes;
  const lines: [string, (b: DeburrBreakRow) => string][] = [
    ["Material (plate)", (b) => usdCents(b.materialCents)],
    ["Setup", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Media and compound", (b) => usdCents(b.extrasCents)],
    ["Anodize (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (
    caption: string,
    breaks: readonly DeburrBreakRow[],
  ) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} brackets</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote deburring</h1>
    <p class="lead">Every machined, cut or stamped part has burrs, and "break all sharp edges" is on
    almost every drawing, so deburring is on almost every quote, often as a guessed minute. Here is how to
    time it by hand and in a vibratory bowl, a worked example at ${hSmall.quantity},
    ${hMid.quantity.toLocaleString("en-US")} and ${hLarge.quantity.toLocaleString("en-US")} parts, and the
    quantity where the bowl becomes the cheaper quote.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for what it asks of the edges.</strong> A general note ("break all sharp
      edges", an edge break size), a chamfer or radius called out on a feature, "no burrs" inside a bore or
      a cross hole, a cosmetic face that the media must not mark, and any finish after it (an anodize or a
      plating shows every burr left on). A part that cannot go in a bowl (thin, delicate, a sealing face)
      is deburred by hand whatever the quantity.</li>
      <li><strong>Measure the edges.</strong> The length of every edge to break, from the CAD model or the
      drawing: the outer profile on both faces, pocket and slot rims. Count the hole edges separately
      (each end of each hole), and note the ones nothing but a hand tool can reach.</li>
      <li><strong>Time the hand route.</strong> Minutes = edge length ÷ your deburring speed in inches a
      minute, plus hole edges × minutes a hole edge, plus picking up, turning over and putting down the
      part. Time a few parts in your own shop; the speed depends on the tool, the material and the
      burr.</li>
      <li><strong>Time the bowl route.</strong> Parts a load = the bowl's working volume ÷ (1 + the media to
      parts ratio) ÷ the part's envelope. The cycle and the load handling (loading, then separating the
      parts from the media) are shared over the parts in a load; rinse, dry and look at each part; add the
      media worn and the compound used per load, and a hand touch-up of the edges the media cannot
      reach.</li>
      <li><strong>Price the partial load.</strong> Ten parts still run a whole cycle. Charge the first load
      in full (a setup), and each part its share of the rest.</li>
      <li><strong>Price both routes at every quantity.</strong> Hand deburring has no setup and a high time
      a part; the bowl has a setup and a low time a part. The quantity where they cross is worth knowing
      before you quote.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName} milled from ${e.materialName} in two setups, ${e.edgeLengthIn} in of edge to break
    ("${e.edgeCallout}"), ${e.holeEdges} hole edges, ${e.hiddenHoleEdges} of them where a cross hole meets a
    bore, clear anodized by a vendor. <strong>Every number here is made up to show the arithmetic</strong>;
    they are not typical speeds, times, load sizes, prices or rates for any shop, region or process. Use
    your own.</p>
    <ul>
      <li><strong>Both routes:</strong> a ${e.blank.lengthIn} × ${e.blank.widthIn} ×
      ${e.blank.thicknessIn} in blank (${r.blankWeightLb.toFixed(3)} lb at ${e.densityLbPerIn3} lb/cu in)
      at ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)}, minimum
      ${usdCents(e.materialMinimumCents)}; the ${machine(e.machining.machine).name} at
      ${rate(e.machining.machine)} an hour, ${e.machining.setupMinutes} min of setup and
      ${e.machining.cycleMinutesPerPart} min a part; ${e.finishingName}, ${usdCents(e.finishingPerPartCents)}
      a part, minimum ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>By hand</strong> at the ${machine(e.hand.machine).name.toLowerCase()}, ${rate(e.hand.machine)} an
      hour: ${e.edgeLengthIn} in ÷ ${e.hand.inchesPerMinute} in/min = ${h.edgeMinutes.toFixed(2)} min of
      edge, ${e.holeEdges} hole edges × ${e.hand.minutesPerHoleEdge} min = ${h.holeMinutes.toFixed(2)} min,
      and ${e.hand.handlingMinutesPerPart} min of handling: ${h.minutes.toFixed(2)} min, or
      ${usdCents(handPerPartCents)} a part. No setup.</li>
      <li><strong>In the bowl:</strong> ${v.workingVolumeIn3.toLocaleString("en-US")} cu in of working volume ÷
      (1 + ${v.mediaToPartRatio}) = ${t.partsVolumeIn3} cu in of parts; ÷ ${v.partEnvelopeIn3} cu in a
      bracket = ${t.partsPerLoad} brackets a load. A ${v.cycleMinutes} min cycle ÷ ${t.partsPerLoad} =
      ${t.bowlMinutes.toFixed(2)} bowl minutes a part at ${rate(v.machine)} an hour (it runs unattended).
      At the bench: ${v.loadHandlingMinutes} min to load and separate ÷ ${t.partsPerLoad}, plus
      ${v.rinseDryInspectMinutesPerPart} min to rinse, dry and look, plus ${e.hiddenHoleEdges} hidden hole
      edges × ${e.hand.minutesPerHoleEdge} min touched up by hand: ${t.benchMinutes.toFixed(2)} min.
      Media and compound, ${usdCents(v.mediaAndCompoundPerLoadCents)} a load ÷ ${t.partsPerLoad}, rounded
      up: ${usdCents(t.mediaPerPartCents)} a part. About ${usdCents(vibPerPartCents)} a part in all.</li>
      <li><strong>The bowl's setups:</strong> the first load's ${v.cycleMinutes} min cycle on the bowl, and
      ${v.trialMinutes} min to choose the media and run test parts plus the first load's
      ${v.loadHandlingMinutes} min of handling at the bench: ${usdCents(vibSetupCents)} once per quantity
      break.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and media,
      ${pctBps(e.outsideServiceMarkupBps)} on the anodize, none on labor (the shop rates are taken to hold
      the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    ${table("Deburred by hand. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.handRoute.breaks)}
    ${table("Deburred in a vibratory bowl, the first load as a setup. Same rounding.", r.vibratoryRoute.breaks)}
    <p>What the tables show:</p>
    <ul>
      <li><strong>The bowl is cheaper from ${from} parts.</strong> At ${hSmall.quantity} brackets hand
      deburring is ${usdCents(hSmall.totalCents)} and the bowl ${usdCents(vSmall.totalCents)}; at
      ${from - 1} parts hand is still cheaper; from ${from} parts the bowl is. At
      ${hMid.quantity.toLocaleString("en-US")} it is ${usdCents(vMid.unitPriceCents)} each against
      ${usdCents(hMid.unitPriceCents)}, and at ${hLarge.quantity.toLocaleString("en-US")},
      ${usdCents(vLarge.unitPriceCents)} against ${usdCents(hLarge.unitPriceCents)}.</li>
      <li><strong>Deburring is not a rounding error.</strong> By hand it is ${usdCents(handPerPartCents)} a
      bracket against ${usdCents(machiningRunCents)} of machining. A shop that types "1 min, deburr" on
      this part under-prices every bracket by ${usdCents(handPerPartCents - Math.round(benchRate / 60))}, and
      at ${hLarge.quantity.toLocaleString("en-US")} parts that is
      ${usdCents((handPerPartCents - Math.round(benchRate / 60)) * hLarge.quantity)} of work done for
      nothing.</li>
      <li><strong>The partial load is priced, not ignored.</strong> ${hSmall.quantity} and
      ${hMid.quantity.toLocaleString("en-US")} brackets are one load each; ${hLarge.quantity.toLocaleString("en-US")}
      are ${loadsLarge} loads. Typing the first cycle as a setup charges ${bowlTypedLarge.toLocaleString("en-US")}
      bowl minutes at ${hLarge.quantity.toLocaleString("en-US")} parts against the ${bowlRunLarge.toLocaleString("en-US")}
      the bowl runs, a little over; charging only each part's share would charge ${hSmall.quantity} parts
      ${(hSmall.quantity * t.bowlMinutes).toFixed(1)} minutes of a ${v.cycleMinutes} min cycle.</li>
      <li><strong>Some edges stay hand work.</strong> The ${e.hiddenHoleEdges} hole edges inside the cross
      hole are ${t.touchUpMinutes.toFixed(2)} min a part at the bench in the bowl route too; media does not
      reach blind and intersecting holes well, and a part with many of them may never be cheaper in a
      bowl.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>One guessed minute for every part.</strong> Deburring time follows the edge length and
      the hole count; a bracket with ${e.edgeLengthIn} in of edge and ${e.holeEdges} hole edges is not a
      washer.</li>
      <li><strong>Pricing the bowl at its share alone.</strong> A small lot runs a whole cycle and a whole
      load and separation.</li>
      <li><strong>Leaving out separation, rinsing and drying.</strong> The bowl runs by itself; getting the
      parts out of the media, rinsed and dried does not.</li>
      <li><strong>Forgetting the burr the next process finds.</strong> An anodize, a plating or a
      customer's inspection shows every burr left in a hole; rework after a finish costs the finish
      again.</li>
      <li><strong>Mixing parts that damage each other.</strong> Heavy or sharp parts in one load, or a
      cosmetic face against hard media, mean scratched parts; fixtured or separate loads take more
      time.</li>
      <li><strong>Missing a burr-free callout.</strong> "No burrs" in an intersecting hole, a thread or a
      sealing face may need a different tool, a magnified inspection or a process you send out, which the
      edge length alone does not show.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not measure edges or model a bowl load: you work out the times above and type
    them in. Each quote line then carries the plate from your rate card by the pound with its scrap
    allowance and supplier minimum, one operation per station at that machine's rate (the mill, the
    bench, the bowl), the first load as a setup charged once per quantity break, media and compound as an
    extra per part, and the anodize as an outside service with its lot minimum. Every quantity break then
    follows, every figure showing the rate it came from, and a line missing a time or a material is
    blocked rather than priced as if it were free. Price one line each way to see where your own
    crossover falls. Both tables above are priced to the cent the app gives for the same inputs, checked
    by a test in its code. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is
    built</a>.</p>
    <p>The machining itself: <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote
    a CNC machining job</a>; finishing after the burrs are off:
    <a class="link" href="${href(ctx, "/how-to-quote-bead-blasting")}">how to quote bead blasting</a>,
    <a class="link" href="${href(ctx, "/how-to-quote-anodizing")}">how to quote anodizing</a> and
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; stamped parts tumbled after the press:
    <a class="link" href="${href(ctx, "/how-to-quote-metal-stamping")}">how to quote metal stamping</a>;
    your bench and machine rates: <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to
    work out a machine shop hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, does not say what an edge-break callout requires, and the speeds,
    times, load sizes, prices and rates in it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next machined part this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches shops make about cutting bar to length ("how to quote saw cutting",
 * "saw cutting price per cut", "bandsaw cutting time", "cut to length charge"). Method plus one made-up
 * job: 1018 round bar sawn into spacer blanks, the cut time from the cross-section area and a cutting
 * rate, the index per cut and a share of each bar's load, the kerf and facing on every piece, priced in
 * ./saw-cutting-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-saw-cutting-example.test.ts), then the same saw at other
 * diameters set against a flat price per cut. No industry figures.
 */
export function sawCuttingGuidePage(ctx: RenderContext): Html {
  const e = SAW_EXAMPLE;
  const r = priceSawCuttingExample(e);
  const covers = flatCoversUpTo(e);
  const [small, mid, large] = r.breaks;
  const big = r.diameters[r.diameters.length - 1];
  if (!small || !mid || !large || !big || covers === null)
    throw new Error(
      "the saw cutting guide example quotes three quantities and the flat charge covers a row",
    );
  const pctBps = (bps: number) => `${bps / 100}%`;
  const s = e.saw;
  const t = r.time;
  const perPieceRunCents = Math.round((t.minutes / 60) * s.hourlyRateCents);
  const setupCents = Math.round((s.setupMinutes / 60) * s.hourlyRateCents);
  const lostOnBig = -big.flatMinusCostCents;
  const lines: [string, (b: SawBreakRow) => string][] = [
    ["Material (bar by the foot)", (b) => usdCents(b.materialCents)],
    ["Setup", (b) => usdCents(b.setupCents)],
    ["Saw time", (b) => usdCents(b.runCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Line minimum adjustment", (b) => usdCents(b.minimumAdjustmentCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote saw cutting</h1>
    <p class="lead">Almost every turned part, and many milled ones, starts as a piece sawn off a bar, and
    some shops sell cut-to-length blanks on their own. The saw time is often a guess and the price a flat
    charge per cut. Here is how to time a cut from the bar's cross-section, a worked example at
    ${small.quantity}, ${mid.quantity.toLocaleString("en-US")} and ${large.quantity.toLocaleString("en-US")}
    pieces, and what a flat price per cut does to large bar.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the order for the length and its tolerance.</strong> A sawn length is good to a
      tolerance your saw holds; a tighter one, a square or a finish on the ends means facing after the
      saw, and the facing stock goes on every piece's length. Note the material and its condition: hard,
      tough or work-hardening alloys cut slower and wear blades faster.</li>
      <li><strong>Add the cut allowance to each piece.</strong> Piece length + the saw's kerf + any facing
      stock is what each piece takes off the bar. Pieces a bar = (bar length − the end the vise cannot
      hold) ÷ that length, rounded down.</li>
      <li><strong>Time each cut from the cross-section.</strong> A bandsaw's cutting rate is usually
      measured in square inches of section a minute, so a cut's minutes = section area ÷ your rate. A round
      bar's area is π × (diameter ÷ 2)²; a tube is the ring of metal, not the circle; a beam or angle is its
      section area from the mill's table. Time your own saw on your own materials: the rate depends on the
      blade, the material, the feed and the saw.</li>
      <li><strong>Add the handling.</strong> Each cut: index the bar to the stop, clamp, take the piece
      off. Each bar: load it and square its end, shared over the pieces it yields. Once per job: set the
      stop, cut and measure the first piece.</li>
      <li><strong>Price the material by the foot with the allowance on.</strong> The cut allowance on every
      piece, a scrap share for bar ends, and your supplier's minimum, or the whole bars the job uses if the
      offcut is not worth keeping.</li>
      <li><strong>Price every quantity, with a line minimum.</strong> A short order pays for the setup and
      the paperwork whatever its saw time; a long one is mostly material and minutes a piece.</li>
    </ol>

    <h2>A worked example</h2>
    <p>${e.quantities.map((q) => q.toLocaleString("en-US")).join(", ")} ${e.partName}s, ${e.blankLengthIn} in
    long, sawn from ${e.materialName}, ${e.barDiameterIn} in across, on a
    ${s.name.toLowerCase()}. <strong>Every number here is made up to show the arithmetic</strong>; they
    are not typical cutting rates, times, prices or shop rates for any saw, material or region. Use your
    own.</p>
    <ul>
      <li><strong>Each piece takes</strong> ${e.blankLengthIn} in + ${e.cutAllowanceIn} in for kerf and
      facing = ${r.cutLengthIn} in of bar. A ${e.barLengthIn} in bar less a ${e.barRemnantIn} in end the vise
      cannot hold is ${e.barLengthIn - e.barRemnantIn} in ÷ ${r.cutLengthIn} in = ${t.piecesPerBar} pieces a
      bar.</li>
      <li><strong>The material:</strong> ${usdCents(e.pricePerFootCents)} a foot on the length used plus
      ${pctBps(e.scrapBps)} for bar ends, minimum ${usdCents(e.materialMinimumCents)}.</li>
      <li><strong>The cut:</strong> π × (${e.barDiameterIn} ÷ 2)² = ${t.areaSqIn.toFixed(3)} sq in ÷
      ${s.sqInPerMinute} sq in a minute = ${t.cutMinutes.toFixed(3)} min, plus ${s.indexMinutesPerCut} min
      to index, clamp and take the piece off, plus ${s.barLoadMinutes} min to load and square each bar ÷
      ${t.piecesPerBar} pieces = ${t.barLoadShareMinutes} min: ${t.minutes.toFixed(2)} min a piece, rounded
      up, at ${usdCents(s.hourlyRateCents)} an hour, or ${usdCents(perPieceRunCents)} a piece.</li>
      <li><strong>The setup:</strong> ${s.setupMinutes} min to set the stop and cut and measure the first
      piece, ${usdCents(setupCents)} once per quantity break.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material, none on labor (the shop rate
      is taken to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} pieces</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>The short order is the line minimum.</strong> ${small.quantity} pieces cost
      ${usdCents(small.costCents)} with the material at its ${usdCents(e.materialMinimumCents)} minimum, and
      the ${usdCents(e.minimumLineCents)} line minimum adds ${usdCents(small.minimumAdjustmentCents)}:
      ${usdCents(small.unitPriceCents)} each.</li>
      <li><strong>The long order is material and minutes.</strong> At
      ${large.quantity.toLocaleString("en-US")} pieces the material is ${usdCents(large.materialCents)} and
      the saw ${usdCents(large.runCents)} of a ${usdCents(large.totalCents)} line; the setup is
      ${usdCents(large.setupCents)}. ${usdCents(mid.unitPriceCents)} each at
      ${mid.quantity.toLocaleString("en-US")}, ${usdCents(large.unitPriceCents)} at
      ${large.quantity.toLocaleString("en-US")}.</li>
      <li><strong>The kerf is material you buy.</strong> ${e.cutAllowanceIn} in on a ${e.blankLengthIn} in
      piece is ${((e.cutAllowanceIn / e.blankLengthIn) * 100).toFixed(1)}% more bar than the pieces
      themselves; leave it off and every piece's material is short-charged by that much.</li>
    </ul>

    <h2>The same saw on other bar, against a flat price per cut</h2>
    <p>A flat charge per cut is easy to quote and to explain. But the cut time follows the section area,
    which grows with the square of the diameter. The table times one cut (the cut and the index, without
    the share of the bar's load, which depends on the piece length) on the same saw, at the same made-up
    rate, against a made-up flat ${usdCents(e.flatPerCutCents)} a cut. Real cutting rates change with the
    section too; time your own.</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Minutes a cut rounded up to the hundredth; cost a cut at ${usdCents(s.hourlyRateCents)} an hour, rounded to the cent.</caption>
        <thead><tr><th scope="col">Round bar</th><th scope="col">Section</th><th scope="col">Minutes a cut</th><th scope="col">Cost a cut</th><th scope="col">Flat ${usdCents(e.flatPerCutCents)} less cost</th></tr></thead>
        <tbody>
          ${r.diameters.map(
            (d) =>
              html`<tr><th scope="row">${d.diameterIn} in</th><td>${d.areaSqIn.toFixed(2)} sq in</td><td>${d.minutesPerCut.toFixed(2)}</td><td>${usdCents(d.costPerCutCents)}</td><td>${d.flatMinusCostCents >= 0 ? usdCents(d.flatMinusCostCents) : `−${usdCents(-d.flatMinusCostCents)}`}</td></tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>Here the flat charge covers the saw up to ${covers} in bar and loses money above it: on
    ${big.diameterIn} in bar each cut takes ${big.minutesPerCut.toFixed(2)} min and costs
    ${usdCents(big.costPerCutCents)}, ${usdCents(lostOnBig)} more than the flat charge, on every cut. On
    small bar the same list overcharges, which is where a competitor who times the cut wins the work.
    If you publish a cut charge, make it a table by size and material, not one number.</p>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>One price per cut for every size.</strong> The minutes follow the section area.</li>
      <li><strong>Leaving the kerf and facing off the length.</strong> Every piece takes more bar than its
      finished length.</li>
      <li><strong>Forgetting the bar end.</strong> The last few inches of every bar are too short to clamp;
      on short orders from long bars, decide whether the offcut is stock or scrap, and charge for it if it
      is scrap.</li>
      <li><strong>Pricing tube and structural shapes as solid.</strong> A tube cuts much faster than a bar
      of the same diameter; a heavy beam much slower than its depth suggests.</li>
      <li><strong>Leaving out the blade.</strong> A blade is a consumable; on hard or abrasive materials it
      belongs in the rate or as a charge per job.</li>
      <li><strong>Ignoring bundle cutting.</strong> Strapping several bars and cutting them together shares
      each cut's index and handling over the bundle; on a long run of small bar it can change the time a
      piece. Time a bundle on your saw before you quote it.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not time saw cuts: you work out the minutes above and type them in. Each quote
    line then carries the bar from your rate card by the foot, with its cut allowance added to every
    piece, a scrap share or the whole bars charged, and your supplier's minimum, one operation on the saw
    at its rate with the setup charged once per quantity break, and your markups and line minimum. Every
    quantity break then follows, every figure showing the rate it came from, and a line missing a time or
    a material is blocked rather than priced as if it were free. The table above is priced to the cent
    the app gives for the same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>Buying the bar: <a class="link" href="${href(ctx, "/machining-material-cost")}">machining material
    cost</a> (by the foot, by the whole bar, by weight); the part after the saw:
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to quote CNC turning</a> and
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote a CNC machining
    job</a>; your saw's hourly rate: <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to
    work out a machine shop hourly rate</a>; the smallest order worth taking:
    <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">machine shop minimum charge</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the cutting rates, times, prices and rates in it are made up.
    Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next sawn blank this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches shops with their own powder line make ("how to quote powder coating",
 * "powder coating price per square foot", "how much powder do I need", "powder coating cost
 * calculator"). Method plus one made-up steel guard panel: the coated area from its size, the powder
 * from the area, film thickness, specific gravity, transfer efficiency and reclaim, spray minutes from
 * the area, wash and oven minutes as a share of a rack and a batch, the colour change and the oven
 * warm-up as setups, priced in ./powder-coating-example in a custom colour and in the shop's standing
 * black to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-powder-coating-example.test.ts). No industry figures or powder
 * makers' prices are quoted.
 */
export function powderCoatingGuidePage(ctx: RenderContext): Html {
  const e = POWDER_EXAMPLE;
  const r = pricePowderCoatingExample(e);
  const [custom, black] = r.colours;
  if (!custom || !black) throw new Error("the powder coating guide prices two colours");
  const [small, mid, large] = custom.breaks;
  const [bSmall, bMid, bLarge] = black.breaks;
  const [oSmall, oMid, oLarge] = r.oven;
  if (!small || !mid || !large || !bSmall || !bMid || !bLarge || !oSmall || !oMid || !oLarge)
    throw new Error("the powder coating guide example quotes three quantities");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const perFt2 = (cents: number) => usdCents(Math.round(cents / r.areaFt2));
  const runPerPart = Math.round(large.runCents / large.starts);
  const lines: [string, (b: PowderBreak) => string][] = [
    ["Setup (wash, colour change, oven warm-up, first piece)", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Powder and masking caps", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Price per sq ft", (b) => perFt2(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (res: PowderColourResult, caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${res.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} panels</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${res.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote powder coating</h1>
    <p class="lead">A powder coating quote is mostly time on the line, not powder: masking, the wash,
    the booth, a share of the oven, and the colour change and warm-up that every job pays once. Here is
    the method, a worked example at ${small.quantity}, ${mid.quantity} and ${large.quantity} panels in a
    custom colour and in the shop's standing black, and why one price per square foot does not fit
    every job.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing or the parts for what changes the price.</strong> The colour, gloss
      and texture, the film thickness or the powder maker's product it calls for, one coat or two
      (primer, base and clear), the pretreatment, every thread, hole and surface to mask, whether the
      parts arrive clean or with oil, rust, mill scale or old paint to strip, and how they can hang.
      A missing colour code or film thickness is a question to the customer, not a guess.</li>
      <li><strong>Work out the coated area.</strong> Both faces of a sheet part, every face of a frame,
      the outside and the reachable inside of a box. Square feet = square inches ÷ 144.</li>
      <li><strong>Turn the area into powder.</strong> One pound of a powder of specific gravity 1 covers
      ${COVERAGE_FT2_PER_LB_AT_1_MIL} sq ft at 1 mil, so a pound of your powder covers
      ${COVERAGE_FT2_PER_LB_AT_1_MIL} ÷ (specific gravity × mils). That is what lands on the part;
      divide by the transfer efficiency for what leaves the gun, and add back only the share of the
      overspray you reclaim and spray again. Specific gravity is on the powder's data sheet; transfer
      efficiency and reclaim are your own booth's figures.</li>
      <li><strong>Time each station.</strong> Masking per cap, plug or strip of tape; hanging per part
      plus the part's share of a rack through the wash; spray minutes from the area at the rate your
      sprayers coat it; the part's share of an oven batch (the batch's load, ramp, time at temperature
      and unload ÷ parts per batch); unracking, unmasking, inspection and packing. Each at that
      station's own rate.</li>
      <li><strong>Charge the once-per-job work once.</strong> The booth cleanout and gun purge for the
      colour, heating the oven and the wash, and the first-piece film thickness and adhesion check are
      setups: the same at 8 parts or 200.</li>
      <li><strong>Add an allowance for recoats, markup, and quote every quantity.</strong> Parts with
      runs, outgassing or thin film are stripped and coated again; plan the starts, not just the parts
      shipped. Then repeat the sum at each break, and check how the starts fill your racks and oven
      batches.</li>
    </ol>

    <h2>A worked example</h2>
    <p>Customer-supplied ${e.panel.gauge} steel ${e.partName}s, ${e.panel.lengthIn} × ${e.panel.widthIn} in
    with a ${e.panel.flangeIn} in flange on all four sides and ${e.mask.caps} tapped holes, masked,
    washed, sprayed, cured, inspected and packed in house. <strong>Every number here is made up to show
    the arithmetic</strong>; they are not typical speeds, prices, rates or efficiencies for any powder,
    booth, oven, region or trade. Use your own.</p>
    <ul>
      <li><strong>Area:</strong> both faces of the ${e.panel.lengthIn} × ${e.panel.widthIn} in face and
      the four flanges, 2 × (${e.panel.lengthIn * e.panel.widthIn} + 2 × (${e.panel.lengthIn} +
      ${e.panel.widthIn}) × ${e.panel.flangeIn}) = ${r.areaIn2.toLocaleString("en-US")} sq in, or
      ${r.areaFt2.toFixed(2)} sq ft a panel (the sheet's cut edges are left out).</li>
      <li><strong>Powder:</strong> at specific gravity ${e.specificGravity} and ${e.filmMils} mils a pound
      covers ${COVERAGE_FT2_PER_LB_AT_1_MIL} ÷ (${e.specificGravity} × ${e.filmMils}) =
      ${r.coverageFt2PerLb.toFixed(2)} sq ft, so ${r.appliedLb.toFixed(3)} lb lands on each panel. At
      ${pctBps(e.transferEfficiencyBps)} transfer efficiency another ${r.oversprayLb.toFixed(3)} lb misses
      it. The custom colour reclaims none of that: ${custom.powderLbPerPart.toFixed(3)} lb at
      ${usdCents(custom.colour.pricePerLbCents)} a lb, ${usdCents(custom.powderCents)} a panel. The black
      reclaims ${pctBps(black.colour.reclaimBps)} of it: ${black.powderLbPerPart.toFixed(3)} lb at
      ${usdCents(black.colour.pricePerLbCents)}, ${usdCents(black.powderCents)} a panel.</li>
      <li><strong>Masking</strong> on the ${machineName(e.mask.machine)} at ${rateOf(e.mask.machine)} an
      hour: ${e.mask.caps} caps × ${e.mask.minutesPerCap} min = ${r.maskMinutes} min a panel, and
      ${e.mask.caps} caps at ${usdCents(e.mask.capCents)} each, ${usdCents(r.capsCents)}.</li>
      <li><strong>Hang and pretreat</strong> on the ${machineName(e.wash.machine)} at
      ${rateOf(e.wash.machine)} an hour: ${e.wash.hangMinutesPerPart} min to hang a panel plus its share
      of a ${e.wash.rackCycleMinutes} min rack of ${e.wash.partsPerRack}, ${r.washMinutes} min a panel;
      ${e.wash.setupMinutes} min to check and heat the stages once for the job.</li>
      <li><strong>Spray</strong> in the ${machineName(e.spray.machine)} at ${rateOf(e.spray.machine)} an
      hour: ${r.areaFt2.toFixed(2)} sq ft at ${e.spray.sqFtPerMinute} sq ft a minute is
      ${r.sprayMinutesExact.toFixed(3)} min, rounded up to ${r.sprayMinutes} min a panel. The custom
      colour needs a ${custom.colour.colourChangeMinutes} min booth cleanout and gun purge first; the
      black runs on the day the booth is already black, with no change.</li>
      <li><strong>Cure</strong> in the ${machineName(e.cure.machine)} at ${rateOf(e.cure.machine)} an
      hour: a ${e.cure.batchCycleMinutes} min batch of ${e.cure.partsPerBatch} panels is
      ${r.cureMinutesExact} min a panel, rounded up to ${r.cureMinutes}; ${e.cure.warmUpMinutes} min to
      bring the oven up for the job.</li>
      <li><strong>Unrack, unmask, inspect and pack</strong> at the ${machineName(e.finish.machine)}:
      ${e.finish.minutesPerPart} min a panel, and a ${e.finish.firstPieceCheckMinutes} min first-piece
      film thickness and adhesion check once per job.</li>
      <li><strong>Recoats:</strong> ${pctBps(e.falloutBps)} of the panels started are expected to be
      stripped and coated again, so ${small.quantity}, ${mid.quantity} and ${large.quantity} panels are
      priced on ${small.starts}, ${mid.starts} and ${large.starts} starts.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on the powder and caps, none on labor
      (the shop rates are taken to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum
      per line, which none of these quantities reaches.</li>
    </ul>
    ${table(custom, `${custom.colour.name}, at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.`)}
    ${table(black, `The same panels in ${black.colour.name.toLowerCase()}: no colour change, overspray reclaimed.`)}
    <p>What the tables show:</p>
    <ul>
      <li><strong>One price per square foot does not fit.</strong> The same panel comes out at
      ${perFt2(small.unitPriceCents)} a sq ft at ${small.quantity} in the custom colour and
      ${perFt2(bLarge.unitPriceCents)} at ${large.quantity} in black. A flat rate per square foot either
      loses money on the small custom job or prices the long black run out of the work.</li>
      <li><strong>The colour change is a setup, and small lots pay for it.</strong> The custom colour's
      setups are ${usdCents(small.setupCents)} against ${usdCents(bSmall.setupCents)} for black. At
      ${small.quantity} panels that and the powder put the custom price at
      ${usdCents(small.unitPriceCents)} each against ${usdCents(bSmall.unitPriceCents)}; at
      ${large.quantity} the gap is ${usdCents(large.unitPriceCents - bLarge.unitPriceCents)} a panel.</li>
      <li><strong>Powder is the small part.</strong> Even unreclaimed, the custom powder is
      ${usdCents(custom.powderCents)} a panel against ${usdCents(runPerPart)} of line time. A quote built
      up from pounds of powder misses most of the cost.</li>
      <li><strong>Watch the oven batches.</strong> ${mid.quantity} panels are three full batches of
      ${e.cure.partsPerBatch}, but the recoat allowance makes ${oMid.starts} starts, and the last
      ${oMid.lastBatchParts} need a ${oMid.batches}th batch. The oven then runs ${oMid.ovenMinutes} min
      where the per-panel share charges ${oMid.chargedMinutes}: ${oMid.shortMinutes} min,
      ${usdCents(oMid.shortCents)}, not recovered. At ${small.quantity} panels the one batch of
      ${oSmall.starts} starts runs ${oSmall.ovenMinutes} min for ${oSmall.chargedMinutes} charged
      (${usdCents(oSmall.shortCents)} short). Quote breaks that fill your batches, or put a part-batch
      on the quote as its own setup.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>One rate per square foot for everything.</strong> It hides the colour change, the
      masking and the oven batch, which are most of a small job.</li>
      <li><strong>Counting only the powder that lands on the part.</strong> Without reclaim, what misses
      the part is bought and thrown away; use your booth's measured transfer efficiency.</li>
      <li><strong>Leaving out masking.</strong> Caps, plugs and tape are minutes per hole and a cost
      per piece, and a part with forty holes is a different job from the same part with none.</li>
      <li><strong>Assuming clean parts.</strong> Oil, rust, mill scale, laser oxide or an old coating to
      strip are blasting or chemical time the drawing does not show. Ask, or inspect the parts before
      you price.</li>
      <li><strong>Forgetting recoats.</strong> Every stripped and recoated part runs the whole line
      again.</li>
      <li><strong>Pricing heavy parts at the oven share of light ones.</strong> A thick casting or plate
      takes longer to reach cure temperature, which changes the batch time, not the area.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not measure surface area or compute powder use: you work out the figures above
    and type them in. Each quote line then carries the customer's parts as customer-supplied material
    (no material charge, and never a line priced as if someone forgot the material), one operation per
    station at that station's rate (masking, wash, spray, cure, unrack and pack), the colour change and
    the oven warm-up as setups charged once per quantity break, the powder and caps as an extra per part,
    and the recoat allowance as fallout, so the line time is priced on the starts. Every quantity break
    then follows, every figure showing the rate it came from. The example above is priced to the cent
    the app gives for the same inputs, both colours, checked by a test in its code. The oven batch check
    is yours: the app charges each part its share. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>No account needed for the powder and batch arithmetic: the free
    <a class="link" href="https://marisstella.app/powder-coating-job-price-calculator/">powder coating job
    price calculator</a> prices one coating job from your powder, booth and oven in the browser. For
    coating sent out to a vendor rather than done in house, see
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; for the parts before they are coated,
    <a class="link" href="${href(ctx, "/how-to-quote-sheet-metal")}">how to quote sheet metal</a> and
    <a class="link" href="${href(ctx, "/how-to-quote-welding")}">how to quote welding jobs</a>; for your
    shop rate, <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a shop
    hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, does not say what a coating specification requires, and the
    speeds, efficiencies, prices, times and rates in it are made up. Check every quote before you send
    it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next coating job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches heat treaters and shops with their own furnace make ("how to quote heat
 * treating", "heat treating price per pound", "heat treat lot charge", "furnace load cost"). Method plus
 * one made-up 4140 shaft: its weight from its size, parts per load from the furnace's weight limit and
 * the basket spots, the soak from the thickest section, each part's share of a hardening and a temper
 * load, the recipe and the first-piece hardness check as setups, priced in ./heat-treating-example to
 * the cent the app's costing engine gives (apps/jobshop-quote/test/unit/site-heat-treating-example.test.ts),
 * then checked against the whole loads the furnaces actually run. No recipes, industry prices or
 * furnace makers' figures are quoted.
 */
export function heatTreatingGuidePage(ctx: RenderContext): Html {
  const e = HEAT_EXAMPLE;
  const r = priceHeatTreatingExample(e);
  const [small, mid, large] = r.breaks;
  const [lSmall, lMid, lLarge] = r.loads;
  if (!small || !mid || !large || !lSmall || !lMid || !lLarge)
    throw new Error("the heat treating guide example quotes three quantities");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => (e.machines[i]?.name ?? "").toLowerCase();
  const lb = (x: number) => x.toFixed(2);
  // The most shafts whose starts, re-treats included, still fit one hardening load.
  let oneLoadQty = r.harden.partsPerLoad;
  while (oneLoadQty > 1 && startsFor(oneLoadQty, e.falloutBps) > r.harden.partsPerLoad)
    oneLoadQty--;
  const perLb = (cents: number) => usdCents(Math.round(cents / r.weightLb));
  const money = (cents: number) => (cents < 0 ? `−${usdCents(-cents)}` : usdCents(cents));
  const lines: [string, (b: HeatBreak) => string][] = [
    ["Setup (recipe, temper furnace, first piece and cert)", (b) => usdCents(b.setupCents)],
    ["Run time (bench and furnace shares)", (b) => usdCents(b.runCents)],
    ["Rust preventive and bag", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Lot charge top-up (line minimum)", (b) => usdCents(b.minimumAdjustmentCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Price per pound", (b) => perLb(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const loadLines: [string, (l: LoadCheck) => string][] = [
    ["Parts started", (l) => String(l.starts)],
    [
      "Hardening loads (minutes run / charged)",
      (l) => `${l.hardenLoads} (${l.runMinutesHarden} / ${l.chargedMinutesHarden})`,
    ],
    [
      "Temper loads (minutes run / charged)",
      (l) => `${l.temperLoads} (${l.runMinutesTemper} / ${l.chargedMinutesTemper})`,
    ],
    ["Furnace time run but not charged", (l) => usdCents(l.shortCents)],
    ["Cost with whole loads", (l) => usdCents(l.byLoadCostCents)],
    ["Quoted line total less that cost", (l) => money(l.marginOverLoadsCents)],
  ];
  const head = html`<thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} shafts</th>`)}</tr></thead>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote heat treating</h1>
    <p class="lead">A furnace runs a whole load whether it holds one part or sixty, so a heat treating
    quote is a share of a load, a lot charge for the jobs too small to fill one, and a check that the
    quantities you quote fill the loads you will run. Here is the method, a worked example at
    ${small.quantity}, ${mid.quantity} and ${large.quantity} shafts, and why the middle quantity is the
    one that loses money.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing or the purchase order for what changes the price.</strong> The
      material and its condition, the process (harden and temper, anneal, normalize, stress relieve,
      carburize, nitride), the hardness range and where it is measured, a case depth, the specification
      it calls for, surfaces to protect, how much distortion is allowed, straightening, and the
      certificate the customer wants. A hardness range with no scale, or a spec with no revision, is a
      question to the customer, not a guess.</li>
      <li><strong>Weigh the part.</strong> From the model, or volume × density: carbon and alloy steel is
      about ${STEEL_LB_PER_IN3} lb a cubic inch. Weight sets how many parts a load can take; it does not
      set the price on its own.</li>
      <li><strong>Work out parts per load.</strong> The lesser of the furnace's rated load ÷ the part's
      weight and the spots your baskets or fixtures give with the parts standing apart, so the heat and
      the quench reach every face. Light parts fill the spots first; heavy parts hit the weight limit
      first.</li>
      <li><strong>Time one load.</strong> Loading and unloading, the heat-up, the soak at temperature
      (from the thickest section, at your own minutes per inch for that steel and process), the quench,
      then the temper or the next step in its own furnace. Each part's share is the load's minutes ÷
      parts per load, at that furnace's rate.</li>
      <li><strong>Charge the once-per-job work once.</strong> Setting the recipe and conditioning the
      atmosphere, the temper furnace's set-up, and the first-piece hardness check and the certificate
      are setups: the same at ${small.quantity} parts or ${large.quantity}.</li>
      <li><strong>Add a re-treat allowance and a lot charge, then check the loads.</strong> Parts that
      miss the hardness range go through again; plan the starts, not just the parts shipped. Set a lot
      charge for jobs too small to fill a load, and at every quantity count the loads the starts
      really need.</li>
    </ol>

    <h2>A worked example</h2>
    <p>Customer-supplied ${e.steel} ${e.partName}s, ${e.shaft.diameterIn} in diameter × ${e.shaft.lengthIn}
    in, hardened and quenched in an atmosphere furnace, tempered, hardness-checked every part, cleaned,
    oiled and bagged, with a certificate. <strong>Every number here is made up to show the
    arithmetic</strong>; they are not a recipe for ${e.steel}, nor typical soak times, loads, prices or
    rates for any furnace, steel, region or trade. Use your own.</p>
    <ul>
      <li><strong>Weight:</strong> π × (${e.shaft.diameterIn} ÷ 2)² × ${e.shaft.lengthIn} =
      ${r.volumeIn3.toFixed(2)} cu in × ${STEEL_LB_PER_IN3} = ${lb(r.weightLb)} lb a shaft.</li>
      <li><strong>Hardening load</strong> in the ${machineName(e.harden.machine)} at
      ${rateOf(e.harden.machine)} an hour: ${e.harden.maxLoadLb} lb ÷ ${lb(r.weightLb)} lb is
      ${r.harden.partsByWeight} shafts by weight, but the baskets stand ${e.harden.spotsPerLoad}, so a load
      is ${r.harden.partsPerLoad}. One load is ${e.harden.loadUnloadMinutes} min to load and unload,
      ${e.harden.heatUpMinutes} min to heat up, a ${r.harden.soakMinutes} min soak
      (${e.harden.soakMinutesPerInch} min an inch × ${e.shaft.diameterIn} in) and a
      ${e.harden.quenchMinutes} min quench: ${r.harden.cycleMinutes} min, or ${r.harden.shareMinutes} min a
      shaft. ${e.harden.setupMinutes} min to set the recipe and condition the atmosphere, once.</li>
      <li><strong>Temper</strong> in the ${machineName(e.temper.machine)} at ${rateOf(e.temper.machine)} an
      hour: ${r.temper.partsPerLoad} shafts a load (the spots again; ${r.temper.partsByWeight} by weight),
      ${e.temper.loadUnloadMinutes} + ${e.temper.heatUpMinutes} + ${e.temper.holdMinutes} min =
      ${r.temper.cycleMinutes} min a load, ${r.temper.shareMinutes} min a shaft;
      ${e.temper.setupMinutes} min to set it up.</li>
      <li><strong>Bench</strong> at ${rateOf(e.basket.machine)} an hour: ${e.basket.minutesPerPart} min to
      stand each shaft in a basket; ${e.finish.minutesPerPart} min to hardness-check, clean, oil and bag
      it; ${e.finish.firstPieceAndCertMinutes} min for the first-piece check and the certificate,
      once. Rust preventive and a bag, ${usdCents(e.bagCents)} a shaft.</li>
      <li><strong>Re-treats:</strong> ${pctBps(e.falloutBps)} of the starts are expected to miss the
      range and go through again, so ${small.quantity}, ${mid.quantity} and ${large.quantity} shafts are
      priced on ${small.starts}, ${mid.starts} and ${large.starts} starts.</li>
      <li><strong>Markup and lot charge:</strong> ${pctBps(e.materialMarkupBps)} on the bags, none on
      labor (the shop rates are taken to hold the margin already); a ${usdCents(e.minimumLineCents)}
      minimum per line as the lot charge.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The shafts priced by each part's share of a load, at three quantities.
        Each component is rounded to the cent, then summed; the price each is rounded up to the
        cent.</caption>
        ${head}
        <tbody>
          ${lines.map(([label, cell]) => html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`)}
        </tbody>
      </table>
    </div>
    <p>Now count the loads the furnaces really run for those starts, and price the furnace time as
    whole loads, with the same setups, bench time and bags:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The load check. Minutes run are whole loads × the load's cycle;
        minutes charged are the starts × each shaft's share.</caption>
        ${head}
        <tbody>
          ${loadLines.map(([label, cell]) => html`<tr><th scope="row">${label}</th>${r.loads.map((l) => html`<td>${cell(l)}</td>`)}</tr>`)}
        </tbody>
      </table>
    </div>
    <p>What the tables show:</p>
    <ul>
      <li><strong>The lot charge has to cover a load, not a guess.</strong> ${small.quantity} shafts
      are ${small.starts} starts in one hardening load and one temper load. Priced by share they come to
      ${usdCents(small.costCents + small.markupCents)}, and the ${usdCents(e.minimumLineCents)} lot charge
      lifts the line to ${usdCents(small.totalCents)}, but running that one load costs
      ${usdCents(lSmall.byLoadCostCents)}: ${money(lSmall.marginOverLoadsCents)}. A lot charge of at least
      the cost of one load (here ${usdCents(lSmall.byLoadCostCents)} for ${small.starts} shafts, and
      ${usdCents(r.oneFullLoadCents)} for a full load of ${r.harden.partsPerLoad}) is the floor.</li>
      <li><strong>The re-treat allowance can cost a whole load.</strong> ${mid.quantity} shafts would
      fill one hardening load exactly, but ${mid.starts} starts need ${lMid.hardenLoads}: the last
      ${mid.starts - r.harden.partsPerLoad} run a ${r.harden.cycleMinutes} min cycle on their own. The
      furnaces run ${lMid.runMinutesHarden + lMid.runMinutesTemper} min where the shares charge
      ${lMid.chargedMinutesHarden + lMid.chargedMinutesTemper}, and the line is
      ${money(lMid.marginOverLoadsCents)} against the whole-load cost. Offer ${oneLoadQty}, the most
      whose ${startsFor(oneLoadQty, e.falloutBps)} starts fit one load, or price the second load.</li>
      <li><strong>Breaks that fill loads quote right.</strong> ${large.quantity} shafts are
      ${large.starts} starts: exactly ${lLarge.hardenLoads} hardening loads and ${lLarge.temperLoads}
      temper loads, so the shares charge every minute the furnaces run and the line is within
      ${money(lLarge.marginOverLoadsCents)} of the whole-load cost.</li>
      <li><strong>A price per pound is an output, not an input.</strong> The same shaft comes out at
      ${perLb(small.unitPriceCents)}, ${perLb(mid.unitPriceCents)} and ${perLb(large.unitPriceCents)} a
      pound at the three quantities. One rate per pound charges for weight; the furnace charges for
      loads and minutes.</li>
      <li><strong>Heavy parts flip the limit.</strong> A ${e.heavyShaft.diameterIn} in × ${e.heavyShaft.lengthIn}
      in shaft weighs ${lb(r.heavyWeightLb)} lb, so the same furnace takes ${r.heavyHarden.partsPerLoad}
      a load (by weight, not spots), and its ${r.heavyHarden.soakMinutes} min soak makes a
      ${r.heavyHarden.cycleMinutes} min cycle: ${r.heavyHarden.shareMinutes} min a shaft against
      ${r.harden.shareMinutes} min for the light one, about ${(r.heavyHarden.shareMinutes / r.harden.shareMinutes).toFixed(1)}
      times the furnace time for ${(r.heavyWeightLb / r.weightLb).toFixed(1)} times the weight.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>A lot charge below the cost of a load.</strong> Small lots run the whole cycle; the
      lot charge is what pays for it.</li>
      <li><strong>Re-treats spilling into a new load.</strong> Count the starts, not the parts shipped,
      when you count loads.</li>
      <li><strong>Soak from the average section.</strong> The thickest section sets the soak; a thin
      flange on a thick hub is timed by the hub.</li>
      <li><strong>Forgetting the temper, the straightening and the cert.</strong> Each is its own time:
      a second furnace, a press, and the paperwork the customer's quality department reads.</li>
      <li><strong>Mixing jobs in one load without checking the recipe.</strong> Sharing a load cuts the
      cost only when the steel, temperature, soak and quench agree.</li>
      <li><strong>Assuming clean parts.</strong> Oil, chips and coolant left on the parts are cleaning
      time before the furnace; ask, or inspect the parts before you price.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not model a furnace or count loads: you work out the weight, the parts per load
    and the cycle, and type each part's share in. Each quote line then carries the customer's parts as
    customer-supplied material (no material charge), one operation per station at that station's rate
    (bench, hardening furnace, temper furnace, inspection), the recipe, the temper set-up and the
    first-piece check as setups charged once per quantity break, the rust preventive and bag as an
    extra per part, the re-treat allowance as fallout, so the furnace shares are priced on the starts,
    and the line minimum as the lot charge. Every quantity break then follows, every figure showing the
    rate it came from. The example's first table is priced to the cent the app gives for the same
    inputs, checked by a test in its code. The load check is yours: the app charges each part its
    share. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For heat treat sent out to a vendor who charges by the pound with a lot minimum, see
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; for the parts before they are treated,
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to quote turned parts</a> and
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote a CNC machining
    job</a>; for lot charges in general, <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">machine
    shop minimum charges</a>; for your rates, <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how
    to work out a shop hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering, metallurgical or financial advice, does not say what a heat-treat specification or a
    steel requires, and the soak times, loads, prices, times and rates in it are made up. Check every
    quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next heat treating job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches anodizers and shops with their own anodize line make ("how to quote
 * anodizing", "anodizing price per square foot", "anodizing cost calculator", "how many parts per
 * anodize load"). Method plus one made-up 6061 housing: the anodized area from its size, the amps a
 * part draws at the shop's current density, parts per load as the lesser of the rack spots and what the
 * rectifier can drive, each part's share of a load through the line and the dye and seal tanks, power
 * from amps × volts × minutes, the bath check, colour check and first-piece check as setups, priced in
 * ./anodizing-example in clear and in black to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-anodizing-example.test.ts), then checked against the whole loads
 * the line runs. No industry figures, specification values or chemical suppliers' prices are quoted.
 */
export function anodizingGuidePage(ctx: RenderContext): Html {
  const e = ANODIZE_EXAMPLE;
  const r = priceAnodizingExample(e);
  const [clear, black] = r.finishes;
  if (!clear || !black) throw new Error("the anodizing guide prices two finishes");
  const [small, mid, large] = clear.breaks;
  const [bSmall, bMid, bLarge] = black.breaks;
  const [lSmall, lMid, lLarge] = r.loads;
  if (!small || !mid || !large || !bSmall || !bMid || !bLarge || !lSmall || !lMid || !lLarge)
    throw new Error("the anodizing guide example quotes three quantities");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const perFt2 = (cents: number) => usdCents(Math.round(cents / r.areaFt2));
  const runPerPart = Math.round(large.runCents / large.starts);
  const fullLoadsQty = Math.floor((2 * r.partsPerLoad * (10_000 - e.falloutBps)) / 10_000);
  const lines: [string, (b: AnodizeBreak) => string][] = [
    ["Setup (bath check, colour check, first piece)", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Plugs, power, chemistry and dye", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Lot charge (line minimum)", (b) => usdCents(b.minimumAdjustmentCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Price per sq ft", (b) => perFt2(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (res: AnodizeFinishResult, caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${res.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} ${e.partName}s</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${res.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  const loadRow = (l: AnodizeLoadCheck) =>
    html`<tr><th scope="row">${l.quantity.toLocaleString("en-US")}</th><td>${l.starts}</td><td>${l.loads} (last ${l.lastLoadParts})</td><td>${l.lineMinutes}</td><td>${l.chargedMinutes}</td><td>${usdCents(l.shortCents)}</td></tr>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote anodizing</h1>
    <p class="lead">An anodizing quote is set by the load, not the part: how many parts the racks and the
    rectifier let into one trip down the line, each part's share of that trip, and the lot charge that
    pays for a load you run half empty. Here is the method, a worked example at ${small.quantity},
    ${mid.quantity} and ${large.quantity} parts in clear and in black, and why one price per square foot
    does not fit every job.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing or the purchase order for what changes the price.</strong> The
      anodize type and class and the specification it calls out, the colour, the coating thickness, the
      alloy (castings and some alloys anodize differently from wrought 6061), every thread, bore and
      surface to plug or mask, where a rack contact mark is allowed, sealing, and any certification the
      customer's quality department wants. A missing type, colour or contact location is a question to
      the customer, not a guess.</li>
      <li><strong>Work out the anodized area.</strong> Every face the solution reaches, outside and the
      reachable inside. Square feet = square inches ÷ 144.</li>
      <li><strong>Find the parts per load.</strong> Each part draws its area × your current density in
      amps, so the rectifier drives at most its amps ÷ amps per part, less headroom for the racks. The
      load is the lesser of that and the spots on the racks. Hardcoat runs at a higher current density
      than most decorative work, so the same rectifier takes fewer parts.</li>
      <li><strong>Time each station.</strong> Plugging and masking per hole; racking per part; the
      part's share of a load through clean, etch, desmut, anodize and the rinses (the load's minutes ÷
      parts per load); its share of the dye and seal tanks; unracking, unplugging, inspection and
      packing. Each at that station's own rate. Power is amps × volts × hours under current, which is
      small, and the chemistry and dye follow the area.</li>
      <li><strong>Charge the once-per-job work once.</strong> Checking the bath's temperature and
      concentration, a dye colour check on a test coupon, and the first-piece coating thickness check
      are setups: the same at ${small.quantity} parts or ${large.quantity}.</li>
      <li><strong>Add an allowance for strip and redo, a lot charge, and quote every quantity.</strong>
      A stripped part loses metal, so plan the starts, not just the parts shipped, and ask whether a
      tight bore can be stripped at all. Then repeat the sum at each break and count the loads the
      starts need.</li>
    </ol>

    <h2>A worked example</h2>
    <p>Customer-supplied ${e.alloy} ${e.partName}s, ${e.block.lengthIn} × ${e.block.widthIn} ×
    ${e.block.heightIn} in, every outside face anodized, with ${e.mask.plugs} tapped holes plugged.
    <strong>Every number here is made up to show the arithmetic</strong>; they are not typical currents,
    voltages, tank times, prices, rates or redo allowances for any alloy, specification, line, region or
    trade. Use your own.</p>
    <ul>
      <li><strong>Area:</strong> 2 × (${e.block.lengthIn} × ${e.block.widthIn} + ${e.block.lengthIn} ×
      ${e.block.heightIn} + ${e.block.widthIn} × ${e.block.heightIn}) = ${r.areaIn2} sq in, or
      ${r.areaFt2.toFixed(4)} sq ft a part.</li>
      <li><strong>Parts per load:</strong> at ${e.currentDensityAsf} amps per sq ft a part draws
      ${r.ampsPerPart} A. The ${e.rectifierAmps} A the rectifier can give after rack headroom drives
      ${r.partsByAmps} parts, against ${e.rackSpotsPerLoad} spots on the racks, so a load is
      ${r.partsPerLoad}: ${r.loadLimit === "amps" ? "the rectifier, not the racks, sets it" : "the racks, not the rectifier, set it"}.</li>
      <li><strong>Plug</strong> and <strong>rack</strong> at the ${machineName(e.mask.machine)} at
      ${rateOf(e.mask.machine)} an hour: ${e.mask.plugs} plugs × ${e.mask.minutesPerPlug} min =
      ${r.maskMinutes} min, and ${e.rack.minutesPerPart} min to rack a part; ${e.mask.plugs} plugs worn
      out at ${usdCents(e.mask.plugCents)} each, ${usdCents(r.plugsCents)} a part.</li>
      <li><strong>Clean, etch and anodize</strong> on the ${machineName(e.line.machine)} at
      ${rateOf(e.line.machine)} an hour: a ${e.line.loadCycleMinutes} min load of ${r.partsPerLoad} is
      ${r.lineMinutesExact.toFixed(4)} min a part, rounded up to ${r.lineMinutes}; ${e.line.bathCheckMinutes}
      min to check the bath once for the job.</li>
      <li><strong>Dye and seal</strong> in the ${machineName(e.seal.machine)} at ${rateOf(e.seal.machine)}
      an hour: clear goes straight to a ${e.seal.loadCycleMinutes} min seal, ${clear.dyeSealMinutes} min a
      part; black spends ${black.finish.dyeLoadMinutes} min in the dye first, ${black.dyeSealMinutes} min
      a part, and a ${black.finish.dyeSetupMinutes} min colour check on a coupon before the first load.</li>
      <li><strong>Unrack, unplug, inspect and pack</strong> at the ${machineName(e.finish.machine)}:
      ${e.finish.minutesPerPart} min a part, and a ${e.finish.firstPieceCheckMinutes} min first-piece
      coating thickness check once per job.</li>
      <li><strong>Power, chemistry and dye:</strong> ${r.ampsPerPart} A × ${e.tankVolts} V ×
      ${e.line.anodizeMinutes} min under current is ${r.kwhPerPart.toFixed(4)} kWh, ${usdCents(r.powerCents)}
      a part at ${usdCents(e.powerCentsPerKwh)} a kWh. Chemistry at ${usdCents(e.chemistryCentsPerFt2)} a
      sq ft is ${usdCents(r.chemistryCents)} a part; the black dye at
      ${usdCents(black.finish.dyeCentsPerFt2)} a sq ft another ${usdCents(black.dyeCents)}.</li>
      <li><strong>Strip and redo:</strong> ${pctBps(e.falloutBps)} of the parts started are expected to
      be stripped and anodized again, so ${small.quantity}, ${mid.quantity} and ${large.quantity} parts are
      priced on ${small.starts}, ${mid.starts} and ${large.starts} starts.</li>
      <li><strong>Markup and lot charge:</strong> ${pctBps(e.materialMarkupBps)} on plugs, power,
      chemistry and dye, none on labor (the shop rates are taken to hold the margin already); a
      ${usdCents(e.minimumLineCents)} minimum per line as the lot charge.</li>
    </ul>
    ${table(clear, `${clear.finish.name}, at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.`)}
    ${table(black, `The same ${e.partName}s in ${black.finish.name.toLowerCase()}: a dye step, a colour check and the dye.`)}
    <p>Then count the loads the starts need, against the line minutes the per-part share charges:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The ${machineName(e.line.machine).toLowerCase()} at each break: loads of ${r.partsPerLoad}, ${e.line.loadCycleMinutes} min each, at ${rateOf(e.line.machine)} an hour.</caption>
        <thead><tr><th scope="col">Parts</th><th scope="col">Starts</th><th scope="col">Loads</th><th scope="col">Line minutes run</th><th scope="col">Minutes charged</th><th scope="col">Not recovered</th></tr></thead>
        <tbody>${r.loads.map(loadRow)}</tbody>
      </table>
    </div>
    <p>What the tables show:</p>
    <ul>
      <li><strong>The lot charge pays for the empty load.</strong> ${small.quantity} parts are
      ${lSmall.starts} starts in one load the line runs for ${lSmall.lineMinutes}
      min, while the shares charge ${lSmall.chargedMinutes}: ${usdCents(lSmall.shortCents)} of line time
      the parts do not pay for. The ${usdCents(e.minimumLineCents)} minimum adds
      ${usdCents(small.minimumAdjustmentCents)} in clear and ${usdCents(bSmall.minimumAdjustmentCents)} in
      black, so both come to ${usdCents(small.totalCents)}. Without it the small lot loses money; with it,
      clear and black cost the customer the same.</li>
      <li><strong>Strip-and-redo spills into a new load.</strong> ${mid.quantity} parts would be exactly
      two loads of ${r.partsPerLoad}, but the ${pctBps(e.falloutBps)} allowance makes ${lMid.starts} starts
      and the last ${lMid.lastLoadParts} need a third load: ${lMid.shortMinutes} min,
      ${usdCents(lMid.shortCents)}, not recovered. At ${fullLoadsQty} parts the starts fill two loads.
      Quote breaks that fill your loads, or put a part-load on the quote as its own charge.</li>
      <li><strong>One price per square foot does not fit.</strong> The same ${e.partName} comes out at
      ${perFt2(small.unitPriceCents)} a sq ft at ${small.quantity}, ${perFt2(mid.unitPriceCents)} at
      ${mid.quantity} and ${perFt2(large.unitPriceCents)} at ${large.quantity} in clear. A flat rate
      either loses the small job or prices the long run out of the work.</li>
      <li><strong>Power is pennies; handling is the cost.</strong> Power is ${usdCents(r.powerCents)} a
      part and chemistry ${usdCents(r.chemistryCents)}, against ${usdCents(runPerPart)} of station time
      at ${large.quantity}. Plugging, racking and unracking are ${(r.maskMinutes + e.rack.minutesPerPart + e.finish.minutesPerPart).toFixed(2)}
      min a part of bench time, more than the part's share of the line.</li>
      <li><strong>Black costs its dye step, not just its dye.</strong> At ${large.quantity} parts black is
      ${usdCents(bLarge.unitPriceCents - large.unitPriceCents)} a part more than clear; the dye itself is
      ${usdCents(black.dyeCents)} of that.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Pricing by area alone.</strong> It hides the plugs, the racking and the part-load,
      which are most of a small job.</li>
      <li><strong>Counting rack spots and forgetting the rectifier.</strong> A rack full of large parts
      can ask for more amps than the rectifier gives; the load is then smaller than the rack.</li>
      <li><strong>Quoting a redo as free.</strong> Each stripped part runs the whole line again and loses
      metal; a bore at the bottom of its tolerance may not survive a second coat. Ask before you promise
      one.</li>
      <li><strong>No lot charge.</strong> A load of a dozen parts runs the same minutes as a full one.</li>
      <li><strong>Leaving out the contact mark and the masking.</strong> Where the rack touches and what
      must stay bare are the customer's call; ask, and time the masking per hole.</li>
      <li><strong>Assuming the alloy.</strong> Castings and high-silicon or high-copper alloys can need
      a different cycle or look different; read the material on the purchase order.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not measure surface area, size a rectifier load or count loads: you work out the
    area, the parts per load and each station's share, and type them in. Each quote line then carries
    the customer's parts as customer-supplied material (no material charge), one operation per station
    at that station's rate (bench, anodize line, dye and seal tanks), the bath check, the colour check
    and the first-piece check as setups charged once per quantity break, plugs, power, chemistry and dye
    as extras per part, the strip-and-redo allowance as fallout, so the station shares are priced on the
    starts, and the line minimum as the lot charge. Every quantity break then follows, every figure
    showing the rate it came from. Both tables are priced to the cent the app gives for the same inputs,
    checked by a test in its code. The load count is yours: the app charges each part its share. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For anodizing sent out to a vendor with a lot minimum rather than done in house, see
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; for chem film (chromate conversion) on aluminum, racked on the same kind of line
    with no current, <a class="link" href="${href(ctx, "/how-to-quote-chem-film")}">how to quote chem
    film</a>; for the parts before they are anodized,
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote a CNC machining
    job</a> and <a class="link" href="${href(ctx, "/how-to-quote-deburring")}">how to quote
    deburring</a>; for a bead-blasted satin finish before the anodize,
    <a class="link" href="${href(ctx, "/how-to-quote-bead-blasting")}">how to quote bead blasting</a>; for small parts plated in a barrel and priced per hundred,
    <a class="link" href="${href(ctx, "/how-to-quote-plating")}">how to quote plating</a>; for coating in your own powder line,
    <a class="link" href="${href(ctx, "/how-to-quote-powder-coating")}">how to quote powder coating</a>;
    for lot charges in general, <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">machine
    shop minimum charges</a>; for your rates, <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how
    to work out a shop hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, does not say what an anodize specification requires, and the
    currents, voltages, tank times, prices and rates in it are made up. Check every quote before you
    send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next anodizing job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches platers and shops with their own barrel line make ("how to quote zinc
 * plating", "zinc plating price per pound", "barrel plating cost per hundred", "how long to zinc plate
 * 0.0003"). Method plus one made-up job of plain steel pins priced per hundred: the area and weight of a
 * hundred, barrel loads as the lesser of the barrel's weight limit and what the rectifier drives, the
 * minutes under current to reach the thickness by Faraday's law, the zinc the coating holds, each
 * hundred's share of a load through the line and the bake oven, the bath check and first-piece check as
 * setups, priced in ./plating-example as plated and with a relief bake to the cent the app's costing
 * engine gives (apps/jobshop-quote/test/unit/site-plating-example.test.ts), then checked against the
 * whole barrel and oven loads. No industry figures, specification values or suppliers' prices are quoted.
 */
export function platingGuidePage(ctx: RenderContext): Html {
  const e = PLATE_EXAMPLE;
  const r = pricePlatingExample(e);
  const [plated, baked] = r.variants;
  if (!plated || !baked) throw new Error("the plating guide prices two variants");
  const [small, mid, large] = plated.breaks;
  const [bSmall, bMid, bLarge] = baked.breaks;
  const [lSmall, lMid, lLarge] = r.loads;
  const [oSmall, oMid] = r.bakeLoads;
  if (
    !small ||
    !mid ||
    !large ||
    !bSmall ||
    !bMid ||
    !bLarge ||
    !lSmall ||
    !lMid ||
    !lLarge ||
    !oSmall ||
    !oMid
  )
    throw new Error("the plating guide example quotes three quantities");
  const n = e.partsPerUnit;
  const pins = (units: number) => (units * n).toLocaleString("en-US");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const perLb = (cents: number) => usdCents(Math.round(cents / r.weightLbPerUnit));
  const perPin = (cents: number) => `${(cents / n).toFixed(2)}¢`;
  const roundingPct = ((r.perPartLineMinutes / r.perPartLineMinutesExact - 1) * 100).toFixed(1);
  const perPinCeil = Math.ceil(large.unitPriceCents / n);
  const perPinPct = ((perPinCeil / (large.unitPriceCents / n) - 1) * 100).toFixed(1);
  const lines: [string, (b: PlateBreak) => string][] = [
    ["Setup (bath check, first piece, oven)", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Zinc, power, chemistry and chromate", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Lot charge (line minimum)", (b) => usdCents(b.minimumAdjustmentCents)],
    ["Price per hundred", (b) => usdCents(b.unitPriceCents)],
    ["Price per pound", (b) => perLb(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (res: PlateVariantResult, caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${res.breaks.map((b) => html`<th scope="col">${pins(b.quantity)} ${e.partName}s</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${res.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  const loadRow = (l: PlateLoadCheck) =>
    html`<tr><th scope="row">${pins(l.quantity)}</th><td>${l.starts}</td><td>${l.loads} (last ${l.lastLoadUnits})</td><td>${l.minutesRun}</td><td>${l.chargedMinutes}</td><td>${usdCents(l.shortCents)}</td></tr>`;
  const loadTable = (rows: PlateLoadCheck[], caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Pins</th><th scope="col">Hundreds started</th><th scope="col">Loads</th><th scope="col">Minutes run</th><th scope="col">Minutes charged</th><th scope="col">Not recovered</th></tr></thead>
        <tbody>${rows.map(loadRow)}</tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote plating</h1>
    <p class="lead">Small parts are plated in a barrel by the pound, so a plating quote is set by the
    barrel load: how many parts its weight limit and the rectifier let in, the minutes under current
    the coating thickness takes, and the lot charge that pays for a barrel you run half full. Here is the
    method, a worked zinc plating example at ${pins(small.quantity)}, ${pins(mid.quantity)} and
    ${pins(large.quantity)} pins, as plated and with a relief bake, and why the price is per hundred, not
    per part.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in seven steps</h2>
    <ol>
      <li><strong>Read the purchase order for what changes the price.</strong> The metal (zinc, zinc-nickel,
      nickel, tin...), the thickness and where it is measured, the chromate or passivate colour and any
      sealer or topcoat, the base material and its hardness (hardened steel may need a bake after
      plating), threads or bores that must stay in gauge, whether the parts can tumble in a barrel or
      must hang on a rack, and the specification and certification the customer wants. A missing
      thickness, colour or bake requirement is a question to the customer, not a guess.</li>
      <li><strong>Choose barrel or rack.</strong> Small, sturdy parts that will not tangle, nest or
      scratch go in a barrel and are quoted by weight or per hundred; large or delicate parts hang on a
      rack and are quoted per part, the way <a class="link" href="${href(ctx, "/how-to-quote-anodizing")}">an
      anodize load</a> is.</li>
      <li><strong>Work out a unit's area and weight.</strong> Quote a hundred (or a thousand, or a
      pound) as the unit: a part's area × the parts in the unit, in square feet (square inches ÷ 144);
      its weight from the drawing, the customer's count by weight, or a sample on your scale.</li>
      <li><strong>Find the units per barrel load.</strong> The barrel takes at most its weight limit,
      and the rectifier drives at most its amps ÷ (area × your current density). The load is the lesser
      of the two.</li>
      <li><strong>Time the plating from the thickness.</strong> Faraday's law gives the coating built a
      minute at your current density and your bath's efficiency; the thickness ÷ that rate is the
      minutes under current. Add the cleaning, pickling, rinses, chromate and drying around it for the
      load's cycle, and divide by the units in the load. Do the same for a bake oven by its capacity.</li>
      <li><strong>Charge the once-per-job work once.</strong> The bath analysis before the job, the
      first-piece thickness check and loading the bake oven are setups: the same at
      ${pins(small.quantity)} pins or ${pins(large.quantity)}.</li>
      <li><strong>Add an allowance for rework and loss, a lot charge, and quote every quantity.</strong>
      Parts that come out thin are stripped and plated again, and a few small parts are lost in every
      barrel, so plan the units started, not just the units shipped. Then repeat the sum at each break
      and count the barrel and oven loads the starts need.</li>
    </ol>

    <h2>A worked example</h2>
    <p>Customer-supplied plain steel ${e.partName}s, ${e.pin.diameterIn} in diameter ×
    ${e.pin.lengthIn} in long, barrel zinc plated to ${e.thicknessIn} in with a clear chromate, quoted per
    hundred. <strong>Every number here is made up to show the arithmetic</strong>; they are not typical
    currents, efficiencies, thicknesses, bake times, prices, rates or allowances for any metal,
    specification, line, region or trade. Use your own. The only physics is Faraday's law and the
    densities of steel and zinc.</p>
    <ul>
      <li><strong>Area and weight:</strong> a pin's side π × ${e.pin.diameterIn} × ${e.pin.lengthIn} plus
      its two ends is ${r.areaIn2PerPart.toFixed(4)} sq in; a hundred are ${r.areaFt2PerUnit.toFixed(4)}
      sq ft. Its volume × ${PLATE_STEEL_LB_PER_IN3} lb per cubic inch for steel is
      ${r.weightLbPerPart.toFixed(4)} lb; a hundred weigh ${r.weightLbPerUnit.toFixed(3)} lb.</li>
      <li><strong>Hundreds per barrel load:</strong> the ${e.barrelLoadLb} lb barrel takes
      ${r.unitsByWeight} hundreds. At ${e.currentDensityAsf} amps per sq ft a hundred draws
      ${r.ampsPerUnit.toFixed(2)} A, so the ${e.rectifierAmps} A rectifier could drive ${r.unitsByAmps}.
      A load is ${r.unitsPerLoad} hundreds (${pins(r.unitsPerLoad)} pins):
      ${r.loadLimit === "weight" ? "the barrel's weight limit, not the rectifier, sets it" : "the rectifier, not the barrel's weight limit, sets it"}.</li>
      <li><strong>Minutes under current:</strong> zinc builds
      (current density × efficiency × ${ZINC.molarMass} g/mol) ÷ (${ZINC.electrons} × ${FARADAY.toLocaleString("en-US")} C/mol ×
      ${ZINC.densityGcm3} g/cm³). At ${e.currentDensityAsf} ASF and a made-up ${pctBps(e.cathodeEfficiency * 10_000)}
      cathode efficiency that is ${(r.inchesPerMinute * 1e6).toFixed(2)} millionths of an inch a minute, so
      ${e.thicknessIn} in takes ${r.plateMinutesExact.toFixed(1)} min, called ${r.plateMinutes}. Barrel
      parts tumble in and out of the current, so check the real rate on your own first loads.</li>
      <li><strong>Weigh, count and load</strong> at the ${machineName(e.load.machine)} at
      ${rateOf(e.load.machine)} an hour: ${e.load.minutesPerUnit} min a hundred.</li>
      <li><strong>Clean, pickle, plate and chromate</strong> on the ${machineName(e.line.machine)} at
      ${rateOf(e.line.machine)} an hour: ${r.plateMinutes} min plating and ${e.line.otherStepsMinutes} min of
      the other steps is a ${r.loadCycleMinutes} min load of ${r.unitsPerLoad} hundreds,
      ${r.lineMinutesExact.toFixed(4)} min a hundred, rounded up to ${r.lineMinutes};
      ${e.line.bathCheckMinutes} min to analyse the bath once for the job.</li>
      <li><strong>Relief bake</strong>, when the purchase order calls for one, in the
      ${machineName(e.bake.machine)} at ${rateOf(e.bake.machine)} an hour: the trays take
      ${e.bake.capacityLb} lb, ${r.unitsPerBake} hundreds, for a made-up ${e.bake.cycleHours} h cycle,
      ${r.bakeMinutes} min a hundred, and ${e.bake.setupMinutes} min to load the oven and record the
      cycle once.</li>
      <li><strong>Unload, inspect, count by weight and pack</strong> at the
      ${machineName(e.finish.machine)}: ${e.finish.minutesPerUnit} min a hundred, and a
      ${e.finish.firstPieceCheckMinutes} min first-piece thickness check once per job.</li>
      <li><strong>Zinc, power, chemistry and chromate:</strong> ${r.areaFt2PerUnit.toFixed(4)} sq ft ×
      ${e.thicknessIn} in of zinc at ${ZINC.densityGcm3} g/cm³ is ${r.zincGramsPerUnit.toFixed(2)} g a
      hundred, ${usdCents(r.zincCents)} at ${usdCents(e.zincCentsPerLb)} a pound of anode.
      ${r.ampsPerUnit.toFixed(2)} A × ${e.tankVolts} V × ${r.plateMinutes} min is
      ${r.kwhPerUnit.toFixed(4)} kWh, ${usdCents(r.powerCents)} at ${usdCents(e.powerCentsPerKwh)} a kWh.
      Chemistry at ${usdCents(e.chemistryCentsPerFt2)} a sq ft is ${usdCents(r.chemistryCents)}, the
      chromate at ${usdCents(e.chromateCentsPerFt2)} a sq ft ${usdCents(r.chromateCents)}.</li>
      <li><strong>Rework and loss:</strong> ${pctBps(e.falloutBps)} of the hundreds started are expected
      to be stripped and plated again or lost, so ${small.quantity}, ${mid.quantity} and
      ${large.quantity.toLocaleString("en-US")} hundreds are priced on ${small.starts}, ${mid.starts} and
      ${large.starts.toLocaleString("en-US")} started.</li>
      <li><strong>Markup and lot charge:</strong> ${pctBps(e.materialMarkupBps)} on zinc, power, chemistry
      and chromate, none on labor (the shop rates are taken to hold the margin already); a
      ${usdCents(e.minimumLineCents)} minimum per line as the lot charge.</li>
    </ul>
    ${table(plated, `${plated.label}, per hundred pins at three quantities. Each component is rounded to the cent, then summed; the price per hundred is rounded up to the cent.`)}
    ${table(baked, `The same ${e.partName}s ${baked.label.toLowerCase()}: a relief bake after plating, with the oven loaded once per job.`)}
    <p>Then count the barrel loads the starts need, against the line minutes the per-hundred share
    charges, and the same for the oven:</p>
    ${loadTable(r.loads, `The ${machineName(e.line.machine).toLowerCase()} at each break: loads of ${r.unitsPerLoad} hundreds, ${r.loadCycleMinutes} min each, at ${rateOf(e.line.machine)} an hour.`)}
    ${loadTable(r.bakeLoads, `The ${machineName(e.bake.machine).toLowerCase()} at each break: loads of ${r.unitsPerBake} hundreds, ${e.bake.cycleHours * 60} min each, at ${rateOf(e.bake.machine)} an hour.`)}
    <p>What the tables show:</p>
    <ul>
      <li><strong>Price per hundred, not per pin.</strong> Worked per pin, the line's share is
      ${r.perPartLineMinutesExact.toFixed(4)} min, which typed to the hundredth of a minute becomes
      ${r.perPartLineMinutes}: ${roundingPct}% more line time than ran. And at
      ${pins(large.quantity)} pins the price is ${perPin(large.unitPriceCents)} a pin; rounded up to a
      whole cent it would be ${perPinCeil}¢, ${perPinPct}% more. Quoting the hundred as the unit keeps
      both roundings small.</li>
      <li><strong>The lot charge pays for the small barrel.</strong> ${pins(small.quantity)} pins are
      ${lSmall.starts} hundreds in one load the line runs for ${lSmall.minutesRun} min, while the shares
      charge ${lSmall.chargedMinutes}: ${usdCents(lSmall.shortCents)} of line time the pins do not pay
      for. The ${usdCents(e.minimumLineCents)} minimum adds ${usdCents(small.minimumAdjustmentCents)} as
      plated and ${usdCents(bSmall.minimumAdjustmentCents)} baked, so both come to
      ${usdCents(small.totalCents)}: at this size the bake costs the customer nothing extra, and the
      oven's ${oSmall.minutesRun} min cycle for ${oSmall.starts} hundreds is paid only by the minimum.</li>
      <li><strong>A bake is a lot of its own.</strong> ${pins(mid.quantity)} pins fill the oven a fraction
      (${oMid.starts} of ${r.unitsPerBake} hundreds), but it runs the whole ${oMid.minutesRun} min cycle:
      ${usdCents(oMid.shortCents)} of oven time the per-hundred share does not charge. Put the full cycle
      on the quote as the bake's own setup, or bake several customers' work together and say so.</li>
      <li><strong>Weight sets the barrel, so quote by weight too.</strong> The barrel fills by pounds
      before the rectifier runs out of amps, so a heavier part of the same area costs more per square
      foot. The same pins come out at ${perLb(small.unitPriceCents)} a pound at ${pins(small.quantity)},
      ${perLb(mid.unitPriceCents)} at ${pins(mid.quantity)} and ${perLb(large.unitPriceCents)} at
      ${pins(large.quantity)} as plated. A flat rate per pound either loses the small order or prices the
      long run out of the work.</li>
      <li><strong>Zinc and power are pennies; the line's time is the cost.</strong> Zinc is
      ${usdCents(r.zincCents)} a hundred and power ${usdCents(r.powerCents)}, against
      ${usdCents(Math.round(large.runCents / large.starts))} of station time a hundred at
      ${pins(large.quantity)}. The thickness is what moves the price: it sets the minutes under current,
      and so the loads a day.</li>
      <li><strong>The bake costs its oven time.</strong> At ${pins(large.quantity)} pins baked is
      ${usdCents(bLarge.unitPriceCents - large.unitPriceCents)} a hundred more than plated.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Quoting per part at a rounded price.</strong> On parts worth a few cents each, a
      price rounded up or down to the cent is a large share of the job.</li>
      <li><strong>Counting the rectifier and forgetting the barrel's weight limit</strong>, or the other
      way round. The load is the lesser of the two.</li>
      <li><strong>Leaving the thickness to the operator.</strong> Twice the thickness is about twice the
      minutes under current; read it on the purchase order and time it.</li>
      <li><strong>Missing the bake.</strong> Hardened steel parts may need a bake soon after plating; a
      purchase order that calls one out and a quote that leaves it off is a job you lose money on, or
      parts that fail in service. Ask about hardness when the order does not say.</li>
      <li><strong>No lot charge.</strong> A barrel of a thousand pins runs the same minutes as a full
      one.</li>
      <li><strong>Assuming barrel works for the part.</strong> Long thin parts tangle, flat parts nest,
      and threads can be damaged tumbling; those go on a rack and are priced per part.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not measure surface area, work out a plating rate or count barrel loads: you work
    out the area and weight, the units per load and each station's share, and type them in, with the
    quote's quantity in hundreds. Each quote line then carries the customer's parts as
    customer-supplied material (no material charge), one operation per station at that station's rate
    (bench, barrel line, bake oven), the bath check, the first-piece check and the oven loading as
    setups charged once per quantity break, zinc, power, chemistry and chromate as extras per hundred,
    the rework allowance as fallout, so the station shares are priced on the hundreds started, and the
    line minimum as the lot charge. Every quantity break then follows, every figure showing the rate it
    came from. Both tables are priced to the cent the app gives for the same inputs, checked by a test in
    its code. The load count is yours: the app charges each hundred its share. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For plating sent out to a vendor with a lot minimum rather than done in house, see
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; for aluminum parts on your own anodize line,
    <a class="link" href="${href(ctx, "/how-to-quote-anodizing")}">how to quote anodizing</a>; for
    hardening before plating, <a class="link" href="${href(ctx, "/how-to-quote-heat-treating")}">how to
    quote heat treating</a>; for steel parts blackened in bulk baskets instead,
    <a class="link" href="${href(ctx, "/how-to-quote-black-oxide")}">how to quote black oxide</a>; for lot charges in general,
    <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">machine shop minimum charges</a>;
    for your rates, <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a
    shop hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, does not say what a plating specification requires or whether a
    part needs a bake, and the currents, efficiencies, thicknesses, bake times, prices and rates in it
    are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next plating job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches passivation shops and machine shops with their own stainless line make
 * ("how to quote passivation", "passivation cost per part", "citric vs nitric passivation cost",
 * "passivation lot charge"). Method plus one made-up job of turned 303 stainless fittings: the wetted area
 * and weight, parts per basket as the lesser of the basket's weight limit and the spots that keep parts
 * apart, each part's share of a trip down the line, the bath check and verification test as setups,
 * chemistry per part, the certificate per lot, an outside lab test with its lot charge, priced in
 * ./passivation-example in citric and in nitric with a lab test to the cent the app's costing engine
 * gives (apps/jobshop-quote/test/unit/site-passivation-example.test.ts), then checked against the whole
 * trips the starts need. No industry figures, specification values, bath recipes or labs' prices are
 * quoted.
 */
export function passivationGuidePage(ctx: RenderContext): Html {
  const e = PASS_EXAMPLE;
  const r = pricePassivationExample(e);
  const [citric, nitric] = r.variants;
  if (!citric || !nitric) throw new Error("the passivation guide prices two variants");
  const [small, mid, large] = citric.breaks;
  const [nSmall, nMid, nLarge] = nitric.breaks;
  const [lSmall, lMid] = citric.loads;
  const lab = nitric.finishing[0];
  if (!small || !mid || !large || !nSmall || !nMid || !nLarge || !lSmall || !lMid || !lab)
    throw new Error("the passivation guide example quotes three quantities");
  const n = (q: number) => q.toLocaleString("en-US");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const mills = (m: number) => `$${(m / 1000).toFixed(3)}`;
  const each = (b: PassBreak) =>
    b.unitPriceMills != null ? mills(b.unitPriceMills) : usdCents(b.unitPriceCents);
  const perLb = (b: PassBreak) =>
    usdCents(Math.round(b.totalCents / (b.quantity * r.weightLbPerPart)));
  const lineRoundingPct = ((nitric.lineMinutes / nitric.lineMinutesExact - 1) * 100).toFixed(1);
  const wholeTrips = lMid.loads - 1;
  const fitsTrips = largestQuantityInLoads(wholeTrips, r.partsPerLoad, e.falloutBps);
  const fitsStarts = startsFor(fitsTrips, e.falloutBps);
  const v0 = e.variants[0];
  const v1 = e.variants[1];
  if (!v0 || !v1) throw new Error("the passivation guide prices two variants");
  const lines: [string, (b: PassBreak) => string][] = [
    ["Parts started", (b) => n(b.starts)],
    ["Setup (bath check, verification test)", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Lab test (outside, per lot)", (b) => usdCents(b.finishingCents)],
    ["Chemistry and certificate", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Lot charge (line minimum)", (b) => usdCents(b.minimumAdjustmentCents)],
    ["Price each", each],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (res: PassVariantResult, caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${res.breaks.map((b) => html`<th scope="col">${n(b.quantity)} ${e.partName}s</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${res.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  const loadRow = (l: PassLoadCheck) =>
    html`<tr><th scope="row">${n(l.quantity)}</th><td>${n(l.starts)}</td><td>${l.loads} (last ${l.lastLoadParts})</td><td>${n(l.minutesRun)}</td><td>${l.chargedMinutes}</td><td>${usdCents(l.shortCents)}</td></tr>`;
  const loadTable = (res: PassVariantResult, caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">${e.partName[0]?.toUpperCase()}${e.partName.slice(1)}s</th><th scope="col">Started</th><th scope="col">Trips</th><th scope="col">Minutes run</th><th scope="col">Minutes charged</th><th scope="col">Not recovered</th></tr></thead>
        <tbody>${res.loads.map(loadRow)}</tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote passivation</h1>
    <p class="lead">Passivating stainless is a short trip down a tank line, so the quote is set less by the
    acid than by the basket: how many parts fit without touching, how many trips the order takes, and
    the lot charge, certificate and lab test that cost the same for ${n(small.quantity)} parts as for
    ${n(large.quantity)}. Here is the method, a worked example at ${n(small.quantity)},
    ${n(mid.quantity)} and ${n(large.quantity)} stainless fittings in citric acid and in nitric acid with
    a lab test, and the quantity that saves a whole trip.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in seven steps</h2>
    <ol>
      <li><strong>Read the purchase order for what changes the price.</strong> The alloy and its
      condition (free-machining grades and hardened martensitic grades behave differently in the acid),
      the specification and the method or type it names (citric or nitric, and any oxidiser), the tests
      it asks for and who runs them, a certificate of conformance or test report, packaging, and whether
      the parts arrive clean or still carry cutting oil. A missing method or test is a question to the
      customer, not a guess.</li>
      <li><strong>Work out a part's wetted area and weight.</strong> Every face the acid touches counts:
      the outside, bores and both ends. The area drives chemistry; the weight checks the basket.</li>
      <li><strong>Find the parts per basket.</strong> A basket takes at most its weight limit, and at most
      the spots that keep parts from nesting, touching or holding acid in a pocket. The basket holds the
      lesser of the two; the trip holds that × the baskets the tanks take together.</li>
      <li><strong>Time the trip and share it.</strong> The cleaner, rinses, acid, final rinses and drying
      are one cycle for the whole trip. The cycle ÷ the parts in a trip is each part's share of the line,
      rounded up to the time you type.</li>
      <li><strong>Charge the once-per-job work once.</strong> The bath concentration check before the job
      and the verification test on sample parts are setups; the certificate is written once per lot; an
      outside lab test is billed per lot, whatever the count.</li>
      <li><strong>Add an allowance for parts that come back.</strong> Parts that fail the test or show
      stains are cleaned and passivated again, or rejected, so plan the parts started, not just the parts
      shipped.</li>
      <li><strong>Add a lot charge, quote every quantity and count the trips.</strong> Then repeat the sum
      at each break and check how many trips the starts take, and how full the last one is.</li>
    </ol>

    <h2>A worked example</h2>
    <p>Customer-supplied turned 303 stainless ${e.partName}s, ${e.part.diameterIn} in across with a
    ${e.part.boreIn} in through bore, ${e.part.lengthIn} in long, quoted two ways: in citric acid with a
    certificate of conformance, and in nitric acid with a lab test sent out once per lot.
    <strong>Every number here is made up to show the arithmetic</strong>; they are not typical tank
    times, temperatures, basket sizes, chemistry costs, lab prices, rates or allowances for any alloy,
    specification, line, region or trade, and nothing here says which method or test a part needs. Use
    your own. The only physics is a cylinder's area and volume and stainless steel's density.</p>
    <ul>
      <li><strong>Area and weight:</strong> the outside π × ${e.part.diameterIn} × ${e.part.lengthIn}, the
      bore π × ${e.part.boreIn} × ${e.part.lengthIn} and the two ring-shaped ends come to
      ${r.areaIn2PerPart.toFixed(2)} sq in, ${r.areaFt2PerPart.toFixed(4)} sq ft. The ring × the length is
      the metal's volume; × ${STAINLESS_LB_PER_IN3} lb per cubic inch it weighs
      ${r.weightLbPerPart.toFixed(3)} lb.</li>
      <li><strong>Parts per basket:</strong> the ${e.basket.maxLb} lb limit would take
      ${r.partsByWeight} ${e.partName}s, but the basket has ${e.basket.spots} spots, so it holds
      ${r.partsPerBasket}:
      ${r.basketLimit === "spots" ? "the spots, not the weight, set it" : "the weight limit, not the spots, sets it"}.
      The tanks take ${e.basketsPerLoad} baskets, so a trip is ${r.partsPerLoad} parts.</li>
      <li><strong>Load the baskets</strong> at the ${machineName(e.load.machine)} at
      ${rateOf(e.load.machine)} an hour: ${e.load.minutesPerPart} min a part, one part to a spot.</li>
      <li><strong>The line</strong>, ${machineName(e.line.machine).toLowerCase()} at
      ${rateOf(e.line.machine)} an hour: ${e.line.otherStepsMinutes} min of cleaning, rinses and drying
      plus ${v0.acidMinutes} min in citric is a ${citric.cycleMinutes} min trip, ${citric.lineMinutes} min a
      part; with ${v1.acidMinutes} min in nitric a ${nitric.cycleMinutes} min trip,
      ${nitric.lineMinutesExact.toFixed(4)} min a part, typed as ${nitric.lineMinutes}. The bath check is
      ${e.line.bathCheckMinutes} min once per job.</li>
      <li><strong>Unload, inspect and bag</strong> at the ${machineName(e.finish.machine)}:
      ${e.finish.minutesPerPart} min a part, and ${e.finish.verificationTestMinutes} min of verification
      testing on sample parts once per job.</li>
      <li><strong>Chemistry and certificate:</strong> ${usdCents(v0.chemistryCentsPerFt2)} a sq ft in citric
      is ${usdCents(citric.chemistryCents)} a part, ${usdCents(v1.chemistryCentsPerFt2)} in nitric
      ${usdCents(nitric.chemistryCents)}; the certificate of conformance is ${usdCents(e.certLotCents)} a
      lot. Both are marked up ${pctBps(e.materialMarkupBps)}.</li>
      <li><strong>Lab test:</strong> in the nitric quote, a ${lab.label.toLowerCase()} at
      ${usdCents(lab.lotChargeCents)} a lot, marked up ${pctBps(e.outsideServiceMarkupBps)} as an outside
      service.</li>
      <li><strong>Parts that come back:</strong> ${pctBps(e.falloutBps)} of the parts started, so
      ${n(small.quantity)}, ${n(mid.quantity)} and ${n(large.quantity)} are priced on ${n(small.starts)},
      ${n(mid.starts)} and ${n(large.starts)} started.</li>
      <li><strong>Markup and lot charge:</strong> none on labor (the shop rates are taken to hold the margin
      already); a ${usdCents(e.minimumLineCents)} minimum per line as the lot charge.</li>
    </ul>
    ${table(citric, `${citric.label}, at three quantities. Each component is rounded to the cent, then summed; under a dollar a part the price each is rounded up to the tenth of a cent, otherwise to the cent.`)}
    ${table(nitric, `${nitric.label}: the same ${e.partName}s, a longer acid step, dearer chemistry and a lab test billed once per lot.`)}
    <p>Then count the trips the starts need, against the line minutes the per-part share charges:</p>
    ${loadTable(citric, `The line in citric: trips of ${r.partsPerLoad} parts, ${citric.cycleMinutes} min each, at ${rateOf(e.line.machine)} an hour.`)}
    <p>What the tables show:</p>
    <ul>
      <li><strong>The small lot is all fixed cost.</strong> ${n(small.quantity)} ${e.partName}s start
      ${lSmall.starts}, a trip a fifth full of the ${r.partsPerLoad} it holds: the line runs ${lSmall.minutesRun} min while the shares
      charge ${lSmall.chargedMinutes}, ${usdCents(lSmall.shortCents)} not recovered. In citric the
      ${usdCents(e.minimumLineCents)} minimum adds ${usdCents(small.minimumAdjustmentCents)}, so the order
      is ${usdCents(small.totalCents)}, ${each(small)} a part.</li>
      <li><strong>The lab test sets the small nitric price.</strong> At ${n(nSmall.quantity)} parts the
      lab's ${usdCents(lab.lotChargeCents)} is ${Math.round((nSmall.finishingCents / nSmall.costCents) * 100)}% of the
      cost and the order comes to ${usdCents(nSmall.totalCents)}, above the minimum on its own; at
      ${n(nLarge.quantity)} it is ${mills(Math.round((nLarge.finishingCents * 10) / nLarge.quantity))} a part.
      Ask whether the test is wanted per lot, per shipment or per year before you price it.</li>
      <li><strong>The last trip is the expensive one.</strong> ${n(mid.quantity)} parts start
      ${n(lMid.starts)}: ${lMid.loads} trips, the last with ${lMid.lastLoadParts} parts in it, and
      ${usdCents(lMid.shortCents)} of line time the shares do not pay for. ${n(fitsTrips)} parts start
      ${n(fitsStarts)} and fit in ${wholeTrips} full trips; when the customer's count is near a trip size, offer that quantity too.</li>
      <li><strong>Spots, not weight, fill the basket, so quote per part.</strong> The basket is full at
      ${r.partsPerBasket} ${e.partName}s with weight to spare, so a price per pound would charge a heavy
      part more for the same spot. In citric these come to ${perLb(mid)} a pound at ${n(mid.quantity)} and
      ${perLb(large)} at ${n(large.quantity)}; a lighter part in the same spot would pay more a pound for
      the same line time.</li>
      <li><strong>Chemistry is pennies; the trip is the cost.</strong> The acid and cleaner are
      ${usdCents(citric.chemistryCents)} to ${usdCents(nitric.chemistryCents)} a part, against
      ${usdCents(Math.round(large.runCents / large.starts))} of station time a part at
      ${n(large.quantity)} in citric. The acid step's minutes move the price more than its price does:
      nitric's longer step is ${each(nLarge)} against ${each(large)} each at ${n(large.quantity)}, with
      the lab test spread thin.</li>
      <li><strong>Round the share up, not down.</strong> Nitric's ${nitric.lineMinutesExact.toFixed(4)} min
      a part typed as ${nitric.lineMinutes} charges ${lineRoundingPct}% more line time than a full trip
      runs, which a part-full last trip soon uses up.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Pricing by the pound when spots fill the basket.</strong> Small, light parts that must
      not touch take the line's time by count, not by weight.</li>
      <li><strong>Forgetting the parts still carry oil.</strong> Parts that arrive dirty need a longer or
      extra clean before the acid; ask, or quote it as its own step.</li>
      <li><strong>Leaving the test and the paperwork off.</strong> A verification test, a lab test and a
      certificate cost the same on a small lot as a big one; price each where it belongs, per job or per
      lot.</li>
      <li><strong>No lot charge.</strong> A trip with a handful of parts runs the same cycle as a full
      one.</li>
      <li><strong>Ignoring blind holes and pockets.</strong> Parts that trap acid need fewer to a basket,
      more rinsing, or a rack; that changes the spots and the trip.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not measure surface area, fill baskets or count trips: you work out the area and
    weight, the parts per trip and each station's share, and type them in. Each quote line then carries
    the customer's parts as customer-supplied material (no material charge), one operation per station at
    that station's rate (bench and passivation line), the bath check and the verification test as setups
    charged once per quantity break, the chemistry as an extra per part and the certificate as an extra
    per lot, the lab test as an outside finishing operation with its lot charge, the allowance for parts
    that come back as fallout, so the station shares are priced on the parts started, and the line minimum
    as the lot charge. Under a dollar a part the app prices each to the tenth of a cent, so rounding up
    does not add to a big order. Both tables are priced to the cent the app gives for the same inputs,
    checked by a test in its code. The trip count is yours: the app charges each part its share. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For passivation sent out to a vendor with a lot minimum rather than done in house, see
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; for the turned parts before they are passivated,
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to quote CNC turning</a> and
    <a class="link" href="${href(ctx, "/how-to-quote-swiss-machining")}">how to quote Swiss machining</a>;
    for the machining itself by grade, <a class="link" href="${href(ctx, "/how-to-quote-stainless-steel-machining")}">how
    to quote stainless steel machining</a>;
    for small steel parts plated in a barrel, <a class="link" href="${href(ctx, "/how-to-quote-plating")}">how
    to quote plating</a>; for steel parts blackened in bulk,
    <a class="link" href="${href(ctx, "/how-to-quote-black-oxide")}">how to quote black oxide</a>; for lot charges in general,
    <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">machine shop minimum charges</a>;
    for your rates, <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a
    shop hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, does not say what a passivation specification requires or which
    method or test a part needs, and the tank times, basket sizes, chemistry costs, lab prices and rates in
    it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next passivation job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches black oxide shops and machine shops with their own line make ("how to
 * quote black oxide", "black oxide cost per pound", "black oxide price per part", "black oxide lot
 * charge"). Method plus one made-up job of turned 1018 steel spacers: the area and weight, parts per bulk
 * basket from its weight limit, each part's share of a trip down the line, the bath check and first
 * colour check as setups, chemistry and oil per part, the certificate per lot, priced in
 * ./black-oxide-example clean from machining and scaled from heat treat (a pickle added to every trip)
 * to the cent the app's costing engine gives (apps/jobshop-quote/test/unit/site-black-oxide-example.test.ts),
 * then checked against the whole trips the starts need and a flat per-pound price list. No industry
 * figures, specification values, bath recipes or finishers' prices are quoted.
 */
export function blackOxideGuidePage(ctx: RenderContext): Html {
  const e = BO_EXAMPLE;
  const r = priceBlackOxideExample(e);
  const [clean, scaled] = r.variants;
  if (!clean || !scaled) throw new Error("the black oxide guide prices two variants");
  const [small, mid, large] = clean.breaks;
  const [sSmall, sMid, sLarge] = scaled.breaks;
  const [lSmall, lMid, lLarge] = clean.loads;
  const [pSmall, pMid, pLarge] = clean.pounds;
  const [spSmall, spMid, spLarge] = scaled.pounds;
  if (
    !small ||
    !mid ||
    !large ||
    !sSmall ||
    !sMid ||
    !sLarge ||
    !lSmall ||
    !lMid ||
    !lLarge ||
    !pSmall ||
    !pMid ||
    !pLarge ||
    !spSmall ||
    !spMid ||
    !spLarge
  )
    throw new Error("the black oxide guide example quotes three quantities");
  const v0 = e.variants[0];
  const v1 = e.variants[1];
  if (!v0 || !v1) throw new Error("the black oxide guide prices two variants");
  const n = (q: number) => q.toLocaleString("en-US");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const mills = (m: number) => `$${(m / 1000).toFixed(3)}`;
  const each = (b: BoBreak) =>
    b.unitPriceMills != null ? mills(b.unitPriceMills) : usdCents(b.unitPriceCents);
  const lineRoundingPct = ((clean.lineMinutes / clean.lineMinutesExact - 1) * 100).toFixed(1);
  const wholeTrips = lLarge.loads - 1;
  const fitsTrips = largestQuantityInBoLoads(wholeTrips, r.partsPerLoad, e.falloutBps);
  const fitsStarts = startsFor(fitsTrips, e.falloutBps);
  const flat = e.flatList;
  const lines: [string, (b: BoBreak) => string][] = [
    ["Parts started", (b) => n(b.starts)],
    ["Setup (bath check, first colour check)", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Chemistry, oil and certificate", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Lot charge (line minimum)", (b) => usdCents(b.minimumAdjustmentCents)],
    ["Price each", each],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (res: BoVariantResult, caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${res.breaks.map((b) => html`<th scope="col">${n(b.quantity)} ${e.partName}s</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${res.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  const loadRow = (l: BoLoadCheck) =>
    html`<tr><th scope="row">${n(l.quantity)}</th><td>${n(l.starts)}</td><td>${l.loads} (last ${l.lastLoadParts})</td><td>${n(l.minutesRun)}</td><td>${n(l.chargedMinutes)}</td><td>${usdCents(l.shortCents)}</td></tr>`;
  const loadTable = (res: BoVariantResult, caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Spacers</th><th scope="col">Started</th><th scope="col">Trips</th><th scope="col">Minutes run</th><th scope="col">Minutes charged</th><th scope="col">Not recovered</th></tr></thead>
        <tbody>${res.loads.map(loadRow)}</tbody>
      </table>
    </div>`;
  const poundRows = clean.pounds.map((p, i) => {
    const s = scaled.pounds[i] as BoPoundCheck;
    return html`<tr><th scope="row">${n(p.quantity)}</th><td>${p.pounds.toFixed(2)}</td><td>${usdCents(p.flatCents)}</td><td>${usdCents(p.quotedCentsPerLb)} (${usdCents(p.flatShortCents)} more)</td><td>${usdCents(s.quotedCentsPerLb)} (${usdCents(s.flatShortCents)} more)</td></tr>`;
  });
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote black oxide</h1>
    <p class="lead">Small steel parts go down a black oxide line by the basketful, so a price per pound
    looks like the natural way to quote them, and many price lists are written that way. It works only
    while the pound tracks what the line spends: the trips, the steps in each trip, and the bath check,
    colour check and certificate that cost the same for ${n(small.quantity)} parts as for
    ${n(large.quantity)}. Here is the method, a worked example at ${n(small.quantity)}, ${n(mid.quantity)}
    and ${n(large.quantity)} steel spacers arriving clean and arriving scaled from heat treat, and what a
    flat per-pound list would have charged for the same work.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in seven steps</h2>
    <ol>
      <li><strong>Read the purchase order for what changes the price.</strong> The steel and its
      condition (machined clean, or heat treated with scale, or rusty from storage), the specification
      and class it names, the finish over the black (oil, wax or a dry film), any test it asks for, a
      certificate of conformance, packaging, and whether parts must be kept apart or may tumble together
      in bulk. A missing specification or finish is a question to the customer, not a guess.</li>
      <li><strong>Work out a part's area and weight.</strong> Every face the solution touches counts:
      the outside, bores and both ends. The area drives chemistry and oil; the weight fills the
      basket.</li>
      <li><strong>Find the parts per basket.</strong> Small parts that may touch go in bulk, so a
      basket takes its weight limit ÷ a part's weight. Parts that must not touch, or that nest or trap
      solution, are racked or spaced instead, and then count, not weight, fills the basket. The trip
      holds the basket's parts × the baskets the tanks take together.</li>
      <li><strong>Time the trip and share it.</strong> The cleaner, rinses, any acid pickle, the
      blackening tank, the final rinse and the oil dip are one cycle for the whole trip. The cycle ÷ the
      parts in a trip is each part's share of the line, rounded up to the time you type. A pickle for
      scaled parts adds to every trip.</li>
      <li><strong>Charge the once-per-job work once.</strong> The bath check before the job and the
      first colour check are setups; the certificate is written once per lot.</li>
      <li><strong>Add an allowance for parts that come back.</strong> Parts with uneven colour, red rust
      or bare spots are stripped and run again, so plan the parts started, not just the parts
      shipped.</li>
      <li><strong>Add a lot charge, quote every quantity and check the result per pound.</strong> Repeat
      the sum at each break, count the trips the starts take, and set the price per pound it comes to
      beside your price list before you send it.</li>
    </ol>

    <h2>A worked example</h2>
    <p>Customer-supplied turned 1018 steel ${e.partName}s, ${e.part.diameterIn} in across with a
    ${e.part.boreIn} in through bore, ${e.part.lengthIn} in long, hot black oxided with an oil finish,
    quoted two ways: arriving clean from machining, and arriving scaled from heat treat, which needs an
    acid pickle in every trip. <strong>Every number here is made up to show the arithmetic</strong>;
    they are not typical tank times, temperatures, basket sizes, chemistry costs, finishers' prices,
    rates or allowances for any steel, specification, line, region or trade, and nothing here says which
    process or finish a part needs. Use your own. The only physics is a cylinder's area and volume and
    steel's density.</p>
    <ul>
      <li><strong>Area and weight:</strong> the outside π × ${e.part.diameterIn} × ${e.part.lengthIn}, the
      bore π × ${e.part.boreIn} × ${e.part.lengthIn} and the two ring-shaped ends come to
      ${r.areaIn2PerPart.toFixed(2)} sq in, ${r.areaFt2PerPart.toFixed(4)} sq ft. The ring × the length is
      the metal's volume; × ${STEEL_LB_PER_IN3} lb per cubic inch it weighs
      ${r.weightLbPerPart.toFixed(3)} lb.</li>
      <li><strong>Parts per basket:</strong> the spacers may touch, so they go in bulk: the
      ${e.basketMaxLb} lb limit ÷ ${r.weightLbPerPart.toFixed(3)} lb is ${r.partsPerBasket} ${e.partName}s.
      The tanks take ${e.basketsPerLoad} baskets, so a trip is ${r.partsPerLoad} parts.</li>
      <li><strong>Weigh the parts into the baskets</strong> at the ${machineName(e.load.machine)} at
      ${rateOf(e.load.machine)} an hour: ${e.load.minutesPerPart} min a part, counted by the scale.</li>
      <li><strong>The line</strong>, ${machineName(e.line.machine).toLowerCase()} at
      ${rateOf(e.line.machine)} an hour: ${e.line.otherStepsMinutes} min of cleaning, rinses and the oil
      dip plus ${e.line.blackenMinutes} min in the blackening tank is a ${clean.cycleMinutes} min trip,
      ${clean.lineMinutesExact.toFixed(4)} min a part, typed as ${clean.lineMinutes}. Scaled parts add
      ${v1.pickleMinutes} min of pickle and rinse: a ${scaled.cycleMinutes} min trip,
      ${scaled.lineMinutesExact.toFixed(4)} min a part, typed as ${scaled.lineMinutes}. The bath check is
      ${e.line.bathCheckMinutes} min once per job.</li>
      <li><strong>Dry, check the colour and bag by weight</strong> at the ${machineName(e.finish.machine)}:
      ${e.finish.minutesPerPart} min a part, and ${e.finish.colourCheckMinutes} min for the first colour
      check once per job.</li>
      <li><strong>Chemistry, oil and certificate:</strong> ${usdCents(v0.chemistryCentsPerFt2)} a sq ft for
      clean parts is ${usdCents(clean.chemistryCents)} a part; ${usdCents(v1.chemistryCentsPerFt2)} with the
      pickle is ${usdCents(scaled.chemistryCents)}. The certificate of conformance is
      ${usdCents(e.certLotCents)} a lot. Both are marked up ${pctBps(e.materialMarkupBps)}.</li>
      <li><strong>Parts that come back:</strong> ${pctBps(e.falloutBps)} of the parts started, so
      ${n(small.quantity)}, ${n(mid.quantity)} and ${n(large.quantity)} are priced on ${n(small.starts)},
      ${n(mid.starts)} and ${n(large.starts)} started.</li>
      <li><strong>Markup and lot charge:</strong> none on labor (the shop rates are taken to hold the margin
      already); a ${usdCents(e.minimumLineCents)} minimum per line as the lot charge.</li>
    </ul>
    ${table(clean, `${clean.label}, at three quantities. Each component is rounded to the cent, then summed; under a dollar a part the price each is rounded up to the tenth of a cent, otherwise to the cent.`)}
    ${table(scaled, `${scaled.label}: the same ${e.partName}s, a longer trip and dearer chemistry.`)}
    <p>Then count the trips the starts need, against the line minutes the per-part share charges:</p>
    ${loadTable(clean, `The line, clean parts: trips of ${r.partsPerLoad} parts, ${clean.cycleMinutes} min each, at ${rateOf(e.line.machine)} an hour.`)}
    <p>And set each quote beside a flat price list of ${usdCents(flat.centsPerLb)} a pound with a
    ${usdCents(flat.lotMinimumCents)} lot minimum (made up too), the kind of list that is quoted from the
    weight alone:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Pounds shipped (${e.partName}s × ${r.weightLbPerPart.toFixed(3)} lb), the flat list's charge, and each quote per pound with how much more it is than the list.</caption>
        <thead><tr><th scope="col">Spacers</th><th scope="col">Pounds</th><th scope="col">Flat list</th><th scope="col">Clean, a pound</th><th scope="col">Scaled, a pound</th></tr></thead>
        <tbody>${poundRows}</tbody>
      </table>
    </div>
    <p>What the tables show:</p>
    <ul>
      <li><strong>The small lot is all fixed cost.</strong> ${n(small.quantity)} ${e.partName}s start
      ${lSmall.starts}, a trip well under half full of the ${r.partsPerLoad} it holds: the line runs
      ${lSmall.minutesRun} min while the shares charge ${lSmall.chargedMinutes},
      ${usdCents(lSmall.shortCents)} not recovered. The ${usdCents(e.minimumLineCents)} minimum adds
      ${usdCents(small.minimumAdjustmentCents)} clean and ${usdCents(sSmall.minimumAdjustmentCents)}
      scaled, so both orders are ${usdCents(small.totalCents)}, ${each(small)} a part and
      ${usdCents(pSmall.quotedCentsPerLb)} a pound. A per-pound list needs its lot minimum for exactly this
      order.</li>
      <li><strong>A flat per-pound list undercharges the big orders here.</strong> At
      ${n(large.quantity)} clean ${e.partName}s the list's ${usdCents(pLarge.flatCents)} is
      ${usdCents(pLarge.flatShortCents)} under the quote and below the ${usdCents(large.costCents)} cost
      itself: ${usdCents(flat.centsPerLb)} a pound against ${usdCents(pLarge.quotedCentsPerLb)}. The made-up
      list is simply set too low for this line; the point is to work out your own cost per pound from the
      trip before you publish one.</li>
      <li><strong>Scale costs the same steel more.</strong> The pickle adds ${v1.pickleMinutes} min to every
      trip, so ${n(sLarge.quantity)} scaled ${e.partName}s come to ${usdCents(sLarge.totalCents)} against
      ${usdCents(large.totalCents)} clean, ${usdCents(spLarge.quotedCentsPerLb)} a pound against
      ${usdCents(pLarge.quotedCentsPerLb)}. A list that charges by weight alone charges both the same
      ${usdCents(spLarge.flatCents)}, ${usdCents(spLarge.flatShortCents)} short on the scaled order. Ask
      how the parts arrive, or price scaled and rusty work at its own rate.</li>
      <li><strong>The last trip.</strong> ${n(large.quantity)} parts start ${n(lLarge.starts)}:
      ${lLarge.loads} trips, the last with ${lLarge.lastLoadParts} parts in it. ${n(fitsTrips)} parts start
      ${n(fitsStarts)} and fit in ${wholeTrips} full trips; when the customer's count is near a trip size,
      offer that quantity too.</li>
      <li><strong>Rounding the share up pays for part-full trips.</strong> The clean share of
      ${clean.lineMinutesExact.toFixed(4)} min typed as ${clean.lineMinutes} charges ${lineRoundingPct}% more
      line time than full trips run, which is why the ${n(mid.quantity)} and ${n(large.quantity)} rows
      charge a little more than the line runs (a negative "not recovered") even with a part-full last
      trip.</li>
      <li><strong>Chemistry is pennies; the trip is the cost.</strong> Chemistry and oil are
      ${usdCents(clean.chemistryCents)} to ${usdCents(scaled.chemistryCents)} a part, against
      ${usdCents(Math.round(large.runCents / large.starts))} of station time a part at ${n(large.quantity)}
      clean.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>One per-pound price for every part.</strong> Weight fills a bulk basket, but it does not
      know about scale, blind holes, racking or a part too light to fill the basket's weight before it is
      full by volume. Check the list against the trip.</li>
      <li><strong>Not asking how the parts arrive.</strong> Heat-treat scale, rust or heavy cutting oil
      needs a pickle or a longer clean in every trip; quote it as its own step.</li>
      <li><strong>Leaving the paperwork off.</strong> A certificate costs the same on a small lot as a big
      one; price it per lot.</li>
      <li><strong>No lot charge.</strong> A trip with a handful of parts runs the same cycle as a full
      one.</li>
      <li><strong>Racked parts priced as bulk.</strong> Parts that must not touch take the line's time by
      count, not by weight; quote them per part, as in
      <a class="link" href="${href(ctx, "/how-to-quote-passivation")}">how to quote passivation</a>.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not measure surface area, fill baskets, count trips or keep a per-pound price
    list: you work out the area and weight, the parts per trip and each station's share, and type them
    in. Each quote line then carries the customer's parts as customer-supplied material (no material
    charge), one operation per station at that station's rate (bench and black oxide line), the bath check
    and the first colour check as setups charged once per quantity break, chemistry and oil as an extra
    per part and the certificate as an extra per lot, the allowance for parts that come back as fallout,
    so the station shares are priced on the parts started, and the line minimum as the lot charge. Under a
    dollar a part the app prices each to the tenth of a cent, so rounding up does not add to a big order.
    Both tables are priced to the cent the app gives for the same inputs, checked by a test in its code.
    The trip count and the per-pound check are yours. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For black oxide sent out to a finisher with a lot minimum rather than done in house, see
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; for small steel parts zinc plated in a barrel,
    <a class="link" href="${href(ctx, "/how-to-quote-plating")}">how to quote plating</a>; for the heat
    treat that leaves the scale, <a class="link" href="${href(ctx, "/how-to-quote-heat-treating")}">how to
    quote heat treating</a>; for the turned parts before they are blackened,
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to quote CNC turning</a>; for lot
    charges in general, <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">machine shop
    minimum charges</a>; for your rates,
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a shop hourly
    rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, does not say what a black oxide specification requires or which
    process or finish a part needs, and the tank times, basket sizes, chemistry costs, prices and rates in
    it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next black oxide job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches blasting shops and machine shops with their own cabinet make ("how to
 * quote bead blasting", "bead blasting price per part", "bead blasting cost per square inch", "masking
 * for bead blasting cost"). Method plus one made-up job of machined aluminium blocks: the blasted area,
 * the minutes at the nozzle from a coverage rate, handling per part, masking plugs and minutes when bores
 * and threads stay bright, media per part and the certificate per lot, priced in ./bead-blasting-example
 * blasted all over and masked to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-bead-blasting-example.test.ts), then checked against a flat
 * per-square-inch price list. No industry figures, specification values or finishers' prices are quoted.
 */
export function beadBlastingGuidePage(ctx: RenderContext): Html {
  const e = BB_EXAMPLE;
  const r = priceBeadBlastingExample(e);
  const [plain, masked] = r.variants;
  if (!plain || !masked) throw new Error("the bead blasting guide prices two variants");
  const [small, mid, large] = plain.breaks;
  const [mSmall, mMid, mLarge] = masked.breaks;
  const [aSmall, aMid, aLarge] = plain.areas;
  const [maSmall, , maLarge] = masked.areas;
  if (
    !small ||
    !mid ||
    !large ||
    !mSmall ||
    !mMid ||
    !mLarge ||
    !aSmall ||
    !aMid ||
    !aLarge ||
    !maSmall ||
    !maLarge
  )
    throw new Error("the bead blasting guide example quotes three quantities");
  const v1 = e.variants[1];
  if (!v1) throw new Error("the bead blasting guide prices two variants");
  const n = (q: number) => q.toLocaleString("en-US");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const mills = (m: number) => `$${(m / 1000).toFixed(3)}`;
  const each = (b: BbBreak) =>
    b.unitPriceMills != null ? mills(b.unitPriceMills) : usdCents(b.unitPriceCents);
  const perIn2 = (h: number) => `${(h / 100).toFixed(2)}¢`;
  const flat = e.flatList;
  const maskOp = masked.operations[0];
  const plainOp = plain.operations[0];
  if (!maskOp || !plainOp) throw new Error("the bead blasting guide has a prep step");
  const lines: [string, (b: BbBreak) => string][] = [
    ["Parts started", (b) => n(b.starts)],
    ["Setup (masking, media check, first part)", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Media, plugs and certificate", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Lot charge (line minimum)", (b) => usdCents(b.minimumAdjustmentCents)],
    ["Price each", each],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (res: BbVariantResult, caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${res.breaks.map((b) => html`<th scope="col">${n(b.quantity)} ${e.partName}s</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${res.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  const areaRows = plain.areas.map((a, i) => {
    const m = masked.areas[i];
    if (!m) throw new Error("both variants quote the same quantities");
    const vs = (short: number) =>
      short >= 0
        ? `${usdCents(short)} more than the list`
        : `${usdCents(-short)} less than the list`;
    return html`<tr><th scope="row">${n(a.quantity)}</th><td>${n(a.areaIn2)}</td><td>${usdCents(a.flatCents)}</td><td>${perIn2(a.quotedHundredthsCentPerIn2)} (${vs(a.flatShortCents)})</td><td>${perIn2(m.quotedHundredthsCentPerIn2)} (${vs(m.flatShortCents)})</td></tr>`;
  });
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote bead blasting</h1>
    <p class="lead">Bead blasting looks like it should be priced by the square inch: the nozzle has to
    pass over every face, so a bigger part takes longer. That holds only while the nozzle is most of
    the work. Getting each part in and out of the cabinet, plugging the bores and threads that must stay
    bright, and the media check and certificate that cost the same for ${n(small.quantity)} parts as for
    ${n(large.quantity)} do not care about area. Here is the method, a worked example at
    ${n(small.quantity)}, ${n(mid.quantity)} and ${n(large.quantity)} aluminium blocks blasted all over
    and with their holes masked, and what a flat per-square-inch list would have charged for the same
    work.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in seven steps</h2>
    <ol>
      <li><strong>Read the drawing and order for what changes the price.</strong> The finish it asks for
      (a media and a look, or a roughness to hit), which faces are blasted, which features must stay
      bright (threads, bores, sealing faces, datum surfaces), whether a sample or a finish standard
      decides the look, a certificate of conformance, and packaging that keeps the finish from being
      marked. A finish named only as "bead blast" is a question to the customer, not a guess.</li>
      <li><strong>Work out the blasted area.</strong> Every face the nozzle has to cover, less what is
      masked. Area drives the minutes at the nozzle and the media used.</li>
      <li><strong>Time the nozzle from a coverage rate you have measured.</strong> Blast a test part and
      time it: the square inches a minute your operator covers to an even finish, with your cabinet,
      media and pressure. The blasted area ÷ that rate is the nozzle's minutes a part.</li>
      <li><strong>Add the handling.</strong> Putting a part through the cabinet door, turning it to reach
      every face and taking it out costs the same for a small part as a big one. On small parts it can be
      most of the cabinet time.</li>
      <li><strong>Price the masking as its own work.</strong> Plugs, caps and tape cost money per part,
      and pushing them in and pulling them out is bench time per part, often as long as the blasting.
      Cutting tape and setting up the first part is a setup.</li>
      <li><strong>Charge the once-per-job work once, and allow for re-blasts.</strong> The media check
      and test coupon, the first-part look and the certificate are per job or per lot. Parts with a
      patchy finish or a missed edge are blasted again, so plan the parts started.</li>
      <li><strong>Add a lot charge, quote every quantity and check the result per square inch.</strong>
      Repeat the sum at each break and set the price per square inch it comes to beside your list before
      you send it.</li>
    </ol>

    <h2>A worked example</h2>
    <p>Customer-supplied machined 6061 aluminium ${e.partName}s, ${e.part.lengthIn} × ${e.part.widthIn} ×
    ${e.part.heightIn} in, glass bead blasted to a satin finish on every face, quoted two ways: blasted
    all over, and with four tapped holes and a bore plugged so they stay bright.
    <strong>Every number here is made up to show the arithmetic</strong>; they are not typical coverage
    rates, handling times, media costs, finishers' prices, rates or allowances for any media, pressure,
    specification, cabinet, region or trade, and nothing here says which finish or masking a part needs.
    Use your own. The only geometry is a block's six faces.</p>
    <ul>
      <li><strong>Area:</strong> 2 × (${e.part.lengthIn} × ${e.part.widthIn} + ${e.part.lengthIn} ×
      ${e.part.heightIn} + ${e.part.widthIn} × ${e.part.heightIn}) is ${n(r.areaIn2PerPart)} sq in a
      ${e.partName}. Masked, ${v1.maskedAreaIn2} sq in is under the plugs, so the nozzle covers
      ${masked.blastedAreaIn2}.</li>
      <li><strong>Degrease and wipe</strong> at the ${machineName(e.prep.machine)} at
      ${rateOf(e.prep.machine)} an hour: ${e.prep.minutesPerPart} min a part. Masked, plugging the holes
      adds ${v1.maskMinutesPerPart} min a part (${maskOp.cycleMinutesPerPart} min in all) and
      ${v1.maskSetupMinutes} min once to set up the first part.</li>
      <li><strong>The cabinet</strong>, ${machineName(e.blast.machine).toLowerCase()} at
      ${rateOf(e.blast.machine)} an hour: at ${e.coverageIn2PerMin} sq in a minute the nozzle takes
      ${plain.nozzleMinutesExact.toFixed(2)} min on ${n(r.areaIn2PerPart)} sq in, plus
      ${e.handlingMinutesPerPart} min to get the part in, turned and out: ${plain.cabinetMinutes} min a part
      (${masked.cabinetMinutes} masked). The media check and test coupon are ${e.mediaCheckMinutes} min
      once per job.</li>
      <li><strong>Blow off, look over and bag</strong> at the ${machineName(e.finish.machine)}:
      ${e.finish.minutesPerPart} min a part, and ${e.finish.firstPartMinutes} min for the first part once
      per job.</li>
      <li><strong>Media, plugs and certificate:</strong> glass bead and filters at
      ${usdCents(e.mediaCentsPerFt2)} a sq ft blasted is ${usdCents(plain.mediaCents)} a part;
      ${v1.plugsPerPart} plugs at ${usdCents(e.plugCents)} are ${usdCents(v1.plugsPerPart * e.plugCents)} a
      part when masked; the certificate of conformance is ${usdCents(e.certLotCents)} a lot. All are marked
      up ${pctBps(e.materialMarkupBps)}.</li>
      <li><strong>Re-blasts:</strong> ${pctBps(e.falloutBps)} of the parts started, so
      ${n(small.quantity)}, ${n(mid.quantity)} and ${n(large.quantity)} are priced on ${n(small.starts)},
      ${n(mid.starts)} and ${n(large.starts)} started.</li>
      <li><strong>Markup and lot charge:</strong> none on labor (the shop rates are taken to hold the margin
      already); a ${usdCents(e.minimumLineCents)} minimum per line as the lot charge.</li>
    </ul>
    ${table(plain, `${plain.label}, at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.`)}
    ${table(masked, `${masked.label}: the same ${e.partName}s with plugging, plugs and pulling the masking added.`)}
    <p>Then set each quote beside a flat price list of ${usdCents(flat.centsPerIn2)} a square inch with a
    ${usdCents(flat.lotMinimumCents)} lot minimum (made up too), the kind of list that is quoted from the
    part's size alone:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Square inches shipped (${e.partName}s × ${n(r.areaIn2PerPart)} sq in), the flat list's charge, and each quote per square inch against the list.</caption>
        <thead><tr><th scope="col">Blocks</th><th scope="col">Sq in</th><th scope="col">Flat list</th><th scope="col">All over, a sq in</th><th scope="col">Masked, a sq in</th></tr></thead>
        <tbody>${areaRows}</tbody>
      </table>
    </div>
    <p>What the tables show:</p>
    <ul>
      <li><strong>Masking is the price, not the blasting.</strong> At ${n(large.quantity)} ${e.partName}s
      the masked order is ${usdCents(mLarge.totalCents)} against ${usdCents(large.totalCents)} blasted all
      over, ${each(mLarge)} a part against ${each(large)}, though the nozzle covers less area. Plugging
      and pulling the masking takes ${v1.maskMinutesPerPart} min a part, longer than the nozzle's
      ${masked.nozzleMinutesExact.toFixed(2)}, and the plugs cost more than the media.</li>
      <li><strong>A flat per-square-inch list cannot see the masking.</strong> It charges both orders
      the same ${usdCents(maLarge.flatCents)} at ${n(large.quantity)}: ${usdCents(aLarge.flatCents - large.totalCents)}
      more than the quote for the plain blocks, and ${usdCents(maLarge.flatShortCents)} short on the masked
      ones, below their ${usdCents(mLarge.costCents)} cost. Ask what stays bright, and price masking per
      feature on top of any list.</li>
      <li><strong>Handling is a quarter of the cabinet here.</strong> Of the ${plain.cabinetMinutes} min a
      ${e.partName} spends in the cabinet, ${e.handlingMinutesPerPart} min is getting it in and out
      (${pctBps(plain.handlingShareBps)}). Halve the part's area and the nozzle time halves, the handling
      does not: per square inch, small parts cost more to blast.</li>
      <li><strong>The small lot is all fixed cost.</strong> ${n(small.quantity)} plain ${e.partName}s cost
      ${usdCents(small.costCents)}, so the ${usdCents(e.minimumLineCents)} minimum adds
      ${usdCents(small.minimumAdjustmentCents)}: ${usdCents(small.totalCents)},
      ${perIn2(aSmall.quotedHundredthsCentPerIn2)} a square inch against ${perIn2(aLarge.quotedHundredthsCentPerIn2)}
      at ${n(large.quantity)}. Masked, the setups and plugs carry it past the minimum to
      ${usdCents(mSmall.totalCents)}, ${usdCents(maSmall.flatShortCents)} more than the list's minimum.</li>
      <li><strong>Media is pennies; the minutes are the cost.</strong> Glass bead and filters are
      ${usdCents(plain.mediaCents)} a part, against ${usdCents(Math.round(large.runCents / large.starts))}
      of station time a part at ${n(large.quantity)} blasted all over.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>One price per square inch for every part.</strong> Area sets the nozzle's minutes, but
      not the handling, the masking or the lot's paperwork. Check the list against the minutes.</li>
      <li><strong>Not asking what stays bright.</strong> Threads, bores and sealing faces plugged or taped
      can double the price; quote masking per feature.</li>
      <li><strong>Guessing the coverage rate.</strong> Time a test part on your own cabinet with the
      customer's media and finish, and keep the figure with the quote.</li>
      <li><strong>No allowance for re-blasts.</strong> A patchy face or a missed edge goes back in the
      cabinet; plan the parts started.</li>
      <li><strong>No lot charge.</strong> Ten parts need the same media check, first-part look and
      certificate as five hundred.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not measure surface area, time a nozzle or count masking plugs: you work out the
    area, the minutes at the nozzle and the handling, and type them in. Each quote line then carries the
    customer's parts as customer-supplied material (no material charge), one operation per station at that
    station's rate (bench and blast cabinet), the masking setup, the media check and the first-part look as
    setups charged once per quantity break, media and plugs as extras per part and the certificate as an
    extra per lot, the allowance for re-blasts as fallout, so the station minutes are priced on the parts
    started, and the line minimum as the lot charge. Both tables are priced to the cent the app gives for
    the same inputs, checked by a test in its code. The per-square-inch check is yours. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For blasting sent out to a finisher with a lot minimum rather than done in house, see
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; for the burrs before the blast,
    <a class="link" href="${href(ctx, "/how-to-quote-deburring")}">how to quote deburring</a>; for the
    anodize that often follows a bead-blasted finish,
    <a class="link" href="${href(ctx, "/how-to-quote-anodizing")}">how to quote anodizing</a>; for the
    machined parts before they are blasted,
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote a CNC machining
    job</a>; for lot charges in general,
    <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">machine shop minimum charges</a>;
    for your rates, <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a
    shop hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, does not say what a finish specification requires or which finish
    or masking a part needs, and the coverage rates, handling times, media costs, prices and rates in it
    are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next bead blasting job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches chem film shops and machine shops with their own line make ("how to
 * quote chem film", "chem film price per part", "alodine cost", "chromate conversion coating price per
 * rack"). Method plus one made-up job of machined 6061 aluminum plates: the area, parts per rack and per
 * load by count (no current, so no rectifier limit), racking by hand, each part's share of a load
 * through the line, the bath check and first-piece check as setups, chemistry per part, the certificate
 * per lot, priced in ./chem-film-example with a longer and a shorter dip to the cent the app's costing
 * engine gives (apps/jobshop-quote/test/unit/site-chem-film-example.test.ts), then checked against the
 * whole loads the starts need, the station cost per part, and a flat per-rack price list. No industry
 * figures, specification values, bath recipes or finishers' prices are quoted.
 */
export function chemFilmGuidePage(ctx: RenderContext): Html {
  const e = CF_EXAMPLE;
  const r = priceChemFilmExample(e);
  const [heavy, light] = r.variants;
  if (!heavy || !light) throw new Error("the chem film guide prices two variants");
  const [small, mid, large] = heavy.breaks;
  const [lSmall, lMid, lLarge] = light.breaks;
  const [ldSmall, ldMid, ldLarge] = heavy.loads;
  const [rkSmall, rkMid, rkLarge] = heavy.racks;
  const lrkLarge = light.racks[2];
  if (
    !small ||
    !mid ||
    !large ||
    !lSmall ||
    !lMid ||
    !lLarge ||
    !ldSmall ||
    !ldMid ||
    !ldLarge ||
    !rkSmall ||
    !rkMid ||
    !rkLarge ||
    !lrkLarge
  )
    throw new Error("the chem film guide example quotes three quantities");
  const v0 = e.variants[0];
  const v1 = e.variants[1];
  if (!v0 || !v1) throw new Error("the chem film guide prices two variants");
  const n = (q: number) => q.toLocaleString("en-US");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const mills = (m: number) => `$${(m / 1000).toFixed(3)}`;
  const tenth = (c: number) => `${c.toFixed(1)}¢`;
  const each = (b: CfBreak) =>
    b.unitPriceMills != null ? mills(b.unitPriceMills) : usdCents(b.unitPriceCents);
  const heavyLine = cfLineCentsPerPart(e, heavy);
  const lightLine = cfLineCentsPerPart(e, light);
  const handsCents = Math.round((r.rackCentsPerPart + r.finishCentsPerPart) * 10) / 10;
  const wholeLoads = ldLarge.loads - 1;
  const fitsLoads = largestQuantityInCfLoads(wholeLoads, r.partsPerLoad, e.falloutBps);
  const fitsStarts = startsFor(fitsLoads, e.falloutBps);
  const dipGapCents = large.totalCents - lLarge.totalCents;
  const dipGapPct = ((dipGapCents / large.totalCents) * 100).toFixed(1);
  const list = e.rackList;
  const lines: [string, (b: CfBreak) => string][] = [
    ["Parts started", (b) => n(b.starts)],
    ["Setup (bath check, first-piece check)", (b) => usdCents(b.setupCents)],
    ["Run time (rack, line, unrack)", (b) => usdCents(b.runCents)],
    ["Chemistry and certificate", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Lot charge (line minimum)", (b) => usdCents(b.minimumAdjustmentCents)],
    ["Price each", each],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (res: CfVariantResult, caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${res.breaks.map((b) => html`<th scope="col">${n(b.quantity)} ${e.partName}s</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${res.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  const loadRow = (l: CfLoadCheck) =>
    html`<tr><th scope="row">${n(l.quantity)}</th><td>${n(l.starts)}</td><td>${l.loads} (last ${l.lastLoadParts})</td><td>${n(l.minutesRun)}</td><td>${n(l.chargedMinutes)}</td><td>${usdCents(l.shortCents)}</td></tr>`;
  const rackRows = heavy.racks.map((k, i) => {
    const lt = light.racks[i];
    const hb = heavy.breaks[i];
    const lb = light.breaks[i];
    if (!lt || !hb || !lb) throw new Error("the chem film guide example quotes three quantities");
    return html`<tr><th scope="row">${n(k.quantity)}</th><td>${k.racks}</td><td>${usdCents(k.listCents)}</td><td>${usdCents(hb.totalCents)}</td><td>${usdCents(lb.totalCents)}</td></tr>`;
  });
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote chem film</h1>
    <p class="lead">Chem film (chromate conversion coating, often called by a brand name such as Alodine
    or Iridite) is a short dip on an aluminum line, so it is tempting to price it from the tank time or
    from a flat price per rack. The dip is the smallest part of the job. Every part is racked and unracked
    by hand, every load runs the same clean and deoxidize steps whatever is on it, and the bath check,
    first-piece check and certificate cost the same for ${n(small.quantity)} parts as for
    ${n(large.quantity)}. Here is the method, a worked example at ${n(small.quantity)}, ${n(mid.quantity)}
    and ${n(large.quantity)} aluminum plates with a longer and a shorter dip, and what a flat per-rack list
    would have charged for the same work.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in seven steps</h2>
    <ol>
      <li><strong>Read the purchase order for what changes the price.</strong> The alloy and its
      condition, the specification it names (for example MIL-DTL-5541) with its type and class, the
      colour (clear or gold), areas to mask or leave bare, whether rack marks are allowed and where, a
      certificate of conformance, any test it asks for, and packaging. A missing specification, type or
      class is a question to the customer, not a guess.</li>
      <li><strong>Work out a part's area.</strong> Every face the solution touches counts: both faces,
      the edges, bores and pockets. The area drives the chemistry and the waste treatment.</li>
      <li><strong>Find the parts per load.</strong> Chem film draws no current, so there is no rectifier
      limit as there is for anodizing: the load holds the parts per rack × the racks the tanks take
      together. Count the rack spots for this part, since a bigger or awkward part takes fewer.</li>
      <li><strong>Time the hands, then the line.</strong> Racking each part to a spot and unracking it
      after are minutes per part at the bench rate, whatever the tank time. The clean, rinse, deoxidize,
      rinse, conversion dip, rinses and dry are one cycle for the whole load; the cycle ÷ the parts in a
      load is each part's share, rounded up to the time you type.</li>
      <li><strong>Charge the once-per-job work once.</strong> The bath check before the job and the
      first-piece coverage check are setups; the certificate is written once per lot.</li>
      <li><strong>Add an allowance for parts that come back.</strong> Patchy, streaky or powdery film is
      stripped and run again, so plan the parts started, not just the parts shipped.</li>
      <li><strong>Add a lot charge, quote every quantity and check the loads.</strong> Repeat the sum at
      each break, count the loads the starts take, and set the result beside your price list before you
      send it.</li>
    </ol>

    <h2>A worked example</h2>
    <p>Customer-supplied machined 6061 aluminum ${e.partName}s, ${e.part.lengthIn} × ${e.part.widthIn} ×
    ${e.part.thicknessIn} in, chem filmed on every face, quoted two ways: a longer dip for a heavier film
    and a shorter dip for a lighter one. <strong>Every number here is made up to show the
    arithmetic</strong>; they are not typical dip times, coating weights, rack sizes, chemistry costs,
    finishers' prices, rates or allowances for any alloy, specification, class, line, region or trade, and
    nothing here says which film, type or class a part needs. Use your own. The only physics is a plate's
    area.</p>
    <ul>
      <li><strong>Area:</strong> two faces of ${e.part.lengthIn} × ${e.part.widthIn} and four edges at
      ${e.part.thicknessIn} in thick come to ${r.areaIn2PerPart.toFixed(2)} sq in,
      ${r.areaFt2PerPart.toFixed(4)} sq ft.</li>
      <li><strong>Parts per load:</strong> a rack holds ${e.partsPerRack} ${e.partName}s, one to a spot, and
      the tanks take ${e.racksPerLoad} racks, so a load is ${r.partsPerLoad} parts.</li>
      <li><strong>Rack the parts</strong> at the ${machineName(e.rack.machine)} at
      ${rateOf(e.rack.machine)} an hour: ${e.rack.minutesPerPart} min a part.</li>
      <li><strong>The line</strong>, ${machineName(e.line.machine).toLowerCase()} at
      ${rateOf(e.line.machine)} an hour: ${e.line.otherStepsMinutes} min of cleaning, deoxidizing, rinses and
      drying plus a ${v0.dipMinutes} min dip is a ${heavy.cycleMinutes} min load,
      ${heavy.lineMinutesExact.toFixed(4)} min a part, typed as ${heavy.lineMinutes}. The ${v1.dipMinutes} min
      dip makes a ${light.cycleMinutes} min load, ${light.lineMinutesExact.toFixed(4)} min a part, typed as
      ${light.lineMinutes}. The bath check is ${e.line.bathCheckMinutes} min once per job.</li>
      <li><strong>Unrack, check coverage and bag</strong> at the ${machineName(e.finish.machine)}:
      ${e.finish.minutesPerPart} min a part, and ${e.finish.firstPieceMinutes} min for the first-piece
      check once per job.</li>
      <li><strong>Chemistry and certificate:</strong> ${usdCents(v0.chemistryCentsPerFt2)} a sq ft for the
      longer dip is ${usdCents(heavy.chemistryCents)} a part; ${usdCents(v1.chemistryCentsPerFt2)} for the
      shorter one is ${usdCents(light.chemistryCents)}. The certificate of conformance is
      ${usdCents(e.certLotCents)} a lot. Both are marked up ${pctBps(e.materialMarkupBps)}.</li>
      <li><strong>Parts that come back:</strong> ${pctBps(e.falloutBps)} of the parts started, so
      ${n(small.quantity)}, ${n(mid.quantity)} and ${n(large.quantity)} are priced on ${n(small.starts)},
      ${n(mid.starts)} and ${n(large.starts)} started.</li>
      <li><strong>Markup and lot charge:</strong> none on labor (the shop rates are taken to hold the margin
      already); a ${usdCents(e.minimumLineCents)} minimum per line as the lot charge.</li>
    </ul>
    ${table(heavy, `${heavy.label}, at three quantities. Each component is rounded to the cent, then summed; under a dollar a part the price each is rounded up to the tenth of a cent, otherwise to the cent.`)}
    ${table(light, `${light.label}: the same ${e.partName}s, ${v0.dipMinutes - v1.dipMinutes} min less in the tank per load.`)}
    <p>Then count the loads the starts need, against the line minutes the per-part share charges:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The line, longer dip: loads of ${r.partsPerLoad} parts, ${heavy.cycleMinutes} min each, at ${rateOf(e.line.machine)} an hour.</caption>
        <thead><tr><th scope="col">Plates</th><th scope="col">Started</th><th scope="col">Loads</th><th scope="col">Minutes run</th><th scope="col">Minutes charged</th><th scope="col">Not recovered</th></tr></thead>
        <tbody>${heavy.loads.map(loadRow)}</tbody>
      </table>
    </div>
    <p>And set each quote beside a flat price list of ${usdCents(list.centsPerRack)} a rack with a
    ${usdCents(list.lotMinimumCents)} lot minimum (made up too), the kind of list that is quoted from the
    rack count alone:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Racks the shipped ${e.partName}s fill (${e.partsPerRack} to a rack, a part-full rack counted whole), the flat list's charge, and each quote's line total.</caption>
        <thead><tr><th scope="col">Plates</th><th scope="col">Racks</th><th scope="col">Flat list</th><th scope="col">Longer dip</th><th scope="col">Shorter dip</th></tr></thead>
        <tbody>${rackRows}</tbody>
      </table>
    </div>
    <p>What the tables show:</p>
    <ul>
      <li><strong>The small lot is all fixed cost.</strong> ${n(small.quantity)} ${e.partName}s start
      ${ldSmall.starts}, one load under half full of the ${r.partsPerLoad} it holds: the line runs
      ${ldSmall.minutesRun} min while the shares charge ${ldSmall.chargedMinutes},
      ${usdCents(ldSmall.shortCents)} not recovered. The ${usdCents(e.minimumLineCents)} minimum adds
      ${usdCents(small.minimumAdjustmentCents)} with the longer dip and
      ${usdCents(lSmall.minimumAdjustmentCents)} with the shorter, so both orders are
      ${usdCents(small.totalCents)}, ${each(small)} a part.</li>
      <li><strong>The hands cost more than the tank.</strong> At ${n(large.quantity)} parts each one carries
      ${tenth(r.rackCentsPerPart)} of racking and ${tenth(r.finishCentsPerPart)} of unracking and bagging,
      ${tenth(handsCents)} at the bench, against ${tenth(heavyLine)} of line time with the longer dip. A
      part that takes longer to wire, or needs masking, moves the price more than the dip does.</li>
      <li><strong>The dip time barely moves the price.</strong> ${v0.dipMinutes - v1.dipMinutes} more
      minutes in the tank per load is ${tenth(heavyLine - lightLine)} a part of line time; at
      ${n(large.quantity)} ${e.partName}s the longer dip comes to ${usdCents(large.totalCents)} against
      ${usdCents(lLarge.totalCents)}, ${usdCents(dipGapCents)} or ${dipGapPct}% more. Price the film the
      purchase order names, but don't expect the tank time alone to set the price.</li>
      <li><strong>A flat per-rack list overcharges here, and charges for empty spots.</strong> At
      ${n(large.quantity)} ${e.partName}s the list's ${usdCents(rkLarge.listCents)} is
      ${usdCents(-rkLarge.listShortCents)} over the longer-dip quote and ${usdCents(-lrkLarge.listShortCents)}
      over the shorter one: a bid a shop that works out its cost can beat. At ${n(mid.quantity)} the last of
      ${rkMid.racks} racks holds ${mid.quantity - (rkMid.racks - 1) * e.partsPerRack} parts and is charged as
      full. The made-up list is simply set high for this part; the point is that a per-rack price only
      tracks cost while every part racks in the same time and the same number fit, so work out your own
      before you publish one.</li>
      <li><strong>The last load.</strong> ${n(large.quantity)} parts start ${n(ldLarge.starts)}:
      ${ldLarge.loads} loads, the last with ${ldLarge.lastLoadParts} parts on it. ${n(fitsLoads)} parts
      start ${n(fitsStarts)} and fit in ${wholeLoads} full loads; when the customer's count is near a load
      size, offer that quantity too.</li>
      <li><strong>Rounding the share up pays for part-full loads.</strong> The longer-dip share of
      ${heavy.lineMinutesExact.toFixed(4)} min typed as ${heavy.lineMinutes} is why the ${n(large.quantity)}
      row charges a little more line time than its ${ldLarge.loads} loads run (a negative "not recovered"),
      while the ${n(mid.quantity)} row, with a last load of ${ldMid.lastLoadParts}, still falls
      ${usdCents(ldMid.shortCents)} short.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Pricing from the dip time.</strong> The conversion tank is minutes per load; the racking,
      cleaning, deoxidizing and drying around it are most of the cost.</li>
      <li><strong>One price per rack for every part.</strong> A part that takes twice as long to wire, or
      fits half as many to a rack, costs more per rack. Check the list against the hands and the load.</li>
      <li><strong>Not asking about masking and rack marks.</strong> Bare areas for electrical contact, or
      contact points the drawing forbids, add minutes per part; quote them as their own step.</li>
      <li><strong>Leaving the paperwork off.</strong> A certificate costs the same on a small lot as a big
      one; price it per lot.</li>
      <li><strong>No lot charge.</strong> A load with a handful of parts runs the same cycle as a full
      one.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not measure surface area, count rack spots, count loads or keep a per-rack price
    list: you work out the area, the parts per load and each station's share, and type them in. Each quote
    line then carries the customer's parts as customer-supplied material (no material charge), one
    operation per station at that station's rate (bench and chem film line), the bath check and the
    first-piece check as setups charged once per quantity break, chemistry as an extra per part and the
    certificate as an extra per lot, the allowance for parts that come back as fallout, so the station
    shares are priced on the parts started, and the line minimum as the lot charge. Both tables are priced
    to the cent the app gives for the same inputs, checked by a test in its code. The load count and the
    per-rack check are yours. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For chem film sent out to a finisher with a lot minimum rather than done in house, see
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; for anodizing on the same kind of racked aluminum line, with a rectifier,
    <a class="link" href="${href(ctx, "/how-to-quote-anodizing")}">how to quote anodizing</a>; for steel
    parts blackened in bulk baskets, <a class="link" href="${href(ctx, "/how-to-quote-black-oxide")}">how to
    quote black oxide</a>; for the parts before they are filmed,
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote a CNC machining
    job</a>; for lot charges in general,
    <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">machine shop minimum charges</a>;
    for your rates, <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a shop
    hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, does not say what a chem film specification, type or class requires
    or which finish a part needs, and the dip times, rack sizes, chemistry costs, prices and rates in it
    are made up. Brand names belong to their owners and are used only to name the process. Check every
    quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next chem film job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches metal stampers and fabricators bidding stamped parts make ("how to quote
 * metal stamping", "stamping cost per part", "progressive die strip layout material cost", "stamping
 * die amortization"). Method plus one made-up cold-rolled steel bracket: the strip layout two ways
 * (pitch, strip width, steel a part, yield, skeleton), the press time from strokes a minute, the die set
 * as setup, tumbling, outside zinc plating, priced in ./stamping-example to the cent the app's costing
 * engine gives (apps/jobshop-quote/test/unit/site-stamping-example.test.ts), then the die priced as its
 * own tooling or spread over the forecast, and what a dropped program leaves unpaid. No press makers'
 * speeds, die makers' prices or industry figures are quoted.
 */
export function stampingGuidePage(ctx: RenderContext): Html {
  const e = STAMP_EXAMPLE;
  const r = priceStampingExample(e);
  const [small, mid, large] = r.breaks;
  const [dSmall, dMid, dLarge] = r.dieBreaks;
  const [la, lb] = r.layouts;
  if (!small || !mid || !large || !dSmall || !dMid || !dLarge || !la || !lb)
    throw new Error("the stamping guide example quotes three quantities and two layouts");
  const pctOf = (x: number) => `${Math.round(x * 100)}%`;
  const pctBps = (bps: number) => `${bps / 100}%`;
  const n = (x: number) => x.toLocaleString("en-US");
  const in3 = (x: number) => String(Math.round(x * 10_000) / 10_000);
  const roundUp = r.roundUpCents;
  const wholeUp = r.wholeCentRoundUpCents;
  const perM = r.exactPerThousandCents;
  // The price each as the app prints it: to the tenth of a cent under $1 (shared/currency.ts).
  const mills = (m: number) => `$${(m / 1000).toFixed(3)}`;
  const each = (b: LineBreak) =>
    b.unitPriceMills != null ? mills(b.unitPriceMills) : usdCents(b.unitPriceCents);
  const millsOf = (b: LineBreak) => b.unitPriceMills ?? b.unitPriceCents * 10;
  const lines: [string, (b: LineBreak, i: number) => string][] = [
    ["Parts started (setup strips as fallout)", (b) => n(b.starts)],
    ["Coil steel", (b) => usdCents(b.materialCents)],
    ["Setup (die set, coil, first piece; tumbler)", (b) => usdCents(b.setupCents)],
    ["Run time (press and tumbler)", (b) => usdCents(b.runCents)],
    ["Zinc plate (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Priced cost per 1,000", (_b, i) => usdCents(Math.round(perM[i] ?? 0))],
    ["Price each (rounded up to the tenth of a cent)", (b) => each(b)],
    ["Line total", (b) => usdCents(b.totalCents)],
    ["Of which the rounding up", (_b, i) => usdCents(roundUp[i] ?? 0)],
  ];
  const head = html`<thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${n(b.quantity)} brackets</th>`)}</tr></thead>`;
  const layoutRows: [string, (l: StampLayoutResult) => string][] = [
    ["Pitch (along + web)", (l) => `${l.pitchIn} in`],
    ["Strip width (across + 2 carriers)", (l) => `${l.stripWidthIn} in`],
    ["Steel a part (pitch × width)", (l) => `${in3(l.stripAreaIn2)} sq in`],
    ["Weight a part", (l) => `${l.steelLb.toFixed(4)} lb`],
    ["Yield (net part ÷ steel)", (l) => pctOf(l.yieldShare)],
    ["Skeleton a part", (l) => `${l.skeletonLb.toFixed(4)} lb`],
    ["Steel per 1,000 parts", (l) => usdCents(l.steelPer1000Cents)],
  ];
  const skeletonPer1000Cents = Math.round(r.chosen.skeletonLb * 1000 * e.skeletonScrapCentsPerLb);
  const layoutGapCents = lb.steelPer1000Cents - la.steelPer1000Cents;
  const runShareLarge = large.runCents / large.costCents;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote metal stamping</h1>
    <p class="lead">A stamped part costs pennies, so a stamping quote is decided by things a machining
    quote barely notices: how the part sits on the strip, the steel the skeleton throws away, the die set
    spread over the run, how the die gets paid for, and even how the price each is rounded. Here is the
    method, a worked example at ${n(small.quantity)}, ${n(mid.quantity)} and ${n(large.quantity)}
    brackets, and what happens to the die when the customer stops ordering.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the print for what changes the price.</strong> The material, thickness and
      temper, the flat size, every hole, form and coined or extruded feature, burr direction and height,
      flatness, the finish, the annual usage and release sizes, and whether the customer will pay for
      the die or expects it in the piece price. An annual usage with no release size is a question to
      the customer, not a guess.</li>
      <li><strong>Lay out the strip.</strong> The pitch is the part's length along the strip plus the
      web left between parts; the strip width is the part across the strip plus a carrier on each edge
      to move it through the stations. Pitch × width × thickness is the steel each part uses, whatever
      the part itself weighs. Try the part both ways round, and nested two-up if its shape allows.</li>
      <li><strong>Price the steel by the strip, not the part.</strong> Coil is bought by the pound;
      each part costs its pitch × width of it, plus an allowance for coil ends and threading. The
      skeleton is steel you bought and sell back as scrap for a fraction of the price.</li>
      <li><strong>Time the press from strokes a minute.</strong> One part a stroke on a one-out die, so
      minutes a part is 1 ÷ the strokes a minute you really average, coil changes and stops included,
      not the press's top speed.</li>
      <li><strong>Charge the die set once a run.</strong> Setting the die, threading the coil and getting
      the first piece approved are the same at ${n(small.quantity)} parts or ${n(large.quantity)}; so are
      the set-ups of the secondary operations and the plater's lot charge.</li>
      <li><strong>Decide who pays for the die, then check the rounding.</strong> A die quoted on its own
      is paid on approval; a die spread over the forecast is paid only if the forecast comes true. And at
      a few cents a part, quote the price per thousand (or to the tenth of a cent) and check what the
      rounding of the price each does to the line.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.part.thicknessIn.toFixed(3)} in cold-rolled steel ${e.part.name}, ${e.part.widthIn} in ×
    ${e.part.lengthIn} in flat with ${e.part.netAreaIn2} sq in left after its holes and notches, blanked
    and pierced in a one-out progressive die from coil, tumbled to remove the burr and zinc plated
    outside. <strong>Every number here is made up to show the arithmetic</strong>; they are not typical
    strokes a minute, webs, steel, plating or die prices, or rates for any press, region or trade. Use
    your own.</p>
    <p>First the strip, both ways round, with a ${e.layouts[0].webIn} in web between parts and a
    ${e.layouts[0].carrierIn} in carrier on each edge, coil at ${usdCents(e.coil.pricePerLbCents)} a
    pound and steel at ${STEEL_LB_PER_IN3} lb a cubic inch:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The same bracket laid out two ways. Steel per 1,000 parts is before
        the coil-end allowance.</caption>
        <thead><tr><th scope="col">Layout</th>${r.layouts.map((l) => html`<th scope="col">${l.label}</th>`)}</tr></thead>
        <tbody>
          ${layoutRows.map(([label, cell]) => html`<tr><th scope="row">${label}</th>${r.layouts.map((l) => html`<td>${cell(l)}</td>`)}</tr>`)}
        </tbody>
      </table>
    </div>
    <p>The short side along the strip uses less steel: ${usdCents(layoutGapCents)} less per 1,000
    parts, or ${usdCents(Math.round((layoutGapCents * e.die.forecastParts) / 1000))} over a
    ${n(e.die.forecastParts)}-part program, decided before the die is built. Either way about a third of
    the steel is skeleton: ${(r.chosen.skeletonLb * 1000).toFixed(1)} lb per 1,000 brackets, worth
    ${usdCents(skeletonPer1000Cents)} at a made-up ${e.skeletonScrapCentsPerLb}¢ a pound against
    ${usdCents(r.chosen.steelPer1000Cents)} of steel bought. A scrap credit is small; the layout is
    where the money is.</p>
    <p>Then the quote, using the short-side layout:</p>
    <ul>
      <li><strong>Steel:</strong> a ${r.chosen.pitchIn} × ${r.chosen.stripWidthIn} × ${e.part.thicknessIn}
      in blank of coil at ${usdCents(e.coil.pricePerLbCents)} a pound, ${pctBps(e.coil.coilEndScrapBps)}
      for coil ends and threading, and a ${usdCents(e.coil.minChargeCents)} minimum steel charge for a
      short run.</li>
      <li><strong>Press</strong> at ${usdCents(e.press.hourlyRateCents)} an hour:
      ${e.press.dieSetMinutes} min to set the die, thread the coil and get the first piece approved, once;
      then ${e.press.strokesPerMinute} strokes a minute averaged, one bracket a stroke, so
      ${r.minutesPerPart} min a bracket.</li>
      <li><strong>Tumble</strong> at ${usdCents(e.tumbler.hourlyRateCents)} an hour:
      ${e.tumbler.setupMinutes} min to load the media, ${e.tumbler.minutesPerPart} min a bracket.</li>
      <li><strong>Zinc plate</strong> at the plater: ${usdCents(e.plating.perPartCents)} a bracket with a
      ${usdCents(e.plating.lotChargeCents)} lot charge, marked up ${pctBps(e.outsideServiceMarkupBps)}.</li>
      <li><strong>Setup strips:</strong> ${pctBps(e.falloutBps)} of the starts thrown away while the die
      settles, so the three quantities start ${n(small.starts)}, ${n(mid.starts)} and
      ${n(large.starts)}.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on steel, none on labor (the shop rates
      are taken to hold the margin already); the die is left out for now.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The bracket at three quantities, die not included. Each component is
        rounded to the cent, then summed; the price each is rounded up to the cent, as the app does.</caption>
        ${head}
        <tbody>
          ${lines.map(([label, cell]) => html`<tr><th scope="row">${label}</th>${r.breaks.map((b, i) => html`<td>${cell(b, i)}</td>`)}</tr>`)}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>Short runs are set-up and minimums.</strong> At ${n(small.quantity)} the steel is the
      ${usdCents(e.coil.minChargeCents)} minimum and the plater's lot charge is
      ${usdCents(small.finishingCents)}: steel is only ${pctOf(r.materialShare[0] ?? 0)} of the cost.
      At ${n(large.quantity)} steel is ${pctOf(r.materialShare[2] ?? 0)}, the press run
      ${pctOf(runShareLarge)}, and the die set has almost vanished.</li>
      <li><strong>Price per thousand, not per piece.</strong> The priced cost at ${n(large.quantity)} is
      ${usdCents(Math.round(perM[2] ?? 0))} per 1,000, ${((perM[2] ?? 0) / 1000).toFixed(3)}¢ a
      bracket. Rounded up to the tenth of a cent, ${each(large)} each, the line is
      ${usdCents(roundUp[2] ?? 0)} higher. Rounded up to the whole cent, ${usdCents(large.unitPriceCents)}
      each, it would be ${usdCents(wholeUp[2] ?? 0)} higher,
      ${pctOf((wholeUp[2] ?? 0) / (large.totalCents - (roundUp[2] ?? 0)))} of it, which can lose a job
      priced by the thousand.</li>
      <li><strong>The break from ${n(mid.quantity)} to ${n(large.quantity)} is small.</strong>
      ${each(mid)} against ${each(large)}: once the die set is
      spread over ten thousand parts, more parts mostly buy more steel, press time and plating at the
      same rate.</li>
    </ul>

    <h2>Who pays for the die</h2>
    <p>The progressive die costs a made-up ${usdCents(e.die.costCents)}. Quoted on its own, as tooling,
    the customer pays it on approval and owns it (see
    <a class="link" href="${href(ctx, "/how-to-quote-tooling-and-nre")}">how to quote tooling and
    NRE</a>). Spread over a forecast of ${n(e.die.forecastParts)} parts it is
    ${usdCents(r.die.perPartCents)} a bracket on top of the price:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The same bracket with the die spread over the forecast as an extra
        per part. The app marks extras up at the material rate, so ${usdCents(r.die.perPartCents)} goes on
        at ${usdCents(r.die.perPartMarkedUpCents)}.</caption>
        ${head}
        <tbody>
          <tr><th scope="row">Price each, die not included</th>${r.breaks.map((b) => html`<td>${each(b)}</td>`)}</tr>
          <tr><th scope="row">Price each, die spread</th>${r.dieBreaks.map((b) => html`<td>${each(b)}</td>`)}</tr>
          <tr><th scope="row">Line total, die spread</th>${r.dieBreaks.map((b) => html`<td>${usdCents(b.totalCents)}</td>`)}</tr>
        </tbody>
      </table>
    </div>
    <ul>
      <li><strong>The die can cost more than the part.</strong> At ${n(large.quantity)} the die adds
      ${mills(millsOf(dLarge) - millsOf(large))} to a ${each(large)}
      bracket. A buyer comparing piece prices sees a price more than double the shop that quoted the die
      on its own, for the same work.</li>
      <li><strong>A dropped program leaves the shop holding the die.</strong> If the customer buys
      ${n(r.die.bought)} brackets and moves on, ${n(r.die.bought)} × ${usdCents(r.die.perPartCents)} pays
      back ${usdCents(r.die.recoveredCents)}, and ${usdCents(r.die.unpaidCents)} of the die is never paid.
      Spread the die only with a written commitment for the quantity, a payback on cancellation, or a
      forecast you would bet the die on.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Steel priced from the part's weight.</strong> The part weighs
      ${pctOf(r.chosen.yieldShare)} of the steel it uses here; the rest is skeleton you bought.</li>
      <li><strong>Strokes a minute from the press's nameplate.</strong> Coil changes, misfeeds and
      stops pull the average down; time it from your own runs.</li>
      <li><strong>Forgetting die maintenance.</strong> Sharpening, spare punches and repairs between
      runs are a cost of the job; carry them in the die-set time, the press rate or a per-thousand
      allowance.</li>
      <li><strong>Plating by the piece with no lot charge.</strong> At short runs the plater's minimum is
      the price; check it at every break.</li>
      <li><strong>Spreading the die over a forecast nobody signed.</strong> See above.</li>
      <li><strong>Rounding a penny part to the penny.</strong> Quote per thousand or to the tenth of a
      cent, and say which on the quote.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not lay out a strip or know a press's speed: you work out the pitch and strip
    width, and type them in as the part's rectangular blank (pitch × strip width × thickness) on a coil
    steel priced by the pound or the hundredweight, with the coil-end allowance as the material's scrap
    and the short-run minimum as its minimum charge. The press gets two operations, the die set as a
    setup with no cycle and the run at 1 ÷ strokes a minute (the cycle box takes as many decimals as
    you type: 50 strokes a minute is 0.02 min a part); the tumbler and the plater follow, setup strips go in as
    fallout, and a die spread over a forecast is an extra per part. Every quantity break then follows,
    every figure showing the rate it came from. The example's tables are priced to the cent the app
    gives for the same inputs, checked by a test in its code. A part under a dollar is priced to the
    tenth of a cent, and the quote, the PDF and the customer's acceptance page show its price per 1,000
    beside it (at a quantity in tens; an odd quantity such as 1,005 stays in whole cents, so the total
    is exactly the quantity times the price each). The layout, the scrap credit and the die's payback
    are yours. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For flat parts cut on a laser and bent on a brake instead of stamped, see
    <a class="link" href="${href(ctx, "/how-to-quote-sheet-metal")}">how to quote sheet metal</a>; for the
    die as a one-time charge, <a class="link" href="${href(ctx, "/how-to-quote-tooling-and-nre")}">how to
    quote tooling and NRE</a>; for releases against a yearly quantity,
    <a class="link" href="${href(ctx, "/how-to-quote-a-blanket-order")}">how to quote a blanket order</a>;
    for plating and other vendors' work, <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how
    to quote outside processing</a>; for setting the breaks,
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">quantity price breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering, legal or financial advice, does not say how to design a die or a strip, and the speeds,
    webs, prices, times and rates in it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next stamping job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches tube and fabrication shops make ("how to quote tube bending", "tube
 * bending cost per bend", "how to calculate tube cut length for bending", "bend deduction for tube").
 * Method plus one made-up stainless seat-back frame: the centerline length from the drawing's legs less
 * the bend gain at each bend, the clamp grip trimmed after bending, parts per 20 ft stick, the die set
 * and springback trials as setup, a cycle from a load time plus seconds per bend, priced in
 * ./tube-bending-example to the cent the app's costing engine gives, with whole sticks and with the
 * length used (apps/jobshop-quote/test/unit/site-tube-bending-example.test.ts). No industry figures,
 * bend tables or maker's prices are quoted.
 */
export function tubeBendingGuidePage(ctx: RenderContext): Html {
  const e = BEND_EXAMPLE;
  const r = priceTubeBendingExample(e);
  const [small, mid, large] = r.breaks;
  const [smallUsed, midUsed, largeUsed] = r.lengthUsedBreaks;
  if (!small || !mid || !large || !smallUsed || !midUsed || !largeUsed)
    throw new Error("the tube bending guide example quotes three quantities");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const inch = (x: number, d = 3) => Number(x.toFixed(d)).toString();
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const gain = r.gainsIn[0] ?? 0;
  const arc = r.arcsIn[0] ?? 0;
  const angle = e.bends[0]?.angleDeg ?? 90;
  const tangent = e.clrIn * Math.tan((angle * Math.PI) / 180 / 2);
  const allSame = e.bends.every((b) => b.angleDeg === angle);
  const gainsTotal = r.gainsIn.reduce((s, g) => s + g, 0);
  const benderRate = e.machines[e.bender.machine]?.hourlyRateCents ?? 0;
  const bendSetupCents = Math.round(
    ((e.bender.toolingMinutes + e.bender.firstPieceMinutes) / 60) * benderRate,
  );
  const stickCents = (e.stickLengthIn / 12) * e.pricePerFootCents;
  const trim = e.otherOperations[0];
  const check = e.otherOperations[1];
  const lines: [string, (b: (typeof r.breaks)[number]) => string][] = [
    ["Tube (whole sticks)", (b) => usdCents(b.materialCents)],
    ["Setup, die set and springback trials", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Electropolish (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const usedGap = (b: (typeof r.breaks)[number], u: (typeof r.breaks)[number]) =>
    usdCents(b.unitPriceCents - u.unitPriceCents);
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote tube bending</h1>
    <p class="lead">A bent tube part is quoted from three things the drawing does not hand you: the length
    to cut before it is bent, how many of those lengths come out of a stick, and the setup of a die set
    that bends one tube size at one radius. Here is the method, a worked example at ${small.quantity},
    ${mid.quantity} and ${large.quantity} frames, and the mistakes that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for what changes the price.</strong> Tube material, outside diameter
      and wall, every leg length and bend angle, the centerline radius (CLR) of each bend, the plane of
      each bend, the tolerances on angles and legs, ovality or wall-thinning limits, the ends (cut square,
      notched, flared, drilled) and the finish. Bends at more than one radius mean more than one die set;
      a CLR you have no tooling for is a tooling purchase or a question to the customer.</li>
      <li><strong>Develop the centerline length.</strong> Drawings usually dimension each leg to the
      point where the centerlines would meet if the bend were a sharp corner. The tube does not go to
      that corner: it follows an arc. At each bend, subtract the <em>bend gain</em>, the two tangent
      lengths 2 × CLR × tan(angle ÷ 2) less the arc CLR × angle (in radians). The sum of the legs less the
      gains is the length of tube in the part.</li>
      <li><strong>Add what is cut off after bending.</strong> A rotary-draw bender's clamp die grips a
      straight length past the last bend. When the end leg is too short for it, or the end is trimmed to
      a tight length after bending, add that grip to the cut length, plus the saw kerf.</li>
      <li><strong>Count cut lengths per stick.</strong> Usable stick length ÷ cut length, rounded down.
      Whatever is left is drop: charge it, or price only the length used and keep the drop for another
      job, but decide which.</li>
      <li><strong>Price the bender.</strong> Setup is changing the die set (bend, clamp and pressure
      dies, the wiper and the mandrel) and bending trial pieces until each angle comes back right after
      springback. Run time per part is loading and unloading plus each bend's feed, rotate and bend.
      Saw, trim, drilling or notching, and the check on the fixture go at their own stations' rates.</li>
      <li><strong>Add outside finish, fallout and markup, and quote every quantity.</strong> Plating,
      powder coat or electropolish carry lot minimums; a first bend that comes back wrong is a part
      started and scrapped. Repeat the sum at each break, since the die set, the trials and the vendor's
      minimum spread differently at each.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName} in ${e.materialName}: legs of ${e.legsIn.map((l) => `${l}`).join(", ")} in to the
    intersection points, ${e.bends.length} bends${allSame ? ` of ${angle}°` : ""} on one ${e.clrIn} in
    CLR die set, sawn to length, mandrel bent on a CNC rotary-draw bender, the grip trimmed and four holes
    drilled, checked on a fixture and electropolished by a vendor. <strong>Every number here is made up
    to show the arithmetic</strong>; they are not typical times, prices, rates or allowances for any
    bender, tube or region, and whether a bend needs a mandrel is for your own tooling chart. Use your
    own.</p>
    <ul>
      <li><strong>Bend gain:</strong> at a ${angle}° bend on a ${e.clrIn} in CLR each tangent is
      ${e.clrIn} × tan(${angle / 2}°) = ${inch(tangent)} in, so the legs run
      ${inch(2 * tangent)} in into the corner while the arc is ${e.clrIn} × π × ${angle}/180 =
      ${inch(arc)} in. The gain is ${inch(2 * tangent)} − ${inch(arc)} = ${inch(gain, 4)} in a bend.</li>
      <li><strong>Centerline length:</strong> the legs add to ${inch(r.legsTotalIn)} in; less
      ${e.bends.length} × ${inch(gain, 4)} = ${inch(gainsTotal, 4)} in of gain, the tube in the part is
      ${inch(r.centerlineExactIn, 4)} in, typed as ${r.blankLengthIn.toFixed(2)} in (rounded up to the
      hundredth).</li>
      <li><strong>Cut length:</strong> ${r.blankLengthIn.toFixed(2)} in + ${inch(e.gripIn)} in grip +
      ${inch(e.kerfIn)} in kerf = ${inch(r.cutLengthIn)} in.</li>
      <li><strong>Sticks:</strong> ${e.tube.description}, ${e.stickLengthIn} in each at
      ${usdCents(e.pricePerFootCents)} a foot (${usdCents(stickCents)} a stick). ${e.stickLengthIn} ÷
      ${inch(r.cutLengthIn)} = ${r.partsPerStick} cut lengths a stick, with ${inch(r.dropPerStickIn, 2)} in
      of drop.</li>
      <li><strong>${machineName(e.saw.machine)}</strong> at ${rateOf(e.saw.machine)} an hour:
      ${e.saw.minutesPerPart} min a part to cut and deburr both ends, ${e.saw.setupMinutes} min to set the
      stop.</li>
      <li><strong>${machineName(e.bender.machine)}</strong> at ${rateOf(e.bender.machine)} an hour:
      ${e.bender.toolingMinutes} min to change the die set and ${e.bender.firstPieceMinutes} min of
      springback trials, ${e.bender.toolingMinutes + e.bender.firstPieceMinutes} min of setup
      (${usdCents(bendSetupCents)}) once per job. Each part: ${e.bender.loadMinutesPerPart} min to load
      and unload plus ${e.bends.length} bends × ${e.bender.secondsPerBend} s =
      ${r.bendMinutesExact.toFixed(3)} min, rounded up to ${r.bendMinutes.toFixed(2)} min.</li>
      <li><strong>${machineName(trim?.machine ?? 2)}</strong> at ${rateOf(trim?.machine ?? 2)} an hour:
      trim the grip and drill four holes, ${trim?.cycleMinutesPerPart ?? 0} min a part,
      ${trim?.setupMinutes ?? 0} min setup. <strong>${machineName(check?.machine ?? 3)}</strong> at
      ${rateOf(check?.machine ?? 3)} an hour: check on the fixture and clean,
      ${check?.cycleMinutesPerPart ?? 0} min a part, ${check?.setupMinutes ?? 0} min to set up the
      fixture.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>Fallout</strong> of ${pctBps(e.falloutBps)}: parts started are the quantity ÷
      ${1 - e.falloutBps / 10_000}, rounded up, so ${small.quantity} frame starts ${small.starts} (a spare
      bent in case the first is off), ${mid.quantity} start ${mid.starts} and ${large.quantity} start
      ${large.starts}: ${r.sticks.join(", ")} sticks.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on tube,
      ${pctBps(e.outsideServiceMarkupBps)} on the outside service, none on labor (the shop rates are taken
      to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up seat-back frame at three quantities, whole sticks charged. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} ${b.quantity === 1 ? "frame" : "frames"}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
          <tr><th scope="row">Price each, length used only</th>${r.lengthUsedBreaks.map((b) => html`<td>${usdCents(b.unitPriceCents)}</td>`)}</tr>
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>The die set and the trials decide the one-off.</strong> At ${small.quantity} frame the
      ${usdCents(small.setupCents)} of setup and the ${usdCents(e.finishingLotChargeCents)} electropolish
      minimum are ${Math.round(((small.setupCents + small.finishingCents) / small.costCents) * 100)}% of the
      cost. At ${large.quantity} the same setup is ${usdCents(Math.round(large.setupCents / large.quantity))}
      a frame, which is why the price each falls from ${usdCents(small.unitPriceCents)} to
      ${usdCents(mid.unitPriceCents)} to ${usdCents(large.unitPriceCents)}.</li>
      <li><strong>At volume it is tube.</strong> At ${large.quantity} frames the sticks
      (${usdCents(large.materialCents)}) are ${Math.round((large.materialCents / large.costCents) * 100)}% of
      the cost, more than the run time (${usdCents(large.runCents)}). A shorter grip or a cut list that
      gets one more part from each stick is where a lower price comes from.</li>
      <li><strong>The drop is a pricing decision.</strong> Charging whole sticks against only the length
      used adds ${usedGap(small, smallUsed)}, ${usedGap(mid, midUsed)} and ${usedGap(large, largeUsed)} a
      frame at the three quantities: the ${inch(r.dropPerStickIn, 2)} in left on each stick, and at
      ${small.quantity} frame a whole stick bought for ${small.starts} of its ${r.partsPerStick} cut lengths.
      Price the length used only if that tube really goes into other work.</li>
      <li><strong>The bend gain is small in money and large in fit.</strong> The ${inch(gainsTotal, 2)} in of
      gain is worth about ${usdCents(Math.round((gainsTotal / 12) * e.pricePerFootCents))} of tube a frame,
      but a frame cut from the summed legs comes off the bender ${inch(gainsTotal, 2)} in too long and does
      not fit its mating parts.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Cutting to the sum of the legs.</strong> Every bend makes the part longer than the
      drawing if you do; take the bend gain off at each one, or bend a test piece and measure.</li>
      <li><strong>Forgetting the grip.</strong> The clamp needs straight tube to hold. A short end leg means
      a longer cut and a trim operation after bending, both on the quote.</li>
      <li><strong>Quoting the setup as one die change.</strong> Springback trials take real bender time and
      tube, and a second CLR on the drawing is a second die set and a second setup.</li>
      <li><strong>Pricing by the foot used when the drop goes in the bin.</strong> Count parts per stick
      and charge the whole stick unless the drop has a home.</li>
      <li><strong>Missing a tolerance or a wall limit.</strong> Tight angle or leg tolerances, ovality or
      wall-thinning limits and a small CLR on thin wall can mean a mandrel, more trials, a check fixture and
      more scrap. Your tooling chart, not a rule of thumb, says what the bend needs.</li>
      <li><strong>Leaving out the ends.</strong> Notching, flaring, drilling and deburring after the bend
      are often as long as the bending itself.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not read bend tables, develop centerlines or time a bender: you work out the
    length and the times above and type them in. Each quote line then carries the tube from your rate card
    priced by the foot, the centerline as the blank length, the grip and kerf as the row's cut allowance,
    the ${e.stickLengthIn} in stick as its bar length, so the app counts ${r.partsPerStick} parts a stick and
    charges whole sticks (or, with no stick length on the row, the length used). The die set and the
    trials go in as the bender's setup, charged once per quantity break, each operation at its machine's
    rate, and the electropolish as an outside service with its lot minimum. A line missing a time or a
    material is blocked rather than priced as if it were free. The example above is priced to the cent the
    app gives for the same inputs, both ways, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>Bar stock bought the same way: <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how
    to quote turned parts</a>; welded frames:
    <a class="link" href="${href(ctx, "/how-to-quote-welding")}">how to quote welding jobs</a>; plating
    and coating minimums: <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to
    quote outside processing</a>; your rate itself:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">machine shop hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, does not say what tooling, mandrel or tolerance a bend needs, and the
    times, allowances, prices and rates in it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next bent part this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches sheet-metal and enclosure shops make ("how to quote PEM insertion",
 * "self-clinching hardware cost", "hardware insertion cost per piece", "quoting hardware on sheet metal
 * parts"). Method plus one made-up aluminum chassis panel: the hardware per part with a loss allowance,
 * a non-stock standoff bought by the box, the press time one hardware type per pass, and a bag of loose
 * screws, priced in ./hardware-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-hardware-example.test.ts). No industry figures or maker's prices
 * are quoted.
 */
export function hardwareGuidePage(ctx: RenderContext): Html {
  const e = HW_EXAMPLE;
  const r = priceHardwareExample(e);
  const [small, mid, large] = r.breaks;
  const box = r.boxes[0];
  const standoff = e.pressed.find((p) => p.boxOf !== null);
  if (!small || !mid || !large || !box || !standoff)
    throw new Error("the hardware guide example quotes three quantities and one boxed item");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const pressRate = e.machines[e.press.machine]?.hourlyRateCents ?? 0;
  const pressRunCents = Math.round((r.pressMinutes / 60) * pressRate);
  const pieceText = (c: number) => (Number.isInteger(c) ? usdCents(c) : `$${(c / 100).toFixed(3)}`);
  const piecesPerPart = e.pressed.reduce((s, p) => s + p.perPart, 0);
  // What the standoffs would add per panel if charged per piece instead of by the box.
  const standoffPieceCents = standoff.perPart * standoff.pieceCents;
  const boxPerPanel = (q: number) => Math.round(box.boxCents / q);
  const forming = e.formingOperations;
  const kitOp = e.otherOperations[0];
  const firstPiece = e.otherOperations[1];
  const lines: [string, (b: (typeof r.breaks)[number]) => string][] = [
    ["Material (whole sheets)", (b) => usdCents(b.materialCents)],
    ["Setup, tooling and first piece", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Hardware, standoff box and screw kit", (b) => usdCents(b.extrasCents)],
    ["Conversion coat (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote hardware insertion and kitting</h1>
    <p class="lead">Self-clinching nuts, studs and standoffs look like a few cents a piece on the quote.
    The money is in what goes with them: one press pass per hardware type, pieces lost at the press, the
    item only sold by the box, and the bag of screws someone counts by hand. Here is the method, a worked
    example at ${small.quantity}, ${mid.quantity} and ${large.quantity} panels, and the mistakes that lose
    money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the hardware table and the notes.</strong> Each item's type, thread, length,
      material and finish, how many go in each part and which side they press from, any "or equivalent"
      allowance, and any note about installing before or after the finish. A brand-name part with no
      equivalent allowed is a question about lead time and price, not a guess.</li>
      <li><strong>Price each item the way you buy it.</strong> Stocked items per piece, at what your
      hardware costs you today. Items you only buy for this job by the box or reel: the whole box, once per
      job, unless you will really use the rest.</li>
      <li><strong>Add a loss allowance.</strong> Pieces are dropped, mis-fed or pressed crooked and drilled
      out. Allow a share of the pieces used, measured on your own jobs, so the hardware on the quote covers
      what you consume, not just what ships.</li>
      <li><strong>Time the press one hardware type at a time.</strong> Each type needs its own punch and
      anvil, so it is its own pass: the tooling set once per job, every part picked up and oriented again,
      then each insert at its own seconds. Three types of hardware is three passes, even with only a few
      pieces of each.</li>
      <li><strong>Price the kit, the check and the order of operations.</strong> Loose screws counted and
      bagged per part, a first-piece check of threads and push-out, and whether the finish goes on before
      or after the hardware, which changes who does what and when.</li>
      <li><strong>Add markup and quote every quantity.</strong> Tooling, the first piece, the box and the
      finisher's minimum spread differently at each break, so repeat the sum at every one.</li>
    </ol>

    <h2>A worked example</h2>
    <p>An aluminum ${e.partName}: laser cut from ${e.materialName}, bent, sent out for a conversion coat,
    then ${piecesPerPart} pieces of self-clinching hardware pressed in, and ${e.kit.description} shipped with
    each. <strong>Every number here is made up to show the arithmetic</strong>; they are not typical
    prices, times or rates for any hardware, maker, region or shop. Use your own.</p>
    <ul>
      <li><strong>Material:</strong> ${e.sheetDescription} at ${usdCents(e.sheetPriceCents)}, ${e.partsPerSheet}
      panels a sheet, whole sheets charged: ${Math.ceil(small.starts / e.partsPerSheet)} at
      ${small.quantity}, ${Math.ceil(large.starts / e.partsPerSheet)} at ${large.quantity}.</li>
      <li><strong>Cut and bend</strong>, timed as in the
      <a class="link" href="${href(ctx, "/how-to-quote-sheet-metal")}">sheet-metal guide</a>:
      ${forming.map((o, i) => html`${i > 0 ? "; " : ""}${o.label.toLowerCase()} on the ${machineName(o.machine)} at ${rateOf(o.machine)} an hour, ${o.setupMinutes} min setup and ${o.cycleMinutesPerPart} min a panel`)}.</li>
      <li><strong>Hardware, stocked:</strong> ${e.pressed
        .filter((p) => p.boxOf === null)
        .map(
          (p, i) =>
            html`${i > 0 ? " and " : ""}${p.perPart} × ${p.description} at ${pieceText(p.pieceCents)}`,
        )}
      is ${usdCents(r.stockedNoLossCents)} a panel; with a ${pctBps(e.insertionLossBps)} loss allowance,
      ${usdCents(r.stockedHardwareCents)}.</li>
      <li><strong>Hardware, non-stock:</strong> ${standoff.perPart} × ${standoff.description} a panel,
      sold only in a box of ${box.boxOf} at ${usdCents(box.boxCents)}. At ${large.quantity} panels with the
      allowance that is ${box.piecesAtLargest} pieces, so one box covers every quantity quoted; it is
      charged once per job.</li>
      <li><strong>${machineName(e.press.machine)}</strong> at ${rateOf(e.press.machine)} an hour, one pass per
      type, ${e.press.handlingMinutesPerPass} min to pick up, orient and set down each panel on each pass:
      <ul>
        ${r.passes.map(
          (p) =>
            html`<li>${p.description}: ${e.press.handlingMinutesPerPass} + ${p.pieces} × ${e.pressed.find((x) => x.description === p.description)?.insertSeconds ?? 0} s = ${p.minutes.toFixed(3)} min</li>`,
        )}
      </ul>
      ${r.pressMinutes.toFixed(2)} min a panel (rounded up to the hundredth), and
      ${e.pressed.length} × ${e.press.toolingMinutesPerType} = ${r.pressSetupMinutes} min of tooling set once
      per job.</li>
      <li><strong>${kitOp?.label ?? "Kit"}:</strong> ${e.kit.screwsPerPart} screws at
      ${pieceText(e.kit.screwCents)} and a ${pieceText(e.kit.bagCents)} bag, ${usdCents(r.kitCents)} a panel,
      and ${kitOp?.cycleMinutesPerPart ?? 0} min at the ${machineName(kitOp?.machine ?? 3).toLowerCase()}
      (${rateOf(kitOp?.machine ?? 3)} an hour) to count, bag and label.</li>
      <li><strong>${firstPiece?.label ?? "First piece"}:</strong> ${firstPiece?.setupMinutes ?? 0} min once
      per job.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a panel, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot, before the hardware goes in.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material, hardware and the kit,
      ${pctBps(e.outsideServiceMarkupBps)} on the outside service, none on labor (the shop rates are taken
      to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up chassis panel at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} panels</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>The press costs more than the stocked hardware.</strong> ${piecesPerPart} pieces at the
      press are ${usdCents(pressRunCents)} a panel of time against ${usdCents(r.stockedHardwareCents)} of
      stocked nuts and studs. A quote that adds up the pieces and stops there misses most of the cost.</li>
      <li><strong>Hardware types, not pieces, drive the press time.</strong> Of the
      ${r.pressMinutes.toFixed(2)} min a panel, ${(e.pressed.length * e.press.handlingMinutesPerPass).toFixed(2)}
      min is handling the panel ${e.pressed.length} times, and each type adds ${e.press.toolingMinutesPerType}
      min of tooling to the job. Two more nuts of a type already on the part cost seconds; one new type
      costs a whole pass.</li>
      <li><strong>The box decides the small order.</strong> The ${usdCents(box.boxCents)} box of standoffs is
      ${usdCents(boxPerPanel(small.quantity))} a panel at ${small.quantity}, ${usdCents(boxPerPanel(mid.quantity))}
      at ${mid.quantity} and ${usdCents(boxPerPanel(large.quantity))} at ${large.quantity}; priced per piece
      it would have been ${usdCents(standoffPieceCents)} a panel at every quantity. Quoted per piece at
      ${small.quantity}, the shop would buy the box and carry the rest on its shelf.</li>
      <li><strong>The price each falls from ${usdCents(small.unitPriceCents)} to ${usdCents(mid.unitPriceCents)}
      to ${usdCents(large.unitPriceCents)}.</strong> At ${small.quantity} panels the setups, the box and the
      finisher's minimum are ${Math.round(((small.setupCents + box.boxCents + small.finishingCents) / small.costCents) * 100)}%
      of the cost; at ${large.quantity} they are
      ${Math.round(((large.setupCents + box.boxCents + large.finishingCents) / large.costCents) * 100)}%, and run
      time (${usdCents(large.runCents)}) and sheet (${usdCents(large.materialCents)}) are what is left to win
      on.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Hardware at catalog price, no allowance.</strong> The quote covers what ships; the shop
      pays for what it consumes, including the pieces on the floor and the ones drilled out.</li>
      <li><strong>Per-piece price for a non-stock item.</strong> If it only comes by the box, the box is
      the cost of the job unless another job will use the rest.</li>
      <li><strong>One press time for all hardware.</strong> Each type is a tooling change and another
      pass of every part; studs and standoffs near a bend or on a flange can need a different anvil or a
      slower, two-hand load.</li>
      <li><strong>Ignoring the finish order.</strong> Hardware pressed before plating or painting can take
      the finish in its threads, and hardware pressed after needs the coater's lot back before the press can
      start. Agree the order with the customer and ask the hardware maker's guidance for the finish.</li>
      <li><strong>Not quoting the hole.</strong> Self-clinching hardware needs its own hole size and
      distance from the edge and bends, and a sheet hardness it can clinch into; a part that does not meet
      them is a question before the quote, not rework after it.</li>
      <li><strong>Leaving out counting and bagging.</strong> Loose hardware shipped with the part is
      labor per part, a bag and a label, and a short count is a customer complaint.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not read hardware tables or time a press: you work out the hardware and the
    times above and type them in. Each quote line then carries the sheet from your rate card bought whole,
    one operation per station at that machine's rate (laser, brake, the insertion press with its tooling as
    setup, the bench), the stocked hardware and the screw kit as extras per part, the standoff box as an
    extra charged once per lot, and the conversion coat as an outside service with its lot minimum. Extras
    are charged on the parts shipped and marked up at your material rate, so the loss allowance belongs in
    the per-part figure, as above. Every quantity break then follows, every figure showing the rate it
    came from, and a line missing a time or a material is blocked rather than priced as if it were free.
    The example above is priced to the cent the app gives for the same inputs, checked by a test in its
    code. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For the cut and bend before the hardware, see
    <a class="link" href="${href(ctx, "/how-to-quote-sheet-metal")}">how to quote sheet metal</a>; for the
    finish, <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; for small orders, <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">minimum
    charges</a>; for your shop rate itself,
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop hourly
    rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, does not say how any maker's hardware must be installed, and the
    prices, times, allowances and rates in it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next hardware job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches job shops make when a customer sends an assembly ("how to quote an
 * assembly", "how to quote mechanical assembly", "assembly labor cost estimate", "build to print
 * assembly quote"). Method plus one made-up conveyor idler: two made parts quoted on their own lines
 * at quantity per assembly × assemblies, bought parts with a loss allowance, a build time added up
 * from timed elements, kitting and a first build, and the roll-up to a price per assembly, priced in
 * ./assembly-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-assembly-example.test.ts). No industry figures or supplier prices
 * are quoted.
 */
export function assemblyGuidePage(ctx: RenderContext): Html {
  const e = ASM_EXAMPLE;
  const r = priceAssemblyExample(e);
  const [small, mid, large] = r.rollUps;
  const asmLine = r.lines[r.lines.length - 1];
  const madeLines = r.lines.slice(0, -1);
  const bracket = madeLines[0];
  if (!small || !mid || !large || !asmLine || !bracket || madeLines.length !== e.made.length)
    throw new Error("the assembly guide example quotes three quantities and its made parts");
  const asmLarge = asmLine.breaks[2];
  const asmSmall = asmLine.breaks[0];
  if (!asmLarge || !asmSmall) throw new Error("the assembly line has three breaks");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const benchRate = e.machines[e.buildMachine]?.hourlyRateCents ?? 0;
  const buildRunCents = Math.round((r.buildMinutes / 60) * benchRate);
  const perAsmExtras = r.boughtCents + e.packagingCents;
  // The same job with every made part counted once per assembly and quoted at the assembly quantity.
  const wrong = priceAssemblyExample({ ...e, made: e.made.map((m) => ({ ...m, perAssembly: 1 })) });
  const wrongLarge = wrong.rollUps[2];
  if (!wrongLarge) throw new Error("three quantities");
  const shortCents = large.totalCents - wrongLarge.totalCents;
  const lineRows = (qIndex: number) =>
    r.lines.map((l) => {
      const b = l.breaks[qIndex];
      return html`<tr><th scope="row">${l.name}</th><td>${l.perAssembly}</td><td>${(b?.quantity ?? 0).toLocaleString("en-US")}</td><td>${usdCents(b?.unitPriceCents ?? 0)}</td><td>${usdCents(b?.minimumAdjustmentCents ?? 0)}</td><td>${usdCents(b?.totalCents ?? 0)}</td></tr>`;
    });
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote an assembly</h1>
    <p class="lead">A customer sends an assembly drawing and a bill of materials: parts you make, parts
    you buy, and a build. Quote it part by part and add a guess for the build, and the loss is in the
    gaps: made parts priced at the wrong quantity, bought parts with nothing for the ones dropped, the
    first build at the speed of the hundredth. Here is the method, a worked example at
    ${small.assemblies}, ${mid.assemblies} and ${large.assemblies} assemblies, and the mistakes that lose
    money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Split the bill of materials.</strong> Each line is a part you make, a part you buy, or
      a part the customer supplies. Check the quantity per assembly on every line, the revision of each
      drawing, and any part that is "or equivalent", a brand you cannot buy, or a long lead time.</li>
      <li><strong>Quote each made part at the quantity you will make.</strong> That is its quantity per
      assembly times the assemblies, plus any spares the customer asks for, priced the way you would
      price the part on its own: material, setups, run time, outside finish, minimums.</li>
      <li><strong>Price the bought parts the way you buy them.</strong> Each at what it costs you today,
      times the quantity per assembly, plus a loss allowance measured on your own builds for what is
      dropped, damaged or rejected. A part sold only by the box or with an order minimum is a lot charge,
      as in the <a class="link" href="${href(ctx, "/how-to-quote-hardware-insertion")}">hardware guide</a>.</li>
      <li><strong>Add up the build from timed steps.</strong> List the steps on the work instruction,
      count how often each happens per assembly, and time each one on your bench: pressing a bearing,
      fitting a ring, a screw with threadlocker, torque and a mark, a functional check, handling. The sum
      is the build time per assembly.</li>
      <li><strong>Charge the work around the build once per lot.</strong> Pulling and counting the kit
      against the bill of materials, the first unit built slowly against the drawing while the work
      instruction is written, and the inspection and packing per assembly.</li>
      <li><strong>Add markup, quote every quantity and roll it up.</strong> Each line has its own setups
      and minimums, so the price per assembly at each break is the sum of every line's price each times
      its quantity per assembly, not one line's price.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A conveyor idler: ${e.made.map((m, i) => html`${i > 0 ? " and " : ""}${["one", "two", "three", "four"][m.perAssembly - 1] ?? m.perAssembly} ${m.name.toLowerCase()}${m.perAssembly > 1 ? "s" : ""}`)}, made in the shop, with bought
    bearings, retaining rings and screws, built, checked and boxed. <strong>Every number here is made up
    to show the arithmetic</strong>; they are not typical prices, times or rates for any part, supplier,
    region or shop. Use your own.</p>
    <ul>
      ${e.made.map(
        (
          m,
        ) => html`<li><strong>${m.name}, ${m.perAssembly} per assembly:</strong> ${m.materialName},
      ${m.stockDescription} at ${usdCents(m.stockPriceCents)}; ${m.operations.map((o, i) => html`${i > 0 ? "; " : ""}${o.label.toLowerCase()} on the ${machineName(o.machine).replace(/^Assembly bench$/, "bench")} at ${rateOf(o.machine)} an hour, ${o.setupMinutes} min setup and ${o.cycleMinutesPerPart} min a part`)};
      ${m.finish.name.toLowerCase()} at ${usdCents(m.finish.perPartCents)} a part, minimum
      ${usdCents(m.finish.lotChargeCents)} a lot. Quoted at ${e.quantities.map((q) => (q * m.perAssembly).toLocaleString("en-US")).join(", ")}.</li>`,
      )}
      <li><strong>Bought parts per assembly:</strong> ${e.bought.map(
        (b, i) =>
          html`${i > 0 ? ", " : ""}${b.perAssembly} × ${b.description} at ${usdCents(b.pieceCents)}`,
      )}: ${usdCents(r.boughtNoLossCents)}; with a ${pctBps(e.boughtLossBps)} loss allowance,
      ${usdCents(r.boughtCents)}. Plus a box, foam and label at ${usdCents(e.packagingCents)}.</li>
      <li><strong>Build</strong> at the ${machineName(e.buildMachine).toLowerCase()}, ${rateOf(e.buildMachine)} an hour:
      <ul>
        ${e.build.map((b) => html`<li>${b.description}: ${b.count} × ${b.secondsEach} s = ${b.count * b.secondsEach} s</li>`)}
      </ul>
      ${r.buildSecondsTotal} s, so ${r.buildMinutes.toFixed(2)} min an assembly (rounded up to the
      hundredth), and ${e.firstBuildMinutes} min once per lot for the first unit and its work
      instruction.</li>
      <li><strong>${e.kit.label}:</strong> ${e.kit.setupMinutes} min once per lot to pull and count, and
      ${e.kit.cycleMinutesPerPart} min an assembly to stage. <strong>${e.inspectPack.label}:</strong>
      ${e.inspectPack.cycleMinutesPerPart} min an assembly.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and bought parts,
      ${pctBps(e.outsideServiceMarkupBps)} on the outside finishes, none on labor (the shop rates are taken
      to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    ${r.rollUps.map(
      (u, qi) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${u.assemblies.toLocaleString("en-US")} assemblies: every line of the quote.</caption>
        <thead><tr><th scope="col">Line</th><th scope="col">Per assembly</th><th scope="col">Quantity</th><th scope="col">Price each</th><th scope="col">Of which minimum</th><th scope="col">Line total</th></tr></thead>
        <tbody>
          ${lineRows(qi)}
          <tr><th scope="row">Per assembly</th><td></td><td></td><td>${usdCents(u.perAssemblyCents)}</td><td>${usdCents(u.minimumAdjustmentCents)}</td><td>${usdCents(u.totalCents)}</td></tr>
        </tbody>
      </table>
    </div>`,
    )}
    <p>What the tables show:</p>
    <ul>
      <li><strong>The price per assembly falls from ${usdCents(small.perAssemblyCents)} to
      ${usdCents(mid.perAssemblyCents)} to ${usdCents(large.perAssemblyCents)}.</strong> Each line carries
      its own setups and finish minimums, so a small order pays for every one of them.</li>
      <li><strong>Line minimums add up.</strong> At ${small.assemblies} assemblies, ${usdCents(small.minimumAdjustmentCents)}
      of the ${usdCents(small.totalCents)} order is the ${usdCents(e.minimumLineCents)} line minimum topping up
      lines that cost less than it. ${SITE_NAME} applies the minimum to each line; if your minimum is
      meant per order, decide that before quoting a small assembly, and say which on the quote.</li>
      <li><strong>Quantity per assembly is where the money goes missing.</strong> Quote each made part
      once per assembly at the assembly quantity, as if there were one ${bracket.name.toLowerCase()}, and
      the ${large.assemblies}-assembly order comes to ${usdCents(wrongLarge.totalCents)} instead of
      ${usdCents(large.totalCents)}: ${usdCents(shortCents)} short, for parts the shop still has to make.</li>
      <li><strong>On the assembly line, the bought parts outweigh the build.</strong> At
      ${large.assemblies}, each assembly carries ${usdCents(perAsmExtras)} of bought parts and packaging before
      markup against ${usdCents(buildRunCents)} of build time. The kit and the first build,
      ${usdCents(asmSmall.setupCents)} a lot, are ${Math.round((asmSmall.setupCents / asmSmall.costCents) * 100)}%
      of the assembly line's cost at ${small.assemblies} and ${Math.round((asmLarge.setupCents / asmLarge.costCents) * 100)}%
      at ${large.assemblies}.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Made parts at the assembly quantity.</strong> Two brackets an assembly is twice the
      parts, and the quantity breaks on that line move with it.</li>
      <li><strong>Bought parts at catalog price, no allowance.</strong> Bearings dropped on the floor and
      screws that strip are bought again; the quote should cover what the build consumes.</li>
      <li><strong>One build time for the whole lot.</strong> The first unit, built against the drawing
      while the instruction is written, takes far longer than the hundredth. Charge it once per lot.</li>
      <li><strong>Leaving out the kit, the test and the box.</strong> Counting parts against the bill of
      materials, a functional check, a label and a box are labor and material per assembly.</li>
      <li><strong>Not asking about customer-supplied parts.</strong> A part the customer ships you needs
      a receiving count, storage and a rule for what happens when one is short or damaged; write it on the
      quote.</li>
      <li><strong>Ignoring lead time.</strong> The assembly ships when the last bought part arrives and the
      last finish comes back. Quote the lead time from the slowest line, not the build.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} has no bill of materials or parent line, and does not time a build: you work out the
    quantities, the bought parts and the build time above and type them in. Each made part is then its own
    quote line at its quantity per assembly times the assemblies, with its material, operations and outside
    finish from your rate card. The assembly is one more line with no material of its own (the app's
    "Customer-supplied" choice, since its parts come from the other lines and the extras), the bought parts
    and the box as extras per assembly, and the kitting, build and inspection as operations at the bench rate,
    with the first build as the build's setup. Every quantity break then follows on every line, each figure
    showing the rate it came from, and a line missing a time or a material is blocked rather than priced as
    if it were free. The example above is priced to the cent the app gives for the same inputs, checked by a
    test in its code. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is
    built</a>.</p>
    <p>For the made parts, see <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to
    quote a machining job</a> and <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to
    quote a turned part</a>; for the finishes, <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how
    to quote outside processing</a>; for small orders, <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">minimum
    charges</a>; for the breaks, <a class="link" href="${href(ctx, "/quantity-price-breaks")}">quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the prices, times, allowances and rates in it are made up. Check
    every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next assembly this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches wire EDM shops make ("how to quote wire EDM", "wire EDM cost per
 * square inch", "wire EDM pricing", "EDM hourly rate"). Method plus one made-up D2 die insert: the cut
 * length from the profiles and lead-ins, the main cut from the cut area at an area speed, skim passes
 * from the length, threading per start, burn time at an unattended rate against setups at an attended
 * one, priced in ./wire-edm-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-wire-edm-example.test.ts). No industry figures are quoted.
 */
export function wireEdmGuidePage(ctx: RenderContext): Html {
  const e = EDM_EXAMPLE;
  const r = priceWireEdmExample(e);
  const attended = priceWireEdmExample(attendedRateVariant(e));
  const [small, mid, large] = r.breaks;
  const [aSmall, , aLarge] = attended.breaks;
  if (!small || !mid || !large || !aSmall || !aLarge)
    throw new Error("the wire EDM guide example quotes three quantities");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const edm = e.machines[e.edm.machine];
  if (!edm || edm.setupRateCents === null)
    throw new Error("the wire EDM guide example has a separate setup rate");
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const burnHours = r.burnMinutes / 60;
  const burnCents = Math.round(burnHours * edm.hourlyRateCents);
  const attendedBurnCents = Math.round(burnHours * edm.setupRateCents);
  const perSkimMinutes = upToHundredth(r.cutLengthIn / e.skimInPerMin);
  const perSkimCents = Math.round((perSkimMinutes / 60) * edm.hourlyRateCents);
  const [square, grind] = e.beforeOperations;
  const [inspect] = e.afterOperations;
  const lines: [string, (b: (typeof r.breaks)[number]) => string][] = [
    ["Material (D2 blank)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Wire, filters and resin", (b) => usdCents(b.extrasCents)],
    ["Heat treat (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote wire EDM work</h1>
    <p class="lead">A wire EDM quote is mostly burn time, and burn time comes from two numbers on the
    drawing: how far the wire travels and how thick the part is. Here is the method, a worked example at
    ${small.quantity}, ${mid.quantity} and ${large.quantity} ${plural(large.quantity)}, and the mistakes
    that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for what changes the price.</strong> Material and its hardness (cut
      after heat treat or before), thickness, the profiles the wire cuts, the tightest tolerance and the
      surface finish on the cut faces, any taper, and corner radii smaller than the wire can leave. These
      decide the number of skim passes.</li>
      <li><strong>Measure the cut length.</strong> Add every profile the wire follows, plus a lead-in at
      each start. Every closed inside profile needs its own start hole, drilled or EDM-drilled before the
      part reaches the wire.</li>
      <li><strong>Time the main cut from the cut area.</strong> Cut area = cut length × thickness, in
      square inches. Main cut minutes = cut area ÷ your machine's area speed for that material, thickness
      and wire, × 60. Use the speed from your own machine's cut records or its technology tables.</li>
      <li><strong>Time the skims and the starts.</strong> Each skim pass travels the same length at a
      faster linear speed: minutes = passes × cut length ÷ skim speed. Add threading the wire and pulling
      the slug at each start.</li>
      <li><strong>Price the work around the wire.</strong> Squaring the blank and drilling start holes,
      the outside heat treat, grinding parallel afterwards, setup on the wire (indicating, picking up
      edges, checking the program) and inspection, each at its own station's rate. Add the wire, filters
      and resin as a cost per burn hour.</li>
      <li><strong>Decide the rate for burn time, then quote every quantity.</strong> A wire EDM can run
      while nobody stands at it. If yours does, you may price setup at an attended rate and burn time at a
      lower one; then repeat the sum at each break, since the setups, the heat treater's minimum and the
      material minimum spread differently at each.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName} in D2 tool steel, ${e.thicknessIn} in thick, with a die opening and an outside
    profile: squared and drilled for the start hole, heat treated by a vendor, ground parallel, wire cut
    with ${e.skimPasses} skim passes and inspected. <strong>Every number here is made up to show the
    arithmetic</strong>; they are not typical cut speeds, prices or rates for any machine, wire, material
    or region. Use your own.</p>
    <ul>
      <li><strong>Material:</strong> a ${e.blank.lengthIn} × ${e.blank.widthIn} × ${e.blank.thicknessIn} in
      blank of ${e.materialName} at ${D2_LB_PER_IN3} lb/cu in is
      ${r.blankWeightLb.toFixed(2)} lb, at ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)}
      for the saw cut, with a ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>Cut length:</strong> ${e.profiles.map((p) => `${p.label} ${p.lengthIn} in`).join(" + ")} +
      ${e.profiles.length} lead-ins of ${e.leadInIn} in = ${r.cutLengthIn.toFixed(1)} in. At
      ${e.thicknessIn} in thick, the cut area is ${r.cutAreaIn2.toFixed(1)} sq in.</li>
      <li><strong>Main cut:</strong> ${r.cutAreaIn2.toFixed(1)} sq in ÷ ${e.roughIn2PerHour} sq in an
      hour × 60 = ${r.roughMinutesExact.toFixed(3)} min, rounded up to ${r.roughMinutes.toFixed(2)} min a
      part.</li>
      <li><strong>Skims:</strong> ${e.skimPasses} passes × ${r.cutLengthIn.toFixed(1)} in ÷
      ${e.skimInPerMin} in/min = ${r.skimMinutesExact.toFixed(3)} min, rounded up to
      ${r.skimMinutes.toFixed(2)} min.</li>
      <li><strong>Starts:</strong> ${e.profiles.length} starts × ${e.threadMinutesPerStart} min to thread
      the wire and pull the slug = ${r.threadMinutes} min. With the cuts, that is
      ${r.burnMinutes.toFixed(2)} min on the wire a part.</li>
      <li><strong>${machineName(e.edm.machine)}:</strong> burn time at ${rateOf(e.edm.machine)} an hour
      (the machine runs unattended), the ${e.edm.setupMinutes} min setup at
      ${usdCents(edm.setupRateCents)} an hour (someone is at it). In ${SITE_NAME}'s rate card that is the
      machine's hourly rate and its setup rate.</li>
      <li><strong>Around the wire:</strong> ${machineName(square?.machine ?? 0)} at
      ${rateOf(square?.machine ?? 0)} an hour, ${square?.setupMinutes ?? 0} min setup and
      ${square?.cycleMinutesPerPart ?? 0} min a part to square the blank and drill the start hole;
      ${machineName(grind?.machine ?? 1)} at ${rateOf(grind?.machine ?? 1)} an hour,
      ${grind?.setupMinutes ?? 0} min setup and ${grind?.cycleMinutesPerPart ?? 0} min a part after heat
      treat; ${machineName(inspect?.machine ?? 3)} at ${rateOf(inspect?.machine ?? 3)} an hour,
      ${inspect?.cycleMinutesPerPart ?? 0} min a part.</li>
      <li><strong>Wire, filters and resin:</strong> ${usdCents(e.consumablesPerBurnHourCents)} per burn
      hour × ${burnHours.toFixed(4)} h = ${usdCents(r.consumablesCents)} a part.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and consumables,
      ${pctBps(e.outsideServiceMarkupBps)} on the heat treat, none on labor (the shop rates are taken to
      hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up die insert at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} ${plural(b.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>The rate for burn time is the biggest single decision.</strong> At
      ${usdCents(edm.hourlyRateCents)} an hour the ${r.burnMinutes.toFixed(2)} min on the wire cost
      ${usdCents(burnCents)} a part; at the attended ${usdCents(edm.setupRateCents)} they would cost
      ${usdCents(attendedBurnCents)}, and the price each would be ${usdCents(aSmall.unitPriceCents)} for
      ${aSmall.quantity} and ${usdCents(aLarge.unitPriceCents)} at ${aLarge.quantity} instead of
      ${usdCents(small.unitPriceCents)} and ${usdCents(large.unitPriceCents)}. Charge the lower rate only
      for hours the machine really runs alone: a part that needs someone to restart a broken wire or
      take out slugs is attended time.</li>
      <li><strong>Each skim pass is a price.</strong> One skim here is ${perSkimMinutes.toFixed(2)} min,
      ${usdCents(perSkimCents)} a part. A finish or tolerance the drawing does not need costs that on
      every part; one it does need and you left off loses it.</li>
      <li><strong>Minimums decide the one-off.</strong> At ${small.quantity} ${plural(small.quantity)} the
      ${usdCents(small.setupCents)} of setups, the ${usdCents(e.finishingLotChargeCents)} heat treat
      minimum and the ${usdCents(e.materialMinimumCents)} material minimum are
      ${Math.round(((small.setupCents + small.finishingCents + small.materialCents) / small.costCents) * 100)}%
      of the cost. At ${large.quantity} the same setups are
      ${usdCents(Math.round(large.setupCents / large.quantity))} a part, which is why the price each falls
      from ${usdCents(small.unitPriceCents)} to ${usdCents(mid.unitPriceCents)} to
      ${usdCents(large.unitPriceCents)}.</li>
      <li><strong>At volume it is run time.</strong> At ${large.quantity} parts, run time on the wire
      and the stations around it is
      ${Math.round((large.runCents / large.costCents) * 100)}% of the cost. Stacking thin parts so one cut
      makes several, or cutting several blanks in one setup, is where a lower price would come from.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>One area speed for every job.</strong> The speed changes with material, thickness,
      wire and the machine's condition, and not in proportion: a very thin or very thick part can cut slower
      per square inch than one in the middle. Keep a record of real cuts by material and thickness.</li>
      <li><strong>Leaving out the skims.</strong> A main cut alone rarely holds a tight tolerance or a fine
      finish; quote the passes the drawing needs.</li>
      <li><strong>Forgetting the start holes.</strong> Every inside profile needs one, made on another
      machine before the wire, and every start needs a thread.</li>
      <li><strong>Forgetting the work before and after the wire.</strong> Squaring and grinding the blank
      (<a class="link" href="${href(ctx, "/how-to-quote-surface-grinding")}">how to quote surface
      grinding</a>), the heat treat (and its minimum), and the inspection are often as much as the cut on a
      one-off.</li>
      <li><strong>Billing unattended hours that were not.</strong> Wire breaks, slugs that need taking out
      and parts that must be re-clamped turn burn time back into someone's time.</li>
      <li><strong>Missing a taper, small radius or recast note.</strong> Taper cuts can run slower, an inside
      corner tighter than the wire and spark gap allow cannot be cut at all, and a note limiting the recast
      layer adds passes.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not read wire paths or compute EDM times: you work out the times above and type
    them in. Each quote line then carries the blank from your rate card priced by the pound with its
    minimum, one operation per station at that machine's rate (mill, grinder, wire, bench), the wire's
    setup at its setup rate and its burn time at its hourly rate, the wire, filters and resin as an extra
    per part, and the heat treat as an outside service with its lot minimum. Every quantity break then
    follows, every figure showing the rate it came from, and a line missing a time or a material is
    blocked rather than priced as if it were free. The example above, and the same job at the attended
    rate, are priced to the cent the app gives for the same inputs, checked by a test in its code. You
    can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For the shop rates themselves, see <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how
    to work out a machine shop hourly rate</a>; the heat treat and its minimum:
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; machined parts: <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how
    to quote a CNC machining job</a>; minimums on a line:
    <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">machine shop minimum charges</a>;
    cavities burned with an electrode: <a class="link" href="${href(ctx, "/how-to-quote-sinker-edm")}">how
    to quote sinker EDM</a>; the start holes burned first:
    <a class="link" href="${href(ctx, "/how-to-quote-small-hole-edm")}">how to quote small-hole EDM</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the speeds, prices, times and rates in it are made up. Check
    every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next wire EDM job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches die and mold shops make ("how to quote sinker EDM", "ram EDM cost",
 * "sinker EDM pricing", "how much does EDM cost per hour", "EDM electrode cost"). Method plus one
 * made-up P20 mold insert with a ribbed cavity: the roughing burn from the volume left after rough
 * milling, the finishing burn from the cavity's surface area, electrode changes per part, the graphite
 * and graphite-mill time per electrode set with one set burning four inserts, burn time at an
 * unattended rate against setup at an attended one, priced in ./sinker-edm-example to the cent the
 * app's costing engine gives (apps/jobshop-quote/test/unit/site-sinker-edm-example.test.ts). No
 * industry figures, removal rates or electrode wear figures are quoted.
 */
export function sinkerEdmGuidePage(ctx: RenderContext): Html {
  const e = SINKER_EXAMPLE;
  const r = priceSinkerEdmExample(e);
  const attended = priceSinkerEdmExample(sinkerAttendedVariant(e));
  const [small, mid, large] = r.breaks;
  const [aSmall, , aLarge] = attended.breaks;
  const [setsSmall, setsMid, setsLarge] = r.setsBurned;
  if (!small || !mid || !large || !aSmall || !aLarge || !setsSmall || !setsMid || !setsLarge)
    throw new Error("the sinker EDM guide example quotes three quantities");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const sinker = e.machines[e.sinker.machine];
  const mill = e.machines[e.graphiteMill];
  if (!sinker || sinker.setupRateCents === null || !mill)
    throw new Error("the sinker EDM guide example has a separate setup rate and a graphite mill");
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const burnHours = r.burnMinutes / 60;
  const burnCents = Math.round(burnHours * sinker.hourlyRateCents);
  const attendedBurnCents = Math.round(burnHours * sinker.setupRateCents);
  const finishCents = Math.round((r.finishMinutes / 60) * sinker.hourlyRateCents);
  // One electrode set's cost before markup: its graphite and its graphite-mill run time.
  const setCents =
    e.graphitePerSetCents + Math.round((e.millMinutesPerSet / 60) * mill.hourlyRateCents);
  // A quantity where the shares count more sets than the job burns: one part past a whole set.
  const offQ = e.partsPerSet * 2;
  const offCharged = 1 + (offQ - 1) / e.partsPerSet;
  const offBurned = Math.ceil(offQ / e.partsPerSet);
  const [square] = e.beforeOperations;
  const [inspect] = e.afterOperations;
  const lines: [string, (b: (typeof r.breaks)[number]) => string][] = [
    ["Material (P20 block)", (b) => usdCents(b.materialCents)],
    ["Setups and the first electrode set's mill time", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Graphite, dielectric and filters", (b) => usdCents(b.extrasCents)],
    ["Polish (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote sinker EDM work</h1>
    <p class="lead">A sinker (ram) EDM quote has two halves: the hours the machine burns, and the
    electrodes it burns with. The burn comes from how much steel is left to remove and how fine the
    finish must be; the electrodes are graphite, mill time and wear. Here is the method, a worked example
    at ${small.quantity}, ${mid.quantity} and ${large.quantity} ${plural(large.quantity)}, and the
    mistakes that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for what changes the price.</strong> The steel and its hardness (burned
      after heat treat or pre-hardened), the cavity's depth, its narrowest ribs and sharpest inside
      corners, the surface finish on the burned faces (a texture number or an Ra), the tolerance on
      depth and widths, and any limit on the recast layer. Ribs and corners a cutter cannot reach are why
      the job is on a sinker at all; the finish decides how long the last electrode burns.</li>
      <li><strong>Mill away what a cutter can.</strong> EDM removes steel slowly, so rough mill the
      pocket first and quote only the volume left for the electrode: the ribs, the corners and the
      stock left on the walls.</li>
      <li><strong>Time the roughing burn from the volume.</strong> Roughing minutes = cubic inches left ÷
      your removal rate for that electrode material, steel and depth, × 60. Use the rate from your own
      machine's burn records or its technology tables.</li>
      <li><strong>Time the finishing burn from the area.</strong> The finishing electrode works the
      cavity's whole surface at low power: minutes = surface area ÷ your area rate for the finish the
      drawing asks for, × 60. Add changing to and picking up each electrode on every part.</li>
      <li><strong>Price the electrodes as sets.</strong> A set is every electrode one part needs (here a
      roughing and a finishing electrode). Each set costs its graphite plus its graphite-mill time, and
      programming them is once per job. Decide from your own records how many parts one set burns before
      it wears past the tolerance; a larger order needs more sets.</li>
      <li><strong>Decide the rate for burn time, then quote every quantity.</strong> A sinker can burn
      while nobody stands at it. If yours does, price the setup at an attended rate and the burn at a
      lower one, add the dielectric, filters and power per burn hour, the work before and after (squaring,
      rough milling, polish, inspection), and repeat the sum at each break.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName} in pre-hardened P20 mold steel with a ribbed cavity: squared and the pocket rough milled,
    a roughing and a finishing graphite electrode cut on a graphite mill, the ribs burned on a sinker,
    the cavity polished by a vendor and the insert inspected. One electrode set burns ${e.partsPerSet}
    inserts. <strong>Every number here is made up to show the arithmetic</strong>; they are not typical
    removal rates, wear, prices or rates for any machine, graphite grade, steel or region. Use your
    own.</p>
    <ul>
      <li><strong>Material:</strong> a ${e.blank.lengthIn} × ${e.blank.widthIn} × ${e.blank.thicknessIn} in
      block at ${P20_LB_PER_IN3} lb/cu in is ${r.blankWeightLb.toFixed(2)} lb, at
      ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)} for the saw cut, with a
      ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>Roughing burn:</strong> ${e.roughVolumeIn3} cu in left after rough milling ÷
      ${e.roughIn3PerHour} cu in an hour × 60 = ${r.roughMinutes.toFixed(2)} min a part.</li>
      <li><strong>Finishing burn:</strong> ${e.finishAreaIn2} sq in of cavity surface ÷
      ${e.finishIn2PerHour} sq in an hour × 60 = ${r.finishMinutes.toFixed(2)} min.</li>
      <li><strong>Electrode changes:</strong> ${e.electrodesPerPart} electrodes ×
      ${e.changeMinutesPerElectrode} min to change and pick up = ${r.changeMinutes} min. With the burns,
      that is ${r.burnMinutes.toFixed(2)} min on the sinker a part.</li>
      <li><strong>${machineName(e.sinker.machine)}:</strong> burn time at ${rateOf(e.sinker.machine)} an
      hour (the machine runs unattended), the ${e.sinker.setupMinutes} min setup at
      ${usdCents(sinker.setupRateCents)} an hour (someone indicates the block and sets the electrodes). In
      ${SITE_NAME}'s rate card that is the machine's hourly rate and its setup rate.</li>
      <li><strong>Electrode sets:</strong> ${usdCents(e.graphitePerSetCents)} of graphite and
      ${e.millMinutesPerSet} min on the ${machineName(e.graphiteMill).toLowerCase()} at
      ${rateOf(e.graphiteMill)} an hour per set, ${e.electrodeProgramMinutes} min to program and set up
      once. The quote line carries the first set less one share on the lot
      (${usdCents(r.graphiteLotCents)} of graphite and ${r.millSetupMinutes} min of setup with the
      programming) and one share, ${e.partsPerSet === 1 ? "a whole set" : `1/${e.partsPerSet} of a set`},
      on each part (${usdCents(r.graphitePerPartCents)} of graphite and ${r.millMinutesPerPart} min of mill
      time). That counts ${setsSmall}, ${setsMid} and ${setsLarge} sets at ${small.quantity},
      ${mid.quantity} and ${large.quantity}: exactly the sets each order burns.</li>
      <li><strong>Around the sinker:</strong> ${machineName(square?.machine ?? 0)} at
      ${rateOf(square?.machine ?? 0)} an hour, ${square?.setupMinutes ?? 0} min setup and
      ${square?.cycleMinutesPerPart ?? 0} min a part to square the block and rough mill the pocket;
      ${machineName(inspect?.machine ?? 3)} at ${rateOf(inspect?.machine ?? 3)} an hour,
      ${inspect?.cycleMinutesPerPart ?? 0} min a part.</li>
      <li><strong>Dielectric, filters and power:</strong> ${usdCents(e.consumablesPerBurnHourCents)} per
      burn hour × ${burnHours.toFixed(4)} h = ${usdCents(r.consumablesCents)} a part.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material, graphite and consumables,
      ${pctBps(e.outsideServiceMarkupBps)} on the polish, none on labor (the shop rates are taken to hold
      the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up mold insert at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} ${plural(b.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>The rate for burn time is the biggest single decision.</strong> At
      ${usdCents(sinker.hourlyRateCents)} an hour the ${r.burnMinutes.toFixed(2)} min on the sinker cost
      ${usdCents(burnCents)} a part; at the attended ${usdCents(sinker.setupRateCents)} they would cost
      ${usdCents(attendedBurnCents)}, and the price each would be ${usdCents(aSmall.unitPriceCents)} for
      ${aSmall.quantity} and ${usdCents(aLarge.unitPriceCents)} at ${aLarge.quantity} instead of
      ${usdCents(small.unitPriceCents)} and ${usdCents(large.unitPriceCents)}. Charge the lower rate only
      for hours the machine really burns alone: a job that needs someone to flush a deep rib or swap
      electrodes by hand is attended time.</li>
      <li><strong>The finish is the longest burn.</strong> The finishing electrode's
      ${r.finishMinutes.toFixed(0)} min, ${usdCents(finishCents)} a part, is more than the roughing.
      A finer finish than the drawing needs costs that on every insert; one it does need and you left off
      loses it.</li>
      <li><strong>Electrodes decide the one-off.</strong> At ${small.quantity} ${plural(small.quantity)}
      the setups with the first set's mill time (${usdCents(small.setupCents)}), the first set's graphite
      and the polish minimum are
      ${Math.round(((small.setupCents + e.graphitePerSetCents + small.finishingCents) / small.costCents) * 100)}%
      of the cost. At ${large.quantity} the same setups are
      ${usdCents(Math.round(large.setupCents / large.quantity))} an insert, which is why the price each
      falls from ${usdCents(small.unitPriceCents)} to ${usdCents(mid.unitPriceCents)} to
      ${usdCents(large.unitPriceCents)}.</li>
      <li><strong>Shares and whole sets.</strong> One share a part counts whole sets only at quantities one
      past a multiple of ${e.partsPerSet}. At ${offQ} inserts the shares count ${offCharged} sets while the
      job burns ${offBurned}, about ${usdCents(Math.round((offCharged - offBurned) * setCents))} more than
      the electrodes cost before markup (${usdCents(setCents)} a set). Treat that as the wear allowance it
      is, or type the sets the order burns on the line by hand.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Quoting the whole cavity as a burn.</strong> Steel a cutter can reach is far cheaper to
      mill; quote the volume that is left for the electrode, and the milling that leaves it.</li>
      <li><strong>Forgetting electrode wear.</strong> One set rarely lasts a long order to tolerance. Count
      the sets from your own records of how many parts one burns.</li>
      <li><strong>Leaving out the programming and the graphite mill's setup.</strong> On a one-off they are
      a large part of the cost, and they are there whether the order is one insert or fifty.</li>
      <li><strong>One removal rate for every job.</strong> The rate changes with the electrode material,
      the steel, the depth and how well the cavity flushes; a deep, narrow rib burns slower than an open
      pocket. Keep a record of real burns.</li>
      <li><strong>Billing unattended hours that were not.</strong> Deep ribs that need someone to flush or
      lift the electrode turn burn time back into someone's time.</li>
      <li><strong>Missing a finish, recast or polish note.</strong> A fine texture adds finishing passes and
      often an extra electrode, a recast-layer limit adds passes at lower power, and a polished cavity
      usually goes to a vendor with a lot minimum
      (<a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
      processing</a>).</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not compute EDM burn times or design electrodes: you work out the times above and
    type them in. Each quote line then carries the block from your rate card priced by the pound with its
    minimum, one operation per station at that machine's rate (mill, graphite mill, sinker, bench), the
    sinker's setup at its setup rate and its burn time at its hourly rate, the graphite and the dielectric
    as extras (a lot amount and a per-part amount), and the polish as an outside service with its lot
    minimum. Every quantity break then follows, every figure showing the rate it came from, and a line
    missing a time or a material is blocked rather than priced as if it were free. The example above, and
    the same job at the attended rate, are priced to the cent the app gives for the same inputs, checked by
    a test in its code. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is
    built</a>.</p>
    <p>Through-cuts and profiles in hardened plate: <a class="link" href="${href(ctx, "/how-to-quote-wire-edm")}">how
    to quote wire EDM</a>; the electrodes and fixtures as a one-time charge instead:
    <a class="link" href="${href(ctx, "/how-to-quote-tooling-and-nre")}">how to quote tooling and NRE</a>;
    the shop rates themselves: <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to
    work out a machine shop hourly rate</a>; how long a sinker job holds the machine:
    <a class="link" href="${href(ctx, "/machine-shop-lead-time")}">quoting lead times from shop
    load</a>; small holes burned with a tube:
    <a class="link" href="${href(ctx, "/how-to-quote-small-hole-edm")}">how to quote small-hole
    EDM</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the removal rates, wear, prices, times and rates in it are made
    up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next sinker EDM job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches waterjet shops make ("how to quote waterjet cutting", "waterjet
 * cutting cost per inch", "waterjet pricing", "waterjet hourly rate"). Method plus one made-up 6061
 * flange plate: path length per profile with a lead-in at each pierce, each profile at the speed its
 * edge needs, pierce time, abrasive and wear parts per jet-on minute, the part's share of the plate,
 * the reamed bore and the anodize, priced in ./waterjet-example to the cent the app's costing engine
 * gives (apps/jobshop-quote/test/unit/site-waterjet-example.test.ts). No industry figures are quoted.
 */
export function waterjetGuidePage(ctx: RenderContext): Html {
  const e = JET_EXAMPLE;
  const r = priceWaterjetExample(e);
  const fine = priceWaterjetExample(allFineVariant(e));
  const [small, mid, large] = r.breaks;
  const [fSmall, , fLarge] = fine.breaks;
  if (!small || !mid || !large || !fSmall || !fLarge)
    throw new Error("the waterjet guide example quotes three quantities");
  const [outside, bore, bolts] = e.profiles;
  const [outsideT, boreT, boltsT] = r.profileTimes;
  if (!outside || !bore || !bolts || !outsideT || !boreT || !boltsT)
    throw new Error("the waterjet guide example has three profiles");
  const [ream, deburr] = e.afterOperations;
  if (!ream || !deburr)
    throw new Error("the waterjet guide example has two operations after the jet");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const jet = e.machines[e.jet.machine];
  if (!jet) throw new Error("the waterjet guide example has a waterjet");
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const jetCents = Math.round((r.jetMinutes / 60) * jet.hourlyRateCents);
  const jetPerInchCents = (jetCents + r.consumablesCents) / r.pathIn;
  const dxf = dxfMeasures(e);
  const dxfMinutes = dxfSuggestionMinutes(e, outside.speedInPerMin);
  const abrasivePerMin = e.abrasiveLbPerMin * e.abrasivePerLbCents;
  const wearPerMin = e.wearPerJetHourCents / 60;
  const lines: [string, (b: (typeof r.breaks)[number]) => string][] = [
    ["Material (plate share)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Abrasive and wear parts", (b) => usdCents(b.extrasCents)],
    ["Anodize (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const profileLine = (p: JetProfile, t: JetProfileTime) =>
    `${p.count === 1 ? "" : `${p.count} × `}(${p.lengthIn} + ${e.leadInIn}) in = ${t.pathIn.toFixed(2)} in ÷ ${p.speedInPerMin} in/min = ${t.minutesExact.toFixed(3)} min, rounded up to ${t.minutes.toFixed(2)} min`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote waterjet cutting</h1>
    <p class="lead">A waterjet quote is the minutes the jet is on, and those come from how far the
    nozzle travels, how fast it can go for the edge the drawing asks for, and how many times it has to
    pierce. Here is the method, a worked example at ${small.quantity}, ${mid.quantity} and
    ${large.quantity} ${plural(large.quantity)}, and the mistakes that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for what changes the price.</strong> Material and thickness, the
      edge quality each feature needs, the tightest tolerance and where it is, taper allowed on the cut
      faces, holes that are tapped, reamed or too small to cut, and any finish after cutting.</li>
      <li><strong>Measure the path and count the pierces.</strong> Add the length of every profile
      the nozzle follows, from the DXF or the drawing. Every closed contour, each hole included, is a
      pierce, and each pierce has a lead-in and lead-out that the jet also travels.</li>
      <li><strong>Time each profile at the speed its edge needs.</strong> Minutes = path ÷ cut speed.
      The speed comes from your machine's cut chart or its software for that material, thickness and
      edge quality: a rough separation cut is fast, a clean edge with little taper is much slower. A
      part can mix them, so time each profile on its own.</li>
      <li><strong>Add the pierces and the consumables.</strong> Pierce minutes = pierces × seconds per
      pierce ÷ 60, which in thick plate can be a real share of the cycle. Garnet flows the whole time
      the jet is on, and the orifice, mixing tube, seals and pump wear by the hour: price them as a
      cost per jet-on minute, not hidden in the shop rate unless your rate already holds them.</li>
      <li><strong>Price the plate and the work after the jet.</strong> The part's share of the plate is
      its outline plus the spacing to its neighbours in the nest, plus an allowance for the skeleton.
      Then the secondary work: reaming or tapping holes the jet cannot hold to size, deburring, the
      outside finish and its lot minimum, each at its own rate.</li>
      <li><strong>Quote every quantity.</strong> Loading the plate, setting the nest and zeroing the
      head is setup, paid once per run; repeat the sum at each break, since setups, the finisher's
      minimum and the material minimum spread differently at each.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.blank.thicknessIn} in thick ${e.partName} cut from ${e.materialName}, 8 in square with rounded corners, a 3 in centre bore and
    six 1/2 in bolt holes: the outside cut at a speed for a plain edge, the bore and bolt holes at a
    slower one for a straighter edge, the bore then reamed to size on a mill, the edges deburred, and
    the plates clear anodized by a vendor. <strong>Every number here is made up to show the
    arithmetic</strong>; they are not typical cut speeds, prices or rates for any machine, abrasive,
    material or region. Use your own.</p>
    <ul>
      <li><strong>Material:</strong> the part's share of the plate, ${e.blank.lengthIn} ×
      ${e.blank.widthIn} × ${e.blank.thicknessIn} in at ${AL6061_LB_PER_IN3} lb/cu in, is
      ${r.blankWeightLb.toFixed(2)} lb, at ${usdCents(e.pricePerLbCents)} a lb plus
      ${pctBps(e.scrapBps)} for the skeleton and the plate's edge, with a
      ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>Outside profile:</strong> ${profileLine(outside, outsideT)}.</li>
      <li><strong>Bore:</strong> ${profileLine(bore, boreT)}.</li>
      <li><strong>Bolt holes:</strong> ${profileLine(bolts, boltsT)}.</li>
      <li><strong>Pierces:</strong> ${r.pierces} contours, so ${r.pierces} pierces × ${e.pierceSeconds} s
      = ${r.pierceMinutesExact.toFixed(3)} min, rounded up to ${r.pierceMinutes.toFixed(2)} min. With the
      cuts, the jet is on for ${r.jetMinutes.toFixed(2)} min a part over ${r.pathIn.toFixed(2)} in of
      path.</li>
      <li><strong>${machineName(e.jet.machine)}:</strong> ${rateOf(e.jet.machine)} an hour, run time and
      the ${e.jet.setupMinutes} min setup (load the plate, set the nest, zero the head) alike.</li>
      <li><strong>Abrasive and wear parts:</strong> ${e.abrasiveLbPerMin} lb of garnet a minute at
      ${usdCents(e.abrasivePerLbCents)} a lb is ${usdCents(abrasivePerMin)} a minute; wear parts at
      ${usdCents(e.wearPerJetHourCents)} a jet-on hour add ${wearPerMin.toFixed(0)}¢. Over
      ${r.jetMinutes.toFixed(2)} min that is ${usdCents(r.consumablesCents)} a part.</li>
      <li><strong>After the jet:</strong> ${machineName(ream.machine)} at ${rateOf(ream.machine)} an
      hour, ${ream.setupMinutes} min setup and ${ream.cycleMinutesPerPart} min a part to ream the bore and
      chamfer the bolt holes; ${machineName(deburr.machine)} at ${rateOf(deburr.machine)} an hour,
      ${deburr.cycleMinutesPerPart} min a part to deburr and inspect.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and consumables,
      ${pctBps(e.outsideServiceMarkupBps)} on the anodize, none on labor (the shop rates are taken to hold
      the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up flange plate at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} ${plural(b.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>Edge quality is a price.</strong> Cutting the outside at the bore's slower speed too
      would put the jet on for ${fine.jetMinutes.toFixed(2)} min instead of ${r.jetMinutes.toFixed(2)},
      and the price each would be ${usdCents(fSmall.unitPriceCents)} for ${fSmall.quantity} and
      ${usdCents(fLarge.unitPriceCents)} at ${fLarge.quantity} instead of
      ${usdCents(small.unitPriceCents)} and ${usdCents(large.unitPriceCents)}. Cut each feature at the
      edge it needs and no finer.</li>
      <li><strong>A price per inch hides the pierces and the speed.</strong> Here the jet and its
      consumables come to ${usdCents(jetCents + r.consumablesCents)} a part, about
      ${usdCents(Math.round(jetPerInchCents))} an inch of path. The same inches on the outside alone, or
      in thinner plate, cost less; a rate per inch only holds for the material, thickness, edge and
      pierce count it came from.</li>
      <li><strong>Minimums decide the one-off.</strong> At ${small.quantity} ${plural(small.quantity)}
      the ${usdCents(small.setupCents)} of setups, the ${usdCents(e.finishingLotChargeCents)} anodize
      minimum and the ${usdCents(e.materialMinimumCents)} material minimum are
      ${Math.round(((small.setupCents + small.finishingCents + small.materialCents) / small.costCents) * 100)}%
      of the cost. At ${large.quantity} the same setups are
      ${usdCents(Math.round(large.setupCents / large.quantity))} a part, which is why the price each falls
      from ${usdCents(small.unitPriceCents)} to ${usdCents(mid.unitPriceCents)} to
      ${usdCents(large.unitPriceCents)}.</li>
      <li><strong>At volume it is run time.</strong> At ${large.quantity} parts, run time on the jet,
      the mill and the bench is ${Math.round((large.runCents / large.costCents) * 100)}% of the cost.
      Common-line cutting, stacking thin sheets, or a second head is where a lower price would come
      from.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>One speed for every thickness.</strong> Cut speed does not fall in step with
      thickness: as a rough guide, plate twice as thick cuts at about half the speed or less. Keep speeds by material and thickness from your
      own cuts or your machine's software.</li>
      <li><strong>Leaving out the pierces.</strong> A part with many small holes in thick plate can spend
      more time piercing than cutting, and some materials need a slower low-pressure pierce or a drilled
      start hole.</li>
      <li><strong>Promising the jet will hold a bore or a thread.</strong> Waterjet edges taper and small
      holes wander; a reamed bore, a tapped hole or a tight true position is a secondary operation on
      another machine.</li>
      <li><strong>Pricing the plate by the part's outline.</strong> The spacing in the nest, the skeleton
      and the plate's edge are paid for too, and a remnant you cannot sell is scrap.</li>
      <li><strong>Hiding abrasive in an old shop rate.</strong> Garnet and pump rebuilds are a cost per
      jet-on minute; if your rate was set before their prices moved, every hour loses it.</li>
      <li><strong>Forgetting the work after the jet.</strong> Deburring, flattening, the finish and its
      minimum are often as much as the cut on a one-off.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>From a DXF flat pattern ${SITE_NAME} measures the cut length and counts the pierces, and suggests
    one "Cut from DXF" operation at your waterjet's speed and pierce time for the line's material and
    thickness, from your own cut chart. For this part that is ${dxf.cutLengthIn.toFixed(2)} in and
    ${dxf.pierceCount} pierces, ${dxfMinutes.toFixed(2)} min at the outside's ${outside.speedInPerMin}
    in/min. It uses one speed for the whole path and adds no lead-ins, so when the bore and holes need a
    slower edge, as here, you change that time or split it into an operation per profile, as above
    (${r.jetMinutes.toFixed(2)} min). Each quote line then carries the plate from your rate card priced
    by the pound with its minimum, the jet, mill and bench each at its own rate, the abrasive and wear
    parts as an extra per part, and the anodize as an outside service with its lot minimum. Every
    quantity break follows, every figure showing the rate it came from, and a line missing a time or a
    material is blocked rather than priced as if it were free. The example above, and the same job at
    the slower speed throughout, are priced to the cent the app gives for the same inputs, checked by a
    test in its code. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is
    built</a>.</p>
    <p>Thin sheet that is laser cut and bent:
    <a class="link" href="${href(ctx, "/how-to-quote-sheet-metal")}">how to quote sheet metal and laser
    cut parts</a>; the anodize and its minimum:
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; the shop rates themselves:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop
    hourly rate</a>; minimums on a line:
    <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">machine shop minimum
    charges</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the speeds, prices, times and rates in it are made up. Check
    every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next waterjet job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches grinding and tool shops make ("how to quote surface grinding",
 * "surface grinding cost", "grinding time calculation", "precision grinding pricing"). Method plus
 * one made-up A2 die plate: stock per face split into roughing, finishing and spark-out passes,
 * strokes per pass from the crossfeed, minutes per stroke from the table speed, a dress per face,
 * the outside heat treat and the work around the grinder, priced in ./grinding-example to the cent
 * the app's costing engine gives (apps/jobshop-quote/test/unit/site-grinding-example.test.ts). No
 * industry figures are quoted.
 */
export function grindingGuidePage(ctx: RenderContext): Html {
  const e = GRIND_EXAMPLE;
  const r = priceGrindingExample(e);
  const thick = priceGrindingExample(doubleStockVariant(e));
  const [small, mid, large] = r.breaks;
  const [tSmall, , tLarge] = thick.breaks;
  if (!small || !mid || !large || !tSmall || !tLarge)
    throw new Error("the grinding guide example quotes three quantities");
  const face = r.faceTimes[0];
  const thickFace = thick.faceTimes[0];
  if (!face || !thickFace) throw new Error("the grinding guide example grinds a face");
  const [saw, mill] = e.beforeOperations;
  const [edges, bench] = e.afterOperations;
  if (!saw || !mill || !edges || !bench)
    throw new Error("the grinding guide example has two operations before and two after");
  const f = e.faces[0];
  if (!f) throw new Error("the grinding guide example has a face");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const grinderRate = e.machines[e.grinder.machine]?.hourlyRateCents ?? 0;
  const roughStock = e.stockPerFaceIn - e.finishStockIn;
  const finishShare = Math.round(
    ((face.finishMinutes + e.dressMinutesPerFace) / face.minutesExact) * 100,
  );
  const extraGrindMinutes = thick.grinderMinutes - r.grinderMinutes;
  const lines: [string, (b: (typeof r.breaks)[number]) => string][] = [
    ["Material (sawn blank)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Heat treat (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const passLine = (t: GrindFaceTime) =>
    `${t.roughPasses} roughing passes × ${t.roughStrokesPerPass} strokes = ${t.roughPasses * t.roughStrokesPerPass} strokes, ${t.roughMinutes.toFixed(3)} min; ${t.finishPasses} finishing and ${t.sparkOutPasses} spark-out passes × ${t.finishStrokesPerPass} strokes = ${(t.finishPasses + t.sparkOutPasses) * t.finishStrokesPerPass} strokes, ${t.finishMinutes.toFixed(3)} min; plus the ${e.dressMinutesPerFace} min dress, ${t.minutesExact.toFixed(3)} min, rounded up to ${t.minutes.toFixed(2)} min`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote surface grinding</h1>
    <p class="lead">A surface grinding quote is a count: how much stock is on each face, how many passes
    take it off, how many strokes make a pass, and how long a stroke takes. Here is the method, a worked
    example at ${small.quantity}, ${mid.quantity} and ${large.quantity} ${plural(large.quantity)}, and
    the mistakes that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for what needs grinding.</strong> The faces with a tolerance, flatness,
      parallelism or finish that milling will not hold, the hardness (ground after heat treat, or
      before), and edges that must be square to the faces. A callout like ${THICKNESS_CALLOUT} on a
      thickness is a grinding operation, not a finishing pass on the mill.</li>
      <li><strong>Decide the stock on each face.</strong> What the mill leaves for the grinder, enough to
      clean up the face after heat treat distortion, and how much of it is left for finishing at a light
      down feed. Every thousandth is passes.</li>
      <li><strong>Count the passes.</strong> Roughing passes = roughing stock ÷ roughing down feed;
      finishing passes = finishing stock ÷ finishing down feed; then the spark-out passes with no down
      feed. Each is rounded up to a whole pass.</li>
      <li><strong>Count the strokes and time them.</strong> Strokes per pass = the face's width ÷ the
      crossfeed, coarse while roughing and fine while finishing. Minutes per stroke = (the face's length
      + the overtravel) ÷ (table speed in ft/min × 12). Add a dress of the wheel before finishing.</li>
      <li><strong>Add the handling and the work around the grinder.</strong> Loading, indicating,
      flipping and cleaning the part on the chuck, grinding edges square on an angle plate, deburring
      and demagnetizing; and before the grinder, the saw, the mill and the heat treat with its lot
      minimum.</li>
      <li><strong>Quote every quantity.</strong> The chuck setup, the angle plate and the mill's setup
      are paid once per run, and the heat treater's minimum covers a lot, so repeat the sum at each
      break.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName} in ${e.materialName}, ${f.lengthIn} × ${f.widthIn} in, sawn from bar, milled
    oversize, hardened by a vendor, then surface ground on both faces to ${THICKNESS_CALLOUT} in thick
    and parallel, with two edges ground square. <strong>Every number here is made up to show the
    arithmetic</strong>; they are not typical feeds, wheel speeds, prices or rates for any grinder,
    wheel, material or region. Use your own.</p>
    <ul>
      <li><strong>Material:</strong> the sawn blank, ${e.blank.lengthIn} × ${e.blank.widthIn} ×
      ${e.blank.thicknessIn} in at ${A2_LB_PER_IN3} lb/cu in, is ${r.blankWeightLb.toFixed(2)} lb, at
      ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)} for the saw kerf and bar ends, with
      a ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>Before the grinder:</strong> ${machineName(saw.machine)} at ${rateOf(saw.machine)} an
      hour, ${saw.setupMinutes} min setup and ${saw.cycleMinutesPerPart} min a part;
      ${machineName(mill.machine)} at ${rateOf(mill.machine)} an hour, ${mill.setupMinutes} min setup and
      ${mill.cycleMinutesPerPart} min a part to mill six sides, leaving ${e.stockPerFaceIn.toFixed(3)} in on each
      face to grind.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>Passes on each face:</strong> ${roughStock.toFixed(3)} in of roughing stock at
      ${e.roughDepthIn} in a pass is ${face.roughPasses} passes; the last ${e.finishStockIn} in at
      ${e.finishDepthIn} in a pass is ${face.finishPasses} finishing passes; then ${e.sparkOutPasses}
      spark-out passes.</li>
      <li><strong>Strokes:</strong> a ${f.widthIn} in wide face at ${e.roughCrossfeedIn} in crossfeed is
      ${face.roughStrokesPerPass} strokes a roughing pass; at ${e.finishCrossfeedIn} in it is
      ${face.finishStrokesPerPass} a finishing pass. Each stroke covers ${f.lengthIn} in plus
      ${e.overtravelIn} in of overtravel at ${e.tableFeetPerMin} ft/min (${e.tableFeetPerMin * 12}
      in/min), ${face.minutesPerStroke.toFixed(4)} min.</li>
      <li><strong>Each face:</strong> ${passLine(face)}.</li>
      <li><strong>${machineName(e.grinder.machine)}:</strong> ${rateOf(e.grinder.machine)} an hour,
      ${e.grinder.setupMinutes} min to set up the chuck and dress the wheel, ${e.handlingMinutesPerPart}
      min a part to load, indicate, flip and clean, and both faces: ${r.grinderMinutes.toFixed(2)} min a
      part. Then ${edges.setupMinutes} min setup and ${edges.cycleMinutesPerPart} min a part to
      ${edges.label.toLowerCase()}.</li>
      <li><strong>${machineName(bench.machine)}:</strong> ${rateOf(bench.machine)} an hour,
      ${bench.cycleMinutesPerPart} min a part to deburr, demagnetize and inspect.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material,
      ${pctBps(e.outsideServiceMarkupBps)} on the heat treat, none on labor (the shop rates are taken to
      hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up die plate at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} ${plural(b.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>Finishing is the time, not roughing.</strong> On each face ${face.roughMinutes.toFixed(2)}
      min of roughing takes off ${roughStock.toFixed(3)} in, and ${(face.finishMinutes + e.dressMinutesPerFace).toFixed(2)}
      min of finishing, spark-out and the dress take off the last ${e.finishStockIn} in:
      ${finishShare}% of the face's time. A quote that divides the stock by one down feed misses most of
      it.</li>
      <li><strong>Stock left is a price.</strong> If the mill left ${(e.stockPerFaceIn * 2).toFixed(3)} in a
      face instead of ${e.stockPerFaceIn.toFixed(3)}, each face would need ${thickFace.roughPasses} roughing passes,
      ${extraGrindMinutes.toFixed(2)} min more a part on the grinder, and the price each would be
      ${usdCents(tSmall.unitPriceCents)} for ${tSmall.quantity} and ${usdCents(tLarge.unitPriceCents)} at
      ${tLarge.quantity} instead of ${usdCents(small.unitPriceCents)} and
      ${usdCents(large.unitPriceCents)}. Agree the grind stock with whoever mills the part, and check it
      covers the heat treat's distortion.</li>
      <li><strong>Minimums decide the one-off.</strong> At ${small.quantity} ${plural(small.quantity)} the
      ${usdCents(small.setupCents)} of setups, the ${usdCents(e.finishingLotChargeCents)} heat treat
      minimum and the ${usdCents(e.materialMinimumCents)} material minimum are
      ${Math.round(((small.setupCents + small.finishingCents + small.materialCents) / small.costCents) * 100)}%
      of the cost. The heat treat minimum still binds at ${mid.quantity}; at ${large.quantity} the
      vendor's per-part price takes over, which is why the price each falls from
      ${usdCents(small.unitPriceCents)} to ${usdCents(mid.unitPriceCents)} to
      ${usdCents(large.unitPriceCents)}.</li>
      <li><strong>At volume it is run time and material.</strong> At ${large.quantity} parts, run time
      on every machine is ${Math.round((large.runCents / large.costCents) * 100)}% of the cost and the
      tool steel ${Math.round((large.materialCents / large.costCents) * 100)}%; the grinder alone is
      ${usdCents(Math.round((r.grinderMinutes / 60) * grinderRate))} a part. Grinding several plates at
      once on the chuck, or a coarser finishing crossfeed the finish allows, is where a lower price would
      come from.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>One down feed for all the stock.</strong> Finishing passes take far less per pass, at a
      finer crossfeed, and spark-out passes take nothing. Count them apart.</li>
      <li><strong>Leaving out the overtravel.</strong> The wheel runs past both ends of the face on every
      stroke; on a short part the overtravel can be a large share of the stroke.</li>
      <li><strong>Forgetting the dress and the handling.</strong> Dressing before finishing, indicating the
      part, flipping it, cleaning the chuck and checking size between passes are minutes on every
      part.</li>
      <li><strong>Grinding stock nobody agreed.</strong> A mill that leaves too much, or a heat treat that
      bends the part more than the stock allows, turns into more passes or a scrapped part.</li>
      <li><strong>Pricing hard parts at a soft-steel pace.</strong> Hardened tool steel, a thin part that
      warps, or a flatness callout that needs the part turned over several times all slow the job down;
      time them from your own jobs.</li>
      <li><strong>Missing the heat treat's minimum.</strong> A lot charge on one or two plates can be more
      than the grinding.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not work out grinding times: you type each face's minutes as an operation on
    your surface grinder, as above. What it does: on the RFQ review its tolerance check reads a callout
    like ${THICKNESS_CALLOUT} as a precision tolerance and says it often means grinding, so the line is
    checked before it is priced. Each quote line then carries the bar from your rate card priced by the
    pound with its minimum, the saw, mill, grinder and bench each at its own rate, and the heat treat as
    an outside service with its lot minimum. Every quantity break follows, every figure showing the rate
    it came from, and a line missing a time or a material is blocked rather than priced as if it were
    free. The example above, and the same job with twice the grind stock, are priced to the cent the
    app gives for the same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>Round parts:
    <a class="link" href="${href(ctx, "/how-to-quote-cylindrical-grinding")}">how to quote cylindrical
    and centerless grinding</a>.</p>
    <p>How tight is tight:
    <a class="link" href="${href(ctx, "/machining-tolerances")}">machining tolerances read as zones</a>;
    die and punch work after the grinder:
    <a class="link" href="${href(ctx, "/how-to-quote-wire-edm")}">how to quote wire EDM</a>; the heat
    treat and its minimum:
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; the shop rates themselves:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop
    hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the feeds, speeds, prices, times and rates in it are made up.
    Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next grinding job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches grinding shops and turning shops with a grinder make ("how to quote
 * cylindrical grinding", "OD grinding cost", "centerless grinding pricing", "centerless vs
 * cylindrical grinding"). Method plus one made-up 4140 pin quoted two ways: between centers (stock
 * per side into roughing, finishing and spark-out passes, the work rpm from its surface speed, the
 * traverse per revolution, a dress share, the handling) and centerless throughfeed (the feed from the
 * regulating wheel's tilt, passes from the removal per pass, a long setup, no center holes), priced
 * in ./cylindrical-grinding-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-cylindrical-grinding-example.test.ts), with the quantity where
 * centerless becomes the cheaper quote. No industry figures are quoted.
 */
export function cylindricalGrindingGuidePage(ctx: RenderContext): Html {
  const e = CYL_EXAMPLE;
  const r = priceCylGrindingExample(e);
  const from = centerlessFrom(e);
  const ct = r.centersTime;
  const lt = r.centerlessTime;
  const [cSmall, cMid, cLarge] = r.centers.breaks;
  const [lSmall, lMid, lLarge] = r.centerless.breaks;
  if (!cSmall || !cMid || !cLarge || !lSmall || !lMid || !lLarge || from === null)
    throw new Error("the cylindrical grinding guide example quotes three quantities both ways");
  const [cAtFrom] = priceOperations(e, r.centers.operations, [from]);
  const [lAtFrom] = priceOperations(e, r.centerless.operations, [from]);
  const [cBefore] = priceOperations(e, r.centers.operations, [from - 1]);
  const [lBefore] = priceOperations(e, r.centerless.operations, [from - 1]);
  if (!cAtFrom || !lAtFrom || !cBefore || !lBefore)
    throw new Error("the cylindrical grinding guide prices the crossover");
  const c = e.centers;
  const l = e.centerless;
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const rateCents = (i: number) => e.machines[i]?.hourlyRateCents ?? 0;
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const qty = (q: number) => q.toLocaleString("en-US");
  const finishShare = Math.round((ct.finishMinutes / ct.minutesExact) * 100);
  const centersGrindCents = Math.round((r.centers.grinderMinutes / 60) * rateCents(c.machine));
  const centerlessGrindCents = Math.round(
    (r.centerless.grinderMinutes / 60) * rateCents(l.machine),
  );
  const centerDrillCents = Math.round(
    (e.centerDrill.cycleMinutesPerPart / 60) * rateCents(e.centerDrill.machine),
  );
  const lines: [string, (b: CylBreak) => string][] = [
    ["Material (bar)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Heat treat (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (caption: string, breaks: readonly CylBreak[]) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${breaks.map((b) => html`<th scope="col">${qty(b.quantity)} ${plural(b.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote cylindrical grinding</h1>
    <p class="lead">A cylindrical grinding quote is a count of passes and a choice of machine: between
    centers the setup is short and each part takes minutes, centerless the setup is long and parts
    follow each other through the wheels. Here is the method for both, one worked example quoted both
    ways at ${qty(cSmall.quantity)}, ${qty(cMid.quantity)} and ${qty(cLarge.quantity)}
    ${plural(cLarge.quantity)}, the quantity where the cheaper route changes, and the mistakes that
    lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for what needs grinding.</strong> The diameters with a tolerance,
      roundness, runout or finish that turning will not hold, the hardness (ground after heat treat),
      and the shape: a plain diameter with no shoulders can go through a centerless grinder; shoulders,
      tapers and diameters that must run true to each other usually mean between centers. A callout
      like ${DIAMETER_CALLOUT} on a diameter is a grinding operation, not a finishing pass on the
      lathe.</li>
      <li><strong>Decide the stock on the diameter.</strong> What the lathe leaves for the grinder,
      enough to clean up after the heat treat's distortion. Between centers the wheel takes it off the
      radius, so the stock per side is half the stock on the diameter; centerless, a pass takes the
      diameter down directly.</li>
      <li><strong>Between centers: count the passes and time them.</strong> Roughing passes = roughing
      stock per side ÷ the infeed per pass; finishing passes = finishing stock ÷ the finishing infeed;
      then the spark-out passes. The work turns at surface speed × 12 ÷ (π × diameter) rpm, the wheel
      traverses rpm × traverse per revolution inches a minute, and a pass is (ground length +
      overtravel) ÷ that traverse.</li>
      <li><strong>Centerless: work out the feed and count the passes.</strong> Parts move through at
      π × the regulating wheel's diameter × its rpm × sin(its tilt) inches a minute: tilt it more and
      they go through faster, at a coarser finish. Passes = the stock on the diameter ÷ the removal per
      pass, rough and finish apart, and each pass takes a part's length at that feed.</li>
      <li><strong>Add the dress, the handling and the work around the grinder.</strong> A share of each
      wheel dress, loading and gauging; before the grinder the lathe (and center holes, if the part is
      ground between centers); the heat treat with its lot minimum; the inspection after.</li>
      <li><strong>Quote every quantity both ways.</strong> The setups are paid once per run and the
      heat treater's minimum covers a lot, so repeat the sum at each break, and quote the route that is
      cheaper at that quantity.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A plain ${e.partName} in ${e.materialName}, ${DIAMETER_CALLOUT} in across and ${e.lengthIn} in
    long, turned from bar, hardened by a vendor, then ground over its whole length. <strong>Every
    number here is made up to show the arithmetic</strong>; they are not typical speeds, feeds,
    infeeds, wheel settings, prices or rates for any grinder, wheel, material or region. Use your
    own.</p>
    <ul>
      <li><strong>Material:</strong> the bar blank, ${e.blank.diameterIn} in across × ${e.blank.lengthIn}
      in at ${ALLOY_STEEL_LB_PER_IN3} lb/cu in, is ${r.blankWeightLb.toFixed(3)} lb, at
      ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)} for the cut-off and bar ends, with
      a ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>${machineName(e.turning.machine)}:</strong> ${rateOf(e.turning.machine)} an hour,
      ${e.turning.setupMinutes} min setup and ${e.turning.cycleMinutesPerPart} min a part to turn the
      diameter leaving ${e.stockOnDiaIn.toFixed(3)} in on it to grind, chamfer and part off. Between
      centers only: ${e.centerDrill.setupMinutes} min setup and ${e.centerDrill.cycleMinutesPerPart} min
      a part to center drill both ends.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>${machineName(e.inspection.machine)}:</strong> ${rateOf(e.inspection.machine)} an
      hour, ${e.inspection.cycleMinutesPerPart} min a part to gauge the diameter and pack.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material,
      ${pctBps(e.outsideServiceMarkupBps)} on the heat treat, none on labor (the shop rates are taken to
      hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>

    <h3>Between centers</h3>
    <ul>
      <li><strong>Passes:</strong> ${e.stockOnDiaIn.toFixed(3)} in on the diameter is
      ${ct.stockPerSideIn.toFixed(4)} in a side. ${(ct.stockPerSideIn - c.finishStockPerSideIn).toFixed(4)}
      in of roughing at ${c.roughInfeedIn} in a pass is ${ct.roughPasses} passes; the last
      ${c.finishStockPerSideIn} in at ${c.finishInfeedIn} in a pass is ${ct.finishPasses} finishing
      passes; then ${ct.sparkOutPasses} spark-out passes.</li>
      <li><strong>Traverse:</strong> ${c.workSfm} surface ft/min on a ${e.finishDiaIn} in diameter is
      ${ct.workRpm.toFixed(1)} rpm. At ${c.roughTraversePerRevIn} in a revolution the wheel roughs at
      ${ct.roughTraverseInPerMin.toFixed(1)} in/min; at ${c.finishTraversePerRevIn} in it finishes at
      ${ct.finishTraverseInPerMin.toFixed(1)} in/min. A pass covers ${e.lengthIn} in plus
      ${c.overtravelIn} in of overtravel: ${ct.roughMinutesPerPass.toFixed(4)} min roughing and
      ${ct.finishMinutesPerPass.toFixed(4)} min finishing.</li>
      <li><strong>Each pin:</strong> ${ct.roughPasses} × ${ct.roughMinutesPerPass.toFixed(4)} =
      ${ct.roughMinutes.toFixed(3)} min roughing; (${ct.finishPasses} + ${ct.sparkOutPasses}) ×
      ${ct.finishMinutesPerPass.toFixed(4)} = ${ct.finishMinutes.toFixed(3)} min finishing and
      spark-out; a ${c.dressMinutes} min dress every ${c.partsPerDress} pins is
      ${ct.dressShareMinutes.toFixed(2)} min; ${ct.minutesExact.toFixed(3)} min, rounded up to
      ${ct.minutes.toFixed(2)} min.</li>
      <li><strong>${machineName(c.machine)}:</strong> ${rateOf(c.machine)} an hour, ${c.setupMinutes}
      min to set up the face driver and tailstock and dress the wheel, ${c.handlingMinutesPerPart} min a
      pin to load, gauge and unload, and the grinding: ${r.centers.grinderMinutes.toFixed(2)} min a
      pin.</li>
    </ul>
    ${table("The made-up pin between centers. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.centers.breaks)}

    <h3>Centerless throughfeed</h3>
    <ul>
      <li><strong>Feed:</strong> an ${l.regulatingWheelDiaIn} in regulating wheel at
      ${l.regulatingWheelRpm} rpm moves π × ${l.regulatingWheelDiaIn} × ${l.regulatingWheelRpm} =
      ${(Math.PI * l.regulatingWheelDiaIn * l.regulatingWheelRpm).toFixed(1)} in a minute at its rim.
      Tilted ${l.roughAngleDeg}° it feeds the pins through at ${lt.roughFeedInPerMin.toFixed(2)} in/min;
      tilted ${l.finishAngleDeg}° for finishing, ${lt.finishFeedInPerMin.toFixed(2)} in/min.</li>
      <li><strong>Passes:</strong> ${(e.stockOnDiaIn - l.finishStockIn).toFixed(3)} in of roughing on the
      diameter at ${l.roughPerPassIn} in a pass is ${lt.roughPasses} passes; the last
      ${l.finishStockIn} in at ${l.finishPerPassIn} in a pass is ${lt.finishPasses} finishing
      passes.</li>
      <li><strong>Each pin:</strong> a ${e.lengthIn} in pin takes ${lt.roughMinutesPerPass.toFixed(4)}
      min a roughing pass and ${lt.finishMinutesPerPass.toFixed(4)} min a finishing pass, so
      ${lt.roughMinutes.toFixed(3)} + ${lt.finishMinutes.toFixed(3)} min; a ${l.dressMinutes} min dress
      every ${qty(l.partsPerDress)} pins is ${lt.dressShareMinutes.toFixed(3)} min;
      ${lt.minutesExact.toFixed(3)} min, rounded up to ${lt.minutes.toFixed(2)} min. Feeding the chute
      and gauging, ${l.handlingMinutesPerPartPerPass} min a pin a pass, is ${lt.handlingMinutes.toFixed(2)}
      min more.</li>
      <li><strong>${machineName(l.machine)}:</strong> ${rateOf(l.machine)} an hour, ${l.setupMinutes} min
      to set the blade height and wheel angle, true both wheels and size the first pieces, and
      ${r.centerless.grinderMinutes.toFixed(2)} min a pin. No center holes.</li>
    </ul>
    ${table("The same pin centerless. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.centerless.breaks)}

    <p>What the tables show:</p>
    <ul>
      <li><strong>Finishing is the time between centers.</strong> ${ct.finishMinutes.toFixed(2)} of the
      ${ct.minutesExact.toFixed(2)} grinding minutes on each pin (${finishShare}%) go to the finishing and
      spark-out passes that take the last ${c.finishStockPerSideIn} in a side. A quote that divides the
      stock by one infeed misses most of it.</li>
      <li><strong>Handling, not grinding, is the between-centers pin.</strong> Of its
      ${r.centers.grinderMinutes.toFixed(2)} min on the grinder, ${c.handlingMinutesPerPart} min is
      loading, gauging and unloading. Centerless the pin spends ${r.centerless.grinderMinutes.toFixed(2)}
      min in all: ${usdCents(centerlessGrindCents)} of grinder time against
      ${usdCents(centersGrindCents)}, and no ${usdCents(centerDrillCents)} of center drilling.</li>
      <li><strong>The setup decides the short run.</strong> At ${qty(cSmall.quantity)} pins the
      centerless setups are ${usdCents(lSmall.setupCents)} against ${usdCents(cSmall.setupCents)}, and
      the line is ${usdCents(lSmall.totalCents)} centerless against ${usdCents(cSmall.totalCents)}
      between centers. At ${qty(from - 1)} pins centers is still cheaper
      (${usdCents(cBefore.totalCents)} against ${usdCents(lBefore.totalCents)}); from ${qty(from)} pins
      centerless is (${usdCents(lAtFrom.totalCents)} against ${usdCents(cAtFrom.totalCents)}).</li>
      <li><strong>At volume the gap is the run time.</strong> At ${qty(cMid.quantity)} pins centerless is
      ${usdCents(lMid.unitPriceCents)} each against ${usdCents(cMid.unitPriceCents)}; at
      ${qty(cLarge.quantity)}, ${usdCents(lLarge.unitPriceCents)} against
      ${usdCents(cLarge.unitPriceCents)}. Material and the heat treat are the same either way; a
      customer quoted the between-centers price on a thousand plain pins is quoted against a shop with
      a centerless grinder.</li>
      <li><strong>Minimums still bind the short run.</strong> At ${qty(cSmall.quantity)} pins the
      ${usdCents(e.finishingLotChargeCents)} heat treat minimum and the
      ${usdCents(e.materialMinimumCents)} material minimum are
      ${Math.round(((cSmall.finishingCents + cSmall.materialCents) / cSmall.costCents) * 100)}% of the
      between-centers cost.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Stock on the diameter read as stock per side.</strong> Between centers the wheel takes
      half the diameter stock off each side; read the drawing's diameter stock as per side and the
      passes double.</li>
      <li><strong>One infeed for all the stock.</strong> Finishing passes take far less per pass, at a
      finer traverse, and spark-out passes take nothing. Count them apart.</li>
      <li><strong>Quoting centerless on a part it cannot grind.</strong> Shoulders, a head, a taper, or
      diameters that must run true to each other or to a center usually mean between centers, or
      infeed centerless with its own form-dressed wheel and its own setup.</li>
      <li><strong>Quoting between centers on a run centerless would win.</strong> On plain pins in the
      hundreds the long centerless setup pays for itself; check both, as above.</li>
      <li><strong>Forgetting the center holes and the dress.</strong> Center drilling is a lathe
      operation the centerless route does not need, and a dress every few pins is minutes on each
      one.</li>
      <li><strong>Pricing hard parts at a soft-steel pace.</strong> Hardened steel, a long thin part that
      deflects, or a roundness callout tighter than the machine holds easily slow the job down; time
      them from your own jobs.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not work out grinding times or choose between centers and centerless: you type
    each route's minutes as operations on your grinders, as above, and can quote the part twice to
    compare. What it does: on the RFQ review its tolerance check reads a callout like
    ${DIAMETER_CALLOUT} as a precision tolerance and says it often means grinding, so the line is
    checked before it is priced. Each quote line then carries the bar from your rate card priced by the
    pound with its minimum, the lathe, grinder and bench each at its own rate, and the heat treat as an
    outside service with its lot minimum. Every quantity break follows, every figure showing the rate
    it came from, and a line missing a time or a material is blocked rather than priced as if it were
    free. Both routes above are priced to the cent the app gives for the same inputs, checked by a
    test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>Flat parts:
    <a class="link" href="${href(ctx, "/how-to-quote-surface-grinding")}">how to quote surface
    grinding</a>; bores taken to size:
    <a class="link" href="${href(ctx, "/how-to-quote-honing")}">how to quote honing</a>; the turning before the grinder:
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to quote CNC turning</a>; the
    heat treat and its minimum:
    <a class="link" href="${href(ctx, "/how-to-quote-heat-treating")}">how to quote heat treating</a>;
    how tight is tight:
    <a class="link" href="${href(ctx, "/machining-tolerances")}">machining tolerances read as
    zones</a>; where the setup is spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the speeds, feeds, infeeds, wheel settings, prices, times and
    rates in it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next grinding job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches machine shops make when a drawing calls out an external thread ("how
 * to quote thread rolling", "thread rolling vs thread cutting cost", "single point threading cycle
 * time", "thread rolling cycle time"). Method plus one made-up 1018 stud with a 3/8-16 thread quoted
 * single-pointed on the lathe (infeed and spring passes, rpm from the threading speed, one pitch a
 * revolution, the retract and return on every pass, insert edges per stud) and rolled on a two-die
 * cylindrical machine (the blank turned to the rolling diameter, the stud's rpm from the dies, the
 * revolutions to full depth and the dwell, the handling, die life per stud), priced in
 * ./thread-rolling-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-thread-rolling-example.test.ts), with the quantity where rolling
 * becomes the cheaper quote. No industry figures are quoted.
 */
export function threadRollingGuidePage(ctx: RenderContext): Html {
  const e = THREAD_EXAMPLE;
  const r = priceThreadRollingExample(e);
  const from = rollingFrom(e);
  const st = r.singlePointTime;
  const rt = r.rollingTime;
  const [sSmall, sMid, sLarge] = r.singlePoint.breaks;
  const [rSmall, rMid, rLarge] = r.rolling.breaks;
  if (!sSmall || !sMid || !sLarge || !rSmall || !rMid || !rLarge || from === null || from < 2)
    throw new Error("the thread rolling guide example quotes three quantities both ways");
  const at = (route: typeof r.singlePoint, q: number) => {
    const [b] = priceThreadRoute(e, route.operations, route.extras, [q]);
    if (!b) throw new Error("the thread rolling guide prices the crossover");
    return b;
  };
  const sBefore = at(r.singlePoint, from - 1);
  const rBefore = at(r.rolling, from - 1);
  const sAt = at(r.singlePoint, from);
  const rAt = at(r.rolling, from);
  const s = e.singlePoint;
  const ro = e.rolling;
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const rateCents = (i: number) => e.machines[i]?.hourlyRateCents ?? 0;
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const qty = (q: number) => q.toLocaleString("en-US");
  const returnShare = Math.round(((st.passes * s.returnMinutesPerPass) / st.minutesExact) * 100);
  const rollShare = Math.round((rt.rollMinutes / rt.minutesExact) * 100);
  const threadCents = (st.minutes / 60) * rateCents(s.machine);
  const rollCents = (rt.minutes / 60) * rateCents(ro.machine);
  const extraSetupCents = rSmall.setupCents - sSmall.setupCents;
  const lines: [string, (b: ThreadBreak) => string][] = [
    ["Material (bar)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Zinc plate (outside)", (b) => usdCents(b.finishingCents)],
    ["Inserts or dies", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (caption: string, breaks: readonly ThreadBreak[]) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${breaks.map((b) => html`<th scope="col">${qty(b.quantity)} ${plural(b.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote thread rolling</h1>
    <p class="lead">An external thread can be cut on the lathe, one pass at a time, or rolled between
    hardened dies in a fraction of a second. Cutting needs no extra setup; rolling needs a long one and
    then runs far faster. Here is the method for both, one worked example quoted both ways at
    ${qty(sSmall.quantity)}, ${qty(sMid.quantity)} and ${qty(sLarge.quantity)} ${plural(sLarge.quantity)},
    the quantity where the cheaper route changes, and the mistakes that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the thread callout and the part.</strong> The size, pitch and class (here
      ${e.threadCallout}), the thread length, how close it runs to a shoulder, the material and its
      hardness. Rolling forms the thread by moving metal, so it suits ductile steels, stainless and
      aluminum, not hardened or brittle stock, and the dies cannot reach the last few pitches against
      a shoulder: if the drawing wants full thread there, it is cut, or needs an undercut.</li>
      <li><strong>Turn the right diameter.</strong> A cut thread starts from the major diameter. A
      rolled thread starts from the rolling blank diameter, near the pitch diameter, because the dies
      push metal up into the crests; take it from the die maker's chart and hold it close, since the
      blank sets the finished size.</li>
      <li><strong>Single-point: count the passes and time them.</strong> Infeed passes = the thread's
      depth ÷ the infeed per pass, plus the spring passes. The spindle turns at surface speed × 12 ÷
      (π × major diameter) rpm and the tool moves one pitch a revolution, so a pass is (thread length
      + approach) ÷ (rpm × pitch) minutes, plus the retract and return.</li>
      <li><strong>Rolled: time the dies.</strong> The dies turn the stud at die rpm × die diameter ÷
      blank diameter. The roll takes the stud's revolutions to full depth plus the dwell, divided by
      that rpm; add the dies closing and opening and loading and unloading the part.</li>
      <li><strong>Add what wears and what is set once.</strong> The threading insert's edges, or the
      die set's life, as a cost per part. The threading tool's setup on the lathe is short; the
      roller's (dies matched and timed, the rest blade, the infeed, first pieces gauged) is long.</li>
      <li><strong>Quote every quantity both ways.</strong> Setups are paid once per run, so repeat the
      sum at each break and quote the route that is cheaper at that quantity, or send the rolling to
      a thread-rolling vendor as an outside service with its own lot minimum.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName} in ${e.materialName}, with a ${e.threadCallout} thread ${e.threadLengthIn} in long
    on one end, turned from bar and zinc plated by a vendor. <strong>Every number here is made up to
    show the arithmetic</strong>; they are not typical speeds, depths, infeeds, die settings, tool
    lives, prices or rates for any lathe, roller, material or region. Use your own.</p>
    <ul>
      <li><strong>Material:</strong> the bar blank, ${e.blank.diameterIn} in across × ${e.blank.lengthIn}
      in at ${CARBON_STEEL_LB_PER_IN3} lb/cu in, is ${r.blankWeightLb.toFixed(3)} lb, at
      ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)} for the cut-off and bar ends, with
      a ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>${machineName(e.turning.machine)}:</strong> ${rateOf(e.turning.machine)} an hour,
      ${e.turning.setupMinutes} min setup and ${e.turning.cycleMinutesPerPart} min a ${e.partName} to
      turn the shoulder and the threaded end (to ${e.majorDiaIn} in for cutting, to ${ro.blankDiaIn} in
      for rolling: the same minutes either way), chamfer and part off.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>${machineName(e.inspection.machine)}:</strong> ${rateOf(e.inspection.machine)} an
      hour, ${e.inspection.cycleMinutesPerPart} min a ${e.partName} to check the thread with go and no-go
      ring gauges and pack.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and on bought inserts
      and dies, ${pctBps(e.outsideServiceMarkupBps)} on the plating, none on labor (the shop rates are
      taken to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>

    <h3>Single-point on the lathe</h3>
    <ul>
      <li><strong>Passes:</strong> a ${s.depthIn} in thread depth at ${s.infeedPerPassIn} in a pass on
      average is ${st.infeedPasses} infeed passes, plus ${s.springPasses} spring passes:
      ${st.passes} in all.</li>
      <li><strong>Each pass:</strong> ${s.sfm} surface ft/min on a ${e.majorDiaIn} in diameter is
      ${st.rpm.toFixed(1)} rpm; at ${e.threadsPerInch} threads an inch the tool moves
      ${st.pitchIn} in a revolution, ${st.feedInPerMin.toFixed(1)} in/min. ${e.threadLengthIn} in of
      thread plus ${s.approachIn} in of approach is ${st.cutMinutesPerPass.toFixed(4)} min cutting, and
      the retract and return ${s.returnMinutesPerPass} min: ${st.minutesPerPass.toFixed(4)} min a
      pass.</li>
      <li><strong>Each ${e.partName}:</strong> ${st.passes} × ${st.minutesPerPass.toFixed(4)} =
      ${st.minutesExact.toFixed(3)} min, rounded up to ${st.minutes.toFixed(2)} min on the
      ${machineName(s.machine)}, after ${s.setupMinutes} min more setup for the threading tool.</li>
      <li><strong>Insert:</strong> ${usdCents(s.insertCents)} for ${s.edgesPerInsert} edges at
      ${s.studsPerEdge} ${plural(s.studsPerEdge)} an edge is ${usdCents(st.insertPerStudCents)} a
      ${e.partName}, rounded up.</li>
    </ul>
    ${table("The made-up stud with the thread single-pointed. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.singlePoint.breaks)}

    <h3>Rolled on a two-die machine</h3>
    <ul>
      <li><strong>Stud speed:</strong> ${ro.dieDiaIn} in dies at ${ro.dieRpm} rpm turn a
      ${ro.blankDiaIn} in blank at ${ro.dieRpm} × ${ro.dieDiaIn} ÷ ${ro.blankDiaIn} =
      ${rt.studRpm.toFixed(1)} rpm.</li>
      <li><strong>Each ${e.partName}:</strong> ${ro.penetrationRevs} revolutions while the dies close to
      full depth and ${ro.dwellRevs} at depth is ${rt.revs} ÷ ${rt.studRpm.toFixed(1)} =
      ${rt.rollMinutes.toFixed(4)} min rolling; the dies closing and opening, ${ro.infeedRetractMinutes}
      min; loading and unloading, ${ro.handlingMinutes} min: ${rt.minutesExact.toFixed(4)} min, rounded up
      to ${rt.minutes.toFixed(2)} min.</li>
      <li><strong>${machineName(ro.machine)}:</strong> ${rateOf(ro.machine)} an hour, ${ro.setupMinutes}
      min to fit, match and time the dies, set the rest blade and the infeed, and gauge the first
      pieces.</li>
      <li><strong>Dies:</strong> a ${usdCents(ro.dieSetCents)} set that rolls
      ${qty(ro.studsPerDieSet)} ${plural(ro.studsPerDieSet)} is ${usdCents(rt.diePerStudCents)} a
      ${e.partName}, rounded up.</li>
    </ul>
    ${table("The same stud with the thread rolled. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.rolling.breaks)}

    <p>What the tables show:</p>
    <ul>
      <li><strong>Single-point time is the returns, not the cut.</strong> The tool cuts for
      ${st.cutMinutesPerPass.toFixed(4)} min a pass, but the retract and return take
      ${s.returnMinutesPerPass} min every pass: ${returnShare}% of the ${st.minutesExact.toFixed(2)} min.
      Count the passes; a quote that times one pass at the feed misses most of the thread.</li>
      <li><strong>Rolling time is the handling.</strong> The dies form the thread in
      ${rt.rollMinutes.toFixed(4)} min, ${rollShare}% of the stud's ${rt.minutesExact.toFixed(2)} min on the
      roller; the rest is the dies opening and the part going in and out. A ${e.partName} costs
      ${usdCents(Math.round(rollCents))} of roller time against ${usdCents(Math.round(threadCents))} of
      lathe threading, and the lathe is free for turning.</li>
      <li><strong>The setup decides the short run.</strong> Rolling adds ${usdCents(extraSetupCents)} of
      setup over single-pointing. At ${qty(sSmall.quantity)} studs the line is
      ${usdCents(rSmall.totalCents)} rolled against ${usdCents(sSmall.totalCents)} cut.
      At ${qty(from - 1)} studs cutting is still cheaper (${usdCents(sBefore.totalCents)} against
      ${usdCents(rBefore.totalCents)}); from ${qty(from)} studs rolling is
      (${usdCents(rAt.totalCents)} against ${usdCents(sAt.totalCents)}).</li>
      <li><strong>At volume the gap is the run time.</strong> At ${qty(sMid.quantity)} studs rolled is
      ${usdCents(rMid.unitPriceCents)} each against ${usdCents(sMid.unitPriceCents)}; at
      ${qty(sLarge.quantity)}, ${usdCents(rLarge.unitPriceCents)} against
      ${usdCents(sLarge.unitPriceCents)}. Material, turning and the plating are the same either way.</li>
      <li><strong>Minimums still bind the short run.</strong> At ${qty(sSmall.quantity)} studs the
      ${usdCents(e.finishingLotChargeCents)} plating minimum and the
      ${usdCents(e.materialMinimumCents)} material minimum are
      ${Math.round(((sSmall.finishingCents + sSmall.materialCents) / sSmall.costCents) * 100)}% of the
      single-point cost.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Turning a rolled thread to the major diameter.</strong> The dies push metal up, so a
      full-size blank overfills the thread and loads the dies; turn the rolling blank diameter, and
      hold it, because the blank sets the pitch diameter.</li>
      <li><strong>Timing one pass.</strong> A thread is many passes, each with a retract and return,
      plus spring passes; on a short thread the returns are most of the time.</li>
      <li><strong>Quoting rolling on a part it cannot do.</strong> Hardened or brittle material, a
      full thread right up to a shoulder, or a thin wall that collapses under the dies usually mean
      cutting, or a change agreed with the customer.</li>
      <li><strong>Single-pointing a run rolling would win.</strong> In the hundreds the long rolling
      setup pays for itself, and the lathe minutes it frees are worth more than the roller's; check
      both, as above.</li>
      <li><strong>Leaving out the tooling.</strong> Inserts and dies wear out. A die set is expensive
      and lasts a long time, so its share per part is small but not zero; put it on the line.</li>
      <li><strong>Forgetting the gauges.</strong> A class 2A or 3A thread is checked with ring gauges
      or a thread micrometer; the time, and the gauge itself on a new size, belong on the quote.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not work out threading or rolling times or choose between them: you type each
    route's minutes as operations on your lathe and roller, as above, and can quote the part twice to
    compare (it times tapped holes from a CAD model, not external threads). Each quote line carries the
    bar from your rate card priced by the pound with its minimum, the lathe, roller and bench each at
    its own rate, the inserts or dies as a bought item per part with your material markup, and the
    plating as an outside service with its lot minimum. Every quantity break follows, every figure
    showing the rate it came from, and a line missing a time or a material is blocked rather than
    priced as if it were free. Both routes above are priced to the cent the app gives for the same
    inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>The turning before the thread:
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to quote CNC turning</a>; small
    turned parts at volume:
    <a class="link" href="${href(ctx, "/how-to-quote-swiss-machining")}">how to quote Swiss
    machining</a>; the plating and its minimum:
    <a class="link" href="${href(ctx, "/how-to-quote-plating")}">how to quote plating</a>; rolling sent to
    a vendor: <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote
    outside processing</a>; inside threads tapped or milled:
    <a class="link" href="${href(ctx, "/how-to-quote-tapping")}">how to quote tapped holes</a>; where
    the setup is spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the speeds, depths, infeeds, die settings, tool lives, prices,
    times and rates in it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next threaded part this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches gear shops and machine shops that cut gears make ("how to quote gear
 * hobbing", "gear hobbing time calculation", "gear cutting cost", "how much does it cost to make a
 * gear"). Method plus one made-up 1045 spur gear hobbed one blank at a time and five to a stack: the
 * hob's approach from the whole depth and the hob diameter, the travel at the axial feed, the hob rpm
 * from its surface speed and the work rpm from the teeth, a longer setup and load for the stack, a
 * last stack that is not full, the hob's regrinds as a cost per gear, priced in ./gear-hobbing-example
 * to the cent the app's costing engine gives (apps/jobshop-quote/test/unit/site-gear-hobbing-example.test.ts),
 * with the quantity where stacking becomes the cheaper quote. No industry figures are quoted.
 */
export function gearHobbingGuidePage(ctx: RenderContext): Html {
  const e = GEAR_EXAMPLE;
  const r = priceGearHobbingExample(e);
  const s = r.sizes;
  const h = e.hobbing;
  const from = stackingFrom(e);
  const [oSmall, oMid, oLarge] = r.single;
  const [sSmall, sMid, sLarge] = r.stacked;
  if (!oSmall || !oMid || !oLarge || !sSmall || !sMid || !sLarge || from === null || from < 2)
    throw new Error("the gear hobbing guide example quotes three quantities both ways");
  const oBefore = gearQuoteRoute(e, from - 1, false).break;
  const sBefore = gearQuoteRoute(e, from - 1, true).break;
  const oAt = gearQuoteRoute(e, from, false).break;
  const sAt = gearQuoteRoute(e, from, true).break;
  const odd = gearQuoteRoute(e, h.stackSize + 1, true);
  const full = gearQuoteRoute(e, h.stackSize, true);
  const oneCycle = r.single[0]?.plan.cycles[0];
  const stackCycle = sMid.plan.cycles[0];
  if (!oneCycle || !stackCycle) throw new Error("the gear hobbing guide times a cycle both ways");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const hobRateCents = e.machines[h.machine]?.hourlyRateCents ?? 0;
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const qty = (q: number) => q.toLocaleString("en-US");
  const approachShare = Math.round((s.approachIn / oneCycle.travelIn) * 100);
  const savedMinutes = oLarge.plan.hobMinutesPerGear - sLarge.plan.hobMinutesPerGear;
  const savedCents = Math.round((savedMinutes / 60) * hobRateCents);
  const lines: [string, (b: GearBreak) => string][] = [
    ["Material (bar)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Black oxide (outside)", (b) => usdCents(b.finishingCents)],
    ["Hob regrinds", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (caption: string, quotes: readonly GearQuote[]) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${quotes.map((q) => html`<th scope="col">${qty(q.break.quantity)} ${plural(q.break.quantity)}</th>`)}</tr></thead>
        <tbody>
          <tr><th scope="row">Hob minutes a gear</th>${quotes.map((q) => html`<td>${q.plan.hobMinutesPerGear.toFixed(2)}</td>`)}</tr>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${quotes.map((q) => html`<td>${cell(q.break)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote gear hobbing</h1>
    <p class="lead">A hobbing quote is a length of travel at a feed: the hob runs in until it cuts full
    depth, along the face, and out past it, once for each cycle. On a narrow gear the run-in can be
    nearly as long as the face, which is why stacking blanks on the arbor matters. Here is the method,
    one worked spur gear quoted one blank at a time and ${h.stackSize} to a stack at
    ${qty(oSmall.break.quantity)}, ${qty(oMid.break.quantity)} and ${qty(oLarge.break.quantity)}
    ${plural(oLarge.break.quantity)}, the quantity where stacking starts to pay, and the mistakes that
    lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the gear data off the drawing.</strong> The number of teeth, the diametral pitch
      (or module), the pressure angle, the face width, the quality class and how the size is checked
      (measurement over pins or wires, or a span). The pitch gives the sizes: pitch diameter = teeth ÷
      pitch, outside diameter = (teeth + 2) ÷ pitch, and a full-depth tooth is 2.25 ÷ pitch deep.</li>
      <li><strong>Work out the hob's approach.</strong> A hob of diameter D reaches full depth h only
      after it has travelled √(h × (D − h)) along the axis. That run-in, plus an overtravel past the
      far face, is travel the hob makes on every cycle however wide the face is.</li>
      <li><strong>Time a cycle.</strong> The hob turns at surface speed × 12 ÷ (π × hob diameter) rpm.
      The work turns once for every teeth ÷ starts turns of the hob, and the hob moves the axial feed
      along the face for each turn of the work, so a cycle takes (face + approach + overtravel) ×
      teeth ÷ (hob rpm × starts × feed) minutes. Two cuts (rough and finish) are two cycles.</li>
      <li><strong>Decide how many blanks go on the arbor.</strong> Stacked blanks share one approach and
      one overtravel; the stack takes a longer arbor and spacers to set up and longer to load. A last
      stack that is not full still pays the whole approach.</li>
      <li><strong>Add the work around the hobber.</strong> The blank turned and bored on the lathe, the
      keyway broached, the teeth deburred and measured over pins, any heat treat or finish with its
      lot minimum, and the hob itself: a regrind every so many gears is a cost on each one.</li>
      <li><strong>Quote every quantity both ways.</strong> The setups are paid once per run and the
      finisher's minimum covers a lot, so repeat the sum at each break, and quote the cheaper way of
      running it.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A spur gear in ${e.materialName}: ${e.teeth} teeth, ${e.diametralPitch} diametral pitch,
    ${e.pressureAngleDeg}° pressure angle, ${e.faceWidthIn} in face, a ${e.boreIn.toFixed(3)} in bore
    with a keyway, black oxided by a vendor. <strong>Every number here is made up to show the
    arithmetic</strong>; they are not typical speeds, feeds, hob sizes, prices or rates for any
    hobber, hob, material or region. Use your own.</p>
    <ul>
      <li><strong>Sizes:</strong> pitch diameter ${e.teeth} ÷ ${e.diametralPitch} =
      ${s.pitchDiaIn.toFixed(3)} in, outside diameter ${e.teeth + 2} ÷ ${e.diametralPitch} =
      ${s.outsideDiaIn.toFixed(3)} in, whole depth 2.25 ÷ ${e.diametralPitch} = ${s.wholeDepthIn.toFixed(4)}
      in.</li>
      <li><strong>Material:</strong> the bar blank, ${e.blank.diameterIn} in across × ${e.blank.lengthIn}
      in at ${CARBON_STEEL_LB_PER_IN3} lb/cu in, is ${r.blankWeightLb.toFixed(3)} lb, at
      ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)} for the cut-off and bar ends, with
      a ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>${machineName(e.turning.machine)}:</strong> ${rateOf(e.turning.machine)} an hour,
      ${e.turning.setupMinutes} min setup and ${e.turning.cycleMinutesPerPart} min a blank to face, turn
      the outside diameter, bore, chamfer and part off.</li>
      <li><strong>${machineName(e.keyway.machine)}:</strong> ${rateOf(e.keyway.machine)} an hour,
      ${e.keyway.setupMinutes} min setup and ${e.keyway.cycleMinutesPerPart} min a gear for the
      keyway. <strong>${machineName(e.deburr.machine)}:</strong> ${rateOf(e.deburr.machine)} an hour,
      ${e.deburr.cycleMinutesPerPart} min a gear to deburr the teeth, measure over pins and pack.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a gear, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>The hob:</strong> ${h.hobDiaIn} in across, ${h.hobStarts === 1 ? "single start" : `${h.hobStarts} starts`};
      a ${usdCents(e.regrindCents)} regrind every ${qty(e.gearsPerRegrind)} gears is
      ${usdCents(r.regrindPerGearCents)} a gear, a bought cost on the quote.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and the regrinds,
      ${pctBps(e.outsideServiceMarkupBps)} on the black oxide, none on labor (the shop rates are taken to
      hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>

    <h3>Timing the hob</h3>
    <ul>
      <li><strong>Speeds:</strong> ${h.hobSfm} surface ft/min on a ${h.hobDiaIn} in hob is
      ${s.hobRpm.toFixed(1)} rpm; with ${e.teeth} teeth the gear turns ${s.workRpm.toFixed(3)} rpm, and at
      ${h.feedPerWorkRevIn} in a turn of the gear the hob moves ${s.axialInPerMin.toFixed(4)} in a minute
      along the face, in one full-depth cut.</li>
      <li><strong>Approach:</strong> √(${s.wholeDepthIn.toFixed(4)} × (${h.hobDiaIn} −
      ${s.wholeDepthIn.toFixed(4)})) = ${s.approachIn.toFixed(3)} in, plus ${h.overtravelIn} in of
      overtravel.</li>
      <li><strong>One blank at a time:</strong> ${e.faceWidthIn} + ${s.approachIn.toFixed(3)} +
      ${h.overtravelIn} = ${oneCycle.travelIn.toFixed(3)} in of travel, ${oneCycle.hobMinutes.toFixed(3)}
      min a gear, typed as ${oSmall.plan.hobMinutesPerGear.toFixed(2)}. The approach is
      ${approachShare}% of the travel. ${h.singleSetupMinutes} min to set up and ${h.singleLoadMinutes} min a
      gear to load, clamp and unload.</li>
      <li><strong>${h.stackSize} to a stack:</strong> ${h.stackSize} × ${e.faceWidthIn} +
      ${s.approachIn.toFixed(3)} + ${h.overtravelIn} = ${stackCycle.travelIn.toFixed(3)} in,
      ${stackCycle.hobMinutes.toFixed(3)} min a stack, ${sMid.plan.hobMinutesPerGear.toFixed(2)} min a
      gear. ${h.stackSetupMinutes} min to set up with the stack arbor and spacers, ${h.stackLoadMinutes} min
      to load and unload a stack (${sMid.plan.loadMinutesPerGear.toFixed(2)} min a gear).</li>
      <li><strong>A stack that is not full:</strong> ${qty(h.stackSize + 1)} gears are one full stack
      and one gear on its own, which pays the whole approach alone: ${odd.plan.hobMinutesPerGear.toFixed(2)}
      min a gear against ${full.plan.hobMinutesPerGear.toFixed(2)} for ${qty(h.stackSize)}.</li>
    </ul>
    ${table("The made-up gear hobbed one blank at a time. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.single)}
    ${table(`The same gear hobbed ${h.stackSize} to a stack. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.`, r.stacked)}

    <p>What the tables show:</p>
    <ul>
      <li><strong>The hob is the job.</strong> At ${qty(oLarge.break.quantity)} gears one at a time the
      run time is ${usdCents(oLarge.break.runCents)} of a ${usdCents(oLarge.break.costCents)} cost, and
      most of it is the hobber.</li>
      <li><strong>Stacking saves the approach, not the cutting.</strong> Each gear still needs its own
      ${e.faceWidthIn} in of face; what the stack shares is the ${s.approachIn.toFixed(3)} in run-in and
      the overtravel. That is ${savedMinutes.toFixed(2)} min of hobber a gear, about
      ${usdCents(savedCents)} at ${usdCents(hobRateCents)} an hour.</li>
      <li><strong>Stacking pays from ${qty(from)} gears.</strong> At ${qty(from - 1)} the longer stack
      setup still costs more (${usdCents(sBefore.totalCents)} stacked against
      ${usdCents(oBefore.totalCents)} one at a time); from ${qty(from)} gears stacked is cheaper
      (${usdCents(sAt.totalCents)} against ${usdCents(oAt.totalCents)}).</li>
      <li><strong>At volume the gap is the run time.</strong> At ${qty(oMid.break.quantity)} gears
      stacked is ${usdCents(sMid.break.unitPriceCents)} each against
      ${usdCents(oMid.break.unitPriceCents)}; at ${qty(oLarge.break.quantity)},
      ${usdCents(sLarge.break.unitPriceCents)} against ${usdCents(oLarge.break.unitPriceCents)}. Material,
      the finish and the regrinds are the same either way.</li>
      <li><strong>Minimums bind the short run.</strong> At ${qty(oSmall.break.quantity)} gears the
      ${usdCents(e.materialMinimumCents)} material minimum and the ${usdCents(e.finishingLotChargeCents)}
      black oxide minimum are
      ${Math.round(((oSmall.break.materialCents + oSmall.break.finishingCents) / oSmall.break.costCents) * 100)}%
      of the one-at-a-time cost.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Timing the face and forgetting the approach.</strong> On a narrow gear the hob's
      run-in is a large part of every cycle; leave it out and the hob time comes up short.</li>
      <li><strong>Hob speed read as work speed.</strong> The gear turns once for every teeth ÷ starts
      turns of the hob, and the feed is per turn of the gear. Multiply the feed by the hob rpm and the
      time comes out ${e.teeth} times too short.</li>
      <li><strong>Quoting a stack price on a quantity that does not fill the stacks.</strong> A last
      short stack pays the whole approach; price the quantity you will actually run.</li>
      <li><strong>Leaving out the hob.</strong> Regrinds, and the hob itself on a pitch or pressure angle
      you do not stock, are costs on this job. A special hob is tooling to quote on its own line.</li>
      <li><strong>Pricing every gear at one feed.</strong> Two cuts for a better quality class, harder
      material, a helix angle or a wider face all change the cycle; time them from your own jobs.</li>
      <li><strong>Missing the operations around the teeth.</strong> The bore and its tolerance, the
      keyway, deburring, measurement over pins and the heat treat are each their own line.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not work out hobbing times, approaches or stacks: you type the minutes a gear
    as operations on your hobber, as above, and can quote the gear twice to compare. What it does:
    each quote line carries the bar from your rate card priced by the pound with its minimum, the
    lathe, hobber, broach and bench each at its own rate, the black oxide as an outside service with
    its lot minimum, and the regrinds as a bought cost a gear. Every quantity break follows, every
    figure showing the rate it came from, and a line missing a time or a material is blocked rather
    than priced as if it were free. Both routes above are priced to the cent the app gives for the
    same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>The blank before the hob:
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to quote CNC turning</a>; a
    hardened gear and its minimum:
    <a class="link" href="${href(ctx, "/how-to-quote-heat-treating")}">how to quote heat treating</a>;
    a special hob:
    <a class="link" href="${href(ctx, "/how-to-quote-tooling-and-nre")}">how to quote tooling and
    NRE</a>; where the setup is spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the speeds, feeds, hob sizes, prices, times and rates in it
    are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next gear job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches machine shops make about keyways ("how to quote broaching", "keyway
 * broaching cost", "push broach vs single point broaching", "how long does it take to broach a
 * keyway"). Method plus one made-up 1018 hub whose keyway is cut two ways: push broached on the arbor
 * press with a broach bought for the job (passes from the depth a pass, a load, a setup, the broach as
 * a cost on the order) and single-point broached on the CNC lathe (strokes from the depth a stroke and
 * spring strokes, each stroke's travel at a cut and a return feed plus a reversal, the insert's wear a
 * hub), priced in ./broaching-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-broaching-example.test.ts), with the quantity where buying the
 * broach becomes the cheaper quote. No industry figures are quoted.
 */
export function broachingGuidePage(ctx: RenderContext): Html {
  const e = BROACH_EXAMPLE;
  const r = priceBroachingExample(e);
  const p = e.push;
  const s = e.singlePoint;
  const from = broachPaysFrom(e);
  const [pSmall, pMid, pLarge] = r.pushed;
  const [lSmall, lMid, lLarge] = r.lathe;
  if (!pSmall || !pMid || !pLarge || !lSmall || !lMid || !lLarge || from === null || from < 2)
    throw new Error("the broaching guide example quotes three quantities both ways");
  const pBefore = broachQuoteRoute(e, from - 1, true).break;
  const lBefore = broachQuoteRoute(e, from - 1, false).break;
  const pAt = broachQuoteRoute(e, from, true).break;
  const lAt = broachQuoteRoute(e, from, false).break;
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const qty = (q: number) => q.toLocaleString("en-US");
  const latheRate = e.machines[s.machine]?.hourlyRateCents ?? 0;
  const pressRate = e.machines[p.machine]?.hourlyRateCents ?? 0;
  const latheKeywayCents = (r.singlePoint.minutesPerHub / 60) * latheRate;
  const pressKeywayCents = (r.push.minutesPerHub / 60) * pressRate;
  const broachWithMarkup = Math.round(p.broachCents * (1 + e.materialMarkupBps / 10_000));
  const lines: [string, (b: BroachBreak) => string][] = [
    ["Material (bar)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Bought (broach or insert wear)", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (
    caption: string,
    quotes: readonly BroachQuote[],
    minutes: number,
  ) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${quotes.map((q) => html`<th scope="col">${qty(q.break.quantity)} ${plural(q.break.quantity)}</th>`)}</tr></thead>
        <tbody>
          <tr><th scope="row">Keyway minutes a hub</th>${quotes.map(() => html`<td>${minutes.toFixed(2)}</td>`)}</tr>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${quotes.map((q) => html`<td>${cell(q.break)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote broaching</h1>
    <p class="lead">A keyway is a small feature with a big choice behind it: push it through with a
    broach on the arbor press in a couple of passes, or stroke it out with a single-point tool on the
    lathe that already made the part, a few thousandths at a time. The press is fast and cheap per
    hour but needs the broach; the lathe needs nothing new but spends its own rate on every stroke.
    Here is the method, one worked hub quoted both ways at ${qty(pSmall.break.quantity)},
    ${qty(pMid.break.quantity)} and ${qty(pLarge.break.quantity)} ${plural(pLarge.break.quantity)}, the
    quantity where buying the broach starts to pay, and the mistakes that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the keyway off the drawing.</strong> Its width, its depth (and whether it is
      given from the bore or as a dimension across the bore and keyway), the hub length it runs
      through, the material and hardness, and how it is checked: a gauge key, a pin or a measurement
      across.</li>
      <li><strong>Decide what tool you have.</strong> A push broach of the right width and a bushing
      for the bore, already on the shelf, cost this job nothing but wear. One bought for this job is a
      cost on the order, or tooling on its own line. Single-point broaching on a lathe or mill with a
      locked spindle needs only a holder and an insert.</li>
      <li><strong>Time the push broach.</strong> Passes = keyway depth ÷ the depth a pass cuts (the
      broach's rise, with one more shim behind it each pass), rounded up. Each pass is handling: seat
      the hub on the bushing, oil, push the broach through, catch it, add the shim. Add a load per
      hub.</li>
      <li><strong>Time the single-point route.</strong> Strokes = keyway depth ÷ the depth a stroke,
      rounded up, plus spring strokes at full depth. Each stroke travels the hub length plus a
      clearance in front and an overtravel past the far face, cutting at the cut feed, back at the
      return feed, plus a reversal at each end. Strokes × stroke time is the keyway, at the lathe's
      rate.</li>
      <li><strong>Add the rest of the part.</strong> The turning and boring both routes share, the
      deburring and gauging, the material with its minimum, the insert's wear a hub on the lathe, and
      the broach on the press route.</li>
      <li><strong>Quote every quantity both ways.</strong> The bought broach is paid once whatever
      the quantity, and the lathe's strokes are paid on every hub, so the cheaper route changes with
      the quantity. Repeat the sum at each break and quote the cheaper way of running it.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A hub in ${e.materialName}: ${e.blank.diameterIn} in across, ${e.hubLengthIn} in long, a
    ${e.boreIn.toFixed(3)} in bore with a ${e.keywayWidthIn} in keyway ${e.keywayDepthIn} in deep
    through it. <strong>Every number here is made up to show the arithmetic</strong>; they are not
    typical depths, feeds, times, broach prices or rates for any press, lathe, tool, material or region,
    and the keyway is not taken from a keyway standard. Use your own drawing and your own times.</p>
    <ul>
      <li><strong>Material:</strong> the bar blank, ${e.blank.diameterIn} in across × ${e.blank.lengthIn}
      in at ${e.densityLbPerIn3} lb/cu in, is ${r.blankWeightLb.toFixed(3)} lb, at
      ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)} for the cut-off and bar ends, with
      a ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>${machineName(e.turning.machine)}:</strong> ${rateOf(e.turning.machine)} an hour,
      ${e.turning.setupMinutes} min setup and ${e.turning.cycleMinutesPerPart} min a hub to face, turn,
      drill and bore, chamfer and part off. Both routes.</li>
      <li><strong>${machineName(e.deburr.machine)}:</strong> ${rateOf(e.deburr.machine)} an hour,
      ${e.deburr.cycleMinutesPerPart} min a hub to deburr the keyway, check it with a gauge key and pack.
      Both routes.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and on what is bought
      (the broach, the inserts), none on labor (the shop rates are taken to hold the margin already); a
      ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>

    <h3>Route 1: push broach on the arbor press</h3>
    <ul>
      <li><strong>Passes:</strong> ${e.keywayDepthIn} ÷ ${p.depthPerPassIn} in a pass =
      ${r.push.passes} passes, the second with a shim behind the broach.</li>
      <li><strong>Time:</strong> ${p.loadMinutes} min to load and unload plus ${r.push.passes} ×
      ${p.minutesPerPass} min a pass = ${r.push.minutesPerHub.toFixed(2)} min a hub on the
      ${machineName(p.machine).toLowerCase()} at ${rateOf(p.machine)} an hour, about
      ${usdCents(Math.round(pressKeywayCents))} a hub. ${p.setupMinutes} min to set up.</li>
      <li><strong>The broach:</strong> the shop has no ${e.keywayWidthIn} in broach and bushing for this
      bore, so it buys one for ${usdCents(p.broachCents)}, a cost on this order:
      ${usdCents(broachWithMarkup)} with the markup on purchases.</li>
    </ul>

    <h3>Route 2: single-point broach on the lathe</h3>
    <ul>
      <li><strong>Strokes:</strong> ${e.keywayDepthIn} ÷ ${s.depthPerStrokeIn} in a stroke =
      ${r.singlePoint.feedStrokes} strokes, plus ${s.springStrokes} spring strokes = ${r.singlePoint.strokes} strokes.</li>
      <li><strong>A stroke:</strong> ${s.clearanceIn} + ${e.hubLengthIn} + ${s.overtravelIn} =
      ${r.singlePoint.strokeLengthIn.toFixed(2)} in, cut at ${s.cutInPerMin} in/min and back at
      ${s.returnInPerMin} in/min, plus ${s.reversalMinutes} min to lift, step in and reverse:
      ${r.singlePoint.strokeMinutes.toFixed(4)} min a stroke.</li>
      <li><strong>Time:</strong> ${r.singlePoint.strokes} × ${r.singlePoint.strokeMinutes.toFixed(4)} =
      ${r.singlePoint.minutesExact.toFixed(3)} min, typed as ${r.singlePoint.minutesPerHub.toFixed(2)} min
      a hub at ${rateOf(s.machine)} an hour, about ${usdCents(Math.round(latheKeywayCents))} a hub.
      ${s.setupMinutes} min to load the tool, touch it off and prove a first keyway.</li>
      <li><strong>The insert:</strong> a ${usdCents(s.insertCents)} edge lasting ${qty(s.keywaysPerInsert)}
      keyways is ${usdCents(r.insertPerHubCents)} a hub.</li>
    </ul>
    ${table("The made-up hub with its keyway push broached, the broach bought for the job. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.pushed, r.push.minutesPerHub)}
    ${table("The same hub with its keyway single-point broached on the lathe. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.lathe, r.singlePoint.minutesPerHub)}

    <p>What the tables show:</p>
    <ul>
      <li><strong>The broach is the short run's price.</strong> At ${qty(pSmall.break.quantity)} hubs
      the bought broach is ${usdCents(pSmall.break.extrasCents)} of a ${usdCents(pSmall.break.costCents)}
      cost on the press route, and the hub is ${usdCents(pSmall.break.unitPriceCents)} each against
      ${usdCents(lSmall.break.unitPriceCents)} on the lathe.</li>
      <li><strong>The lathe pays its rate on every stroke.</strong> The keyway is
      ${r.singlePoint.minutesPerHub.toFixed(2)} min of lathe against ${r.push.minutesPerHub.toFixed(2)} min of
      press, about ${usdCents(Math.round(latheKeywayCents - pressKeywayCents))} more a hub, so the broach
      earns itself back as the quantity grows.</li>
      <li><strong>Buying the broach pays from ${qty(from)} hubs.</strong> At ${qty(from - 1)} the
      lathe is still cheaper (${usdCents(lBefore.totalCents)} against ${usdCents(pBefore.totalCents)}
      pushed); from ${qty(from)} hubs push broaching is cheaper (${usdCents(pAt.totalCents)} against
      ${usdCents(lAt.totalCents)}).</li>
      <li><strong>Either way, quote the right one.</strong> At ${qty(pMid.break.quantity)} hubs the
      lathe is ${usdCents(lMid.break.unitPriceCents)} each against ${usdCents(pMid.break.unitPriceCents)};
      at ${qty(pLarge.break.quantity)}, the press is ${usdCents(pLarge.break.unitPriceCents)} against
      ${usdCents(lLarge.break.unitPriceCents)}. A broach already on the shelf moves the crossover
      down to the first few hubs.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Timing the cut and not the strokes.</strong> On a lathe the keyway is dozens of
      strokes, each with a return and a reversal; time one stroke from a real job and multiply.</li>
      <li><strong>Leaving out the spring strokes and the deburr.</strong> Strokes at full depth to clean
      up, and a burr on both ends of the keyway, are on every hub.</li>
      <li><strong>Pricing a broach you do not own as free.</strong> A width or bushing you do not stock
      is a cost on this job, or tooling on its own line. Spread it over the customer's forecast only
      if the forecast is real.</li>
      <li><strong>Forgetting the depth reference.</strong> A keyway given across the bore and keyway is
      deeper from the bore than it looks if you read it as from the surface; read the drawing twice.</li>
      <li><strong>One quote for every material.</strong> Harder material, a blind keyway or a long hub
      change the depth a pass or a stroke and the number of them; time them from your own jobs.</li>
      <li><strong>Quoting only one route.</strong> Below the crossover the lathe is cheaper; above it
      the press is. Quote the route you will run at that quantity.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not work out broaching passes, strokes or crossovers: you type the minutes a
    hub as an operation on your press or lathe, as above, and can quote the hub twice to compare. What
    it does: each quote line carries the bar from your rate card priced by the pound with its minimum,
    the lathe, press and bench each at its own rate, the broach as a bought cost per lot and the insert
    wear as a bought cost a part. Every quantity break follows, every figure showing the rate it came
    from, and a line missing a time or a material is blocked rather than priced as if it were free.
    Both routes above are priced to the cent the app gives for the same inputs, checked by a test in
    its code. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is
    built</a>.</p>
    <p>The hub before the keyway:
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to quote CNC turning</a>; a
    gear with a broached keyway:
    <a class="link" href="${href(ctx, "/how-to-quote-gear-hobbing")}">how to quote gear hobbing</a>; a
    broach bought for one job:
    <a class="link" href="${href(ctx, "/how-to-quote-tooling-and-nre")}">how to quote tooling and
    NRE</a>; where the setup is spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the depths, feeds, times, prices and rates in it are made up.
    Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next keyway job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches machine shops make about honed bores ("how to quote honing", "honing
 * cost per part", "how much stock to leave for honing", "how long does it take to hone a bore").
 * Method plus one made-up 1045 sleeve whose bore is honed to size, the bore left for the hone two
 * ways: bored with a generous stock for the hone, or finish-bored on the lathe first so the hone
 * takes only a little (hone minutes from the stock on diameter at a removal rate plus a load and
 * gauge and a spark-out, stone wear from the stock a set removes, the finish-bore pass from its length
 * and feed), priced in ./honing-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-honing-example.test.ts), with the quantity where the finish-bore
 * pass pays. No industry figures are quoted.
 */
export function honingGuidePage(ctx: RenderContext): Html {
  const e = HONE_EXAMPLE;
  const r = priceHoningExample(e);
  const h = e.hone;
  const f = e.finishBore;
  const from = finishBorePaysFrom(e);
  const [bSmall, bMid, bLarge] = r.bored;
  const [fSmall, fMid, fLarge] = r.finishBored;
  if (!bSmall || !bMid || !bLarge || !fSmall || !fMid || !fLarge || from === null || from < 2)
    throw new Error("the honing guide example quotes three quantities both ways");
  const bBefore = honeQuoteRoute(e, from - 1, false).break;
  const fBefore = honeQuoteRoute(e, from - 1, true).break;
  const bAt = honeQuoteRoute(e, from, false).break;
  const fAt = honeQuoteRoute(e, from, true).break;
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const qty = (q: number) => q.toLocaleString("en-US");
  const honeRate = e.machines[h.machine]?.hourlyRateCents ?? 0;
  const latheRate = e.machines[f.machine]?.hourlyRateCents ?? 0;
  const honeCents = (minutes: number) => (minutes / 60) * honeRate;
  const finishBoreCents = (r.finishBore.minutesPerPart / 60) * latheRate;
  const boredEach = honeCents(r.honeBored.minutesPerPart) + r.honeBored.stonePerPartCents;
  const finishedEach =
    finishBoreCents +
    honeCents(r.honeFinishBored.minutesPerPart) +
    r.honeFinishBored.stonePerPartCents;
  const extraSetupCents = (f.setupMinutes / 60) * latheRate;
  const lines: [string, (b: HoneBreak) => string][] = [
    ["Material (bar)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Bought (stone wear)", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (
    caption: string,
    quotes: readonly HoneQuote[],
    honeMinutes: number,
  ) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${quotes.map((q) => html`<th scope="col">${qty(q.break.quantity)} ${plural(q.break.quantity)}</th>`)}</tr></thead>
        <tbody>
          <tr><th scope="row">Hone minutes a sleeve</th>${quotes.map(() => html`<td>${honeMinutes.toFixed(2)}</td>`)}</tr>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${quotes.map((q) => html`<td>${cell(q.break)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote honing</h1>
    <p class="lead">A honed bore is priced by how much the hone has to take off. Leave it a lot and
    every part spends minutes on the hone and wears the stones; finish-bore closer on the lathe and the
    hone only cleans up, but the lathe pays for the extra pass and its setup. Here is the method, one
    worked sleeve quoted both ways at ${qty(bSmall.break.quantity)}, ${qty(bMid.break.quantity)} and
    ${qty(bLarge.break.quantity)} ${plural(bLarge.break.quantity)}, the quantity where the finish-bore
    pass starts to pay, and the mistakes that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the bore off the drawing.</strong> Its size and tolerance, its length, whether
      it is through or blind, the finish (Ra, and any crosshatch angle or plateau callout), the
      roundness, straightness and taper callouts, the material and hardness, and how it is checked:
      an air gauge, a bore gauge, a profilometer.</li>
      <li><strong>Decide the stock you leave for the hone.</strong> Enough to clean up everything the
      boring leaves behind: its taper, out-of-round, bellmouth at the ends and the feed marks, with
      some to spare. More stock is safer for the bore and dearer on the hone.</li>
      <li><strong>Time the hone.</strong> Minutes = load, unload and gauge + stock on diameter ÷ the
      diameter your hone takes off a minute in this material with these stones + a spark-out at the end
      for the finish. Take the removal rate from your own jobs, not a catalogue.</li>
      <li><strong>Count the stones.</strong> A set of stones removes so much stock, summed over every
      bore, before it is used up. Stone wear a part = the set's price × the stock this part removes ÷
      the stock a set removes. It goes on the quote as a bought cost a part.</li>
      <li><strong>Add the rest of the part.</strong> The turning and boring the routes share, a finish
      boring pass and its setup if you leave the hone less, the wash after the honing oil, the material
      with its minimum.</li>
      <li><strong>Quote every quantity both ways.</strong> The finish-bore setup is paid once a lot,
      and the hone minutes it saves are saved on every part, so the cheaper route changes with the
      quantity. Repeat the sum at each break and quote the cheaper way of running it.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A sleeve in ${e.materialName}: ${e.blank.diameterIn} in across, ${e.boreLengthIn} in long, a
    ${e.boreIn.toFixed(4)} in through bore honed to size within ${e.boreToleranceIn} in.
    <strong>Every number here is made up to show the arithmetic</strong>; they are not typical stocks,
    removal rates, feeds, times, stone prices or rates for any hone, lathe, stone, material or region.
    Use your own drawing and your own times.</p>
    <ul>
      <li><strong>Material:</strong> the bar blank, ${e.blank.diameterIn} in across × ${e.blank.lengthIn}
      in at ${e.densityLbPerIn3} lb/cu in, is ${r.blankWeightLb.toFixed(3)} lb, at
      ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)} for the cut-off and bar ends, with
      a ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>${machineName(e.turning.machine)}:</strong> ${rateOf(e.turning.machine)} an hour,
      ${e.turning.setupMinutes} min setup and ${e.turning.cycleMinutesPerPart} min a sleeve to face,
      turn, drill, rough and semi-finish bore, chamfer and part off. Both routes.</li>
      <li><strong>${machineName(h.machine)}:</strong> ${rateOf(h.machine)} an hour, ${h.setupMinutes} min
      setup to set the mandrel and stones, the stroke and the size, and hone and gauge a first bore;
      ${h.loadGaugeMinutes} min a sleeve to load, unload and air gauge; it takes ${h.removalInPerMin} in
      off the diameter a minute and spends ${h.sparkOutMinutes} min sparking out. A set of stones costs
      ${usdCents(h.stoneSetCents)} and removes ${h.stockPerStoneSetIn} in of stock in all. Both
      routes.</li>
      <li><strong>${machineName(e.wash.machine)}:</strong> ${rateOf(e.wash.machine)} an hour,
      ${e.wash.cycleMinutesPerPart} min a sleeve to wash out the honing oil, deburr the bore edges and
      pack. Both routes.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and on what is bought (the
      stones), none on labor (the shop rates are taken to hold the margin already); a
      ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>

    <h3>Route 1: bore, then hone off ${e.boredStockIn} in</h3>
    <ul>
      <li><strong>Hone time:</strong> ${h.loadGaugeMinutes} + ${e.boredStockIn} ÷ ${h.removalInPerMin} +
      ${h.sparkOutMinutes} = ${r.honeBored.minutesPerPart.toFixed(2)} min a sleeve at
      ${rateOf(h.machine)} an hour, about ${usdCents(Math.round(honeCents(r.honeBored.minutesPerPart)))}
      a sleeve.</li>
      <li><strong>Stones:</strong> ${usdCents(h.stoneSetCents)} × ${e.boredStockIn} ÷
      ${h.stockPerStoneSetIn} = ${usdCents(r.honeBored.stonePerPartCents)} a sleeve.</li>
    </ul>

    <h3>Route 2: finish-bore, then hone off ${e.finishBoredStockIn} in</h3>
    <ul>
      <li><strong>Finish-bore pass:</strong> (${f.clearanceIn} + ${e.boreLengthIn}) in ÷ ${f.feedInPerMin}
      in/min + ${f.retractMinutes} min to back out = ${r.finishBore.minutesExact.toFixed(3)} min, typed
      as ${r.finishBore.minutesPerPart.toFixed(2)} min a sleeve on the lathe at
      ${rateOf(f.machine)} an hour, about ${usdCents(Math.round(finishBoreCents))} a sleeve, plus
      ${f.setupMinutes} min to load the finish bar, set its size and prove a first bore.</li>
      <li><strong>Hone time:</strong> ${h.loadGaugeMinutes} + ${e.finishBoredStockIn} ÷
      ${h.removalInPerMin} + ${h.sparkOutMinutes} = ${r.honeFinishBored.minutesPerPart.toFixed(2)} min
      a sleeve, about ${usdCents(Math.round(honeCents(r.honeFinishBored.minutesPerPart)))}.</li>
      <li><strong>Stones:</strong> ${usdCents(h.stoneSetCents)} × ${e.finishBoredStockIn} ÷
      ${h.stockPerStoneSetIn} = ${usdCents(r.honeFinishBored.stonePerPartCents)} a sleeve.</li>
    </ul>
    ${table("The made-up sleeve bored and honed from the bored stock. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.bored, r.honeBored.minutesPerPart)}
    ${table("The same sleeve finish-bored on the lathe, then honed from the finish-bored stock. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.finishBored, r.honeFinishBored.minutesPerPart)}

    <p>What the tables show:</p>
    <ul>
      <li><strong>The stock is the hone's price.</strong> Route 1 spends about
      ${usdCents(Math.round(boredEach))} a sleeve on hone time and stones; route 2 spends about
      ${usdCents(Math.round(finishedEach))} on the finish-bore pass, hone time and stones together,
      about ${usdCents(Math.round(boredEach - finishedEach))} less a sleeve before markup.</li>
      <li><strong>The pass has a setup.</strong> The ${f.setupMinutes} min to prove the finish bar is
      about ${usdCents(Math.round(extraSetupCents))} a lot, so at ${qty(bSmall.break.quantity)} sleeves
      route 1 is still cheaper: ${usdCents(bSmall.break.unitPriceCents)} each against
      ${usdCents(fSmall.break.unitPriceCents)}.</li>
      <li><strong>Finish boring pays from ${qty(from)} sleeves.</strong> At ${qty(from - 1)} the bored
      route is still cheaper (${usdCents(bBefore.totalCents)} against ${usdCents(fBefore.totalCents)}
      finish-bored); from ${qty(from)} sleeves the finish-bored route is cheaper
      (${usdCents(fAt.totalCents)} against ${usdCents(bAt.totalCents)}).</li>
      <li><strong>Quote the route you will run.</strong> At ${qty(bMid.break.quantity)} sleeves the
      finish-bored route is ${usdCents(fMid.break.unitPriceCents)} each against
      ${usdCents(bMid.break.unitPriceCents)}; at ${qty(bLarge.break.quantity)},
      ${usdCents(fLarge.break.unitPriceCents)} against ${usdCents(bLarge.break.unitPriceCents)}. A
      lathe dearer than this one, or a hone that removes faster, moves the crossover up or makes it
      vanish: run your own numbers.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Leaving too little stock to save hone time.</strong> If the bore's taper, out-of-round
      or feed marks are deeper than the stock, the hone reaches size before they clean up, and the part
      is scrap. The saving in route 2 is only real if your finish boring holds the bore that well.</li>
      <li><strong>Timing the hone from the stock alone.</strong> Load, gauge and the spark-out are on
      every part, and on a short stock they are most of the time.</li>
      <li><strong>Pricing the stones as free.</strong> Stones wear in proportion to the stock they take
      off; a part that takes four times the stock uses four times the stone.</li>
      <li><strong>Forgetting the wash.</strong> Honing oil and swarf have to come out of the bore before
      the part is measured or packed, on every part.</li>
      <li><strong>One removal rate for every job.</strong> Hardened steel, cast iron, bronze, a blind
      bore or a fine finish change the rate and the stone; time them from your own jobs.</li>
      <li><strong>Quoting only one route.</strong> Below the crossover the bored route is cheaper; above
      it the finish-bored one is. Quote the route you will run at that quantity.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not work out stock, hone times, stone wear or crossovers: you type the minutes
    a sleeve as an operation on your hone or lathe, as above, and can quote the sleeve twice to compare.
    What it does: each quote line carries the bar from your rate card priced by the pound with its
    minimum, the lathe, hone and bench each at its own rate, and the stone wear as a bought cost a part.
    Every quantity break follows, every figure showing the rate it came from, and a line missing a time
    or a material is blocked rather than priced as if it were free. Both routes above are priced to the
    cent the app gives for the same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>The sleeve before the hone:
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to quote CNC turning</a>;
    a long bore drilled before it is honed:
    <a class="link" href="${href(ctx, "/how-to-quote-gun-drilling")}">how to quote gun drilling</a>;
    outside diameters ground to size:
    <a class="link" href="${href(ctx, "/how-to-quote-cylindrical-grinding")}">how to quote cylindrical
    grinding</a>; how tight is tight:
    <a class="link" href="${href(ctx, "/machining-tolerances")}">machining tolerances read as
    zones</a>; where the setup is spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the stocks, removal rates, feeds, times, prices and rates in it
    are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next honed bore this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches machine shops make about deep holes ("how to quote gun drilling", "gun
 * drilling cost per inch", "gun drilling vs peck drilling", "deep hole drilling cost"). Method plus one
 * made-up 4140 shaft with a long through hole drilled two ways: peck drilled on the CNC lathe with an
 * extra-long drill (cut time, the full-retract rapid travel that grows with the square of the depth, a
 * dwell a peck, drill wear) or gun drilled in one pass (load, penetration, retract, a long setup, gun
 * drill wear), priced in ./gun-drilling-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-gun-drilling-example.test.ts), with the quantity where gun
 * drilling pays. No industry figures are quoted.
 */
export function gunDrillingGuidePage(ctx: RenderContext): Html {
  const e = GUN_EXAMPLE;
  const r = priceGunDrillingExample(e);
  const p = e.peck;
  const g = e.gun;
  const from = gunDrillPaysFrom(e);
  const [pSmall, pMid, pLarge] = r.pecked;
  const [gSmall, gMid, gLarge] = r.gunDrilled;
  if (!pSmall || !pMid || !pLarge || !gSmall || !gMid || !gLarge || from === null || from < 2)
    throw new Error("the gun drilling guide example quotes three quantities both ways");
  const pBefore = gunQuoteRoute(e, from - 1, false).break;
  const gBefore = gunQuoteRoute(e, from - 1, true).break;
  const pAt = gunQuoteRoute(e, from, false).break;
  const gAt = gunQuoteRoute(e, from, true).break;
  const deeper = peckRapidTravelIn(e.depthIn * 2, p.peckIn);
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const qty = (q: number) => q.toLocaleString("en-US");
  const latheRate = e.machines[p.machine]?.hourlyRateCents ?? 0;
  const gunRate = e.machines[g.machine]?.hourlyRateCents ?? 0;
  const peckEach = (r.peck.minutesPerPart / 60) * latheRate + r.peck.toolPerPartCents;
  const gunEach = (r.gun.minutesPerPart / 60) * gunRate + r.gun.toolPerPartCents;
  const extraSetupCents = (g.setupMinutes / 60) * gunRate - (p.setupMinutes / 60) * latheRate;
  const notCutting = 1 - r.peck.cutMinutes / r.peck.minutesExact;
  const lines: [string, (b: DrillBreak) => string][] = [
    ["Material (bar)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Bought (tool wear)", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (
    caption: string,
    quotes: readonly DrillQuote[],
    drillMinutes: number,
  ) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${quotes.map((q) => html`<th scope="col">${qty(q.break.quantity)} ${plural(q.break.quantity)}</th>`)}</tr></thead>
        <tbody>
          <tr><th scope="row">Drilling minutes a shaft</th>${quotes.map(() => html`<td>${drillMinutes.toFixed(2)}</td>`)}</tr>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${quotes.map((q) => html`<td>${cell(q.break)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote gun drilling</h1>
    <p class="lead">A deep hole is priced by how the chips get out. Peck drill it on the lathe and the
    drill backs out to the top at every peck, so the deeper the hole, the more of the cycle is spent
    travelling instead of cutting; gun drill it and the coolant carries the chips out in one pass, but the
    machine, the setup and the tool cost more. Here is the method, one worked shaft quoted both ways at
    ${qty(pSmall.break.quantity)}, ${qty(pMid.break.quantity)} and ${qty(pLarge.break.quantity)}
    ${plural(pLarge.break.quantity)}, the quantity where gun drilling starts to pay, and the mistakes
    that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the hole off the drawing.</strong> Its diameter and tolerance, its depth, through
      or blind, the depth to diameter ratio, the straightness or drift allowed at the far end, the
      finish, the material and hardness, and whether a cross hole breaks into it.</li>
      <li><strong>Decide whether a twist drill can do it.</strong> Past some depth to diameter ratio your
      drills wander, pack with chips or break; where that line sits depends on your drills, your
      coolant and the straightness the drawing asks for. If it is past your line, the usual route is a
      gun drill, in house or sent out.</li>
      <li><strong>Time the peck cycle.</strong> Cut minutes = depth ÷ (feed a rev × rpm). With a full
      retract the drill rapids out of the hole after every peck and back down to where it stopped, so
      the rapid travel is the sum of every depth reached plus every depth returned to. Add a dwell a peck
      for the chips to clear.</li>
      <li><strong>Time the gun drill.</strong> Minutes = load and unload + (depth + the entry through the
      guide bushing) ÷ the penetration rate + depth ÷ the retract rate. Take the penetration rate from
      your own jobs in this material, not a catalogue.</li>
      <li><strong>Count the tools.</strong> A drill makes so many inches of hole, regrinds included,
      before it is scrapped. Tool wear a part = the tool's price × the depth drilled ÷ the inches a tool
      makes. It goes on the quote as a bought cost a part.</li>
      <li><strong>Quote every quantity both ways.</strong> The gun drill's setup is paid once a lot, and
      the minutes it saves are saved on every part, so the cheaper route changes with the quantity.
      Repeat the sum at each break and quote the cheaper way you can actually run.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A shaft in ${e.materialName}: ${e.blank.diameterIn} in across, ${e.depthIn} in long, with a
    ${e.holeIn} in hole through its length, a depth of ${r.depthToDiameter.toFixed(1)} times its
    diameter. <strong>Every number here is made up to show the arithmetic</strong>; they are not
    typical speeds, feeds, pecks, penetration rates, tool lives, tool prices or rates for any machine,
    drill, material or region. Use your own drawing and your own times.</p>
    <ul>
      <li><strong>Material:</strong> the bar blank, ${e.blank.diameterIn} in across × ${e.blank.lengthIn}
      in at ${e.densityLbPerIn3} lb/cu in, is ${r.blankWeightLb.toFixed(3)} lb, at
      ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)} for the cut-off and bar ends, with
      a ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>${machineName(e.turning.machine)}:</strong> ${rateOf(e.turning.machine)} an hour,
      ${e.turning.setupMinutes} min setup and ${e.turning.cycleMinutesPerPart} min a shaft to face both
      ends, turn the outside, chamfer and part off. Both routes.</li>
      <li><strong>${machineName(e.finish.machine)}:</strong> ${rateOf(e.finish.machine)} an hour,
      ${e.finish.cycleMinutesPerPart} min a shaft to deburr the hole ends, blow out the chips, check the
      runout at the far end and pack. Both routes.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and on what is bought (the
      drills), none on labor (the shop rates are taken to hold the margin already); a
      ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>

    <h3>Route 1: peck drill on the ${machineName(p.machine).replace(/^CNC /, "")}</h3>
    <ul>
      <li><strong>Cutting:</strong> ${e.depthIn} ÷ (${p.feedInPerRev} × ${qty(p.rpm)} rpm) =
      ${r.peck.cutMinutes.toFixed(3)} min.</li>
      <li><strong>Pecks:</strong> ${e.depthIn} in ÷ ${p.peckIn} in a peck = ${r.peck.pecks} pecks. Out
      from each and back down to the last: ${r.peck.rapidTravelIn.toFixed(0)} in of rapid travel for an
      ${e.depthIn} in hole, ÷ ${p.rapidInPerMin} in/min = ${r.peck.rapidMinutes.toFixed(2)} min, plus
      ${r.peck.pecks} × ${p.dwellMinutesPerPeck} min dwell = ${r.peck.dwellMinutes.toFixed(2)} min.</li>
      <li><strong>Drilling time:</strong> ${r.peck.cutMinutes.toFixed(3)} + ${r.peck.rapidMinutes.toFixed(2)}
      + ${r.peck.dwellMinutes.toFixed(2)} = ${r.peck.minutesExact.toFixed(3)}, typed as
      ${r.peck.minutesPerPart.toFixed(2)} min a shaft at ${rateOf(p.machine)} an hour, about
      ${usdCents(Math.round((r.peck.minutesPerPart / 60) * latheRate))} a shaft, plus ${p.setupMinutes} min
      to load the long drill, set its length and check a first hole.</li>
      <li><strong>Drill wear:</strong> an extra-long drill at ${usdCents(p.toolCents)} makes
      ${qty(p.inchesPerTool)} in of hole: ${usdCents(p.toolCents)} × ${e.depthIn} ÷ ${qty(p.inchesPerTool)} =
      ${usdCents(r.peck.toolPerPartCents)} a shaft.</li>
    </ul>

    <h3>Route 2: gun drill</h3>
    <ul>
      <li><strong>Drilling time:</strong> ${g.loadMinutes} min to load + (${e.depthIn} + ${g.entryIn}) in ÷
      ${g.penetrationInPerMin} in/min + ${e.depthIn} ÷ ${g.retractInPerMin} in/min to withdraw =
      ${r.gun.minutesExact.toFixed(4)}, typed as ${r.gun.minutesPerPart.toFixed(2)} min a shaft on the
      ${machineName(g.machine).toLowerCase()} at ${rateOf(g.machine)} an hour, about
      ${usdCents(Math.round((r.gun.minutesPerPart / 60) * gunRate))} a shaft, plus ${g.setupMinutes} min
      to set the guide bushing and whip supports, bring up the coolant pressure, and drill and check a
      first hole for drift.</li>
      <li><strong>Gun drill wear:</strong> a gun drill at ${usdCents(g.toolCents)} makes
      ${qty(g.inchesPerTool)} in of hole over its regrinds: ${usdCents(g.toolCents)} × ${e.depthIn} ÷
      ${qty(g.inchesPerTool)} = ${usdCents(r.gun.toolPerPartCents)} a shaft.</li>
    </ul>
    ${table("The made-up shaft peck drilled on the CNC lathe. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.pecked, r.peck.minutesPerPart)}
    ${table("The same shaft gun drilled. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.gunDrilled, r.gun.minutesPerPart)}

    <p>What the tables show:</p>
    <ul>
      <li><strong>Pecking is mostly not cutting.</strong> The drill cuts for
      ${r.peck.cutMinutes.toFixed(2)} of the ${r.peck.minutesExact.toFixed(2)} minutes; the other
      ${Math.round(notCutting * 100)}% is rapids and dwells. Double the hole to ${e.depthIn * 2} in at the
      same peck and the rapid travel goes from ${r.peck.rapidTravelIn.toFixed(0)} in to
      ${qty(Math.round(deeper.travelIn))} in, about four times, because every peck goes back to the top.</li>
      <li><strong>The gun drill is cheaper a shaft.</strong> Peck drilling spends about
      ${usdCents(Math.round(peckEach))} a shaft on lathe time and drills; gun drilling about
      ${usdCents(Math.round(gunEach))} on machine time and the gun drill, about
      ${usdCents(Math.round(peckEach - gunEach))} less before markup.</li>
      <li><strong>The setup is not.</strong> The gun drill's setup costs about
      ${usdCents(Math.round(extraSetupCents))} more a lot than the long drill's, so at
      ${qty(pSmall.break.quantity)} shafts peck drilling is cheaper: ${usdCents(pSmall.break.unitPriceCents)}
      each against ${usdCents(gSmall.break.unitPriceCents)}.</li>
      <li><strong>Gun drilling pays from ${qty(from)} shafts.</strong> At ${qty(from - 1)} gun drilling
      saves nothing yet (${usdCents(pBefore.totalCents)} pecked, ${usdCents(gBefore.totalCents)} gun
      drilled); from ${qty(from)} shafts the gun drilled route is (${usdCents(gAt.totalCents)}
      against ${usdCents(pAt.totalCents)}).</li>
      <li><strong>Quote the route you will run.</strong> At ${qty(pMid.break.quantity)} shafts gun
      drilling is ${usdCents(gMid.break.unitPriceCents)} each against
      ${usdCents(pMid.break.unitPriceCents)}; at ${qty(pLarge.break.quantity)},
      ${usdCents(gLarge.break.unitPriceCents)} against ${usdCents(pLarge.break.unitPriceCents)}. A
      deeper hole moves the crossover down; a shorter one, or a dearer gun drilling rate, moves it up:
      run your own numbers.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Timing a peck cycle from the feed alone.</strong> Depth ÷ feed is only the cutting;
      the retracts and dwells come close to it here, can pass it in a deeper hole, and grow faster than
      the depth.</li>
      <li><strong>Quoting a twist drill past where it holds the hole.</strong> A drill that wanders
      leaves a hole that breaks out of the side or misses the far-end position, and the part is scrap
      after all the turning is done. Straightness on the drawing can decide the route before the price
      does.</li>
      <li><strong>Pricing the tools as free.</strong> Long drills and gun drills wear by the inch of hole;
      a part twice as deep uses twice the tool.</li>
      <li><strong>Forgetting the gun drill's setup.</strong> The bushing, the whip supports, the coolant
      and a first hole checked for drift are paid once a lot, and on a short run they are most of the
      drilling cost.</li>
      <li><strong>One penetration rate for every job.</strong> Hardness, alloy, hole size and a hole
      that crosses another change the rate and the tool life; time them from your own jobs.</li>
      <li><strong>Quoting only one route.</strong> Below the crossover pecking is cheaper; above it the
      gun drill is. If you send gun drilling out, price it as an outside service with its minimum and the
      days it adds instead.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not work out peck cycles, penetration times, tool wear or crossovers: you type
    the minutes a shaft as an operation on your lathe or gun drill, as above, and can quote the shaft
    twice to compare. What it does: each quote line carries the bar from your rate card priced by the
    pound with its minimum, the lathe, gun drill and bench each at its own rate, and the tool wear as a
    bought cost a part. Every quantity break follows, every figure showing the rate it came from, and a
    line missing a time or a material is blocked rather than priced as if it were free. Both routes above
    are priced to the cent the app gives for the same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>The shaft around the hole:
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to quote CNC turning</a>; a
    bore taken to size after drilling:
    <a class="link" href="${href(ctx, "/how-to-quote-honing")}">how to quote honing</a>; sending the
    drilling out:
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; a part in a harder-to-cut alloy:
    <a class="link" href="${href(ctx, "/how-to-quote-titanium-machining")}">how to quote titanium
    machining</a>; where the setup is spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the speeds, feeds, pecks, penetration rates, tool lives, times,
    prices and rates in it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next deep hole this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches machine shops make about titanium ("how to quote titanium machining",
 * "titanium machining cost", "how much more does titanium cost to machine than aluminum", "titanium
 * vs aluminum machining price"). Method plus one made-up milled bracket quoted in 6061 aluminum and in
 * Ti-6Al-4V (dearer, denser bar; a slower removal rate and finishing feed; end mill wear from the
 * cutting minutes; a longer setup and deburr), priced in ./titanium-example to the cent the app's
 * costing engine gives (apps/jobshop-quote/test/unit/site-titanium-example.test.ts), with the
 * titanium-to-aluminum ratio at each quantity and what a flat multiplier would have charged. No
 * industry figures are quoted.
 */
export function titaniumGuidePage(ctx: RenderContext): Html {
  const e = TI_EXAMPLE;
  const r = priceTitaniumExample(e);
  const al = e.aluminum;
  const ti = e.titanium;
  const [aSmall, aMid, aLarge] = r.aluminum.quotes;
  const [tSmall, tMid, tLarge] = r.titanium.quotes;
  const [rSmall, rMid, rLarge] = r.ratios;
  if (
    !aSmall ||
    !aMid ||
    !aLarge ||
    !tSmall ||
    !tMid ||
    !tLarge ||
    rSmall === undefined ||
    rMid === undefined ||
    rLarge === undefined
  )
    throw new Error("the titanium guide example quotes three quantities in both materials");
  const flatLarge = tiFlatMultiplierTotalCents(e, aLarge.break.quantity);
  const shortCents = tLarge.break.totalCents - flatLarge;
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const millRate = e.machines[e.mill]?.hourlyRateCents ?? 0;
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const qty = (q: number) => q.toLocaleString("en-US");
  const x = (n: number) => `${n.toFixed(1)}×`;
  const share = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;
  const lines: [string, (b: MillBreak) => string][] = [
    ["Material (bar)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Bought (end mill wear)", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (
    caption: string,
    quotes: readonly MillQuote[],
    minutes: number,
  ) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${quotes.map((q) => html`<th scope="col">${qty(q.break.quantity)} ${plural(q.break.quantity)}</th>`)}</tr></thead>
        <tbody>
          <tr><th scope="row">Mill minutes a bracket</th>${quotes.map(() => html`<td>${minutes.toFixed(2)}</td>`)}</tr>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${quotes.map((q) => html`<td>${cell(q.break)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  const step = (m: TitaniumMaterial, res: MaterialResult) => html`<ul>
      <li><strong>Material:</strong> the blank, ${e.blank.lengthIn} × ${e.blank.widthIn} ×
      ${e.blank.thicknessIn} in = ${r.blankVolumeIn3.toFixed(3)} cu in at ${m.densityLbPerIn3} lb/cu in,
      is ${res.blankWeightLb.toFixed(3)} lb, at ${usdCents(m.pricePerLbCents)} a lb plus
      ${pctBps(m.scrapBps)} for saw cuts and bar ends, with a ${usdCents(m.materialMinimumCents)} supplier
      minimum per line.</li>
      <li><strong>Roughing:</strong> ${res.plan.removedIn3.toFixed(3)} cu in to remove ÷
      ${m.roughIn3PerMin} cu in/min = ${res.plan.roughMinutes.toFixed(2)} min.</li>
      <li><strong>Finishing:</strong> ${e.finishPathIn} in of finishing path ÷ ${m.finishInPerMin} in/min
      = ${res.plan.finishMinutes.toFixed(2)} min.</li>
      <li><strong>Mill time:</strong> ${res.plan.roughMinutes.toFixed(2)} + ${res.plan.finishMinutes.toFixed(2)}
      + ${e.nonCutMinutes} min load, tool changes and probing = ${res.plan.minutesExact.toFixed(3)}, typed as
      ${res.plan.minutesPerPart.toFixed(2)} min a bracket at ${rateOf(e.mill)} an hour, about
      ${usdCents(Math.round((res.plan.minutesPerPart / 60) * millRate))} a bracket, plus ${m.setupMinutes} min
      setup.</li>
      <li><strong>End mill wear:</strong> an end mill at ${usdCents(m.toolCents)} lasts
      ${m.toolLifeMinutes} cutting minutes: ${usdCents(m.toolCents)} × ${res.plan.cutMinutes.toFixed(2)} ÷
      ${m.toolLifeMinutes} = ${usdCents(res.plan.toolPerPartCents)} a bracket.</li>
      <li><strong>${machineName(e.bench)}:</strong> ${m.deburrMinutes} min a bracket at ${rateOf(e.bench)} an
      hour to deburr, break edges, wash and pack.</li>
    </ul>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote titanium machining</h1>
    <p class="lead">A titanium part costs more than the same part in aluminum, but not by one fixed
    factor. The bar is dearer and heavier, the cutter runs slower and wears out sooner, and each of those
    costs grows with the quantity while the setup does not. Here is the method, one worked bracket quoted
    in 6061 aluminum and in Ti-6Al-4V at ${qty(aSmall.break.quantity)}, ${qty(aMid.break.quantity)} and
    ${qty(aLarge.break.quantity)} ${plural(aLarge.break.quantity)}, what a flat "aluminum times N" rule
    would have charged, and the mistakes that lose money on titanium jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the alloy and condition off the drawing.</strong> Grade 2 and Grade 5
      (Ti-6Al-4V) machine differently, annealed differs from aged, and a material cert, a heat lot or a
      flow-down from an aerospace or medical customer can change what bar you can buy and what paperwork
      you send.</li>
      <li><strong>Price the bar by weight, at titanium's density.</strong> The same blank weighs about
      ${x(ti.densityLbPerIn3 / al.densityLbPerIn3)} what it does in aluminum, before the higher price a
      pound. Get a current price and the supplier's minimum; titanium minimums are often what sets the
      material cost of a short run.</li>
      <li><strong>Time the roughing from the metal removed.</strong> Roughing minutes = (blank volume −
      part volume) ÷ the removal rate you actually hold in this alloy, on your machine, with your
      tools. Take it from your own titanium jobs, not from the aluminum program run slower.</li>
      <li><strong>Time the finishing from the path.</strong> Finishing minutes = the finishing toolpath
      length ÷ the finishing feed. Add the load, tool changes and probing, which do not change with the
      material.</li>
      <li><strong>Count the cutters.</strong> End mill wear a part = the tool's price × the cutting
      minutes ÷ the cutting minutes it lasts in this alloy. In aluminum this is pennies; in titanium it is
      a real line, and it goes on the quote as a bought cost a part.</li>
      <li><strong>Quote every quantity from the parts up.</strong> Material, run time and tools scale with
      the parts; the setup does not. Price each break from its own sum, never as the aluminum price times
      a factor.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A bracket milled in one op in a vise from a ${e.blank.lengthIn} × ${e.blank.widthIn} ×
    ${e.blank.thicknessIn} in block, the finished part ${e.partVolumeIn3} cu in, with ${e.finishPathIn} in
    of finishing path. <strong>Every number here is made up to show the arithmetic</strong>; they are not
    typical removal rates, feeds, tool lives, tool prices, bar prices or rates for any machine, cutter,
    alloy or region. Use your own drawing and your own times. Both quotes use the
    ${machineName(e.mill)} at ${rateOf(e.mill)} an hour and the ${machineName(e.bench).toLowerCase()} at
    ${rateOf(e.bench)}; markup is ${pctBps(e.materialMarkupBps)} on material and on what is bought (the
    end mills), none on labor (the shop rates are taken to hold the margin already), with a
    ${usdCents(e.minimumLineCents)} minimum per line.</p>

    <h3>In ${al.materialName}</h3>
    ${step(al, r.aluminum)}
    <h3>In ${ti.materialName}</h3>
    ${step(ti, r.titanium)}
    ${table("The made-up bracket in 6061 aluminum. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.aluminum.quotes, r.aluminum.plan.minutesPerPart)}
    ${table("The same bracket in Ti-6Al-4V. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.titanium.quotes, r.titanium.plan.minutesPerPart)}

    <p>What the tables show:</p>
    <ul>
      <li><strong>The ratio is not a constant.</strong> Titanium comes to ${x(rSmall)} the aluminum line
      total at ${qty(aSmall.break.quantity)} ${plural(aSmall.break.quantity)}, ${x(rMid)} at
      ${qty(aMid.break.quantity)} and ${x(rLarge)} at ${qty(aLarge.break.quantity)}. At
      ${qty(aSmall.break.quantity)} the aluminum quote is mostly setup and its material minimum
      (${share(aSmall.break.setupCents + aSmall.break.materialCents, aSmall.break.costCents)} of its cost),
      which titanium raises only a little; as the quantity grows both quotes become mostly bar, spindle
      time and cutters, which titanium raises a lot.</li>
      <li><strong>A flat multiplier loses money at volume.</strong> Take the ${x(rSmall)} from the
      ${qty(aSmall.break.quantity)}-piece quote and apply it to ${qty(aLarge.break.quantity)}: the aluminum
      total of ${usdCents(aLarge.break.totalCents)} becomes ${usdCents(flatLarge)}, against
      ${usdCents(tLarge.break.totalCents)} built up from the parts, ${usdCents(shortCents)} short on one
      line.</li>
      <li><strong>The spindle time nearly quadruples.</strong> ${r.aluminum.plan.minutesPerPart.toFixed(2)}
      min a bracket becomes ${r.titanium.plan.minutesPerPart.toFixed(2)}; the load, tool changes and
      probing are the same ${e.nonCutMinutes} min, so the whole increase is cutting.</li>
      <li><strong>The cutters become a line of their own.</strong> End mill wear goes from
      ${usdCents(r.aluminum.plan.toolPerPartCents)} to ${usdCents(r.titanium.plan.toolPerPartCents)} a
      bracket, ${share(tLarge.break.extrasCents, tLarge.break.costCents)} of the titanium cost at
      ${qty(tLarge.break.quantity)}.</li>
      <li><strong>The bar is the biggest change.</strong> At ${qty(tLarge.break.quantity)} the titanium
      bar is ${usdCents(tLarge.break.materialCents)} against ${usdCents(aLarge.break.materialCents)} in
      aluminum, ${share(tLarge.break.materialCents, tLarge.break.costCents)} of the titanium cost. At
      ${qty(tSmall.break.quantity)} the per-pound price already beats the
      ${usdCents(ti.materialMinimumCents)} minimum, while the aluminum line is still paying its
      ${usdCents(al.materialMinimumCents)} minimum.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Quoting titanium as aluminum times a factor.</strong> The factor depends on the
      quantity, the part's shape and how much metal comes off; a factor that was right on a prototype
      is wrong on the production order.</li>
      <li><strong>Pricing the bar at steel's or aluminum's weight.</strong> Price it by the pound at
      titanium's own density, with the supplier's minimum and the cut charge.</li>
      <li><strong>Running the aluminum times slower.</strong> A titanium program is a different program:
      lighter radial engagement, different tools, more passes. Time it from your own titanium jobs.</li>
      <li><strong>Pricing the cutters as free.</strong> In titanium a cutter can last a small fraction
      of what it lasts in aluminum, and a part with more cutting uses more of it.</li>
      <li><strong>Forgetting the first part.</strong> The first titanium part is often run at reduced
      feed and checked before the rest; the extra setup minutes are paid once a lot.</li>
      <li><strong>Leaving out the paperwork.</strong> Certs, heat lot traceability and a first article
      report are real minutes on aerospace and medical titanium; quote them as their own lines.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not work out removal rates, finishing feeds or tool life: you type the mill
    minutes a part and the end mill wear as above, and can quote the same part in two materials to
    compare. What it does: each quote line carries the bar from your rate card priced by the pound at its
    own density with its minimum, the mill and bench each at its own rate, and the tool wear as a bought
    cost a part. Every quantity break is built from those parts, every figure showing the rate it came
    from, and a line missing a time or a material is blocked rather than priced as if it were free. Both
    quotes above are priced to the cent the app gives for the same inputs, checked by a test in its code.
    You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>The milling time itself:
    <a class="link" href="${href(ctx, "/how-to-estimate-cnc-machining-time")}">how to estimate CNC
    machining time</a>; the bar cost:
    <a class="link" href="${href(ctx, "/machining-material-cost")}">machining material cost</a>; a
    titanium part that needs more faces:
    <a class="link" href="${href(ctx, "/how-to-quote-5-axis-machining")}">how to quote 5-axis
    machining</a>; the first article report:
    <a class="link" href="${href(ctx, "/how-to-quote-first-article-inspection")}">how to quote first
    article inspection</a>; where the setup is spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the removal rates, feeds, tool lives, times, prices and rates in
    it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next titanium part this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches machine shops make about small holes in hard parts ("how to quote small
 * hole EDM", "EDM hole drilling cost", "hole popper cost per hole", "EDM start hole price"). Method plus
 * one made-up hardened D2 guide plate with eight small through holes, burned in house on a hole popper
 * (load, position, burn with a breakthrough, tube electrode wear) or sent to an EDM shop (a price a
 * hole, a lot minimum, freight, days), priced in ./small-hole-edm-example to the cent the app's costing
 * engine gives (apps/jobshop-quote/test/unit/site-small-hole-edm-example.test.ts), with the quantity
 * where sending the holes out pays. No industry figures are quoted.
 */
export function smallHoleEdmGuidePage(ctx: RenderContext): Html {
  const e = EDM_HOLE_EXAMPLE;
  const r = priceSmallHoleEdmExample(e);
  const p = e.popper;
  const v = e.vendor;
  const from = sendingOutPaysFrom(e);
  const [iSmall, iMid, iLarge] = r.inHouse;
  const [oSmall, oMid, oLarge] = r.outside;
  if (!iSmall || !iMid || !iLarge || !oSmall || !oMid || !oLarge || from === null || from < 2)
    throw new Error("the small-hole EDM guide example quotes three quantities both ways");
  const iBefore = edmHoleQuoteRoute(e, from - 1, true).break;
  const oBefore = edmHoleQuoteRoute(e, from - 1, false).break;
  const iAt = edmHoleQuoteRoute(e, from, true).break;
  const oAt = edmHoleQuoteRoute(e, from, false).break;
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const qty = (q: number) => q.toLocaleString("en-US");
  const popperRate = e.machines[p.machine]?.hourlyRateCents ?? 0;
  const inHouseEach =
    (r.popper.minutesPerPart / 60) * popperRate +
    r.popper.electrodePerPartCents * (1 + e.materialMarkupBps / 10_000);
  const outsideEach = r.sentOut.perPartCents * (1 + e.outsideServiceMarkupBps / 10_000);
  const burnShare = (e.holes * r.popper.burnMinutesPerHole) / r.popper.minutesExact;
  const minimumCovers = Math.ceil(v.lotMinimumCents / r.sentOut.perPartCents);
  const lines: [string, (b: EdmBreak) => string][] = [
    ["Material (plate)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Outside services", (b) => usdCents(b.finishingCents)],
    ["Bought (electrode or freight)", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (caption: string, quotes: readonly EdmQuote[]) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${quotes.map((q) => html`<th scope="col">${qty(q.break.quantity)} ${plural(q.break.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${quotes.map((q) => html`<td>${cell(q.break)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote small-hole EDM</h1>
    <p class="lead">A small hole in a hardened part is priced by the inch burned. Each hole takes a
    position, a burn through the depth and a little past it, and a length of brass tube that wears away
    as it burns; a part with many holes is mostly burn time. Burn them on your own hole popper, or send
    them to an EDM shop at a price a hole with a lot minimum and freight. Here is the method, one worked
    plate quoted both ways at ${qty(iSmall.break.quantity)}, ${qty(iMid.break.quantity)} and
    ${qty(iLarge.break.quantity)} ${plural(iLarge.break.quantity)}, the quantity where sending the holes
    out starts to pay, and the mistakes that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Count the holes off the drawing.</strong> How many, their diameter, the depth each
      goes through, whether any start on a slope or a curved face, the position tolerance, and whether
      they are finished holes or start holes for wire EDM. Note the material and its hardness: a part
      already hardened is the usual reason a hole is burned and not drilled.</li>
      <li><strong>Time the burn.</strong> Minutes a hole = position and touch off + (depth + a
      breakthrough allowance) ÷ the burn rate. The breakthrough is the extra burn past the far face so
      the hole is open its full size. Take the burn rate from your own machine in this material with
      this tube size, not a brochure.</li>
      <li><strong>Add the load.</strong> Minutes a part = load and indicate + holes × minutes a hole.
      Round up to the hundredth and type it as the cycle time of an operation on the hole popper.</li>
      <li><strong>Count the electrode.</strong> The tube shortens as it burns. Tube a part = holes ×
      (depth + breakthrough) × the wear ratio, the inches of tube lost an inch burned. Electrode a part
      = the tube's price × that length ÷ the inches of a tube you can burn before the stub is thrown
      away. It goes on the quote as a bought cost a part.</li>
      <li><strong>Price the outside route too.</strong> An EDM shop quotes a price a hole and a minimum
      a lot; add freight both ways and the working days it adds to your lead time.</li>
      <li><strong>Quote every quantity both ways.</strong> Your setup is small and the vendor's minimum
      is not, but a vendor with production machines may burn a hole for less than your rate does, so
      the cheaper route changes with the quantity. Repeat the sum at each break.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A guide plate in ${e.materialName}, bought cut and ground, milled soft, sent out to be hardened,
    ground flat, then given ${e.holes} holes ${e.holeIn} in across through its ${e.depthIn} in
    thickness, a depth of ${r.depthToDiameter.toFixed(0)} times the diameter. <strong>Every number here
    is made up to show the arithmetic</strong>; they are not typical burn rates, wear ratios, tube
    prices, vendor prices, minimums or rates for any machine, electrode, material, vendor or region. Use
    your own drawing, your own times and your own vendor's quote.</p>
    <ul>
      <li><strong>Material:</strong> the plate at ${usdCents(e.stockPriceCents)} a piece.</li>
      <li><strong>${machineName(e.milling.machine)}:</strong> ${rateOf(e.milling.machine)} an hour,
      ${e.milling.setupMinutes} min setup and ${e.milling.cycleMinutesPerPart} min a plate to square it,
      mill the pockets and bolt holes, and tap. Both routes.</li>
      <li><strong>${e.heatTreat.name}:</strong> ${usdCents(e.heatTreat.perPartCents)} a plate, at least
      ${usdCents(e.heatTreat.lotChargeCents)} a lot. Both routes.</li>
      <li><strong>${machineName(e.grinding.machine)}:</strong> ${rateOf(e.grinding.machine)} an hour,
      ${e.grinding.setupMinutes} min setup and ${e.grinding.cycleMinutesPerPart} min a plate to grind
      both faces after heat treat. Both routes.</li>
      <li><strong>${machineName(e.finish.machine)}:</strong> ${rateOf(e.finish.machine)} an hour,
      ${e.finish.cycleMinutesPerPart} min a plate to deburr, check every hole with a pin gauge and pack.
      Both routes.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and on what is bought (the
      tube, the freight), ${pctBps(e.outsideServiceMarkupBps)} on outside services, none on labor (the
      shop rates are taken to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per
      line.</li>
    </ul>

    <h3>Route 1: burn them in house</h3>
    <ul>
      <li><strong>A hole:</strong> (${e.depthIn} + ${p.breakthroughIn}) in ÷ ${p.burnInPerMin} in/min =
      ${r.popper.burnMinutesPerHole.toFixed(2)} min burning, + ${p.positionMinutesPerHole} min to position
      and touch off = ${r.popper.minutesPerHole.toFixed(2)} min.</li>
      <li><strong>A plate:</strong> ${p.loadMinutes} min to load and indicate + ${e.holes} ×
      ${r.popper.minutesPerHole.toFixed(2)} = ${r.popper.minutesExact.toFixed(2)} min, typed as
      ${r.popper.minutesPerPart.toFixed(2)} min a plate on the hole popper at
      ${rateOf(p.machine)} an hour, about ${usdCents(Math.round((r.popper.minutesPerPart / 60) * popperRate))}
      a plate, plus ${p.setupMinutes} min to fit the guide and tube, set the flush, load the hole list,
      and burn and check a first hole.</li>
      <li><strong>Electrode:</strong> ${e.holes} × ${r.popper.burnIn.toFixed(2)} in × ${p.wearRatio} =
      ${r.popper.tubeInPerPart.toFixed(2)} in of tube a plate; a tube at ${usdCents(p.tubeCents)} burns
      ${p.usableTubeIn} in before its stub is thrown away: ${usdCents(p.tubeCents)} ×
      ${r.popper.tubeInPerPart.toFixed(2)} ÷ ${p.usableTubeIn} = ${usdCents(r.popper.electrodePerPartCents)}
      a plate, rounded up to the cent.</li>
    </ul>

    <h3>Route 2: send them to an EDM shop</h3>
    <ul>
      <li><strong>The holes:</strong> ${e.holes} × ${usdCents(v.perHoleCents)} a hole =
      ${usdCents(r.sentOut.perPartCents)} a plate, at least ${usdCents(v.lotMinimumCents)} a lot, so the
      minimum is what you pay up to ${qty(minimumCovers - 1)} plates. It goes on the quote as an outside
      service.</li>
      <li><strong>Freight:</strong> ${usdCents(v.freightLotCents)} a lot, there and back, as a bought
      cost.</li>
      <li><strong>Days:</strong> the trip adds about ${v.addsDays} working days to the lead time (made up
      too); the price below does not show them.</li>
    </ul>
    ${table("The made-up plate with its holes burned in house. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.inHouse)}
    ${table("The same plate with its holes sent out. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.outside)}

    <p>What the tables show:</p>
    <ul>
      <li><strong>The holes are mostly burning.</strong> Of the ${r.popper.minutesExact.toFixed(2)}
      minutes a plate, ${Math.round(burnShare * 100)}% is the burn itself; positioning and loading are the
      rest. Twice the thickness is nearly twice the time and the tube.</li>
      <li><strong>The vendor is cheaper a plate.</strong> Burned in house, the holes cost about
      ${usdCents(Math.round(inHouseEach))} a plate in machine time and tube with its markup; sent out,
      ${usdCents(Math.round(outsideEach))} with the outside-service markup.</li>
      <li><strong>The minimum is not.</strong> At ${qty(iSmall.break.quantity)} plates the vendor's
      ${usdCents(v.lotMinimumCents)} minimum and the freight outweigh your setup, so burning in house is
      cheaper: ${usdCents(iSmall.break.unitPriceCents)} a plate against
      ${usdCents(oSmall.break.unitPriceCents)}.</li>
      <li><strong>Sending out pays from ${qty(from)} plates.</strong> At ${qty(from - 1)} it saves
      nothing yet (${usdCents(iBefore.totalCents)} in house, ${usdCents(oBefore.totalCents)} sent out);
      from ${qty(from)} plates it does (${usdCents(oAt.totalCents)} against
      ${usdCents(iAt.totalCents)}).</li>
      <li><strong>Price and days together.</strong> At ${qty(iMid.break.quantity)} plates sending out is
      ${usdCents(oMid.break.unitPriceCents)} each against ${usdCents(iMid.break.unitPriceCents)}; at
      ${qty(iLarge.break.quantity)}, ${usdCents(oLarge.break.unitPriceCents)} against
      ${usdCents(iLarge.break.unitPriceCents)}. If the customer needs the plates sooner than the trip
      allows, or your hole popper is idle, the in-house price may still be the one to send. A dearer
      hole popper rate moves the crossover down; a higher vendor minimum or price a hole moves it up:
      run your own numbers.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Timing to the far face.</strong> The hole is not open its full size until the tube
      has burned past it; leave out the breakthrough and every hole is short.</li>
      <li><strong>Pricing the tube as free.</strong> The electrode wears with every inch burned, and the
      stub in the chuck is thrown away; a deep hole or a dense hole pattern uses tubes fast.</li>
      <li><strong>One burn rate for every job.</strong> Material, hardness, tube size and a slope or a
      cross hole on the way change the rate; time them from your own jobs.</li>
      <li><strong>Quoting a vendor's price a hole without the minimum.</strong> On a short run the lot
      minimum is most of the outside cost, and freight comes on top.</li>
      <li><strong>Leaving the days out.</strong> A sent-out step adds days between heat treat and the
      bench; quote the lead time from the route you price.</li>
      <li><strong>Quoting holes in a hard part that could be drilled soft.</strong> If the tolerance
      allows the holes to move a little in heat treat, drilling before hardening can be cheaper than
      either route; that is a question for the drawing, not the quote.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not work out burn times, tube wear or crossovers: you type the minutes a plate
    as an operation on your hole popper, as above, or put the EDM shop on your rate card as an outside
    service with its price and lot minimum, and can quote the plate twice to compare. What it does:
    each quote line carries the plate from your rate card at its price a piece, the mill, grinder, hole
    popper and bench each at its own rate, the heat treat and any sent-out holes as outside services
    with their lot minimums and markup, and the tube or the freight as a bought cost. Every quantity
    break follows, every figure showing the rate it came from, and a line missing a time or a material is
    blocked rather than priced as if it were free. Both routes above are priced to the cent the app gives
    for the same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>Profiles cut from the start holes:
    <a class="link" href="${href(ctx, "/how-to-quote-wire-edm")}">how to quote wire EDM</a>; cavities
    burned with a shaped electrode:
    <a class="link" href="${href(ctx, "/how-to-quote-sinker-edm")}">how to quote sinker EDM</a>; the
    heat treat and its minimum:
    <a class="link" href="${href(ctx, "/how-to-quote-heat-treating")}">how to quote heat treating</a>;
    any step sent to a vendor:
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; long holes drilled before hardening:
    <a class="link" href="${href(ctx, "/how-to-quote-gun-drilling")}">how to quote gun drilling</a>;
    where the setup is spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the burn rates, wear ratios, times, prices, minimums and rates in
    it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next hardened part this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches machine shops make about stainless ("how to quote stainless steel
 * machining", "stainless steel machining cost", "303 vs 304 machinability", "machining 316 cost").
 * Method plus one made-up manifold block quoted in 6061, 303, 304 and 316: roughing and finishing
 * minutes from the removal rate and feed, end mill wear by the cutting minute, a longer setup, a slower
 * deburr and an outside passivation with its lot charge, priced in ./stainless-example to the cent the
 * app's costing engine gives (apps/jobshop-quote/test/unit/site-stainless-example.test.ts), with the
 * stainless-to-aluminum ratio at each break and what allowing 303 is worth. No industry figures.
 */
export function stainlessGuidePage(ctx: RenderContext): Html {
  const e = SS_EXAMPLE;
  const r = priceStainlessExample(e);
  const by = (k: string) => {
    const m = r.byMaterial.find((x) => x.material.key === k);
    if (!m) throw new Error(`the stainless guide example quotes ${k}`);
    return m;
  };
  const al = by("al6061");
  const s303 = by("ss303");
  const s304 = by("ss304");
  const s316 = by("ss316");
  const [qSmall, qMid, qLarge] = e.quantities;
  if (qSmall === undefined || qMid === undefined || qLarge === undefined)
    throw new Error("the stainless guide example quotes three quantities");
  const ratio304 = ssTotalRatios(e, "ss304", "al6061");
  const ratio303 = ssTotalRatios(e, "ss304", "ss303");
  const mid = (m: typeof al) => m.quotes[1]?.break as BlockBreak;
  const pctBps = (bps: number) => `${bps / 100}%`;
  const millRate = e.machines[e.mill]?.hourlyRateCents ?? 0;
  const benchRate = e.machines[e.bench]?.hourlyRateCents ?? 0;
  const qty = (q: number) => q.toLocaleString("en-US");
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const all = [al, s303, s304, s316];
  const m304 = ssMaterial(e, "ss304");
  const lines: [string, (b: BlockBreak) => string][] = [
    ["Material", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Passivation (sent out)", (b) => usdCents(b.finishingCents)],
    ["Bought (end mill wear)", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const toolShare304 = (mid(s304).extrasCents / mid(s304).costCents) * 100;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote stainless steel machining</h1>
    <p class="lead">Stainless costs more to machine than aluminum for four reasons that add up
    differently at every quantity: the blank weighs about three times as much, the cutter goes slower,
    the end mills wear out in a fraction of the time, and the parts usually go out for passivation.
    And the grade matters: 303, 304 and 316 do not cut alike. Here is the method, one worked block
    quoted in 6061, 303, 304 and 316 at ${qty(qSmall)}, ${qty(qMid)} and ${qty(qLarge)}
    ${plural(qLarge)}, and the mistakes that lose money on stainless jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the grade and the finish off the drawing.</strong> 303, 304, 304L, 316, 316L or
      a "300 series" callout; any passivation, electropolish or certification note; and whether the
      part is welded later, which can rule out 303. Quote the grade the drawing calls, not the one you
      would rather cut.</li>
      <li><strong>Weigh the blank in its own density.</strong> Same blank, about three times the
      aluminum's weight, at its own price a pound, with the cut-off and the supplier's minimum.</li>
      <li><strong>Time the cut from your own jobs in that grade.</strong> Roughing minutes = the volume
      removed ÷ your removal rate; finishing minutes = the finishing path ÷ your finishing feed. Use
      rates you have run in this grade on this machine, not aluminum's rates scaled by a guess.</li>
      <li><strong>Count the end mills.</strong> Tool wear a part = the end mill's price × the cutting
      minutes ÷ the cutting minutes one lasts in this grade. In aluminum it is pocket change; in 304
      it is a real line on the quote.</li>
      <li><strong>Add the setup, the deburr and the passivation.</strong> A first part run slower and
      checked, burrs that are tougher to take off, and an outside passivation with its lot minimum.</li>
      <li><strong>Price every quantity, and price the grade the customer could accept.</strong> The
      ratio to aluminum moves with the quantity, and if the drawing would allow 303 the saving is
      worth a question to the customer before you quote.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A manifold block milled from a ${e.blank.lengthIn} × ${e.blank.widthIn} × ${e.blank.thicknessIn}
    in blank (${r.blankVolumeIn3.toFixed(2)} cu in), finished at ${e.partVolumeIn3} cu in, so
    ${al.plan.removedIn3.toFixed(2)} cu in comes off as chips; a ${e.finishPathIn} in finishing path;
    ${e.nonCutMinutes} min a part of loading, tool changes and probing in every material.
    <strong>Every number here is made up to show the arithmetic</strong>; they are not typical bar
    prices, removal rates, feeds, tool lives, passivation prices or shop rates for any grade, machine
    or region. Use your own drawing and your own times.</p>
    <ul>
      <li><strong>Machines:</strong> the ${e.machines[e.mill]?.name ?? ""} at ${usdCents(millRate)} an
      hour, the bench at ${usdCents(benchRate)} an hour.</li>
      <li><strong>Passivation:</strong> sent out at ${usdCents(e.passivation.perPartCents)} a part with a
      ${usdCents(e.passivation.lotChargeCents)} lot minimum, marked up ${pctBps(e.outsideServiceMarkupBps)}.
      The aluminum block ships as machined.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and on what is bought (the
      end mills), none on labor (the shop rates are taken to hold the margin already); a
      ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">What changes with the material. Minutes a block are rounded up to the hundredth and the tool wear up to the cent, as typed into the quote.</caption>
        <thead><tr><th scope="col">Input</th>${all.map((m) => html`<th scope="col">${m.material.short}</th>`)}</tr></thead>
        <tbody>
          <tr><th scope="row">Blank weight, lb</th>${all.map((m) => html`<td>${m.blankWeightLb.toFixed(3)}</td>`)}</tr>
          <tr><th scope="row">Bar a lb</th>${all.map((m) => html`<td>${usdCents(m.material.pricePerLbCents)}</td>`)}</tr>
          <tr><th scope="row">Roughing, cu in a min</th>${all.map((m) => html`<td>${m.material.roughIn3PerMin}</td>`)}</tr>
          <tr><th scope="row">Finishing feed, in a min</th>${all.map((m) => html`<td>${m.material.finishInPerMin}</td>`)}</tr>
          <tr><th scope="row">Cutting minutes</th>${all.map((m) => html`<td>${m.plan.cutMinutes.toFixed(2)}</td>`)}</tr>
          <tr><th scope="row">Mill minutes a block</th>${all.map((m) => html`<td>${m.plan.minutesPerPart.toFixed(2)}</td>`)}</tr>
          <tr><th scope="row">End mill lasts, cutting min</th>${all.map((m) => html`<td>${m.material.toolLifeMinutes}</td>`)}</tr>
          <tr><th scope="row">End mill wear a block</th>${all.map((m) => html`<td>${usdCents(m.plan.toolPerPartCents)}</td>`)}</tr>
          <tr><th scope="row">Setup, min</th>${all.map((m) => html`<td>${m.material.setupMinutes}</td>`)}</tr>
          <tr><th scope="row">Deburr, min a block</th>${all.map((m) => html`<td>${m.material.deburrMinutes}</td>`)}</tr>
          <tr><th scope="row">Passivated</th>${all.map((m) => html`<td>${m.material.passivated ? "yes" : "no"}</td>`)}</tr>
        </tbody>
      </table>
    </div>
    <p>In 304, for example: ${s304.plan.removedIn3.toFixed(2)} cu in ÷ ${m304.roughIn3PerMin} =
    ${s304.plan.roughMinutes.toFixed(3)} min roughing, ${e.finishPathIn} in ÷ ${m304.finishInPerMin} in a
    min = ${s304.plan.finishMinutes.toFixed(3)} min finishing, plus ${e.nonCutMinutes} min =
    ${s304.plan.minutesExact.toFixed(3)}, typed as ${s304.plan.minutesPerPart.toFixed(2)} min a block;
    end mill wear ${usdCents(m304.toolCents)} × ${s304.plan.cutMinutes.toFixed(3)} ÷
    ${m304.toolLifeMinutes} = ${usdCents(s304.plan.toolPerPartCents)} a block.</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The block at ${qty(qMid)}, one column per material. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${all.map((m) => html`<th scope="col">${m.material.short}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${all.map((m) => html`<td>${cell(mid(m))}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Price each at every break, and line total.</caption>
        <thead><tr><th scope="col">Material</th>${e.quantities.map((q) => html`<th scope="col">${qty(q)} ${plural(q)}</th>`)}</tr></thead>
        <tbody>
          ${all.map(
            (m) =>
              html`<tr><th scope="row">${m.material.short}</th>${m.quotes.map((q) => html`<td>${usdCents(q.break.unitPriceCents)} each, ${usdCents(q.break.totalCents)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>

    <p>What the tables show:</p>
    <ul>
      <li><strong>No flat multiplier.</strong> The 304 block's line total is
      ${ratio304.map((x) => x.toFixed(2)).join(", ")} times the aluminum one at ${qty(qSmall)},
      ${qty(qMid)} and ${qty(qLarge)}. A shop that prices stainless as "aluminum × 3" is wrong in a
      different direction at each break, and on another part the ratio could be far from 3.</li>
      <li><strong>The end mills are a real line.</strong> In 304 the end mill wear is
      ${usdCents(s304.plan.toolPerPartCents)} a block against ${usdCents(al.plan.toolPerPartCents)} in
      aluminum, about ${Math.round(toolShare304)}% of the cost at ${qty(qMid)}. Left off, it comes
      straight out of the margin on every part.</li>
      <li><strong>303 is worth asking about.</strong> The same block in 303 is
      ${usdCents(s303.quotes[1]?.break.unitPriceCents ?? 0)} each at ${qty(qMid)} against
      ${usdCents(mid(s304).unitPriceCents)} in 304; 304 costs
      ${ratio303.map((x) => `${Math.round((x - 1) * 100)}%`).join(", ")} more at the three breaks. If the
      part is not welded and the customer's corrosion needs allow it, ask before you quote; never
      substitute a grade without the customer's written approval.</li>
      <li><strong>316 is the bar.</strong> Here 316 cuts a little slower than 304, but most of the
      difference at ${qty(qLarge)} is the bar: ${usdCents(s316.quotes[2]?.break.materialCents ?? 0)}
      against ${usdCents(s304.quotes[2]?.break.materialCents ?? 0)}. Re-quote 316 when the bar price
      moves.</li>
      <li><strong>The passivation lot minimum is the small order's problem.</strong> At ${qty(qSmall)}
      and ${qty(qMid)} blocks the ${usdCents(e.passivation.lotChargeCents)} minimum is the whole
      passivation charge; only at ${qty(qLarge)} does the per-part price take over.</li>
    </ul>

    <h2>Mistakes that lose money on stainless jobs you win</h2>
    <ul>
      <li><strong>Aluminum times a number.</strong> The ratio moves with the quantity, the part's shape
      and the grade; build the stainless quote from its own minutes, tools and bar.</li>
      <li><strong>One "stainless" rate for every grade.</strong> 303 cuts differently from 304 and 316;
      time each grade from your own jobs.</li>
      <li><strong>Tool wear left off.</strong> End mills, drills and taps wear much faster in 304 and
      316. Price the wear by the cutting minute, as above.</li>
      <li><strong>Light, rubbing cuts.</strong> Work-hardening grades punish a tool that dwells or rubs;
      a program written for aluminum feeds can burn tools and parts. Check the program before you trust
      its cycle time.</li>
      <li><strong>Passivation and certs forgotten.</strong> An outside passivation has a lot minimum and
      adds days; a material cert or a passivation cert may be asked for as well. Put them on the
      quote.</li>
      <li><strong>Swapping the grade.</strong> Quoting 303 because it is cheaper to cut when the drawing
      says 304 ships a non-conforming part; ask first, in writing.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not compute removal rates, tool life or machinability: you type the minutes a
    part as an operation on your mill, as above, and can quote the block once per grade to compare.
    What it does: each quote line carries the bar from your rate card priced by the pound with its
    minimum, the mill and the bench each at its own rate, passivation as an outside service with its
    lot minimum and its own markup, and the tool wear as a bought cost a part. Every quantity break
    follows, every figure showing the rate it came from, and a line missing a time or a material is
    blocked rather than priced as if it were free. Every material above is priced to the cent the app
    gives for the same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>The finish after machining:
    <a class="link" href="${href(ctx, "/how-to-quote-passivation")}">how to quote passivation</a>; the
    bar and its minimum:
    <a class="link" href="${href(ctx, "/machining-material-cost")}">machining material cost</a>; the
    whole machining quote:
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote CNC machining</a>;
    cycle times:
    <a class="link" href="${href(ctx, "/how-to-estimate-cnc-machining-time")}">how to estimate CNC
    machining time</a>; where the setup is spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering, metallurgical or financial advice, and the bar prices, removal rates, feeds, tool
    lives, times, prices and rates in it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next stainless job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches machine shops make about brass ("how to quote brass machining", "brass
 * machining cost", "C360 vs 12L14", "brass vs steel turned parts cost", "brass chip scrap value").
 * Method plus one made-up turned fitting quoted in 12L14 (zinc plated by a vendor) and C360 brass (as
 * machined) at three quantities: lathe minutes from surface speed and feed, parts per bar, whole bars,
 * the plating lot minimum, priced in ./brass-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-brass-example.test.ts), with the quantity where brass stops being
 * the cheaper quote, the bar's share of the brass price, and the chips the app does not net off. No
 * industry figures.
 */
export function brassGuidePage(ctx: RenderContext): Html {
  const e = BRASS_EXAMPLE;
  const [steel, brass] = priceBrassExample(e);
  if (!steel || !brass) throw new Error("the brass guide example quotes two materials");
  const [qSmall, qMid, qLarge] = e.quantities;
  if (qSmall === undefined || qMid === undefined || qLarge === undefined)
    throw new Error("the brass guide example quotes three quantities");
  const ratios = brassToSteel(e);
  const from = brassDearerFrom(e);
  if (from === null) throw new Error("the brass guide example has a crossover");
  const chips = brassChips(e);
  const mSteel = fittingMaterial(e, "steel12l14");
  const mBrass = fittingMaterial(e, "brassC360");
  const plating = mSteel.plating;
  if (!plating) throw new Error("the steel fitting is plated");
  const qty = (q: number) => q.toLocaleString("en-US");
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const pctBps = (bps: number) => `${bps / 100}%`;
  const both = [steel, brass];
  const latheRate = e.machines[e.lathe]?.hourlyRateCents ?? 0;
  const benchRate = e.machines[e.bench]?.hourlyRateCents ?? 0;
  const brk = (r: typeof steel, i: number): TurnBreak => {
    const b = r.turning.breaks[i];
    if (!b) throw new Error("a break per quantity");
    return b;
  };
  const lines: [string, (b: TurnBreak) => string][] = [
    ["Bar (whole bars)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Zinc plating (sent out)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Minimum line top-up", (b) => usdCents(b.minimumAdjustmentCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const barShare = (i: number) =>
    Math.round((brk(brass, i).materialCents / brk(brass, i).costCents) * 100);
  const gapLarge = brk(brass, 2).totalCents - brk(steel, 2).totalCents;
  const chipLarge = chips.chipValueCents[2] ?? 0;
  const brassCut = brass.turning.cuts;
  const steelCut = steel.turning.cuts;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote brass machining</h1>
    <p class="lead">Free-machining brass is the fastest metal most lathes cut, and one of the dearest
    bars a shop buys by the foot. So a brass quote turns on a question a steel quote rarely asks: how
    much of the price is the bar? Here is the method, one worked fitting quoted in C360 brass and in
    12L14 steel at ${qty(qSmall)}, ${qty(qMid)} and ${qty(qLarge)} ${plural(qLarge)}, the quantity
    where brass stops being the cheaper quote, and what the chips are worth.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the alloy and the finish off the drawing.</strong> C360 (free-cutting brass), a
      lead-free alloy, or "brass" with no number; any plating, passivation or cleanliness note; any
      thread gauge or pressure test. A lead-free callout (for drinking-water parts, for example) is a
      different bar that cuts differently: price the alloy the drawing calls.</li>
      <li><strong>Count the parts in a bar.</strong> Parts a bar = (bar length − the remnant the feeder
      cannot use) ÷ (part length + the part-off and facing allowance), rounded down. Brass is bought and
      priced by the bar, so whole bars are what the quote carries.</li>
      <li><strong>Time the lathe in this alloy.</strong> rpm = surface speed × 12 ÷ (π × diameter);
      minutes a pass = length ÷ (feed a rev × rpm); roughing passes = radial stock ÷ depth of cut. Use
      the speeds and feeds you run in brass on this machine, not steel's numbers.</li>
      <li><strong>Price the bar at today's price.</strong> In brass the bar can be close to half the cost;
      a bar price from last quarter can be wrong by more than your margin.</li>
      <li><strong>Add only the finishing the part needs.</strong> A brass part often ships as machined;
      the same part in steel usually goes out for plating, with the vendor's lot minimum.</li>
      <li><strong>Price every quantity, and decide about the chips.</strong> The cheaper material can
      change with the quantity. Brass turnings are sold back as scrap; whether that money stays with
      the shop or comes off the price is a decision, so make it on purpose.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A fitting body turned from ${e.barDiameterIn} in round bar on a CNC lathe with a bar feeder:
    faced, roughed and finished to ${e.finishDiameterIn} in over ${e.turnLengthIn} in, parted off at
    ${e.partLengthIn} in, then deburred, inspected and bagged. The bar is bought in
    ${e.barLengthIn / 12} ft lengths with a ${e.barRemnantIn} in remnant and a ${e.cutAllowanceIn} in
    cut allowance a part, so a bar makes ${brass.turning.partsPerBar} ${plural(2)} in either metal;
    ${pctBps(e.falloutBps)} fallout is started on top. <strong>Every number here is made up to show the
    arithmetic</strong>; they are not typical bar prices, speeds, feeds, plating prices, scrap prices
    or shop rates for any alloy, machine or region. Use your own drawing and your own times.</p>
    <ul>
      <li><strong>Machines:</strong> the ${e.machines[e.lathe]?.name ?? ""} at ${usdCents(latheRate)}
      an hour, the bench at ${usdCents(benchRate)} an hour.</li>
      <li><strong>Plating:</strong> the steel fitting is zinc plated by a vendor at
      ${usdCents(plating.perPartCents)} a part with a ${usdCents(plating.lotChargeCents)} lot minimum,
      marked up ${pctBps(e.outsideServiceMarkupBps)}. The brass fitting ships as machined.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on the bar, none on labor (the shop
      rates are taken to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per
      line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">What changes with the material. Lathe minutes a part are rounded up to the hundredth, as typed into the quote.</caption>
        <thead><tr><th scope="col">Input</th>${both.map((m) => html`<th scope="col">${m.material.short}</th>`)}</tr></thead>
        <tbody>
          <tr><th scope="row">Bar a foot</th>${both.map((m) => html`<td>${usdCents(m.material.pricePerFootCents)}</td>`)}</tr>
          <tr><th scope="row">Roughing, sfm / in a rev</th>${both.map((m) => html`<td>${m.material.roughSfm} / ${m.material.roughIprIn}</td>`)}</tr>
          <tr><th scope="row">Finishing, sfm / in a rev</th>${both.map((m) => html`<td>${m.material.finishSfm} / ${m.material.finishIprIn}</td>`)}</tr>
          <tr><th scope="row">Part-off, sfm / in a rev</th>${both.map((m) => html`<td>${m.material.partOffSfm} / ${m.material.partOffIprIn}</td>`)}</tr>
          <tr><th scope="row">Lathe minutes a part</th>${both.map((m) => html`<td>${m.turning.cycleMinutes.toFixed(2)}</td>`)}</tr>
          <tr><th scope="row">Lathe setup, min</th>${both.map((m) => html`<td>${m.material.latheSetupMinutes}</td>`)}</tr>
          <tr><th scope="row">Deburr, inspect, bag, min a part</th>${both.map((m) => html`<td>${m.material.deburrMinutes}</td>`)}</tr>
          <tr><th scope="row">Plated</th>${both.map((m) => html`<td>${m.material.plating ? "yes, sent out" : "no"}</td>`)}</tr>
        </tbody>
      </table>
    </div>
    <p>In brass, for example: rough at ${mBrass.roughSfm} sfm on the ${e.barDiameterIn} in bar is
    ${Math.round(brassCut[1]?.rpm ?? 0).toLocaleString("en-US")} rpm; ${brassCut[1]?.passes ?? 0}
    passes of ${e.turnLengthIn} in at ${mBrass.roughIprIn} in a rev take
    ${(brassCut[1]?.minutes ?? 0).toFixed(3)} min. All four cuts plus ${e.handlingMinutesPerPart} min
    of indexing, rapids and bar pull come to ${brass.turning.cycleMinutesExact.toFixed(3)} min, typed
    as ${brass.turning.cycleMinutes.toFixed(2)} min a part, against
    ${steel.turning.cycleMinutes.toFixed(2)} in 12L14 (roughing alone
    ${(steelCut[1]?.minutes ?? 0).toFixed(3)} min at ${mSteel.roughSfm} sfm).</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The fitting at each quantity, steel then brass. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${e.quantities.map((q) => html`<th scope="col">${qty(q)}: 12L14</th><th scope="col">${qty(q)}: C360</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${e.quantities.map((_, i) => html`<td>${cell(brk(steel, i))}</td><td>${cell(brk(brass, i))}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>

    <p>What the tables show:</p>
    <ul>
      <li><strong>Brass can be the cheaper quote.</strong> The brass line total is
      ${ratios.map((x) => x.toFixed(2)).join(", ")} times the steel one at ${qty(qSmall)},
      ${qty(qMid)} and ${qty(qLarge)}. On short runs the steel part carries the plating lot minimum
      and slower lathe minutes; the brass part carries only a dearer bar. At ${qty(qSmall)} the brass
      line is held up by the ${usdCents(e.minimumLineCents)} line minimum, and is still lower.</li>
      <li><strong>Where it turns.</strong> Priced one quantity at a time, brass is the dearer quote from
      ${qty(from)} ${plural(from)} on: the lot minimum is spread thinner with every part, while the
      bar's extra cost is paid again on every part.</li>
      <li><strong>The bar is the brass quote.</strong> The bar is ${barShare(0)}%, ${barShare(1)}% and
      ${barShare(2)}% of the brass cost at the three quantities, against
      ${Math.round((brk(steel, 2).materialCents / brk(steel, 2).costCents) * 100)}% for steel at
      ${qty(qLarge)}. A move in the brass price moves the whole quote; date the bar price on every
      brass quote and re-price before you accept a blanket order.</li>
      <li><strong>Whole bars matter at small quantities.</strong> ${qty(qSmall)} ${plural(qSmall)}
      (${chips.starts[0]} started) take ${brass.turning.bars[0]} bar; ${qty(qMid)} take
      ${brass.turning.bars[1]} and ${qty(qLarge)} take ${brass.turning.bars[2]}. Charging the length
      used instead of whole bars only works if the rest of the bar really goes on another job.</li>
    </ul>

    <h2>The chips</h2>
    <p>Each fitting uses ${barVolumePerPartIn3(e).toFixed(3)}
    cu in of bar and leaves ${partVolumeIn3(e).toFixed(3)}
    cu in as the part, so at brass's density (about ${BRASS_LB_PER_IN3} lb a cu in) it makes
    ${chips.chipLbPerPart.toFixed(3)} lb of turnings. At a made-up ${usdCents(e.chipPricePerLbCents)} a
    lb from a scrap dealer, that is:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Brass turnings at each quantity, fallout included. The scrap price is made up.</caption>
        <thead><tr><th scope="col"></th>${e.quantities.map((q) => html`<th scope="col">${qty(q)} ${plural(q)}</th>`)}</tr></thead>
        <tbody>
          <tr><th scope="row">Turnings, lb</th>${chips.chipLb.map((lb) => html`<td>${lb.toFixed(1)}</td>`)}</tr>
          <tr><th scope="row">Worth, at the made-up scrap price</th>${chips.chipValueCents.map((c) => html`<td>${usdCents(c)}</td>`)}</tr>
        </tbody>
      </table>
    </div>
    <p>At ${qty(qLarge)} the brass quote is ${usdCents(gapLarge)} above the steel one, and its chips
    would fetch ${usdCents(chipLarge)}. ${chipLarge > gapLarge ? "A shop that passes the chip money on could quote brass below steel even there; one that keeps it has" : "Even passing the chip money on would not close the gap here; the shop has"}
    a margin the quote does not show. Keep the brass turnings clean and apart from steel chips, or
    they sell as mixed scrap. Neither choice is wrong; just make it knowingly.</p>

    <h2>Mistakes that lose money on brass jobs you win</h2>
    <ul>
      <li><strong>An old bar price.</strong> When the bar is nearly half the quote, a stale price a foot
      is a stale quote. Date it, and re-price long orders.</li>
      <li><strong>Steel's speeds on brass, or brass's speeds on steel.</strong> Time each material from
      your own jobs; a steel cycle time on a brass part overprices it, and the reverse loses money.</li>
      <li><strong>The wrong alloy.</strong> Quoting free-cutting brass when the drawing calls a
      lead-free alloy ships a non-conforming part, and the lead-free bar can cut and cost differently.
      Ask, in writing, before you change anything.</li>
      <li><strong>Plating and tests forgotten.</strong> A plated or passivated brass part, a pressure
      test or a thread gauge on every part are lines on the quote, not surprises after it.</li>
      <li><strong>Chips thrown in the steel hopper.</strong> Mixed with steel, the turnings are worth a
      fraction of what clean brass fetches.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not compute lathe times or machinability: you type the minutes a part as an
    operation on your lathe, worked out as above, and can quote the part once per material to compare.
    It does not net scrap value off a quote either; that stays your decision. What it does: each quote
    line carries the bar from your rate card priced by the foot, with the bar length, the remnant and
    the cut allowance turned into parts a bar and whole bars; the lathe and the bench each at its own
    rate; plating as an outside service with its lot minimum and its own markup; fallout started on
    top. Every quantity break follows, every figure showing the rate it came from, and a line missing a
    time or a material is blocked rather than priced as if it were free. Both materials above are
    priced to the cent the app gives for the same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>The lathe arithmetic in full:
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to quote CNC turning</a>; small
    brass parts on a sliding-head lathe:
    <a class="link" href="${href(ctx, "/how-to-quote-swiss-machining")}">how to quote Swiss
    machining</a>; the steel part's plating:
    <a class="link" href="${href(ctx, "/how-to-quote-plating")}">how to quote plating</a>; the bar and its
    price: <a class="link" href="${href(ctx, "/machining-material-cost")}">machining material cost</a>
    and <a class="link" href="${href(ctx, "/material-price-tracking")}">material price tracking</a>;
    other materials: <a class="link" href="${href(ctx, "/how-to-quote-stainless-steel-machining")}">how
    to quote stainless steel machining</a> and
    <a class="link" href="${href(ctx, "/how-to-quote-titanium-machining")}">how to quote titanium
    machining</a>; where the setup is spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering, metallurgical, environmental or financial advice, and the bar prices, speeds, feeds,
    times, plating and scrap prices and rates in it are made up. Check every quote before you send
    it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next brass job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches machine shops make about threads ("how to quote tapped holes", "cost
 * per tapped hole", "tapping vs thread milling", "thread milling cycle time", "broken tap cost"). Method
 * plus one made-up 17-4 stainless manifold block with 24 blind 1/4-20 holes threaded two ways on the
 * same machining center: rigid tapped (time in and out from the pitch, tap wear, the chance a broken tap
 * scraps the block typed as fallout) or thread milled (the helix of one orbit and the arcs in and out at
 * the cutter's centre feed, thread mill wear, a longer setup to prove the first hole), priced in
 * ./tapping-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-tapping-example.test.ts), with the quantity from which tapping
 * stays cheaper and the machining a block needs before thread milling pays. No industry figures are
 * quoted.
 */
export function tappingGuidePage(ctx: RenderContext): Html {
  const e = TAP_EXAMPLE;
  const r = priceTappingExample(e);
  const t = e.tap;
  const m = e.mill;
  const [tSmall, tMid, tLarge] = r.tapped;
  const [mSmall, mMid, mLarge] = r.milled;
  const from = tapPaysFrom(e);
  const midQ = e.quantities[1] ?? 0;
  const largeQ = e.quantities[2] ?? 0;
  const millMidFrom = threadMillPaysFromMinutes(e, midQ);
  const millLargeFrom = threadMillPaysFromMinutes(e, largeQ);
  if (
    !tSmall ||
    !tMid ||
    !tLarge ||
    !mSmall ||
    !mMid ||
    !mLarge ||
    from === null ||
    millMidFrom === null ||
    millLargeFrom === null ||
    mSmall.break.totalCents >= tSmall.break.totalCents ||
    tMid.break.totalCents >= mMid.break.totalCents ||
    tLarge.break.totalCents >= mLarge.break.totalCents ||
    millMidFrom <= e.machining.cycleMinutesPerPart
  )
    throw new Error(
      "the tapping guide example: thread milling wins the short lot, tapping the others",
    );
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const qty = (q: number) => q.toLocaleString("en-US");
  const rate = e.machines[e.threadMachine]?.hourlyRateCents ?? 0;
  const tapEach = (r.tap.minutesPerPart / 60) * rate + r.tap.toolPerPartCents;
  const millEach = (r.mill.minutesPerPart / 60) * rate + r.mill.toolPerPartCents;
  const extraSetupCents = ((m.setupMinutes - t.setupMinutes) / 60) * rate;
  const tpi = Math.round(1 / e.pitchIn);
  const lines: [string, (b: TapBreak) => string][] = [
    ["Blocks started", (b) => qty(b.starts)],
    ["Material (plate)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Bought (tool wear)", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (caption: string, quotes: readonly TapQuote[], threadMinutes: number) =>
    html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${quotes.map((q) => html`<th scope="col">${qty(q.break.quantity)} ${plural(q.break.quantity)}</th>`)}</tr></thead>
        <tbody>
          <tr><th scope="row">Threading minutes a block</th>${quotes.map(() => html`<td>${threadMinutes.toFixed(2)}</td>`)}</tr>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${quotes.map((q) => html`<td>${cell(q.break)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote tapped holes</h1>
    <p class="lead">A tapped hole looks like seconds of work, and it usually is, until a tap breaks in a
    blind hole at the end of the cycle and takes the whole part with it. Thread milling is slower a hole
    and the tool costs more, but a broken thread mill comes out of the hole. Here is the method, one
    worked block quoted both ways at ${qty(tSmall.break.quantity)}, ${qty(tMid.break.quantity)} and
    ${qty(tLarge.break.quantity)} ${plural(tLarge.break.quantity)}, which way wins and why, and the
    mistakes that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the threads off the drawing.</strong> Size and pitch, class (2B, 3B, 6H), depth
      of full thread, through or blind, the drill depth below it, the material and hardness, and any
      inserts, gauging or plating the threads must still fit after.</li>
      <li><strong>Choose the tool you will run.</strong> A cut tap, a form tap (no chips, a larger tap
      drill, only in materials that form) or a thread mill. Blind holes in tough material, large
      threads, threads close to the bottom and parts with a lot of machining in them are where shops
      reach for the thread mill.</li>
      <li><strong>Time the tap.</strong> A rigid tap feeds one pitch a revolution, so feed = rpm × pitch.
      Minutes a hole = depth ÷ feed in, the same out at the spindle's retract multiple, plus the move
      to the hole and the reverse at the bottom. Multiply by the holes and add the tool change.</li>
      <li><strong>Time the thread mill.</strong> The cutter's centre orbits a circle the thread's major
      diameter less the cutter's. One orbit of helix = √((π × orbit diameter)² + pitch²), plus the arcs in
      and out. The feed at the centre is the feed at the edge (chip load × flutes × rpm) × orbit diameter
      ÷ major diameter, so a small orbit is slow. A thread mill with a form as long as the thread cuts it
      in one orbit; a single-profile mill needs one orbit a pitch.</li>
      <li><strong>Price the tools and the scrap.</strong> Tool wear a part = the tool's price × holes a
      part ÷ holes a tool. A tap that breaks in a blind hole usually scraps the part: with a chance a
      hole, the chance a part is scrapped = 1 − (1 − the chance a hole)<sup>holes</sup>. Type it as
      fallout, so the quote starts enough parts to ship the quantity.</li>
      <li><strong>Quote every quantity both ways.</strong> The thread mill's setup is paid once a lot,
      its extra minutes on every part, and the tap's scrap in whole spare parts. Repeat the sum at each
      break and quote the way you will run.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A manifold block in ${e.materialName}, milled from a ${e.blank.lengthIn} × ${e.blank.widthIn} ×
    ${e.blank.thicknessIn} in blank, with ${e.holes} blind ${e.threadLabel} holes, ${e.threadDepthIn} in
    of full thread each. <strong>Every number here is made up to show the arithmetic</strong>; they are
    not typical speeds, feeds, chip loads, tool lives, breakage rates, tool prices or rates for any
    machine, tool, material or region. Use your own drawing and your own times.</p>
    <ul>
      <li><strong>Material:</strong> the blank at ${e.densityLbPerIn3} lb/cu in is
      ${r.blankWeightLb.toFixed(3)} lb, at ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)}
      for the saw cut, with a ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>${machineName(e.machining.machine)}:</strong> ${rateOf(e.machining.machine)} an hour,
      ${e.machining.setupMinutes} min setup and ${e.machining.cycleMinutesPerPart} min a block to mill six
      sides, drill the ports and the tap drills and chamfer the holes. Both routes.</li>
      <li><strong>${machineName(e.finish.machine)}:</strong> ${rateOf(e.finish.machine)} an hour,
      ${e.finish.cycleMinutesPerPart} min a block to deburr, gauge every thread go/no-go and pack. Both
      routes.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and on what is bought (the
      taps and thread mills), none on labor (the shop rates are taken to hold the margin already); a
      ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>

    <h3>Route 1: rigid tap</h3>
    <ul>
      <li><strong>Feed:</strong> ${qty(t.rpm)} rpm × 1/${tpi} in a revolution =
      ${r.tap.feedInPerMin.toFixed(0)} in/min.</li>
      <li><strong>A hole:</strong> ${e.threadDepthIn} ÷ ${r.tap.feedInPerMin.toFixed(0)} =
      ${r.tap.inMinutes.toFixed(4)} min in, ${r.tap.outMinutes.toFixed(4)} min out at ${t.retractMultiple}×,
      plus ${t.moveMinutesPerHole} min to move and reverse = ${r.tap.holeMinutes.toFixed(4)} min.</li>
      <li><strong>Threading time:</strong> ${e.holes} × ${r.tap.holeMinutes.toFixed(4)} +
      ${e.toolChangeMinutes} min tool change = ${r.tap.minutesExact.toFixed(3)}, typed as
      ${r.tap.minutesPerPart.toFixed(2)} min a block at ${rateOf(e.threadMachine)} an hour, about
      ${usdCents(Math.round((r.tap.minutesPerPart / 60) * rate))} a block, plus ${t.setupMinutes} min to
      set the tap holder and gauge a first hole.</li>
      <li><strong>Tap wear:</strong> a tap at ${usdCents(t.toolCents)} threads ${qty(t.holesPerTool)}
      holes: ${usdCents(t.toolCents)} × ${e.holes} ÷ ${qty(t.holesPerTool)} =
      ${usdCents(r.tap.toolPerPartCents)} a block.</li>
      <li><strong>Broken taps:</strong> say one tap in ${qty(t.breakOneInHoles)} holes breaks and
      scraps the block. With ${e.holes} holes a block: 1 − (1 − 1/${qty(t.breakOneInHoles)})<sup>${e.holes}</sup>
      = ${(r.tap.partScrapChance * 100).toFixed(2)}%, typed as ${pctBps(r.tap.falloutBps)} fallout.</li>
    </ul>

    <h3>Route 2: thread mill</h3>
    <ul>
      <li><strong>The orbit:</strong> a ${m.cutterIn} in thread mill in a ${e.majorIn} in thread
      orbits a ${r.mill.orbitDiameterIn.toFixed(2)} in circle, ${r.mill.orbitIn.toFixed(4)} in round.
      One orbit of helix, rising one pitch: √(${r.mill.orbitIn.toFixed(4)}² + ${e.pitchIn}²) =
      ${r.mill.helixIn.toFixed(4)} in, plus ${r.mill.arcsIn.toFixed(4)} in of arcs in and out =
      ${r.mill.pathIn.toFixed(4)} in a hole. Its form covers the ${e.threadDepthIn} in of thread, so one
      orbit does; a single-profile mill would need ${r.mill.singleProfileOrbits}.</li>
      <li><strong>Feed:</strong> ${m.chipLoadIn} in a flute × ${m.flutes} flutes × ${qty(m.rpm)} rpm =
      ${r.mill.edgeFeedInPerMin.toFixed(1)} in/min at the edge, × ${r.mill.orbitDiameterIn.toFixed(2)} ÷
      ${e.majorIn} = ${r.mill.centreFeedInPerMin.toFixed(3)} in/min at the centre.</li>
      <li><strong>Threading time:</strong> ${r.mill.pathIn.toFixed(4)} ÷ ${r.mill.centreFeedInPerMin.toFixed(3)}
      = ${r.mill.cutMinutes.toFixed(4)} min cutting + ${m.moveMinutesPerHole} min to move, plunge and
      retract = ${r.mill.holeMinutes.toFixed(4)} min a hole; × ${e.holes} + ${e.toolChangeMinutes} min =
      ${r.mill.minutesExact.toFixed(3)}, typed as ${r.mill.minutesPerPart.toFixed(2)} min a block, about
      ${usdCents(Math.round((r.mill.minutesPerPart / 60) * rate))}, plus ${m.setupMinutes} min to prove
      the program on a first hole with the gauges and set the diameter offset.</li>
      <li><strong>Thread mill wear:</strong> a thread mill at ${usdCents(m.toolCents)} threads
      ${qty(m.holesPerTool)} holes: ${usdCents(m.toolCents)} × ${e.holes} ÷ ${qty(m.holesPerTool)} =
      ${usdCents(r.mill.toolPerPartCents)} a block. No fallout: a thread mill that breaks is smaller than
      the hole, comes out, and the hole is re-run.</li>
    </ul>
    ${table("The made-up block rigid tapped. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.tapped, r.tap.minutesPerPart)}
    ${table("The same block thread milled. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.milled, r.mill.minutesPerPart)}

    <p>What the tables show:</p>
    <ul>
      <li><strong>The tap is cheaper a block before scrap.</strong> Tapping spends about
      ${usdCents(Math.round(tapEach))} a block on machine time and taps; thread milling about
      ${usdCents(Math.round(millEach))}, and its setup about ${usdCents(Math.round(extraSetupCents))} more
      a lot.</li>
      <li><strong>On a short lot the spare block decides it.</strong> ${pctBps(r.tap.falloutBps)} of
      ${qty(tSmall.break.quantity)} blocks still means starting ${qty(tSmall.break.starts)}, a whole
      block with ${e.machining.cycleMinutesPerPart} minutes of milling in it, so thread milling wins at
      ${qty(mSmall.break.quantity)}: ${usdCents(mSmall.break.unitPriceCents)} each against
      ${usdCents(tSmall.break.unitPriceCents)}.</li>
      <li><strong>From ${qty(from)} blocks tapping stays cheaper.</strong> At ${qty(tMid.break.quantity)},
      ${usdCents(tMid.break.unitPriceCents)} each tapped against ${usdCents(mMid.break.unitPriceCents)}
      thread milled; at ${qty(tLarge.break.quantity)}, ${usdCents(tLarge.break.unitPriceCents)} against
      ${usdCents(mLarge.break.unitPriceCents)}. Below ${qty(from)} the winner flips back and forth, as
      each spare block lands on a few quantities at once: price both.</li>
      <li><strong>The more a block is worth, the sooner thread milling pays.</strong> The same holes in a
      block with ${millMidFrom} minutes of milling instead of ${e.machining.cycleMinutesPerPart} make
      thread milling the cheaper route at ${qty(midQ)} blocks; at ${qty(largeQ)}, from ${millLargeFrom}
      minutes. A broken tap scraps everything already machined, so the price of scrap grows with the
      part.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Pricing a tapped hole as seconds and nothing else.</strong> The move, the reverse,
      the tool change, the tap and the gauging are all real, and ${e.holes} holes add up.</li>
      <li><strong>Leaving out the broken tap.</strong> In blind holes in tough material it is the line
      that decides the route, and on a short lot it is a whole extra part to start.</li>
      <li><strong>Timing a thread mill from the edge feed.</strong> The machine feeds the cutter's centre,
      and in a small thread the centre moves much slower than the edge.</li>
      <li><strong>Forgetting the thread mill's prove-out.</strong> The first hole gauged and the diameter
      offset set are paid once a lot, and on a short run they matter.</li>
      <li><strong>Gauging nothing.</strong> Threads that fail the go/no-go at the customer come back
      after everything else is done; time the gauging in the finish.</li>
      <li><strong>One breakage rate for every job.</strong> Material, hardness, hole depth, a blind
      bottom and the tap's condition change it; keep your own count of taps broken a hundred holes.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>From a STEP file, with the threaded hole sizes ticked and your seconds per tapped hole, ${SITE_NAME}
    adds a tapping time to the routing. It does not work out tap feeds, helix paths, thread mill feeds,
    tool wear or breakage odds: you type the threading minutes a block as an operation on your machining
    center, the tool wear as a bought cost a part, and the scrap chance as fallout, as above, and can
    quote the block twice to compare. What it
    does: each quote line carries the plate from your rate card priced by the pound with its minimum,
    the machining center and bench each at its own rate, and the parts started to cover the fallout.
    Every quantity break follows, every figure showing the rate it came from, and a line missing a time
    or a material is blocked rather than priced as if it were free. Both routes above are priced to the
    cent the app gives for the same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>The block around the holes:
    <a class="link" href="${href(ctx, "/how-to-estimate-cnc-machining-time")}">how to estimate CNC
    machining time</a>; outside threads rolled instead of cut:
    <a class="link" href="${href(ctx, "/how-to-quote-thread-rolling")}">how to quote thread rolling</a>;
    threads bought in as inserts:
    <a class="link" href="${href(ctx, "/how-to-quote-hardware-insertion")}">how to quote hardware
    insertion</a>; where the setup is spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the speeds, feeds, chip loads, tool lives, breakage rates,
    times, prices and rates in it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next threaded part this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches job shops and marking shops make ("how to quote laser marking", "laser
 * engraving cost per part", "laser marking pricing", "how to price laser engraving serial numbers",
 * "UID marking cost"). Method plus one made-up batch of customer-supplied anodized housings marked
 * with a part number, a serial and a Data Matrix code: the mark time from a test mark, one part at a
 * time against a fixture plate of several pockets (a door cycle per plate, a load per part, a galvo
 * jump between parts, a last plate that is not full), the plate made once on the mill, the code graded
 * and the serial logged, priced in ./laser-marking-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-laser-marking-example.test.ts), with the quantity where a new plate
 * pays and where a kept one does. No industry figures are quoted.
 */
export function laserMarkingGuidePage(ctx: RenderContext): Html {
  const e = MARKING_EXAMPLE;
  const r = priceLaserMarkingExample(e);
  const m = e.marker;
  const fromNew = plateFrom(e, "plate");
  const fromKept = plateFrom(e, "plateRepeat");
  const [oSmall, oMid, oLarge] = r.single;
  const [pSmall, pMid, pLarge] = r.plate;
  const [kSmall, kMid, kLarge] = r.plateRepeat;
  if (
    !oSmall ||
    !oMid ||
    !oLarge ||
    !pSmall ||
    !pMid ||
    !pLarge ||
    !kSmall ||
    !kMid ||
    !kLarge ||
    fromNew === null ||
    fromKept === null ||
    fromNew < 2 ||
    fromKept < 2
  )
    throw new Error("the laser marking guide example quotes three quantities three ways");
  const before = (q: number, route: "plate" | "plateRepeat") => ({
    plate: markingQuoteRoute(e, q, route).break,
    single: markingQuoteRoute(e, q, "single").break,
  });
  const newBefore = before(fromNew - 1, "plate");
  const newAt = before(fromNew, "plate");
  const keptBefore = before(fromKept - 1, "plateRepeat");
  const keptAt = before(fromKept, "plateRepeat");
  const full = markingQuoteRoute(e, m.pockets, "plate").plan;
  const odd = markingQuoteRoute(e, m.pockets + 1, "plate").plan;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const markerRate = e.machines[m.machine]?.hourlyRateCents ?? 0;
  const fixtureCents = Math.round(
    (e.fixture.minutes / 60) * (e.machines[e.fixture.machine]?.hourlyRateCents ?? 0),
  );
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const qty = (q: number) => q.toLocaleString("en-US");
  const secs = (x: number) => `${Number(x.toFixed(2))} s`;
  const markMin = r.markSeconds / 60;
  const singleExact = m.singleHandlingMinutes + markMin;
  const fullExact = full.markerMinutesExact / m.pockets;
  const markShareSingle = Math.round((markMin / singleExact) * 100);
  const lines: [string, (b: MarkingBreak) => string][] = [
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Up to the line minimum", (b) => usdCents(b.minimumAdjustmentCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (caption: string, quotes: readonly MarkingQuote[]) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${quotes.map((q) => html`<th scope="col">${qty(q.break.quantity)} ${plural(q.break.quantity)}</th>`)}</tr></thead>
        <tbody>
          <tr><th scope="row">Marker minutes a part</th>${quotes.map((q) => html`<td>${q.plan.markerMinutesPerPart.toFixed(2)}</td>`)}</tr>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${quotes.map((q) => html`<td>${cell(q.break)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  const rounding =
    "Each component is rounded to the cent, then summed; the price each is rounded up to the cent.";
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote laser marking</h1>
    <p class="lead">A laser mark takes seconds; the part around it takes most of the minute. Opening the
    door, setting the part in the nest, checking the code and logging the serial is where a marking
    quote is won or lost, and a fixture plate that holds many parts is how the handling comes down.
    Here is the method, one worked job of serialized ${plural(2)} with a Data Matrix code quoted one
    at a time and ${m.pockets} to a plate at ${qty(oSmall.break.quantity)}, ${qty(oMid.break.quantity)}
    and ${qty(oLarge.break.quantity)} parts, the quantity where a new plate pays and where a kept one
    does, and the mistakes that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read what has to be marked.</strong> The drawing or purchase order names the content
      (part number, revision, serial, date code, a logo, a 2D code), the location, the character
      height, and whether each mark must be unique. When it names a marking specification (for US
      defense work that may be unique identification under MIL-STD-130), read it: it says what goes in
      the code and how the mark's quality has to be checked.</li>
      <li><strong>Time the mark from a test mark.</strong> Mark one sample with the real settings; the
      laser software reports the time. Write it as seconds a character for each text line at its height
      and fill, and seconds for each code or logo, so the next job with more characters can be timed
      without a new test.</li>
      <li><strong>Time the handling.</strong> One part at a time is a door cycle, a load and an unload
      for every part. On a fixture plate each part still has to be put in its pocket and taken out, but
      the door opens once a plate and the laser jumps from pocket to pocket.</li>
      <li><strong>Decide whether a plate pays.</strong> A plate is time on the mill and a longer
      setup at the marker; it saves handling on every part. Work out the quantity where it pays, and
      keep the plate: on the repeat order it costs nothing to make.</li>
      <li><strong>Add the work around the mark.</strong> Scanning and grading each code, checking each
      serial against the log, cleaning, masking and packing are timed steps per part. Serial numbers
      need a log the customer can trust, so its time belongs on the quote.</li>
      <li><strong>Quote every quantity, and agree the spares.</strong> Customer-supplied parts cannot be
      remade by the shop. Ask for spares or agree in writing who pays for a part marked wrong, then
      price each break with the route you will run.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partDescription}, sent in by the customer to be laser marked with three things, then each
    code scanned and graded and each serial logged. <strong>Every number here is made up to show the
    arithmetic</strong>; they are not typical marking speeds, handling times, prices or rates for any
    laser, material or region. Use your own.</p>
    <ul>
      ${e.elements.map(
        (el) =>
          html`<li><strong>${el.label}</strong> (${el.sample}): ${
            el.characters === null
              ? `${secs(el.seconds)} from the test mark`
              : `${el.characters} characters × ${secs(el.seconds)} = ${secs(el.characters * el.seconds)}`
          }.</li>`,
      )}
      <li><strong>Mark time:</strong> ${secs(r.markSeconds)} a part, ${markMin.toFixed(3)} min.</li>
      <li><strong>${machineName(m.machine)}:</strong> ${rateOf(m.machine)} an hour. One at a time:
      ${m.singleSetupMinutes} min to set up (job file, focus, test mark, first part checked) and
      ${m.singleHandlingMinutes} min a part to open the door, load, close and unload.</li>
      <li><strong>On a fixture plate of ${m.pockets} pockets:</strong> ${m.plateSetupMinutes} min to set
      up (locate the plate, set each pocket's offset, first plate checked), ${m.plateLoadMinutesPerPart}
      min a part to load and unload its pocket, ${m.plateCycleMinutes} min a plate for the door and the
      plate swap, and ${secs(m.jumpSeconds)} for the laser to jump between parts.</li>
      <li><strong>The plate:</strong> ${e.fixture.minutes} min on the ${machineName(e.fixture.machine).toLowerCase()}
      at ${rateOf(e.fixture.machine)} an hour, ${usdCents(fixtureCents)}, typed as a setup-only operation
      on the first order.</li>
      <li><strong>${machineName(e.verify.machine)}:</strong> ${rateOf(e.verify.machine)} an hour,
      ${e.verify.setupMinutes} min to set up the reader and open the serial log, ${e.verify.minutesPerPart}
      min a part to scan and grade the code and check the serial.</li>
      <li><strong>No fallout and no material:</strong> the parts are the customer's, so nothing is
      bought, and the spares are agreed rather than priced. No markup on labor (the shop rates are taken
      to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>

    <h3>Timing the marker</h3>
    <ul>
      <li><strong>One at a time:</strong> ${m.singleHandlingMinutes} + ${markMin.toFixed(3)} =
      ${singleExact.toFixed(3)} min a part, typed as ${oSmall.plan.markerMinutesPerPart.toFixed(2)}. The
      laser is marking for ${markShareSingle}% of it.</li>
      <li><strong>A full plate:</strong> ${m.plateCycleMinutes} + ${m.pockets} × (${m.plateLoadMinutesPerPart}
      + ${markMin.toFixed(3)}) + ${m.pockets - 1} × ${secs(m.jumpSeconds)} =
      ${full.markerMinutesExact.toFixed(3)} min, ${fullExact.toFixed(3)} min a part, typed as
      ${full.markerMinutesPerPart.toFixed(2)}.</li>
      <li><strong>A plate that is not full:</strong> ${qty(m.pockets + 1)} parts are one full plate and
      one part on its own, which pays a whole door cycle alone: ${odd.markerMinutesPerPart.toFixed(2)} min
      a part against ${full.markerMinutesPerPart.toFixed(2)} for ${qty(m.pockets)}. At
      ${qty(oMid.break.quantity)} parts that is ${pMid.plan.plates} plates; at ${qty(oLarge.break.quantity)},
      ${pLarge.plan.plates}.</li>
    </ul>
    ${table(`The made-up ${plural(2)} marked one at a time. ${rounding}`, r.single)}
    ${table(`The same ${plural(2)} on a new fixture plate, made on this order. ${rounding}`, r.plate)}
    ${table(`The same ${plural(2)} on the plate kept from an earlier order. ${rounding}`, r.plateRepeat)}

    <p>What the tables show:</p>
    <ul>
      <li><strong>The mark is the small part.</strong> ${secs(r.markSeconds)} of marking sits inside
      ${singleExact.toFixed(2)} min at the marker and ${e.verify.minutesPerPart} min at the bench: at
      ${qty(oLarge.break.quantity)} parts one at a time, checking codes and serials is
      ${Math.round((((e.verify.minutesPerPart / 60) * (e.machines[e.verify.machine]?.hourlyRateCents ?? 0) * oLarge.break.starts) / oLarge.break.runCents) * 100)}%
      of the run time.</li>
      <li><strong>A new plate pays from ${qty(fromNew)} parts.</strong> At ${qty(fromNew - 1)} the plate
      and its longer setup are no cheaper (${usdCents(newBefore.plate.totalCents)} on the plate against
      ${usdCents(newBefore.single.totalCents)} one at a time); from ${qty(fromNew)} the plate is cheaper
      (${usdCents(newAt.plate.totalCents)} against ${usdCents(newAt.single.totalCents)}).</li>
      <li><strong>A kept plate pays from ${qty(fromKept)}.</strong> With the plate already on the shelf
      only the longer setup is left to win back: ${usdCents(keptBefore.plate.totalCents)} against
      ${usdCents(keptBefore.single.totalCents)} at ${qty(fromKept - 1)}, ${usdCents(keptAt.plate.totalCents)}
      against ${usdCents(keptAt.single.totalCents)} at ${qty(fromKept)}. A plate made for one order of
      ${qty(oMid.break.quantity)} costs more on that order (${usdCents(pMid.break.totalCents)} against
      ${usdCents(oMid.break.totalCents)}) and saves on every repeat (${usdCents(kMid.break.totalCents)}).</li>
      <li><strong>At volume the gap is handling.</strong> At ${qty(oLarge.break.quantity)} parts the plate
      is ${usdCents(pLarge.break.unitPriceCents)} each, or ${usdCents(kLarge.break.unitPriceCents)} kept,
      against ${usdCents(oLarge.break.unitPriceCents)} one at a time: about
      ${(singleExact - fullExact).toFixed(2)} min of marker a part, ${usdCents(Math.round(((singleExact - fullExact) / 60) * markerRate))}
      at ${usdCents(markerRate)} an hour.</li>
      <li><strong>The minimum binds the short run.</strong> At ${qty(oSmall.break.quantity)} parts one at a
      time the work costs ${usdCents(oSmall.break.costCents)} and the line minimum adds
      ${usdCents(oSmall.break.minimumAdjustmentCents)}; a new plate at that quantity would be
      ${usdCents(pSmall.break.totalCents)}.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Quoting the mark time as the cycle.</strong> The laser software's seconds leave out the
      door, the load and the unload; here those are ${100 - markShareSingle}% of the time at the marker.</li>
      <li><strong>Leaving out the check.</strong> A unique serial and a graded code mean a reader, a log
      and a person on every part. Time it, or the bench works for free.</li>
      <li><strong>Charging the plate to every order, or to none.</strong> Make it once, quote it on the
      first order or as tooling on its own line, and keep it for the repeat.</li>
      <li><strong>Pricing a full-plate time on a quantity that does not fill the plates.</strong> A last
      short plate still pays the door cycle; price the plates you will actually run.</li>
      <li><strong>No spares on customer parts.</strong> A part marked wrong cannot be remade by the shop
      and can cost more than the whole job. Agree spares or the liability before the first mark.</li>
      <li><strong>One speed for every mark.</strong> A deeper engrave, a different material or finish, a
      smaller character or a code on a curved face each change the time; take it from a test mark.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not time laser marks or plan fixture plates: you type the minutes a part as
    operations on your marker, as above, and can quote the job more than once to compare. What it
    does: each quote line can be set to customer-supplied material so nothing is bought, carries the
    marker, the mill and the inspection bench each at its own rate, and applies your line minimum.
    Every quantity break follows, every figure showing the rate it came from, and a line missing a
    time is blocked rather than priced as if it were free. All three routes above are priced to the
    cent the app gives for the same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>Etching the part number while the part is cut:
    <a class="link" href="${href(ctx, "/how-to-quote-laser-cutting")}">how to quote laser cutting</a>;
    the anodize before the mark:
    <a class="link" href="${href(ctx, "/how-to-quote-anodizing")}">how to quote anodizing</a>; the
    fixture as tooling on its own line:
    <a class="link" href="${href(ctx, "/how-to-quote-tooling-and-nre")}">how to quote tooling and
    NRE</a>; the short run:
    <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">how to set a machine shop minimum
    charge</a>; where the setups are spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering, legal or financial advice, and the marking times, handling times, prices and rates in
    it are made up. Check every quote, and the marking specification on the order, before you send
    it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next marking job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches fabrication shops make about rolled shells ("how to quote plate
 * rolling", "plate rolling cost", "developed length of a rolled cylinder", "pre-bending plate
 * ends"). Method plus one made-up A36 shell rolled on a three-roll pyramid roll, its ends handled two
 * ways: pre-bent on the press brake from a blank cut to the developed length, or rolled with the flats
 * left on a longer blank and trimmed off with a track torch; then the seam fit, tacked and welded,
 * rerolled and checked. Priced in ./plate-rolling-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-plate-rolling-example.test.ts), with the quantity where
 * pre-bending becomes the cheaper quote. No industry figures are quoted.
 */
export function plateRollingGuidePage(ctx: RenderContext): Html {
  const e = ROLL_EXAMPLE;
  const r = pricePlateRollingExample(e);
  const from = preBendPaysFrom(e);
  const [bOne, bMid, bLarge] = r.preBentQuotes;
  const [tOne, tMid, tLarge] = r.trimmedQuotes;
  if (!bOne || !bMid || !bLarge || !tOne || !tMid || !tLarge || from === null || from < 2)
    throw new Error("the plate rolling guide example quotes three quantities both ways");
  const bBefore = rollQuoteRoute(e, from - 1, true).break;
  const tBefore = rollQuoteRoute(e, from - 1, false).break;
  const bAt = rollQuoteRoute(e, from, true).break;
  const tAt = rollQuoteRoute(e, from, false).break;
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const qty = (q: number) => q.toLocaleString("en-US");
  const in3 = (x: number) => x.toFixed(3);
  const w = e.weld;
  const rl = e.roll;
  const net = r.preBent.blankLengthIn;
  const extraLb = r.trimmed.blankWeightLb - r.preBent.blankWeightLb;
  const extraPlateCents = Math.round(extraLb * e.pricePerLbCents * (1 + e.scrapBps / 10_000));
  const gap = r.developedLengthIn - r.fromInsideIn;
  const lines: [string, (b: RollBreak) => string][] = [
    ["Material (plate)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Wire and gas", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const table = (caption: string, quotes: readonly RollQuote[]) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${quotes.map((q) => html`<th scope="col">${qty(q.break.quantity)} ${plural(q.break.quantity)}</th>`)}</tr></thead>
        <tbody>
          <tr><th scope="row">Blank length, in</th>${quotes.map((q) => html`<td>${in3(q.blankLengthIn)}</td>`)}</tr>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${quotes.map((q) => html`<td>${cell(q.break)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote plate rolling</h1>
    <p class="lead">A rolled shell is priced long before it reaches the roll: by the blank length you
    cut, by what you do about the flat a three-roll machine leaves at each end, and by the seam you weld
    to close it. Get the developed length wrong and the shell does not close or overlaps; forget the
    ends and you either scrap a flat or pay for a press brake setup you did not quote. Here is the
    method, one worked shell quoted two ways at ${qty(bOne.break.quantity)}, ${qty(bMid.break.quantity)}
    and ${qty(bLarge.break.quantity)}, the quantity where pre-bending starts to pay, and the mistakes that
    lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the shell off the drawing.</strong> Which diameter is given (inside, outside or
      mean), the plate thickness and grade, the shell length along its axis, the seam (one or several,
      and its joint and passes), and the roundness and peaking it is checked to.</li>
      <li><strong>Work out the developed length.</strong> The plate bends about its middle, so the
      flat length is π × the mean diameter, and the mean diameter is the inside diameter plus one
      thickness (or the outside diameter less one). Take off the root gap the seam needs and round up
      to what you mark out.</li>
      <li><strong>Decide what to do about the ends.</strong> A three-roll pyramid roll cannot bend the
      last few inches of the plate, so the shell has a flat at each end. Either pre-bend the ends on the
      press brake (or in the roll itself on a four-roll or a pre-bending machine) and cut the blank to
      the developed length, or add a flat allowance at each end and trim it off after rolling.</li>
      <li><strong>Time the roll.</strong> Load the plate and square it to the rolls, then each pass is the
      blank length at the roll's surface speed plus lowering the top roll, reversing and checking
      against the template. Passes come from your own machine and the plate: time a real shell.</li>
      <li><strong>Time the seam and the finish.</strong> Fit up and tack, then the arc-on time is the
      seam length × weld passes ÷ travel speed, divided by the operator factor for the welder's time.
      Reroll to take out the peaking at the seam, then check the circumference with a pi tape.</li>
      <li><strong>Quote every quantity both ways.</strong> The press brake setup is paid once a lot, and
      the trimmed flats are paid on every shell, so the cheaper route changes with the quantity. Price
      both at each break and quote the one you will run.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A shell in ${e.materialName}: ${e.insideDiameterIn} in inside diameter, ${e.thicknessIn} in
    thick, ${e.shellLengthIn} in long, one longitudinal seam. <strong>Every number here is made up to
    show the arithmetic</strong>; they are not typical speeds, passes, allowances, times, prices or rates
    for any roll, brake, welder, material or region, and nothing here says what a pressure vessel or
    welding code requires. Use your own drawing and your own times.</p>
    <ul>
      <li><strong>Developed length:</strong> π × (${e.insideDiameterIn} + ${e.thicknessIn}) =
      π × ${r.meanDiameterIn} = ${in3(r.developedLengthIn)} in. Less a ${e.rootGapIn} in root gap and
      rounded up to the sixteenth: a ${in3(net)} in blank, ${e.shellLengthIn} in wide.</li>
      <li><strong>Material:</strong> that blank is ${r.preBent.blankWeightLb.toFixed(1)} lb at
      ${e.densityLbPerIn3} lb/cu in, at ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)}
      for the drop, with a ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>${machineName(e.shear.machine)}:</strong> ${rateOf(e.shear.machine)} an hour,
      ${e.shear.setupMinutes} min setup, ${e.shear.cycleMinutesPerPart} min a blank. Both routes.</li>
      <li><strong>${machineName(rl.machine)}:</strong> ${rateOf(rl.machine)} an hour, ${rl.setupMinutes}
      min to set the rolls and prove a first shell; ${rl.loadMinutes} min to load and unload, then
      ${rl.passes} passes, each the blank at ${rl.rollInPerMin} in/min plus ${rl.adjustMinutesPerPass} min
      to adjust and check.</li>
      <li><strong>${machineName(w.machine)}:</strong> ${rateOf(w.machine)} an hour, ${w.setupMinutes} min
      setup. ${e.shellLengthIn} in × ${w.weldPasses} passes ÷ ${w.travelInPerMin} in/min =
      ${r.weld.arcMinutes.toFixed(1)} arc-on min; ÷ ${w.operatorFactor} operator factor plus
      ${w.fitUpMinutes} min fit-up and tack = ${r.weld.minutesPerShell.toFixed(2)} min a shell. Wire and
      gas at ${w.consumableCentsPerArcMinute}¢ an arc-on minute: ${usdCents(r.weld.consumablePerShellCents)}
      a shell.</li>
      <li><strong>After welding:</strong> ${e.reRoll.cycleMinutesPerPart} min back in the roll to take out
      the peaking, ${e.inspect.cycleMinutesPerPart} min on the ${machineName(e.inspect.machine).toLowerCase()}
      at ${rateOf(e.inspect.machine)} an hour. Both routes.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and on wire and gas, none
      on labor (the shop rates are taken to hold the margin already); a ${usdCents(e.minimumLineCents)}
      minimum per line.</li>
    </ul>

    <h3>Route 1: pre-bend the ends on the press brake</h3>
    <ul>
      <li><strong>Blank:</strong> ${in3(r.preBent.blankLengthIn)} in, ${r.preBent.blankWeightLb.toFixed(1)} lb.</li>
      <li><strong>Pre-bend:</strong> ${machineName(e.preBend.machine).toLowerCase()} at
      ${rateOf(e.preBend.machine)} an hour, ${e.preBend.setupMinutes} min to find a die for the radius
      and prove it on a test piece, ${e.preBend.cycleMinutesPerPart} min a shell to bump both ends.</li>
      <li><strong>Roll:</strong> ${rl.loadMinutes} + ${rl.passes} × (${in3(r.preBent.blankLengthIn)} ÷
      ${rl.rollInPerMin} + ${rl.adjustMinutesPerPass}) = ${r.preBent.minutesExact.toFixed(3)} min, typed
      as ${r.preBent.minutesPerShell.toFixed(2)} min a shell.</li>
    </ul>

    <h3>Route 2: roll with the flats on and trim them</h3>
    <ul>
      <li><strong>Blank:</strong> ${in3(net)} + 2 × ${e.flatAllowanceIn} in flat allowance =
      ${in3(r.trimmed.blankLengthIn)} in, ${r.trimmed.blankWeightLb.toFixed(1)} lb:
      ${extraLb.toFixed(1)} lb more plate a shell, about ${usdCents(extraPlateCents)} at cost, that ends up
      as scrap.</li>
      <li><strong>Roll:</strong> ${rl.loadMinutes} + ${rl.passes} × (${in3(r.trimmed.blankLengthIn)} ÷
      ${rl.rollInPerMin} + ${rl.adjustMinutesPerPass}) = ${r.trimmed.minutesExact.toFixed(3)} min, typed
      as ${r.trimmed.minutesPerShell.toFixed(2)} min a shell.</li>
      <li><strong>Trim:</strong> ${machineName(e.trim.machine).toLowerCase()} at ${rateOf(e.trim.machine)}
      an hour, ${e.trim.setupMinutes} min setup, ${e.trim.cycleMinutesPerPart} min a shell to set the
      track and cut off both flats.</li>
    </ul>
    ${table("The made-up shell with its ends pre-bent on the press brake. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.preBentQuotes)}
    ${table("The same shell rolled with the flats on and trimmed. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.", r.trimmedQuotes)}

    <p>What the tables show:</p>
    <ul>
      <li><strong>For one shell, trim.</strong> The press brake setup is most of the difference: one
      shell is ${usdCents(tOne.break.unitPriceCents)} trimmed against ${usdCents(bOne.break.unitPriceCents)}
      pre-bent.</li>
      <li><strong>The flats are paid on every shell.</strong> The extra plate, its markup and the two
      torch cuts come back each time, so the pre-bend setup earns itself back as the quantity grows.</li>
      <li><strong>Pre-bending pays from ${qty(from)} shells.</strong> At ${qty(from - 1)} trimming is still
      cheaper (${usdCents(tBefore.totalCents)} against ${usdCents(bBefore.totalCents)} pre-bent); from
      ${qty(from)} shells pre-bending is cheaper (${usdCents(bAt.totalCents)} against
      ${usdCents(tAt.totalCents)}).</li>
      <li><strong>Close calls are common.</strong> At ${qty(bMid.break.quantity)} the two routes are
      ${usdCents(tMid.break.unitPriceCents)} and ${usdCents(bMid.break.unitPriceCents)} each; at
      ${qty(bLarge.break.quantity)}, pre-bent is ${usdCents(bLarge.break.unitPriceCents)} against
      ${usdCents(tLarge.break.unitPriceCents)}. A die already set for the radius, or a four-roll machine
      that pre-bends in the roll, moves the crossover down to the first shell.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Cutting the blank to the wrong diameter.</strong> π × the inside diameter is
      ${gap.toFixed(3)} in short of this shell's developed length, and π × the outside diameter
      ${gap.toFixed(3)} in long: a gap you fill with weld, or an overlap you cut. Use the mean
      diameter.</li>
      <li><strong>Forgetting the flats.</strong> A blank cut to the developed length and rolled on a
      three-roll machine without a pre-bend comes out with straight ends that will not close round.</li>
      <li><strong>Quoting the arc time as the weld time.</strong> Fit-up, tacking, interpass cleaning and
      repositioning are most of a welder's time; use your own operator factor.</li>
      <li><strong>Leaving out the reroll and the check.</strong> Welding pulls the seam out of round;
      putting the shell back through the roll and checking it with a pi tape is on every shell.</li>
      <li><strong>Ignoring the roll's capacity.</strong> Thicker plate, a tighter diameter or a wider
      blank may need more passes, a hot roll or another shop; check the roll's chart before you
      quote.</li>
      <li><strong>Quoting only one route.</strong> Below the crossover trimming is cheaper; above it
      pre-bending is. Quote the route you will run at that quantity.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not work out developed lengths, passes or crossovers: you type the blank's
    size and the minutes a shell as operations on your shear, brake, roll and welding bay, as above, and
    can quote the shell twice to compare. What it does: each quote line carries the plate from your rate
    card priced by the pound from the blank's size with its minimum, each machine at its own rate, and
    the wire and gas as a bought cost a part. Every quantity break follows, every figure showing the
    rate it came from, and a line missing a time or a material is blocked rather than priced as if it
    were free. Both routes above are priced to the cent the app gives for the same inputs, checked by a
    test in its code. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is
    built</a>.</p>
    <p>The seam in more detail:
    <a class="link" href="${href(ctx, "/how-to-quote-welding")}">how to quote welding and fabrication
    jobs</a>; bent plate and sheet:
    <a class="link" href="${href(ctx, "/how-to-quote-sheet-metal")}">how to quote sheet metal</a>;
    bent tube instead of rolled plate:
    <a class="link" href="${href(ctx, "/how-to-quote-tube-bending")}">how to quote tube bending</a>;
    the blank cut from plate:
    <a class="link" href="${href(ctx, "/how-to-quote-plasma-cutting")}">how to quote plasma cutting</a>;
    where the setup is spread:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">how to set quantity price
    breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, does not say what a pressure vessel or welding code requires, and
    the speeds, passes, allowances, times, prices and rates in it are made up. Check every quote before
    you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next rolled shell this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches laser shops make ("how to quote laser cutting", "laser cutting cost
 * per part", "fiber laser pricing", "nitrogen vs oxygen cutting cost"). Method plus one made-up
 * 10 ga mild steel mounting plate: path length per profile with a lead-in at each pierce, the holes
 * slower than the outside, pierce time, an etched part number, nozzle wear per pierce and assist gas
 * per beam-on minute, the part's share of the sheet, breaking the parts out of their tabs, and an
 * outside powder coat, priced in ./laser-example with oxygen and with nitrogen to the cent the app's
 * costing engine gives (apps/jobshop-quote/test/unit/site-laser-example.test.ts). No industry figures
 * are quoted.
 */
export function laserGuidePage(ctx: RenderContext): Html {
  const e = LASER_EXAMPLE;
  const o2 = priceLaserExample(e, 0);
  const n2 = priceLaserExample(e, 1);
  const [oSmall, oMid, oLarge] = o2.breaks;
  const [nSmall, nMid, nLarge] = n2.breaks;
  if (!oSmall || !oMid || !oLarge || !nSmall || !nMid || !nLarge)
    throw new Error("the laser guide example quotes three quantities");
  const [outside, holes, slot] = e.profiles;
  if (!outside || !holes || !slot) throw new Error("the laser guide example has three profiles");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const laser = e.machines[e.laser.machine];
  const bench = e.machines[e.bench.machine];
  if (!laser || !bench) throw new Error("the laser guide example has a laser and a bench");
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const minutes = (m: number) => `${m.toFixed(2)} min`;
  const laserCents = (r: LaserResult) => Math.round((r.laserMinutes / 60) * laser.hourlyRateCents);
  const benchCents = (r: LaserResult) =>
    Math.round((r.gas.benchMinutesPerPart / 60) * bench.hourlyRateCents);
  const o2Cut = laserCutCostPerPartCents(e, o2);
  const n2Cut = laserCutCostPerPartCents(e, n2);
  const bareBench = n2.gas.benchMinutesPerPart;
  const o2Bare = laserCutCostPerPartCents(e, o2, bareBench);
  const n2Bare = laserCutCostPerPartCents(e, n2, bareBench);
  const dxf = dxfLaserMeasures(e);
  const dxfMinutes = dxfLaserSuggestionMinutes(
    e,
    n2.gas.speedsInPerMin[0] ?? 0,
    n2.gas.pierceSeconds,
  );
  const holesShare = (r: LaserResult) => {
    const t = r.profileTimes[1];
    if (!t) return { path: 0, time: 0 };
    const holePierce = (r.pierceMinutes * holes.count) / r.pierces;
    return {
      path: Math.round((t.pathIn / r.pathIn) * 100),
      time: Math.round(((t.minutes + holePierce) / r.beamMinutes) * 100),
    };
  };
  const nHoles = holesShare(n2);
  const lines: [string, (b: (typeof n2.breaks)[number]) => string][] = [
    ["Material (sheet share)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Nozzle and gas", (b) => usdCents(b.extrasCents)],
    ["Powder coat (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const gasTable = (r: LaserResult, caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} ${plural(b.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  const timesLine = (r: LaserResult) =>
    r.profileTimes
      .map(
        (t, i) =>
          `${t.label}: ${(e.profiles[i]?.count ?? 1) === 1 ? "" : `${e.profiles[i]?.count} × `}(${e.profiles[i]?.lengthIn} + ${e.leadInIn}) in ÷ ${t.speedInPerMin} in/min = ${t.minutes.toFixed(2)} min`,
      )
      .join("; ");
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote laser cutting</h1>
    <p class="lead">A fiber laser cuts a small sheet part in well under a minute, so the cut is rarely
    what a laser quote gets wrong. The pierces, the slower holes, the assist gas, the edge the gas
    leaves, the sheet and the minimums are. Here is the method, a worked example at ${oSmall.quantity},
    ${oMid.quantity} and ${oLarge.quantity} ${plural(oLarge.quantity)}, and the same part cut with
    oxygen and with nitrogen.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in seven steps</h2>
    <ol>
      <li><strong>Read the drawing for what changes the price.</strong> Material, grade and thickness,
      the smallest hole against the thickness, the tightest tolerance, whether the edges will be
      painted, powder coated or welded, any marking, and the finish.</li>
      <li><strong>Measure the path and count the pierces.</strong> Add the length of every profile the
      head follows, from the DXF. Every closed contour, each hole included, is a pierce, with a short
      lead-in the head also travels.</li>
      <li><strong>Pick the assist gas, then the speeds.</strong> Oxygen and nitrogen give different cut
      speeds, pierce times and edges on the same steel, so take the speed for each profile from your
      cut chart for that material, thickness and gas. Small holes run slower than the outside.</li>
      <li><strong>Price the consumables by the pierce and by the minute.</strong> Nozzles and protective
      windows wear with pierces; the gas is bought by the minute the beam is on. Nitrogen at high
      pressure can cost several times what oxygen does per minute, so price it on the line, not hidden
      in the laser's rate, unless your rate already holds it.</li>
      <li><strong>Price the edge work after the laser.</strong> Breaking the parts out of their tabs
      (micro-joints), deburring, and on an oxygen-cut edge that will be painted or powder coated,
      removing the oxide layer, each at the bench's rate.</li>
      <li><strong>Price the sheet.</strong> The part's share of the sheet is its outline plus the spacing
      to its neighbours in the nest, plus an allowance for the skeleton, with the supplier's minimum on
      a small order.</li>
      <li><strong>Quote every quantity.</strong> Loading the sheet, the program and the first-part check
      are setup, paid once per run; repeat the sum at each break, since setup, the finisher's lot
      minimum and the material minimum spread differently at each.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName} cut from ${e.materialName}, 8 × 5 in with 1/2 in corner radii, six 13/32 in holes and a
    1/2 in wide slot 2 in long, with its part number etched, cut on a fiber laser, broken out of its
    tabs and powder coated by a vendor. <strong>Every number here is made up to show the
    arithmetic</strong>; they are not typical cut speeds, gas prices, consumable lives, prices or rates
    for any laser, gas supplier, material or region. Use your own.</p>
    <ul>
      <li><strong>Path:</strong> the outside is ${outside.lengthIn} in, each hole ${holes.lengthIn} in, the
      slot ${slot.lengthIn} in, plus a ${e.leadInIn} in lead-in at each of the ${n2.pierces} pierces:
      ${n2.pathIn.toFixed(2)} in a part.</li>
      <li><strong>Cut with oxygen:</strong> ${timesLine(o2)}. Pierces: ${o2.pierces} ×
      ${o2.gas.pierceSeconds} s, ${minutes(o2.pierceMinutes)}. The beam is on for
      ${minutes(o2.beamMinutes)} a part.</li>
      <li><strong>Cut with nitrogen:</strong> ${timesLine(n2)}. Pierces: ${n2.pierces} ×
      ${n2.gas.pierceSeconds} s, ${minutes(n2.pierceMinutes)}. The beam is on for
      ${minutes(n2.beamMinutes)} a part.</li>
      <li><strong>Etch:</strong> ${e.etch.lengthIn} in of ${e.etch.label} at ${e.etch.speedInPerMin}
      in/min, ${minutes(o2.etchMinutes)}, with no pierce and, priced here, no gas.</li>
      <li><strong>${laser.name}:</strong> ${usdCents(laser.hourlyRateCents)} an hour, run time and the
      ${e.laser.setupMinutes} min setup (load the sheet, call up the program, check the first part)
      alike.</li>
      <li><strong>Nozzle and gas:</strong> ${usdCents(e.nozzlePerPierceCents)} a pierce for the nozzle and
      window, plus the gas at ${usdCents(o2.gas.gasPerBeamMinuteCents)} a beam minute for oxygen and
      ${usdCents(n2.gas.gasPerBeamMinuteCents)} for nitrogen: ${usdCents(o2.consumablesCents)} a part with
      oxygen, ${usdCents(n2.consumablesCents)} with nitrogen.</li>
      <li><strong>${bench.name}:</strong> ${usdCents(bench.hourlyRateCents)} an hour.
      ${o2.gas.benchMinutesPerPart} min a part after oxygen (${o2.gas.benchWork}),
      ${n2.gas.benchMinutesPerPart} min after nitrogen (${n2.gas.benchWork}: the nitrogen-cut edge is
      oxide-free and taken here as ready to coat).</li>
      <li><strong>Material:</strong> the part's share of the sheet, ${e.blank.lengthIn} × ${e.blank.widthIn}
      × ${e.blank.thicknessIn} in at ${STEEL_LB_PER_IN3} lb/cu in, is ${n2.blankWeightLb.toFixed(2)} lb,
      at ${usdCents(e.pricePerLbCents)} a lb plus ${pctBps(e.scrapBps)} for the skeleton, with a
      ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material, nozzle and gas,
      ${pctBps(e.outsideServiceMarkupBps)} on the powder coat, none on labor (the shop rates are taken to
      hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    ${gasTable(n2, "The made-up mounting plate cut with nitrogen. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.")}
    ${gasTable(o2, "The same plate cut with oxygen, the oxide stripped before the powder coat.")}

    <h3>Oxygen or nitrogen?</h3>
    <p>Per part, the cut with nitrogen is ${usdCents(laserCents(n2))} of laser time,
    ${usdCents(n2.consumablesCents)} of nozzle and gas and ${usdCents(benchCents(n2))} at the bench:
    ${usdCents(n2Cut)}. With oxygen it is ${usdCents(laserCents(o2))}, ${usdCents(o2.consumablesCents)}
    and ${usdCents(benchCents(o2))}: ${usdCents(o2Cut)}. Nitrogen's gas costs
    ${usdCents(n2.consumablesCents - o2.consumablesCents)} more a part, and it still wins, because it
    cuts this gauge faster and leaves an edge the powder coat can go straight onto. At
    ${oLarge.quantity} parts the price each is ${usdCents(nLarge.unitPriceCents)} with nitrogen against
    ${usdCents(oLarge.unitPriceCents)} with oxygen.</p>
    <p>On these figures nitrogen is cheaper even for a bare part whose oxide could stay
    (${usdCents(n2Bare)} against ${usdCents(o2Bare)} a part with the same ${bareBench} min at the
    bench), because the laser's hourly rate is far larger than the gas. That depends on your numbers:
    on thicker plate nitrogen slows down and uses more gas, and a laser with a lower rate weighs the
    gas more, so the answer can flip. Price both from your own cut chart and gas bill, and say on the
    quote which gas, and so which edge, you priced.</p>

    <p>What the tables show:</p>
    <ul>
      <li><strong>The cut is the small part.</strong> With nitrogen the laser's time and the gas are
      ${usdCents(laserCents(n2) + n2.consumablesCents)} a part. The sheet is
      ${usdCents(Math.round(nLarge.materialCents / nLarge.quantity))} a part and the powder coat
      ${usdCents(e.finishingPerPartCents)} before markup. A price per inch of cut leaves most of the
      quote out.</li>
      <li><strong>Holes cost more than their inches.</strong> The six holes are ${nHoles.path}% of the
      path but, cut slower and each with its own pierce, ${nHoles.time}% of the beam time.</li>
      <li><strong>Minimums decide the one-off.</strong> At ${nSmall.quantity} ${plural(nSmall.quantity)}
      the ${usdCents(nSmall.setupCents)} setup, the ${usdCents(e.finishingLotChargeCents)} powder coat
      minimum and the ${usdCents(e.materialMinimumCents)} material minimum are
      ${Math.round(((nSmall.setupCents + nSmall.finishingCents + nSmall.materialCents) / nSmall.costCents) * 100)}%
      of the cost, so the price each falls from ${usdCents(nSmall.unitPriceCents)} to
      ${usdCents(nMid.unitPriceCents)} to ${usdCents(nLarge.unitPriceCents)}, and the gas makes almost
      no difference to the one-off (${usdCents(nSmall.unitPriceCents)} against
      ${usdCents(oSmall.unitPriceCents)}).</li>
      <li><strong>At volume it is the finish and the edge.</strong> At ${nLarge.quantity} parts the powder
      coat is ${Math.round((nLarge.finishingCents / nLarge.costCents) * 100)}% of the nitrogen cost; with
      oxygen the run time, mostly the oxide stripping, is
      ${Math.round((oLarge.runCents / oLarge.costCents) * 100)}%.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Pricing by the inch alone.</strong> Two parts with the same cut length can differ
      several times over in pierces, small holes, sheet, edge work and finish.</li>
      <li><strong>One gas cost for every job.</strong> A nitrogen job and an oxygen job on the same laser
      have different gas bills and different edges; price the gas the job will be cut with.</li>
      <li><strong>Forgetting the oxide.</strong> An oxygen-cut edge that will be painted or powder coated
      usually needs the oxide removed first, on every edge of every part, holes included.</li>
      <li><strong>Leaving out break-out.</strong> Parts held in the skeleton by tabs are knocked out and
      the tab marks ground off, by hand, part by part.</li>
      <li><strong>Holes smaller than the thickness.</strong> Many shops will not laser a hole much smaller
      than the sheet is thick without a slower, lower-quality cut; a hole that must fit closely is
      drilled or reamed after, and that is an operation to quote.</li>
      <li><strong>Pricing the sheet by the part's outline.</strong> The spacing in the nest, the skeleton
      and a remnant you cannot sell are paid for too.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>From a DXF ${SITE_NAME} measures the cut length and counts the pierces, and suggests one "Cut
    from DXF" operation at your laser's speed and pierce time for the line's material and thickness,
    from your own cut chart. For this part that is ${dxf.cutLengthIn.toFixed(2)} in and
    ${dxf.pierceCount} pierces, ${minutes(dxfMinutes)} with nitrogen at the outside's
    ${n2.gas.speedsInPerMin[0]} in/min. It uses one speed for the whole path and adds no lead-ins, so
    when the holes run slower, as here, you change that time or split it into an operation per profile,
    as above (${minutes(n2.beamMinutes)}). On a material sold by the sheet it also counts how many
    blanks fit on one sheet from a rectangular nest. Each quote line then carries the sheet from your
    rate card with its minimum, the laser and the bench each at its own rate, the nozzle and gas as an
    extra per part, and the powder coat as an outside service with its lot minimum. Every quantity break
    follows, every figure showing the rate it came from, and a line missing a time or a material is
    blocked rather than priced as if it were free. Both versions of the example above are priced to the
    cent the app gives for the same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>Laser-cut parts that are then bent:
    <a class="link" href="${href(ctx, "/how-to-quote-sheet-metal")}">how to quote sheet metal and laser
    cut parts</a>; thicker plate on a plasma table:
    <a class="link" href="${href(ctx, "/how-to-quote-plasma-cutting")}">how to quote plasma cutting</a>;
    a material the laser should not cut:
    <a class="link" href="${href(ctx, "/how-to-quote-waterjet-cutting")}">how to quote waterjet
    cutting</a>; hardware pressed into the parts:
    <a class="link" href="${href(ctx, "/how-to-quote-hardware-insertion")}">how to quote hardware
    insertion</a>; a serial number or code marked on each part:
    <a class="link" href="${href(ctx, "/how-to-quote-laser-marking")}">how to quote laser
    marking</a>; the powder coat and its minimum:
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; the shop rates themselves:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop
    hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the speeds, prices, times and rates in it are made up. Check
    every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next laser job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches plasma shops make ("how to quote plasma cutting", "plasma cutting
 * cost per inch", "CNC plasma pricing", "plasma consumables cost per part"). Method plus one made-up
 * A36 base plate: path length per profile with a lead-in at each pierce, the holes slower than the
 * outside, pierce time, consumables per start and per arc-on minute, the part's share of the plate,
 * grinding the dross and an outside galvanize, priced in ./plasma-example to the cent the app's
 * costing engine gives, and again with the bolt holes drilled instead
 * (apps/jobshop-quote/test/unit/site-plasma-example.test.ts). No industry figures are quoted.
 */
export function plasmaGuidePage(ctx: RenderContext): Html {
  const e = PLASMA_EXAMPLE;
  const r = pricePlasmaExample(e);
  const drilled = priceDrilledVariant(e);
  const [small, mid, large] = r.breaks;
  const [dSmall, dMid, dLarge] = drilled.breaks;
  if (!small || !mid || !large || !dSmall || !dMid || !dLarge)
    throw new Error("the plasma guide example quotes three quantities");
  const [outside, holes] = e.profiles;
  const [outsideT, holesT] = r.profileTimes;
  if (!outside || !holes || !outsideT || !holesT)
    throw new Error("the plasma guide example has two profiles");
  const [grind] = e.afterOperations;
  if (!grind) throw new Error("the plasma guide example has an operation after the table");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const table = e.machines[e.table.machine];
  if (!table) throw new Error("the plasma guide example has a plasma table");
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const tableCents = Math.round((r.arcMinutes / 60) * table.hourlyRateCents);
  const perInchCents = (tableCents + r.consumablesCents) / r.pathIn;
  const dxf = dxfPlasmaMeasures(e);
  const dxfMinutes = dxfPlasmaSuggestionMinutes(e, outside.speedInPerMin);
  const startsShare = Math.round((r.startsConsumablesCents / r.consumablesCents) * 100);
  // The holes' own starts, plus their cutting and their share of the pierce minutes at the arc rate.
  const holesArcMinutes = holesT.minutes + (r.pierceMinutes * holes.count) / r.pierces;
  const holesConsumablesCents =
    holes.count * e.consumablesPerStartCents + holesArcMinutes * e.consumablesPerArcMinuteCents;
  const drill = drilled.variant.drillOperation;
  const lines: [string, (b: (typeof r.breaks)[number]) => string][] = [
    ["Material (plate share)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Consumables", (b) => usdCents(b.extrasCents)],
    ["Galvanize (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const profileLine = (p: PlasmaProfile, t: PlasmaProfileTime) =>
    `${p.count === 1 ? "" : `${p.count} × `}(${p.lengthIn} + ${e.leadInIn}) in = ${t.pathIn.toFixed(3)} in ÷ ${p.speedInPerMin} in/min = ${t.minutesExact.toFixed(3)} min, rounded up to ${t.minutes.toFixed(2)} min`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote plasma cutting</h1>
    <p class="lead">A plasma quote is a few minutes of arc time, and on most parts the cut itself is
    the cheap part. Pierces wear the consumables, holes cut slower than outsides, and the dross, the
    plate and the finish's minimum decide the one-off. Here is the method, a worked example at
    ${small.quantity}, ${mid.quantity} and ${large.quantity} ${plural(large.quantity)}, and the same plate
    with its bolt holes drilled instead.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for what changes the price.</strong> Material and thickness, which
      holes must fit a bolt or a pin, the tightest tolerance and where it is, whether the cut edges
      will be welded, painted or galvanized, and the finish after cutting.</li>
      <li><strong>Measure the path and count the pierces.</strong> Add the length of every profile the
      torch follows, from the DXF or the drawing. Every closed contour, each hole included, is a
      pierce, and each pierce has a lead-in and lead-out the torch also travels.</li>
      <li><strong>Time each profile at the speed it is run at.</strong> Minutes = path ÷ cut speed, with
      the speed from your table's cut chart for that material, thickness and amperage. Holes are often
      run slower than the outside, with their own lead-ins, to come out rounder and straighter, so time
      them on their own.</li>
      <li><strong>Price the consumables by the start and by the minute.</strong> Electrode and nozzle
      life is counted in starts as much as in arc time, so a part with many holes wears them faster than
      its inches suggest. Price them as a cost per pierce plus a cost per arc-on minute for gas, power
      and wear, not hidden in the table's rate unless your rate already holds them.</li>
      <li><strong>Price the plate and the work after the table.</strong> The part's share of the plate
      is its outline plus the spacing to its neighbours in the nest, plus an allowance for the skeleton.
      Then grinding the dross and breaking the edges, drilling or reaming any hole that must fit, and
      the outside finish with its lot minimum, each at its own rate.</li>
      <li><strong>Quote every quantity.</strong> Loading the plate, setting the nest and checking the
      torch is setup, paid once per run; repeat the sum at each break, since setups, the finisher's
      minimum and the material minimum spread differently at each.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.blank.thicknessIn} in thick ${e.partName} cut from ${e.materialName}, 10 in square with
    1 in corner radii and four 7/8 in bolt holes: the outside cut at a speed for a plain edge, the
    holes slower for a rounder hole, the dross ground off and the edges broken, and the plates hot-dip
    galvanized by a vendor. <strong>Every number here is made up to show the arithmetic</strong>; they
    are not typical cut speeds, consumable lives, prices or rates for any table, torch, material or
    region. Use your own.</p>
    <ul>
      <li><strong>Material:</strong> the part's share of the plate, ${e.blank.lengthIn} ×
      ${e.blank.widthIn} × ${e.blank.thicknessIn} in at ${STEEL_LB_PER_IN3} lb/cu in, is
      ${r.blankWeightLb.toFixed(2)} lb, at ${usdCents(e.pricePerLbCents)} a lb plus
      ${pctBps(e.scrapBps)} for the skeleton and the plate's edge, with a
      ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>Outside profile:</strong> ${profileLine(outside, outsideT)}.</li>
      <li><strong>Bolt holes:</strong> ${profileLine(holes, holesT)}.</li>
      <li><strong>Pierces:</strong> ${r.pierces} contours, so ${r.pierces} pierces × ${e.pierceSeconds} s
      = ${r.pierceMinutesExact.toFixed(3)} min, rounded up to ${r.pierceMinutes.toFixed(2)} min. With the
      cuts, the arc is on for ${r.arcMinutes.toFixed(2)} min a part over ${r.pathIn.toFixed(2)} in of
      path.</li>
      <li><strong>${machineName(e.table.machine)}:</strong> ${rateOf(e.table.machine)} an hour, run time
      and the ${e.table.setupMinutes} min setup (load the plate, set the nest, check the torch) alike.</li>
      <li><strong>Consumables:</strong> ${usdCents(e.consumablesPerStartCents)} a start (the electrode,
      nozzle and shield's price divided by the starts they last) × ${r.pierces} =
      ${usdCents(r.startsConsumablesCents)}, plus ${usdCents(e.consumablesPerArcMinuteCents)} an arc-on
      minute × ${r.arcMinutes.toFixed(2)} = ${usdCents(Math.round(r.arcConsumablesCentsExact))}:
      ${usdCents(r.consumablesCents)} a part, ${startsShare}% of it from the starts.</li>
      <li><strong>After the table:</strong> ${machineName(grind.machine)} at ${rateOf(grind.machine)} an
      hour, ${grind.cycleMinutesPerPart} min a part to grind the dross and break the edges.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot (many galvanizers price by the pound; turn their price
      into a figure per part from the finished weight).</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and consumables,
      ${pctBps(e.outsideServiceMarkupBps)} on the galvanize, none on labor (the shop rates are taken to
      hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up base plate at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} ${plural(b.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>The cut is the small part.</strong> The table's time and its consumables come to
      ${usdCents(tableCents + r.consumablesCents)} a part, about ${perInchCents.toFixed(1)}¢ an inch
      of path. The plate is ${usdCents(Math.round(large.materialCents / large.quantity))} a part at
      ${large.quantity}, and grinding the dross is ${usdCents(Math.round((grind.cycleMinutesPerPart / 60) * (e.machines[grind.machine]?.hourlyRateCents ?? 0)))}.
      A price per inch of cut leaves most of the quote out.</li>
      <li><strong>Holes cost more than their inches.</strong> The four holes are
      ${Math.round((holesT.pathIn / r.pathIn) * 100)}% of the path but, cut slower and each with its
      own pierce, ${Math.round((holesArcMinutes / r.arcMinutes) * 100)}%
      of the arc time and ${Math.round((holesConsumablesCents / r.consumablesCents) * 100)}% of the
      consumables.</li>
      <li><strong>Minimums decide the one-off.</strong> At ${small.quantity} ${plural(small.quantity)}
      the ${usdCents(small.setupCents)} setup, the ${usdCents(e.finishingLotChargeCents)} galvanize
      minimum and the ${usdCents(e.materialMinimumCents)} material minimum are
      ${Math.round(((small.setupCents + small.finishingCents + small.materialCents) / small.costCents) * 100)}%
      of the cost, which is why the price each falls from ${usdCents(small.unitPriceCents)} to
      ${usdCents(mid.unitPriceCents)} to ${usdCents(large.unitPriceCents)}.</li>
      <li><strong>At volume it is the plate.</strong> At ${large.quantity} parts the material is
      ${Math.round((large.materialCents / large.costCents) * 100)}% of the cost and run time
      ${Math.round((large.runCents / large.costCents) * 100)}%: a better nest or a better plate price
      moves this quote more than a faster cut.</li>
    </ul>

    <h3>Cut the holes, or drill them?</h3>
    <p>A plasma-cut hole is slightly tapered and can be out of round, so holes that must fit a bolt
    closely, take a thread or locate the part are often drilled or reamed after the table, and many
    shops will not cut a hole much smaller than the plate is thick. Priced here with the four holes
    drilled on the ${machineName(drill.machine).toLowerCase()} at ${rateOf(drill.machine)} an hour
    (${drill.setupMinutes} min setup, ${holes.drillMinutesEach} min a hole, ${drill.cycleMinutesPerPart.toFixed(2)}
    min a part) and only the outside cut on the table (${drilled.pierces} pierce,
    ${drilled.arcMinutes.toFixed(2)} min of arc, ${usdCents(drilled.consumablesCents)} of consumables),
    the price each is ${usdCents(dSmall.unitPriceCents)}, ${usdCents(dMid.unitPriceCents)} and
    ${usdCents(dLarge.unitPriceCents)} instead of ${usdCents(small.unitPriceCents)},
    ${usdCents(mid.unitPriceCents)} and ${usdCents(large.unitPriceCents)}. Drilling saves
    consumables and arc time but costs more in drill time and a second setup, so quote it when the
    drawing needs a hole the torch cannot give, and say on the quote which you priced.</p>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Pricing by the inch alone.</strong> Two parts with the same cut length can differ
      several times over in pierces, hole count, plate and grinding.</li>
      <li><strong>Leaving out the pierces.</strong> Every hole is a start on the electrode and nozzle,
      and thick plate needs a longer pierce delay, a higher pierce height, or a drilled start hole.</li>
      <li><strong>One speed for every feature.</strong> Holes and tight inside corners run slower than
      a straight outside; time them at the speed you will actually cut them.</li>
      <li><strong>Forgetting the dross.</strong> Grinding, breaking edges for paint or galvanize, and
      flattening a part that warped are bench time on every part.</li>
      <li><strong>Pricing the plate by the part's outline.</strong> The spacing in the nest, the
      skeleton and the plate's edge are paid for too, and a remnant you cannot sell is scrap.</li>
      <li><strong>Promising a hole the torch cannot hold.</strong> A bolt hole with a close fit, a
      tapped hole or a tight true position is a drilling, reaming or machining operation; quote it.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>From a DXF ${SITE_NAME} measures the cut length and counts the pierces, and suggests one "Cut
    from DXF" operation at your plasma table's speed and pierce time for the line's material and
    thickness, from your own cut chart. For this part that is ${dxf.cutLengthIn.toFixed(2)} in and
    ${dxf.pierceCount} pierces, ${dxfMinutes.toFixed(2)} min at the outside's ${outside.speedInPerMin}
    in/min. It uses one speed for the whole path and adds no lead-ins, so when the holes run slower, as
    here, you change that time or split it into an operation per profile, as above
    (${r.arcMinutes.toFixed(2)} min). Each quote line then carries the plate from your rate card priced
    by the pound with its minimum, the table, bench and drill press each at its own rate, the
    consumables as an extra per part, and the galvanize as an outside service with its lot minimum.
    Every quantity break follows, every figure showing the rate it came from, and a line missing a time
    or a material is blocked rather than priced as if it were free. The example above, and the same
    plate with drilled holes, are priced to the cent the app gives for the same inputs, checked by a
    test in its code. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is
    built</a>.</p>
    <p>Thinner sheet on a fiber laser:
    <a class="link" href="${href(ctx, "/how-to-quote-laser-cutting")}">how to quote laser cutting</a>;
    laser cut and bent:
    <a class="link" href="${href(ctx, "/how-to-quote-sheet-metal")}">how to quote sheet metal and laser
    cut parts</a>; thick plate that needs a clean edge:
    <a class="link" href="${href(ctx, "/how-to-quote-waterjet-cutting")}">how to quote waterjet
    cutting</a>; the plates welded into a frame:
    <a class="link" href="${href(ctx, "/how-to-quote-welding")}">how to quote welding jobs</a>; the
    galvanize and its minimum:
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>; the shop rates themselves:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop
    hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the speeds, prices, times and rates in it are made up. Check
    every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next plasma job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches router shops make ("how to quote CNC routing", "CNC router pricing
 * per hour", "how to price CNC router work", "HDPE cutting cost per sheet"). Method plus one made-up
 * HDPE access panel: passes by depth per pass, a ramp per contour per pass, a pocket cleared by its
 * stepover, holes drilled on the router, the sheet's loading and tool changes shared over the parts it
 * holds, whole sheets bought at the parts per sheet the app's nest gives, bit wear and a bench
 * operation, priced in ./router-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-router-example.test.ts). No industry figures are quoted.
 */
export function routerGuidePage(ctx: RenderContext): Html {
  const e = ROUTER_EXAMPLE;
  const r = priceRouterExample(e);
  const [one, full, past, many] = r.breaks;
  if (!one || !full || !past || !many)
    throw new Error("the router guide example quotes four quantities");
  const [outside, window] = e.profiles;
  const [outsideT, windowT] = r.profileTimes;
  if (!outside || !window || !outsideT || !windowT)
    throw new Error("the router guide example has two profiles");
  const router = e.machines[e.routerMachine];
  const bench = e.machines[e.benchMachine];
  if (!router || !bench) throw new Error("the router guide example has a router and a bench");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const qty = (q: number) => q.toLocaleString("en-US");
  const profileLine = (p: (typeof e.profiles)[number], t: (typeof r.profileTimes)[number]) =>
    `${p.lengthIn} in, ${p.depthIn} in deep at ${e.maxDepthPerPassIn} in a pass, so ${t.passes} ${t.passes === 1 ? "pass" : "passes"}: ${t.pathIn.toFixed(2)} in ÷ ${p.feedInPerMin} in/min = ${t.minutesExact.toFixed(3)} min`;
  const dxf = dxfRouterMeasures(e);
  const dxfMinutes = dxfRouterSuggestionMinutes(e, outside.feedInPerMin);
  const profileMinutes = outsideT.minutesExact + windowT.minutesExact;
  const oneShare = Math.round(((one.materialCents + one.setupCents) / one.costCents) * 100);
  const sheetEachAtFull = Math.round(full.materialCents / full.quantity);
  const lines: [string, (b: (typeof r.breaks)[number]) => string][] = [
    ["Sheets bought", (b) => String(b.sheets)],
    ["Material (whole sheets)", (b) => usdCents(b.materialCents)],
    ["Setups", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Bit wear", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote CNC routing</h1>
    <p class="lead">A router quote is mostly the sheet. The spindle time is a few minutes a part once
    you count the passes the depth needs, the pockets and the holes, but the sheet is bought whole, its
    loading and tool changes are paid once per sheet, and one part more than a sheet holds buys
    another. Here is the method and a worked example at ${qty(one.quantity)}, ${qty(full.quantity)},
    ${qty(past.quantity)} and ${qty(many.quantity)} ${plural(many.quantity)}.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for what changes the price.</strong> Material and thickness, every
      through profile, pocket and hole, the tightest tolerance and where it is, the edge finish (as cut,
      flame polished, radiused), inside corners sharper than the bit can cut, and whether the customer
      supplies the sheet.</li>
      <li><strong>Count the passes.</strong> A through cut in 1/2 in sheet may be two or three passes,
      depending on the material, the bit and how the part is held. Path × passes is what the spindle
      travels: a part with the same outline cut in one pass takes half the time.</li>
      <li><strong>Time each feature at its feed.</strong> Profiles at their feed (an inside cutout often
      slower than the outside), a ramp or plunge at each contour on each pass, pockets as their area ÷
      the stepover at the pocketing feed, and each drilled hole at its cycle time.</li>
      <li><strong>Count what happens once per sheet.</strong> Loading the sheet, checking the vacuum,
      clearing the skeleton and each tool change happen per sheet, not per part. Divide them by the parts
      the sheet holds.</li>
      <li><strong>Buy whole sheets from the nest.</strong> Nest the part with the gap the bit and the
      tabs need, count the parts per sheet and buy sheets, not square inches, unless you can sell the
      drop. Then add the bench: breaking tabs, cleaning edges, deburring holes, and any edge finish.</li>
      <li><strong>Quote every quantity, and the sheet breaks.</strong> The program and the machine setup
      are paid once per run. Repeat the sum at each break, and check the quantity just past a full
      sheet: it is where the price each jumps.</li>
    </ol>

    <h2>A worked example</h2>
    <p>An ${e.partName} cut from ${e.materialName}, ${e.part.widthIn} × ${e.part.lengthIn} in with
    1/2 in corner radii, a 4 × 6 in window, ${e.holes.label} drilled on the router and
    ${e.pocket.label}, cut from a ${e.sheetDescription} with tabs holding the parts. <strong>Every
    number here is made up to show the arithmetic</strong>; they are not typical feeds, depths of cut,
    bit lives, prices or rates for any router, bit, material or region. Use your own.</p>
    <ul>
      <li><strong>Outside profile:</strong> ${profileLine(outside, outsideT)}.</li>
      <li><strong>Window:</strong> ${profileLine(window, windowT)} (slower, for the inside corners).</li>
      <li><strong>Ramps:</strong> ${r.ramps} (each contour on each pass, plus the pocket) ×
      ${e.rampSeconds} s = ${r.rampMinutesExact.toFixed(3)} min.</li>
      <li><strong>Pocket:</strong> ${e.pocket.areaSqIn} sq in ÷ ${e.pocket.stepoverIn} in stepover =
      ${r.pocketPathIn.toFixed(2)} in of path at ${e.pocket.feedInPerMin} in/min =
      ${r.pocketMinutesExact.toFixed(3)} min.</li>
      <li><strong>Holes:</strong> ${e.holes.count} × ${e.holes.secondsEach} s =
      ${r.holeMinutesExact.toFixed(3)} min. With the profiles, ramps and pocket, the spindle runs
      ${r.spindleMinutesExact.toFixed(3)} min a part, rounded up to ${r.spindleMinutes.toFixed(2)} min.</li>
      <li><strong>Once per sheet:</strong> ${e.perSheet.handlingMinutes} min to load, check the vacuum
      and clear the skeleton, plus ${e.perSheet.toolChanges} tool changes × ${e.perSheet.secondsPerToolChange}
      s: ${r.perSheetMinutesExact.toFixed(2)} min ÷ ${e.partsPerSheet} parts = ${r.perSheetShareMinutes.toFixed(2)}
      min a part, rounded up.</li>
      <li><strong>${router.name}:</strong> ${usdCents(router.hourlyRateCents)} an hour, with a
      ${e.programMinutes} min program and nest and a ${e.setupMinutes} min setup (zero the machine,
      check the spoilboard and the bits) once per run.</li>
      <li><strong>Material:</strong> ${usdCents(e.sheetPriceCents)} a ${e.sheetDescription}. With a
      ${e.sheet.gapIn} in gap between parts and from the edge, the app's rectangular nest fits
      ${e.partsPerSheet} panels on a sheet, mixing the two orientations.</li>
      <li><strong>Bit wear:</strong> ${usdCents(e.bitWearPerSpindleMinuteCents)} a spindle minute (the
      bits' price divided by the minutes they last in this material) × ${r.spindleMinutes.toFixed(2)} =
      ${usdCents(r.bitWearCents)} a part.</li>
      <li><strong>${bench.name}:</strong> ${usdCents(bench.hourlyRateCents)} an hour,
      ${e.bench.minutesPerPart} min a part to ${e.bench.label.toLowerCase()}.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and bit wear, none on labor
      (the shop rates are taken to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per
      line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up access panel at four quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${qty(b.quantity)} ${plural(b.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>The one-off is a sheet and a setup.</strong> At ${qty(one.quantity)} panel the sheet
      and the setups are ${oneShare}% of the cost, so it is priced at ${usdCents(one.unitPriceCents)}. Say
      on the quote that the price includes the whole sheet, or quote the part from a remnant if you
      have one.</li>
      <li><strong>The price each jumps one part past a full sheet.</strong> ${qty(full.quantity)} panels
      fill one sheet at ${usdCents(full.unitPriceCents)} each; ${qty(past.quantity)} need a second
      sheet and are ${usdCents(past.unitPriceCents)} each. Offer the full-sheet quantity as a break, or
      price the extra part from the drop if you can sell or reuse it.</li>
      <li><strong>Passes cost more than inches.</strong> The two profiles are
      ${(dxf.cutLengthIn - e.holes.count * Math.PI * e.holes.diameterIn).toFixed(2)} in of outline,
      but at ${e.maxDepthPerPassIn} in a pass the spindle travels it twice: ${profileMinutes.toFixed(2)}
      min of the ${r.spindleMinutes.toFixed(2)}.</li>
      <li><strong>At volume it is still the sheet.</strong> At ${qty(many.quantity)} panels the
      ${many.sheets} sheets are ${Math.round((many.materialCents / many.costCents) * 100)}% of the cost
      and run time ${Math.round((many.runCents / many.costCents) * 100)}%; the sheet is
      ${usdCents(sheetEachAtFull)} a panel. A tighter nest or a better sheet price moves this quote
      more than a faster feed.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Timing one pass.</strong> A through cut in thick sheet is often two or more passes, and
      a finishing pass for a clean edge is another.</li>
      <li><strong>Pricing the part's share of the sheet.</strong> Unless you can sell the drop, the
      customer's ${qty(past.quantity)} parts bought ${past.sheets} sheets.</li>
      <li><strong>Leaving out the per-sheet time.</strong> Loading, the vacuum check, clearing the
      skeleton and tool changes are real minutes, and on small parts they can outweigh the cut.</li>
      <li><strong>Forgetting the tabs and the edges.</strong> Breaking tabs, sanding the tab marks,
      deburring holes and flame polishing acrylic are bench minutes on every part.</li>
      <li><strong>Sharp inside corners.</strong> A router leaves the bit's radius in every inside
      corner. A drawing that needs a square corner needs a smaller bit, a relief or a hand finish:
      quote it.</li>
      <li><strong>Pricing bits into nothing.</strong> Compression and O-flute bits wear quickly in some
      plastics and composites; price them per spindle minute or hold them in the rate.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>From a DXF ${SITE_NAME} measures the cut length and counts the contours, and suggests one "Cut
    from DXF" operation at your router's feed and pierce time (here, the ramp) for the line's
    material, from your own feed chart. For this part that is ${dxf.cutLengthIn.toFixed(2)} in (the outside, the window and the
    six holes as cut) and ${dxf.pierceCount} contours, ${dxfMinutes.toFixed(2)} min at the outside's
    ${outside.feedInPerMin} in/min. It times one pass at one feed, does not see pockets, and times the
    holes as cut contours rather than drilled, so for a part cut in two passes, as here, you change that time or split it into operations
    as above (${r.spindleMinutes.toFixed(2)} min), and add the per-sheet share yourself. From the DXF's
    flat size and the sheet size and gap on the material row, it nests the part and counts the sheets each quantity needs, so
    the jump past a full sheet shows on the quote. The router and the bench each bill at their own
    rate, bit wear rides as an extra per part, every quantity break shows the rate it came from, and a
    line missing a time or a material is blocked rather than priced as if it were free. The example
    above is priced to the cent the app gives for the same inputs, checked by a test in its code. You
    can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>Metal sheet that is laser cut and bent:
    <a class="link" href="${href(ctx, "/how-to-quote-sheet-metal")}">how to quote sheet metal and laser
    cut parts</a>; thick plate or a material a router cannot cut:
    <a class="link" href="${href(ctx, "/how-to-quote-waterjet-cutting")}">how to quote waterjet
    cutting</a>; the parts per sheet and the sheet's price:
    <a class="link" href="${href(ctx, "/machining-material-cost")}">machining material cost</a>; the
    breaks themselves:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">quantity price breaks</a>; the shop
    rates:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop
    hourly rate</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the feeds, prices, times and rates in it are made up. Check
    every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next router job this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches 5-axis shops and their buyers make ("how to quote 5-axis machining",
 * "5-axis vs 3-axis cost", "5-axis machining hourly rate", "3+2 machining cost"). Method plus one
 * made-up 6061 housing with features on five faces, quoted on a 3-axis VMC with a setup per face and
 * on a 5-axis machine run 3+2 in one clamping, both priced in ./five-axis-example to the cent the
 * app's costing engine gives, with the quantity where the cheaper routing changes
 * (apps/jobshop-quote/test/unit/site-five-axis-example.test.ts). No industry figures are quoted.
 */
export function fiveAxisGuidePage(ctx: RenderContext): Html {
  const e = FIVE_AXIS_EXAMPLE;
  const three = priceRouting(e, e.threeAxis);
  const five = priceRouting(e, e.fiveAxis);
  const [t1, t10, t50] = three.breaks;
  const [f1, f10, f50] = five.breaks;
  if (!t1 || !t10 || !t50 || !f1 || !f10 || !f50)
    throw new Error("the 5-axis guide example quotes three quantities");
  const cross = crossoverQuantity(e);
  if (cross === null) throw new Error("the 5-axis guide example has a crossover quantity");
  const [tc] = priceRouting(e, e.threeAxis, [cross]).breaks;
  const [fc] = priceRouting(e, e.fiveAxis, [cross]).breaks;
  if (!tc || !fc) throw new Error("the crossover prices");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const programMinutes = (ops: typeof e.threeAxis.operations) =>
    ops.filter((o) => o.machine === 2).reduce((s, o) => s + o.setupMinutes, 0);
  const plural = (q: number) => (q === 1 ? e.partName : `${e.partName}s`);
  const lines: [string, (b: FiveAxisBreak) => string][] = [
    ["Material (blank)", (b) => usdCents(b.materialCents)],
    ["Setups and programming", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Anodize (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const routingTable = (r: typeof three, caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption} Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} ${plural(b.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  const opList = (ops: typeof e.threeAxis.operations) =>
    html`<ul>${ops.map(
      (o) =>
        html`<li>${o.label}: ${machineName(o.machine)} at ${rateOf(o.machine)} an hour, ${[o.setupMinutes > 0 ? `${o.setupMinutes} min ${o.machine === 2 ? "once per job" : "setup"}` : "", o.cycleMinutesPerPart > 0 ? `${o.cycleMinutesPerPart} min a part` : ""].filter(Boolean).join(", ")}.</li>`,
    )}</ul>`;
  const runEach = (r: typeof three) => usdCents(Math.round(r.runCostPerPartCents));
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote 5-axis machining</h1>
    <p class="lead">A 5-axis machine costs more an hour, so it is easy to quote a 5-axis job as a
    3-axis job at a higher rate and lose it, or to put everything on the 5-axis and lose money on the
    long runs. What it really changes is the setups. Here is the method, and one made-up part quoted
    both ways at ${t1.quantity}, ${t10.quantity} and ${t50.quantity} ${plural(t50.quantity)}, with the
    quantity where the cheaper machine changes.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Count the faces the features are on.</strong> On a 3-axis mill every face with a
      pocket, hole or thread is its own setup, plus one to face the side it was held by. Note which
      features must hold a position to features on another face: on a 3-axis machine each re-clamp
      adds its own error to that tolerance.</li>
      <li><strong>Decide 3+2 or simultaneous.</strong> Most prismatic parts are 3+2 (or
      "positional") work: the table tilts to a face, locks, and the spindle cuts as on a 3-axis
      machine. Simultaneous 5-axis, with every axis moving, is for blends, impellers and undercuts, and
      takes longer to program and to prove out. Quote the one the part needs.</li>
      <li><strong>Price the workholding.</strong> A 5-axis part is usually held by a dovetail or a
      tall grip on extra stock so the tool can reach every side, which means a taller blank, an
      operation to prepare it and one to cut it off. A 3-axis routing needs jaws or fixtures for each
      side instead.</li>
      <li><strong>Price the programming as its own line.</strong> CAM time, collision checks in
      simulation and the first-part prove-out are paid once per job. Put them at their own rate, not
      hidden in the machine's setup.</li>
      <li><strong>Time each operation at its machine's rate.</strong> Setup minutes, then cycle
      minutes a part, including loading, indicating and inspecting in every op, at that machine's own
      hourly rate.</li>
      <li><strong>Quote every quantity both ways.</strong> The 5-axis routing usually saves setups and
      costs more per part; the quantity where the two lines cross decides which machine you quote on,
      and it moves with every part.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName} machined from ${e.materialName}, 4 × 3 × 2 in finished, with pockets, holes and threads on its
    top, both sides and both ends: ${e.faces} faces with features, anodized by a vendor.
    <strong>Every number here is made up to show the arithmetic</strong>; they are not typical rates,
    times or prices for any machine, material or region. Use your own.</p>
    <ul>
      <li><strong>Material:</strong> ${usdCents(e.pricePerLbCents)} a pound at ${AL6061_LB_PER_IN3}
      lb/cu in, plus ${pctBps(e.scrapBps)} for the saw and facing, with a
      ${usdCents(e.materialMinimumCents)} supplier minimum per line.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>Fallout:</strong> ${pctBps(e.falloutBps)} of parts started, rounded up to a whole
      part, so one good part means starting ${t1.starts} and fifty means ${t50.starts}.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material,
      ${pctBps(e.outsideServiceMarkupBps)} on the anodize, none on labor (the shop rates are taken to
      hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>

    <h3>Routing 1: ${e.threeAxis.name}</h3>
    <p>A ${e.threeAxis.blank.lengthIn} × ${e.threeAxis.blank.widthIn} ×
    ${e.threeAxis.blank.thicknessIn} in blank (${three.blankWeightLb.toFixed(2)} lb), ${e.faces}
    vise setups on the VMC, the sides and ends in soft jaws:</p>
    ${opList(e.threeAxis.operations)}
    ${routingTable(three, `The housing on a 3-axis VMC: ${three.setupMinutes} min of setups and programming, ${three.cycleMinutesPerPart} min of machine and bench time a part.`)}

    <h3>Routing 2: ${e.fiveAxis.name}</h3>
    <p>A ${e.fiveAxis.blank.lengthIn} × ${e.fiveAxis.blank.widthIn} × ${e.fiveAxis.blank.thicknessIn} in
    blank (${five.blankWeightLb.toFixed(2)} lb, the extra ${(e.fiveAxis.blank.thicknessIn - e.threeAxis.blank.thicknessIn).toFixed(2)}
    in for the dovetail), all ${e.faces} faces cut 3+2 in one clamping:</p>
    ${opList(e.fiveAxis.operations)}
    ${routingTable(five, `The housing on a 5-axis machine, 3+2: ${five.setupMinutes} min of setups and programming, ${five.cycleMinutesPerPart} min of machine and bench time a part.`)}

    <p>What the two tables show:</p>
    <ul>
      <li><strong>The 5-axis wins on setups, not on the rate.</strong> Its setups and programming are
      ${usdCents(five.setupCostCents)} against ${usdCents(three.setupCostCents)}, even with
      ${programMinutes(e.fiveAxis.operations)} min of programming against
      ${programMinutes(e.threeAxis.operations)}. Its run cost a part is ${runEach(five)} against
      ${runEach(three)}: fewer minutes at a higher rate came to almost the same.</li>
      <li><strong>The one-off and the short run go to the 5-axis.</strong> At ${t1.quantity}
      ${plural(t1.quantity)} it quotes ${usdCents(f1.totalCents)} against ${usdCents(t1.totalCents)};
      at ${t10.quantity}, ${usdCents(f10.totalCents)} against ${usdCents(t10.totalCents)}.</li>
      <li><strong>The long run goes to the 3-axis.</strong> The dovetail stock adds material to every
      part, and at ${t50.quantity} the 3-axis quotes ${usdCents(t50.totalCents)} against
      ${usdCents(f50.totalCents)}. The lines cross at ${cross} ${plural(cross)}
      (${usdCents(tc.totalCents)} against ${usdCents(fc.totalCents)}): below that, quote the 5-axis;
      from there up, the 3-axis, unless the tolerances between faces need one clamping.</li>
      <li><strong>The crossover is this part's, not a rule.</strong> More faces, tighter positions
      between faces or a costlier 3-axis fixture move it up; a cheaper 5-axis rate or a shorter cycle on it
      moves it up too; a part with two faces may never cross.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Quoting a 5-axis job at the 3-axis cycle with a higher rate.</strong> The saving is in
      the setups you no longer do; the time a part changes too, so build both from the operations.</li>
      <li><strong>Leaving out the dovetail.</strong> The taller blank, preparing it and cutting it off
      are on every part.</li>
      <li><strong>Hiding programming in the setup.</strong> A 5-axis program and its simulation take
      longer than a 3-axis one; on a one-off they can be the biggest line.</li>
      <li><strong>Quoting every job on the 5-axis because it is there.</strong> On a long run of a part
      with two or three faces, a 3-axis or a fixture plate with several parts may well be cheaper.</li>
      <li><strong>Forgetting the tolerance between faces.</strong> If a hole on one end must be true to
      a bore on the top, the 3-axis routing needs inspection and perhaps a fixture to hold it; price
      that, or quote the one-clamping routing.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>Each machine goes on your rate card with its own hourly and setup rate, CAM programming
    included. On a quote line you list the operations (here a programming line with setup minutes only,
    then each op on its machine), choose the blank from your material list, and add the anodize as an
    outside service with its lot minimum. ${SITE_NAME} prices every quantity break, every figure
    showing the rate it came from, and a line missing a time or a material is blocked rather than priced
    as if it were free. To compare routings, copy the line and change its operations and blank. It does
    not choose the routing or time the 5-axis program for you; from a STEP file it gives the blank size
    and a roughing, drilling and tapping time you can start from. Both routings above are priced to the
    cent the app gives for the same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>Building the cycle times:
    <a class="link" href="${href(ctx, "/how-to-estimate-cnc-machining-time")}">how to estimate CNC
    machining time</a>; the whole quote for a milled part:
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote a CNC machining
    job</a>; the rate for each machine:
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop
    hourly rate</a>; the break points:
    <a class="link" href="${href(ctx, "/quantity-price-breaks")}">quantity price breaks</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the rates, times and prices in it are made up. Check every
    quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next 5-axis job both ways", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches lathe shops make ("how to quote CNC turning", "how to quote lathe
 * work", "turned parts cost", "bar stock cost per part"). Method plus one made-up stainless pin: rpm
 * from surface speed, minutes per pass from the feed per revolution, roughing passes from the stock to
 * remove, parts per 12 ft bar after the cut allowance and remnant, priced in ./turning-example to the
 * cent the app's costing engine gives, with whole bars and by the length used
 * (apps/jobshop-quote/test/unit/site-turning-example.test.ts). No industry figures are quoted.
 */
export function turningGuidePage(ctx: RenderContext): Html {
  const e = TURN_EXAMPLE;
  const r = priceTurningExample(e);
  const [small, mid, large] = r.breaks;
  const [smallLen, , largeLen] = r.lengthUsedBreaks;
  if (!small || !mid || !large || !smallLen || !largeLen)
    throw new Error("the turning guide example quotes three quantities");
  const [face, rough, finish, partOff] = r.cuts;
  if (!face || !rough || !finish || !partOff) throw new Error("the turning example has four cuts");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const deburr = e.otherOperations[0];
  const firstArticle = e.otherOperations[1];
  const barCents = (e.barLengthIn / 12) * e.pricePerFootCents;
  const radialStock = (e.barDiameterIn - e.finishDiameterIn) / 2;
  const cutMin = r.cuts.reduce((s, c) => s + c.minutes, 0);
  const [smallBars, midBars, largeBars] = r.bars;
  const cutLine = (c: (typeof r.cuts)[number], what: string) =>
    html`<li><strong>${c.label}:</strong> ${c.sfm} sfm on ${c.diameterIn} in is ${Math.round(c.rpm)} rpm;
      ${c.passes === 1 ? "" : html`${c.passes} passes × `}${c.lengthIn} in ${what} at ${c.iprIn} in/rev =
      ${c.minutes.toFixed(3)} min.</li>`;
  const lines: [string, (b: (typeof r.breaks)[number]) => string][] = [
    ["Bars pulled", (b) => String(r.bars[r.breaks.indexOf(b)] ?? "")],
    ["Material (whole bars)", (b) => usdCents(b.materialCents)],
    ["Setup and first article", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Passivation (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote CNC turning and lathe parts</h1>
    <p class="lead">A turned part's quote comes down to three numbers: the cycle time, the setup, and how
    much bar the order really uses, which is the easiest of the three to undercount. Here is the
    method, a worked example at ${small.quantity}, ${mid.quantity} and ${large.quantity} pins, and the
    mistakes that lose money on jobs you win.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for what changes the price.</strong> Material and bar size, the
      diameters and their tolerances, surface finish, threads, cross holes and flats (a second operation
      or live tooling), concentricity and runout callouts, and the finish or plating. A missing material
      grade or finish is a question to the customer, not a guess.</li>
      <li><strong>Pick the bar and the cut length.</strong> The smallest standard bar that cleans up the
      largest diameter. Each part takes its finished length plus the part-off tool's width and a facing
      allowance off the bar.</li>
      <li><strong>Count parts per bar.</strong> Parts per bar = (bar length − the remnant the chuck or bar
      feeder leaves) ÷ cut length, rounded down. Bars for the order = parts to start ÷ parts per bar,
      rounded up.</li>
      <li><strong>Time each cut.</strong> rpm = surface speed (sfm) × 12 ÷ (π × diameter); minutes =
      length of cut ÷ (feed per rev × rpm), times the passes. Roughing passes = radial stock to remove,
      less what you leave to finish, ÷ depth of cut, rounded up. Add facing, finishing, drilling,
      threading and the part-off, then the time between cuts: tool indexes, rapids and the bar pull, timed
      on your own machines.</li>
      <li><strong>Add setup, secondary operations and outside processes.</strong> Loading the program,
      setting tools and proving out the first part once per job; deburring, inspection, any milling
      after the lathe; plating, passivation or heat treat with their lot minimums.</li>
      <li><strong>Add fallout and markup, then quote every quantity.</strong> Start enough parts to ship
      the good ones, and repeat the sum at each break, since the setup, the first bar and the vendor's
      minimum spread differently at each.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName}: ${e.materialName}, faced, turned from ${e.barDiameterIn} in to ${e.finishDiameterIn}
    in over ${e.turnLengthIn} in, parted off at ${e.partLengthIn} in long, deburred, inspected and
    passivated by a vendor. <strong>Every number here is made up to show the arithmetic</strong>; they are
    not recommended speeds, feeds, prices or rates for any material, machine or region. Use your own
    tooling maker's data and your own timing.</p>
    <h3>The cycle time</h3>
    <ul>
      ${cutLine(face, "radial")}
      <li><strong>Roughing passes:</strong> (${e.barDiameterIn} − ${e.finishDiameterIn}) ÷ 2 =
      ${radialStock} in of radial stock, less ${e.finishStockIn} in left to finish, is
      ${(radialStock - e.finishStockIn).toFixed(3)} in at ${e.roughDepthIn} in a pass: ${rough.passes}
      passes.</li>
      ${cutLine(rough, "long")}
      ${cutLine(finish, "long")}
      ${cutLine(partOff, "radial")}
      <li><strong>Between cuts:</strong> ${e.handlingMinutesPerPart} min a part for tool indexes, rapids
      and the bar pull. Cycle = ${cutMin.toFixed(3)} min cutting + ${e.handlingMinutesPerPart} =
      ${r.cycleMinutesExact.toFixed(3)} min, rounded up to ${r.cycleMinutes.toFixed(2)} min a part.</li>
    </ul>
    <p>The facing and part-off times are worked on the bar's diameter: on a lathe holding constant surface
    speed the spindle speeds up as the tool moves to the centre, up to the machine's limit, so a cut
    timed at the starting rpm errs long.</p>
    <h3>The bar</h3>
    <ul>
      <li><strong>Cut length:</strong> ${e.partLengthIn} in + ${e.cutAllowanceIn} in for the part-off
      tool and facing = ${r.cutLengthIn} in a part.</li>
      <li><strong>Parts per bar:</strong> ${e.barLengthIn} in bars (${e.barLengthIn / 12} ft) less a
      ${e.barRemnantIn} in remnant is ${e.barLengthIn - e.barRemnantIn} in usable ÷ ${r.cutLengthIn} in =
      ${r.partsPerBar} parts a bar.</li>
      <li><strong>Price:</strong> ${usdCents(e.pricePerFootCents)} a foot, ${usdCents(barCents)} a bar.
      With ${pctBps(e.falloutBps)} fallout, ${small.quantity} pins start ${small.starts} (${smallBars}
      bar), ${mid.quantity} start ${mid.starts} (${midBars} bars) and ${large.quantity} start
      ${large.starts} (${largeBars} bars).</li>
    </ul>
    <h3>The rest</h3>
    <ul>
      <li><strong>${machineName(e.lathe.machine)}</strong> at ${rateOf(e.lathe.machine)} an hour:
      ${e.lathe.setupMinutes} min setup, ${r.cycleMinutes.toFixed(2)} min a part.</li>
      <li><strong>${machineName(deburr?.machine ?? 1)}</strong> at ${rateOf(deburr?.machine ?? 1)} an
      hour: deburr and inspect, ${deburr?.cycleMinutesPerPart ?? 0} min a part; a
      ${firstArticle?.setupMinutes ?? 0} min first-article check once per job.</li>
      <li><strong>${e.finishingName}:</strong> ${usdCents(e.finishingPerPartCents)} a part, minimum
      ${usdCents(e.finishingLotChargeCents)} a lot.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material,
      ${pctBps(e.outsideServiceMarkupBps)} on the outside service, none on labor (the shop rates are taken
      to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up stainless pin at three quantities, with whole bars charged. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity.toLocaleString("en-US")} pins</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>On a short run the bar decides more than the metal in the part.</strong> ${small.quantity}
      pins use ${small.starts} × ${r.cutLengthIn} in = ${small.starts * r.cutLengthIn} in of a
      ${e.barLengthIn} in bar. Charged by the length used, the material is ${usdCents(smallLen.materialCents)}
      and the price each ${usdCents(smallLen.unitPriceCents)}; charged the whole bar, it is
      ${usdCents(small.materialCents)} and ${usdCents(small.unitPriceCents)}. Which is right depends on
      whether the rest of that bar will be used on another job soon; decide it per material, not per
      quote.</li>
      <li><strong>Setup is the price of a small order.</strong> The ${usdCents(small.setupCents)} of setup
      and first article and the ${usdCents(e.finishingLotChargeCents)} passivation minimum are
      ${Math.round(((small.setupCents + small.finishingCents) / small.costCents) * 100)}% of the cost at
      ${small.quantity} pins; at ${large.quantity} the same setup is
      ${usdCents(Math.round(large.setupCents / large.quantity))} a pin. That is why the price each falls from ${usdCents(small.unitPriceCents)} to
      ${usdCents(mid.unitPriceCents)} to ${usdCents(large.unitPriceCents)}.</li>
      <li><strong>At volume it is cycle time and bar.</strong> At ${large.quantity} pins, run time
      (${usdCents(large.runCents)}) and bar (${usdCents(large.materialCents)}) are
      ${Math.round(((large.runCents + large.materialCents) / large.costCents) * 100)}% of the cost. Each
      second off the cycle is worth ${usdCents(Math.round((1 / 60 / 60) * (e.machines[e.lathe.machine]?.hourlyRateCents ?? 0) * large.starts))}
      on this order, and whole bars matter less: priced by the length used, the ${large.quantity} would be
      ${usdCents(largeLen.unitPriceCents)} each instead of ${usdCents(large.unitPriceCents)}.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Pricing the metal in the part.</strong> The part-off tool, the facing stock and the
      remnant at the end of every bar are bought too. On a short part they can be a large share of the
      bar.</li>
      <li><strong>Counting only cutting time.</strong> Tool indexes, rapids, the bar pull and the
      spindle coming up to speed are time on the machine on every part; time a real cycle and add them.</li>
      <li><strong>One roughing pass where the stock needs three.</strong> Work the passes out from the
      stock to remove and the depth your tooling takes in that material.</li>
      <li><strong>Forgetting the second operation.</strong> Cross holes, flats, hex features and back-side
      work need live tooling, a sub-spindle or a trip to the mill, each with its own setup and cycle.</li>
      <li><strong>Leaving out deburring and inspection.</strong> Hand deburring threads and cross holes
      and checking tight diameters take time on every part.</li>
      <li><strong>Missing the outside minimum.</strong> Plating, passivation and heat treat have lot
      charges; on a small order the minimum is the whole charge.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not compute lathe cycle times: you work out the times above and type them in.
    What it does do is the bar. A rate-card material can be priced by the foot, with the cut allowance,
    the bar length the shop buys and the remnant each bar leaves. A quote line with a round blank then
    counts parts per bar, charges whole bars for the parts started (or, with no bar length, the length
    used plus the row's scrap), prints the arithmetic ("${e.partLengthIn} in blank + ${e.cutAllowanceIn}
    in cut allowance = ${r.cutLengthIn} in per part ... ${r.partsPerBar} parts per bar"), and puts the cut list
    and the bars to pull on the job traveler once the quote is won. Fallout, the lathe and bench at their
    own rates, the passivation with its lot minimum and every quantity break follow, and a line missing
    a time or a material is blocked rather than priced as if it were free. The example above is priced to
    the cent the app gives for the same inputs, both ways, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a> or read about
    <a class="link" href="${href(ctx, "/material-price-tracking")}">material price tracking</a>.</p>
    ${shotFigure(ctx, SHOTS.quoteLineTurned, "A turned part priced in the app: a made-up stainless valve stem from a round bar blank, the bar priced by the foot with the parts per bar and whole bars charged, one operation on the lathe at its own rate, and the price at 50, 200 and 500 pieces with the rate behind each figure listed under the table. Made-up shop and part.")}
    <p>Diameters ground after the lathe:
    <a class="link" href="${href(ctx, "/how-to-quote-cylindrical-grinding")}">how to quote cylindrical
    and centerless grinding</a>; gears cut from a turned blank:
    <a class="link" href="${href(ctx, "/how-to-quote-gear-hobbing")}">how to quote gear hobbing</a>;
    external threads cut or rolled:
    <a class="link" href="${href(ctx, "/how-to-quote-thread-rolling")}">how to quote thread rolling</a>;
    a keyway through the bore:
    <a class="link" href="${href(ctx, "/how-to-quote-broaching")}">how to quote broaching</a>;
    a bore honed to size:
    <a class="link" href="${href(ctx, "/how-to-quote-honing")}">how to quote honing</a>;
    a long hole down the center:
    <a class="link" href="${href(ctx, "/how-to-quote-gun-drilling")}">how to quote gun drilling</a>;
    stainless parts passivated in house:
    <a class="link" href="${href(ctx, "/how-to-quote-passivation")}">how to quote passivation</a>;
    blanks sawn off the bar before the lathe:
    <a class="link" href="${href(ctx, "/how-to-quote-saw-cutting")}">how to quote saw cutting</a>;
    the same turned part in brass and in plated steel:
    <a class="link" href="${href(ctx, "/how-to-quote-brass-machining")}">how to quote brass machining</a>.</p>
    <p>For milled parts, see <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to
    quote a CNC machining job</a> and <a class="link" href="${href(ctx, "/how-to-estimate-cnc-machining-time")}">how
    to estimate CNC machining time</a>; for your shop rate,
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop hourly
    rate</a>; for what goes on the quote you send, the
    <a class="link" href="${href(ctx, "/machine-shop-quote-template")}">machine shop quote template</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the speeds, feeds, prices, times and rates in it are made up.
    Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next turned part this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches Swiss shops and their estimators make ("how to quote Swiss
 * machining", "Swiss screw machine quote", "Swiss turning cost per part", "Swiss vs CNC lathe").
 * Method plus one made-up stainless pin quoted two ways: a Swiss-type lathe in one operation (the
 * sub-spindle overlapped with the main side, ground bar, a longer remnant) and a CNC lathe with a bar
 * feeder plus a back-end op and a mill op, both priced in ./swiss-example to the cent the app's costing
 * engine gives, with the quantity where the Swiss starts to quote lower
 * (apps/jobshop-quote/test/unit/site-swiss-example.test.ts). No industry figures are quoted.
 */
export function swissGuidePage(ctx: RenderContext): Html {
  const e = SWISS_EXAMPLE;
  const r = priceSwissExample(e);
  const [s0, s1, s2] = r.swiss.breaks;
  const [l0, l1, l2] = r.lathe.breaks;
  if (!s0 || !s1 || !s2 || !l0 || !l1 || !l2)
    throw new Error("the Swiss guide example quotes three quantities");
  const cross = swissCrossover(e);
  if (cross === null) throw new Error("the Swiss guide example has a crossover quantity");
  const st = r.swissTimes;
  const lt = r.latheTimes;
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const qty = (n: number) => n.toLocaleString("en-US");
  const min3 = (m: number) => m.toFixed(3);
  const cutLine = (c: TimedSwissCut) =>
    html`<li><strong>${c.label}:</strong> ${c.sfm} sfm on ${c.diameterIn} in asks
      ${Math.round(c.rpmAsked).toLocaleString("en-US")} rpm${
        c.limited ? html`, held to the ${c.maxRpm.toLocaleString("en-US")} rpm limit` : ""
      }; ${c.lengthIn} in at ${c.iprIn} in/rev = ${min3(c.minutes)} min.</li>`;
  const lines: [string, (b: SwissBreak, p: typeof r.swiss) => string][] = [
    ["Bars pulled", (b, p) => String(p.bars[p.breaks.indexOf(b)] ?? "")],
    ["Material (whole bars)", (b) => usdCents(b.materialCents)],
    ["Setups and first article", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Passivation (outside)", (b) => usdCents(b.finishingCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const routingTable = (p: typeof r.swiss, caption: string) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption} Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${p.breaks.map((b) => html`<th scope="col">${qty(b.quantity)} pins</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${p.breaks.map((b) => html`<td>${cell(b, p)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  const opList = (ops: typeof r.swiss.operations) =>
    html`<ul>${ops.map(
      (o) =>
        html`<li>${o.label}: ${machineName(o.machine)} at ${rateOf(o.machine)} an hour, ${[o.setupMinutes > 0 ? `${o.setupMinutes} min setup` : "", o.cycleMinutesPerPart > 0 ? `${o.cycleMinutesPerPart.toFixed(2)} min a part` : ""].filter(Boolean).join(", ")}.</li>`,
    )}</ul>`;
  const barLine = (m: typeof e.swiss.material, p: typeof r.swiss) =>
    html`${m.name}, ${usdCents(m.pricePerFootCents)} a foot in ${m.barLengthIn / 12} ft bars; ${e.partLengthIn} in
    part + ${m.cutAllowanceIn} in part-off and facing = ${p.cutLengthIn.toFixed(2)} in a part; (${m.barLengthIn} −
    ${m.barRemnantIn} in remnant) ÷ ${p.cutLengthIn.toFixed(2)} = ${p.partsPerBar} parts a bar`;
  const swissRate = e.machines[e.swiss.machine]?.hourlyRateCents ?? 0;
  const secondWorth = Math.round((1 / 60 / 60) * swissRate * s2.starts);
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote Swiss machining</h1>
    <p class="lead">A Swiss-type lathe bills more an hour, takes hours to set up and wants ground bar,
    and on a small, busy part it still wins, because it does in one cycle what a lathe needs three
    operations for. Here is the method, the cycle time with the sub-spindle overlapped, and one made-up
    pin quoted on a Swiss and on a lathe and mill at ${qty(s0.quantity)}, ${qty(s1.quantity)} and
    ${qty(s2.quantity)}, with the quantity where the Swiss starts to quote lower.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for what decides the machine.</strong> A small diameter against a long
      length, cross holes and flats, back-side features, tight concentricity between the ends, and the
      quantity. A part a lathe can finish in one op rarely needs a Swiss; one with work on both ends and
      across it often does.</li>
      <li><strong>Pick the bar.</strong> A guide bushing needs a bar held to a close diameter, usually
      centerless ground, which costs more a foot than cold-drawn. Each bar also leaves a longer remnant
      (the length between the guide bushing and the collet that the headstock cannot feed), so count
      parts per bar with your machine's own remnant.</li>
      <li><strong>Time the main side.</strong> Each cut: rpm = surface speed (sfm) × 12 ÷ (π ×
      diameter), held to the spindle's or the live tool's top speed; minutes = length ÷ (feed per rev ×
      rpm). Small diameters hit the limit, so a cut timed at the asked speed errs short. Add the tool
      changes on the gang slide.</li>
      <li><strong>Time the sub-spindle, and overlap it.</strong> Back-side work runs while the main side
      cuts the next part, so the cycle is the longer of the two sides plus the pick-off that neither
      side can overlap. If the back side is the longer one, it sets the pace, and moving a feature to the
      main side saves time.</li>
      <li><strong>Price the setup honestly.</strong> Tooling up a gang slide, fitting the guide bushing
      to the bar, proving out both spindles and a first article: hours, not minutes, once per job.</li>
      <li><strong>Quote the job on both routings if a lathe could make it.</strong> At low quantities
      the Swiss's setup and bar lose; at volume its single cycle wins. Price every break both ways and
      quote the lower, or quote the routing your capacity allows.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName}: 303 stainless from ${e.barDiameterIn} in bar, a 0.188 in body and a 0.125 in nose,
    a 1/16 in cross hole, a drilled back end, ${e.partLengthIn} in long, deburred, inspected and
    passivated by a vendor. <strong>Every number here is made up to show the arithmetic</strong>; they are
    not recommended speeds, feeds, prices, rates or machine limits for any material, machine or region.
    Use your own tooling maker's data and your own timing.</p>
    <h3>On the Swiss: one operation</h3>
    <p>Main side, one cut after another:</p>
    <ul>
      ${st.main.map(cutLine)}
      <li><strong>Tool changes and moves:</strong> ${e.swiss.mainHandlingMinutes} min. Main side =
      ${min3(st.mainMinutes)} min.</li>
    </ul>
    <p>Sub-spindle, during the next part's main side:</p>
    <ul>
      ${st.sub.map(cutLine)}
      <li><strong>Moves:</strong> ${e.swiss.subHandlingMinutes} min. Sub side = ${min3(st.subMinutes)}
      min.</li>
    </ul>
    <p>Cycle = the longer side, ${min3(Math.max(st.mainMinutes, st.subMinutes))} min, + ${e.swiss.transferMinutes}
    min pick-off = ${min3(st.cycleMinutesExact)} min, rounded up to ${st.cycleMinutes.toFixed(2)} min
    (${Math.round(st.cycleMinutes * 60)} seconds) a part. Timed one after another, the same cuts would
    take ${min3(st.mainMinutes + st.subMinutes + e.swiss.transferMinutes)} min.</p>
    <p>Bar: ${barLine(e.swiss.material, r.swiss)}.</p>
    ${opList(r.swiss.operations)}
    <h3>On a lathe and a mill: three operations</h3>
    <ul>
      ${lt.turn.map(cutLine)}
      <li><strong>Op 1, with tool indexes, rapids and the bar pull</strong> (${e.lathe.turnHandlingMinutes}
      min): ${min3(lt.turnMinutes)} min.</li>
      ${lt.back.map(cutLine)}
      <li><strong>Op 2, chucking each part again</strong> (${e.lathe.backLoadMinutes} min):
      ${min3(lt.backMinutes)} min.</li>
      ${lt.cross.map(cutLine)}
      <li><strong>Op 3, loading the fixture</strong> (${e.lathe.crossLoadMinutes} min):
      ${min3(lt.crossMinutes)} min.</li>
    </ul>
    <p>Bar: ${barLine(e.lathe.material, r.lathe)}.</p>
    ${opList(r.lathe.operations)}
    <p>Both: ${e.finishingName} at ${usdCents(e.finishingPerPartCents)} a part, minimum
    ${usdCents(e.finishingLotChargeCents)} a lot; ${pctBps(e.falloutBps)} fallout;
    ${pctBps(e.materialMarkupBps)} markup on material, ${pctBps(e.outsideServiceMarkupBps)} on the outside
    service, none on labor (the shop rates are taken to hold the margin already); a
    ${usdCents(e.minimumLineCents)} minimum per line.</p>
    ${routingTable(r.swiss, "The made-up pin on the Swiss-type lathe, ground bar, whole bars charged.")}
    ${routingTable(r.lathe, "The same pin on a CNC lathe and a mill, cold-drawn bar, whole bars charged.")}
    <p>What the tables show:</p>
    <ul>
      <li><strong>At ${qty(s0.quantity)} pins the lathe quotes lower.</strong> ${usdCents(l0.unitPriceCents)}
      each against ${usdCents(s0.unitPriceCents)}: the Swiss's ${usdCents(s0.setupCents)} of setup and
      first article is more than the ${usdCents(l0.setupCents)} for three short lathe and mill setups and the same first article,
      and ${qty(s0.starts)} parts are too few for the faster cycle to pay it back.</li>
      <li><strong>From ${qty(cross)} pins the Swiss quotes lower.</strong> It runs a part in
      ${r.swiss.cycleMinutesPerPart.toFixed(2)} machine-and-bench minutes against
      ${r.lathe.cycleMinutesPerPart.toFixed(2)} over three operations, so run time at ${qty(s1.quantity)}
      is ${usdCents(s1.runCents)} against ${usdCents(l1.runCents)}, and at ${qty(s2.quantity)}
      ${usdCents(s2.runCents)} against ${usdCents(l2.runCents)}: ${usdCents(s2.unitPriceCents)} a pin
      against ${usdCents(l2.unitPriceCents)}.</li>
      <li><strong>The bar is a small share of a small part.</strong> Ground bar at
      ${usdCents(e.swiss.material.pricePerFootCents)} a foot and a ${e.swiss.material.barRemnantIn} in
      remnant cost ${usdCents(s2.materialCents - l2.materialCents)} more than cold-drawn at
      ${qty(s2.quantity)} pins; it decides little here. On a larger diameter or an expensive alloy, the
      remnant on every bar matters more.</li>
      <li><strong>At volume, seconds are the price.</strong> Each second off the Swiss cycle is worth
      ${usdCents(secondWorth)} on the ${qty(s2.quantity)}-pin order.</li>
    </ul>
    <p>The crossover belongs to this part, not to Swiss work in general. A longer setup, a slower cycle,
    a back side that sets the pace, or a lathe with live tools and a sub-spindle of its own all move it.
    So does capacity: a Swiss already booked for months quotes differently from one standing idle.</p>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Adding the two sides' times.</strong> The sub-spindle overlaps the main side; quote the
      longer side plus the pick-off, and check which side sets the pace.</li>
      <li><strong>Timing small diameters at the asked speed.</strong> A 0.06 in drill at a normal surface
      speed asks more rpm than many live tools run; time it at the limit.</li>
      <li><strong>Pricing cold-drawn bar for a guide bushing.</strong> Ground bar costs more, and a bar
      that does not fit the bushing is a setup lost.</li>
      <li><strong>Using a lathe's remnant.</strong> The Swiss leaves more of each bar; count parts per
      bar with its own remnant.</li>
      <li><strong>Quoting a short run at a long run's setup share.</strong> Hours of tooling up are paid
      by the order, whatever its size; quote every break.</li>
      <li><strong>Leaving out the second operations a lathe would need.</strong> When comparing, the
      lathe's quote carries the back-end op, the mill op and their handling on every part.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not compute lathe or Swiss cycle times, and does not pick the machine: you work
    out the times above and type them in. What it does do is the bar and the arithmetic around it. A
    rate-card material can be priced by the foot, with the cut allowance, the bar length and the
    remnant, so the ground bar and the cold-drawn bar are two materials with their own remnants. A quote
    line counts parts per bar, charges whole bars for the parts started, prints the arithmetic, and puts
    the bars to pull on the job traveler once the quote is won. Copy the line, change its material and
    operations, and the same quantities are priced on both routings. The example above is priced to the
    cent the app gives for the same inputs, both ways, and its crossover is checked, by a test in its
    code. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For lathe work in general, see <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how to
    quote CNC turning and lathe parts</a>; for external threads cut or rolled,
    <a class="link" href="${href(ctx, "/how-to-quote-thread-rolling")}">how to quote thread rolling</a>;
    for choosing between machines on a milled part,
    <a class="link" href="${href(ctx, "/how-to-quote-5-axis-machining")}">how to quote 5-axis machining</a>;
    for the breaks themselves, <a class="link" href="${href(ctx, "/quantity-price-breaks")}">quantity price
    breaks</a>; for passivation and plating lots,
    <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how to quote outside
    processing</a>, and for passivating on your own line,
    <a class="link" href="${href(ctx, "/how-to-quote-passivation")}">how to quote passivation</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the speeds, feeds, limits, prices, times and rates in it are made
    up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next Swiss job both ways", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches estimators make for work sent to a vendor ("how to quote outside
 * processing", "heat treat cost per pound", "how to quote anodizing", "outside service markup machine
 * shop", "plating lot charge"). Method plus one made-up steel block hardened by a heat treater who
 * charges by the pound and black oxided by a second vendor, priced in ./outside-processing-example to
 * the cent the app's costing engine gives, next to the "naive" quote that multiplies the vendors'
 * per-part prices by the quantity (apps/jobshop-quote/test/unit/site-outside-processing-example.test.ts).
 * No industry prices are quoted.
 */
export function outsideProcessingGuidePage(ctx: RenderContext): Html {
  const e = OUTSIDE_EXAMPLE;
  const r = priceOutsideExample(e);
  const [small, mid, large] = r.breaks;
  const [nSmall, nMid, nLarge] = r.naiveBreaks;
  const [heat, coat] = r.charges;
  const [heatSvc, coatSvc] = r.services;
  if (!small || !mid || !large || !nSmall || !nMid || !nLarge)
    throw new Error("the outside processing guide example quotes three quantities");
  if (!heat || !coat || !heatSvc || !coatSvc)
    throw new Error("the example has two outside services");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const pctOf = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const qty = (n: number) => n.toLocaleString("en-US");
  const outsideOf = (b: (typeof r.breaks)[number]) => b.finishingCents + b.extrasCents;
  const extrasTotal = e.extras.reduce((s, x) => s + x.lotCents, 0);
  const lines: [string, (b: (typeof r.breaks)[number], i: number) => string][] = [
    ["Parts started", (b) => qty(b.starts)],
    ["Material", (b) => usdCents(b.materialCents)],
    ["Setup and first article", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    [
      "Heat treat (outside)",
      (_b, i) => `${usdCents(heat.cents[i] ?? 0)}${heat.atMinimum[i] ? " (minimum)" : ""}`,
    ],
    [
      "Black oxide (outside)",
      (_b, i) => `${usdCents(coat.cents[i] ?? 0)}${coat.atMinimum[i] ? " (minimum)" : ""}`,
    ],
    ["Freight and certificate", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  const naiveRow = (label: string, f: (n: (typeof r.naiveBreaks)[number], i: number) => string) =>
    html`<tr><th scope="row">${label}</th>${r.naiveBreaks.map((n, i) => html`<td>${f(n, i)}</td>`)}</tr>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote outside processing: heat treat, anodize and plating</h1>
    <p class="lead">Work you send out is the one part of a quote whose price someone else sets, and the
    vendor's minimum charge is easy to miss. On a short run it can be most of the price. Here is the
    method, a worked example at ${small.quantity}, ${mid.quantity} and ${large.quantity} parts, and what
    the quote looks like if you just multiply the vendor's per-part price by the quantity.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the drawing for every process after machining.</strong> Heat treat and the
      hardness, anodize type, class and colour, plating and thickness, black oxide, passivation, paint or
      powder coat, and the spec each one calls out (for example MIL-A-8625 for anodize or AMS 2759 for
      steel heat treat). Note masked surfaces, threads to protect and any certificate the customer wants
      back. A finish with no spec is a question to the customer, not a guess.</li>
      <li><strong>Get each vendor's price in the unit they bill.</strong> Heat treaters often price by the
      pound of parts, platers and anodizers by the part, the rack or the area, and nearly all of them
      have a minimum charge per lot. Ask for masking, racking, stripping and certificate charges and the
      turnaround as well.</li>
      <li><strong>Turn it into a price per part and a lot minimum.</strong> A per-pound price times the
      finished part's weight (what goes in the furnace, not the blank) is the per-part charge. The
      vendor bills the larger of per-part × parts sent and the lot minimum.</li>
      <li><strong>Count the parts you send, not the parts you ship.</strong> With fallout, you machine
      and send more parts than the order, and the vendor charges for each one.</li>
      <li><strong>Add the cost of getting it there and back.</strong> Freight or the driver's time to each
      vendor and back, packaging, and the certificates. These are per lot, so they hit a small order
      hardest.</li>
      <li><strong>Mark it up and quote every quantity.</strong> A markup on outside work pays for
      chasing the vendor, the parts' time off your floor and the risk of a rejected lot. Repeat the sum
      at each break: the minimums spread differently at each.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName}: ${e.materialName}, milled from a ${e.blank.lengthIn} × ${e.blank.widthIn} ×
    ${e.blank.thicknessIn} in blank in two setups, deburred and inspected, then hardened and tempered
    by a heat treater who charges by the pound and black oxided by a second vendor.
    <strong>Every number here is made up to show the arithmetic</strong>; they are not prices, rates
    or minimums for any vendor, process or region. Use your own vendors' quotes.</p>
    <h3>The outside services</h3>
    <ul>
      <li><strong>${heatSvc.name}:</strong> ${usdCents(e.heatTreatPerLbCents)} a pound. The machined
      block weighs ${e.finishedWeightLb} lb (from the model; the blank was ${r.blankWeightLb.toFixed(2)}
      lb), so ${e.finishedWeightLb} × ${usdCents(e.heatTreatPerLbCents)} = ${usdCents(heatSvc.perPartCents)}
      a part, with a ${usdCents(heatSvc.lotChargeCents)} minimum a lot. The minimum stops binding at
      ${usdCents(heatSvc.lotChargeCents)} ÷ ${usdCents(heatSvc.perPartCents)} = ${heat.crossoverStarts}
      parts sent.</li>
      <li><strong>${coatSvc.name}:</strong> ${usdCents(coatSvc.perPartCents)} a part, minimum
      ${usdCents(coatSvc.lotChargeCents)} a lot, which stops binding at ${coat.crossoverStarts} parts.</li>
      ${e.extras.map((x) => html`<li><strong>${x.label}:</strong> ${usdCents(x.lotCents)} a lot.</li>`)}
    </ul>
    <h3>The rest</h3>
    <ul>
      <li><strong>Material:</strong> ${r.blankWeightLb.toFixed(2)} lb a blank at
      ${usdCents(e.pricePerLbCents)} a pound plus ${pctBps(e.scrapBps)} for kerf and facing, at least
      ${usdCents(e.materialMinChargeCents)} a line.</li>
      ${e.operations.map(
        (o) =>
          html`<li><strong>${o.label}</strong> on the ${machineName(o.machine).toLowerCase()} at
          ${rateOf(o.machine)} an hour: ${[
            o.setupMinutes ? `${o.setupMinutes} min setup` : "",
            o.cycleMinutesPerPart ? `${o.cycleMinutesPerPart} min a part` : "",
          ]
            .filter(Boolean)
            .join(", ")}.</li>`,
      )}
      <li><strong>Fallout:</strong> ${pctBps(e.falloutBps)}, so ${small.quantity} parts start
      ${small.starts}, ${mid.quantity} start ${mid.starts} and ${large.quantity} start ${large.starts},
      and both vendors are paid on the parts started.</li>
      <li><strong>Markup:</strong> ${pctBps(e.outsideServiceMarkupBps)} on the outside services,
      ${pctBps(e.materialMarkupBps)} on material, freight and the certificate (bought-in costs), none on
      labor (the shop rates are taken to hold the margin already); a ${usdCents(e.minimumLineCents)}
      minimum per line.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up steel block at three quantities. "(minimum)" marks a vendor's lot minimum setting the charge. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.breaks.map((b) => html`<th scope="col">${qty(b.quantity)} parts</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.breaks.map((b, i) => html`<td>${cell(b, i)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>

    <h2>The quote you get by multiplying</h2>
    <p>The common shortcut is to take each vendor's per-part price, multiply it by the quantity and add
    it at cost: no minimums, no freight, no certificate, no markup. Priced that way, with everything
    else the same:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The same block with the outside work priced as per-part × parts only. Shortfall = the full quote's line total less this one's.</caption>
        <thead><tr><th scope="col">Line</th>${r.naiveBreaks.map((n) => html`<th scope="col">${qty(n.quantity)} parts</th>`)}</tr></thead>
        <tbody>
          ${naiveRow("Outside work", (n) => usdCents(n.finishingCents))}
          ${naiveRow("Price each", (n) => usdCents(n.unitPriceCents))}
          ${naiveRow("Line total", (n) => usdCents(n.totalCents))}
          ${naiveRow("Shortfall", (n, i) => usdCents((r.breaks[i]?.totalCents ?? 0) - n.totalCents))}
        </tbody>
      </table>
    </div>
    <p>What the two tables show:</p>
    <ul>
      <li><strong>On a short run the minimums are the outside price.</strong> At ${small.quantity} parts
      the vendors would bill ${usdCents(heatSvc.perPartCents * small.starts)} and
      ${usdCents(coatSvc.perPartCents * small.starts)} by the part; they bill
      ${usdCents(heatSvc.lotChargeCents)} and ${usdCents(coatSvc.lotChargeCents)}. With freight and the
      certificate, outside costs are ${usdCents(outsideOf(small))}, ${pctOf(outsideOf(small), small.costCents)}
      of the cost. The multiplied quote comes to ${usdCents(nSmall.totalCents)} against
      ${usdCents(small.totalCents)}: ${pctOf(nSmall.totalCents, small.totalCents)} of what the job
      should be priced at.</li>
      <li><strong>The minimums still bind at ${mid.quantity}.</strong> ${mid.starts} parts sent is below
      both break-even counts (${coat.crossoverStarts} and ${heat.crossoverStarts}), so the outside
      charge is the same ${usdCents(mid.finishingCents)} as at ${small.quantity}. The shortfall is
      ${usdCents(mid.totalCents - nMid.totalCents)}, about ${usdCents(Math.round((mid.totalCents - nMid.totalCents) / mid.quantity))}
      a part, which is easy to miss in a ${usdCents(mid.totalCents)} quote.</li>
      <li><strong>At volume the gap is the freight and the markup.</strong> At ${large.quantity} parts
      both vendors bill by the part, so the multiplied outside cost is right; what is still missing is
      ${usdCents(extrasTotal)} of freight and certificate and the markup on outside work, a shortfall of
      ${usdCents(large.totalCents - nLarge.totalCents)}.</li>
      <li><strong>The price each falls</strong> from ${usdCents(small.unitPriceCents)} to
      ${usdCents(mid.unitPriceCents)} to ${usdCents(large.unitPriceCents)}, and the lot minimums and
      freight are a large part of why. When a customer orders small lots of a repeat part, it can pay to
      offer a larger run held in stock, or to send it out with other jobs going to the same vendor.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Pricing the vendor's per-part rate without the lot minimum.</strong> Above: the
      smaller the order, the bigger the miss.</li>
      <li><strong>Weighing the blank, or nothing.</strong> A per-pound price applies to what goes in the
      furnace. Use the finished weight, and include any fixture or basket weight the vendor charges
      for.</li>
      <li><strong>Sending the order quantity.</strong> Spares for fallout and first articles go through
      the vendor too, and are billed.</li>
      <li><strong>Forgetting the trip.</strong> Freight or a driver's half day each way, packaging, and the
      certificate are real costs on every lot.</li>
      <li><strong>Quoting a stale vendor price.</strong> Platers and heat treaters change prices and
      minimums; keep their current quotes on file and date them.</li>
      <li><strong>Leaving vendor days out of the lead time.</strong> The parts are off your floor for the
      vendor's turnaround plus the trips. Add it to the date you promise; see
      <a class="link" href="${href(ctx, "/machine-shop-lead-time")}">quoting lead times from shop
      load</a>.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>In ${SITE_NAME} each finishing step is a rate-card entry with a per-part charge and a lot minimum,
    marked as an outside service or done in house. Outside services take their own markup, separate
    from labor and material, and freight, certificates and other bought-in items go on a line as extras,
    per part or per lot. A quote line prices each break the way the tables above do: the vendor's charge
    is the larger of per-part × parts started and the lot minimum, and the quote's basis prints each
    finish's per-part charge and minimum. ${SITE_NAME} does not price a finish by the pound or by area: type
    the per-part charge you work out from the vendor's quote. The example above is priced to the cent
    the app gives for the same inputs, both ways, checked by a test in its code. Finishing entries can
    be imported from a CSV with the rest of the rate card, and a
    won quote's <a class="link" href="${href(ctx, "/job-traveler-software")}">job traveler</a> lists the
    finishing and outside services after the operations.</p>
    <p>For the rest of the quote, see <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how
    to quote a CNC machining job</a>, <a class="link" href="${href(ctx, "/how-to-quote-cnc-turning")}">how
    to quote turned parts</a> and <a class="link" href="${href(ctx, "/how-to-quote-sheet-metal")}">sheet
    metal</a>; for your shop rate, <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to
    work out a machine shop hourly rate</a>; for heat treating in your own furnace, or
    as a heat treater: <a class="link" href="${href(ctx, "/how-to-quote-heat-treating")}">how to quote heat
    treating</a>; for anodizing on your own line, or as an anodizer:
    <a class="link" href="${href(ctx, "/how-to-quote-anodizing")}">how to quote anodizing</a>; for zinc
    plating in your own barrel line, or as a plater:
    <a class="link" href="${href(ctx, "/how-to-quote-plating")}">how to quote plating</a>; for stainless
    passivation on your own line, or as a passivator:
    <a class="link" href="${href(ctx, "/how-to-quote-passivation")}">how to quote passivation</a>; for black
    oxide in bulk baskets, on your own line or as a finisher:
    <a class="link" href="${href(ctx, "/how-to-quote-black-oxide")}">how to quote black oxide</a>; for chem
    film on racked aluminum parts, on your own line or as a finisher:
    <a class="link" href="${href(ctx, "/how-to-quote-chem-film")}">how to quote chem film</a>; for
    glass bead blasting in a cabinet, masked or not:
    <a class="link" href="${href(ctx, "/how-to-quote-bead-blasting")}">how to quote bead blasting</a>; for what goes on the quote you send, the
    <a class="link" href="${href(ctx, "/machine-shop-quote-template")}">machine shop quote template</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax,
    engineering or financial advice, and the prices, minimums, times and rates in it are made up.
    Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next outside-processed part this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches estimators make for machining time ("how to estimate CNC machining
 * time", "CNC cycle time calculation", "machining time formula", "material removal rate"). Method plus
 * one made-up manifold block: spindle speed and feed from surface speed and chip load, removal rate
 * from width and depth of cut, then the roughing, drilling and tapping minutes the app suggests from a
 * STEP model, computed in ./cycle-time-example and checked against the app's own suggestions
 * (apps/jobshop-quote/test/unit/site-cycle-time-example.test.ts). No feeds, speeds or industry figures
 * are recommended.
 */
export function cycleTimeGuidePage(ctx: RenderContext): Html {
  const e = CYCLE_EXAMPLE;
  const r = cycleTimeExample(e);
  const ro = e.roughing;
  const d = e.drilling;
  const rate = usdCents(e.hourlyRateCents);
  const f2 = (n: number) => n.toFixed(2);
  const runCents = (min: number) => Math.round((min / 60) * e.hourlyRateCents);
  const setupCents = runCents(e.setupMinutes);
  const [few, many] = e.quantities;
  if (few === undefined || many === undefined)
    throw new Error("the cycle time guide example quotes two quantities");
  const tenPctMissCents = Math.round(
    ((r.cycleMinutesPerPart * 0.1) / 60) * e.hourlyRateCents * many,
  );
  const roughShare = Math.round((r.roughing.cycleMinutesPerPart / r.cycleMinutesPerPart) * 100);
  const nonCutMinutes = e.typed
    .filter((t) => !t.label.startsWith("Finish"))
    .reduce((s, t) => s + t.cycleMinutesPerPart, 0);
  const rows: [string, string, number][] = [
    [
      r.roughing.label,
      `${f2(r.removedIn3)} in³ ÷ ${f2(r.removalRateIn3PerMin)} in³/min, to the tenth (suggested by the app)`,
      r.roughing.cycleMinutesPerPart,
    ],
    [
      r.drill.label,
      `${r.holeLocations} × ${d.secondsPerHole} s + ${f2(r.totalDepthIn)} in ÷ ${f2(r.drillFeedInPerMin)} in/min + ${r.extraPecks} pecks × ${d.secondsPerPeck} s, up to the hundredth (suggested)`,
      r.drill.cycleMinutesPerPart,
    ],
    [
      r.tap.label,
      `${r.tappedHoles} × ${e.secondsPerTappedHole} s (suggested once the size is marked threaded)`,
      r.tap.cycleMinutesPerPart,
    ],
    ...e.typed.map((t): [string, string, number] => [
      t.label,
      `${t.basis} (typed)`,
      t.cycleMinutesPerPart,
    ]),
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to estimate CNC machining time for a quote</h1>
    <p class="lead">Cycle time is the number a machining quote rests on: every minute of it is billed on
    every part. Here is how to build it up from the cut, the holes and the time the spindle isn't cutting,
    a worked example, and the mistakes that make a won job lose money.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in five steps</h2>
    <ol>
      <li><strong>Work out the feed from the tool.</strong> Spindle speed (rpm) = surface speed (SFM) ×
      12 ÷ (π × tool diameter), the familiar SFM × 3.82 ÷ D. Feed (in/min) = rpm × flutes × chip load.
      Take surface speed and chip load from your tooling supplier's data for the material, and cap rpm at
      your spindle's limit.</li>
      <li><strong>Turn the feed into a removal rate.</strong> Material removal rate (in³/min) = width of
      cut × depth of cut × feed. That is the rate while the tool is in the cut. A real roughing path also
      ramps, steps over, lifts and moves between pockets, so keep the share of it you see on your own
      jobs: time a few and divide the volume removed by the minutes.</li>
      <li><strong>Rough time = volume removed ÷ removal rate.</strong> The blank's volume less the finished
      part's (your CAD system measures the part), at the rate for that machine and material.</li>
      <li><strong>Time the holes one by one.</strong> Each hole costs a fixed time (position, spot, rapid
      in and out) plus its depth at the drill's feed (rpm × feed per revolution). Holes deeper than about
      ${DEEP_HOLE_RATIO} diameters are usually pecked: count the extra retracts and time each. Taps add a
      fixed time per tapped hole.</li>
      <li><strong>Add what isn't roughing or drilling.</strong> Finishing passes (toolpath length ÷ finish
      feed), tool changes (count × chip-to-chip time), and loading, unloading and cleaning the part. On
      small parts these can be as large as the cutting.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A ${e.partName} in ${e.materialName}, roughed from a ${e.blank.lengthIn} × ${e.blank.widthIn} ×
    ${e.blank.thicknessIn} in blank on a ${e.machineName} at ${rate} an hour (the rate the
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">hourly rate guide</a> works out).
    <strong>Every number here is made up to show the arithmetic</strong>; they are not recommended feeds,
    speeds, chip loads or times for any tool, material or machine. Use your tooling data and your own
    timings.</p>
    <ul>
      <li><strong>Feed:</strong> a ${ro.toolLabel} at ${ro.surfaceFeetPerMin} SFM is
      ${ro.surfaceFeetPerMin} × 12 ÷ (π × ${ro.toolDiameterIn}) = ${Math.round(r.rpm).toLocaleString("en-US")}
      rpm; at ${ro.chipLoadIn} in a tooth on ${ro.flutes} flutes that is ${r.feedInPerMin.toFixed(1)} in/min.</li>
      <li><strong>Removal rate:</strong> ${ro.widthOfCutIn} in wide × ${ro.depthOfCutIn} in deep ×
      ${r.feedInPerMin.toFixed(1)} in/min = ${f2(r.theoreticalRemovalIn3PerMin)} in³/min in the cut. The
      shop's timed jobs keep ${ro.pathEfficiencyBps / 100}% of that over a whole roughing path, so
      ${f2(r.removalRateIn3PerMin)} in³/min goes on the rate card for this mill and material.</li>
      <li><strong>Roughing:</strong> the blank is ${f2(r.blankVolumeIn3)} in³ and the model
      ${e.partVolumeIn3} in³, so ${f2(r.removedIn3)} in³ comes out: ${f2(r.removedIn3)} ÷
      ${f2(r.removalRateIn3PerMin)} = ${r.roughing.cycleMinutesPerPart.toFixed(1)} min.</li>
      <li><strong>Holes:</strong> ${e.holes.map((h) => `${h.count} × ${h.label}`).join("; ")}. The drill
      runs at ${d.drillRpm.toLocaleString("en-US")} rpm × ${d.feedPerRevIn} in/rev = ${f2(r.drillFeedInPerMin)}
      in/min. All ${r.deepHoles} holes are deeper than ${DEEP_HOLE_RATIO} diameters, so they are pecked every
      ${d.peckDepthDiameters} × D: ${r.extraPecks} extra retracts at ${d.secondsPerPeck} s. Drilling comes
      to ${r.drill.cycleMinutesPerPart} min and tapping to ${r.tap.cycleMinutesPerPart} min.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up manifold block, per part. Run cost is minutes ÷ 60 × ${rate}, rounded to the cent.</caption>
        <thead><tr><th scope="col">Operation</th><th scope="col">How</th><th scope="col">Minutes</th><th scope="col">Run cost</th></tr></thead>
        <tbody>
          ${rows.map(
            ([label, how, min]) =>
              html`<tr><th scope="row">${label}</th><td>${how}</td><td>${f2(min)}</td><td>${usdCents(runCents(min))}</td></tr>`,
          )}
          <tr><th scope="row">Cycle per part</th><td></td><td>${f2(r.cycleMinutesPerPart)}</td><td>${usdCents(r.runCentsPerPart)}</td></tr>
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>Roughing is the largest single line, not the whole cycle.</strong> It is
      ${roughShare}% of the ${f2(r.cycleMinutesPerPart)} minutes; tool changes and loading alone add
      ${f2(nonCutMinutes)} min a part that no feeds-and-speeds formula shows.</li>
      <li><strong>A small miss is a big one at volume.</strong> Underestimate this cycle by 10% and the
      ${many}-part order gives away ${usdCents(tenPctMissCents)} of mill time.</li>
      <li><strong>Setup is a separate line.</strong> The ${e.setupMinutes} min setup
      (${usdCents(setupCents)}) is ${usdCents(Math.round(setupCents / few))} a part at ${few} and
      ${usdCents(Math.round(setupCents / many))} at ${many}; keep it out of the cycle time so it spreads
      over the lot.</li>
    </ul>

    <h2>Mistakes that make a won job lose money</h2>
    <ul>
      <li><strong>Using the theoretical removal rate.</strong> The rate in the cut is not the rate over
      the path. Measure the share your own toolpaths keep, per machine and material.</li>
      <li><strong>One rate for every material.</strong> Stainless and titanium rough at a fraction of
      aluminum's rate; a rate measured in 6061 badly underprices 304.</li>
      <li><strong>Timing holes by depth alone.</strong> Positioning and peck retracts can be most of a
      drilled hole's time: in the example they are ${Math.round(((r.holeLocations * d.secondsPerHole + r.extraPecks * d.secondsPerPeck) / (r.holeLocations * d.secondsPerHole + r.extraPecks * d.secondsPerPeck + (r.totalDepthIn / r.drillFeedInPerMin) * 60)) * 100)}% of it.</li>
      <li><strong>Leaving out what isn't cutting.</strong> Tool changes, probing, loading, blowing off
      chips and in-process checks are billed time too.</li>
      <li><strong>Trusting CAM's cycle time as the whole answer.</strong> A CAM estimate is good for the
      cut itself, but it leaves out loading and often your machine's real rapid and tool-change times;
      compare it with a timed run.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>Put each machine's removal rate per material, its seconds per hole, drill feed per material, peck
    depth and seconds per peck, and its seconds per tapped hole on the rate card once. When an RFQ comes
    with a STEP model, ${SITE_NAME} measures the part's volume and its holes and suggests the roughing,
    drilling and tapping operations above, each labelled with the figures it came from; you mark which
    hole sizes are threaded, since a model rarely says. It does not work out speeds and feeds, finishing
    passes, tool changes or loading: you type those, and a line missing a time is blocked rather than
    priced as if it were free. The suggested minutes in the example are the ones the app gives for the
    same inputs, checked by a test in its code. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For the rest of the price (material, setups, outside processes and quantity breaks), see
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote a CNC machining job</a>;
    for the rate the minutes are billed at,
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop hourly
    rate</a>; for threads timed hole by hole, tapped or thread milled, and a broken tap priced as fallout,
    <a class="link" href="${href(ctx, "/how-to-quote-tapping")}">how to quote tapped holes</a>.</p>
    <p class="fineprint">This page explains a common estimating method. It is not engineering, accounting
    or financial advice, it does not recommend feeds, speeds or tooling, and the figures in it are made up.
    Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next machined part this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches estimators make for a quote form ("machine shop quote template",
 * "CNC quote template", "machining quote form"): what goes on a quote and why, what stays off it,
 * the terms to decide once, a filled-in example (the CNC guide's bracket at its engine-checked
 * prices, ./quote-template) and a CSV template to download. Nothing here is legal advice, and the
 * terms are listed as decisions, never as wording to copy.
 */
export function markupGuidePage(ctx: RenderContext): Html {
  const e = QUOTE_EXAMPLE;
  const results = priceAllPolicies();
  const [split, atCost, passThrough, flat] = results;
  if (!split || !atCost || !passThrough || !flat)
    throw new Error("the markup guide compares four policies");
  const [s1, s10, s100] = split.breaks;
  const [p1, , p100] = passThrough.breaks;
  const [f1, , f100] = flat.breaks;
  if (!s1 || !s10 || !s100 || !p1 || !p100 || !f1 || !f100)
    throw new Error("the markup guide quotes three quantities");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const qtys = split.breaks.map((b) => b.quantity.toLocaleString("en-US"));
  const bucketRows: [string, (b: MarkupBreak) => string][] = [
    ["Material (cost)", (b) => usdCents(b.materialCents)],
    [`Material markup, ${pctBps(e.materialMarkupBps)}`, (b) => usdCents(b.materialMarkupCents)],
    ["Setup and run (at the mill's rate)", (b) => usdCents(b.setupCents + b.runCents)],
    [`Labor markup, ${pctBps(e.laborMarkupBps)}`, (b) => usdCents(b.laborMarkupCents)],
    ["Anodize (vendor's charge)", (b) => usdCents(b.finishingCents)],
    [
      `Outside-service markup, ${pctBps(e.outsideServiceMarkupBps)}`,
      (b) => usdCents(b.outsideMarkupCents),
    ],
    ["Line total", (b) => usdCents(b.totalCents)],
    ["Markup over the quote's costs", (b) => pct1(b.markupOnCost)],
    ["Margin over your full cost", (b) => pct1(b.marginOnFullCost)],
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>Machine shop markup and margin</h1>
    <p class="lead">How much to mark up material, shop labor and outside processing on a machining
    quote, the difference between markup and margin, and what four common markup policies do to the price
    of one job at 1, 10 and 100 parts.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Markup and margin are not the same number</h2>
    <p>Markup is added to the cost: a part that costs $100 with a 25% markup sells for $125. Margin is the
    share of the price you keep: $25 of $125 is a 20% margin. So a 25% markup and a 20% margin are the
    same price, and a shop that says "we work on 20%" has to know which it means, because a 20% markup
    keeps only ${pct1(marginFromMarkup(0.2))} of the price.</p>
    <ul>
      <li><strong>Margin from markup:</strong> markup ÷ (1 + markup).</li>
      <li><strong>Markup for a margin:</strong> margin ÷ (1 − margin).</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Exact conversions, rounded to one decimal.</caption>
        <thead><tr><th scope="col">Markup on cost</th><th scope="col">Margin it gives</th><th scope="col">Margin you want</th><th scope="col">Markup it needs</th></tr></thead>
        <tbody>
          ${TABLE_MARKUPS.map((m, i) => {
            const g = TABLE_MARGINS[i] ?? 0;
            return html`<tr><th scope="row">${pct1(m)}</th><td>${pct1(marginFromMarkup(m))}</td><th scope="row">${pct1(g)}</th><td>${pct1(markupFromMargin(g))}</td></tr>`;
          })}
        </tbody>
      </table>
    </div>

    <h2>Three markups, not one</h2>
    <p>A quote line has costs of different kinds, and each carries a different risk and a different amount
    of your money for a different time. Most quoting systems, ${SITE_NAME} included, keep a separate markup
    for each:</p>
    <ul>
      <li><strong>Shop labor (setup and run).</strong> If your hourly rate was worked out as cost divided by one
      minus a margin (<a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a
      machine shop hourly rate</a>), the profit is already in the rate and the labor markup is 0%. If your rate
      is the bare cost of a billable hour, the labor markup is where the profit goes. Doing both charges the
      margin twice; doing neither works for nothing.</li>
      <li><strong>Material.</strong> You buy it before the job, carry the cash until the customer pays, pay for
      the saw cut and the drop, and eat the bar that turns out bad. A markup on material pays for that.
      Some shops pass material through at cost on large customer-specified buys to stay competitive; that
      is a decision to make per customer, not by default.</li>
      <li><strong>Outside services (anodize, plating, heat treat, passivation).</strong> The vendor's lot
      minimum, the freight both ways, the chasing, and the parts that come back wrong are yours. The
      markup pays for handling them. Hardware, certificates and crating you buy for the job are purchased
      items like material.</li>
    </ul>
    <p>Then two floors under the whole line: the <strong>vendor's lot minimum</strong> on each outside service
    (a $150 anodize lot costs $150 for one part or forty) and your own <strong>line minimum</strong>, the
    smallest price you will open a job for.</p>

    <h2>A worked example</h2>
    <p>The anodized 6061 bracket from <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to
    quote a CNC machining job</a>: two milling setups, a deburr, an outside clear anodize at
    ${usdCents(e.finishingPerPartCents)} a part with a ${usdCents(e.finishingLotChargeCents)} lot minimum, ${pctBps(e.falloutBps)}
    fallout, on a mill at ${usdCents(e.hourlyRateCents)} an hour, which is the hourly-rate guide's
    ${usdCents(RATE_COST_CENTS)} cost of a billable hour at a ${pct1(RATE_MARGIN)} margin. <strong>Every number
    is made up to show the arithmetic</strong>; none is a typical figure. Here is where its markup comes from:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${split.policy.note} Each markup rounded to the cent; the price each rounded up to the cent, as the app does.</caption>
        <thead><tr><th scope="col">Quantity</th>${qtys.map((q) => html`<th scope="col">${q}</th>`)}</tr></thead>
        <tbody>
          ${bucketRows.map(([label, f]) => html`<tr><th scope="row">${label}</th>${split.breaks.map((b) => html`<td>${f(b)}</td>`)}</tr>`)}
        </tbody>
      </table>
    </div>
    <p>Two things to read from it. First, the markup line looks thin: ${pct1(s1.markupOnCost)} over the quote's
    costs at one part, ${pct1(s100.markupOnCost)} at a hundred. That is because the profit is in the mill's rate,
    not in the markup line, and your margin over your full cost (labor at ${usdCents(RATE_COST_CENTS)} an hour) is
    ${pct1(s1.marginOnFullCost)} to ${pct1(s100.marginOnFullCost)}. Judge a quote by that, not by its markup line.
    Second, it never reaches the rate's ${pct1(RATE_MARGIN)}: material and the anodize are marked up
    ${pctBps(e.materialMarkupBps)}, which is a ${pct1(marginFromMarkup(e.materialMarkupBps / 10_000))} margin, so the more of the
    price they make up, the lower the blend. At one part the anodize lot alone is
    ${Math.round((s1.finishingCents / s1.totalCents) * 100)}% of the price.</p>

    <h2>Four markup policies on the same job</h2>
    <p>The same bracket, priced by ${SITE_NAME}'s costing engine under four settings:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Line totals; margin over the shop's full cost (labor at ${usdCents(RATE_COST_CENTS)} an hour) underneath.</caption>
        <thead><tr><th scope="col">Policy</th>${qtys.map((q) => html`<th scope="col">${q} part${q === "1" ? "" : "s"}</th>`)}</tr></thead>
        <tbody>
          ${results.map(
            (r) =>
              html`<tr><th scope="row">${r.policy.label}<br><span class="fineprint">${r.policy.note}</span></th>${r.breaks.map((b) => html`<td>${usdCents(b.totalCents)}<br><span class="fineprint">${pct1(b.marginOnFullCost)} margin</span></td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <ul>
      <li><strong>Rate at cost with a 25% labor markup</strong> lands on the same prices as the first card, to
      the cent or within one: a ${pct1(RATE_MARGIN)} margin in the rate and a 25% markup on a cost rate are the same
      thing. Pick one way of writing it and use it everywhere.</li>
      <li><strong>Passing material and the anodize through at cost</strong> takes ${usdCents(s1.totalCents - p1.totalCents)}
      off the one-off and ${usdCents(s100.totalCents - p100.totalCents)} off the hundred, and the margin falls to
      ${pct1(p1.marginOnFullCost)} at one part, where the vendor's lot charge is a large share of the price.</li>
      <li><strong>One 15% markup on everything</strong> charges the margin twice on labor: ${usdCents(f1.totalCents - s1.totalCents)}
      more on the one-off and ${usdCents(f100.totalCents - s100.totalCents)} more on the hundred. That can be a fair
      price for a hot job; on a competitive RFQ it is the quote that loses without anyone telling you why.</li>
    </ul>

    <h2>Mistakes that cost margin</h2>
    <ul>
      <li><strong>Calling a markup a margin.</strong> The table above: a 20% markup is a ${pct1(marginFromMarkup(0.2))} margin.</li>
      <li><strong>Adding a labor markup to a rate that already has the profit in it</strong>, or neither.</li>
      <li><strong>Outside work at cost.</strong> The lot minimum, the freight and the rework when a batch comes back
      wrong are real costs; a markup on outside services is how they get paid.</li>
      <li><strong>Forgetting the lot minimum.</strong> A plating vendor's minimum spread over two parts is most of
      their price; quote it as a lot charge, not as a per-part figure from a big run.</li>
      <li><strong>No line minimum.</strong> Opening a job, programming, paperwork and shipping cost the same for
      a one-off as for a run. A minimum per line keeps the smallest jobs from being done at a loss; in the example it
      does not bind, because the bracket's setup and anodize lot already put it well above
      ${usdCents(e.minimumLineCents)}.</li>
      <li><strong>Judging by the markup line.</strong> Look at what is left after your full cost, at each
      quantity, because the share each cost takes changes with quantity.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME}'s rate card holds a labor markup, a material markup, an outside-service markup and a line
    minimum, and each finishing operation is marked as in-house (marked up as labor) or outside (marked up
    at the outside-service rate) with its own lot charge. Hardware, certificates and other purchased extras
    take the material markup. Every quote line shows the markup it used next to the cost, at every quantity,
    and the customer's PDF never prints any of it. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p class="fineprint">This page explains common costing arithmetic. It is not accounting, tax or financial
    advice, and the example's numbers are made up. What markup the market will bear depends on your
    customers, your work and your competitors.</p>
  </div>
</section>
${ctaBand(ctx, "Set your markups once, quote every RFQ from them", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

export function quoteTemplatePage(ctx: RenderContext): Html {
  const q = exampleQuote();
  const fields: [string, string][] = [
    [
      "Your shop's name, address, phone and email",
      "So the buyer can reach the person who quoted, and a purchase order goes to the right place.",
    ],
    [
      "Quote number and revision",
      "One number per quote, and a revision label when you re-quote, so a PO names exactly which prices it accepts.",
    ],
    [
      "Date and valid-until date",
      "Material and machine time get repriced; a quote without an end date can be held against you a year later.",
    ],
    [
      "Customer company, contact and their RFQ number",
      "Buyers send many RFQs; their reference is how they match your quote to theirs.",
    ],
    [
      "Part number and drawing revision for every line",
      "The price is for that revision. When the drawing changes, the revision on your quote shows which one you priced.",
    ],
    [
      "Description: material, finish and anything else priced in",
      "The buyer compares quotes line by line; saying “6061-T6, clear anodize, certs included” stops a cheaper quote that left them out looking like the same thing.",
    ],
    [
      "Every quantity asked for, with unit and extended price",
      "Setup and lot minimums spread differently at each quantity, so each break gets its own price, not one price each.",
    ],
    [
      "Lead time, counted from the order",
      "“3 weeks after receipt of order” holds; a calendar date goes stale while the buyer decides.",
    ],
    [
      "Notes: assumptions and exceptions",
      "Anything you assumed (a tolerance, a material substitute, an inspection level) written down before the PO, not argued about after.",
    ],
    [
      "Terms",
      "Payment, shipping, overruns and the rest, decided once and printed on every quote (list below).",
    ],
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>Machine shop quote template</h1>
    <p class="lead">What a CNC or fabrication quote needs on it, what to keep off it, the terms to decide
    once, a filled-in example and a free template to download. The buyer reads a quote to compare it with
    two others and to write a purchase order from it; every field below serves one of those.</p>
    <p class="actions"><a class="btn btn-secondary" href="${href(ctx, `/${CSV_FILE}`)}" download>Download the template (CSV)</a></p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>What goes on a machine shop quote</h2>
    <div class="table-wrap">
      <table class="compare">
        <thead><tr><th scope="col">Field</th><th scope="col">Why it is there</th></tr></thead>
        <tbody>
          ${fields.map(([f, why]) => html`<tr><th scope="row">${f}</th><td>${why}</td></tr>`)}
        </tbody>
      </table>
    </div>

    <h2>What stays off it</h2>
    <p>Your cost basis. The customer sees a price for each part at each quantity; your hourly rates, setup
    and cycle minutes, material cost and markup stay in your own records. A quote that shows them invites
    the buyer to negotiate each one, and tells a competitor your rates. Keep the basis with the quote on
    your side, so you can answer when a reorder is priced differently
    (<a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how a machining price is built</a>).</p>

    <h2>A filled-in example</h2>
    <p><strong>The shop, customer, part, dates and prices are made up.</strong> The prices are the worked
    example in <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote a CNC
    machining job</a>, priced at three quantities.</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${q.shopName}: quote ${q.quoteLabel}, dated ${q.issuedOn}, valid until
        ${q.validUntil}. Prepared for ${q.customerCompany}, ${q.customerContact}. Lead time: ${q.leadTime}.</caption>
        <thead><tr><th scope="col">Part</th><th scope="col">Qty</th><th scope="col">Unit price</th><th scope="col">Extended</th></tr></thead>
        <tbody>
          ${q.lines.map((line) =>
            line.breaks.map(
              (b, i) =>
                html`<tr>${i === 0 ? html`<th scope="row" rowspan="${line.breaks.length}">${line.partNumber} Rev ${line.revision}<br><span class="fineprint">${line.description}. ${line.material}, ${line.finish.toLowerCase()}.</span></th>` : ""}<td>${b.quantity.toLocaleString("en-US")}</td><td>${usdCents(b.unitPriceCents)}</td><td>${usdCents(b.totalCents)}</td></tr>`,
            ),
          )}
        </tbody>
      </table>
    </div>
    <p><strong>Notes</strong></p>
    <ul>
      ${q.notes.map((n) => html`<li>${n}</li>`)}
    </ul>

    <p>What to check on the RFQ before you price it, so the notes catch every assumption:
    the <a class="link" href="${href(ctx, "/rfq-review-checklist")}">RFQ review checklist</a>.</p>

    <h2>Terms to decide once</h2>
    <p>Each of these is a question your terms should answer. Decide them for your shop, put them in one
    paragraph and print it on every quote. They are prompts, not wording to copy: have your own terms
    and conditions reviewed by someone qualified where you do business.</p>
    <ul>
      ${TERMS_CHECKLIST.map((t) => html`<li><strong>${t.term}.</strong> ${t.question}</li>`)}
    </ul>

    <h2>The template</h2>
    <p><a class="link" href="${href(ctx, `/${CSV_FILE}`)}" download>${CSV_FILE}</a> opens in Excel,
    Google Sheets or LibreOffice. It has the columns ${CSV_COLUMNS.join(", ")}: one row per quantity
    break, so a part quoted at three quantities takes three rows with the same line number. The example
    rows are marked; delete them. It holds plain values, no formulas: work out the extended price as
    quantity × unit price, and put your shop's header, the customer, the dates and your terms above the
    table when you print it.</p>
    <p>A spreadsheet works for a few quotes a week. It stops working when you need to find what you quoted
    a part at last time, re-quote a revision, see which quotes are about to expire or remember to follow up.</p>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} builds this quote as a PDF from your rate card: your shop's name, logo and contact
    lines, a quote number with revisions (“Q-1001 Rev 2, replaces Q-1001”), the date, a valid-until
    date from your default number of days, the customer, a lead time from your default, every part with its
    revision and description, a row per quantity break with unit and extended prices, the quote's notes and
    your terms, saved once in the rate card. It never prints your rates, times or markup. The estimator
    checks and sends it; the customer gets a link to accept or decline, and the app reminds you about
    follow-ups and quotes about to expire. You can
    <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    ${shotFigure(ctx, SHOTS.customerPdf, "A quote from the app, on a made-up shop's letterhead: the same header, customer, quantity breaks and terms as the template, filled in from the rate card.")}
    <p class="fineprint">This page describes common practice for job-shop quotes. It is not legal, tax or
    financial advice, and the example's names, dates and prices are made up. Check every quote before you
    send it.</p>
  </div>
</section>
${ctaBand(ctx, "Send your next quote from your own rate card", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches estimators and quality managers make before pricing
 * ("RFQ review checklist", "contract review checklist machine shop"): the checks in ./rfq-checklist,
 * grouped, each with why it matters and, where the hosted app helps, what it does. Names ISO 9001 /
 * AS9100 clause 8.2.3 without claiming the list meets it; export control and flowdowns say to ask
 * someone qualified. Not legal advice.
 */
export function rfqChecklistPage(ctx: RenderContext): Html {
  const helped = RFQ_CHECKS.filter((c) => c.inApp);
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>RFQ review checklist for machine shops</h1>
    <p class="lead">${RFQ_CHECKS.length} things to check on a request for quote before you price it: the
    documents, the part, the quantities and dates, the paperwork and the terms. Most costly quoting
    mistakes are not arithmetic; they are a revision, a callout or a clause nobody read. A free checklist to
    download and fill in per RFQ is at the end.</p>
    <p class="actions"><a class="btn btn-secondary" href="${href(ctx, `/${RFQ_CSV_FILE}`)}" download>Download the checklist (CSV)</a></p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Why review an RFQ before quoting it</h2>
    <p>A quote is an offer: once the buyer sends a purchase order against it, you have agreed to make that
    revision, in that material, to those callouts, by that date, at that price. Reviewing the request first
    is where you find what the price must cover and whether you can deliver it at all. ISO 9001:2015 and
    AS9100D both ask for this step under clause 8.2.3, “review of the requirements for products and
    services”, before a shop commits to supply. This list is a practical start for that review; it does not
    by itself meet either standard, and your own quality manual decides what your review records.</p>
    <p>In short: <a class="link" href="#documents">documents</a>, <a class="link" href="#part">the part</a>,
    <a class="link" href="#quantity">quantity and timing</a>, <a class="link" href="#quality">quality and
    paperwork</a>, <a class="link" href="#terms">commercial terms and restrictions</a>.</p>
    ${RFQ_SECTIONS.map(
      (sec) => html`<h2 id="${sec.id}">${sec.title}</h2>
    <div class="table-wrap">
      <table class="compare">
        <thead><tr><th scope="col">Check</th><th scope="col">Ask</th><th scope="col">Why it matters</th></tr></thead>
        <tbody>
          ${sec.checks.map((c) => html`<tr><th scope="row">${c.check}</th><td>${c.question}</td><td>${c.why}</td></tr>`)}
        </tbody>
      </table>
    </div>`,
    )}

    <h2>When the answer is “I don't know”</h2>
    <p>Ask the buyer before you quote, in one email listing every open question, rather than one question at
    a time. Where the buyer will not answer in time, quote with the assumption written in the quote's notes
    (“quoted to Rev B; drawing governs; material certs included, first-article report not included”), so
    the PO accepts your reading or the buyer corrects it before work starts. The
    <a class="link" href="${href(ctx, "/machine-shop-quote-template")}">machine shop quote template</a> has a
    notes field for exactly this, and the terms worth deciding once.</p>

    <h2>The checklist</h2>
    <p><a class="link" href="${href(ctx, `/${RFQ_CSV_FILE}`)}" download>${RFQ_CSV_FILE}</a> opens in Excel,
    Google Sheets or LibreOffice: a line at the top for the RFQ, who reviewed it and when, then one row per
    check with the columns ${RFQ_CSV_COLUMNS.join(", ")}. Save one copy per RFQ with the quote. It holds plain
    values, no formulas. Drop the rows that never apply to your work and add your own.</p>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} does not replace the review; it puts the facts in front of the estimator and keeps the
    record. For ${helped.length} of the checks above, the hosted app does this today:</p>
    <ul>
      ${helped.map((c) => html`<li><strong>${c.check}.</strong> ${c.inApp}</li>`)}
    </ul>
    <p>${
      ctx.launch.aiReading
        ? "The AI read and the rule reader both show"
        : "Reading is by rules today (AI reading is not switched on yet), and shows"
    } each value it took next to the RFQ text it came from, unconfirmed until the estimator confirms the
    part. When something a price needs is missing, the quote shows a blocking issue instead of a guess. The
    pricing then follows your rate card:
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how a machining quote is built</a>.</p>
    <p class="fineprint">This page describes common practice for reviewing job-shop RFQs. It is not legal,
    export-control, tax or quality-certification advice; the standards and regulations named are for you to
    read in their current text. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Review and quote your next RFQ in one place", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches estimators make for material pricing ("CNC material cost",
 * "how to calculate material cost for machining", "price per pound aluminum plate quote"): sizing the
 * blank, weight from density, the four ways a shop buys stock (plate by the pound, bar by the foot,
 * whole bars, a precut piece), minimums, fallout and markup, with a worked example whose charges the
 * app's engine checks to the cent (./material-cost-example and its test in apps/jobshop-quote).
 */
export function materialCostGuidePage(ctx: RenderContext): Html {
  const e = MATERIAL_EXAMPLE;
  const r = materialCostExample(e);
  const [one, ten, hundred] = r.breaks;
  if (!one || !ten || !hundred)
    throw new Error("the material cost example quotes three quantities");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const f3 = (n: number) => n.toFixed(3);
  const lbPrice = usdCents(r.pricePerLbCents);
  const barCents = (e.bar.barLengthIn / 12) * e.bar.pricePerFootCents;
  const labels: Record<(typeof METHODS)[number], string> = {
    plate: `Plate by the pound (${lbPrice}/lb, ${pctBps(e.plate.scrapBps)} scrap, ${usdCents(e.plate.minChargeCents)} minimum)`,
    barByFoot: `Flat bar by the foot used (${usdCents(e.bar.pricePerFootCents)}/ft, ${pctBps(e.bar.scrapBps)} scrap)`,
    wholeBars: `Flat bar in whole ${e.bar.barLengthIn / 12} ft bars (${r.partsPerBar} parts a bar)`,
    blankPiece: `Precut blank (${usdCents(e.blankPiece.priceCents)} each)`,
  };
  const perPart = (cents: number, q: number) => usdCents(Math.ceil(cents / q));
  const withMarkup = (cents: number) => cents + materialMarkupCents(e, cents);
  const unusedBarIn = hundred.bars * r.partsPerBar * r.cutLengthIn - hundred.starts * r.cutLengthIn;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to calculate material cost for a machining quote</h1>
    <p class="lead">Material is the line on a machining quote that is easiest to get roughly right and
    easiest to get quietly wrong: a blank sized from the part instead of the stock, a price from last
    quarter, a supplier minimum left off a one-piece order. Here is the method, the four ways shops buy
    stock, one bracket priced all four ways at 1, ${ten.quantity} and ${hundred.quantity}, and what the
    numbers show.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in five steps</h2>
    <ol>
      <li><strong>Size the blank, not the part.</strong> Take the part's envelope (its bounding box) and add
      stock on every side for facing, clamping and cleanup, then round up to a size you can buy or saw.
      Turned parts add a cut-off and facing allowance to the length and take the next bar diameter up.</li>
      <li><strong>Weigh it.</strong> Weight = length × width × thickness (or π × r² × length for round bar) ×
      density in lb/in³. Take the density from the alloy's datasheet or your supplier; a figure in g/cm³
      converts by × ${LB_PER_IN3_PER_G_PER_CM3.toFixed(7)} (16.387064 cm³ per in³ ÷ 453.59237 g per lb).</li>
      <li><strong>Price it the way you buy it.</strong> Plate cut to size is often priced by weight (per
      pound or per hundredweight, 100 lb). Bar, tube and extrusion are priced by length, and either you bill
      the length each part uses or, when the rest of the bar has no other job to go to, the whole bars the
      order needs. Precut blanks and sheets are priced per piece. Add a share for saw kerf and drop where you
      price by weight or by length used.</li>
      <li><strong>Price the parts you start, not the parts you ship.</strong> If you expect some parts to
      scrap, the order needs more blanks: parts started = parts shipped ÷ (1 − fallout), rounded up.</li>
      <li><strong>Keep the minimum and add your markup.</strong> Suppliers have minimum charges and cut
      charges; a one-off part still pays them. Then the markup on material: handling, ordering, storage and
      the cash tied up until the customer pays.</li>
    </ol>

    <h2>A worked example</h2>
    <p>A 6061 aluminum ${e.partName} whose model measures ${e.bbox.xIn} × ${e.bbox.yIn} × ${e.bbox.zIn} in,
    quoted at ${one.quantity}, ${ten.quantity} and ${hundred.quantity} with ${pctBps(e.falloutBps)} expected
    fallout and a ${pctBps(e.materialMarkupBps)} material markup. <strong>Every price, allowance and scrap
    share here is made up to show the arithmetic</strong>; they are not market prices for any metal,
    supplier or region. Use your supplier's current prices.</p>
    <ul>
      <li><strong>Blank:</strong> ${e.allowancePerSideIn} in a side on ${e.bbox.xIn} × ${e.bbox.yIn} ×
      ${e.bbox.zIn} in, rounded up to the next 1/8 in, is ${r.blank.lengthIn} × ${r.blank.widthIn} ×
      ${r.blank.thicknessIn} in: ${f3(r.blankVolumeIn3)} in³, and at ${e.plate.densityLbPerIn3} lb/in³,
      ${f3(r.blankWeightLb)} lb.</li>
      <li><strong>Plate:</strong> ${e.plate.name}, quoted by the supplier at
      ${usdCents(e.plate.pricePerCwtCents)} per hundredweight, which is ${lbPrice} a pound, plus
      ${pctBps(e.plate.scrapBps)} for kerf and drop and a ${usdCents(e.plate.minChargeCents)} minimum
      charge.</li>
      <li><strong>Flat bar:</strong> ${e.bar.sizeLabel} ${e.bar.name} at ${usdCents(e.bar.pricePerFootCents)}
      a foot, sold in ${e.bar.barLengthIn / 12} ft bars (${usdCents(barCents)} a bar). Each part takes
      ${r.blank.lengthIn} in plus ${e.bar.cutAllowanceIn} in for the saw and facing, ${r.cutLengthIn} in; after
      a ${e.bar.barRemnantIn} in end that cannot become a part, one bar gives ${r.partsPerBar} blanks.</li>
      <li><strong>Precut blank:</strong> ${e.blankPiece.name}, ${usdCents(e.blankPiece.priceCents)} a piece,
      one part each.</li>
      <li><strong>Starts:</strong> at ${pctBps(e.falloutBps)} fallout, ${one.quantity} part needs
      ${one.starts} starts, ${ten.quantity} need ${ten.starts} and ${hundred.quantity} need
      ${hundred.starts}.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Material for the made-up bracket, before markup, for the whole line, and per part shipped (rounded up to the cent). Checked to the cent against ${SITE_NAME}'s costing engine.</caption>
        <thead><tr><th scope="col">Bought as</th>${r.breaks.map((b) => html`<th scope="col">${b.quantity} (${b.starts} started)</th>`)}</tr></thead>
        <tbody>
          ${METHODS.map(
            (m) =>
              html`<tr><th scope="row">${labels[m]}</th>${r.breaks.map(
                (b) =>
                  html`<td>${usdCents(b.materialCents[m])}<br><span class="fineprint">${perPart(b.materialCents[m], b.quantity)} a part</span></td>`,
              )}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>At one part, the minimum is the price.</strong> Two plate blanks come to
      ${usdCents(one.rawCents.plate)} by weight, but the ${usdCents(e.plate.minChargeCents)} minimum is what the
      supplier bills, so it is what the quote must carry. Leave it off and a one-piece order loses it.</li>
      <li><strong>Whole bars cost the most on small orders.</strong> Buying a ${e.bar.barLengthIn / 12} ft bar
      for ${one.starts} blanks puts ${usdCents(one.materialCents.wholeBars)} on the quote against
      ${usdCents(one.materialCents.barByFoot)} for the length used. Which one is right depends on whether the
      rest of that bar has another job to go to; if it will sit on the rack, bill the bar.</li>
      <li><strong>At volume, the drop is in the bar count.</strong> ${hundred.starts} blanks at
      ${r.partsPerBar} a bar need ${hundred.bars} bars, and the last one is only partly used: it has room
      for ${hundred.bars * r.partsPerBar - hundred.starts} more blanks, about ${Math.round(unusedBarIn)} in, billed with
      the order.</li>
      <li><strong>Precut blanks cost more per part and save saw time.</strong> At ${hundred.quantity} they
      are ${usdCents(hundred.materialCents.blankPiece)} against ${usdCents(hundred.materialCents.plate)} from
      plate, a gap that has to be weighed against the sawing, squaring and handling time the plate needs,
      which belongs on the routing, not in the material line.</li>
      <li><strong>Markup comes last.</strong> At ${pctBps(e.materialMarkupBps)}, the ${hundred.quantity}-part
      plate line goes from ${usdCents(hundred.materialCents.plate)} to
      ${usdCents(withMarkup(hundred.materialCents.plate))}.</li>
    </ul>

    <h2>Mistakes that lose money on material</h2>
    <ul>
      <li><strong>Pricing from the finished part.</strong> The model's volume is what is left after
      machining; you buy the blank. On a pocketed part the blank can weigh several times the part.</li>
      <li><strong>An old price.</strong> Metal prices move from month to month. A rate card typed in once
      quotes last season's metal; date every price and check the old ones before you send.</li>
      <li><strong>Pricing the parts shipped.</strong> At 3% fallout, a hundred parts shipped means
      a hundred and four blanks bought.</li>
      <li><strong>Dropping the minimum and cut charges.</strong> They are small on a big order and most of
      the cost on a small one.</li>
      <li><strong>Mixing up the two kinds of scrap.</strong> Kerf and drop are material lost from each
      blank; fallout is whole parts lost. Count each once.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>Put each material on the rate card once, the way you buy it: by weight (a price per pound or per
    hundredweight, kept exactly as the supplier quotes it, with the density and a scrap share), by length (a
    price per foot or per metre, the cut allowance and, if you buy fixed bars, the bar length and remnant,
    so a line is charged the whole bars it needs), or by the stock piece with how many parts it yields; each
    with its minimum charge. When an RFQ comes with a STEP model, ${SITE_NAME} suggests the blank from the
    part's bounding box as above, and you can change it. Each line is priced on the parts started at the
    line's fallout, with the material markup from your rate card, and a material with no price or no blank
    size blocks the line instead of pricing it as free. Every price keeps the date it was set, and a draft
    quote warns when it prices from one older than your limit; see
    <a class="link" href="${href(ctx, "/material-price-tracking")}">material price tracking</a>. The
    charges in the table are the ones the app gives for the same inputs, checked by a test in its code.</p>
    <p>For the rest of the price (setups, cycle time, outside processes and quantity breaks), see
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to quote a CNC machining job</a>
    and <a class="link" href="${href(ctx, "/how-to-estimate-cnc-machining-time")}">how to estimate CNC
    machining time</a>; the saw time for cutting bar to length:
    <a class="link" href="${href(ctx, "/how-to-quote-saw-cutting")}">how to quote saw cutting</a>; for a
    dearer, denser bar that also cuts slower,
    <a class="link" href="${href(ctx, "/how-to-quote-titanium-machining")}">how to quote titanium
    machining</a>; one block priced in aluminum and three stainless grades:
    <a class="link" href="${href(ctx, "/how-to-quote-stainless-steel-machining")}">how to quote stainless
    steel machining</a>; a dear bar that cuts fast, where the bar is half the quote:
    <a class="link" href="${href(ctx, "/how-to-quote-brass-machining")}">how to quote brass
    machining</a>.</p>
    <p class="fineprint">This page explains a common estimating method. It is not engineering, accounting
    or financial advice, it does not quote metal prices, and the figures in it are made up. Check every
    quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Price your material the way you buy it", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches shops make when they set price breaks ("quantity price breaks",
 * "machining price breaks", "how to set quantity breaks on a quote", "volume pricing machined parts").
 * The CNC guide's made-up bracket at eight quantities, the most one line in the app carries, priced in
 * ./quantity-breaks to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-quantity-breaks.test.ts). No industry figures are quoted.
 */
export function quantityBreaksGuidePage(ctx: RenderContext): Html {
  const e = BREAKS_EXAMPLE;
  const r = quantityBreaks();
  const byQ = (q: number) => {
    const b = r.breaks.find((x) => x.quantity === q);
    const s = r.shares.find((x) => x.quantity === q);
    if (!b || !s) throw new Error(`the quantity breaks guide quotes ${q}`);
    return { b, s };
  };
  const one = byQ(1);
  const hundred = byQ(100);
  const last = byQ(BREAK_QUANTITIES[BREAK_QUANTITIES.length - 1] ?? 1);
  const ib = r.inBetween;
  const releases = last.b.quantity / hundred.b.quantity;
  const releasesTotal = hundred.b.totalCents * releases;
  const pctOf = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;
  const each = (c: number) => usdCents(Math.round(c));
  const qty = (q: number) => q.toLocaleString("en-US");
  const rows: [string, (q: number) => string][] = [
    ["Parts started", (q) => qty(byQ(q).b.starts)],
    ["Setup each", (q) => each(byQ(q).s.setupEach)],
    ["Run time each", (q) => each(byQ(q).s.runEach)],
    ["Material each", (q) => each(byQ(q).s.materialEach)],
    ["Anodize each", (q) => each(byQ(q).s.finishingEach)],
    ["Markup each", (q) => each(byQ(q).s.markupEach)],
    ["Price each", (q) => usdCents(byQ(q).b.unitPriceCents)],
    ["Line total", (q) => usdCents(byQ(q).b.totalCents)],
    ["Setup share of the price", (q) => pctOf(byQ(q).s.setupShare, 1)],
    ["Above the long-run floor", (q) => pctOf(byQ(q).s.overFloor, 1)],
  ];
  const lineMinimumNote =
    r.lineMinimumBreaks.length === 0
      ? html`The ${usdCents(e.minimumLineCents)} line minimum never applies here: even one bracket costs more
      than that. On a cheaper part it lifts the smallest breaks to the same total, so a buyer pays the
      same for one part as for several; quote those breaks anyway, so the buyer sees why.`
      : html`The ${usdCents(e.minimumLineCents)} line minimum lifts the ${r.lineMinimumBreaks.join(", ")}
      break${r.lineMinimumBreaks.length === 1 ? "" : "s"} to the same total.`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to set quantity price breaks on machined parts</h1>
    <p class="lead">The price each falls with quantity because some costs are paid once per lot and the rest
    once per part. Work out which is which and you can tell where a break earns its place, where the price
    has stopped falling, and what to charge for an order between two breaks. Here is the method and one part
    worked at ${BREAK_QUANTITIES.length} quantities.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Why the price each falls</h2>
    <p>Every cost on a machined part belongs to one of two kinds:</p>
    <ul>
      <li><strong>Once per lot:</strong> programming, setups, the first-article check, and the minimum
      charges (the anodizer's lot charge, the supplier's material minimum, your own minimum per line). They
      cost the same for one part or five hundred.</li>
      <li><strong>Once per part:</strong> cycle time, loading and deburring, the blank, the vendor's per-part
      charge. They grow with every part started, scrap included.</li>
    </ul>
    <p>So the price each is roughly <em>per-part cost + once-per-lot cost ÷ quantity</em>. The first term is
    a floor the price never goes below; the second falls fast and then hardly at all. A quantity break is
    worth quoting where the second term still matters.</p>

    <h2>A worked example at ${BREAK_QUANTITIES.length} quantities</h2>
    <p>The same ${e.partName} as in <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to
    quote a CNC machining job</a>: ${e.materialName}, two milling setups and a deburr on a
    ${e.machineName} at ${usdCents(e.hourlyRateCents)} an hour, clear anodize by a vendor at
    ${usdCents(e.finishingPerPartCents)} a part with a ${usdCents(e.finishingLotChargeCents)} lot charge,
    a ${usdCents(e.materialMinChargeCents)} material minimum, ${e.falloutBps / 100}% expected fallout, and a
    ${usdCents(e.minimumLineCents)} minimum per line. <strong>Every number is made up to show the
    arithmetic</strong>; none is a typical price, time or rate. Use your own.</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up bracket at each break, per part shipped. Each component is priced for the whole lot, rounded to the cent, then divided by the quantity; the price each is rounded up to the cent. The floor is the price each as the quantity grows without end (${each(r.floorEachCents)}).</caption>
        <thead><tr><th scope="col">Per part</th>${BREAK_QUANTITIES.map((q) => html`<th scope="col">${qty(q)}</th>`)}</tr></thead>
        <tbody>
          ${rows.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${BREAK_QUANTITIES.map((q) => html`<td>${cell(q)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>Fallout rounds up to whole parts.</strong> ${e.falloutBps / 100}% expected scrap means
      starting ${one.b.starts} brackets to ship one, so the one-off pays run time on
      ${one.b.starts} parts (${each(one.s.runEach)}, against ${each(hundred.s.runEach)} each at
      ${qty(hundred.b.quantity)}). On small lots the extra part is the honest price of the risk; leave it out
      and a one-off that scraps is made twice and paid for once.</li>
      <li><strong>Setup decides the small breaks.</strong> At one part, setup is
      ${pctOf(one.s.setupShare, 1)} of the price; it falls under a tenth of the price each from
      ${qty(r.setupTenthAt)} parts. Most of the fall from ${usdCents(one.b.unitPriceCents)} to
      ${usdCents(hundred.b.unitPriceCents)} each happens before then.</li>
      <li><strong>Each minimum stops applying at its own quantity.</strong> The material minimum covers
      orders under ${qty(r.materialMinimumEndsAt)}; the anodizer's lot charge covers every order under
      ${qty(r.lotChargeEndsAt)}, so up to ${qty(r.lotChargeEndsAt - 1)} parts the anodize costs the same
      ${usdCents(e.finishingLotChargeCents)} in all. ${lineMinimumNote}</li>
      <li><strong>Past a point the breaks stop meaning much.</strong> The floor is ${each(r.floorEachCents)}
      a part: run time, the blank and the per-part anodize, marked up, over the
      ${100 - e.falloutBps / 100}% that ship good. At ${qty(hundred.b.quantity)} the price is
      ${pctOf(hundred.s.overFloor, 1)} above it, at ${qty(last.b.quantity)} ${pctOf(last.s.overFloor, 1)}.
      A lower price at volume has to come from a shorter cycle, a better blank or a cheaper vendor, not
      from the break.</li>
    </ul>

    <h2>Choosing which breaks to quote</h2>
    <ol>
      <li><strong>Quote what the RFQ asks for first.</strong> The buyer's quantities, and the yearly or
      release quantity if the RFQ gives one. A break nobody will order is noise on the quote.</li>
      <li><strong>Add the small lot you would rather not run.</strong> One or a few parts, priced honestly,
      shows the buyer what a short run costs and stops a one-off being ordered at the volume price.</li>
      <li><strong>Put breaks just past where a minimum ends.</strong> Here the lot charge stops applying at
      ${qty(r.lotChargeEndsAt)}: a break at ${qty(r.lotChargeEndsAt - 1)} still pays the whole lot charge,
      one at ${qty(ib.upper.quantity)} spreads it as far as it goes.</li>
      <li><strong>Stop where the price stops falling.</strong> Once a break is within a few percent of the
      floor, a larger one tells the buyer little; a separate quote for a
      <a class="link" href="${href(ctx, "/how-to-quote-a-blanket-order")}">blanket order</a> is clearer.</li>
    </ol>

    <h2>Orders that fall between two breaks</h2>
    <p>The buyer saw ${qty(ib.lower.quantity)} at ${usdCents(ib.lower.unitPriceCents)} and
    ${qty(ib.upper.quantity)} at ${usdCents(ib.upper.unitPriceCents)}, and sends a PO for
    ${qty(ib.quantity)}. Three ways to price it:</p>
    <ul>
      <li><strong>At the lower break's price each:</strong> ${qty(ib.quantity)} × ${usdCents(ib.lower.unitPriceCents)}
      = ${usdCents(ib.atLowerTotalCents)}. Safe for the shop, and the usual written rule.</li>
      <li><strong>Priced on its own:</strong> ${usdCents(ib.own.unitPriceCents)} each,
      ${usdCents(ib.own.totalCents)}, by the same arithmetic as the breaks
      (${qty(ib.own.starts)} parts started).</li>
      <li><strong>At the upper break's price each,</strong> which is what a buyer will ask for:
      ${usdCents(ib.atUpperTotalCents)}, ${usdCents(ib.own.totalCents - ib.atUpperTotalCents)} under the
      order's own price. The setup and the lot charge are spread over fewer parts than that price
      assumed.</li>
    </ul>
    <p>Whichever you choose, write it in the quote's terms ("quantities between breaks are priced at the
    next lower break") so the PO accepts it before work starts. The
    <a class="link" href="${href(ctx, "/machine-shop-quote-template")}">machine shop quote template</a>
    lists the other terms worth deciding once, overruns and underruns among them; add this one beside
    them.</p>

    <h2>Releases are lots too</h2>
    <p>A buyer who orders ${qty(last.b.quantity)} but takes them in ${releases} releases of
    ${qty(hundred.b.quantity)} pays you for ${releases} setups. Priced as ${releases} runs of
    ${qty(hundred.b.quantity)}, the order is ${usdCents(releasesTotal)}; as one run of
    ${qty(last.b.quantity)}, ${usdCents(last.b.totalCents)}. The ${usdCents(releasesTotal - last.b.totalCents)}
    difference is the setups and smaller spreads you would give away by quoting the yearly quantity's
    price for release-sized runs. Price the run you will actually make, or quote the yearly price on the
    condition that the shop runs the whole quantity at once and holds the stock. The
    <a class="link" href="${href(ctx, "/how-to-quote-a-blanket-order")}">blanket order guide</a> prices
    both, with what holding the stock costs and the terms that go with it.</p>

    <h2>Mistakes that lose money</h2>
    <ul>
      <li><strong>Discounting by a percentage table.</strong> "10% off at 50, 20% off at 100" ignores where
      your costs actually sit; on this part the price each at ${qty(hundred.b.quantity)} is
      ${pctOf(1 - hundred.b.unitPriceCents / one.b.unitPriceCents)} below the one-off, and on a part with a
      short setup it would be far less.</li>
      <li><strong>Pricing every break from the one-off's starts.</strong> Fallout and scrap are per part
      started; each break needs its own count.</li>
      <li><strong>Forgetting the vendor's minimum below its break-even.</strong> Under the lot charge's
      quantity, the outside service is a fixed cost, not a per-part one.</li>
      <li><strong>Letting a PO quantity pick its own price.</strong> Without a written rule the buyer reads
      the nearest break in their favour.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>Each quote line in ${SITE_NAME} carries up to eight quantity breaks, each priced on its own parts
    started, with the material, setup, run time, finishing, markup and line minimum worked out per break and
    the rate behind every figure listed under the table; the same quantity twice is refused. The quote PDF
    prints the price each at every break and none of the costs. A customer accepting the quote online can
    pick only the breaks it carries; any other quantity needs a new quote, so a PO never picks its own
    price. The example above is priced to the cent the app gives for the same inputs, checked by a test in
    its code. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is built</a>.</p>
    <p>For the rate behind the setup and run time, see
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how to work out a machine shop hourly
    rate</a>; for the cycle time itself,
    <a class="link" href="${href(ctx, "/how-to-estimate-cnc-machining-time")}">how to estimate CNC machining
    time</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax, legal or
    financial advice, and the prices, times and rates in it are made up. Check every quote before you send
    it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote every break from your own rates", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches shops make when a customer needs parts sooner than the normal lead
 * time ("how to price a rush job", "expedite fee machine shop", "rush charge CNC", "how much to charge
 * for rush orders"). The CNC guide's made-up bracket quoted twice, normal and rush, with the rush costs
 * as their own lines (overtime rate, the bumped job, same-day material, the anodizer's expedite),
 * priced in ./rush-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-rush-example.test.ts), and set against a flat surcharge.
 */
export function rushGuidePage(ctx: RenderContext): Html {
  const r = RUSH;
  const rows = compareRush(r);
  const [one, ten, hundred] = rows;
  if (!one || !ten || !hundred) throw new Error("the rush guide example quotes three quantities");
  const line = rushLine(r);
  const normalRate = line.machines[0]?.hourlyRateCents ?? 0;
  const overtimeRate = line.machines[1]?.hourlyRateCents ?? 0;
  const otOps = r.overtimeOperations
    .map((i) => line.operations[i]?.label ?? "")
    .filter(Boolean)
    .map((l) => `“${l}”`);
  const pctBps = (bps: number) =>
    `${(bps / 100).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
  const qty = (q: number) => `${q.toLocaleString("en-US")} ${q === 1 ? "part" : "parts"}`;
  const bumpedCents = Math.round((r.bumpedJobMinutes / 60) * normalRate);
  const under = rows.filter((c) => c.flatMinusRushCents < 0);
  const over = rows.filter((c) => c.flatMinusRushCents > 0);
  const lines: [string, (c: (typeof rows)[number]) => string][] = [
    ["Normal lead time: line total", (c) => usdCents(c.normal.totalCents)],
    ["Rush: setups (incl. the bumped job)", (c) => usdCents(c.rush.setupCents)],
    ["Rush: run time", (c) => usdCents(c.rush.runCents)],
    ["Rush: anodize, expedited", (c) => usdCents(c.rush.finishingCents)],
    ["Rush: same-day plate delivery", (c) => usdCents(c.rush.extrasCents)],
    ["Rush: line total", (c) => usdCents(c.rush.totalCents)],
    ["What the rush adds", (c) => `${usdCents(c.premiumCents)} (${pctBps(c.premiumBps)})`],
    [`Normal + flat ${pctBps(r.flatSurchargeBps)}`, (c) => usdCents(c.flatCents)],
    [
      "Flat surcharge vs the costed rush",
      (c) =>
        c.flatMinusRushCents < 0
          ? `${usdCents(-c.flatMinusRushCents)} short`
          : `${usdCents(c.flatMinusRushCents)} over`,
    ],
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to price a rush job in a machine shop</h1>
    <p class="lead">A rush costs the shop real money: overtime, the job it pushes aside, material and
    outside processing bought fast. A flat expedite fee guesses at that. Here is how to cost a rush the
    way you cost any job, a worked example at ${one.quantity}, ${ten.quantity} and ${hundred.quantity}
    parts, and why one percentage cannot be right at every quantity.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>What a rush actually costs</h2>
    <ol>
      <li><strong>Hours at a higher rate.</strong> Work done on overtime, a second shift or a weekend
      costs the operator's premium and the payroll costs on it. Price those hours at a second rate for
      the same machine, not by stretching the cycle time.</li>
      <li><strong>The job it bumps.</strong> If another customer's job is set up on the machine you
      need, pulling it off means tearing it down now and setting it up again later. That setup is paid
      twice, and the rush is what causes it.</li>
      <li><strong>Material bought fast.</strong> Same-day or next-day delivery, a cut-to-size charge
      from a distributor's counter, or a price above your usual supplier's for stock that is on a shelf
      today.</li>
      <li><strong>Outside processing expedited.</strong> Platers, anodizers, heat treaters and coaters
      often run an expedited service at a higher price or a higher lot minimum. Ask them; their quote
      is the number to use.</li>
      <li><strong>Inspection and paperwork on the same clock.</strong> A first article, certs or a
      customer's source inspection still have to happen, now inside the shorter window.</li>
      <li><strong>The promises you move.</strong> Other jobs ship later. That is not a line on this
      quote, but it is a reason to decide whether to take the rush at all, and what lead time you can
      actually promise without breaking the others.</li>
    </ol>

    <h2>A worked example</h2>
    <p>The ${QUOTE_EXAMPLE.partName} from the <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">CNC
    quoting guide</a>, quoted at its normal lead time there, and here again as a rush.
    <strong>Every number is made up to show the arithmetic</strong>; none is a typical overtime premium,
    expedite price or surcharge for any region or trade. Use your own.</p>
    <ul>
      <li><strong>Overtime:</strong> ${otOps.join(", ")} run on overtime, at the mill's
      ${usdCents(normalRate)} an hour plus a ${usdCents(r.overtimePremiumCents)} premium =
      ${usdCents(overtimeRate)} an hour. Programming and the first-article check stay on the normal shift
      at ${usdCents(normalRate)}.</li>
      <li><strong>The bumped job:</strong> ${r.bumpedJobMinutes} min to tear down the job that was on the
      mill and set it up again later, at the normal rate: ${usdCents(bumpedCents)}, once per order.</li>
      <li><strong>Material:</strong> the same plate and price per pound, plus
      ${usdCents(r.materialDeliveryCents)} for same-day delivery, once per order.</li>
      <li><strong>${r.finishing.name}:</strong> ${usdCents(r.finishing.perPartCents)} a part, minimum
      ${usdCents(r.finishing.lotChargeCents)} a lot (the normal service in the CNC guide is cheaper).</li>
      <li><strong>Markups:</strong> as in the CNC guide; the delivery charge is a purchased item, so it
      takes the material markup.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up bracket, normal and rush, at three quantities. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${rows.map((c) => html`<th scope="col">${qty(c.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${rows.map((c) => html`<td>${cell(c)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>The rush adds a different share at every quantity.</strong> Costed line by line it
      adds ${pctBps(one.premiumBps)} at ${qty(one.quantity)}, ${pctBps(ten.premiumBps)} at
      ${qty(ten.quantity)} and ${pctBps(hundred.premiumBps)} at ${qty(hundred.quantity)}. The bumped
      setup, the delivery and the anodizer's higher minimum are fixed per order, so they weigh most on a
      small lot; the overtime premium grows with the hours, so it is most of the rush on a large one.</li>
      <li><strong>A flat ${pctBps(r.flatSurchargeBps)} is wrong both ways.</strong> It comes up
      ${under.map((c) => `${usdCents(-c.flatMinusRushCents)} short at ${qty(c.quantity)}`).join(" and ")}${
        over.length
          ? html`, and charges ${over.map((c) => `${usdCents(c.flatMinusRushCents)} more than the rush costs at ${qty(c.quantity)}`).join(" and ")}`
          : ""
      }. Short means the shop pays for the customer's deadline; over means the shop is easier to beat
      on the next rush.</li>
      <li><strong>If you want a margin for the disruption, add it on purpose.</strong> Cost the rush,
      then add a premium you choose for the promises it moves. Then you know what the premium is and
      what is just cost.</li>
    </ul>

    <h2>Before you say yes</h2>
    <ul>
      <li><strong>Check the machines, not your memory.</strong> Which jobs are on the machines this
      operation needs, and when do they finish? A rush that only fits by making two other jobs late is
      a decision, not a quote.</li>
      <li><strong>Call the outside vendors first.</strong> An anodizer or heat treater who cannot do it
      in time sets the lead time, whatever your own shop can do.</li>
      <li><strong>Quote the rush and the normal lead time side by side.</strong> Two lines, two dates,
      two prices. The customer picks, and the rush price reads as a choice, not a penalty.</li>
      <li><strong>Write the date as a condition.</strong> "Ships N working days after the order and the
      approved drawing" protects the date from a purchase order that arrives two days late.</li>
      <li><strong>Keep the rush in its own lines.</strong> Priced as separate lines, or as its own
      revision of the quote, the rush can be taken off again: when the same part comes back on a normal
      lead time, it is the normal price that gets reused, not last time's expedite.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} has no rush switch: a rush is priced like any other line, with the rush costs typed
    in. Add the overtime rate as a second machine on your rate card ("${line.machines[1]?.name ?? ""}"),
    put the operations that run on overtime on it, add the bumped job as an operation with setup only,
    the expedited service as its own finishing operation with its lot minimum, and the delivery as an
    extra per order. Every quantity break then follows, each figure showing the rate it came from. The
    example above is priced to the cent the app gives for the same inputs, checked by a test in its code.
    To see whether a date needs a rush at all, the app's
    <a class="link" href="${href(ctx, "/machine-shop-lead-time")}">shop load and lead time</a> page
    places your open jobs on the machines and gives each quantity break a lead time behind them. Revise a
    sent quote to offer the rush as a second version.</p>
    <p>The rest of the price: <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to
    quote a CNC machining job</a>, <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">how
    to work out a machine shop hourly rate</a>, and what goes on the quote you send, the
    <a class="link" href="${href(ctx, "/machine-shop-quote-template")}">machine shop quote template</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax, legal or
    financial advice, it does not say what overtime pay the law requires, and the rates, premiums,
    prices and times in it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote your next rush with every cost on it", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches shops make when a buyer asks for a year's parts taken in releases
 * ("how to quote a blanket order", "blanket purchase order pricing", "blanket order machine shop",
 * "annual usage quote releases"). The CNC guide's made-up bracket priced three ways (each release its
 * own run, the year run once and held, and the yearly price charged for release-sized runs), in
 * ./blanket-example to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-blanket-example.test.ts), with the carrying rate where running
 * once starts to pay and the terms a blanket quote needs.
 */
export function blanketGuidePage(ctx: RenderContext): Html {
  const b = BLANKET;
  const c = compareBlanket(b);
  const be = breakEvenCarryingBps(b);
  const q = c.releaseQuantity;
  const months = averageMonthsHeld(b);
  const pctBps = (bps: number) =>
    `${(bps / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;
  const qty = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "part" : "parts"}`;
  const rows: [string, string, string, string][] = [
    ["Runs (setups) in the year", `${b.releases}`, "1", `${b.releases}`],
    [
      "Setups for the year",
      usdCents(c.setupsPerReleaseYearCents),
      usdCents(c.setupsHoldYearCents),
      `${usdCents(c.setupsHoldYearCents)} priced, ${usdCents(c.setupsPerReleaseYearCents)} paid`,
    ],
    [
      "Packing and shipping",
      usdCents(c.release.extrasCents * b.releases),
      usdCents(b.shipPerReleaseCents * b.releases),
      `left off, ${usdCents(b.shipPerReleaseCents * b.releases)} paid`,
    ],
    ["Money tied up in held stock", "none", usdCents(c.holding.carryingCents), "none"],
    ["Storage while held", "none", usdCents(c.holding.storageCents), "none"],
    [
      "Price each",
      usdCents(c.release.unitPriceCents),
      usdCents(c.hold.unitPriceCents),
      usdCents(c.mistake.unitPriceCents),
    ],
    [
      "The year's total",
      usdCents(c.perReleaseYearCents),
      usdCents(c.holdYearCents),
      usdCents(c.mistakeYearCents),
    ],
  ];
  const cheaper =
    c.holdSavesCents > 0
      ? html`Here running once is cheaper by ${usdCents(c.holdSavesCents)} for the year.`
      : html`Here running every release is cheaper by ${usdCents(-c.holdSavesCents)} for the year: the
      bracket spends most of its cost at the spindle, so the ${b.releases - 1} setups running once saves
      (${usdCents(c.setupsPerReleaseYearCents - c.setupsHoldYearCents)}) are less than holding the year's
      parts costs.`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote a blanket order in a machine shop</h1>
    <p class="lead">A buyer wants a price on ${qty(b.annualParts)} a year, taken ${q} at a time. That is
    not one order of ${b.annualParts.toLocaleString("en-US")}: it is ${b.releases} runs, or one run and a
    year of stock on your shelf. Here is how to price each, a worked example, where running once starts to
    pay, and the terms a blanket quote needs so a cancelled forecast does not leave you holding the
    parts.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>What a blanket order is</h2>
    <p>A blanket purchase order (also an annual agreement or a scheduled order) fixes a price each for a
    quantity the buyer expects to take over a period, usually a year, and ships it in releases: a set
    quantity on set dates, or a release the buyer calls off when they need parts. The buyer gets a
    volume price and parts on time without holding stock. The shop gets a forecast. Who carries the
    setups, the stock and the risk depends on how you price it and what the terms say.</p>

    <h2>Three ways to price it</h2>
    <ol>
      <li><strong>Each release as its own run.</strong> Quote the release quantity, ${qty(q)}, as you
      would any lot: one setup, the material and the outside finish for that lot, packing and the
      carrier. The price each is the release's price. Nothing is held, and a cancelled forecast costs
      you nothing you have not been paid for.</li>
      <li><strong>Run the year once and hold it.</strong> One setup and one material buy for
      ${qty(b.annualParts)}, then ship from the shelf. The setup is spread over the whole year, but the
      finished parts sit waiting: the money in them is tied up (what it would cost to borrow it, or
      what it would earn elsewhere), they take shelf space, and if the buyer stops taking them, they
      are yours.</li>
      <li><strong>The mistake: the yearly price for release-sized runs.</strong> Quoting the price each
      of one run of ${b.annualParts.toLocaleString("en-US")}, with no holding cost, and then running
      ${qty(q)} at a time when the releases come in. The setups, the vendor's lot minimums and the
      packing of ${b.releases} runs are in the cost but not in the price.</li>
    </ol>

    <h2>A worked example</h2>
    <p>The ${QUOTE_EXAMPLE.partName} from the <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">CNC
    quoting guide</a>: ${qty(b.annualParts)} a year in ${b.releases} monthly releases of ${q}.
    <strong>Every number is made up to show the arithmetic</strong>; none is a typical carrying rate,
    storage charge or freight price. Use your own.</p>
    <ul>
      <li><strong>The part:</strong> the CNC guide's bracket, same rate card, routing, anodize and
      ${pctBps(QUOTE_EXAMPLE.falloutBps)} fallout, so each run starts a few more parts than it ships.</li>
      <li><strong>Packing and the carrier:</strong> ${usdCents(b.shipPerReleaseCents)} a release, an
      extra per lot on the quote (it takes the material markup, as purchased items do).</li>
      <li><strong>Money tied up in stock:</strong> ${pctBps(b.carryingBpsPerMonth)} a month of the run's
      cost before markup (${usdCents(c.holding.stockCostCents)}). With one release shipped each month the
      average part waits ${months.toLocaleString("en-US")} months: the first waits none, the last
      ${b.releases - 1}. ${usdCents(c.holding.stockCostCents)} × ${pctBps(b.carryingBpsPerMonth)} ×
      ${months.toLocaleString("en-US")} = ${usdCents(c.holding.carryingCents)}.</li>
      <li><strong>Storage:</strong> ${usdCents(b.storagePerMonthCents)} a month for the
      ${b.releases - 1} months stock is on the shelf, ${usdCents(c.holding.storageCents)}.</li>
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up bracket, ${qty(b.annualParts)} in ${b.releases} releases of ${q}, priced three ways. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">For the year</th><th scope="col">Each release its own run</th><th scope="col">Run once, hold, ship</th><th scope="col">Yearly price, release runs</th></tr></thead>
        <tbody>
          ${rows.map(
            ([label, a, h, m]) =>
              html`<tr><th scope="row">${label}</th><td>${a}</td><td>${h}</td><td>${m}</td></tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>The mistake loses money.</strong> The yearly price, ${usdCents(c.mistake.unitPriceCents)}
      each, brings in ${usdCents(c.mistakeYearCents)}. Running ${b.releases} releases costs the shop
      ${usdCents(c.perReleaseCostCents)} before any markup, so the year ${
        c.mistakeMarginCents < 0
          ? html`comes in ${usdCents(-c.mistakeMarginCents)} under cost`
          : html`leaves only ${usdCents(c.mistakeMarginCents)} over cost`
      }.</li>
      <li><strong>Running once is not always cheaper.</strong> ${cheaper}</li>
      <li><strong>The carrying rate decides it.</strong> ${
        be === null
          ? html`On this part running once is dearer even with money at no cost.`
          : html`On this part running once is no dearer than ${b.releases} runs up to
      ${pctBps(be)} a month; above that, release runs win. A part with a long setup and a short cycle
      (a fixture, a five-sided part, a two-minute cycle) moves that line far up; a part that lives at the
      spindle moves it down.`
      }</li>
      <li><strong>Holding is a risk, not only a cost.</strong> If the buyer stops after release
      ${b.cancelAfterRelease}, ${qty(c.strandedParts)} are on your shelf, ${usdCents(c.strandedCostCents)}
      of cost before markup, made to one customer's drawing. The terms below decide who pays for
      them.</li>
    </ul>

    <h2>Terms a blanket quote needs</h2>
    <ul>
      <li><strong>The release schedule and quantity.</strong> Dates and quantities, or a minimum release
      quantity and the notice a call-off needs. Price the smallest release you agree to, not the
      average.</li>
      <li><strong>What the price assumes.</strong> "Priced as ${b.releases} releases of ${q}" or "priced
      as one run of ${b.annualParts.toLocaleString("en-US")} held for release". A smaller release than
      the quote assumed is a new price.</li>
      <li><strong>Finished goods and raw material liability.</strong> If you run ahead or buy material
      for the year, the buyer agrees to pay for finished parts and material bought for the order when
      they cancel, change the revision or stop releasing. Without it, the stranded stock above is
      yours.</li>
      <li><strong>How much you may run ahead.</strong> A cap on finished stock held (for example, two
      releases ahead), so the liability stays a size both sides agreed.</li>
      <li><strong>The end of the term.</strong> What happens to an unreleased balance at the end of the
      year: shipped and invoiced, re-priced, or cancelled with the liability above.</li>
      <li><strong>Material prices.</strong> A year is long for a metal price. Fix it by buying the
      material up front, or write when the price may be reviewed and on what figure.</li>
      <li><strong>Revisions.</strong> A new drawing revision ends the price for parts not yet made, and
      parts already made to the old one fall under the liability term.</li>
    </ul>
    <p>Whichever terms you choose, write them on the quote so the purchase order accepts them before
    the first part is run. The <a class="link" href="${href(ctx, "/machine-shop-quote-template")}">machine
    shop quote template</a> lists the other terms worth deciding once.</p>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} has no blanket-order switch: a blanket is priced as lines you can see. Quote the
    release quantity as a break, with packing and the carrier as an extra per lot; that is the price for
    "each release its own run". To offer running once, add a line at the year's quantity with the
    shipping of every release, the carrying cost and the storage typed in as extras per lot. Both lines
    show where each cent came from, and the customer picks one. The example above is priced to the cent
    the app gives for the same inputs, checked by a test in its code. Write the release schedule and the
    liability terms in the quote's notes, which print on the PDF and the customer's page. When the part
    comes back next year, <a class="link" href="${href(ctx, "/repeat-part-quoting")}">repeat-part
    quoting</a> finds the last quote to start from.</p>
    <p>The rest of the price: <a class="link" href="${href(ctx, "/quantity-price-breaks")}">quantity price
    breaks</a>, <a class="link" href="${href(ctx, "/how-to-quote-tooling-and-nre")}">how to quote tooling
    and NRE</a> (spreading a fixture over a forecast), <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how
    to quote outside processing</a> (the vendor's lot minimum on every release), and
    <a class="link" href="${href(ctx, "/machining-material-cost")}">material cost</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax, legal or
    financial advice; the terms above are points to decide, not contract wording, so have a lawyer read
    yours. The rates, prices and times in it are made up. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Price every release from your own rates", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches aerospace and defense job shops make about first articles ("how to
 * quote first article inspection", "AS9102 FAI cost", "first article inspection charge"): what an
 * AS9102 first article is and is not, what the work takes, when a partial one is due, and how to put
 * it on the quote, with a worked example whose prices the app's engine checks to the cent
 * (./fai-example and its test in apps/jobshop-quote).
 */
export function faiGuidePage(ctx: RenderContext): Html {
  const e = FAI_EXAMPLE;
  const results = priceFaiExample(e);
  const byKey = (k: FaiVariant["key"]) => {
    const r = results.find((x) => x.key === k);
    const v = e.variants.find((x) => x.key === k);
    if (!r || !v) throw new Error(`the first-article example has no ${k} variant`);
    return { r, v };
  };
  const none = byKey("none");
  const full = byKey("full");
  const delta = byKey("delta");
  const [one, ten, hundred] = full.r.breaks;
  if (!one || !ten || !hundred)
    throw new Error("the first-article example quotes three quantities");
  const b = e.base;
  const rate = usdCents(e.inspectionHourlyRateCents);
  const firstPiece = b.operations.find((o) => /first-article/i.test(o.label));
  const addedTotal = (k: FaiVariant["key"], j: number) =>
    (byKey(k).r.breaks[j]?.totalCents ?? 0) - (none.r.breaks[j]?.totalCents ?? 0);
  const addedUnit = (k: FaiVariant["key"], j: number) =>
    (byKey(k).r.breaks[j]?.unitPriceCents ?? 0) - (none.r.breaks[j]?.unitPriceCents ?? 0);
  const certMarkup = Math.round(
    full.v.extras.reduce((s, x) => s + x.lotCents, 0) * (b.materialMarkupBps / 10_000),
  );
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote first article inspection (AS9102)</h1>
    <p class="lead">An aerospace PO that calls for a first article inspection report asks for hours of
    work that never touch a machine: ballooning the drawing, measuring every characteristic on the first
    part and filling in the forms. On a small order that work can cost more than the machining, and it is
    the line shops most often leave off. Here is what the work is, when a partial first article is due,
    and one part priced with and without it at ${one.quantity}, ${ten.quantity} and
    ${hundred.quantity}.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>What a first article is, and what it is not</h2>
    <p>AS9102 is the aerospace standard for first article inspection (FAI): a documented check, on a part
    from the first production run, that every design characteristic on the drawing and every requirement
    on the PO was met. It is recorded on three forms:</p>
    <ul>
      <li><strong>Form 1, part number accountability:</strong> the part, its drawing and revision, and any
      sub-assemblies.</li>
      <li><strong>Form 2, product accountability:</strong> the raw material, the specifications, the special
      processes (plating, anodizing, heat treat and the like) and any functional tests, each with the
      certificate that proves it.</li>
      <li><strong>Form 3, characteristic accountability:</strong> every dimension, tolerance and note on
      the drawing, numbered (ballooned) on the drawing and listed with its measured result.</li>
    </ul>
    <p>A first-piece check is not a first article. Measuring the critical features of the first part off
    the machine before running the rest is part of the setup, and the
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">CNC quoting guide</a> prices it as
    such (${firstPiece?.setupMinutes ?? 0} minutes on the mill). An AS9102 report is a separate job with a
    separate deliverable, and it stays on the routing in every variant below. Which revision of AS9102
    applies, and whether the customer accepts their own form or software output, is set by the PO and
    its quality clauses: read them before you price.</p>

    <h2>What the work takes</h2>
    <ol>
      <li><strong>Balloon the drawing.</strong> Number every characteristic: each dimension, tolerance,
      thread, surface finish, note and flag note. A busy drawing can carry well over a hundred.</li>
      <li><strong>Plan the inspection.</strong> Decide which gauge or CMM program checks each one; a CMM
      program written for the first article is time too.</li>
      <li><strong>Measure the first part.</strong> Every characteristic, with the result written down, not
      just a pass.</li>
      <li><strong>Collect the certificates.</strong> Mill certs for the material and a certificate from
      every special-process vendor, some of whom charge for one.</li>
      <li><strong>Fill in the forms and file them.</strong> And answer the customer's questions when their
      quality team reviews the package.</li>
    </ol>
    <p>None of that scales with quantity: it is the same for one part as for a thousand, so it belongs in
    the quote as a charge per line or per order, not per part.</p>

    <h2>A worked example</h2>
    <p>The anodized 6061 ${b.partName} from the CNC quoting guide, now for a customer whose PO calls for
    an AS9102 first article. Inspection time is charged at ${rate} an hour (a CMM and bench rate of its
    own, lower than the mill's ${usdCents(b.hourlyRateCents)}). <strong>Every time, rate and price here is
    made up to show the arithmetic</strong>; none of it is a benchmark for what a first article takes or
    costs, and AS9102 sets no price.</p>
    <ul>
      ${[full, delta].map(
        ({ r, v }) =>
          html`<li><strong>${v.label}:</strong> ${v.inspection.map((o) => `${o.label.charAt(0).toLowerCase() + o.label.slice(1)} (${o.setupMinutes} min)`).join(", ")}${
            v.extras.length > 0
              ? html`, plus the ${v.extras.map((x) => `${x.label.charAt(0).toLowerCase()}${x.label.slice(1)} (${usdCents(x.lotCents)})`).join(", ")}`
              : ""
          }: ${r.inspectionMinutes} minutes, ${usdCents(r.faiCostCents)} before markup.</li>`,
      )}
    </ul>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up bracket's price per part and for the line, by first-article variant. Checked to the cent against ${SITE_NAME}'s costing engine.</caption>
        <thead><tr><th scope="col">Variant</th>${full.r.breaks.map((br) => html`<th scope="col">${br.quantity}</th>`)}</tr></thead>
        <tbody>
          ${[none, full, delta].map(
            ({ r, v }) =>
              html`<tr><th scope="row">${v.label}</th>${r.breaks.map(
                (br) =>
                  html`<td>${usdCents(br.unitPriceCents)} each<br><span class="fineprint">${usdCents(br.totalCents)} for the line</span></td>`,
              )}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>What the table shows:</p>
    <ul>
      <li><strong>On one part, the first article is ${Math.round((100 * addedTotal("full", 0)) / (full.r.breaks[0]?.totalCents ?? 1))}% of the price.</strong> The full report adds
      ${usdCents(addedTotal("full", 0))} to a ${usdCents(none.r.breaks[0]?.totalCents ?? 0)} part
      (${usdCents(full.r.faiCostCents)} of inspection and certificate, and ${usdCents(certMarkup)} of markup
      on the certificate). Quote it without that line and the shop does that work for nothing.</li>
      <li><strong>Spread over the order, it fades.</strong> At ${ten.quantity} parts it adds
      ${usdCents(addedUnit("full", 1))} a part; at ${hundred.quantity}, ${usdCents(addedUnit("full", 2))}. The
      charge is the same; only the share each part carries changes.</li>
      <li><strong>A partial first article is a smaller charge, not none.</strong> After a revision that
      changes a few characteristics, re-ballooning and measuring only those, and updating the forms, adds
      ${usdCents(addedTotal("delta", 0))} to the line here, against ${usdCents(addedTotal("full", 0))} for a
      full one.</li>
    </ul>

    <h2>When a new or partial first article is due</h2>
    <p>Once a part has a complete first article, repeat orders do not need another, until something
    changes. The events AS9102 lists include a change to the design that affects the part's
    characteristics, a change in the manufacturing source, process, inspection method, location,
    tooling or materials, and a lapse in production (two years in the standard). The customer can ask for
    more. A partial ("delta") first article covers only what the change affected. So check, on every repeat
    RFQ: has the revision changed, has anything about how you make it changed, and when did you last ship
    it? Your own records answer the last two; the drawing answers the first.</p>

    <h2>How to put it on the quote</h2>
    <ul>
      <li><strong>Price it as time, at an inspection rate.</strong> Minutes on the inspection bench or the
      CMM, charged once per line, the same way you charge a setup.</li>
      <li><strong>Say it on the quote.</strong> "Includes AS9102 first article report" or "first article
      report not included" in the notes settles the question before the PO arrives, not after. When a
      customer wants it priced separately, give it a line of its own at quantity one.</li>
      <li><strong>Carry the vendors' certificate charges.</strong> They are small and easy to forget.</li>
      <li><strong>Do not charge it again on a repeat order that does not need it,</strong> and do not
      forget the partial one when the revision changes.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>Add your inspection bench or CMM to the rate card as a machine with its own rate. On a quote line,
    add the first article as operations on that machine with setup minutes and a cycle time of zero (the
    app accepts zero for setup-only work such as programming or a first article), and a certificate
    charge as an extra with a lot amount. The app then charges it once for the line, spreads it across
    each quantity break, and prints the per-part prices. The prices in the table are the ones the app gives
    for the same inputs, checked by a test in its code. Once the RFQ's drawing PDF is in, the RFQ page
    also has a "First article list" download (all of the
    <a class="link" href="${href(ctx, "/first-article-inspection-software")}">first article tools</a>
    on one page): a draft of Form 3's characteristic list read from the
    drawing's text (toleranced dimensions with their limits, geometric tolerances, threads, finishes,
    numbered notes, material and finish), numbered so the numbers can be the balloon numbers. It is a
    draft to check against the drawing: a dimension with no text on the PDF, or a scanned drawing,
    is not in it. Beside it, "Inspect first article" opens the same list as a screen: enter each
    row's zone, result, tooling and nonconformance number, mark false reads, add what the text missed,
    and each row shows accept, reject or open as you type, judged against its limits. The CSV then
    carries the results and verdicts. "Ballooned drawing" downloads the same PDF with a numbered
    balloon beside each listed characteristic it found in the drawing's text, with the CSV's row
    numbers; the drawing itself is left as it was, and a characteristic whose text was not found gets
    no balloon rather than a guessed one. Rows you add on the screen are ballooned too where their
    text is on the drawing (type it as the drawing writes it), and rows you mark as not a
    characteristic lose their balloon; the other numbers stay put. On a drawing whose border prints its zone letters and
    numbers as text, each row's zone (C4) is read from the border into Form 3's Reference Location,
    ASME and ISO layouts alike; a border it cannot read leaves the zone blank for you. On such a
    drawing, a row whose text is not on the PDF (a dimension drawn as lines) gets its balloon in the
    zone you type for it (C4, or SH2 C4 on a second sheet), placed clear of the zone's text and
    marked on the screen as placed by zone, so you check it sits by the feature. Or click it into
    place: "place on drawing" on a row opens the drawing in the browser, and the balloon goes where you
    click, on any sheet, zoned border or not. The same click moves a balloon the text search put in
    the wrong place; the other balloons keep theirs. A scanned drawing, a PDF with no text in it,
    opens the same screen with a "Read the scan" button: the scan's text is read by OCR in your
    browser (nothing is uploaded for it), the dimensions, tolerances, notes and material lines it
    finds are listed for you to tick, rows with an unsure character are marked, and the ones you add
    get their balloon on their callout and, on a sheet with a zoned border, their zone, read from the
    border's letters and numbers one at a time. Add what OCR missed and click its place on the drawing; the
    ballooned drawing and the CSV carry every row and result the same way.
    "Forms 1 and 2" drafts the other two forms: Form 1 from the
    RFQ's part, your shop name, the won quote's PO number and the drawing's title block, and Form 2 as a
    list of every material, special process and functional test the drawing's text calls up (an
    anodize per MIL-A-8625 in the finish block, a penetrant inspection in note 2), each with the
    specification and type or class written beside it, and a flag where the drawing names no
    specification. The part's outside-service steps on the quote (anodize at your plater, heat treat at
    your vendor) are matched to those rows so you know whose certificate goes where, and a step the
    drawing's text did not call up is added with a flag, since either the part needs that certificate
    or the drawing was misread. As the certificates come back you type each row's special process
    supplier code, approval and certificate number on the screen; they are saved with the drawing and
    printed in the CSV. The serial number, your supplier code and signatures are left for you: the
    records cannot know them. The
    <a class="link" href="${href(ctx, "/rfq-review-checklist")}">RFQ review checklist</a> has the question
    to ask before you price: is a first article required, and to which standard?</p>
    <p class="fineprint">This page explains a common estimating approach and summarises a published
    standard in plain words. It is not quality, legal or engineering advice, it is not a substitute for
    the standard or your customer's requirements, and the figures in it are made up. Check every quote
    before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Put the first article on the quote, every time", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

export function toleranceGuidePage(ctx: RenderContext): Html {
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How tolerances change a machining quote</h1>
    <p class="lead">Two drawings of the same part can cost very different amounts to make, and the
    difference is often one callout: a bore at ±.005 is a drill and a pass, the same bore at ±.0005 can be
    a reamer, a slower finish, a gauge and a check on every part. Here is how to read a tolerance as a
    zone, the four bands estimators sort them into, what ISO 2768 and fits like H7 mean in inches, and
    where the cost goes on the quote.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Read a tolerance as a zone</h2>
    <p>A tolerance is the room a dimension has to vary. What decides how hard it is to hold is the full
    width of that room, the <strong>tolerance zone</strong>, not how it is written. ±.001 is a zone of
    .002 in; +.002/-.000 is a zone of .002 in too, with all of it on one side. A tight one-sided tolerance
    can be as hard as a looser-looking bilateral one, so convert every callout to its zone before you
    compare them. On a drawing, the tightest zone usually sets the process, the machine and the inspection
    for the whole part.</p>

    <h2>Four bands, and what each asks of the shop</h2>
    <p>Estimators sort tolerances into rough bands. The limits below are shop-floor rules of thumb, not a
    standard: what counts as tight depends on the material, the feature, its size and your machines. They
    are the defaults ${SITE_NAME}'s tolerance check uses.</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Tolerance bands by zone, in inches. Rules of thumb, not a standard.</caption>
        <thead><tr><th scope="col">Band</th><th scope="col">Tolerance</th><th scope="col">What it usually asks</th></tr></thead>
        <tbody>
          ${TOLERANCE_BANDS.map((b) => html`<tr><th scope="row">${b.label}</th><td>${b.range}</td><td>${b.asks}</td></tr>`)}
        </tbody>
      </table>
    </div>

    <h2>Callouts as they arrive, read as zones</h2>
    <p>RFQs bring tolerances in every form: thousandths in an email, millimetres with a comma decimal from
    a European customer, a general tolerance class in the title block, a fit symbol on a bore. Each row
    below is read by the same code that reads an RFQ in ${SITE_NAME}, and a test in the app checks that
    this table matches what it shows.</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Each callout's full zone in inches and millimetres, and its band. * The zone depends on the feature's size; shown for the size named.</caption>
        <thead><tr><th scope="col">Callout</th><th scope="col">Means</th><th scope="col">Zone</th><th scope="col">Band</th></tr></thead>
        <tbody>
          ${TOLERANCE_CALLOUTS.map(
            (c) =>
              html`<tr><th scope="row"><code>${c.callout}</code></th><td>${c.means}</td><td>${inchZone(c.zoneIn)} in<br><span class="fineprint">${(c.zoneIn * 25.4).toFixed(3)} mm</span>${c.sizeAssumed ? " *" : ""}</td><td>${TOLERANCE_BANDS.find((b) => b.band === c.band)?.label ?? c.band}</td></tr>`,
          )}
        </tbody>
      </table>
    </div>

    <h2>ISO 2768: the general tolerance in the title block</h2>
    <p>A drawing that says "ISO 2768-m" (often with a second letter, K, H or L, for the geometric
    tolerances) sets the tolerance of every dimension that has none of its own. The value grows with the
    size of the dimension. The linear values from ISO 2768-1, in millimetres either way:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">ISO 2768-1 general tolerances for linear dimensions, ± mm, by nominal size in mm. A dash: the standard gives no value for that class at that size.</caption>
        <thead><tr><th scope="col">Class</th>${ISO2768_RANGES.map((r) => html`<th scope="col">over ${r}</th>`)}</tr></thead>
        <tbody>
          ${ISO2768_ROWS.map(
            (r) =>
              html`<tr><th scope="row">${r.cls} (${r.name})</th>${r.plusMinusMm.map((v) => html`<td>${v === null ? "—" : `±${v}`}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>The first column starts at 0.5 mm and the others start just above the size named, so "over 6–30"
    means over 6 up to 30 mm. A general class rarely sets the price on its own: "fine" on a 20 mm dimension
    is ±0.1 mm, about ±.004 in, a close tolerance most CNC work holds. The dimensions toleranced on their
    own are the ones to look for.</p>
    <p>Radii and chamfers have their own, looser table in ISO 2768-1 (table 2, broken edges: external
    radii and chamfer heights). Fine and medium share a row, as do coarse and very coarse:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">ISO 2768-1 general tolerances for external radii and chamfer heights, ± mm, by nominal size in mm.</caption>
        <thead><tr><th scope="col">Classes</th>${ISO2768_EDGE_RANGES.map((r) => html`<th scope="col">${r}</th>`)}</tr></thead>
        <tbody>
          ${ISO2768_EDGE_ROWS.map(
            (r) =>
              html`<tr><th scope="row">${r.classes}</th>${r.plusMinusMm.map((v) => html`<td>±${v}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>So an R2 under ISO 2768-m is ±0.2 mm where a 2 mm length is ±0.1 mm. Angles have a third table,
    read at the length of the angle's shorter leg.</p>

    <h2>Fits: H7, g6 and the rest</h2>
    <p>A letter and number on a bore or a pin (H7, h6, H7/g6) is an ISO 286 fit. The letter places the
    zone relative to the nominal size; the number is the IT grade, which sets its width, and that width
    grows with the size. On an 18 to 30 mm feature, IT6 is 13 µm (about .0005 in) and IT7 is 21 µm
    (about .0008 in): an H7 bore of that size is a precision feature by the bands above, which is why it
    usually means a reamer or a boring bar and a bore gauge, not a drill. The grade's width at each size:</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">ISO 286-1 standard tolerance grades, µm, by nominal size in mm (over the
        previous size, up to and including the one named). 25.4 µm is .001 in.</caption>
        <thead><tr><th scope="col">Grade</th>${IT_SIZE_LIMITS_MM.map((hi, i) => html`<th scope="col">${i === 0 ? "up to" : "over"} ${i === 0 ? hi : `${IT_SIZE_LIMITS_MM[i - 1]}–${hi}`}</th>`)}</tr></thead>
        <tbody>
          ${IT_ROWS.map(
            (r) =>
              html`<tr><th scope="row">IT${r.grade}</th>${r.um.map((v) => html`<td>${v}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>So an H7 bore is 15 µm wide at 8 mm and 25 µm at 40 mm: the same callout is tighter on a small
    hole than on a large one. Zone widths here are the grade's; where the zone sits (the H, g or js)
    is in ISO 286-2's deviation tables, which matter for the gauge, not for how hard the zone is to
    hold.</p>

    <h2>Where the cost goes on the quote</h2>
    <p>Tolerance has no price of its own. It costs money through the work it adds, and that work belongs
    on the quote line where you can see it:</p>
    <ul>
      <li><strong>Run time.</strong> Finish passes at a lighter cut, a slower feed, a spring pass, tool
      changes to keep wear in check. Add the minutes to the operation's cycle time; the
      <a class="link" href="${href(ctx, "/how-to-estimate-cnc-machining-time")}">machining time guide</a>
      shows how cycle time builds up.</li>
      <li><strong>An extra operation.</strong> Reaming, honing or grinding to size is an operation of its
      own, in house (<a class="link" href="${href(ctx, "/how-to-quote-surface-grinding")}">how to quote
      surface grinding</a>, <a class="link" href="${href(ctx, "/how-to-quote-cylindrical-grinding")}">how
      to quote cylindrical grinding</a>) or as an
      <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">outside process</a>.</li>
      <li><strong>Inspection.</strong> A gauge you need to buy or calibrate, a CMM program, checking every
      part instead of a sample. Inspection time is setup minutes on an inspection machine, charged once
      per line, the same way the
      <a class="link" href="${href(ctx, "/how-to-quote-first-article-inspection")}">first article guide</a>
      prices it.</li>
      <li><strong>Fallout.</strong> The tighter the zone, the more parts land outside it. Start more parts
      than the order: a fallout percentage on the line does this.</li>
      <li><strong>Or a question.</strong> A tolerance tighter than the part's function needs is common.
      Asking the customer whether ±.0005 on a clearance hole could be ±.002 can be worth more than
      pricing it.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>The RFQ review reads the tolerance text from the customer's email or drawing (the AI reader keeps it
    exactly as written) and, when the tightest tolerance is tighter than ±.005 in, names it with its zone
    and band and says what to check: "Precision: +.0005/-.0000, a 0.00050 in (0.013 mm) zone." It reads
    ±, +/-, one-sided limits, limit dimensions, inches and millimetres (comma decimals too), ISO 2768 classes and ISO 286 fits,
    and skips angles. It never changes a price: the minutes, operations and fallout above are yours to
    add, and the quote is priced from your rate card. A fit with its size written before it (Ø40 H7, 20H7)
    is read at that size from the table above, and so is an ISO 2768 class written with a size (Ø80 ISO
    2768-f, "ISO 2768-m at 40"). A class with no size is read at each untoleranced dimension in a metric
    drawing PDF's text, radii and chamfers (R2, 1 x 45°) on the broken-edge table, else at the part's
    sizes from its CAD file; a fit or a class with none of these is read at a typical size, and the note
    says which. Limit dimensions written as two sizes (.4995/.5000,
    12.000-12.010) are read as the zone between them. The same note shows on the quote line, beside the
    operations where you set the cycle times. The
    <a class="link" href="${href(ctx, "/rfq-review-checklist")}">RFQ review checklist</a> has the
    tolerance questions to ask before you price.</p>
    <p class="fineprint">This page explains common estimating practice and summarises published
    standards in plain words. It is not engineering advice and not a substitute for ISO 2768, ISO 286 or
    your customer's drawing. The band limits are rules of thumb. Check every quote before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "See the tightest tolerance before you price the part", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches shops make about small orders ("machine shop minimum charge", "minimum
 * order charge CNC", "lot charge", "how much to charge for one part"): the three minimums a quote line
 * carries (the material minimum, the outside vendor's lot charge, the line minimum), which one sets the
 * price at each quantity of a made-up spacer, and a line minimum worked out from the per-order office
 * work instead of guessed. Figures from ./minimum-charge-example, priced to the cent the app's costing
 * engine gives (apps/jobshop-quote/test/unit/site-minimum-charge-example.test.ts).
 */
export function minimumChargeGuidePage(ctx: RenderContext): Html {
  const anodized = priceWithMinimums(SPACER);
  const bare = priceWithMinimums(BARE_SPACER);
  const reachA = minimumReach(SPACER);
  const reachB = minimumReach(BARE_SPACER);
  const floor = minimumFloor();
  const first = anodized[0];
  const bareFirst = bare[0];
  if (!first || !bareFirst) throw new Error("the minimum-charge example quotes quantity 1");
  const qty = (q: number) => `${q.toLocaleString("en-US")} ${q === 1 ? "part" : "parts"}`;
  const flag = (on: boolean, text: string) =>
    on ? html` <span class="fineprint">(${text})</span>` : "";
  const lineMin = SPACER.minimumLineCents;
  const setupMinutes = SPACER.operations.reduce((t, o) => t + o.setupMinutes, 0);
  const table = (
    rows: MinimumBreak[],
    caption: string,
    finishing: boolean,
  ) => html`<div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">${caption}</caption>
        <thead><tr><th scope="col">Quantity</th><th scope="col">Material</th><th scope="col">Setup + run</th>${finishing ? html`<th scope="col">Anodize</th>` : ""}<th scope="col">Line minimum top-up</th><th scope="col">Line total</th><th scope="col">Each</th><th scope="col">With no minimums</th></tr></thead>
        <tbody>
          ${rows.map(
            (b) =>
              html`<tr><th scope="row">${qty(b.quantity)}</th><td>${usdCents(b.materialCents)}${flag(b.materialAtMinimum, "minimum")}</td><td>${usdCents(b.setupCents + b.runCents)}</td>${finishing ? html`<td>${usdCents(b.finishingCents)}${flag(b.finishingAtLotCharge, "lot charge")}</td>` : ""}<td>${b.minimumAdjustmentCents > 0 ? usdCents(b.minimumAdjustmentCents) : "–"}</td><td>${usdCents(b.totalCents)}</td><td>${usdCents(b.unitPriceCents)}</td><td>${usdCents(b.noMinimumsTotalCents)}</td></tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to set a minimum charge in a machine shop</h1>
    <p class="lead">An order for one part takes nearly as much quoting, buying, paperwork and shipping as
    an order for a hundred. A minimum charge is how a shop gets paid for that work. Here are the three
    minimums a quote line carries, which one sets the price at each quantity of a worked example, and how
    to work out your own line minimum instead of copying someone else's.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>Three minimums, not one</h2>
    <ol>
      <li><strong>The material minimum.</strong> A distributor's smallest sale, a cut charge, or the
      smallest piece of bar or plate you would buy for the job. A part that weighs a few ounces still
      costs the drop you bought.</li>
      <li><strong>The outside vendor's lot charge.</strong> Anodizers, platers, heat treaters and coaters
      charge a minimum per lot. Below a certain quantity, the lot charge is the price, whatever the
      per-part rate says. See <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">how
      to quote outside processing</a>.</li>
      <li><strong>The line minimum.</strong> The least the shop will take for one line of a quote at any
      quantity. It covers the work that happens whatever the size of the order and that the machine-hour
      rate does not carry well: the quote itself, order entry, buying, receiving, paperwork, packing,
      invoicing.</li>
    </ol>
    <p>Setup is not a minimum, but it acts like one: ${setupMinutes} minutes of programming and setup cost
    the same for one part or a hundred. It is already in the price; a minimum is for what is not.</p>

    <h2>A worked example</h2>
    <p>A small 6061 aluminum spacer, ${SPACER.blank.lengthIn} × ${SPACER.blank.widthIn} ×
    ${SPACER.blank.thicknessIn} in from plate, one setup and a deburr on the same mill at the same
    ${usdCents(SPACER.machines[0]?.hourlyRateCents ?? 0)} an hour as the
    <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">CNC quoting guide</a>, quoted twice:
    anodized by the same outside vendor (${usdCents(SPACER.finishing.perPartCents)} a part, lot charge
    ${usdCents(SPACER.finishing.lotChargeCents)}), and shipped as machined. Material minimum
    ${usdCents(SPACER.materialMinChargeCents)}, line minimum ${usdCents(lineMin)}, the CNC guide's
    markups and fallout. <strong>Every number is made up to show the arithmetic</strong>; none is a
    typical minimum, lot charge or rate for any region or trade. Use your own.</p>
    ${table(anodized, 'The anodized spacer. "Minimum" and "lot charge" mark where a minimum, not the quantity, set the figure. The last column prices the same line with all three minimums at zero.', true)}
    ${table(bare, "The same spacer shipped as machined: no vendor lot charge, so the line minimum does the work.", false)}
    <p>What the tables show:</p>
    <ul>
      <li><strong>Minimums set the price of small orders.</strong> At ${qty(first.quantity)} the anodized
      spacer is ${usdCents(first.totalCents)}; with no minimums it would be
      ${usdCents(first.noMinimumsTotalCents)}. The material minimum holds until ${qty((reachA.material ?? 1) - 1)}
      and the anodizer's lot charge until ${qty((reachA.finishing ?? 1) - 1)}; from
      ${qty(reachA.finishing ?? 0)} on, the quantity sets the price and the minimums add nothing.</li>
      <li><strong>A vendor's lot charge can make your own minimum idle.</strong> The anodized line never
      falls below ${usdCents(lineMin)}, so the line minimum never tops it up: the lot charge already does
      that job. Leave it on anyway, for the version without a finish.</li>
      <li><strong>Without a finish, the line minimum holds the price.</strong> The bare spacer at
      ${qty(bareFirst.quantity)} costs ${usdCents(bareFirst.noMinimumsTotalCents)} without minimums; the
      line minimum lifts it to ${usdCents(bareFirst.totalCents)}, and keeps topping it up through
      ${qty((reachB.line ?? 1) - 1)}. From ${qty(reachB.line ?? 0)} on, the
      quantity sets the price.</li>
      <li><strong>Unit prices fall fast, then flatten.</strong> One anodized spacer is
      ${usdCents(first.unitPriceCents)}; a hundred are ${usdCents(anodized[anodized.length - 1]?.unitPriceCents ?? 0)}
      each. Quote several quantities and the customer sees why ordering one is expensive. See
      <a class="link" href="${href(ctx, "/quantity-price-breaks")}">quantity price breaks</a>.</li>
    </ul>

    <h2>Work out your line minimum</h2>
    <p>Do not copy a competitor's number. A line minimum should at least cover what the cheapest line you
    would make costs you, plus the office work every order takes whatever its size. Time that work on a
    few real orders. In the example (made-up minutes):</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Office time per order, made up. Time your own.</caption>
        <thead><tr><th scope="col">Work on every order</th><th scope="col">Minutes</th></tr></thead>
        <tbody>
          ${ORDER_TASKS.map((t) => html`<tr><th scope="row">${t.label}</th><td>${t.minutes}</td></tr>`)}
          <tr><th scope="row">Total</th><td>${floor.officeMinutes}</td></tr>
        </tbody>
      </table>
    </div>
    <ul>
      <li><strong>Office time:</strong> ${floor.officeMinutes} min at a made-up
      ${usdCents(OFFICE_RATE_CENTS)} an hour (wage, payroll costs and the desk) =
      ${usdCents(floor.officeCents)} an order.</li>
      <li><strong>The cheapest version of the job:</strong> one bare spacer with no line minimum,
      ${usdCents(floor.smallestLineCents)}.</li>
      <li><strong>Floor:</strong> ${usdCents(floor.floorCents)}, rounded up to a minimum of
      ${usdCents(floor.suggestedMinimumCents)}.</li>
    </ul>
    <p>Why add office time when the hourly rate already carries overhead? Because the rate spreads the
    office over machine hours. A one-off that keeps the mill busy for under an hour pays for under an hour's share
    of the office, yet takes the full ${floor.officeMinutes} minutes of office work. The minimum makes up the difference. If your
    <a class="link" href="${href(ctx, "/machine-shop-hourly-rate")}">hourly rate</a> already counts office
    time per order some other way, do not count it twice.</p>

    <h2>Choices that change the number</h2>
    <ul>
      <li><strong>Per line or per order.</strong> A minimum per line protects you when a customer sends
      ten one-off parts on one PO. A minimum per order is friendlier to that customer. Pick one and say
      which on the quote.</li>
      <li><strong>Show it or fold it in.</strong> Folding the top-up into the unit price keeps the quote
      simple. Showing it ("minimum charge applies below N parts") tells the customer what to do: order a
      few more and the price per part drops.</li>
      <li><strong>Minimums for good customers.</strong> Waiving the minimum for a customer whose
      production work you want is a sales decision. Make it on purpose, on that quote, and the rate card
      stays honest for everyone else.</li>
      <li><strong>Keep vendor minimums current.</strong> When an anodizer or heat treater raises its lot
      charge, every small quote with that service changes. Update it on the rate card once instead of
      remembering it on each quote.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME}'s rate card holds all three: each material's minimum charge, each finishing or
    outside service's lot charge, and the shop's minimum line charge. The line minimum applies to each
    quote line, not to an order. Each line's cost basis names the material and service minimums it used,
    and on every quantity break the top-up to the line minimum is its own figure ("to reach the line
    minimum"), so an estimator sees why one part costs what it does. The example above is priced to the cent the app gives for the same inputs,
    checked by a test in its code. Minimums can also come in with the rest of your settings from a
    spreadsheet.</p>
    <p>The rest of the price: <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to
    quote a CNC machining job</a>, <a class="link" href="${href(ctx, "/machining-material-cost")}">material
    cost</a>, <a class="link" href="${href(ctx, "/machine-shop-markup")}">markup and margin</a>, and what
    goes on the quote you send, the <a class="link" href="${href(ctx, "/machine-shop-quote-template")}">machine
    shop quote template</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax, legal or
    financial advice, and the rates, minimums, prices and times in it are made up. Check every quote
    before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Put your minimums on the rate card once", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches job shops make about one-time charges ("NRE charge machining",
 * "how to quote tooling", "fixture cost on a quote", "amortize tooling cost"): what counts as tooling,
 * three ways to price it (its own NRE line, folded into the lot, spread over the forecast), what each
 * has recovered after every repeat order, and what to write on the quote. Figures from
 * ./tooling-example, priced to the cent the app's costing engine gives
 * (apps/jobshop-quote/test/unit/site-tooling-example.test.ts).
 */
const listAnd = (xs: string[]) =>
  xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;

export function toolingGuidePage(ctx: RenderContext): Html {
  const q = toolingQuote();
  const rec = toolingRecovery();
  const lots = FORECAST.annualParts / FORECAST.lotSize;
  const atForecast = rec[lots - 1];
  const first = rec[0];
  const smallest = q.rows[0];
  if (!atForecast || !first || !smallest) throw new Error("the tooling example's rows");
  const qty = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "part" : "parts"}`;
  const rate = (i: number) => usdCents(TOOLING_MACHINES[i]?.hourlyRateCents ?? 0);
  const machine = (i: number) => TOOLING_MACHINES[i]?.name ?? "";
  const nreTotal = q.nre.totalCents;
  const pctOf = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;
  const priceRows: [string, (r: (typeof q.rows)[number]) => string][] = [
    ["Part alone: price each", (r) => usdCents(r.part.unitPriceCents)],
    ["Part alone: line total", (r) => usdCents(r.part.totalCents)],
    ["1. Part + NRE line: first order", (r) => usdCents(r.part.totalCents + nreTotal)],
    ["2. Tooling in the lot: price each", (r) => usdCents(r.inLot.unitPriceCents)],
    ["2. Tooling in the lot: line total", (r) => usdCents(r.inLot.totalCents)],
    ["3. Spread over the forecast: price each", (r) => usdCents(r.spread.unitPriceCents)],
    ["3. Spread over the forecast: line total", (r) => usdCents(r.spread.totalCents)],
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote tooling, fixtures and NRE charges</h1>
    <p class="lead">Some jobs need something made or bought once before the first good part: a fixture,
    soft jaws, a form tool, a gauge. Charge it once as its own line, fold it into the parts, or spread it
    over the customer's forecast, and you get three very different quotes and three very different
    outcomes when the repeat order comes. A worked example, priced to the cent, and what to write on the
    quote.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>What counts as tooling</h2>
    <p>Non-recurring engineering (NRE) or tooling is work and material spent for one part number that the
    next order does not need again: a dedicated fixture or vacuum plate, a set of soft jaws kept for the
    job, a custom ground or form tool, a check gauge, a CMM program and its fixture, or the engineering
    to design any of them. Setup is not tooling: a setup is torn down at the end of the run and paid
    again on the next order. The test is simple. If the shop would not pay for it again on a repeat order,
    it is a candidate for a one-time charge.</p>
    <p>Programming a new part sits in between. Many shops charge the first program as NRE and only a
    prove-out on repeats; others keep it in setup. Either is fine if the quote says which.</p>

    <h2>The worked example</h2>
    <p>A thin-wall 6061 housing, quoted at ${listAnd(q.rows.map((r) => r.quantity.toLocaleString("en-US")))} parts, on the same mill at
    ${rate(0)} an hour and with the same anodizer as the <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">CNC
    quoting guide</a>. The second operation needs tooling the shop does not own yet.
    <strong>Every number is made up to show the arithmetic</strong>; none is a typical fixture or tool
    price. Use your own.</p>
    <ul>
      ${TOOLING.map(
        (t) =>
          html`<li><strong>${t.label}:</strong> ${t.operations.map(
            (o) =>
              html`${o.label.toLowerCase()}, ${o.setupMinutes} min at the ${machine(o.machine)} rate (${rate(o.machine)} an hour); `,
          )}${t.boughtLabel.toLowerCase()}, ${usdCents(t.boughtCents)}.</li>`,
      )}
      <li><strong>Markups:</strong> as in the CNC guide. Bought tooling takes the material markup; shop
      time carries its margin in the hourly rate.</li>
    </ul>
    <p>The tooling costs the shop ${usdCents(q.toolingCostCents)} and is priced at
    ${usdCents(nreTotal)} with the markup. The customer forecasts ${qty(FORECAST.annualParts)} a year,
    released in lots of ${FORECAST.lotSize.toLocaleString("en-US")}.</p>

    <h3>Three ways to price it</h3>
    <ol>
      <li><strong>Its own line (NRE).</strong> A second line on the quote, quantity 1, "tooling, one time":
      ${usdCents(nreTotal)}. The part's price each is the part's price alone, the same on every
      repeat.</li>
      <li><strong>In the lot.</strong> The tooling's operations and bought items go on the part line, so
      every quantity break carries all of it.</li>
      <li><strong>Spread over the forecast.</strong> The tooling's cost divided by the
      ${FORECAST.annualParts.toLocaleString("en-US")} parts forecast, ${usdCents(q.spreadPerPartCents)} a
      part (rounded up), added to each part as an extra and marked up once.</li>
    </ol>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up housing at three quantities, its tooling priced three ways. Each component is rounded to the cent, then summed; the price each is rounded up to the cent. The NRE line is ${usdCents(nreTotal)} at every quantity.</caption>
        <thead><tr><th scope="col">First order</th>${q.rows.map((r) => html`<th scope="col">${qty(r.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${priceRows.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${q.rows.map((r) => html`<td>${cell(r)}</td>`)}</tr>`,
          )}
        </tbody>
      </table>
    </div>
    <p>On the first order, methods 1 and 2 charge almost the same total (they differ only by rounding the
    price each). What differs is the price each the buyer sees: at ${qty(smallest.quantity)} the tooling
    in the lot puts the housing at ${usdCents(smallest.inLot.unitPriceCents)} against
    ${usdCents(smallest.part.unitPriceCents)} alone, and a buyer comparing piece prices across three
    quotes sees only that. Spread over the forecast, the first lot looks cheap: it carries
    ${pctOf(first.spreadCents, nreTotal)} of the tooling.</p>

    <h3>What each has recovered, order by order</h3>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">Paid toward the tooling (priced at ${usdCents(nreTotal)}) after each lot of ${FORECAST.lotSize.toLocaleString("en-US")}, if the tooling stays on the line every time. Figures are what the tooling adds to the lot's total, markup included.</caption>
        <thead><tr><th scope="col">Lots shipped</th><th scope="col">1. NRE line</th><th scope="col">2. In the lot, left on</th><th scope="col">3. Spread</th></tr></thead>
        <tbody>
          ${rec.map(
            (r) =>
              html`<tr><th scope="row">${r.orders} (${qty(r.parts)})</th><td>${usdCents(r.nreCents)}</td><td>${usdCents(r.inLotCents)}</td><td>${usdCents(r.spreadCents)}</td></tr>`,
          )}
        </tbody>
      </table>
    </div>
    <ul>
      <li><strong>The NRE line is paid once and is done.</strong> Whatever the customer orders next, the
      tooling is covered, and the part's price is the part's price.</li>
      <li><strong>Tooling left in the lot is charged again on every repeat.</strong> After ${lots} lots
      the customer has paid ${usdCents(atForecast.inLotCents)} for tooling priced at
      ${usdCents(nreTotal)}. That is how a repeat customer finds a cheaper shop. It happens when a repeat
      quote is copied from the last one and nobody takes the tooling out.</li>
      <li><strong>The spread pays off only if the forecast ships.</strong> After one lot it has recovered
      ${usdCents(first.spreadCents)}; it passes ${usdCents(nreTotal)} with lot ${lots}. If the
      program is cancelled after the first release, the shop has paid for the fixture.</li>
    </ul>

    <h2>Which to use</h2>
    <ul>
      <li><strong>An NRE line by default.</strong> It is the honest price: the buyer sees what the tooling
      costs and what a part costs, and can compare both. It is also the only method that is right
      whatever happens next.</li>
      <li><strong>Spread it when the volume is committed.</strong> A blanket order, a long-term agreement
      or a tooling clause that bills the unrecovered balance if the forecast is not met makes the spread
      safe. A forecast in an email does not.</li>
      <li><strong>In the lot when the buyer will only take a piece price,</strong> and only for that
      order. Mark the repeat quote's line so the tooling comes off.</li>
      <li><strong>Split it.</strong> Some shops charge part of the tooling as NRE and spread the rest:
      the customer's up-front cost is lower, and the shop's risk is the spread part only.</li>
    </ul>

    <h2>What to write on the quote</h2>
    <ul>
      <li>The tooling as its own line, with what it is ("Op 2 fixture, groove form tool"), and that it is
      charged once per part number and revision.</li>
      <li>Who owns the tooling once it is paid for, where it is kept, and for how long it is kept after the
      last order. Some customers' purchase terms say how tooling they own is to be marked and kept; read them
      before you quote.</li>
      <li>That a drawing revision that changes the fixtured features may need new tooling, quoted then.</li>
      <li>For a spread: the forecast it assumes, and what is billed if fewer parts are ordered.</li>
      <li>Lead time: tooling is built before the first part, so it adds to the first order's lead time
      and not to the repeats'.</li>
    </ul>
    <p class="fineprint">Tooling ownership and recovery terms are a contract matter between you and your
    customer. This page lists what shops commonly write down; it is not legal advice.</p>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>${SITE_NAME} has no tooling field: tooling is priced with the inputs every line already has. Add an
    engineering rate to your rate card as a machine ("${machine(1)}"), put fixture design and the fixture
    plate's machining on the line as operations with setup minutes and no cycle time, and put bought
    tooling under the line's extras as a charge per lot. For an NRE line, add a second line for the same
    part number, quantity 1, with the material set to customer-supplied so nothing is bought by the pound.
    For a spread, add one extra per part. The example above is priced to the cent the app gives for the
    same inputs, checked by a test in its code. On a repeat order the app shows the part's earlier quotes
    and can copy a line from one; copy the part line, not the tooling line, and if the tooling was
    folded into the lot, delete its operations and extras from the copy.</p>
    <p>The rest of the price: <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to
    quote a CNC machining job</a>, <a class="link" href="${href(ctx, "/quantity-price-breaks")}">quantity
    price breaks</a>, <a class="link" href="${href(ctx, "/machine-shop-minimum-charge")}">machine shop
    minimum charges</a>, a stamping die spread over a forecast and what a dropped program leaves unpaid:
    <a class="link" href="${href(ctx, "/how-to-quote-metal-stamping")}">how to quote metal stamping</a>;
    and what goes on the quote you send, the
    <a class="link" href="${href(ctx, "/machine-shop-quote-template")}">machine shop quote template</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax, legal or
    financial advice, and the rates, prices and times in it are made up. Check every quote before you
    send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote the tooling once, and the part every time", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/**
 * A guide aimed at the searches shops make when the customer sends the material ("how to quote
 * machining castings", "customer supplied material quote", "machining castings porosity who pays",
 * "free issue material machining quote", "quoting forgings"). Method plus one made-up aluminum pump
 * housing from a customer's A356 sand casting, priced in ./castings-example three ways (casting defects
 * billed, casting rejects absorbed in the fallout, machined from billet instead) to the cent the app's
 * costing engine gives (apps/jobshop-quote/test/unit/site-castings-example.test.ts). No industry
 * figures, reject rates or foundry prices are quoted.
 */
export function castingsGuidePage(ctx: RenderContext): Html {
  const e = CAST_EXAMPLE;
  const r = priceCastingsExample(e);
  const [small, mid, large] = r.billed;
  const [smallAbs, midAbs, largeAbs] = r.absorbed;
  const [smallBil, midBil, largeBil] = r.billet;
  if (
    !small ||
    !mid ||
    !large ||
    !smallAbs ||
    !midAbs ||
    !largeAbs ||
    !smallBil ||
    !midBil ||
    !largeBil
  )
    throw new Error("the castings guide example quotes three quantities");
  const pctBps = (bps: number) => `${bps / 100}%`;
  const rateOf = (i: number) => usdCents(e.machines[i]?.hourlyRateCents ?? 0);
  const machineName = (i: number) => e.machines[i]?.name ?? "";
  const qty = (n: number) => n.toLocaleString("en-US");
  const housings = (n: number) => `${qty(n)} ${n === 1 ? "housing" : "housings"}`;
  const handlingCents = e.extras.reduce((s, x) => s + x.lotCents, 0);
  const handlingMarkupCents = Math.round(handlingCents * (e.materialMarkupBps / 10_000));
  const billetMaterialMarkupCents = Math.round(
    largeBil.materialCents * (e.materialMarkupBps / 10_000),
  );
  const lastI = r.billed.length - 1;
  const absorbedExtraLarge = largeAbs.totalCents - large.totalCents;
  const billedBackLarge = (r.expectedCastingRejects[lastI] ?? 0) * r.defectChargeCents;
  const beforeDefect = e.operations.slice(0, e.opsBeforeDefect);
  const lines: [string, (b: (typeof r.billed)[number]) => string][] = [
    ["Material", (b) => usdCents(b.materialCents)],
    ["Setup", (b) => usdCents(b.setupCents)],
    ["Run time", (b) => usdCents(b.runCents)],
    ["Impregnation (outside)", (b) => usdCents(b.finishingCents)],
    ["Material handling", (b) => usdCents(b.extrasCents)],
    ["Cost", (b) => usdCents(b.costCents)],
    ["Markup", (b) => usdCents(b.markupCents)],
    ["Price each", (b) => usdCents(b.unitPriceCents)],
    ["Line total", (b) => usdCents(b.totalCents)],
  ];
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Guide</p>
    <h1>How to quote machining castings and customer-supplied material</h1>
    <p class="lead">When the customer ships the castings, forgings or bar, the material line drops off
    the quote, and with it the material markup, the shop's control over the stock and the easy answer to
    "who pays when a part is scrapped". Here is the method, a worked example at ${housings(small.quantity)},
    ${qty(mid.quantity)} and ${qty(large.quantity)}, priced two ways and against machining the same part
    from billet, and the terms that keep a casting job from losing money.</p>
  </div>
</section>
<section class="band">
  <div class="container prose">
    <h2>The method in six steps</h2>
    <ol>
      <li><strong>Read the RFQ for whose material it is.</strong> "Castings supplied", "free issue",
      "consigned material" or a casting part number on the drawing all mean the same thing: you price
      the work and not the metal. Ask for the casting drawing too, since the machining stock it leaves,
      the cast datums and the draft decide the first setup.</li>
      <li><strong>Price the receiving.</strong> Somebody counts the castings against the packing slip,
      checks them for obvious defects, short stock or the wrong revision, and logs them as the customer's
      property. That is bench time per casting and a setup per lot, on the quote like any other
      operation.</li>
      <li><strong>Price the first setup from the cast surfaces.</strong> A casting has no square edges to
      sweep in. Laying out the first one, setting datums from the cast features the drawing names and
      proving the fixture or soft jaws is real time, and it is per job, not per part.</li>
      <li><strong>Count the castings you need, and decide who pays for bad ones.</strong> Fallout on a
      casting job has two causes: your own scrap and casting defects (porosity, shrink, inclusions, short
      stock) that only show once you cut. Ask for enough castings to cover both. Then either state a
      charge per casting rejected for a casting defect, or fold the expected rejects into your fallout
      and price them in. The two are not the same price, as the example shows.</li>
      <li><strong>Add what castings need that bar does not.</strong> Vacuum impregnation to seal
      porosity, a pressure test, a wash: each with its vendor's lot minimum if it goes out. And a
      handling charge for storing the customer's material, tracking it by lot and returning rejects with
      a report.</li>
      <li><strong>Put the margin back.</strong> With no material line there is no material markup. A shop
      whose rates sit at cost and whose margin comes from marking up stock earns less on a casting job
      than on the same part from bar, unless the rates or a handling charge carry it.</li>
    </ol>

    <h2>A worked example</h2>
    <p>An ${e.partName} machined from an ${e.castingName}: received and checked, laid out from the cast
    datums, machined in two setups on a vertical machining center, deburred, washed and inspected, then
    sent out for vacuum impregnation. <strong>Every number here is made up to show the arithmetic</strong>;
    they are not typical times, rates, prices or reject rates for any foundry, alloy, shop or region. Use
    your own.</p>
    <ul>
      ${e.operations.map(
        (
          o,
        ) => html`<li><strong>${o.label}</strong> on the ${machineName(o.machine).toLowerCase()} at
      ${rateOf(o.machine)} an hour: ${o.setupMinutes} min setup${o.cycleMinutesPerPart > 0 ? `, ${o.cycleMinutesPerPart} min a casting` : ", no time per part"}.</li>`,
      )}
      <li><strong>${e.impregnation.name}:</strong> ${usdCents(e.impregnation.perPartCents)} a part,
      minimum ${usdCents(e.impregnation.lotChargeCents)} a lot.</li>
      <li><strong>${e.extras[0]?.label ?? "Handling"}:</strong> ${usdCents(handlingCents)} a lot.</li>
      <li><strong>Fallout:</strong> the shop's own scrap is taken as ${pctBps(e.shopFalloutBps)}, and
      ${pctBps(e.castingRejectBps)} of castings are expected to show a casting defect in op 1, so
      ${pctBps(absorbedFalloutBps(e))} together.</li>
      <li><strong>Markup:</strong> ${pctBps(e.materialMarkupBps)} on material and on the handling charge,
      ${pctBps(e.outsideServiceMarkupBps)} on the outside service, none on labor (the shop rates are taken
      to hold the margin already); a ${usdCents(e.minimumLineCents)} minimum per line.</li>
    </ul>

    <h3>Castings to ask for</h3>
    <p>Parts started are the quantity ÷ (1 − fallout), rounded up. At the combined
    ${pctBps(absorbedFalloutBps(e))} the customer should ship ${r.castingsToRequest.map((c, i) => `${c} castings for ${qty(r.billed[i]?.quantity ?? 0)}`).join(", ")}.
    That count is the same whichever way the bad ones are paid for: it is how many it takes to ship the
    order good. Put it on the quote, so a short shipment is the customer's to fix before the job starts,
    not yours to find on the last part.</p>

    <h3>Who pays for a bad casting: two ways to price it</h3>
    <p><strong>Billed:</strong> the quote is priced on your own ${pctBps(e.shopFalloutBps)} only
    (${r.billed.map((b) => b.starts).join(", ")} starts), and says that a casting found defective during
    machining is returned with a report and the work done on it is billed at a fixed
    ${usdCents(r.defectChargeCents)}: the run time of ${beforeDefect
      .filter((o) => o.cycleMinutesPerPart > 0)
      .map((o) => o.label.toLowerCase())
      .join(" and ")}, the operations done before a defect like this usually shows.
    <strong>Absorbed:</strong> the expected rejects go into the fallout, so the quote is priced on
    ${r.absorbed.map((b) => b.starts).join(", ")} starts and nothing more is billed.</p>
    <div class="table-wrap">
      <table class="compare">
        <caption class="fineprint">The made-up pump housing from the customer's castings, casting defects billed separately. Each component is rounded to the cent, then summed; the price each is rounded up to the cent.</caption>
        <thead><tr><th scope="col">Line</th>${r.billed.map((b) => html`<th scope="col">${housings(b.quantity)}</th>`)}</tr></thead>
        <tbody>
          ${lines.map(
            ([label, cell]) =>
              html`<tr><th scope="row">${label}</th>${r.billed.map((b) => html`<td>${cell(b)}</td>`)}</tr>`,
          )}
          <tr><th scope="row">Price each, rejects absorbed</th>${r.absorbed.map((b) => html`<td>${usdCents(b.unitPriceCents)}</td>`)}</tr>
          <tr><th scope="row">Price each, machined from billet</th>${r.billet.map((b) => html`<td>${usdCents(b.unitPriceCents)}</td>`)}</tr>
        </tbody>
      </table>
    </div>
    <p>The billet routing machines the same housing from a ${e.billet.blank.lengthIn} × ${e.billet.blank.widthIn} ×
    ${e.billet.blank.thicknessIn} in ${e.billet.name} blank (${r.billetBlankWeightLb.toFixed(2)} lb at
    ${usdCents(e.billet.pricePerLbCents)} a pound plus ${pctBps(e.billet.scrapBps)} for kerf and facing):
    ${e.billetOperations.map((o) => `${o.label.toLowerCase()} ${o.cycleMinutesPerPart} min`).join(", ")},
    with no receiving check, no layout, no impregnation and no handling charge.</p>
    <p>What the table shows:</p>
    <ul>
      <li><strong>Absorbing rejects prices more work than the rejects cost you.</strong> At ${housings(small.quantity)}
      the two policies match (${usdCents(small.unitPriceCents)} each): rounding up the starts already gives
      one spare. At ${qty(mid.quantity)} and ${qty(large.quantity)} absorbing adds
      ${usdCents(midAbs.totalCents - mid.totalCents)} and ${usdCents(absorbedExtraLarge)} to the line,
      because fallout prices every extra start through the whole routing, op 2, deburr and impregnation
      included, while a casting rejected in op 1 never gets that far. Billing the same
      ${r.expectedCastingRejects[lastI] ?? 0} expected rejects at ${usdCents(r.defectChargeCents)} would
      recover ${usdCents(billedBackLarge)}. Absorbing is simpler for the customer; billing quotes lower and
      leaves the cost of a bad casting with the customer, who can take it up with the foundry.</li>
      <li><strong>The receiving and layout decide the small order.</strong> At ${housings(small.quantity)}
      the ${usdCents(small.setupCents)} of setup and the ${usdCents(e.impregnation.lotChargeCents)}
      impregnation minimum are ${Math.round(((small.setupCents + small.finishingCents) / small.costCents) * 100)}%
      of the cost; at ${qty(large.quantity)} the same setup is
      ${usdCents(Math.round(large.setupCents / large.quantity))} a housing.</li>
      <li><strong>The material markup is gone.</strong> At ${housings(large.quantity)} the billet quote
      earns ${usdCents(billetMaterialMarkupCents)} of material markup. The casting quote has only the
      ${usdCents(handlingMarkupCents)} on its handling charge. If your margin lives in the material markup,
      a casting job at the same rates is thinner than it looks.</li>
      <li><strong>Billet is the customer's comparison, not yours.</strong> Your casting price leaves out
      the casting itself, which the customer buys from the foundry along with its pattern. At these
      made-up figures, billet costs the customer ${usdCents(smallBil.unitPriceCents - small.unitPriceCents)},
      ${usdCents(midBil.unitPriceCents - mid.unitPriceCents)} and ${usdCents(largeBil.unitPriceCents - large.unitPriceCents)}
      more a housing at the three quantities: a casting that costs them less than that, its share of the pattern included,
      is the cheaper route. Quoting both on a prototype or a first lot, before the pattern exists, is a
      service the customer remembers.</li>
    </ul>

    <h2>Terms that belong on a casting quote</h2>
    <ul>
      <li><strong>The castings to ship</strong>, per quantity, and that the job starts when they arrive.</li>
      <li><strong>Casting defects:</strong> what counts (porosity, shrink, inclusions, short stock, the
      wrong revision), what happens to the part (returned with a report, or scrapped at the customer's
      say), and the charge for work done on it, or the statement that rejects are priced in.</li>
      <li><strong>The customer's material is the customer's</strong>: stored, tracked by lot and heat or
      pour number where the drawing asks for it, and the leftovers returned or scrapped at their say.
      Whether your insurance covers customer property in your shop is a question for your insurer, not
      for this page.</li>
      <li><strong>Certificates</strong> for the casting itself (material, X-ray, pressure test) come from
      the foundry through the customer; say which ones you need before you start, and that yours cover
      the machining only.</li>
      <li><strong>Stock and datums:</strong> what you will do if a casting does not clean up, and who
      approves a datum scheme that differs from the drawing.</li>
    </ul>

    <h2>Mistakes that lose money on jobs you win</h2>
    <ul>
      <li><strong>Pricing the machining as if it were bar.</strong> Receiving, layout and the first
      setup from rough surfaces are real hours, and they are per job.</li>
      <li><strong>Asking for exactly the order quantity.</strong> One bad casting on the last part means
      a short shipment, a late order and a second setup when the replacement arrives.</li>
      <li><strong>Leaving "who pays for porosity" unsaid.</strong> Without it on the quote, the hours on a
      scrapped casting are argued over after the fact, usually at your expense.</li>
      <li><strong>Forgetting the processes castings need.</strong> Impregnation, pressure testing and
      washing out casting sand all have lot minimums that dominate a small order.</li>
      <li><strong>Relying on the material markup for margin.</strong> It is not there on this job.</li>
    </ul>

    <h2>Doing it in ${SITE_NAME}</h2>
    <p>Mark a quote line's material <strong>customer-supplied</strong> and ${SITE_NAME} prices it with no
    material line at all, rather than as if the metal were free stock from your rate card; a line where
    nobody chose either is blocked rather than priced. Receiving, layout and each setup go in as
    operations at their machine's rate (a setup-only operation is allowed), the shop's fallout or the
    combined one goes on the line, the impregnation is an outside service with its lot minimum and its own
    markup, and the handling charge is a per-lot extra. The app does not compute reject rates, castings to
    request or a defect charge: work those out as above and put them in the quote's notes and terms. The
    example above is priced to the cent the app gives for the same inputs, all three ways, checked by a
    test in its code. You can <a class="link" href="${href(ctx, "/how-it-works")}">see how a quote is
    built</a>.</p>
    <p>The rest of the price: <a class="link" href="${href(ctx, "/how-to-quote-cnc-machining")}">how to
    quote a CNC machining job</a>, <a class="link" href="${href(ctx, "/how-to-quote-outside-processing")}">outside
    processing and its lot minimums</a>, <a class="link" href="${href(ctx, "/machine-shop-markup")}">markup
    against margin</a>, and the terms on the quote you send, the
    <a class="link" href="${href(ctx, "/machine-shop-quote-template")}">machine shop quote template</a>.</p>
    <p class="fineprint">This page explains a common costing method. It is not accounting, tax, legal,
    insurance, engineering or financial advice, does not say what a casting needs or what counts as a
    defect under any standard, and the times, rates, prices and reject rates in it are made up. Check every
    quote and its terms before you send it.</p>
  </div>
</section>
${ctaBand(ctx, "Quote the next job on the customer's castings this way", ctx.launch.open ? "The Early access plan is free and needs no card." : "Early access is free and asks only about your shop.")}`;
}

/** Path → body renderer. The Worker uses earlyAccessPage directly for error re-renders. */
export const PAGE_BODIES: Record<string, (ctx: RenderContext) => Html> = {
  "/": homePage,
  "/how-it-works": howItWorksPage,
  "/pricing": pricingPage,
  "/for-cmmc-shops": cmmcPage,
  "/compare": comparePage,
  "/paperless-parts-alternative": paperlessAlternativePage,
  "/jobboss-alternative": jobbossAlternativePage,
  "/proshop-alternative": proshopAlternativePage,
  "/fulcrum-alternative": fulcrumAlternativePage,
  "/quotedpart-alternative": quotedpartAlternativePage,
  "/e2-shop-system-alternative": e2AlternativePage,
  "/global-shop-solutions-alternative": globalShopAlternativePage,
  "/mrpeasy-alternative": mrpeasyAlternativePage,
  "/machine-shop-hourly-rate": shopRatePage,
  "/machine-shop-markup": markupGuidePage,
  "/how-to-quote-cnc-machining": quoteGuidePage,
  "/how-to-quote-sheet-metal": sheetMetalGuidePage,
  "/how-to-quote-welding": weldingGuidePage,
  "/how-to-quote-deburring": deburringGuidePage,
  "/how-to-quote-saw-cutting": sawCuttingGuidePage,
  "/how-to-quote-powder-coating": powderCoatingGuidePage,
  "/how-to-quote-heat-treating": heatTreatingGuidePage,
  "/how-to-quote-anodizing": anodizingGuidePage,
  "/how-to-quote-plating": platingGuidePage,
  "/how-to-quote-passivation": passivationGuidePage,
  "/how-to-quote-black-oxide": blackOxideGuidePage,
  "/how-to-quote-bead-blasting": beadBlastingGuidePage,
  "/how-to-quote-chem-film": chemFilmGuidePage,
  "/how-to-quote-metal-stamping": stampingGuidePage,
  "/how-to-quote-tube-bending": tubeBendingGuidePage,
  "/how-to-quote-plate-rolling": plateRollingGuidePage,
  "/how-to-quote-hardware-insertion": hardwareGuidePage,
  "/how-to-quote-assembly": assemblyGuidePage,
  "/how-to-quote-wire-edm": wireEdmGuidePage,
  "/how-to-quote-sinker-edm": sinkerEdmGuidePage,
  "/how-to-quote-waterjet-cutting": waterjetGuidePage,
  "/how-to-quote-surface-grinding": grindingGuidePage,
  "/how-to-quote-cylindrical-grinding": cylindricalGrindingGuidePage,
  "/how-to-quote-gear-hobbing": gearHobbingGuidePage,
  "/how-to-quote-thread-rolling": threadRollingGuidePage,
  "/how-to-quote-laser-marking": laserMarkingGuidePage,
  "/how-to-quote-broaching": broachingGuidePage,
  "/how-to-quote-honing": honingGuidePage,
  "/how-to-quote-gun-drilling": gunDrillingGuidePage,
  "/how-to-quote-tapping": tappingGuidePage,
  "/how-to-quote-titanium-machining": titaniumGuidePage,
  "/how-to-quote-small-hole-edm": smallHoleEdmGuidePage,
  "/how-to-quote-stainless-steel-machining": stainlessGuidePage,
  "/how-to-quote-brass-machining": brassGuidePage,
  "/how-to-quote-plasma-cutting": plasmaGuidePage,
  "/how-to-quote-laser-cutting": laserGuidePage,
  "/how-to-quote-cnc-routing": routerGuidePage,
  "/how-to-quote-5-axis-machining": fiveAxisGuidePage,
  "/quantity-price-breaks": quantityBreaksGuidePage,
  "/how-to-quote-cnc-turning": turningGuidePage,
  "/how-to-quote-swiss-machining": swissGuidePage,
  "/how-to-quote-outside-processing": outsideProcessingGuidePage,
  "/how-to-estimate-cnc-machining-time": cycleTimeGuidePage,
  "/machine-shop-quote-template": quoteTemplatePage,
  "/machining-material-cost": materialCostGuidePage,
  "/rfq-review-checklist": rfqChecklistPage,
  "/how-to-price-a-rush-job": rushGuidePage,
  "/how-to-quote-a-blanket-order": blanketGuidePage,
  "/machine-shop-minimum-charge": minimumChargeGuidePage,
  "/how-to-quote-first-article-inspection": faiGuidePage,
  "/machining-tolerances": toleranceGuidePage,
  "/how-to-quote-tooling-and-nre": toolingGuidePage,
  "/how-to-quote-castings": castingsGuidePage,
  "/faq": faqPage,
  "/early-access": (ctx) => earlyAccessPage(ctx),
  "/early-access/thanks": thanksPage,
  "/privacy": privacyPage,
  "/terms": termsPage,
  "/refunds": refundsPage,
  "/acceptable-use": acceptableUsePage,
};
