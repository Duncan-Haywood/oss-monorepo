// One list of every pay-app-guides page, written into each page as the "All pay app tools and
// guides" block above the footer. Before this, each page's header linked a hand-picked 4 to 11 of
// its siblings, and the calculator (the hub) linked neither the pay-if-paid reader, the prompt
// payment table nor the waiver forms by state.
//
// Add a page: put it in GROUPS, then run `node nav.mjs`: it rewrites every page's block and
// sitemap.xml. Then, by hand: an entry under "## Pages" in llms.txt, a row in README.md, the page
// in platform/pages/industry-construction.mjs, and `node platform/pages/llms-answers.mjs
// ventures/pay-app-guides`. page.test.mjs fails if a page is missing from GROUPS, the sitemap or
// llms.txt's page list, or lacks an FAQ; it reads pages and scripts from the folder, so it needs no
// edit for a new page (platform/pages tests check the other two).
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const GROUPS = [
  ["Tools", [
    ["index.html", "Schedule of values calculator"],
    ["pay-application-checker.html", "Pay app checker (this month vs last)"],
    ["change-order-log.html", "Change order log"],
    ["tm-tickets.html", "T&amp;M ticket log and CO request"],
    ["schedule-of-values-template.html", "Free Excel SOV template"],
    ["construction-invoice-template.html", "Free contractor invoice template (Excel)"],
    ["change-order-template.html", "Free change order form (Excel)"],
    ["wip-schedule-template.html", "Free WIP schedule template (Excel)"],
    ["three-week-lookahead-template.html", "Free 3-week lookahead template (Excel)"],
    ["front-loading-schedule-of-values.html", "Front-loading check (balanced SOV)"],
    ["pay-if-paid-clauses.html", "Pay-if-paid clause reader"],
    ["how-to-write-an-rfi.html", "RFI drafter and how to write an RFI"],
    ["punch-list.html", "Punch list tracker and back-check email"],
    ["daily-report-template.html", "Daily report template (print, email, CSV)"],
    ["submittal-log-template.html", "Submittal log template and tracker"],
  ]],
  ["Billing guides", [
    ["how-to-fill-out-a-pay-application.html", "How to fill out a pay application"],
    ["pencil-draw.html", "Pencil draw: compare the GC's markup"],
    ["change-orders-schedule-of-values.html", "Change orders and the SOV"],
    ["material-price-escalation.html", "Material price escalation calculator"],
    ["stored-materials-billing.html", "Billing stored materials"],
    ["allowance-billing.html", "Allowances: bill and reconcile"],
    ["mobilization-billing.html", "Mobilization: steps and caps calculator"],
    ["unit-price-billing.html", "Unit-price billing calculator (quantities)"],
    ["progress-billing.html", "Progress billing and draw schedules"],
    ["overbilling-underbilling.html", "Overbilling and underbilling"],
    ["retainage-explained.html", "Retainage explained, with state caps"],
    ["retainage-release.html", "Getting retainage released"],
    ["retainage-in-quickbooks.html", "Retainage in QuickBooks"],
    ["retainage-tracker.html", "Retainage tracker (every job)"],
    ["gc-portal-billing.html", "Billing in Procore, Textura and GCPay"],
    ["pay-application-software-compared.html", "Pay app software compared"],
    ["coconstruct-alternatives.html", "CoConstruct closing: your options"],
    ["levelset-alternatives.html", "Levelset alternative: service or software"],
    ["knowify-alternatives.html", "Knowify alternative: billing-only for subs"],
    ["contractor-foreman-alternatives.html", "Contractor Foreman alternative: pay apps without Pro"],
    ["buildertrend-alternatives.html", "Buildertrend alternative: subs who bill GCs"],
    ["siteline-alternatives.html", "Siteline alternative: count your pay app volume"],
    ["procore-alternatives.html", "Procore alternative for subs: Procore Pay fees"],
  ]],
  ["Getting paid and lien waivers", [
    ["prompt-payment-laws.html", "Prompt payment laws by state"],
    ["conditional-vs-unconditional-lien-waivers.html", "Conditional vs unconditional lien waivers"],
    ["lien-waiver-forms-by-state.html", "Lien waiver forms by state"],
    ["lien-waiver-form.html", "Free lien waiver form (general, fill in and print)"],
    ["california-preliminary-notice.html", "California 20-day preliminary notice"],
    ["arizona-preliminary-notice.html", "Arizona 20-day preliminary notice"],
    ["florida-notice-to-owner.html", "Florida Notice to Owner (45 days)"],
    ["florida-claim-of-lien.html", "Florida claim of lien (90 days, statutory form)"],
    ["georgia-notice-to-contractor.html", "Georgia notice to contractor (30 days)"],
    ["michigan-notice-of-furnishing.html", "Michigan notice of furnishing (20 days)"],
    ["ohio-notice-of-furnishing.html", "Ohio notice of furnishing (21 days)"],
    ["utah-preliminary-notice.html", "Utah preliminary notice (20 days, registry)"],
    ["washington-notice-to-owner.html", "Washington notice to owner (60-day reach-back)"],
    ["oregon-notice-of-right-to-lien.html", "Oregon notice of right to a lien (8 business days)"],
    ["nevada-notice-of-right-to-lien.html", "Nevada notice of right to lien (31-day reach-back)"],
    ["texas-lien-notice.html", "Texas monthly lien notice deadlines"],
    ["north-carolina-notice-to-lien-agent.html", "North Carolina notice to lien agent (15 days)"],
    ["notice-of-intent-to-lien.html", "Notice of intent to lien (CO, MO, ND, WY)"],
    ["lien-waiver-log.html", "Lien waiver log (given and collected)"],
    ["sworn-statement.html", "Contractor's sworn statement builder"],
    ["final-payment-affidavit.html", "Final payment affidavit (G706) exceptions"],
    ["paid-short.html", "Paid short? Reconcile the check"],
    ["construction-backcharges.html", "Backcharges: check, answer, dispute"],
    ["joint-checks.html", "Joint check splitter and split letter"],
    ["miller-act-payment-bond-claims.html", "Miller Act bond claim deadlines (federal jobs)"],
    ["state-payment-bond-claims.html", "State public job bond claims (little Miller Acts)"],
    ["pay-app-cash-forecast.html", "When will I get paid? Cash forecast"],
    ["certificate-of-insurance-for-subcontractors.html", "Certificates of insurance (COI)"],
    ["subcontractor-prequalification.html", "Subcontractor prequalification check (TRIR, EMR, bonding)"],
  ]],
  ["Billing by trade", [
    ["electrical-contractor-billing.html", "Electrical contractors"],
    ["mechanical-contractor-billing.html", "HVAC, plumbing and mechanical"],
    ["drywall-contractor-billing.html", "Drywall and framing"],
    ["concrete-contractor-billing.html", "Concrete (unit-price billing)"],
    ["site-work-contractor-billing.html", "Site work and excavation (unit prices)"],
    ["roofing-contractor-billing.html", "Commercial roofing"],
    ["masonry-contractor-billing.html", "Masonry"],
    ["painting-contractor-billing.html", "Commercial painting"],
    ["finish-carpentry-contractor-billing.html", "Millwork and finish carpentry"],
    ["flooring-contractor-billing.html", "Commercial flooring and tile"],
    ["glazing-contractor-billing.html", "Glass, glazing and curtain wall"],
    ["steel-contractor-billing.html", "Structural steel and misc metals"],
    ["fire-protection-contractor-billing.html", "Fire sprinkler and fire protection"],
    ["low-voltage-contractor-billing.html", "Low voltage and structured cabling"],
    ["framing-contractor-billing.html", "Framing (wood and light-gauge)"],
    ["plumbing-contractor-billing.html", "Plumbing (underground, rough-in, trim)"],
    ["insulation-contractor-billing.html", "Insulation and firestopping"],
    ["landscaping-contractor-billing.html", "Landscaping and irrigation"],
    ["demolition-contractor-billing.html", "Demolition (selective and structural)"],
    ["waterproofing-contractor-billing.html", "Waterproofing, air barrier and sealants"],
    ["paving-contractor-billing.html", "Asphalt paving and striping"],
    ["stucco-contractor-billing.html", "Stucco, EIFS and plaster"],
    ["solar-contractor-billing.html", "Commercial solar (rooftop, carport)"],
    ["elevator-contractor-billing.html", "Elevators, escalators and lifts"],
    ["specialties-contractor-billing.html", "Division 10 specialties (partitions, lockers, signs)"],
    ["scaffolding-contractor-billing.html", "Scaffolding (erect, rent, dismantle)"],
    ["acoustical-ceiling-contractor-billing.html", "Acoustical and specialty ceilings"],
    ["fencing-contractor-billing.html", "Fence (temporary and permanent)"],
    ["door-hardware-contractor-billing.html", "Doors, frames and hardware"],
    ["foodservice-equipment-contractor-billing.html", "Foodservice (kitchen) equipment"],
    ["fireproofing-contractor-billing.html", "Fireproofing (SFRM and intumescent)"],
    ["siding-contractor-billing.html", "Siding and exterior cladding"],
    ["rebar-contractor-billing.html", "Rebar (furnish and place)"],
    ["deep-foundations-contractor-billing.html", "Piling and deep foundations"],
  ]],
  // Generated by state-forms.mjs: each state's statutory waiver forms in full, to print.
  ["Statutory lien waiver forms", [
    ["arizona-lien-waiver-forms.html", "Arizona"],
    ["california-lien-waiver-forms.html", "California"],
    ["florida-lien-waiver-forms.html", "Florida"],
    ["georgia-lien-waiver-forms.html", "Georgia"],
    ["massachusetts-lien-waiver-forms.html", "Massachusetts"],
    ["michigan-lien-waiver-forms.html", "Michigan"],
    ["mississippi-lien-waiver-forms.html", "Mississippi"],
    ["missouri-lien-waiver-forms.html", "Missouri"],
    ["nevada-lien-waiver-forms.html", "Nevada"],
    ["texas-lien-waiver-forms.html", "Texas"],
    ["utah-lien-waiver-forms.html", "Utah"],
    ["wyoming-lien-waiver-forms.html", "Wyoming"],
  ]],
  // Generated by bond-states.mjs: each state's public job bond claim steps, with a date calculator.
  ["Public job bond claims by state", [
    ["alabama-payment-bond-claims.html", "Alabama"],
    ["alaska-payment-bond-claims.html", "Alaska"],
    ["arizona-payment-bond-claims.html", "Arizona"],
    ["arkansas-payment-bond-claims.html", "Arkansas"],
    ["california-payment-bond-claims.html", "California"],
    ["colorado-payment-bond-claims.html", "Colorado"],
    ["connecticut-payment-bond-claims.html", "Connecticut"],
    ["delaware-payment-bond-claims.html", "Delaware"],
    ["district-of-columbia-payment-bond-claims.html", "District of Columbia"],
    ["florida-payment-bond-claims.html", "Florida"],
    ["hawaii-payment-bond-claims.html", "Hawaii"],
    ["idaho-payment-bond-claims.html", "Idaho"],
    ["iowa-payment-bond-claims.html", "Iowa"],
    ["kansas-payment-bond-claims.html", "Kansas"],
    ["kentucky-public-job-lien-on-funds.html", "Kentucky"],
    ["louisiana-payment-bond-claims.html", "Louisiana"],
    ["maine-payment-bond-claims.html", "Maine"],
    ["maryland-payment-bond-claims.html", "Maryland"],
    ["massachusetts-payment-bond-claims.html", "Massachusetts"],
    ["michigan-payment-bond-claims.html", "Michigan"],
    ["minnesota-payment-bond-claims.html", "Minnesota"],
    ["mississippi-payment-bond-claims.html", "Mississippi"],
    ["missouri-payment-bond-claims.html", "Missouri"],
    ["montana-payment-bond-claims.html", "Montana"],
    ["nebraska-payment-bond-claims.html", "Nebraska"],
    ["nevada-payment-bond-claims.html", "Nevada"],
    ["new-jersey-payment-bond-claims.html", "New Jersey"],
    ["new-mexico-payment-bond-claims.html", "New Mexico"],
    ["new-york-payment-bond-claims.html", "New York"],
    ["north-carolina-payment-bond-claims.html", "North Carolina"],
    ["north-dakota-payment-bond-claims.html", "North Dakota"],
    ["ohio-payment-bond-claims.html", "Ohio"],
    ["oklahoma-payment-bond-claims.html", "Oklahoma"],
    ["oregon-payment-bond-claims.html", "Oregon"],
    ["pennsylvania-payment-bond-claims.html", "Pennsylvania"],
    ["rhode-island-payment-bond-claims.html", "Rhode Island"],
    ["south-carolina-payment-bond-claims.html", "South Carolina"],
    ["south-dakota-payment-bond-claims.html", "South Dakota"],
    ["texas-payment-bond-claims.html", "Texas"],
    ["utah-payment-bond-claims.html", "Utah"],
    ["virginia-payment-bond-claims.html", "Virginia"],
    ["washington-payment-bond-claims.html", "Washington"],
    ["west-virginia-payment-bond-claims.html", "West Virginia"],
    ["wyoming-payment-bond-claims.html", "Wyoming"],
  ]],
  // Spanish versions (<html lang="es">, each paired with its English page by hreflang).
  ["En español", [
    ["es-como-llenar-una-solicitud-de-pago.html", "Cómo llenar una solicitud de pago"],
    ["es-renuncia-de-gravamen-condicional-e-incondicional.html", "Renuncia de gravamen condicional e incondicional"],
  ]],
];

