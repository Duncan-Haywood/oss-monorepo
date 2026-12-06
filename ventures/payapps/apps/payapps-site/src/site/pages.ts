// The <main> of every page and its JSON-LD. Copy rules (README.md): early access before launch, the
// Free plan after (launch.ts), paid plans never "on sale" before checkout is; no customers,
// testimonials, logos, results or ratings; a feature is "built" only once it is in the app (apps/payapps
// ROADMAP.md, "Done"), everything else is "next"; no competitor claims.
import { GUIDES_ORIGIN, MODULE_PAGES, type ModulePage } from "@shared/modules";
import { formatUsd, limitText, PLANS } from "@shared/plans";
import {
  absoluteUrl,
  CONTENT_UPDATED,
  NOT_AIA_NOTE,
  PAGES,
  type PageKey,
  PRIVACY_NO_LIST,
  PRODUCT_NAME,
  type PublicPage,
} from "@shared/site";
import { examplePanel } from "./example";
import { type Html, hasEarlyAccess, href, html, primaryCta, type SiteContext } from "./html";
import { launchOf, plansSentence } from "./launch";
import { legalPage } from "./legal";

export interface Faq {
  q: string;
  a: string;
}

export interface BuiltPage {
  page: PublicPage;
  main: Html;
  jsonLd: Record<string, unknown>[];
}

// ---------- shared bits ----------

const faqList = (items: readonly Faq[]) =>
  html`<div class="faq">${items.map((f) => html`<details><summary>${f.q}</summary><p>${f.a}</p></details>`)}</div>`;

const notAiaNote = html`<p class="note" role="note">${NOT_AIA_NOTE}</p>`;

function webPage(ctx: SiteContext, page: PublicPage): Record<string, unknown> {
  return {
    "@type": "WebPage",
    "@id": `${absoluteUrl(ctx.siteUrl, page.path)}#webpage`,
    url: absoluteUrl(ctx.siteUrl, page.path),
    name: page.title,
    description: page.description,
    dateModified: CONTENT_UPDATED,
    isPartOf: { "@id": `${absoluteUrl(ctx.siteUrl, "/")}#website` },
    inLanguage: "en-US",
  };
}

function breadcrumbs(ctx: SiteContext, page: PublicPage): Record<string, unknown> {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [PAGES.home, page].map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: p.label,
      item: absoluteUrl(ctx.siteUrl, p.path),
    })),
  };
}

