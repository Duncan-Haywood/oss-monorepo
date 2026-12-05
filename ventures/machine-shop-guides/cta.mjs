// The call to action at the foot of every machine-shop-guides page, switched in one place when a
// product opens (the pattern of ventures/pay-app-guides/cta.mjs).
//
// Each page keeps its own sentence about the two products (what each does for that page's job).
// What is shared, and written here so 21 pages cannot drift apart or keep saying "neither is
// released yet" after sign-ups open:
//   - the heading of the CTA card;
//   - the status: which product is open, what its free plan covers, and the sign-up link.
//
// Before launch (JOBSHOP_APP_URL null) the status is the sentence every page carried by hand before
// this file existed. Job Shop Quote (bet #2) opened on its free Early access plan with
// jobshop-quote-deploy run 46018975911 (2026-11-27, https://jobshop-quote.marisstella.app, health
// `{"ok":true,"email":true}`), so JOBSHOP_APP_URL is set. Each page links to
// `<app>/sign-up?from=machine-shop-guides/<page>`: `/sign-up` opens "Create your account"
// (apps/jobshop-quote/src/client/router.tsx) and `from` names the page that sent the visitor, for a
// later sign-up source report (the app ignores it today).
//
// CMMC Workspace (bet #4) opened on its free Level 1 plan with cmmc-deploy run 46022366507
// (2026-11-27, https://cmmc.marisstella.app, health `{"ok":true,"email":true,"files":"d1"}`), so
// CMMC_APP_URL is set. Its link is `<app>/signup?from=machine-shop-guides/<page>`: `/signup` opens
// "Create account" (apps/cmmc/src/client/lib/auth-mode.ts, as the cmmc-site links do). Its free plan is the one in
// apps/cmmc/src/shared/plans.ts (`free`); Level 2, with the SPRS score and POA&M, is paid and not on
// sale, and the status says so (cta.test.mjs reads that file).
//
// Copy rules (ventures/jobshop-quote/apps/jobshop-site/README.md): no customer counts, ratings or
// outcomes; only what the Free plan does today (apps/jobshop-quote/src/shared/plans.ts, `free`);
// paid plans are not on sale until checkout is on (PAID_PLANS_ON); AI reading of RFQs ("Extract with
// AI") stays off until the owner sets its key (apps/jobshop-quote/docs/LAUNCH-REVIEW.md, section 1),
// so the status says so. page.test.mjs fails if a page's block is not what this file writes.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isMoved } from "./moved.mjs";

/** Job Shop Quote's origin (jobshop-quote-deploy run 46018975911). null shows the pre-launch text. */
export const JOBSHOP_APP_URL = "https://jobshop-quote.marisstella.app";
/** True once Paddle checkout is live in Job Shop Quote (apps/jobshop-quote/docs/BILLING.md). */
export const PAID_PLANS_ON = false;
/** True once "Extract with AI" has its key in production. */
export const AI_EXTRACTION_ON = false;
/** CMMC Workspace's origin (cmmc-deploy run 46022366507). null shows "not released yet". */
export const CMMC_APP_URL = "https://cmmc.marisstella.app";

const INDUSTRY = "https://marisstella.app/industries/manufacturing/";

/** Job Shop Quote's module pages on the catalogue (apps/jobshop-site, served under /jobshop). */
const MODULE_BASE = "https://marisstella.app/jobshop";

/**
 * The module of Job Shop Quote that does each free page's job, so a visitor who used the free
 * version is pointed at the hosted one, not only at the sign-up. Label and description are copied
 * from apps/jobshop-site/src/site/module-data.ts (cta.test.mjs fails if they drift), which says only
 * what the hosted app does today and is on every plan. Pages with no close match (the RFQ review
 * checklist, quoted vs actual, the CMMC and ISO pages, the index) get no module line.
 */
