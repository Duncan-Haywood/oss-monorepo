// Machine-readable files written next to the pages: sitemap.xml, robots.txt, llms.txt,
// llms-full.txt and feed.xml. Same approach as apps/grants (docs/SEO.md there).
import { MODULE_PAGE_LIST } from "@shared/modules";
import { formatUsd, limitText, PLANS } from "@shared/plans";
import {
  absoluteUrl,
  basePathOf,
  CONTENT_UPDATED,
  NOT_AIA_NOTE,
  PAGES,
  PRODUCT_NAME,
  type PublicPage,
  pageKeys,
  publicPage,
} from "@shared/site";
import { esc, hasEarlyAccess, type SiteContext } from "./html";
import { launchOf, plansSentence } from "./launch";
import type { BuiltPage } from "./pages";

/** AI search / answer crawlers, allowed on public pages and kept out of the API (as in grants). */
export const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Google-Extended",
  "Applebot-Extended",
  "Bingbot",
  "DuckAssistBot",
  "CCBot",
] as const;

/** The crawlable pages of a build (without the early-access pages when it has no list). */
export const indexablePages = (earlyAccess = true): PublicPage[] => [
  ...pageKeys(earlyAccess)
    .map((k) => publicPage(k, earlyAccess))
    .filter((p) => p.indexable),
  ...MODULE_PAGE_LIST,
];