function faqPage(items: readonly Faq[]): Record<string, unknown> {
  return {
    "@type": "FAQPage",
    mainEntity: items.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

// ---------- home ----------

export function homeFaq(ctx: SiteContext): readonly Faq[] {
  const l = launchOf(ctx);
  return [
    {
      q: `Can I use ${PRODUCT_NAME} today?`,
      a: l.open
        ? `Yes. ${PRODUCT_NAME} is open: sign up with your email and set up your first job. ${plansSentence(l)} It is new, so there are no customer reviews yet; tell us what gets in your way.`
        : `Not yet. ${PRODUCT_NAME} is in development: the pay app, retainage, change orders, lien waivers, the cash report and QuickBooks Online are built and in testing, and it is not open to the public. Join early access and we will email you when you can try it. Nothing is charged during early access.`,
    },
    {
      q: `Who is ${PRODUCT_NAME} for?`,
      a: "Subcontractors and specialty trades who bill general contractors every month with a schedule of values, retainage and lien waivers: electrical, mechanical, plumbing, framing, drywall, concrete, roofing and similar trades.",
    },
    {
      q: "Does it replace my GC's billing portal?",
      a: "No. Your GC decides how pay apps are submitted. It keeps your numbers and backup in one place and gives you the PDF, Excel and CSV, so the portal step is copying finished figures, not redoing them. For Procore, Oracle Textura, GCPay and Trimble Pay it also fills the SOV and billing files those portals take; you still submit them in the portal yourself.",
    },
    {
      q: "Is it an AIA G702/G703 form?",
      a: NOT_AIA_NOTE,
    },
  ];
}

/**
 * A laptop-width still of the app (public/shots/), captured by apps/payapps `pnpm stills`: the whole
 * 1280 x 860 viewport, or (job, cash) a 1000 px wide cut of the cards, so it reads two-up.
 */
interface WideShot {
  file: string;
  alt: string;
  caption: string;
  /** Pixel size of the WebP; the unit test checks these against the file. */
  width: number;
  height: number;
  /**
   * The same card captured at a 390 px phone viewport (2x), shown instead on narrow screens, where
   * the laptop still would shrink below half size. CSS size; the WebP is twice it.
   */
  phone?: { file: string; width: number; height: number };
}

/** Below this width the site's single column is narrower than about 600 px: show the phone still. */
const PHONE_SHOT_MEDIA = "(max-width: 37.5rem)";

const SHOT_PAY_APP: WideShot = {
  file: "pay-app-2-desktop.webp",
  alt: "PayApps on a laptop: pay application #2 for the job Harbor Clinic Fit-out, period October 1 to 31, 2026. The continuation sheet lists five lines (rough-in, switchgear and panels, lighting fixtures, trim and close-out, and exam-room circuits added by change order 1 at $9,500.00) with this period's work and stored materials typed in, and totals of $219,500.00 scheduled, $106,850.00 completed and stored to date and $10,685.00 retainage.",
  caption:
    "The continuation sheet (open it for full size). Type this month's work and stored materials on each line; completed to date, percent complete, balance to finish and retainage are worked out as you type.",
  width: 1280,
  height: 860,
};

const SHOT_JOB: WideShot = {
  file: "job-desktop.webp",
  alt: "Two cards from the job page for Harbor Clinic Fit-out. Pay applications: #1 for September 1 to 30, 2026, paid, $52,560.00; #2 for October 1 to 31, draft, $43,605.00. Schedule of values, original and current with approved change orders: rough-in $84,000.00, switchgear and panels $62,000.00, lighting fixtures $41,000.00, trim, test and close-out $23,000.00, and line 5, exam-room circuits from a change order, $0.00 original and $9,500.00 current; totals $210,000.00 original and $219,500.00 current, each line at the job's 10% retainage, with buttons for the Procore subcontractor SOV, the GCPay SOV (Excel) and the Trimble Pay SOV.",
  caption:
    "The job: every application with its status and amount due, and the schedule of values with each line's original and current value, so a line a change order opened shows where it came from.",
  width: 1000,
  height: 547,
};

const SHOT_CASH: WideShot = {
  file: "cash-desktop.webp",
  alt: "The Cash and retainage report: owed on sent applications $0.00, retainage held $5,840.00, retainage on finished jobs $0.00, paid $52,560.00 of $52,560.00 applied, past due $0.00, expected in the next 30 days $0.00, and one row for Harbor Clinic Fit-out (Example Builders, last #1 paid): contract $210,000.00, 27.8% complete, owed $0.00, $5,840.00 retainage held.",
  caption:
    "Cash and retainage across every job: application #1 is paid, so what is left is the 10% held on it, and the report says how long it has been held.",
  width: 1000,
  height: 510,
};

const SHOT_CHANGE_ORDER: WideShot = {
  phone: { file: "change-order-phone.webp", width: 374, height: 183 },
  file: "change-order-desktop.webp",
  alt: "The Change orders card for Harbor Clinic Fit-out: change order 1, exam-room circuits, $9,500.00 on new line 5, approved 2026-10-14, time not stated, with links to its PDF, its PDF with backup, its files and its history.",
  caption:
    "The change order log: CO 1 was approved on Oct 14, inside application #2's period, so its new line bills on #2 and the summary's line 2 shows +$9,500.00.",
  width: 1000,
  height: 119,
};

const SHOT_QUICKBOOKS: WideShot = {
  phone: { file: "quickbooks-phone.webp", width: 374, height: 390 },
  file: "quickbooks-desktop.webp",
  alt: "The QuickBooks Online card on pay application #1 for Harbor Clinic Fit-out, with QuickBooks connected: invoice PAE-2409-01 to Example Builders, work billed with the item Contract Billing. Lines: 1 rough-in, floors 1–2, $33,600.00; 2 switchgear and panels, $24,800.00; retainage held, pay application #1, minus $5,840.00; total (line 8) $52,560.00. A note says the billing email on the invoice is ap@builders.example, the job's GC billing contact, so Send in QuickBooks emails it there, and a Send to QuickBooks button.",
  caption:
    "Application #1 as the invoice it becomes in QuickBooks: each line's work, the 10% retainage on its own line, and line 8 as the total. Nothing is sent until you press the button.",
  width: 700,
  height: 318,
};

const SHOT_QUICKBOOKS_SENT: WideShot = {
  phone: { file: "quickbooks-sent-phone.webp", width: 374, height: 199 },
  file: "quickbooks-sent-desktop.webp",
  alt: "The same QuickBooks Online card after pressing Send: sent as invoice PAE-2409-01 for $52,560.00, with the date it was sent. Under Payments received, the GC's check 10418 for $52,560.00 is marked In QuickBooks, applied to that invoice.",
  caption:
    "After the button: the invoice is in QuickBooks, and the GC's check 10418, recorded once in PayApps, is applied to it there, so the invoice's open balance in QuickBooks matches PayApps without typing the payment twice.",
  width: 700,
  height: 171,
};

const SHOT_LIEN_WAIVERS: WideShot = {
  file: "lien-waivers-desktop.webp",
  alt: "The Lien waivers card on pay application #1, paid. A notice reads: this application is paid: the unconditional progress waiver below is saved but not marked sent; send it and mark it sent. Two waivers are listed for Arizona: conditional, progress, $52,560.00, sent 2026-09-30 with the application; unconditional, progress, $52,560.00, draft, with a sent-on date to set when marking it sent; each with a PDF link. Below (on the laptop still), the Arizona statutory form (Unconditional Waiver and Release on Progress Payment, Ariz. Rev. Stat. § 33-1008) with its blanks prefilled from the job: project Harbor Clinic Fit-out, job number E-2409, owner Example Health, the GC Example Builders, company Example Electric LLC, progress payment received $52,560.00, through September 30, 2026.",
  caption:
    "Lien waivers on application #1: the conditional waiver is marked sent on Sep 30, the day it went out with the application, and with the check recorded the card asks for the unconditional one, drafted on Arizona's statutory form for the amount actually paid.",
  width: 796,
  height: 823,
  phone: { file: "lien-waivers-phone.webp", width: 374, height: 343 },
};

/** A feature's still or stills, in order. */
function featureShots(ctx: SiteContext, f: Feature): Html[] {
  if (!f.shot) return [];
  return (Array.isArray(f.shot) ? f.shot : [f.shot]).map((s) => wideShot(ctx, s));
}

function wideShot(ctx: SiteContext, s: WideShot): Html {
  const src = href(ctx, `/shots/${s.file}`);
  const img = html`<img src="${src}" width="${String(s.width)}" height="${String(s.height)}" loading="lazy" decoding="async" alt="${s.alt}">`;
  const pic = s.phone
    ? html`<picture><source media="${PHONE_SHOT_MEDIA}" srcset="${href(ctx, `/shots/${s.phone.file}`)} 2x" width="${String(s.phone.width)}" height="${String(s.phone.height)}">${img}</picture>`
    : img;
  return html`<figure class="shot shot-wide">
      <a class="shot-link" href="${src}">${pic}</a>
      <figcaption>${s.caption}</figcaption>
    </figure>`;
}

/**
 * Screenshots of the app itself (public/shots/), captured from a local copy of apps/payapps by
 * `pnpm stills` there, with the worked example's made-up job, so the two agree to the cent. The
 * capture asserts those figures before it takes the pictures.
 */
function appShots(ctx: SiteContext): Html {
  return html`<section class="wrap section" aria-labelledby="shots-h">
  <h2 id="shots-h">What it looks like in the app</h2>
  <p>Screenshots of ${PRODUCT_NAME} itself, with the same made-up electrical job as the worked example, so the figures match. Nothing here is a customer's job.</p>
  <div class="shots">
    ${wideShot(ctx, SHOT_PAY_APP)}
    <figure class="shot shot-phone">
      <img src="${href(ctx, "/shots/pay-app-2-summary-phone.webp")}" width="358" height="569" loading="lazy" decoding="async" alt="The application summary on a phone: original contract sum $210,000.00, net change by change orders $9,500.00, contract sum to date $219,500.00, completed and stored to date $106,850.00, retainage $9,455.00 on completed work and $1,230.00 on stored materials, less previous certificates $52,560.00, current payment due $43,605.00.">
      <figcaption>The summary on a phone, for checking the numbers from the truck before you send it.</figcaption>
    </figure>
  </div>
  <div class="shots shots-pair">
    ${wideShot(ctx, SHOT_JOB)}
    ${wideShot(ctx, SHOT_CASH)}
  </div>
  <div class="shots shots-single">
    ${wideShot(ctx, SHOT_CHANGE_ORDER)}
  </div>
  <h3 id="shots-crew-h" class="shots-sub">On the Crew plan: lien waivers and QuickBooks</h3>
  <p>Application #1 again, after the GC's check came in. The unconditional waiver it now needs is drafted on Arizona's statutory form, and the invoice and the payment go to QuickBooks Online without typing either twice. See <a href="${href(ctx, PAGES.pricing.path)}">pricing</a> for what each plan includes.</p>
  <div class="shots shots-pair" aria-labelledby="shots-crew-h">
    ${wideShot(ctx, SHOT_LIEN_WAIVERS)}
    <div class="shots-stack">
      ${wideShot(ctx, SHOT_QUICKBOOKS)}
      ${wideShot(ctx, SHOT_QUICKBOOKS_SENT)}
    </div>
  </div>
</section>`;
}

function home(ctx: SiteContext): BuiltPage {
  const page = PAGES.home;
  const l = launchOf(ctx);
  const faq = homeFaq(ctx);
  const main = html`
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
    <p class="eyebrow">${l.open ? "Open now · free on one job" : "Early access · in development"}</p>
    <h1>The monthly pay app, without the spreadsheet scramble.</h1>
    <p class="lede">${PRODUCT_NAME} is ${l.open ? "a hosted pay-application tool" : "a pay-application tool we are building"} for subcontractors: your schedule of values, retainage, change orders and lien waivers in one place, so each month's pay app is a review instead of a rebuild.</p>
    <p class="cta-row">${primaryCta(ctx, "home")} <a class="link-strong" href="${href(ctx, PAGES.features.path)}">${l.open ? "See what it does" : "See what we're building"}</a></p>
    <p class="hero-jump"><a href="#shots-h">See it in the app: screenshots of a sample job</a></p>
    </div>
    ${examplePanel()}
  </div>
</section>

${appShots(ctx)}

<section class="wrap section">
  <h2>What billing day looks like for a lot of subs</h2>
  <p>If you bill general contractors on a schedule of values, this list will be familiar. Every item is a place for a number to go wrong, and a wrong number can mean the pay app comes back and payment slips to the next cycle.</p>
  <div class="grid-3">
    <article class="card">
      <h3>Schedule of values</h3>
      <p>Percent complete on every line, work completed this period, materials stored, and totals that must match the GC's copy of your SOV to the cent.</p>
    </article>
    <article class="card">
      <h3>Retainage</h3>
      <p>Withheld on every line, sometimes at a different rate on stored materials or after a project milestone, depending on the contract. Tracking what is owed back across jobs is its own spreadsheet.</p>
    </article>
    <article class="card">
      <h3>Change orders</h3>
      <p>Approved changes become new SOV lines; pending ones usually can't be billed yet. Keeping both lists straight with the GC is a monthly back-and-forth.</p>
    </article>
    <article class="card">
      <h3>Lien waivers</h3>
      <p>A conditional waiver for this payment, an unconditional one for the last, sometimes on a form your state prescribes, sometimes notarized, and the same again from your suppliers.</p>
    </article>
    <article class="card">
      <h3>GC portals</h3>
      <p>Every general contractor has its own portal, cut-off date, required attachments and format. The numbers get typed in again, once per GC.</p>
    </article>
    <article class="card">
      <h3>QuickBooks</h3>
      <p>Then the same amounts go into your accounting system as invoices, with retainage receivable tracked separately, so the books match what you billed.</p>
    </article>
  </div>
</section>

<section class="section band">
  <div class="wrap">
    <h2>How ${PRODUCT_NAME} works</h2>
    <ol class="steps">
      <li><strong>Set up a job once.</strong> Import the schedule of values from your own spreadsheet or the PDF bid breakdown, with the contract sum, retainage rate and pay terms. Already billing the job? Start from your last application.</li>
      <li><strong>Update progress each month.</strong> Work this period and stored materials per line; the continuation-sheet math, retainage and "less previous certificates" are calculated for you.</li>
      <li><strong>Send it with its backup.</strong> The application and continuation sheet as PDF, Excel (with live formulas) or CSV for the GC's portal or email, the waiver it needs, and the backup attached.</li>
      <li><strong>Get paid and keep the books straight.</strong> Record each check, see what is past due across every job, send the invoice and payment to QuickBooks Online, and bill the retainage when the work is done, with the punch items and close-out documents it still waits on named job by job.</li>
    </ol>
    <p>${l.open ? "All four steps work in the app today." : "All four steps work in the app today and are being tested before it opens to the public."} The <a href="${href(ctx, PAGES.features.path)}">features page</a> marks what is built and what comes next.</p>
  </div>
</section>

<section class="wrap section">
  <h2>Questions</h2>
  ${faqList(faq)}
  ${notAiaNote}
  <p class="cta-row">${primaryCta(ctx, "home-faq", l.open ? "Set up your first job free" : "Tell us how you bill today")}</p>
</section>`;
  return {
    page,
    main,
    jsonLd: [
      webPage(ctx, page),
      {
        "@type": "WebSite",
        "@id": `${absoluteUrl(ctx.siteUrl, "/")}#website`,
        url: absoluteUrl(ctx.siteUrl, "/"),
        name: PRODUCT_NAME,
        inLanguage: "en-US",
      },
      {
        // No offers or ratings: no paid plan is on sale yet and there are no reviews.
        "@type": "SoftwareApplication",
        name: PRODUCT_NAME,
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Construction pay applications",
        operatingSystem: "Web",
        description: `${page.description}`,
        audience: { "@type": "BusinessAudience", audienceType: "Construction subcontractors" },
        url: absoluteUrl(ctx.siteUrl, "/"),
      },
      faqPage(faq),
    ],
  };
}

// ---------- features ----------

type FeatureStatus = "built" | "next";

interface Feature {
  id: string;
  title: string;
  /** built = working in the app and in testing before launch; next = on the roadmap, not built. */
  status: FeatureStatus;
  body: string;
  bullets: readonly string[];
  /** A still of this part of the app, shown under the bullets; several show in order (before, after). */
  shot?: WideShot | readonly WideShot[];
}

export const STATUS_LABEL: Record<FeatureStatus, string> = {
  built: "Built · in testing",
  next: "Next",
};

// Every "built" item is in apps/payapps/ROADMAP.md, "Done". Keep it that way: a feature moves to
// "built" here only after it lands in the app.
export const FEATURES: readonly Feature[] = [
  {
    id: "schedule-of-values",
    shot: SHOT_JOB,
    title: "Schedule of values per job",
    status: "built",
    body: "Each job starts from the SOV in your subcontract, with the contract sum and retainage terms. Every pay app is built from it, so lines, scheduled values and totals stay the same from month to month, and the SOV locks once the first pay app goes out.",
    bullets: [
      "Import your own .xlsx, CSV or PDF bid breakdown (a PDF printed from Excel or an estimating program, or a scan: a searchable PDF's text layer is read, and a scan of pictures only, even one fed in sideways or upside down, is read by OCR in your browser, up to ten pages, with a note to check it against the paper): the file is read in your browser and never uploaded, title blocks, division headings, subtotals and totals are left out (each listed with its row), and the sheet's own total is checked against its lines and the contract sum",
      "Or paste rows from Excel or Google Sheets, copy another job's lines, or type them in",
      "Starting mid-job? Enter your last application from the old spreadsheet or software as the opening balance and carry on from the next number, or fill it from that application's continuation sheet (.xlsx or CSV, read in your browser): work completed per line, line 6 and line 5a, and retainage already released on a finished line, each shown for you to check before saving",
      "GC on Procore asking for a detailed subcontractor SOV? Choose the CSV template the GC's commitment gives you, place each of your lines under one of their positions, see the totals against theirs, and download the filled template to import; save the placement with the job for the monthly Procore invoice. Columns and the GC's cells are kept as they are; built from Procore's published instructions, not yet tried on a live Procore project",
      "GC on GCPay asking for your schedule of values breakdown? Download it as the Excel file GCPay's Upload button takes (Item Number, Description and Value, base contract only, as GCPay's subcontractor guide sets out), with a check that the lines add up to the contract amount before GCPay refuses the submission. Built from GCPay's published subcontractor guide, not yet tried on a live GCPay project",
      "Unit-price contracts: give a line its quantity, unit and unit price (3,400 LF of curb at $18.25) and bill it each month by the quantity installed. The dollars are always quantity × unit price to the cent, the quantity to date is on the screen, the CSV and the PDF, and GCPay's five-column unit-price SOV (Units, Unit Description, Unit Value) downloads from the same job",
    ],
  },
  {
    id: "monthly-pay-app",
    shot: SHOT_PAY_APP,
    title: "The monthly pay app",
    status: "built",
    body: "Enter work completed this period and materials presently stored per line; the continuation-sheet columns follow: total completed and stored, percent complete, balance to finish and retainage.",
    bullets: [
      "GC billing through Procore? Each pay app has a Procore invoice sheet: the Work Completed This Period and materials-stored amounts to type into the GC's Procore invoice, line by line, with copy buttons, so it matches the G702/G703 you send. If the GC's invoice lists their own SOV positions instead of your lines, save where your lines sit under those positions once (from the subcontractor SOV template) and every pay app's sheet totals by position, with change orders listed apart. Where the stored-materials balance fell and new deliveries can't be told apart, it says so instead of guessing. Built from Procore's published help, not yet tried on a live Procore project",
      "GC billing through Oracle Textura? Download the This Period or To Date billing template from Textura's Upload Billing Amounts, choose it on the pay app, and download it back filled: Work This Period and Material Stored This Period, or Completed to Date (work completed plus materials stored, G703 column G), on each of your lines, matched by phase code, description or budget (change any match), with every other cell kept as Textura wrote it, ready for the same upload. Lines on no Textura row, budgets that differ from your SOV, and To Date lines where Textura already shows more than your application are pointed out. Built from Oracle's published help, not yet tried on a live Textura project",
      "Summary page: original contract sum, net change by change orders, total completed and stored to date, retainage, less previous certificates, current payment due",
      "PDF in a familiar application-and-continuation-sheet layout (our own layout, not an AIA document), plus CSV",
      "Draft, submitted, certified and paid, with the GC's certified amount where it differs; history that can't be rewritten",
      "Lender, title company or owner asking for a contractor's sworn statement (the Illinois and Michigan kind)? The job's sworn statement page lists everyone who supplied labor or material, prefilled from its purchase orders and subcontracts, checked against the contract sum and the pay app's amount due, and prints as a PDF with a jurat for the notary. The list of parties and what each was paid is saved with the job, so next month's statement starts from this month's on any computer. Each statement you print is kept with its pay application, so last month's prints again exactly as it was sent, and next month's is checked against it for a party dropped or paid to date going down. Which statement a draw needs, and whether it is complete, is yours to check",
      "GC wants it notarized? Turn on the notary block for that job and the summary page carries a jurat with blanks and a seal box under your signature",
      "Attach the backup to each pay app: stored-material invoices, certified payroll, insurance certificates, photos, the signed copy the GC returns",
      "Certificates of insurance, licenses and your other compliance papers, with their expiry warnings on the pay app, are under Insurance certificates and Licenses and compliance documents, below",
      "One PDF to send the GC: the application, an index of every attached file and the page it starts on, then the PDF and photo backup, every page numbered (files a PDF can't hold, like spreadsheets, are listed to send separately); change orders get the same packet with their pricing backup",
    ],
  },
  {
    id: "retainage",
    title: "Retainage, held and released",
    status: "built",
    body: "Retainage terms come from your contract, not from us. You set the rate per job, separately for work and for stored materials, and every pay app applies it.",
    bullets: [
      "Release a share of what is held (say 50% at substantial completion, or 100% on the final billing) or the dollar amount the GC approved, across all lines, the finished lines or the ones you pick; it is split by what each line holds and totals to the cent",
      "Retainage held to date, per job and across all jobs, and since when",
      "Jobs whose work is complete with retainage still held, flagged so you bill it",
    ],
  },
  {
    id: "change-orders",
    title: "Change orders",
    status: "built",
    body: "Approved change orders add to or deduct from existing lines, or create new ones, and flow into the next pay app, counted in the period they were approved so the summary page matches the GC's records.",
    bullets: [
      "The change-order log per job, with approval dates",
      "Type what the change adds to your cost next to its price: when the GC approves it, the line's job-cost budget moves by that amount (by labor, material and the rest when it came from a revised takeoff), so new scope is not reported as an overrun",
    ],
    shot: SHOT_CHANGE_ORDER,
  },
  {
    id: "rfis",
    title: "RFIs and the extra work they lead to",
    status: "built",
    body: "Log each request for information you send the GC on a job: the question, the sheet or spec section it is about, your proposed solution, the date sent and the date you need an answer by. Each one prints as a PDF to attach, with a blank box for the response, and the answer is recorded with who gave it and when.",
    bullets: [
      "Numbered per job, with open, overdue and answered at a glance, how many days each has waited and how long answers take on that job",
      "Mark whether an answer changes the price or the contract time; an answered RFI that does, with no change order linked, is flagged so the extra work gets priced and billed",
      "An email draft to the GC's project manager to send an RFI, or to chase one past its response date; you send it from your own mail",
      "The whole log as a CSV, every plan",
    ],
  },
  {
    id: "cash",
    shot: SHOT_CASH,
    title: "What you're owed, across every job",
    status: "built",
    body: "One report of every application sent: billed, paid, still owed and retainage held, sorted by money owed, as a page and a CSV.",
    bullets: [
      "Record each check or transfer against an application, including partial payments; it turns paid when the payments reach the certified amount",
      "Due dates from each subcontract's pay terms (net days, days after the period end, or pay-when-paid with its outer limit): what is past due, and what to expect in the next 30 days",
      "Aged 0-30, 31-60, 61-90 and 90+ days, with the most overdue application named so you know who to call",
      "Interest on late payment: set the rate from your subcontract's late-payment clause, or fill it from a prompt payment statute PayApps has read (Texas, Illinois, North Carolina, Virginia), and see what has accrued on each past-due application, net of partial payments; the second follow-up email to the GC states it. An application paid after its due date is listed with the interest it earned up to the payment, and a draft email asks the GC to add it to the next check; mark each one billed or waived and the list clears",
      "Each GC's billing cutoff (\"by the 25th\"): a reminder the week before when nothing has gone out yet, and a note when a draft missed it, so an application doesn't slip to next month's draw",
    ],
  },
  {
    id: "lien-waivers",
    shot: SHOT_LIEN_WAIVERS,
    title: "Lien waivers per pay app",
    status: "built",
    body: "Track the waiver each payment needs (conditional or unconditional, progress or final), prefilled from the job and the amount, and marked sent on the day it went out. Crew plan and up.",
    bullets: [
      "Prints the state's statutory form where we have checked the text against the statute: Arizona, California, Florida, Georgia, Michigan, Mississippi, Nevada, Texas, Utah and Wyoming, plus Missouri's residential final waiver and Massachusetts' partial waiver and subordination of lien (its pay-app lines filled from the application); a general form in states with no statutory form",
      "Once a payment arrives, a reminder for the unconditional waiver you now owe, for the amount actually paid",
      "Lien deadlines, preliminary notices and public-job bond claims are under Lien deadlines and notices, below (the deadlines on every plan)",
      "We don't tell you which waiver to sign or what it means for your rights: that is a question for your attorney",
    ],
  },
  {
    id: "lien-deadlines",
    title: "Lien deadlines and notices",
    status: "built",
    body: "Every job shows the last day to protect your right to be paid: the mechanics lien deadline on a private job, the Miller Act bond dates on a federal one, and the state's payment bond claim steps on a state or local one, each dated from the job's state and your last day on site, with the statute cited. The deadlines are on every plan; the notices printed from the job and their logs are Crew and up.",
    bullets: [
      "The last day to record a mechanics lien in thirty-two states and the District of Columbia (Alabama, Alaska, Arizona, California, Colorado, Delaware, Florida, Georgia, Idaho, Kansas, Kentucky, Maine, Maryland, Michigan, Minnesota, Montana, Nebraska, Nevada, New York, North Carolina, North Dakota, Ohio, Oregon, Pennsylvania, Rhode Island, South Carolina, South Dakota, Texas, Utah, Virginia, Washington and Wyoming, and the District of Columbia), from the property's state and your last day on site, with the statute cited",
      "A warning on the cash page and in the weekly email 45 days ahead on any job that still owes you money, so a deadline is not found the week it passes",
      "Every deadline in the calendar you already use: a private link you subscribe to from Google Calendar, Outlook or Apple Calendar puts each job's lien or bond claim date there with a two-week reminder, beside the payment due dates by your pay terms, insurance and license expiry dates, RFIs and submittals due back, and punch list and close-out items due. It updates by itself, and making a new link stops the old one",
      "Act-by dates step back past weekends and observed federal holidays, when the recorder or clerk is closed, and the job page says which holiday moved the date; state-only holidays are not counted, so check your county's",
      "Federal jobs: the Miller Act dates in place of a lien date (the 90-day notice to the prime and the one-year limit on the suit, 40 U.S.C. § 3133(b)); in Crew and up the 90-day notice drafted from the job (the unpaid amount with retainage, the sub you worked for, your last day) as a PDF, a log of each notice sent with its delivery date, and the mailing and return receipts kept with each notice. A notice delivered in time moves the job on to the suit date",
      "State and local public jobs: the state's payment bond claim steps (the notices and the suit limit; in Kentucky, its lien on public funds) dated from your last day and the public body's acceptance in forty-three states and the District of Columbia, with the next step on the cash page and in the weekly email 45 days ahead, and your retainage checked against the state's cap on public work in thirty-three states, with the statute linked",
      "Preliminary notices printed from the job page where the statute sets the wording or the form, prefilled from the job: Arizona's preliminary twenty day notice, California's preliminary notice (private works), Florida's Notice to Owner, Michigan's and Ohio's notices of furnishing, Texas' notices of claim and Wyoming's notice of right to lien",
      "California: record each preliminary notice you give, see the 20-day deadline from the day you first furnished work, get a reminder until the owner and GC have one, print the § 8118 proof of notice declaration, and keep the mailing receipt and return receipt with each notice",
      "Florida: the § 713.06 Notice to Owner word for word, with the 45-day last day to serve it and the 40-day last day to mail it so service counts on mailing (§ 713.18), from the day you first furnished work; record each notice and copy served (owner, contractor, the notice of commencement's designee) with how and when it went, see when each counts as served, keep its mail log, tracking record or returned envelope with it, and get a reminder on the cash page and in the weekly email until the owner has one; then the § 713.08 claim of lien word for word, drafted from the job (the total value and the amount unpaid from your sent pay apps, the first and last days you furnished, and the Notice to Owner and copies you recorded), with the 90-day last day to record it; once the clerk records it, save the day and the book and page, and the cash page reminds you to serve it on the owner within 15 days (§ 713.08(4)(c)) until you save the day served, then names the day the lien's year ends and, if the owner serves a notice of contest, the 60-day last day to sue (§ 713.22); and, for a contractor with the owner, the § 713.06(3)(d) contractor's final payment affidavit word for word, with the final payment from your sent pay apps and a line for each vendor on the job's subcontracts and purchase orders to put the amount still due on (or None)",
      "Texas: the § 53.056 notice of claim for unpaid labor or materials and the § 53.057 notice of claim for unpaid retainage, word for word, with the 15th-of-the-month date for each unpaid month (rolled past weekends and Texas legal holidays), the retainage notice's 30 days and the lien affidavit dates; the months read from the job's unpaid pay apps, a log of each notice sent with its receipts, and a reminder on the cash page and in the weekly email before each month's date",
      "Not yet: counting the 20 or 21 days on the job and a log of notices served for Arizona, Michigan and Ohio (they print, but you track the date yourself), and lien deadlines in the states not listed",
      "We work out dates from what the statute says and the dates you enter; we don't tell you whether you have lien or bond rights on a job or how to file. That is a question for your attorney",
    ],
  },
  {
    id: "insurance",
    title: "Insurance certificates",
    status: "built",
    body: "Keep the certificates of insurance your GCs ask for, typed from each certificate with its policy dates and limits. PayApps warns you before one lapses, tells you which GCs to send the renewal to, and checks each job's subcontract insurance requirements against what is on file. Every plan.",
    bullets: [
      "Keep your certificates of insurance (general liability, auto, workers' comp, umbrella and others) with their policy dates: a note on the projects page 30 days before one expires, and a warning on any draft pay app dated on or after an expiry, or within 30 days before it, so a lapsed certificate doesn't hold up the payment. Tick which jobs' GCs hold each certificate: the renewal then lists every GC to send it to, drafts the email to each one from the certificate's details (you attach the PDF and send it from your own mail), and each pay app says whether its GC has the certificate on file. Type what each job's subcontract requires (coverages, minimum limits, additional insured, waiver of subrogation, primary and non-contributory, whether an umbrella may count), or read it from the subcontract's insurance exhibit PDF in your browser, each value shown with the sentence it came from for you to check, and each requirement shows as met or as a gap in words, on the job and on its draft pay app. It checks what you typed from the certificate, not the policy itself",
      "Each certificate keeps its files: the certificate PDF your agent sends (usually an ACORD 25), the additional insured and waiver of subrogation endorsements and the policy pages, up to 10 a certificate, taken with a phone camera if need be; a draft pay app lists them, each one click from its backup packet",
      "A job's insurance requirement shows as met (by which certificate, and whether the umbrella made up the limit) or as a gap with each reason in words: no certificate, expired, not yet started, a limit below the requirement with both figures, a limit not typed (never assumed met), or an endorsement not shown",
      "Reading the subcontract's insurance exhibit happens in your browser and nothing is uploaded: a PDF (a scan through in-browser OCR), a text file or pasted text; limits set by contract size are picked by the job's original contract sum, and nothing is saved until you check it and press Save",
      "The weekly email lists every certificate expired or expiring within 30 days, soonest first, with the GCs that hold it",
      "It reads what you typed from the certificate, not the policy, and it does not tell you whether your coverage meets a contract or the law: that is a question for your insurance agent or attorney",
    ],
  },
  {
    id: "compliance-documents",
    title: "Licenses and compliance documents",
    status: "built",
    body: "Keep the papers a GC asks for besides insurance in one place: contractor's licenses, business license, W-9, bonding letter, safety program, EMR letter, OSHA 300A summary and DBE/MBE/WBE certifications, with their files and expiry dates. PayApps warns you before one lapses and puts them in a pay app's backup in one click. Every plan.",
    bullets: [
      "Contractor's licenses by state with class, number and issuing board, plus business license, W-9, the surety's bonding letter (capacity as you typed it), safety program, EMR letter, OSHA 300A summary, DBE/MBE/WBE certification and anything else a GC asks for",
      "An expiry date is optional (a W-9 has none and is never warned about); with one, a note on the projects page 30 days before it lapses and a warning on any draft pay app dated on or after it, or within 30 days before it",
      "Each document keeps up to 10 files (the license card or board printout, the bonding letter PDF, the EMR letter), and a draft pay app offers them as backup, an expired or expiring one marked",
      "A W-9 never keeps its number as a typed field, since that number is your EIN or SSN; its signed file is kept only if you tick that you choose to",
      '"For a prequalification form" lists every active document as text to paste into a GC\'s subcontractor prequalification form, licenses first, an expired one marked EXPIRED',
      "It reads what you typed and does not check a license with the state board or tell you which licenses a job needs: ask the board or your attorney",
      "The OSHA 300 injury log, the 300A summary and the 301 incident reports are their own section: see OSHA recordkeeping below",
    ],
  },
  {
    id: "osha-log",
    title: "OSHA recordkeeping",
    status: "built",
    body: "Keep the OSHA 300 injury and illness log for every job on one company log, print the 300A summary to sign and post, write each case's 301 incident report, and download the 300A as the file OSHA's Injury Tracking Application takes. Whether a case is recordable stays your call, and PayApps files nothing with OSHA. Every plan, editors only.",
    bullets: [
      "The OSHA 300 log: every job's injury and illness cases on one company log, privacy concern cases shown as \"Privacy case\", day counts capped at 180, the year's 300A totals, the dates to post (February 1 to April 30) and, at 20 or more employees in construction, to file by March 2, each rule quoted from 29 CFR part 1904. For that filing, the 300A as the CSV OSHA's Injury Tracking Application takes by file upload, checked against OSHA's data dictionary before you download it, with your EIN typed for the file and never saved. Whether a case is recordable is your call; PayApps files nothing with OSHA. Editors only",
      "The OSHA 301 incident report for each case: all eighteen numbered fields of OSHA's Form 301 under their own numbers, the name, case number and date taken from the log, the facility asked only when treatment was away from the worksite and the date of death only for a death, a warning when a name, phone number or Social Security number is typed where OSHA asks for none (fields 14 to 17), and a PDF in two copies: the whole report for the employee, and the case section only for an authorized employee representative (29 CFR 1904.35)",
      "The 300A summary as a one-page PDF to sign and post: the log's totals under the 300's column letters, your establishment, industry, NAICS code, average employees and hours worked, and the executive's certification with a line to sign, marked as a draft while anything it needs is missing",
      "Who has to keep the log (more than ten employees last year) and who files electronically (the 300A at 20 to 249 employees in construction, or 250 or more), shown from the year's facts you type, construction codes only",
      "It keeps what you type and prints it in OSHA's layout; it does not decide whether a case is recordable or file anything with OSHA. Ask your safety consultant, insurer or OSHA's own guidance for that call",
    ],
  },
  {
    id: "quickbooks",
    shot: [SHOT_QUICKBOOKS, SHOT_QUICKBOOKS_SENT],
    title: "QuickBooks Online",
    status: "built",
    body: "Send each pay app to QuickBooks Online as an invoice to the GC, with retainage on its own line to a retainage receivable account, so receivables match what you billed. Crew plan and up.",
    bullets: [
      "Payments you record are applied to that invoice in QuickBooks, after checking its open balance matches",
      "A backcharge or short pay you close out goes over as a credit memo on that invoice, so the aging in QuickBooks matches yours",
      "Your own items, per job or per line, and on QuickBooks Plus or Advanced the job's class and location, so the profit and loss runs by job type or division",
      "Sent once: a retry finds the invoice instead of making a second one",
      "Only connected when an admin asks for it, and you can disconnect it at any time",
    ],
  },
  {
    id: "team",
    title: "Your office, with roles",
    status: "built",
    body: "Invite your office manager, project managers or bookkeeper by email as admin, editor or viewer.",
    bullets: [
      "Viewers can read and download; editors prepare pay apps; admins manage billing and people",
    ],
  },
  {
    id: "job-cost",
    title: "Job cost and WIP, from the same numbers",
    status: "built",
    body: "Give each schedule-of-values line a cost budget from your bid, then enter or paste costs as they come in (payroll, supplier invoices, rentals, lower-tier subs), or import the bills, checks and card charges your bookkeeper already tagged to the job in QuickBooks Online. Job cost sits next to what you have billed, so you see an under-billed line before the month closes.",
    bullets: [
      "Budget, cost to date and what is left on every line, with cost percent next to billed percent",
      "Each line's budget split into labor, material, equipment, subcontract and other, against the costs entered in each, so labor running over shows even when the line total looks fine",
      "An approved change order moves the budgets of the lines it changes by the cost it states, so a $9,200 extra is not read as a $9,200 overrun; a line with no budget yet is left for you to set",
      "When a line's budget no longer holds, the project manager types a cost to complete and the estimate, percent complete and projected profit follow it",
      "Purchase orders and lower-tier subcontracts per job: put each invoice against one, see what is still open, and the estimate never drops below cost plus open commitments",
      "A subcontract whose sub's general liability or workers' compensation certificate is missing, expired or expiring says so on the job, and the cost form says it again before you enter that sub's invoice (as does each of that sub's bills when you import costs from QuickBooks), so a payment to an uninsured sub is a choice, not an accident",
      'One list of your subs and suppliers across every job: a company saved two ways ("ABC Supply" and "abc supply, inc.") is flagged and merged into one spelling in a click, on your jobs and on the lines of your open bids, so its spend, lower-tier waivers and insurance check count as one company; no amount or date changes. Typing a new PO, subcontract or cost, the vendor box suggests those names and offers your spelling of a typed one, as do the lower-tier waiver list and the sub certificate form',
      "A year-end 1099 list: each sub's subcontract costs for the year across every job and spelling, the subs at or over that year's 1099-NEC threshold ($600 through 2025, $2,000 from 2026) marked, and a CSV for your accountant or filing service; a worksheet from the costs you entered, not the filing",
      "Bills and purchase orders imported from QuickBooks come in under the name you keep for that vendor, matched by QuickBooks' vendor id, so a merge or rename here holds even after the bookkeeper renames the vendor in QuickBooks",
      "A WIP schedule across your jobs: percent complete by cost, earned revenue, over and under billing, projected gross profit",
      "CSV for your accountant and a PDF of the WIP schedule for your surety or bank; it is a working schedule, not a financial statement",
      "Crew plan and up",
    ],
  },
  {
    id: "certified-payroll",
    title: "Certified payroll for Davis-Bacon jobs",
    status: "built",
    body: "On a Federal or federally assisted job you owe the GC a certified payroll every week. Type the week's crew once, with each worker's hours by day, rates, fringe credit and deductions, and download it in the columns of the Department of Labor's optional Form WH-347 (Rev. January 2025) with the statement of compliance in the form's own words, ready to sign.",
    bullets: [
      "Hours, fringe credit (6B), cash in lieu (6C), deduction totals and net pay worked out for you; a worker in two classifications gets a row for each under one entry number",
      "Checks before you print: a full Social Security number (DOL says never), more than 24 hours in a day, deductions over gross, more than 40 straight-time hours, an overtime rate under time and a half, a rate under the wage determination's rate you typed",
      "Apprenticeship programs and fringe benefit plans on page 2, with an addendum page when they run over",
      "Fill the week's hours from a time report (QuickBooks time activities, a time-card export from Gusto, ADP or Paychex): each day's straight time and overtime on its day, workers matched by name, read in your browser",
      "California public works: the same week as the DIR eCPR XML file (schema 2.0, which DIR requires from 13 January 2027) for the Public Works portal, with doubletime, the craft, the apprentice period, fringe by DIR category and deductions split into federal and state tax, SDI, dues and the rest; checked against DIR's rules before you download it. Full SSNs are typed for that file only and never leave your browser",
      "New York public work: the same week as the NYSDOL Certified Payroll portal's bulk-upload XML (required for Article 8 public work since 1 January 2026), with each row's classification picked from NYSDOL's list and supplements by NYSDOL type",
      "Washington public works: the same week as the XML file for L&I's PWIA upload, with L&I's trade code and county per row, apprentice registration and step, fringe in L&I's benefit fields and double time apart; full SSNs are typed for that file only and never leave your browser",
      "New Jersey public works: NJDOL's own MW-562 filled in with the same week, ready to drop into the NJ Wage Hub's upload, with the demographics columns, federal and state tax apart and fringe by benefit type in section 4(c); filled in your browser",
      "Next week starts from this week's crew; workers' names and ID numbers stay in your browser and the download, never on our servers",
      "Every plan. Not a Department of Labor product and not legal advice: you check the figures and sign",
    ],
  },
  {
    id: "submittals",
    title: "A submittal log that warns before a lead time bites",
    status: "built",
    body: "Shop drawings, product data and samples have to come back approved before you can release material. Log each one per job with its spec section, the day it went, the day the GC owes it back and what they stamped on it, and add the date the material is needed on site with its lead time: the log works back the last day to send it and flags the ones that are already late.",
    bullets: [
      "Numbered per job, with the spec section, the type and the GC's own number",
      "Start the log from the GC's register (spreadsheet, CSV or PDF) or from your spec sections, including a federal spec's SD lists: read in your browser into rows, each shown with where it came from, for you to check and add",
      "Sent, required back and returned dates; approved, approved as noted, revise and resubmit, rejected or received for record",
      "Resubmit adds the next revision and keeps the first one's dates on the log",
      "Flags: overdue back from the GC, late to send, and delivery at risk from the needed-on-site date, lead time and review days you type",
      "A transmittal cover sheet PDF per submittal: to and from, what is enclosed, the action requested, the return-by date and the needed-on-site date, the revision it replaces, and a box for the reviewer's stamp",
      "Read the stamp: the action and date filled in from the stamped copy the reviewer returns (a Bluebeam or Acrobat stamp, or one printed on the page), for you to check and save",
      "The log as CSV for the GC's meeting or your PM",
      "Every plan",
    ],
  },
  {
    id: "punch-list",
    title: "A punch list that ends in a back-check, not a phone call",
    status: "built",
    body: "At the end of a job the GC walks it and sends a list. Paste it in (one item per line, with the room or area split off), mark each item fixed as the crew finishes it, and send the GC one email asking for a back-check of everything that is ready. When every item that is yours is accepted, the list says so: that is usually what stands between you and your retainage.",
    bullets: [
      "Numbered per job, with the location, who listed it (GC, architect, owner, inspector or your own walk), the date listed and a due date",
      "Open, overdue, fixed and awaiting back-check, accepted; or not ours, with the reason (another trade's work, built as drawn), kept out of the count",
      'A pasted list read line by line: numbering dropped and the location taken from the text before " - " or ": "',
      "One back-check email to the GC's project manager listing every fixed item, with how many are still open",
      "Before and after photos on each item, taken with the phone's camera on site, plus the GC's marked-up sheet, so a disputed item comes down to the pictures",
      "The list as a PDF to bring to the walk (all items, or only what is left), with a column for the GC's initials, and as CSV",
      "Every plan",
    ],
  },
  {
    id: "closeout",
    title: "Close-out documents, and what still holds your retainage",
    status: "built",
    body: "Retainage waits on close-out: the punch list accepted and the warranty, O&M manuals, as-builts and the rest delivered. Start from the standard list (consent of surety added on a bonded job), edit it to what your subcontract asks for, and mark each document sent and then accepted. The job page reads the checklist with the punch list and the retainage on your latest pay application and lists what still stands in the way; once nothing does, it drafts the email asking the GC to release it.",
    bullets: [
      "Warranty, O&M manuals, as-builts, attic stock, final inspection and final waiver in one click, with no duplicates; any other document typed in, with where the requirement comes from",
      "To send, overdue, sent and awaiting the GC, accepted; or not required, with the reason, kept out of the count",
      "The retainage held on the latest pay application sent, and whether that application bills the whole contract",
      "What still stands between the job and its retainage, in words: work left to bill, punch items not accepted, documents not sent",
      "A release-request email to the GC's project manager listing each document with the dates you entered; it states what was delivered, not that the subcontract's terms are met",
      "The documents themselves kept with each item (the warranty letter, the O&M manuals, the as-built set, photos of attic stock delivered), and the GC's receipt when it comes back",
      "One close-out binder PDF: a transmittal listing every document with its dates, an index, then each required document's files in checklist order",
      "Every plan",
    ],
  },
  {
    id: "daily-reports",
    title: "Daily reports from the job site",
    status: "built",
    body: "When a GC disputes a change order, a delay or a pay application, the question is what happened on site that day. Write one report per job and day: the weather, who was on site and their hours, the work done, delays and the hours they cost, equipment, deliveries, visitors and inspections, safety and notes.",
    bullets: [
      "Crew lines by company and trade, with workers and hours each; man-hours totalled per day and for the job",
      "Start tomorrow's report from today's crew and equipment, so a foreman types only what changed",
      "Photos from the phone's camera, delivery tickets and inspection reports kept with the day's report, and the report with its photos as one PDF for the GC",
      "Every report written, changed or deleted, and every photo added or removed, is in the job history with who did it and when",
      "Weekdays since the first report with no report are listed, so a missing day is caught while people still remember it; your company's holidays are left out, so Thanksgiving is not a gap",
      "Each report as a PDF, or a week's or a month's reports in one PDF to send the GC or attach to the pay application",
      "The whole log as CSV",
      "Every plan. A daily report is a record, not a notice of delay: your subcontract says how notice must be given",
    ],
  },
  {
    id: "timesheets",
    title: "Crew timesheets that land on job cost",
    status: "built",
    body: "Your foreman knows who worked where; job cost usually finds out after payroll, weeks later. Enter each worker's hours by day on a job and a schedule-of-values line, and post the week: the labor goes on each job's costs, so an over-running line shows while it can still be fixed.",
    bullets: [
      "Your crew list with each worker's trade and hourly rate; a worker with past hours is made inactive, not deleted",
      "One week per screen, a row per job and line, hours by day; your company's workweek (Monday or any other day) is kept fixed once hours are entered",
      "Overtime past 40 hours in the workweek at time and a half, on the hours worked after the 40th, so the job worked on Saturday carries it",
      "Post to job costs: one labor cost per job and line, wages plus the burden percent you type (none is assumed); a week posted twice adds nothing",
      "A payroll CSV (straight time, overtime, rate and gross per worker) for your payroll service",
      "On a prevailing-wage job, one button on the certified payroll page fills the WH-347 week from these hours: straight time, overtime and each worker's trade, with any hours on other jobs named for the gross",
      "Hours on every plan; posting them to job costs comes with job costing (Crew and up). Federal overtime only: state daily overtime, double time and prevailing wages are for your payroll service",
    ],
  },
  {
    id: "job-schedule",
    title: "Your schedule on each job, and the lookahead for the GC's meeting",
    status: "built",
    body: "List the activities you plan on a job (rough-in level 2, set fixtures, pull wire to the panel) with the crew doing each, its start and finish, how far along it is and the activity it waits for. Bring the three-week lookahead to the GC's coordination meeting as a PDF, and see every crew across every job for the Monday crew meeting.",
    bullets: [
      "Each activity's status for today: not started, in progress, done, late start or past its finish, from the dates you typed",
      "An activity that starts before the one it waits for finishes is flagged, with the earliest day it can start",
      "When the GC's schedule slips, move an activity and everything waiting on it by workdays in one step; finished work stays where it happened",
      "Your company's holidays left out of every workday count, move and lookahead: type the days you take off, or start from the federal list and delete the ones your crews work",
      "A crew lookahead across every active job, grouped by the crew typed on each activity, listing the days a crew has work on two jobs",
      "The lookahead as a PDF (three or six weeks) and the whole schedule as CSV",
      "Delays by activity: a daily report names the activity its lost hours held up, and the delay log (days, hours, the delay as written) prints as a PDF and attaches to a time-extension change order as backup",
      "Every plan. Your schedule here does not change the contract or the GC's schedule, and the delay log is not a notice of delay",
    ],
  },
  {
    id: "estimates",
    title: "Estimates and proposals that become the job",
    status: "built",
    body: "Price the bid from cost lines (labor, material, equipment, subcontract, other) rolled up into bid items, with markup set per category and sales tax on material. Send the GC a proposal PDF, and when you win, the bid starts the job: its bid items become the schedule of values you bill against.",
    bullets: [
      "Bring in the bid sheet you already keep: an .xlsx or CSV, a supplier's quote, a takeoff material list, or rows pasted from Excel or Google Sheets. It is read in your browser and never uploaded",
      "Columns are found by their headers, a unit cost per category (material, labor, equipment, sub) gives one line each, and totals and unreadable rows are left out with the reason. A Supplier or Vendor column, or the one name typed for a supplier's quote, goes on the material, equipment and sub lines, so the won bid's purchase orders and subcontracts need no retyping. A name already on your jobs is matched however it was typed (\"abc supply, inc.\" is your ABC Supply), so one company gets one order, and one click puts your spelling on every line of the bid that names that company",
      "Nothing is guessed: a line with no price comes in at $0 and is marked to be priced, and a unit cost worked out from a total is marked for you to check",
      "Plans revised? Compare the re-run takeoff with the bid: what was added, taken off or changed quantity, priced at the bid's own unit costs, tax and markup, with each bid item's labor scaled to its material if you choose. An open bid takes the revised lines; a won one becomes a pending change order on the job's matching lines",
      "Keep the takeoff plan on the estimate and edit it there when the change comes in: lengthen a wall, add, move or resize a window or door, add or remove a wall. The takeoff re-runs in your browser, and the change order's description lists what changed on the house",
      "A company price list: material prices, labor and equipment rates and sub quotes typed once, or read from a supplier's price sheet, and picked into any estimate. Save an estimate's lines to the list, and bring an older bid up to the list's prices before you send it",
      "Add and deduct alternates, numbered on the proposal with a box for the GC to tick; when you win, the accepted ones decide the job's schedule of values",
      "The proposal shows prices only, with includes, excludes, the date it lapses and an acceptance block; your costs and markup stay yours",
      "Won bids carry each item's cost to the job's budget on plans with job costing, split by labor, material (with its tax), equipment and subcontract as you bid it",
      "Every plan",
    ],
  },
  {
    id: "tm-tickets",
    title: "T&M tickets signed on site, billed as a change order",
    status: "built",
    body: "Extra work the GC's superintendent asks for gets paid when there is a ticket written up that day, signed on site, priced and sent as a change order before the subcontract's deadline. Write the ticket on a phone: the work, the location, who directed it, and the labor, material and equipment that went in. Hand the phone over to sign, then price it in the office and bill one ticket or a month of them on a single change order.",
    bullets: [
      "Labor by trade with workers and hours, material with quantities and units, equipment hours; rates can wait until the office prices it",
      "The GC's representative signs on the screen (or on paper); once signed, the work and the quantities are locked, and rates and markups can still be set",
      "Super already left the site? Email them a link: they read the work and quantities (no prices) on their phone and sign with a finger. The link works once, for 14 days, and stops working if the quantities change; you get an email when it is signed, they get their own copy of what they signed with the ticket as a PDF, and you are reminded two days before an unsigned link expires",
      "Labor, material and equipment markups, each on its own subtotal, carried to the next ticket; rates already used on the job fill in on request",
      "A rate sheet per job from the subcontract's T&M terms (labor by trade, equipment, material, markups), drafted from the job's tickets in one click; a ticket priced off the sheet says so before it goes to the GC; a company default sheet covers every job whose subcontract sets no rates of its own",
      "Signed tickets not on a change order yet are listed in the weekly money-to-chase email, job by job, with the oldest work date",
      "Signed, priced tickets become one pending change order on an existing or new schedule-of-values line, and count in pay apps once the GC approves it",
      "The job's headline figure: signed work not yet on a change order, with the oldest ticket's date",
      "A priced PDF with the signature, a field copy to sign by hand, every ticket on a change order as one backup PDF, and the log as CSV",
      "Every plan. A signed ticket is a record of the work, not an approved change order: your subcontract says how extra work is authorized and billed",
    ],
  },
  {
    id: "lower-tier-waivers",
    title: "Lower-tier waivers from your suppliers and sub-subs",
    status: "built",
    body: "Many GCs hold a payment until your own suppliers and sub-subcontractors have signed lien waivers for the work in your application. Each pay app keeps the list of who owes you one, what for and through when, and whether you have asked and when it came in, so the application goes out with every waiver the GC asked for.",
    bullets: [
      "Who to ask comes from the job's purchase orders and subcontracts (ticked when they have invoiced something) and from last month's list",
      "Each waiver is owed, asked (with the days waiting) or received, with the amount and a note",
      "A short request to copy or open as an email: the job, the GC, the waiver kind, the through date and the amount",
      "The pay app says how many are in and names who is still out",
      "Attach the signed copy on its row: marked received, and named for the supplier in the backup packet",
      "Every waiver still out, across all your open jobs, on the projects page and in the weekly email, longest wait first",
      "Crew plan and up, with lien waivers. Which waivers a contract or state requires is yours to check; nothing is sent for you",
    ],
  },
  {
    id: "gc-portals",
    title: "Your GC's portal, filled from the pay app",
    status: "built",
    body: "Each GC has its own portal, cut-off date and format, and the numbers get typed in again once per GC. The pay app you already built fills the files and figures the common portals take, so the portal matches the G702/G703 you send.",
    bullets: [
      "Procore: the subcontractor SOV template filled from your lines, and each month's invoice amounts by line or totalled under the GC's own SOV positions",
      "Oracle Textura: the This Period or To Date billing upload template, downloaded from Textura and given back filled",
      "GCPay: the schedule of values as the Excel file its Upload button takes, lump-sum or unit-price",
      "Trimble Pay: the Flashtract template from its Bulk upload, given back with your lines in columns A to C and its header rows untouched, checked against the contract value",
      'Each job\'s billing cutoff ("by the 25th"), with a reminder the week before when nothing has gone out',
      "Built from each portal's published help, not yet tried on a live project. Submitting into the portal stays your step: we prepare the numbers and files",
    ],
  },
  {
    id: "roadmap",
    title: "Also next",
    status: "next",
    body: "In the order subcontractors ask for them:",
    bullets: [
      "A saved checklist per GC: the attachments and format each GC wants, so every pay app for that GC starts with them",
      "More portals (Siteline and others) when subcontractors bill through them",
    ],
  },
];

function features(ctx: SiteContext): BuiltPage {
  const page = PAGES.features;
  const l = launchOf(ctx);
  const main = html`
<section class="page-head">
  <div class="wrap">
    <p class="eyebrow">${l.open ? "Features" : "Features · in development"}</p>
    <h1>What ${PRODUCT_NAME} does</h1>
    <p class="lede">Items marked <strong>${STATUS_LABEL.built}</strong> work in the app today${l.open ? "" : " and are being tested before it opens to the public"}. Items marked <strong>${STATUS_LABEL.next}</strong> are planned, not built; ${l.open ? "the subcontractors using it" : "subcontractors who join early access"} set their order.</p>
    <nav class="toc" aria-label="On this page"><ul>${FEATURES.map((f) => html`<li><a href="#${f.id}">${f.title}</a></li>`)}</ul></nav>
  </div>
</section>
<div class="wrap section">
  ${FEATURES.map(
    (f) => html`<section class="feature" id="${f.id}">
    <p class="eyebrow">${STATUS_LABEL[f.status]}</p>
    <h2>${f.title}</h2>
    <p>${f.body}</p>
    <ul>${f.bullets.map((b) => html`<li>${b}</li>`)}</ul>
    ${featureShots(ctx, f)}
    ${moduleLink(ctx, f.id)}
  </section>`,
  )}
  <section class="feature">
    <h2>What it won't do</h2>
    <ul>
      <li>Give legal advice, interpret your contract or tell you which lien waiver to sign.</li>
      <li>Produce AIA Contract Documents. If your GC requires the AIA's own forms, you still use those.</li>
      <li>Promise faster payment. It can help you send a complete, correct pay app on time; when you get paid is up to your GC and owner.</li>
    </ul>
  </section>
  ${notAiaNote}
  <p class="cta-row">${primaryCta(ctx, "features")}</p>
</div>`;
  return { page, main, jsonLd: [webPage(ctx, page), breadcrumbs(ctx, page)] };
}

// ---------- module pages ----------

/** "More on lien waivers" under a feature that has its own page. */
function moduleLink(ctx: SiteContext, featureId: string): Html | "" {
  const m = MODULE_PAGES.find((x) => x.featureId === featureId);
  return m
    ? html`<p><a href="${href(ctx, m.page.path)}">More on ${m.page.label.toLowerCase()}</a></p>`
    : "";
}

export function moduleFaq(ctx: SiteContext, m: ModulePage): readonly Faq[] {
  const l = launchOf(ctx);
  return [
    { q: `Which ${PRODUCT_NAME} plans include it?`, a: `${m.plan} ${plansSentence(l)}` },
    {
      q: `Is ${PRODUCT_NAME} new?`,
      a: l.open
        ? `Yes. It opened in November 2026 and has no customers, reviews or published results yet. Everything on this page works in the app today; check every figure before you send it.`
        : `Yes. It is in development: everything on this page is built and being tested before the app opens to the public.`,
    },
  ];
}

/** A built module's own page: the features entry, which plans have it, the free guides on the topic. */
export function modulePage(ctx: SiteContext, m: ModulePage): BuiltPage {
  const f = FEATURES.find((x) => x.id === m.featureId);
  if (f?.status !== "built")
    throw new Error(`module page ${m.page.path}: no built feature ${m.featureId}`);
  const l = launchOf(ctx);
  const faq = moduleFaq(ctx, m);
  const others = MODULE_PAGES.filter((x) => x !== m);
  const main = html`
<section class="page-head">
  <div class="wrap">
    <p class="eyebrow">${l.open ? STATUS_LABEL.built : `${STATUS_LABEL.built} · in development`}</p>
    <h1>${m.h1}</h1>
    <p class="lede">${m.intro}</p>
    <p class="cta-row">${primaryCta(ctx, `module/${m.featureId}`)}</p>
  </div>
</section>
<div class="wrap section">
  <section class="feature">
    <h2>What it does</h2>
    <p>${f.body}</p>
    <ul>${f.bullets.map((b) => html`<li>${b}</li>`)}</ul>
    ${featureShots(ctx, f)}
  </section>
  <section class="feature">
    <h2>Plans</h2>
    <p>${m.plan} See <a href="${href(ctx, PAGES.pricing.path)}">pricing</a>; every module works on the same jobs, so nothing is entered twice.</p>
  </section>
  <section class="feature">
    <h2>Free guides on this</h2>
    <ul>${m.guides.map((g) => html`<li><a href="${`${GUIDES_ORIGIN}${g.path}`}">${g.label}</a></li>`)}</ul>
  </section>
  <section class="feature">
    <h2>Common questions</h2>
    ${faqList(faq)}
  </section>
  <section class="feature">
    <h2>The rest of ${PRODUCT_NAME}</h2>
    <ul>${others.map((x) => html`<li><a href="${href(ctx, x.page.path)}">${x.page.label}</a></li>`)}</ul>
    <p><a href="${href(ctx, PAGES.features.path)}">Every feature, built and next</a></p>
  </section>
  ${notAiaNote}
  <p class="cta-row">${primaryCta(ctx, `module/${m.featureId}`)}</p>
</div>`;
  return {
    page: m.page,
    main,
    jsonLd: [webPage(ctx, m.page), moduleBreadcrumbs(ctx, m.page), faqPage(faq)],
  };
}

function moduleBreadcrumbs(ctx: SiteContext, page: PublicPage): Record<string, unknown> {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [PAGES.home, PAGES.features, page].map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: p.label,
      item: absoluteUrl(ctx.siteUrl, p.path),
    })),
  };
}