export const PAGE_MODULES = {
  "first-article-inspection.html": {
    path: "/first-article-inspection-software",
    label: "First article inspection (AS9102 Form 3)",
    description: "Draft the AS9102 Form 3 characteristic list from the drawing PDF, balloon a copy of the drawing to match, and judge each result against its limits.",
  },
  "certificate-of-conformance-template.html": {
    path: "/certificate-of-conformance-software",
    label: "Packing slips and certificates of conformance",
    description: "Print a packing slip and a certificate of conformance for a machine shop order: part, revision, quantity shipped, material, outside processing and heat/lot.",
  },
  "drawing-review.html": {
    path: "/drawing-tolerance-check",
    label: "Drawing tolerance check",
    description: "Flag the tight tolerances in an RFQ before it is priced: the band, the zone in inches and mm, ISO 2768 and ISO 286 fits read, and what to check.",
  },
  "machine-hour-rate.html": {
    path: "/machine-shop-rate-spreadsheet",
    label: "Rate card from your spreadsheet",
    description: "Import your machine rates, materials, finishing, cut speeds and feeds from Excel or CSV, preview every change, and download the card as one workbook.",
  },
  "stock-size-from-step-file.html": {
    path: "/step-file-quoting",
    label: "Quoting from STEP files",
    description: "Upload a STEP file: the size of the solid sets the blank, and its holes pre-fill drilling, tapping and peck time at your own feeds and seconds per hole.",
  },
  "bar-stock-weight-calculator.html": {
    path: "/material-price-tracking",
    label: "Material price tracking",
    description: "Date every material price, keep its history, import a supplier's price sheet, price bar stock by the foot, and see which open quotes a price change affects.",
  },
};
for (const page of ["job-shop-quote-calculator.html", "machining-quote-template.html", "how-to-price-a-machined-part.html", "machine-shop-quoting-software.html"]) {
  PAGE_MODULES[page] = {
    path: "/cnc-quoting-software",
    label: "CNC quoting software",
    description: "Price machined parts from your own rate card: setup and cycle per operation, material, outside processing, minimums and quantity breaks, as a quote PDF.",
  };
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The sentence naming the module that does this page's job, or "" when none matches. */
export function moduleLine(page) {
  const m = PAGE_MODULES[page];
  if (!m) return "";
  return ` This page's job in the app: <a href="${MODULE_BASE}${m.path}">${esc(m.label)}</a>. ${esc(m.description)}`;
}

const START = "<!-- cta-status: generated by cta.mjs, do not edit by hand -->";
const END = "<!-- /cta-status -->";

// What the pages said by hand before this file.
const LEGACY_HEADING = "In development — early access";
const LEGACY_STATUS = "Neither is released yet.";
const LEGACY_READ = ` Read what is planned and how to get early access on the <a href="${INDUSTRY}">manufacturing page</a>.`;

export function signupUrl(appUrl, page) {
  const name = page.replace(/\.html$/, "");
  const from = name === "index" ? "machine-shop-guides" : `machine-shop-guides/${name}`;
  return `${appUrl.replace(/\/+$/, "")}/sign-up?from=${encodeURIComponent(from)}`;
}

/** CMMC Workspace's sign-up link: `/signup` opens "Create account". */
export function cmmcSignupUrl(cmmcUrl, page) {
  const name = page.replace(/\.html$/, "");
  const from = name === "index" ? "machine-shop-guides" : `machine-shop-guides/${name}`;
  return `${cmmcUrl.replace(/\/+$/, "")}/signup?from=${encodeURIComponent(from)}`;
}

export function heading(appUrl = JOBSHOP_APP_URL, cmmcUrl = CMMC_APP_URL) {
  if (!appUrl) return LEGACY_HEADING;
  return cmmcUrl ? "Both products are open, free to start" : "Quoting is open now; the CMMC workspace is coming";
}

export function status(page, opts = {}) {
  const { appUrl = JOBSHOP_APP_URL, paidOn = PAID_PLANS_ON, aiOn = AI_EXTRACTION_ON, cmmcUrl = CMMC_APP_URL } = opts;
  if (!appUrl) return `${LEGACY_STATUS}${LEGACY_READ}`;
  const link = signupUrl(appUrl, page).replace(/&/g, "&amp;");
  // The free plan's numbers are apps/jobshop-quote/src/shared/plans.ts (`free`); cta.test.mjs reads
  // that file so they cannot drift.
  const plan = paidOn
    ? "free for 40 RFQs a month and 3 users, then $199 or $399 a month"
    : "free early access for 40 RFQs a month and 3 users, no card; paid plans are not on sale yet";
  const ai = aiOn
    ? ""
    : " Reading an RFQ with AI is not switched on yet: you enter the part and the app prices it from your rate card, measures STEP, DXF, STL and IGES files, and writes the quote PDF.";
  const cmmc = cmmcUrl
    ? ` The CMMC Level 1/2 and ISO 9001 workspace, <strong>CMMC Workspace</strong>, is open too: free on Level 1 (the 15 FAR 52.204-21 safeguards, their evidence and the SSP, for 1 user, no card); Level 2, with the SPRS score and the POA&amp;M, is a paid plan that is not on sale yet. <a href="${cmmcSignupUrl(cmmcUrl, page).replace(/&/g, "&amp;")}">Start free in CMMC Workspace</a>. Both are on the <a href="${INDUSTRY}">manufacturing page</a>.`
    : ` The CMMC workspace is not released yet; read what is planned on the <a href="${INDUSTRY}">manufacturing page</a>.`;
  return `The RFQ-to-quote assistant, <strong>Job Shop Quote</strong>, is <strong>open now</strong>: ${plan}.${ai} <a href="${link}">Start free in Job Shop Quote</a>.${moduleLine(page)}${cmmc}`;
}

const SECTION = /(<section class="card cta" id="early-access">)([\s\S]*?)(<\/section>)/;
const H2 = /<h2>[^<]*<\/h2>/;

export function apply(html, page, opts = {}) {
  const m = SECTION.exec(html);
  if (!m) throw new Error(`${page}: no <section class="card cta" id="early-access">`);
  let body = m[2];
  if (!H2.test(body)) throw new Error(`${page}: CTA has no <h2>`);
  body = body.replace(H2, `<h2>${heading(opts.appUrl === undefined ? JOBSHOP_APP_URL : opts.appUrl, opts.cmmcUrl === undefined ? CMMC_APP_URL : opts.cmmcUrl)}</h2>`);
  const block = `${START}${status(page, opts)}${END}`;
  const at = body.indexOf(START);
  if (at >= 0) {
    body = body.slice(0, at) + block + body.slice(body.indexOf(END) + END.length);
  } else if (body.includes(LEGACY_STATUS)) {
    // Most pages end "Neither is released yet. Read what is planned ..."; one (the scoping
    // worksheet) has a sentence between the two. The block links the manufacturing page itself.
    body = body.replace(LEGACY_READ, "").replace(LEGACY_STATUS, block);
  } else {
    throw new Error(`${page}: CTA has neither the cta-status block nor the old status sentence`);
  }
  return html.slice(0, m.index) + m[1] + body + m[3] + html.slice(m.index + m[0].length);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = new URL("./", import.meta.url);
  let changed = 0;
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".html") && !isMoved(f))) {
    const file = new URL(name, dir);
    const html = readFileSync(file, "utf8");
    const out = apply(html, name);
    if (out !== html) {
      writeFileSync(file, out);
      changed++;
    }
  }
  console.log(`cta.mjs: ${changed} page(s) updated`);
}