const START = "<!-- all-guides: generated by nav.mjs, do not edit by hand -->";
const END = "<!-- /all-guides -->";

export function block(current) {
  const groups = GROUPS.map(([title, links]) => {
    const items = links.map(([href, text]) => {
      const url = href === "index.html" ? "./" : href;
      const here = href === current ? ' aria-current="page"' : "";
      return `      <li><a href="${url}"${here}>${text}</a></li>`;
    }).join("\n");
    return `    <div>\n      <h2>${title}</h2>\n      <ul>\n${items}\n      </ul>\n    </div>`;
  }).join("\n");
  return `${START}\n<nav class="all-guides" id="all-guides" aria-label="All pay app tools and guides">\n${groups}\n</nav>\n${END}`;
}

export function apply(html, name) {
  const at = html.indexOf(START);
  if (at >= 0) return html.slice(0, at) + block(name) + html.slice(html.indexOf(END) + END.length);
  const foot = html.indexOf("<footer>");
  if (foot < 0) throw new Error(`${name}: no <footer> to put the guides block before`);
  return html.slice(0, foot) + block(name) + "\n" + html.slice(foot);
}

export const listed = () => GROUPS.flatMap(([, links]) => links.map(([href]) => href));

// sitemap.xml, every page in GROUPS order: a new page used to need a hand-added <url> line too.
export const sitemap = () => '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + listed().map((href) => `  <url><loc>./${href}</loc></url>\n`).join("")
  + "</urlset>\n";

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = new URL("./", import.meta.url);
  const pages = readdirSync(dir).filter((f) => f.endsWith(".html"));
  const missing = pages.filter((p) => !listed().includes(p));
  if (missing.length) throw new Error(`add to GROUPS in nav.mjs: ${missing.join(", ")}`);
  for (const name of pages) {
    const file = new URL(name, dir);
    const html = readFileSync(file, "utf8");
    const out = apply(html, name);
    if (out !== html) { writeFileSync(file, out); console.log(`updated ${name}`); }
  }
  const sitemapFile = new URL("sitemap.xml", dir);
  const sm = sitemap();
  if (readFileSync(sitemapFile, "utf8") !== sm) { writeFileSync(sitemapFile, sm); console.log("updated sitemap.xml"); }
}