// ---------- pricing ----------

export function pricingFaq(ctx: SiteContext): readonly Faq[] {
  const l = launchOf(ctx);
  return [
    l.paidOn
      ? {
          q: "Do I need a card to start?",
          a: "No. The Free plan needs no card and has no time limit. You add a card only when you choose a paid plan, through our payment provider's checkout.",
        }
      : l.open
        ? {
            q: "Can I buy a paid plan today?",
            a: "Not yet. The Free plan is open now with no card and no time limit. These are the prices the app is set up to charge when paid plans go on sale; if they change before then we will say so here first, and you choose whether to subscribe.",
          }
        : {
            q: "Is anything charged during early access?",
            a: "No. Early access is free and needs no card. These are the prices the app is set up to charge; if they change before billing starts we will say so here first, and you choose whether to subscribe.",
          },
    {
      q: "What is an active job?",
      a: "A job you haven't closed. When a job is finished, close it and its slot frees up; its pay apps, waivers and files stay in your account to read and download on every plan.",
    },
    {
      q: "What happens if I downgrade or stop paying?",
      a: "Nothing is hidden or deleted. You can still read, export and download everything on every job. Starting new pay apps or jobs past the Free limits needs a paid plan again.",
    },
    {
      q: "Can I get all my data out?",
      a: "Yes, on every plan and after you cancel. A company admin downloads every record in one ZIP from the Billing page: a spreadsheet per table (jobs, schedules of values, change orders, pay apps, payments, waivers, notices, logs, costs), the same data as JSON, and the attached files if you choose. Each pay app also downloads as PDF, CSV and Excel.",
    },
    {
      q: "Why price by jobs and not by contract value?",
      a: "Our costs grow with the number of jobs we help you set up and bill, not with their dollar value, and a flat monthly price is easier to plan for than a percentage of what you bill.",
    },
    {
      q: "Is there an annual price?",
      a: "Yes: each paid plan is also offered yearly at 10% off twelve months.",
    },
    {
      q: "How were these prices set?",
      a: "Cost-plus: each paid plan is priced at 1.8 to 2 times what it costs us to serve a customer who uses all of it. Most of that cost is support time, helping set up schedules of values and answering why a total doesn't match the GC's; the rest is hosting, file storage and payment fees.",
    },
  ];
}