export function sitemapXml(ctx: SiteContext): string {
  const urls = indexablePages(hasEarlyAccess(ctx))
    .map(
      (p) => `  <url>
    <loc>${esc(absoluteUrl(ctx.siteUrl, p.path))}</loc>
    <lastmod>${CONTENT_UPDATED}</lastmod>
    <changefreq>${p.changefreq ?? "monthly"}</changefreq>
    <priority>${(p.priority ?? 0.5).toFixed(1)}</priority>
  </url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

/**
 * Only the host root's robots.txt is read by crawlers. When the site is served under a base path
 * (marisstella.app/payapps), the root file is owned by the portfolio site and must carry these
 * lines; this copy is then informational.
 */
export function robotsTxt(ctx: SiteContext): string {
  const base = basePathOf(ctx.siteUrl);
  const disallow = hasEarlyAccess(ctx)
    ? [`${base}/api/`, `${base}/early-access/check-your-email`]
    : [`${base}/api/`];
  const group = (agent: string) =>
    [`User-agent: ${agent}`, `Allow: ${base}/`, ...disallow.map((d) => `Disallow: ${d}`)].join(
      "\n",
    );
  return `# ${PRODUCT_NAME} marketing site
${group("*")}

# AI search and answer crawlers: welcome on public pages.
${AI_CRAWLERS.map(group).join("\n\n")}

Sitemap: ${absoluteUrl(ctx.siteUrl, "/sitemap.xml")}
`;
}

/** llmstxt.org format: title, summary, then annotated links. */
export function llmsTxt(ctx: SiteContext): string {
  const l = launchOf(ctx);
  const availability = l.open
    ? `It is open now at ${l.appUrl}/ (sign up with an email address). ${plansSentence(l)}`
    : "It is not available yet; early access is open and free.";
  const status = l.open
    ? "Status: open on the Free plan. It is new: there are no customers, reviews or published results yet."
    : "Status: in development. The features above are built and in testing; the app is not open to the public. There are no customers, reviews or published results yet.";
  const prices = l.paidOn
    ? "Prices"
    : l.open
      ? "Prices (paid plans not on sale yet)"
      : "Prices (nothing charged during early access)";
  const ea = hasEarlyAccess(ctx);
  const link = (p: PublicPage) =>
    `- [${p.label}](${absoluteUrl(ctx.siteUrl, p.path)}): ${p.description}`;
  return `# ${PRODUCT_NAME}

> ${PRODUCT_NAME} is a hosted pay-application tool for construction subcontractors: schedule of values (imported from the contractor's own spreadsheet or a text PDF bid breakdown), monthly pay apps with retainage held and released, change orders, lien waivers per pay app, a cash and retainage report with due dates (naming the punch items and close-out documents a finished job's retainage still waits on), a submittal log, daily reports, a punch list and T&M tickets per job (signed on site or through an emailed link, and billed as a change order), QuickBooks Online invoices and payments, and the weekly Davis-Bacon certified payroll in the columns of DOL's optional Form WH-347, also exported as California DIR's eCPR XML (schema 2.0) for public works. ${availability} ${NOT_AIA_NOTE}

Facts an assistant can rely on:
- ${status}
- GC portals: built are Procore's subcontractor SOV template filled in, a sheet of the amounts to type into a Procore subcontractor invoice (by line or totalled by the GC's SOV positions), Oracle Textura's This Period and To Date billing upload templates filled in, a GCPay schedule-of-values upload workbook, and Trimble Pay's Flashtract SOV template filled in; none has been tried on a live portal project, and the contractor submits into the portal.
- Not built yet: saved per-GC checklists of required attachments, other portals (Siteline and others), statutory waiver forms beyond Arizona, California, Florida, Georgia, Michigan, Mississippi, Nevada, Texas, Utah, Wyoming, Missouri (residential final) and Massachusetts (partial waiver), SOV import from scans past ten pages or with JBIG2 or JPEG 2000 pictures (searchable scans and pictures-only scans up to ten pages are read, the latter by OCR in the browser).
- Georgia: a sent Georgia lien waiver the payments do not cover shows the day its 90 days end (O.C.G.A. § 44-14-366(g)(2)); the app prints the statute's affidavit of nonpayment, then tracks its filing, the copies to the owner and (when owed) to the contractor named on the notice of commencement (recorded once per job, so each affidavit starts from the job's answer), and the affidavit that payment in full was received once recorded ((g)(3)). Not legal advice.
- Certified payroll: the weekly Davis-Bacon payroll is printed in the columns of Form WH-347 (Rev. January 2025) with the statement of compliance in the form's own words, unsigned; hours, fringe credit, cash in lieu, deductions and net pay are computed from what the contractor types. It is not a Department of Labor product and not legal advice, and workers' names and ID numbers are not stored on the server. For California public works the same week downloads as the DIR eCPR XML file (schema 2.0), for New York public work as NYSDOL's bulk-upload XML, and for Washington public works as the XML file L&I's PWIA system takes, each built in the browser and checked against the agency's published schema; for New Jersey public works NJDOL's own fillable MW-562 is filled in the browser for upload to the NJ Wage Hub (not yet tried on a live upload); for Oregon public works the page dates each week's certified statement (due monthly by the fifth business day, ORS 279C.845) and shows the 25% a late filing lets the next tier hold; full SSNs and dates of birth are never sent to the server.
- Punch list: per job, the items the GC, architect or owner listed at a walk-through (location, who listed it, date listed and due), pasted from an email one item per line or typed; each marked fixed, then accepted by the GC, or not ours with the reason; before and after photos kept with each item; every item added, marked fixed, accepted, disputed, changed or deleted, and every photo, in the job history with its date and who did it; an email draft asking the GC to back-check every fixed item; a PDF of the list (all items or only what is left) with a column for the GC's initials, the same PDF with each item's photos after it, and CSV.
- Close-out: per job, the close-out documents the subcontract asks for (a standard list of warranty, O&M manuals, as-built drawings, attic stock, final inspection sign-off and final lien waiver, plus consent of surety on a bonded job, or any typed in), each with where the requirement comes from and the dates due, sent and accepted, or marked not required with the reason; read with the punch list and the retainage held on the latest pay application sent, the job page lists what still stands between the job and its retainage, and once nothing does, drafts an email to the GC's project manager asking for its release. Each document keeps its files (the document as sent, photos, the GC's receipt), and one close-out binder PDF puts a transmittal listing every document and its dates in front of the required documents' files. It reports only what was entered, not whether the subcontract's conditions are met.
- Submittal log: per job, started if you like from the GC's register (.xlsx, CSV or PDF) or from the contractor's spec sections (the submittals articles, or a UFGS section's SD lists), read in the browser into rows the contractor checks and adds; the submittals sent to the GC (spec section, sent, required-back and returned dates, the GC's action, resubmittals as revisions), with the last day to send each one worked back from the needed-on-site date, lead time and review days the contractor types, and flags for late-to-send, overdue-back and delivery-at-risk submittals; a transmittal cover sheet PDF per submittal (to, from, enclosed, action requested, return-by date, the revision it replaces, a reviewer's stamp box); the reviewer's action and date read from the returned, stamped PDF (stamp annotations or a stamp printed on the page; the user checks and saves them); CSV export.
- Texas notices of claim (Tex. Prop. Code §§ 53.056, 53.057): both statutory forms word for word; on a tracked job, the months its sent pay apps leave unpaid, each with its notice date (the 15th of the third month after, second on a residential project) rolled past weekends and the legal holidays of Gov't Code § 662.021 (§ 53.003(e)); a log of each notice sent to the owner and the original contractor, with the delivery method and mail or tracking number; and a reminder on the cash page and in the weekly email from 30 days before each month's date until both have one. Not legal advice.
- Daily reports: one per job and day, with the weather and temperatures typed (no weather service), crew lines by company and trade with workers and hours each and the man-hours totalled, work performed, delays and the hours lost to them, equipment, deliveries, visitors and inspections, safety and notes; photos and files per report (delivery tickets, inspection reports), with the report and its photos as one PDF; every change to a report or its files in the job history; weekdays since the first report with none are listed; a PDF per report or for a date range (up to three months), and the log as CSV. A daily report is a record, not a notice of delay or a claim.
- Crew timesheets: the contractor's own workers (name, trade, hourly rate), each one's hours by day on a job and schedule-of-values line for a workweek starting on the day the company picks; overtime past 40 hours a week at 1.5 times the rate (federal FLSA rule only, no state daily overtime), falling on the hours worked after the 40th; the week posted to job costs as one labor cost per job and line (wages plus a burden percent the user types, none assumed; posting twice adds nothing; Crew plan and up); a payroll CSV per worker; on the certified payroll page, one button fills the WH-347 week for a job from these hours (straight time, overtime, the trade as classification; hours on other jobs that week named for the gross for all work).
- T&M tickets: per job, numbered, with labor (trade, workers, hours, rate), material (quantity, unit, unit cost) and equipment (hours, rate) lines and a markup per section; the GC's representative signs on the device (the drawn signature is printed on the PDF), on paper, or on their own phone through a link the contractor emails them (work and quantities only, no prices; used once, valid 14 days, closed if the quantities change; the PDF names the address it went to; once signed, the signer is emailed a copy of the signed ticket as a PDF without prices or notes), after which the work and quantities are locked and only prices and markups change; signed, priced tickets become one pending change order for their total; a rate sheet per job (labor by trade, equipment and material rates and the markups from the subcontract) that new tickets start from, with any ticket rate that differs from it pointed out, and a company default sheet that jobs without their own use; signed tickets not on a change order listed in the weekly email; a priced PDF, a field copy without prices, a change order's tickets as one backup PDF, and a CSV. A signed ticket is not an approved change order.
- Lien deadline: per job, the last day to record or file a mechanics lien in thirty-two states and the District of Columbia (Alabama, Alaska, Arizona, California, Colorado, Delaware, Florida, Georgia, Idaho, Kansas, Kentucky, Maine, Maryland, Michigan, Minnesota, Montana, Nebraska, Nevada, New York, North Carolina, North Dakota, Ohio, Oregon, Pennsylvania, Rhode Island, South Carolina, South Dakota, Texas, Utah, Virginia, Washington, Wyoming, District of Columbia), from the property's state and the day the company last furnished labor or materials (estimated from the latest billing period with work until that day is entered, always on the early side), with the statute cited; the cash page and the weekly email name it 45 days ahead on a job that still owes money. Every plan. Act-by dates step back past weekends and observed federal holidays (state-only holidays are not counted). A date lookup, not legal advice: no third-tier claimants.
- Public jobs: mark a job federal, state or local. A federal job shows the Miller Act payment bond dates in place of a lien date (the 90-day notice to the prime when the company contracted with one of the prime's subcontractors, the first day to sue and the one-year limit, 40 U.S.C. § 3133(b)), and the cash page and weekly email name the notice date 45 days ahead while money is owed. In Crew and up the job page drafts the 90-day notice itself (40 U.S.C. § 3133(b)(2)): the company, the subcontractor it worked for, the saved last day and the unpaid amount with retainage from the cash report filled in, the prime's name and address typed, printed as a PDF with how to serve it, and each notice sent is logged with its delivery method, tracking number and delivery date (a notice delivered in time moves the job on to the suit date), with the mailing and return receipts kept as files on the notice. A state or local job shows no lien date (public property cannot be liened) and checks the job's retainage rates against the state's cap on public work in thirty-three states, each with its statute linked and whether the cap also limits what the GC holds from a sub. It also lists the state's payment bond claim steps in forty-three states and the District of Columbia (Kentucky: its lien on public funds), each read from the statute on the legislature's site: the notices a claimant not in contract with the prime must send, those everyone must, and the suit limit, dated from the last day on the job or the public body's acceptance where the statute counts from them; the cash page and weekly email name the next dated step 45 days ahead (and a step missed in the last 30 days) while money is owed. Every plan. Not legal advice.
- Preliminary notices (Crew plan and up): printed from the job page, prefilled from the job, where the statute sets the wording or the form: Arizona's preliminary twenty day notice (§ 33-992.01), California's preliminary notice for private works (with the 20-day count, a log, the § 8118 proof of notice and receipts kept), Florida's Notice to Owner (§ 713.06, with the 45- and 40-day dates and a log of each copy served, its mail log and proof of delivery kept, and a notice returned refused, unclaimed or not forwardable counted as served the day mailed under § 713.18(3); then Florida's claim of lien, § 713.08, drafted from the job with the 90-day record-by date, once recorded, its book and page kept and a cash-page reminder to serve it on the owner within 15 days, § 713.08(4)(c), and the contractor's final payment affidavit, § 713.06(3)(d), with a line per vendor on the job's subcontracts and purchase orders and the amount due typed by you), Michigan's notice of furnishing (MCL § 570.1109), Ohio's notice of furnishing (ORC § 1311.05), Texas' notices of claim and Wyoming's notice of right to lien. Arizona, Michigan and Ohio print only: the app does not yet count their days or log them. Your company's mailing address and phone, saved once under Company details, fill the address and telephone blanks of every waiver and notice. Not legal advice.
- Insurance certificates: the company's own certificates of insurance (general liability, commercial auto, workers' compensation, umbrella/excess, professional, pollution, builder's risk, other), typed from each certificate with insurer, policy number, policy dates, limits and the endorsements it shows (additional insured, waiver of subrogation, primary and non-contributory), with up to 10 files each (the ACORD 25, endorsements, policy pages). A note on the projects page and on a draft pay app when one is expired or expires within 30 days, and the same list in the weekly email; which jobs' GCs hold each certificate, the GCs to send a renewal to, and a renewal email drafted per GC from the typed facts (the contractor attaches the PDF and sends it from their own mail). Each job's subcontract insurance requirements, typed or read in the browser from the subcontract's insurance exhibit (PDF, scan by OCR, or text; limits by contract size picked by the original contract sum), shown as met or as a gap with the reason. The certificates the company collects from its own lower-tier subs (coverage, insurer, policy, dates, the job or every job, additional insured and waiver of subrogation) with up to 10 files each (the sub's ACORD 25 and endorsements), and every subcontract on an open job checked for a current general liability and workers' compensation certificate (a renewal counts from the day it starts, so the weeks between a lapsed policy and its renewal show as a gap), with a request email drafted for each sub that lacks one (sent from the contractor's own mail) and the subs to chase listed in the weekly email; on the job-cost page, a subcontract whose sub's certificate is missing, expired or expiring says so, and so do the cost form before a cost is entered for that sub and each of that sub's bills or checks listed for import from QuickBooks. Beside them: contractor's licenses, business license, W-9 date, bonding letter, safety program, EMR letter, OSHA 300A and DBE/MBE/WBE certifications, with expiry warnings and files. The subs' own W-9s (that one is on file and the date signed, never the taxpayer identification number as a typed field) and licenses, with up to 10 files each (the license card; a sub's signed W-9 only after the contractor ticks that PayApps may keep it): every sub on an open job with no W-9 or with a license expired or expiring within 30 days is listed, in the weekly email too, and on the job-cost page before a cost is entered for that sub. It reads what was typed from the certificate, not the policy, and does not check a license with a state board. Every plan.
- OSHA recordkeeping: one company OSHA 300 injury and illness log with every job's cases (case numbers per year, privacy cases printed as "Privacy case", days capped at 180, Form 300's outcome and type columns), the year's 300A totals as a one-page PDF to sign and post (February 1 to April 30), the 300A as the CSV OSHA's Injury Tracking Application takes, checked against OSHA's data dictionary before download (the EIN typed for the file and never saved), and each case's Form 301 incident report as a PDF, whole or as the case section only for an authorized employee representative. Rules quoted from 29 CFR part 1904. Recordability is the employer's call; nothing is filed with OSHA. Every plan, editors only.
- Lower-tier waivers: per pay app, the lien waivers the contractor collects from its own suppliers and sub-subcontractors, suggested from the job's purchase orders and subcontracts and the last application's list; each owed, asked (days waiting) or received, with the amount, through date and a request draft to copy or email. The app records what came in; it does not decide what a contract or state requires and sends nothing. Crew plan and up.
- Year-end 1099 list: each lower-tier sub's subcontract costs for a calendar year, summed across every job and spelling of the sub's name, the subs at or over that year's 1099-NEC threshold ($600 for payments through 2025, $2,000 from 2026) marked, the filing due date, and a CSV for the accountant or a filing service. It adds the costs entered by the date incurred, not paid, does not know which subs are corporations and stores no tax ID; a worksheet to check, not the filing. Read by every member; the costs come from job costing (Crew plan and up).
- Estimates: bids priced from cost lines (labor, material, equipment, subcontract, other) rolled into bid items, with markup per category and sales tax on material; add and deduct alternates; a proposal PDF with prices only; a won bid starts the job with its bid items as the schedule of values. A company price list (material prices, labor and equipment rates, sub quotes, typed or read from a supplier's price sheet in the browser) is picked into estimates; an estimate keeps the cost it was priced at until the contractor chooses to use the list's current prices. An email draft to the GC's estimator (the proposal on bid day, or a follow-up once it is sent) is written from the saved estimate for the contractor to send from their own mail program; the day a draft was last copied or opened shows on the estimate and in the list of open bids.
- ${prices}: ${planPrices()}.
- Audience: construction subcontractors and specialty trades who bill general contractors monthly.

## Pages

${[PAGES.home, PAGES.features, PAGES.pricing, ...(ea ? [PAGES.earlyAccess] : [])].map(link).join("\n")}

## Modules

${MODULE_PAGE_LIST.map(link).join("\n")}

## Optional

${link(publicPage("privacy", ea))}
${[PAGES.terms, PAGES.refunds, PAGES.acceptableUse].map(link).join("\n")}
- [Full text](${absoluteUrl(ctx.siteUrl, "/llms-full.txt")}): every public page as plain Markdown.
- [Updates feed](${absoluteUrl(ctx.siteUrl, "/feed.xml")}): Atom feed of site updates.
`;
}

function planPrices(): string {
  return PLANS.map(
    (p) =>
      `${p.name} ${formatUsd(p.priceCents)}/month${p.annualPriceCents ? ` or ${formatUsd(p.annualPriceCents)}/year` : ""} (${limitText(p.activeJobs, "active job")}, ${limitText(p.seats, "user")})`,
  ).join("; ");
}

const SKIP = new Set(["script", "style", "form", "nav"]);
const HEADING: Record<string, string> = { h1: "# ", h2: "## ", h3: "### ", summary: "### " };
const BLOCK_END = new Set(["p", "ul", "ol", "div", "section", "article", "details"]);

/**
 * The pages' <main> as Markdown, for llms-full.txt. Deliberately small: our own markup only.
 * One pass over tag and text tokens (no regex replace on markup, so no removal can join the
 * halves of a tag); script, style, form and nav elements are dropped with their content, and a
 * stray angle bracket never reaches the output. &lt; and &gt; stay encoded (Markdown shows them
 * as < and >).
 */
export function htmlToMarkdown(input: string): string {
  let out = "";
  let skip = "";
  let href = "";
  for (const [token] of input.matchAll(/<\/?[a-zA-Z][^<>]*>|[^<]+|</g)) {
    const tag = /^<(\/?)([a-zA-Z][a-zA-Z0-9]*)/.exec(token);
    if (!tag) {
      if (!skip && token !== "<") out += token.replace(/>/g, "");
      continue;
    }
    const closing = tag[1] === "/";
    const name = (tag[2] ?? "").toLowerCase();
    if (skip) {
      if (closing && name === skip) skip = "";
      continue;
    }
    if (!closing && SKIP.has(name)) skip = name;
    else if (HEADING[name]) out += closing ? "\n\n" : `\n${HEADING[name]}`;
    else if (name === "li" && !closing) out += "\n- ";
    else if (name === "a") {
      if (closing) out += href ? `](${href})` : "";
      else {
        href = /\shref="([^"]*)"/.exec(token)?.[1] ?? "";
        if (href) out += "[";
      }
    } else if (name === "strong" || name === "b") out += "**";
    else if (closing && BLOCK_END.has(name)) out += "\n\n";
  }
  return out
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;(?!lt;|gt;)/g, "&")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Root-relative links (/payapps/pricing) become absolute in the Markdown copies. */
function absolutize(ctx: SiteContext, md: string): string {
  const origin = new URL(ctx.siteUrl).origin;
  return md.replace(/\]\((\/[^)]*)\)/g, (_m, p: string) => `](${origin}${p})`);
}

export function llmsFullTxt(ctx: SiteContext, pages: readonly BuiltPage[]): string {
  const parts = pages
    .filter((b) => b.page.indexable)
    .map(
      (b) =>
        `<!-- ${absoluteUrl(ctx.siteUrl, b.page.path)} -->\n${absolutize(ctx, htmlToMarkdown(b.main.__html))}`,
    );
  return `# ${PRODUCT_NAME}: full text of the public pages\n\n${NOT_AIA_NOTE}\n\n${parts.join("\n\n---\n\n")}\n`;
}