function pricing(ctx: SiteContext): BuiltPage {
  const page = PAGES.pricing;
  const l = launchOf(ctx);
  const faq = pricingFaq(ctx);
  const lede = l.paidOn
    ? "Start free on one job, no card. Paid plans add jobs, users, lien waivers and QuickBooks Online."
    : l.open
      ? "Start free on one job, no card. Paid plans add jobs, users, lien waivers and QuickBooks Online; they are not on sale yet."
      : "Start free on one job. Paid plans add jobs, users, lien waivers and QuickBooks Online. Nothing is charged during early access.";
  const main = html`
<section class="page-head">
  <div class="wrap">
    <p class="eyebrow">${l.open ? "Pricing" : "Pricing · in development"}</p>
    <h1>Simple monthly plans, sized by active jobs</h1>
    <p class="lede">${lede}</p>
  </div>
</section>
<div class="wrap section">
  <div class="plans">
    ${PLANS.map(
      (p) => html`<article class="plan" aria-labelledby="plan-${p.key}">
      <h2 id="plan-${p.key}">${p.name}</h2>
      <p class="price"><span class="amount">${formatUsd(p.priceCents)}</span> <span class="per">/ month</span></p>
      ${p.annualPriceCents ? html`<p class="plan-annual">or ${formatUsd(p.annualPriceCents)} a year</p>` : null}
      <p class="plan-limits">${limitText(p.activeJobs, "active job")} · ${limitText(p.seats, "user")}</p>
      <p class="plan-summary">${p.summary}</p>
      <ul>${p.features.map((f) => html`<li>${f}</li>`)}</ul>
    </article>`,
    )}
  </div>
  <p class="note">Prices in US dollars, before any sales tax. No setup fee; cancel any time, and a full refund within 30 days of your first paid payment (<a href="${href(ctx, PAGES.refunds.path)}">Refund Policy</a>). The <a href="${href(ctx, PAGES.features.path)}">features page</a> marks what is built and what comes next.</p>
  <h2>Questions about pricing</h2>
  ${faqList(faq)}
  <p class="cta-row">${primaryCta(ctx, "pricing")}</p>
</div>`;
  return {
    page,
    main,
    jsonLd: [webPage(ctx, page), breadcrumbs(ctx, page), faqPage(faq)],
  };
}

// ---------- early access ----------

/** Consent text shown next to the checkbox; its version is stored with every sign-up. */
export const CONSENT_VERSION = "2026-11-24";
export const CONSENT_TEXT = `Email me about ${PRODUCT_NAME} early access. I can remove my sign-up at any time with the link in every email.`;

export const ROLE_OPTIONS = [
  ["owner", "Owner of a subcontracting business"],
  ["office", "Office manager / bookkeeper"],
  ["pm", "Project manager"],
  ["gc", "General contractor"],
  ["other", "Something else"],
] as const;

export const JOB_OPTIONS = [
  ["1-5", "1 to 5"],
  ["6-15", "6 to 15"],
  ["16-40", "16 to 40"],
  ["40+", "More than 40"],
] as const;

export const TOOL_OPTIONS = [
  ["spreadsheet", "Spreadsheets"],
  ["accounting", "My accounting software"],
  ["portal-only", "Straight into each GC's portal"],
  ["construction-software", "Construction billing software"],
  ["other", "Something else"],
] as const;

const select = (name: string, label: string, options: readonly (readonly [string, string])[]) =>
  html`<div class="field">
  <label for="${name}">${label} <span class="optional">(optional)</span></label>
  <select id="${name}" name="${name}">
    <option value="">Choose one</option>
    ${options.map(([v, l]) => html`<option value="${v}">${l}</option>`)}
  </select>
</div>`;