export interface FeedEntry {
  id: string;
  title: string;
  updated: string;
  path: string;
  summary: string;
}

/** Product updates. Add an entry when something real happens (never a made-up milestone). */
export function feedEntries(ctx: SiteContext): readonly FeedEntry[] {
  if (!launchOf(ctx).open) return FEED_ENTRIES;
  // Without the list the early-access entry would link to a page the build does not write.
  const earlier = hasEarlyAccess(ctx) ? FEED_ENTRIES : [];
  return [
    {
      id: "app-open",
      title: `${PRODUCT_NAME} is open on the Free plan`,
      updated: CONTENT_UPDATED,
      path: PAGES.pricing.path,
      summary: `Subcontractors can sign up and run one job's pay applications free, with no card. ${plansSentence(launchOf(ctx))}`,
    },
    ...earlier,
  ];
}

export const FEED_ENTRIES: readonly FeedEntry[] = [
  {
    id: "early-access-opens",
    title: `${PRODUCT_NAME} early access is open`,
    updated: CONTENT_UPDATED,
    path: PAGES.earlyAccess.path,
    summary: `${PRODUCT_NAME} is in development. Subcontractors can join early access for free and tell us how they bill today.`,
  },
];

export function feedXml(ctx: SiteContext): string {
  const host = new URL(ctx.siteUrl).host;
  const all = feedEntries(ctx);
  const entries = all
    .map(
      (e) => `  <entry>
    <id>tag:${esc(host)},${e.updated}:${esc(e.id)}</id>
    <title>${esc(e.title)}</title>
    <updated>${e.updated}T00:00:00Z</updated>
    <link href="${esc(absoluteUrl(ctx.siteUrl, e.path))}"/>
    <summary>${esc(e.summary)}</summary>
  </entry>`,
    )
    .join("\n");
  const updated =
    all
      .map((e) => e.updated)
      .sort()
      .at(-1) ?? CONTENT_UPDATED;
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${esc(PRODUCT_NAME)} updates</title>
  <id>${esc(absoluteUrl(ctx.siteUrl, "/"))}</id>
  <link href="${esc(absoluteUrl(ctx.siteUrl, "/"))}"/>
  <link rel="self" href="${esc(absoluteUrl(ctx.siteUrl, "/feed.xml"))}"/>
  <updated>${updated}T00:00:00Z</updated>
  <author><name>${esc(PRODUCT_NAME)}</name></author>
${entries}
</feed>
`;
}