function earlyAccess(ctx: SiteContext): BuiltPage {
  const page = PAGES.earlyAccess;
  const l = launchOf(ctx);
  const main = html`
<section class="page-head">
  <div class="wrap narrow">
    <p class="eyebrow">Early access</p>
    <h1>Help us build the pay-app tool you'd actually use</h1>
    <p class="lede">${
      l.open
        ? `${PRODUCT_NAME} is open now, free on one job: you can start without this list. Leave your email here if you would rather hear about what comes next first, and tell us how you bill today.`
        : `${PRODUCT_NAME} is in development. Leave your email and, if you like, a little about how you bill today. We'll confirm your address once, then write when there's something to try. No card, no charge.`
    }</p>
    ${l.open ? html`<p class="cta-row">${primaryCta(ctx, "early-access")}</p>` : null}
  </div>
</section>
<div class="wrap narrow section">
  <form class="form" method="post" action="${href(ctx, "/api/early-access")}">
    <div class="field">
      <label for="email">Work email</label>
      <input id="email" name="email" type="email" autocomplete="email" required maxlength="254">
    </div>
    <div class="field">
      <label for="company">Company <span class="optional">(optional)</span></label>
      <input id="company" name="company" type="text" autocomplete="organization" maxlength="120">
    </div>
    ${select("role", "Your role", ROLE_OPTIONS)}
    ${select("jobs", "Jobs you bill in a typical month", JOB_OPTIONS)}
    ${select("tool", "How you prepare pay apps today", TOOL_OPTIONS)}
    <div class="field">
      <label for="message">What's the worst part of billing day? <span class="optional">(optional)</span></label>
      <textarea id="message" name="message" rows="4" maxlength="1000"></textarea>
    </div>
    <div class="hp" aria-hidden="true">
      <label for="website">Leave this empty</label>
      <input id="website" name="website" type="text" tabindex="-1" autocomplete="off">
    </div>
    <input type="hidden" name="consentVersion" value="${CONSENT_VERSION}">
    <div class="field check">
      <input id="consent" name="consent" type="checkbox" value="yes" required>
      <label for="consent">${CONSENT_TEXT}</label>
    </div>
    <button class="btn" type="submit">Join early access</button>
    <p class="fine">We store what you enter here and nothing else (no cookies; visits are counted without identifying you). See the <a href="${href(ctx, PAGES.privacy.path)}">privacy notice</a>.</p>
  </form>
</div>`;
  return { page, main, jsonLd: [webPage(ctx, page), breadcrumbs(ctx, page)] };
}

// ---------- privacy ----------

function privacy(ctx: SiteContext): BuiltPage {
  if (!hasEarlyAccess(ctx)) return privacyNoList(ctx);
  const page = PAGES.privacy;
  const main = html`
<section class="page-head">
  <div class="wrap narrow">
    <p class="eyebrow">Privacy</p>
    <h1>Privacy notice for early access</h1>
    <p class="lede">Last updated ${CONTENT_UPDATED}. This covers this website and the early-access list only.</p>
  </div>
</section>
<div class="wrap narrow section prose">
  <h2>What we store</h2>
  <p>When you join early access we store the email address you give, the optional answers on the form (company, role, number of jobs, how you bill today, your message), which version of the consent text you agreed to, and when you signed up and confirmed. We do not store your IP address. The site sets no cookies and runs no advertising scripts; visits are counted by Cloudflare Web Analytics, which keeps no identifier for you.</p>
  <h2>Why</h2>
  <p>To email you about ${PRODUCT_NAME} early access and to decide what to build first. We do not sell or share the list, and we do not add you to any other mailing list.</p>
  <h2>Confirmation</h2>
  <p>We send one email with a confirmation link. Until you use it you are not on the list, and an unconfirmed sign-up is deleted after 30 days, or once its newest confirmation link has expired if that is later.</p>
  <h2>Removing your sign-up</h2>
  <p>Every email we send has a link that deletes your sign-up and your answers straight away.</p>
  <h2>Who can see it</h2>
  <p>Only the people who run ${PRODUCT_NAME} can see the list: your email address, the page you signed up from, whether you confirmed, and the date. Each time they view it, that view is logged.</p>
  <h2>Where it's kept</h2>
  <p>The site and the list run on Cloudflare (Workers, D1 database, Email Service), in the United States.</p>
</div>`;
  return { page, main, jsonLd: [webPage(ctx, page), breadcrumbs(ctx, page)] };
}

/**
 * The privacy notice of the static catalogue copy (no early-access list): the pages have no form or
 * cookie; the data is what the host sees serving them and the zone's cookieless Web Analytics beacon. The account's own data is
 * the app's Privacy Policy (apps/payapps/docs/legal/privacy.md, served at <APP_URL>/legal/privacy).
 */
function privacyNoList(ctx: SiteContext): BuiltPage {
  const page = PRIVACY_NO_LIST;
  const appUrl = launchOf(ctx).appUrl;
  const main = html`
<section class="page-head">
  <div class="wrap narrow">
    <p class="eyebrow">Privacy</p>
    <h1>Privacy notice for this website</h1>
    <p class="lede">Last updated ${CONTENT_UPDATED}. This covers these marketing pages only.</p>
  </div>
</section>
<div class="wrap narrow section prose">
  <h2>What this website stores</h2>
  <p>Nothing that identifies you. These pages have no forms, set no cookies and run no advertising scripts.</p>
  <h2>Visit counts</h2>
  <p>Like the rest of marisstella.app, these pages load Cloudflare Web Analytics, which counts page views, the page you came from and how fast pages load. It sets no cookies and keeps no identifier for you, so the counts are aggregate. Blocking scripts from <code>static.cloudflareinsights.com</code> stops it and the pages still work. The site's <a href="../privacy/">privacy policy</a> has the details.</p>
  <h2>What the host sees</h2>
  <p>The pages are served by Cloudflare as part of the marisstella.app site. Like any web host, Cloudflare handles the request your browser sends (including its IP address) to deliver the page and protect the site, under Cloudflare's own privacy policy.</p>
  <h2>Your ${PRODUCT_NAME} account</h2>
  <p>Signing up happens in the app${appUrl ? html`, at <a href="${`${appUrl}/`}">${new URL(appUrl).host}</a>` : ""}. What the app stores about your account and your jobs, and how to delete it, is in its <a href="${appUrl ? `${appUrl}/legal/privacy` : href(ctx, "/")}">Privacy Policy</a>.</p>
</div>`;
  return { page, main, jsonLd: [webPage(ctx, page), breadcrumbs(ctx, page)] };
}

// ---------- status pages (noindex) ----------

function statusPage(
  ctx: SiteContext,
  key: "checkEmail" | "confirmed" | "removed" | "notFound",
): BuiltPage {
  const page = PAGES[key];
  const bodies: Record<typeof key, Html> = {
    checkEmail: html`<h1>Check your email</h1>
<p class="lede">If the address you gave can receive mail, a confirmation link is on its way. Use it within 7 days to join the list. Nothing arrived? Check spam, or <a href="${href(ctx, PAGES.earlyAccess.path)}">try again</a> in ten minutes.</p>`,
    confirmed: html`<h1>You're on the early-access list</h1>
<p class="lede">Thank you. We'll write when there is something to try. Every email has a link to remove your sign-up.</p>
<p><a class="btn" href="${href(ctx, PAGES.features.path)}">See what we're building</a></p>`,
    removed: html`<h1>Your sign-up has been deleted</h1>
<p class="lede">Your email address and answers are gone. You will not hear from us again unless you sign up again.</p>`,
    notFound: html`<h1>Page not found</h1>
<p class="lede">There's nothing at this address. <a href="${href(ctx, "/")}">Go to the home page</a>.</p>`,
  };
  return {
    page,
    main: html`<section class="page-head"><div class="wrap narrow">${bodies[key]}</div></section>`,
    jsonLd: [],
  };
}

export function buildPage(ctx: SiteContext, key: PageKey): BuiltPage {
  switch (key) {
    case "home":
      return home(ctx);
    case "features":
      return features(ctx);
    case "pricing":
      return pricing(ctx);
    case "earlyAccess":
      return earlyAccess(ctx);
    case "privacy":
      return privacy(ctx);
    case "terms":
    case "refunds":
    case "acceptableUse":
      return { page: PAGES[key], ...legalPage(ctx, key) };
    default:
      return statusPage(ctx, key);
  }
}
