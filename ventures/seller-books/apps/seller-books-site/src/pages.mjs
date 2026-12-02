// Every prerendered page: { path, title, description, body, jsonLd, noindex?, text }. `text` is the
// page as Markdown for llms-full.txt (written from the same content, so the two never disagree).
import {
  EARLY_ACCESS_SUBSCRIBE_MESSAGE,
  FEATURES,
  FREE_INCLUDES,
  faqItems,
  NOT_TAX_ADVICE,
  PLATFORMS,
  SCHEDULE_C_LINES,
  SITE_NAME,
  SITE_URL,
  summary,
  TAGLINE,
  TIERS,
} from "./content.mjs";
import {
  breadcrumbs,
  callToAction,
  canonicalUrl,
  earlyAccessForm,
  esc,
  href,
  webPage,
} from "./html.mjs";
import {
  COLUMNS,
  EXAMPLE_FILE,
  EXAMPLE_ITEMS,
  EXAMPLE_SUMMARY,
  STATUSES,
  summaryLines,
  TEMPLATE_FILE,
} from "./inventory-sheet.mjs";
import { appPrivacyUrl, launch, signupUrl } from "./launch.mjs";
import { LEGAL_PATHS, legalBodyHtml, legalBodyMarkdown, legalDoc } from "./legal.mjs";
import {
  CALENDAR_YEAR,
  estimatedDueDates,
  extendedDueDate,
  fileAndPayDate,
  form1099kDate,
  ICS_FILE,
  resellerCalendar,
  returnDueDate,
} from "./tax-calendar.mjs";

const IRS_SCHEDULE_C = "https://www.irs.gov/forms-pubs/about-schedule-c-form-1040";
const IRS_MILEAGE = "https://www.irs.gov/tax-professionals/standard-mileage-rates";
const IRS_1099K = "https://www.irs.gov/businesses/understanding-your-form-1099-k";
const IRS_1099K_INSTRUCTIONS = "https://www.irs.gov/instructions/i1099k";
// Box 1a's definition, quoted from the Instructions for Form 1099-K (revised 12/2026), read 2026-11-26.
const BOX_1A_QUOTE =
  "without regard to any adjustments for credits, cash equivalents, discount amounts, fees, refunded amounts, shipping amounts, or any other amounts";

const list = (items) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
const mdList = (items) => items.map((i) => `- ${i}`).join("\n");
const usd = (n) => `$${n.toLocaleString("en-US")}`;
const num = (n) => n.toLocaleString("en-US");

/**
 * Stills of the real app (apps/seller-books/test/stills/capture.stills.ts, `pnpm stills` there), taken
 * from one invented Etsy shop whose figures that script asserts before each shot. Width and height
 * are the WebP's own; test/site.test.mjs checks them against the files.
 */
export const SHOTS = {
  profitDesktop: {
    file: "shot-profit-desktop.webp",
    width: 1280,
    height: 860,
    alt: "Seller Books' Profit & loss page for 2026: revenue $92.70, fees and postage $13.72, cost of goods $10.00, net profit $55.99, a warning that one order has no inventory item linked, and a by-platform table where Etsy nets $68.98 and a general supplies expense is $12.99.",
  },
  profitPhone: {
    file: "shot-profit-phone.webp",
    width: 390,
    height: 844,
    alt: "The same Profit & loss page on a phone: the four totals in two rows, revenue $92.70, fees and postage $13.72, cost of goods $10.00 and net profit $55.99.",
  },
  scheduleC: {
    file: "shot-schedule-c-desktop.webp",
    width: 1280,
    height: 860,
    alt: "The Schedule C worksheet for 2026: line 1 gross receipts $112.70, line 2 returns $20.00, line 4 cost of goods sold $10.00, line 9 car expenses $18.13 for 25 business miles at the IRS rate on the trip's date, with download buttons for a PDF, a CSV and a ZIP for a tax preparer.",
  },
  scheduleCPhone: {
    file: "shot-schedule-c-phone.webp",
    width: 358,
    height: 1246,
    alt: "The Schedule C worksheet's Parts I and II on a phone, line by line: gross receipts $112.70, returns $20.00, cost of goods sold $10.00, car expenses $18.13, commissions and fees $5.62, supplies $12.99, total expenses $44.84 and net profit $37.86.",
  },
  stock: {
    file: "shot-stock-desktop.webp",
    width: 1280,
    height: 860,
    alt: "The Stock report: 2 items in stock costing $20.00, 33% sell-through, 133 median days to sell, and an estate-sale lot that cost $30.00, sold 1 of 3 items for $39.23 after fees and so has recovered 131% of its cost.",
  },
  stockPhone: {
    file: "shot-stock-phone.webp",
    width: 358,
    height: 243,
    alt: "The Stock report's lot table on a phone, one line per figure: the estate-sale haul cost $30.00, 1 of 3 items sold, $39.23 proceeds, 131% recovered, $20.00 still in stock.",
  },
};

const shotImg = (s, cls = "") =>
  `<img${cls ? ` class="${cls}"` : ""} src="${href(`/assets/${s.file}`)}" width="${s.width}" height="${s.height}" alt="${esc(s.alt)}" loading="lazy" decoding="async">`;
const shotLink = (s, cls = "") => `<a href="${href(`/assets/${s.file}`)}">${shotImg(s, cls)}</a>`;
/** A desktop still with a phone crop served instead on narrow screens (only one is fetched). */
const shotPicture = (wide, phone) =>
  `<a href="${href(`/assets/${wide.file}`)}"><picture><source media="(max-width: 720px)" srcset="${href(`/assets/${phone.file}`)}" width="${phone.width}" height="${phone.height}">${shotImg(wide)}</picture></a>`;

function shotsSection() {
  return `<section class="wrap shots" aria-labelledby="shots-h">
  <h2 id="shots-h">What it looks like in the app</h2>
  <p>Screenshots of the app with one made-up Etsy shop: its orders file and monthly statement, a $30 estate-sale lot of three items, one supplies receipt and one sourcing trip. The shop and its numbers are invented; the arithmetic is the app's.</p>
  <figure class="shot-hero">
    <div class="shot-frame shot-wide">${shotLink(SHOTS.profitDesktop)}</div>
    <div class="shot-frame shot-phone">${shotLink(SHOTS.profitPhone)}</div>
    <figcaption>Profit &amp; loss: sales, the fees and postage Etsy actually charged, and what each item cost you, per platform and per month. An order with no cost recorded is flagged, not guessed.</figcaption>
  </figure>
  <div class="shot-pair">
    <figure>
      <div class="shot-frame">${shotPicture(SHOTS.scheduleC, SHOTS.scheduleCPhone)}</div>
      <figcaption>The Schedule C worksheet, line by line, with a PDF, a CSV and a ZIP of the records behind it for your tax preparer.</figcaption>
    </figure>
    <figure>
      <div class="shot-frame">${shotPicture(SHOTS.stock, SHOTS.stockPhone)}</div>
      <figcaption>The stock report: how long unsold items have sat, days to sell by platform, and whether each lot has paid for itself.</figcaption>
    </figure>
  </div>
</section>`;
}

const notTaxAdvice = `<p class="note">${esc(NOT_TAX_ADVICE)}</p>`;

function home() {
  const path = "/";
  const open = launch().open;
  const SUMMARY = summary();
  const title = `${SITE_NAME}: ${TAGLINE}`;
  const description =
    "Bookkeeping for resellers on eBay, Poshmark, Mercari, Etsy, Whatnot and more: true profit after fees and cost of goods, and a Schedule C worksheet.";
  const titleOf = new Map(guidePages().map((p) => [p.path, p.title]));
  const features = FEATURES.map((f) => {
    const guide = f.guide
      ? `<p class="feature-guide"><a href="${href(f.guide)}">${esc(titleOf.get(f.guide))}</a></p>`
      : "";
    return `<div class="card feature"><h3>${esc(f.title)}</h3><p>${esc(f.short)}</p><details><summary>How it works</summary><p>${esc(f.body)}</p></details>${guide}</div>`;
  }).join("\n");
  const platformLinks = PLATFORMS.map(
    (p) =>
      `<li><a href="${href(`/platforms/${p.slug}`)}">${esc(p.name)}</a> <span class="muted">${esc(p.what)}</span></li>`,
  ).join("");
  const body = `<section class="hero wrap">
  <p class="eyebrow">${open ? "Open now · free on one platform" : "Early access"}</p>
  <h1>Know what you actually made on every sale</h1>
  <p class="lead">${esc(SUMMARY)}</p>
  <p>${
    open
      ? `<a class="button" href="${esc(signupUrl("/hero"))}">Start free</a> <a class="button ghost" href="${href("/pricing")}">See the plans</a>`
      : `<a class="button" href="${href("/early-access")}">Join early access</a> <a class="button ghost" href="${href("/pricing")}">See proposed pricing</a>`
  }</p>
</section>
${open ? shotsSection() : ""}
<section class="wrap" aria-labelledby="problem-h">
  <h2 id="problem-h">Payout is not profit</h2>
  <p>A platform payout is the sale minus that platform's fees. It doesn't know what you paid for the item at the thrift store, the shipping supplies you bought, the miles you drove to source, or the sale you made on a different app the same day. Profit needs all of it in one place.</p>
  <div class="worked">
    <p class="muted">An invented example, to show the arithmetic:</p>
    <table>
      <tbody>
        <tr><th scope="row">Buyer paid for the item</th><td>$40.00</td></tr>
        <tr><th scope="row">Platform fees on this sale</th><td>−$6.10</td></tr>
        <tr><th scope="row">Shipping label you paid</th><td>−$5.25</td></tr>
        <tr><th scope="row">What the item cost you</th><td>−$8.00</td></tr>
        <tr class="total"><th scope="row">Profit on the sale</th><td>$20.65</td></tr>
      </tbody>
    </table>
    <p class="muted">The payout for this sale would show $33.90 before the label, or $28.65 after it. Neither is the profit: the platform doesn't know the item cost you $8.</p>
  </div>
</section>
<section class="wrap" aria-labelledby="what-h">
  <h2 id="what-h">What ${esc(SITE_NAME)} ${open ? "does" : "will do"}</h2>
  <p>${open ? "Every part of this is in the app today, on the Free plan as well as the paid ones." : `${esc(SITE_NAME)} is being built now. This is what early-access members will get.`}</p>
  <div class="grid">
${features}
  </div>
</section>
<section class="wrap" aria-labelledby="platforms-h">
  <h2 id="platforms-h">${PLATFORMS.length} platforms, one set of books</h2>
  <ul class="platform-list">${platformLinks}</ul>
</section>
<section class="wrap" aria-labelledby="honest-h">
  <h2 id="honest-h">What it won't do</h2>
  <ul>
    <li>It won't file your taxes or tell you what to deduct. ${esc(NOT_TAX_ADVICE)}</li>
    <li>It won't guess your fees from a published rate. It uses what each platform actually charged you.</li>
    <li>It won't invent a cost for an item you didn't record. Missing costs are flagged for you to fill in.</li>
  </ul>
</section>
<div class="wrap">${callToAction(path, { idPrefix: "home" })}</div>`;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
      description,
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: SITE_NAME,
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web",
      description: SUMMARY,
      url: `${SITE_URL}/`,
      audience: { "@type": "BusinessAudience", audienceType: "Resellers on online marketplaces" },
    },
  ];
  const text = `# ${title}

${SUMMARY}

## Payout is not profit

A platform payout is the sale minus that platform's fees. It doesn't include what you paid for the item, shipping supplies, sourcing miles, or sales on other platforms. Profit needs all of it in one place.

## What ${SITE_NAME} ${open ? "does" : "will do"}

${FEATURES.map((f) => `### ${f.title}\n\n${f.body}`).join("\n\n")}

## What it won't do

- File your taxes or tell you what to deduct. ${NOT_TAX_ADVICE}
- Guess your fees from a published rate.
- Invent a cost for an item you didn't record.`;
  return { path, title, description, body, jsonLd, text };
}

function platformsIndex() {
  const path = "/platforms";
  const title = "Reseller bookkeeping by platform";
  const description =
    "How fees, payouts and cost of goods work on eBay, Poshmark, Mercari, Etsy, Amazon and six more platforms, and how Seller Books puts them in one ledger.";
  const cards = PLATFORMS.map(
    (p) =>
      `<a class="card link-card" href="${href(`/platforms/${p.slug}`)}"><h2>${esc(p.name)}</h2><p>${esc(p.what)}</p></a>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Every platform pays you differently: different fees, different reports, different timing. ${esc(SITE_NAME)} reads each one and puts the sales in one ledger.</p>
  <div class="grid">
${cards}
  </div>
</section>`;
  const text = `# ${title}\n\n${PLATFORMS.map((p) => `- [${p.name}](${canonicalUrl(`/platforms/${p.slug}`)}): ${p.what}`).join("\n")}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [webPage(path, title, description), breadcrumbs([{ name: "Platforms", path }])],
    text,
  };
}

// The "<platform> taxes" page each platform page links to, as the sentence it shows.
const TAX_PAGE_LINKS = {
  poshmark: `Taxes on Poshmark sales, the 1099-K and the sales tax Poshmark collects, with one month worked through: <a href="${href("/poshmark-taxes")}">Poshmark taxes</a>.`,
  mercari: `Taxes on Mercari sales, why the 1099-K won't match your proceeds and which year a sale counts in, with three sales worked through: <a href="${href("/mercari-taxes")}">Mercari taxes</a>.`,
  ebay: `Taxes on eBay sales, the 1099-K and the sales tax eBay collects, with one Transaction report worked through: <a href="${href("/ebay-taxes")}">eBay taxes</a>.`,
  whatnot: `Taxes on Whatnot sales, the 1099-K, tips, giveaways and the sales tax Whatnot collects, with one week worked through: <a href="${href("/whatnot-taxes")}">Whatnot taxes</a>.`,
  amazon: `Taxes on Amazon sales, why deposits aren't income, FBA fees, reimbursements and the sales tax Amazon collects, with one month's report worked through: <a href="${href("/amazon-taxes")}">Amazon taxes</a>.`,
  stockx: `Taxes on StockX sales, its seller fees, the 1099-K and why it can read lower than your sales, with three flips worked through: <a href="${href("/stockx-taxes")}">StockX taxes</a>.`,
  depop: `Taxes on Depop sales, the 1099-K, boosting and refunds, with a sample download worked through: <a href="${href("/depop-taxes")}">Depop taxes</a>.`,
  etsy: `Taxes on Etsy sales, the 1099-K and the sales tax Etsy remits, with one month of the Orders file and statement worked through: <a href="${href("/etsy-taxes")}">Etsy taxes</a>.`,
  paypal: `Taxes on sales paid by PayPal, goods and services or friends and family, the 1099-K, and one month of activity worked through: <a href="${href("/paypal-taxes")}">PayPal taxes</a>.`,
  venmo: `Taxes on sales paid by Venmo, goods and services or a friend paying you back, the 1099-K, and one month's statement worked through: <a href="${href("/venmo-taxes")}">Venmo taxes</a>.`,
  "cash-app": `Taxes on sales paid by Cash App, friends and family money, the 1099-K, and one month of activity worked through: <a href="${href("/cash-app-taxes")}">Cash App taxes</a>.`,
  reverb: `Taxes on Reverb sales, your own gear or gear you flip, the 1099-K and the sales tax Reverb collects, with one month of orders worked through: <a href="${href("/reverb-taxes")}">Reverb taxes</a>.`,
  grailed: `Taxes on Grailed sales, your own wardrobe or pieces you flip, the 1099-K and the sales tax Grailed collects, with one month of sales worked through: <a href="${href("/grailed-taxes")}">Grailed taxes</a>.`,
  discogs: `Taxes on Discogs sales, your own collection or records you flip, the 1099-K and the sales tax Discogs collects, with one month of orders worked through: <a href="${href("/discogs-taxes")}">Discogs taxes</a>.`,
  vinted: `Taxes on Vinted sales, why the Vinted fee is the buyer's and not a deduction, the 1099-K and the sales tax Vinted collects, with one month worked through: <a href="${href("/vinted-taxes")}">Vinted taxes</a>.`,
  offerup: `Taxes on OfferUp sales, local cash pickups and shipped orders, the 1099-K that counts only shipped sales and the sales tax OfferUp collects, with one month worked through: <a href="${href("/offerup-taxes")}">OfferUp taxes</a>.`,
  shopify: `Taxes on Shopify store sales, the Shopify Payments 1099-K, the sales tax the Shop channel collects, and two exports worked through: <a href="${href("/shopify-taxes")}">Shopify taxes</a>.`,
  square: `Taxes on sales you take on Square at a market or pop-up, the sales tax you collect, gift cards and refunds, with one month worked through: <a href="${href("/square-taxes")}">Square taxes</a>.`,
  walmart: `Taxes on Walmart Marketplace sales, commission and WFS fees, the 1099-K and the tax Walmart withholds, with one reconciliation report worked through: <a href="${href("/walmart-taxes")}">Walmart taxes</a>.`,
  "tiktok-shop": `Taxes on TikTok Shop sales, the 1099-K, creator commissions and the sales tax TikTok Shop collects, with one statement worked through: <a href="${href("/tiktok-shop-taxes")}">TikTok Shop taxes</a>.`,
};
const taxLink = (slug) => {
  const sentence = Object.hasOwn(TAX_PAGE_LINKS, slug) ? TAX_PAGE_LINKS[slug] : "";
  return sentence ? `\n  <p>${sentence}</p>` : "";
};

function platformPage(p) {
  const path = `/platforms/${p.slug}`;
  const title = `${p.name} seller profit, fees and bookkeeping`;
  const description = `Profit on ${p.name} sales: the fees ${p.name} charged, what each item cost, shipping and miles, in one ledger with other platforms.${launch().open ? " Free on one platform." : ""}`;
  const others = PLATFORMS.filter((o) => o.slug !== p.slug)
    .map((o) => `<a href="${href(`/platforms/${o.slug}`)}">${esc(o.name)}</a>`)
    .join(", ");
  const body = `<section class="wrap">
  <p class="eyebrow"><a href="${href("/platforms")}">Platforms</a></p>
  <h1>${esc(p.name)}: profit after fees and cost of goods</h1>
  <p class="lead">${esc(p.intro ?? `${p.name} is a marketplace for ${p.what}.`)} ${esc(SITE_NAME)} brings your ${esc(p.name)} sales into the same books as everything else you sell, with each sale's fees and cost attached.</p>
  <h2>What comes out of a ${esc(p.name)} sale</h2>
  ${list(p.fees)}
  <p>${esc(SITE_NAME)} doesn't apply a published rate to these. It reads the amounts on your own ${esc(p.name)} records (${esc(p.report)}), so a change in ${esc(p.name)}'s fees shows up in your books the day it shows up in your account.</p>
  <h2>What's particular about ${esc(p.name)}</h2>
  ${list(p.quirks)}
  <h2>Where it lands on the worksheet</h2>
  <p>${esc(p.name)} sales go to gross receipts, refunds to returns and allowances, ${esc(p.name)}'s fees to commissions and fees, and each item's cost to cost of goods sold. See <a href="${href("/schedule-c-worksheet")}">the Schedule C worksheet</a> for the full grouping.</p>${taxLink(
    p.slug,
  )}
  ${notTaxAdvice}
  <p>Also on: ${others}.</p>
</section>
<div class="wrap">${callToAction(path, { heading: `Get early access for your ${p.name} books`, openHeading: `Try it on your ${p.name} report`, idPrefix: p.slug })}</div>`;
  const text = `# ${title}

${p.intro ?? `${p.name} is a marketplace for ${p.what}.`} ${SITE_NAME} brings your ${p.name} sales into the same books as your other platforms.

## What comes out of a ${p.name} sale

${mdList(p.fees)}

${SITE_NAME} reads the amounts on your own records (${p.report}) instead of applying a published rate.

## What's particular about ${p.name}

${mdList(p.quirks)}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([
        { name: "Platforms", path: "/platforms" },
        { name: p.name, path },
      ]),
    ],
    text,
  };
}

function scheduleC() {
  const path = "/schedule-c-worksheet";
  const title = "A Schedule C worksheet for resellers";
  const description =
    "How a reseller's sales, fees, cost of goods, inventory and miles group onto Schedule C (Form 1040), and what the Seller Books year-end worksheet shows.";
  const rows = SCHEDULE_C_LINES.map(
    (l) =>
      `<tr><td>${esc(l.line)}</td><th scope="row">${esc(l.label)}</th><td>${esc(l.from)}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">If you buy things to resell, the IRS treats it as a business, and the profit usually goes on Schedule C (Form 1040). At year end ${esc(SITE_NAME)} gives you your totals grouped the way the form asks for them: a worksheet to file from, or to hand to your tax preparer.</p>
  <h2>How the totals group</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Schedule C line</th><th scope="col">What it is</th><th scope="col">What goes in it</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table></div>
  <p class="muted">Line numbers are from the current Schedule C. Check <a href="${IRS_SCHEDULE_C}">the IRS Schedule C page</a> for the form and instructions for your tax year. Where a particular cost belongs (for example, shipping labels as other expenses or as part of cost of goods) is a choice you or your tax preparer make, and the worksheet lets you set it.</p>
  <h2>Cost of goods sold and inventory</h2>
  <p>Cost of goods sold is not what you spent on inventory this year. It is what you had at the start of the year, plus what you bought, minus what was still unsold at the end. Items bought in December and sold in March count in the year they sell. ${esc(SITE_NAME)} tracks each item's cost from purchase to sale, so the year-end inventory figure is a list of real items, not a guess. The start of the year should match the end-of-year inventory on last year's return: enter that figure and the worksheet uses it, and tells you if your item records disagree. Line by line, with the IRS wording: <a href="${href("/cost-of-goods-sold")}">cost of goods sold for resellers</a>.</p>
  <h2>Mileage</h2>
  <p>Driving to source inventory or to drop off packages can be business mileage. You can deduct either the IRS standard mileage rate for business miles or your actual car expenses, under the IRS rules for choosing between them. The IRS sets the rate and can change it during a year (it did in 2026), so the worksheet uses the rate in effect on each trip's date. The rates, a worked 2026 example and the log to keep: <a href="${href("/mileage-deduction")}">mileage deduction for resellers</a>; and <a href="${IRS_MILEAGE}">the IRS standard mileage rates</a>.</p>
  <h2>Home office and equipment</h2>
  <p>Stock kept at home can put line 30 on the worksheet by the simplified method, and equipment you keep (a camera, a label printer, shelving) is split at the de minimis safe harbor: line 27a, or Form 4562 for larger purchases. The rules and a worked example: <a href="${href("/home-office-and-equipment")}">home office and equipment deductions for resellers</a>.</p>
  <h2>Typing it into tax software</h2>
  <p>TurboTax, H&amp;R Block, FreeTaxUSA and the rest fill in this same form. What to have ready, and the four entries that go wrong (payouts as sales, a blank line 35, stock as supplies, one mileage rate for 2026): <a href="${href("/reseller-tax-software")}">filing reseller taxes in tax software</a>.</p>
  <h2>Every expense line</h2>
  <p>Fees, promoted listings, mailers, labels, a storage unit, software: which line each one goes on, and the mistakes that count a cost twice, in <a href="${href("/reseller-tax-deductions")}">reseller tax deductions by Schedule C line</a>.</p>
  <h2>Quarterly estimated tax</h2>
  <p>The same profit, read to the end of each payment period, sizes the four federal estimated payments: equal amounts against the 90% / 100% / 110% safe harbours, or the annualized method for a year whose sales come late. The 2026 dates and a worked example: <a href="${href("/quarterly-estimated-tax")}">quarterly estimated taxes for resellers</a>.</p>
  <h2>Form 1099-K</h2>
  <p>For federal reporting, a payment platform sends a Form 1099-K when your payments for the year are over $20,000 and more than 200 transactions; some states require it at lower amounts. The form reports gross payments, before fees and refunds, so it will be larger than your profit. Your own books are how you match it: <a href="${href("/1099-k")}">why your 1099-K is higher than your sales</a>, and the IRS page on <a href="${IRS_1099K}">Form 1099-K</a>.</p>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "schc" })}</div>`;
  const text = `# ${title}

If you buy things to resell, the profit usually goes on Schedule C (Form 1040). At year end ${SITE_NAME} gives you your totals grouped the way the form asks for them.

## How the totals group

| Schedule C line | What it is | What goes in it |
| --- | --- | --- |
${SCHEDULE_C_LINES.map((l) => `| ${l.line} | ${l.label} | ${l.from} |`).join("\n")}

Check the IRS Schedule C instructions for your tax year: ${IRS_SCHEDULE_C}

## Cost of goods sold and inventory

Cost of goods sold is beginning inventory plus purchases minus ending inventory, not what you spent this year.

## Mileage

Standard mileage rate or actual expenses, per IRS rules; the rate can change mid-year (it did in 2026), so each trip uses the rate on its date. ${IRS_MILEAGE}

## Form 1099-K

Federal threshold: payments over $20,000 and more than 200 transactions in a year; some states are lower. The form reports gross payments, not profit. ${IRS_1099K}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Schedule C worksheet", path }]),
    ],
    text,
  };
}

// The 1099-K page: what box 1a counts, why it is above a seller's sales, and the check in the app.
// Every figure in the worked example is invented and labelled so; test/site.test.mjs holds its sums.
export const FORM_1099K_EXAMPLE = {
  itemSales: 21400,
  shippingPaid: 2310,
  refunds: 640,
  fees: 3050,
};

function form1099k() {
  const path = "/1099-k";
  const title = "Why your 1099-K is higher than your sales";
  const description =
    "A reseller's 1099-K counts gross payments before refunds and fees: what box 1a includes, why it rarely matches your sales, and how to check it by month.";
  const ex = FORM_1099K_EXAMPLE;
  const box1a = ex.itemSales + ex.shippingPaid;
  const net = box1a - ex.refunds - ex.fees;
  const faqs = [
    {
      q: "Why is my 1099-K higher than what I made?",
      a: `Box 1a is the gross amount of the payments, figured, in the words of the IRS instructions, \u201c${BOX_1A_QUOTE}.\u201d Refunds, platform fees and the shipping buyers paid are not taken off, and your cost of goods never appears on the form at all. So the form is almost always above your profit, and often above your item sales too.`,
    },
    {
      q: "Who gets a Form 1099-K?",
      a: "For federal reporting, a payment platform or marketplace files one when its payments to you for the year are over $20,000 and more than 200 transactions. Some states require one at lower amounts, so you may get a form below the federal threshold.",
    },
    {
      q: "If the form is wrong, do I report the form or my books?",
      a: "Business income is what your records show, whether or not a form agrees, and whether or not you get one. When the gap is a real error on the form, the platform that issued it is who corrects it. How to report a difference on your return is a question for your tax preparer.",
    },
  ];
  const reasons = [
    [
      "A month on the form with no orders in your books",
      "Most often that month's report was never imported.",
    ],
    [
      "Two months off by the same amount in opposite directions",
      "A sale on the 31st that you date by the order and the platform dates by the day it paid. The year's total is unaffected.",
    ],
    [
      "Monthly boxes that don't add up to box 1a",
      "Usually a typing slip. Check both against the form before reading further.",
    ],
    [
      "Your books are higher than the form",
      "The same sale imported from two reports, cancelled orders kept, or a second account counted.",
    ],
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">A marketplace's Form 1099-K usually shows more than a reseller thinks they made. The gap is rarely a mistake: the form counts what buyers paid, before anything came back out.</p>
  <h2>What box 1a counts</h2>
  <p>Box 1a is the gross amount of the payments made to you in the year. The <a href="${IRS_1099K_INSTRUCTIONS}">IRS instructions for Form 1099-K</a> say it is figured &ldquo;${esc(BOX_1A_QUOTE)}.&rdquo; So:</p>
  <ul>
    <li><strong>Refunds stay in.</strong> A sale you refunded in full is still counted.</li>
    <li><strong>Fees stay in.</strong> The platform's commission and payment processing are not taken off.</li>
    <li><strong>Shipping stays in.</strong> What buyers paid for shipping counts, even though you spent it on labels.</li>
    <li><strong>Your cost of goods isn't there at all.</strong> The platform never knew what you paid for the item.</li>
  </ul>
  <p>Whether a marketplace's box 1a also includes the sales tax it collected on your behalf is something we could not find stated on a page we could check, so ${esc(SITE_NAME)} doesn't assume it either way.</p>
  <div class="worked">
    <p class="muted">An invented example, to show the arithmetic:</p>
    <table>
      <tbody>
        <tr><th scope="row">Item sales in your books</th><td>${usd(ex.itemSales)}</td></tr>
        <tr><th scope="row">Shipping buyers paid</th><td>${usd(ex.shippingPaid)}</td></tr>
        <tr class="total"><th scope="row">Box 1a on the form</th><td>${usd(box1a)}</td></tr>
        <tr><th scope="row">Refunds you gave (not taken off by the form)</th><td>&minus;${usd(ex.refunds)}</td></tr>
        <tr><th scope="row">Platform fees (not taken off by the form)</th><td>&minus;${usd(ex.fees)}</td></tr>
        <tr class="total"><th scope="row">What reached you before labels and cost of goods</th><td>${usd(net)}</td></tr>
      </tbody>
    </table>
    <p class="muted">The form matches item sales plus shipping exactly, and is still ${usd(box1a - net)} above what the platform paid out. Profit is lower again once labels and what the items cost you come off.</p>
  </div>
  <h2>Who gets one</h2>
  <p>For federal reporting, a payment platform files a 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions. Some states set lower thresholds, so a form can arrive below the federal line. Either way it is a report of payments, not a tax bill. See <a href="${IRS_1099K}">the IRS page on Form 1099-K</a>.</p>
  <p>Sell on several platforms? Each counts its own threshold, so the forms can add up to far less than your sales, and an item sold on two at once leaves a refund that box 1a still counts: <a href="${href("/crosslisting-taxes")}">crosslisting taxes</a> works a four-platform year.</p>
  <p>Sold some of your own things in the same account? Personal items sold at a loss are in box 1a too, and are not income: see <a href="${href("/personal-items-or-business")}">personal items, a hobby or a business</a>. Selling locally on Facebook Marketplace? Who reports those sales depends on how the buyer paid: see <a href="${href("/facebook-marketplace-taxes")}">Facebook Marketplace taxes</a>.</p>
  <h2>When the months don't match</h2>
  <p>The form also has a box for each month (5a for January through 5l for December). Laid beside your books month by month, the gap usually has one of a few causes:</p>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">What you see</th><th scope="col">What it usually means</th></tr></thead>
    <tbody>
${reasons.map(([a, b]) => `      <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <h2>The check in ${esc(SITE_NAME)}</h2>
  <p>Type one platform's box 1a and ${esc(SITE_NAME)} adds up your books for that platform and year three ways: item sales, then with the shipping buyers paid, then with the sales tax the platform collected. The closest of the three is shown as the closest, not as what the platform includes. Type the monthly boxes too and the months that don't match are named, with the usual reasons above. Nothing you type into the check is saved. A month missing from your books altogether shows up faster on your bank statement: <a href="${href("/reconcile-payouts")}">reconcile your payouts with your bank deposits</a>.</p>
  <p>It works for every platform ${esc(SITE_NAME)} imports: ${PLATFORMS.map((p) => `<a href="${href(`/platforms/${p.slug}`)}">${esc(p.name)}</a>`).join(", ")}. The year's figures then group onto the <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a>: sales on line 1, refunds on line 2, fees on line 10.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "f1099k" })}</div>`;
  const text = `# ${title}

A marketplace's Form 1099-K usually shows more than a reseller thinks they made. The form counts what buyers paid, before anything came back out.

## What box 1a counts

The IRS instructions for Form 1099-K (${IRS_1099K_INSTRUCTIONS}) define box 1a's gross amount "${BOX_1A_QUOTE}". Refunds, fees and the shipping buyers paid stay in; cost of goods never appears. Whether a marketplace's box 1a includes the sales tax it collected is not stated on a page we could check, so ${SITE_NAME} doesn't assume it.

An invented example: item sales ${usd(ex.itemSales)} plus shipping paid ${usd(ex.shippingPaid)} is box 1a, ${usd(box1a)}. Refunds of ${usd(ex.refunds)} and fees of ${usd(ex.fees)} leave ${usd(net)} before labels and cost of goods.

## Who gets one

Federal: payments over $20,000 and more than 200 transactions in a year; some states are lower. ${IRS_1099K}

## When the months don't match

Boxes 5a to 5l give each month. Usual causes of a gap:

${mdList(reasons.map(([a, b]) => `${a}: ${b}`))}

## The check in ${SITE_NAME}

Type a platform's box 1a (and optionally the monthly boxes); the books for that platform and year are added up as item sales, with shipping, and with the sales tax collected, and the months that don't match are named. Nothing typed is saved.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Form 1099-K", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// The personal items page: the search a reseller's first 1099-K brings on ("I sold my own things, is
// this income?"). Read through search-engine excerpts of the official pages on 2026-11-27 (irs.gov is
// not reachable from the build environment): the 2025 Instructions for Form 1040 (a 1099-K amount for
// personal items sold at a loss, or sent in error, goes in the entry space at the top of Schedule 1; the
// $1,000 couch sold for $700; a gain goes on Form 8949 and Schedule D), the IRS Form 1099-K FAQs and
// "Actions to take if a Form 1099-K is received in error" (2022 to 2024 returns used lines 8z and 24z;
// fees go in the basis; gains are not offset by personal losses; more than a year is long-term), the
// general 1099-K FAQs ($20,000 and 200 transactions; a platform may still send a form below it), and the
// IRS hobby-or-business pages (all facts and circumstances, no one factor decides; hobby income on
// Schedule 1 line 8j; hobby expenses not deductible). The couch is the IRS's own example; nothing else
// on the page is a figure.
export const PERSONAL_ITEMS_CHECKED_ON = "2026-11-27";
export const PERSONAL_ITEM_EXAMPLE = { paid: 1000, sold: 700 };
const IRS_1040_INSTRUCTIONS = "https://www.irs.gov/instructions/i1040gi";
const IRS_1099K_FAQ_RECEIVED =
  "https://www.irs.gov/newsroom/form-1099-k-faqs-what-to-do-if-you-receive-a-form-1099-k";
const IRS_1099K_IN_ERROR =
  "https://www.irs.gov/newsroom/actions-to-take-if-a-form-1099-k-is-received-in-error-or-with-incorrect-information";
const IRS_1099K_FAQ_GENERAL = "https://www.irs.gov/newsroom/form-1099-k-faqs-general-information";
const IRS_HOBBY =
  "https://www.irs.gov/newsroom/heres-how-to-tell-the-difference-between-a-hobby-and-a-business-for-tax-purposes";

function personalItems() {
  const path = "/personal-items-or-business";
  const title = "Sold your own things? Personal items or a business";
  const description =
    "A 1099-K for things you sold at a loss is not income: where it goes on the 2025 return, when a personal sale is a gain, and when selling is a business.";
  const ex = PERSONAL_ITEM_EXAMPLE;
  const cases = [
    [
      "Your own things, sold for less than you paid",
      "Not taxable, and the loss is not deductible. If a Form 1099-K reported the sales, the 2025 Form 1040 instructions say to enter that amount in the entry space at the top of Schedule 1, so the form is accounted for without adding to your income.",
      "Nothing to Schedule C.",
    ],
    [
      "Your own things, sold for more than you paid",
      "A capital gain: Form 8949, then Schedule D. Held more than a year, long-term; a year or less, short-term. A loss on another personal item does not offset it.",
      "Nothing to Schedule C.",
    ],
    [
      "Selling as a hobby, not for profit",
      "The income goes on Schedule 1, line 8j (activity not engaged in for profit), and the IRS says the expenses of a hobby can no longer be deducted.",
      "Nothing to Schedule C.",
    ],
    [
      "Buying to resell, or selling as a business",
      "Business income on Schedule C: gross sales on line 1, the platform's fees and your other costs as deductions, and what the items cost you through cost of goods sold.",
      `This is what ${SITE_NAME} keeps the books for.`,
    ],
  ];
  const factors = [
    "whether you run it in a businesslike way, with complete and accurate books",
    "whether you depend on the income for your living",
    "whether it has made a profit in some years",
    "the time and effort you put in, and whether you have changed methods to make it pay",
  ];
  const faqs = [
    {
      q: "Do I have to pay taxes on selling my used clothes on Poshmark or eBay?",
      a: "Not on things you sold for less than you paid for them: a personal item sold at a loss is not income, and the loss is not deductible either. A personal item sold for more than you paid is a capital gain. Buying things in order to resell them is different again; that is a business, or a hobby, and its income is reported as such.",
    },
    {
      q: "I got a 1099-K for selling personal items at a loss. What do I do?",
      a: `For 2025 returns, the Form 1040 instructions say to enter the amount in the entry space at the top of Schedule 1. If the whole box 1a was personal items sold at a loss (or sent in error), that is the whole box 1a; if only part was, only that part, and the rest is reported where it belongs. Their example: a couch bought for ${usd(ex.paid)} and sold for ${usd(ex.sold)} is ${usd(ex.sold)} in that space. Returns for 2022 to 2024 used two offsetting lines instead, 8z and 24z. You can also report the sales on Form 8949. Check the instructions for the year you are filing.`,
    },
    {
      q: "I sold personal items and resold things I bought, in the same account. Now what?",
      a: `The 1099-K adds both together. Split them in your own records: the resale side is business income on Schedule C with its fees and cost of goods; the personal side is the Schedule 1 entry (a loss) or Form 8949 (a gain). ${SITE_NAME} keeps the business side only: delete an imported sale that was a personal item, and the 1099-K check shows the gap between the form and your business books, which is the part to account for elsewhere. Which side a sale belongs on is your call or your preparer's.`,
    },
    {
      q: "Is reselling a hobby or a business?",
      a: "The IRS decides it on all the facts and circumstances, and no one factor settles it. It asks, among other things, whether the activity is run in a businesslike way with complete books, whether you depend on the income, and whether it has made a profit in some years. A business deducts its costs on Schedule C; a hobby reports its income and cannot deduct its expenses.",
    },
    {
      q: "Do I owe anything if I did not get a 1099-K?",
      a: "The form only reports payments; it does not decide what is taxable. Federal reporting starts when a platform's payments to you are over $20,000 and more than 200 transactions, some states are lower, and a platform may send one below the line. Business or hobby income is reportable whether a form comes or not; personal items sold at a loss are not income either way.",
    },
  ];
  const caseRows = cases
    .map(
      ([a, b, c]) =>
        `      <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td><td>${esc(c)}</td></tr>`,
    )
    .join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">A Form 1099-K counts payments, not profit, and it cannot tell the jacket you wore for five years from a jacket you bought to flip. What you owe depends on which one it was.</p>
  <h2>Four kinds of sale, four places on the return</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">What you sold</th><th scope="col">How it is taxed</th><th scope="col">Schedule C?</th></tr></thead>
    <tbody>
${caseRows}
    </tbody>
  </table></div>
  <h2>Personal items sold at a loss</h2>
  <p>Most things people own sell for less than they cost. That is not income, and the loss is not a deduction. The only work is when a platform sent a <a href="${href("/1099-k")}">Form 1099-K</a> for those sales: the IRS sees a payment and needs to see where it went. The <a href="${IRS_1040_INSTRUCTIONS}">2025 Instructions for Form 1040</a> say to enter the 1099-K amount for personal items sold at a loss in the entry space at the top of Schedule 1. If only part of box 1a was personal items, enter only that part.</p>
  <div class="worked">
    <p class="muted">The IRS's own example:</p>
    <table>
      <tbody>
        <tr><th scope="row">You paid for a couch</th><td>${usd(ex.paid)}</td></tr>
        <tr><th scope="row">You sold it, and box 1a reported</th><td>${usd(ex.sold)}</td></tr>
        <tr class="total"><th scope="row">Entered at the top of Schedule 1</th><td>${usd(ex.sold)}</td></tr>
      </tbody>
    </table>
    <p class="muted">The ${usd(ex.paid - ex.sold)} loss is not deducted anywhere.</p>
  </div>
  <p>For 2022 to 2024 returns the IRS asked for two offsetting entries instead, the proceeds on Schedule 1 line 8z and the same amount on line 24z (<a href="${IRS_1099K_FAQ_RECEIVED}">Form 1099-K FAQs</a>). Reporting the sales on Form 8949 is also allowed. Follow the instructions for the year you are filing.</p>
  <h2>Personal items sold at a gain</h2>
  <p>Sell something you own for more than you paid, a sneaker that rose in value or a vintage piece bought cheap years ago, and the difference is a capital gain, on Form 8949 and Schedule D. Held more than a year it is long-term. The IRS's <a href="${IRS_1099K_IN_ERROR}">guidance on 1099-Ks</a> says to count the selling and payment fees in your basis, and that a loss on another personal item does not reduce a gain. The 1099-K never knows what you paid, so the receipt or a note of it is your record. Tickets sold on StubHub or SeatGeek follow the same rules: <a href="${href("/ticket-resale-taxes")}">ticket resale taxes</a> works a season of them.</p>
  <h2>A hobby or a business</h2>
  <p>Buying stock to sell at a profit is where the question changes. The IRS looks at <a href="${IRS_HOBBY}">all the facts and circumstances</a>, with no one factor deciding, including:</p>
  ${list(factors)}
  <p>A hobby's income goes on Schedule 1, line 8j, and its expenses are not deductible. A business reports gross sales on Schedule C and deducts what it cost to make them: marketplace fees, labels, mileage, and the cost of the items that sold. For someone who sources regularly, that is usually a large difference; whether your selling is a business is for you or your preparer to decide.</p>
  <h2>Who needs ${esc(SITE_NAME)}, and who does not</h2>
  <p>If all you did this year was clear out a closet at a loss, you do not need bookkeeping software: keep a note of what you sold and roughly what you paid, and make the Schedule 1 entry. ${esc(SITE_NAME)} is for the business side. It reads each platform's own report, keeps the fees and the cost of goods, and fills a <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a>. If one account had both, delete the imported sales that were your own things; an item you pulled out of stock to keep can be marked as taken for personal use, so its cost comes off purchases on line 36 instead of being deducted. The <a href="${href("/1099-k")}">1099-K check</a> then shows the gap between box 1a and your business books.</p>
  <p class="muted">Rules from the IRS pages linked here, read through search excerpts ${esc(PERSONAL_ITEMS_CHECKED_ON)}; the reporting threshold from the <a href="${IRS_1099K_FAQ_GENERAL}">general 1099-K FAQs</a>. Where a 1099-K amount goes has changed from year to year; check the current instructions before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "personal" })}</div>`;
  const text = `# ${title}

A Form 1099-K counts payments, not profit, and cannot tell a personal item from one bought to resell.

## Four kinds of sale

${mdList(cases.map(([a, b, c]) => `${a}: ${b} ${c}`))}

## Personal items sold at a loss

Not income; the loss is not deductible. 2025 Instructions for Form 1040 (${IRS_1040_INSTRUCTIONS}): enter the 1099-K amount for personal items sold at a loss in the entry space at the top of Schedule 1 (only the part of box 1a that was). IRS example: a couch bought for ${usd(ex.paid)} and sold for ${usd(ex.sold)}; enter ${usd(ex.sold)}. 2022 to 2024 returns used Schedule 1 lines 8z and 24z (${IRS_1099K_FAQ_RECEIVED}). Form 8949 is also allowed.

## Personal items sold at a gain

Capital gain on Form 8949 and Schedule D; long-term if held more than a year; fees count in basis; personal losses do not offset it (${IRS_1099K_IN_ERROR}).

## A hobby or a business

All facts and circumstances, no one factor deciding (${IRS_HOBBY}):

${mdList(factors)}

Hobby income: Schedule 1 line 8j, expenses not deductible. Business: Schedule C, fees and cost of goods deducted.

## ${SITE_NAME}

For the business side only. Delete imported sales that were personal items; mark an item taken out of stock for personal use (its cost comes off line 36); the 1099-K check shows the gap between box 1a and the business books. Read through search excerpts of the IRS pages ${PERSONAL_ITEMS_CHECKED_ON}; threshold from ${IRS_1099K_FAQ_GENERAL}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Personal items or a business", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /facebook-marketplace-taxes: the search a reseller's local sales bring on ("do I pay tax on Facebook
// Marketplace sales?"). Facebook's own pages were read through search-engine excerpts on 2026-11-28
// (facebook.com is not reachable from the build environment): the Marketplace seller protection policy
// (a 10% selling fee per transaction on shipped checkout orders, $0.80 minimum, figured on the whole
// amount including shipping and applicable taxes; local pickup has no fee) and the Commerce Manager page
// on marketplace facilitator states (Facebook collects and remits the tax on checkout sales there). Older
// Commerce Manager pages still show 5% and $0.40; the policy page is the current one. The 1099-K threshold
// is the IRS general FAQ the other pages cite. The example's figures are invented and labelled so;
// test/site.test.mjs holds the arithmetic.
export const FACEBOOK_CHECKED_ON = "2026-11-28";
export const FACEBOOK_FEE = { rate: 0.1, minimumCents: 80 };
export const FACEBOOK_EXAMPLE = [
  { what: "Denim jacket, shipped, $40 plus $8 shipping", orderCents: 4800 },
  { what: "Paperback, shipped, $5 plus $1 shipping", orderCents: 600 },
];
/** Facebook's selling fee on a shipped checkout order of `orderCents` (the whole amount, before rounding rules we cannot see). */
export function facebookFeeCents(orderCents, fee = FACEBOOK_FEE) {
  return Math.max(Math.round(orderCents * fee.rate), fee.minimumCents);
}
const META_SELLER_POLICY = "https://www.facebook.com/legal/merchant_policies";
const META_MPF_STATES = "https://www.facebook.com/business/help/225860631518504";
const META_SELLER_POLICY_QUOTE =
  "The Selling Fee will be calculated based on the entire amount of the transaction (including the sale price(s) of good(s), any shipping fees and Applicable Taxes).";

function facebookMarketplace() {
  const path = "/facebook-marketplace-taxes";
  const title = "Facebook Marketplace taxes for resellers";
  const description =
    "Do you pay tax on Facebook Marketplace sales? Local pickup or shipped, who sends a 1099-K, the 10% fee on shipped orders, and keeping the books for both.";
  const cents = (c) => `$${(c / 100).toFixed(2)}`;
  const rows = FACEBOOK_EXAMPLE.map((r) => ({ ...r, feeCents: facebookFeeCents(r.orderCents) }));
  const ways = [
    [
      "Local pickup, paid in cash",
      "Facebook takes no fee and never touches the money. No platform reports the sale.",
      "Type the sale in: date, item, what the buyer paid.",
    ],
    [
      "Local pickup, paid by Venmo, PayPal or Cash App",
      "No Facebook fee. The payment app moved the money, so any Form 1099-K for it comes from that app, not from Facebook.",
      "Import the app's statement; do not also type the sale in.",
    ],
    [
      "Local pickup, paid by Zelle or a bank transfer",
      "No Facebook fee. The deposit is on your bank statement and nowhere else.",
      "Type the sale in; the bank statement check totals the deposits that name no platform, so a missed one shows.",
    ],
    [
      "Shipped, paid through Facebook checkout",
      "Facebook keeps a 10% selling fee (at least $0.80) and pays you the rest, so for these sales Facebook is the payment platform.",
      "Type the sale in with the selling fee and the postage you paid.",
    ],
  ];
  const faqs = [
    {
      q: "Do I have to pay taxes on Facebook Marketplace sales?",
      a: "It depends on what you sold, not on the site. Your own things sold for less than you paid are not income. Things you bought to resell are business (or hobby) income, whether the buyer paid in cash, by an app or through Facebook checkout, and whether or not any form arrives.",
    },
    {
      q: "Does Facebook Marketplace report my sales to the IRS?",
      a: "Facebook can only report money it handled, which means shipped orders paid through its checkout. A Form 1099-K is filed when a platform's payments to you for the year are over $20,000 and more than 200 transactions; some states are lower, and a platform may send one below the line. Local pickups paid in cash or by a payment app are not Facebook's to report; a payment app reports its own payments under the same rules.",
    },
    {
      q: "What does Facebook charge to sell?",
      a: `Local pickup is free. On shipped orders paid through checkout, Facebook's seller policy sets a selling fee of 10% per transaction with a $0.80 minimum, figured on the whole amount: “${META_SELLER_POLICY_QUOTE}” The fee is a business expense; on the Schedule C worksheet it sits with the other platform fees.`,
    },
    {
      q: "Do I charge sales tax on Facebook Marketplace?",
      a: "On shipped checkout orders to a marketplace facilitator state, Facebook says it collects and remits the tax for you. A local sale is a sale you made yourself, so whether tax is due on it is your state's rule, the same as at a flea market.",
    },
    {
      q: "The buyer paid by Venmo and I typed the sale in too. Is it counted twice?",
      a: `It would be. In ${SITE_NAME}, a sale paid by Venmo, PayPal or Cash App comes in from that app's statement, so leave it out of the typed-in sales; type in only what no statement covers: cash, Zelle, and Facebook checkout orders.`,
    },
  ];
  const wayRows = ways
    .map(
      ([a, b, c]) =>
        `      <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td><td>${esc(c)}</td></tr>`,
    )
    .join("\n");
  const exRows = rows
    .map(
      (r) =>
        `        <tr><th scope="row">${esc(r.what)}</th><td>${cents(r.orderCents)}</td><td>${cents(r.feeCents)}</td><td>${cents(r.orderCents - r.feeCents)}</td></tr>`,
    )
    .join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Facebook Marketplace is where many resellers sell the bulky, the local and the cheap. The tax rules are the same as anywhere else; what changes is who handled the money, and so what paper you get.</p>
  <h2>Four ways a Marketplace sale gets paid</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">How it sold</th><th scope="col">Fees and forms</th><th scope="col">In ${esc(SITE_NAME)}</th></tr></thead>
    <tbody>
${wayRows}
    </tbody>
  </table></div>
  <h2>Is it taxable?</h2>
  <p>The site does not decide it; what you sold does. Clearing out your own things at a loss is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Buying furniture, tools or clothes to flip is business or hobby income, and a cash sale counts the same as a sale paid by app. A business reports gross sales on Schedule C and deducts what made them: the selling fee, postage, <a href="${href("/mileage-deduction")}">the miles</a> to pick up stock and to meet buyers, and the <a href="${href("/cost-of-goods-sold")}">cost of the items</a> that sold.</p>
  <h2>Who sends a 1099-K</h2>
  <p>Only a platform that paid you can report the payment. For a pickup paid in cash, nobody does. For a pickup paid through a payment app, the app does, under the same <a href="${IRS_1099K_FAQ_GENERAL}">federal rule</a> as any platform: payments over $20,000 and more than 200 transactions in the year (some states are lower, and a form can come below the line). For shipped orders paid through checkout, Facebook paid you, so any form for those comes from Facebook. Selling on several apps can mean several forms, each counting only its own payments, or none at all; the books have to hold every sale either way. When a form does come, <a href="${href("/1099-k")}">box 1a counts gross payments</a>, before fees and refunds.</p>
  <h2>The fee on shipped orders</h2>
  <p>Facebook's <a href="${META_SELLER_POLICY}">Marketplace seller policy</a> sets a selling fee of 10% per transaction, at least $0.80, on shipped checkout orders, figured on the whole amount: &ldquo;${esc(META_SELLER_POLICY_QUOTE)}&rdquo; Local pickup has no fee. Some older Facebook help pages still show 5% and $0.40; the policy is the current figure.</p>
  <div class="worked">
    <p class="muted">Two invented orders, with no sales tax on them, to show the minimum at work:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Order</th><th scope="col">Buyer paid</th><th scope="col">Selling fee</th><th scope="col">Before postage</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p class="muted">10% of ${cents(rows[1].orderCents)} is ${cents(Math.round(rows[1].orderCents * FACEBOOK_FEE.rate))}, under the minimum, so the fee is ${cents(FACEBOOK_FEE.minimumCents)}. On a taxed order the fee is figured on the tax as well. Your payout statement shows the fee actually charged; use that.</p>
  </div>
  <h2>Sales tax</h2>
  <p>Facebook's <a href="${META_MPF_STATES}">page on marketplace facilitator states</a> says that in those states it collects and remits the tax on checkout sales, so that tax is not yours to report. A local pickup is a sale you made yourself; whether tax is due on it is your state's rule. More in <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Facebook has no sales report to import, so its sales are typed in on the Imports page as sales made off the marketplaces: the date, what sold, what the buyer paid (and any shipping they paid), the fee kept and the postage. Pick the item from your stock and its cost moves to cost of goods sold. Sales paid by <a href="${href("/platforms/venmo")}">Venmo</a>, <a href="${href("/platforms/paypal")}">PayPal</a> or <a href="${href("/platforms/cash-app")}">Cash App</a> come in from those apps' statements instead, so type in only what no statement covers. Then &ldquo;Did I import everything?&rdquo; sets your bank statement's deposits against the payouts the books expect and totals the money that names no platform; if some of that is sales (Zelle, cash paid in), those are the sales still to type in. Typed-in sales count toward the free plan's monthly orders but not toward its one platform.</p>
  <p class="muted">Facebook's figures are from its seller policy and Commerce Manager help, read through search excerpts ${esc(FACEBOOK_CHECKED_ON)}; Facebook changes its fees, so check the policy before relying on them. The 1099-K threshold is from the <a href="${IRS_1099K_FAQ_GENERAL}">IRS general FAQs</a>.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "fbm" })}</div>`;
  const text = `# ${title}

The tax rules for Facebook Marketplace are the same as anywhere else; what changes is who handled the money.

## Four ways a Marketplace sale gets paid

${mdList(ways.map(([a, b, c]) => `${a}: ${b} ${SITE_NAME}: ${c}`))}

## Is it taxable?

Personal items sold at a loss are not income. Items bought to resell are business or hobby income, cash or app alike. A business reports gross sales on Schedule C and deducts the selling fee, postage, mileage and cost of goods.

## Who sends a 1099-K

Only the platform that paid you: nobody for cash, the payment app for app payments, Facebook for shipped checkout orders. Federal threshold: over $20,000 and more than 200 transactions (${IRS_1099K_FAQ_GENERAL}); some states are lower.

## The fee on shipped orders

10% per transaction, $0.80 minimum, on the whole amount including shipping and taxes (${META_SELLER_POLICY}). Local pickup: no fee. Invented examples: ${rows.map((r) => `${r.what}: fee ${cents(r.feeCents)}, ${cents(r.orderCents - r.feeCents)} before postage`).join("; ")}.

## Sales tax

Facebook collects and remits on checkout sales in marketplace facilitator states (${META_MPF_STATES}). Local sales follow your state's rule.

## In ${SITE_NAME}

Facebook sales are typed in as sales made off the marketplaces, with the fee and postage; Venmo, PayPal and Cash App payments import from their statements, so type in only what no statement covers. The bank statement check totals deposits that name no platform. Read through search excerpts ${FACEBOOK_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Facebook Marketplace taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /storage-unit-taxes: the search a storage-unit, pallet or bins flipper makes ("storage unit flipping
// taxes", "how to calculate cost basis of a storage unit", "liquidation pallet taxes"). The one question
// these sellers have that others do not is how one price paid for a whole unit becomes a cost per item.
// Treas. Reg. § 1.61-6(a)'s phrase was read through search-engine excerpts on 2026-11-29 (ecfr.gov and
// law.cornell.edu are not reachable from the build environment). The unit is invented and labelled so;
// test/storage-unit-taxes.test.mjs runs both splits through the app's own allocateLotCost
// (apps/seller-books/src/worker/services/books/lots.ts), so the page and the lot page cannot drift apart.
export const STORAGE_UNIT_CHECKED_ON = "2026-11-29";
export const REG_161_6_URL =
  "https://www.ecfr.gov/current/title-26/chapter-I/subchapter-A/part-1/subject-group-ECFR064ad1fa7d3cb20/section-1.61-6";
export const REG_161_6_QUOTE = "equitably apportioned among the several parts";
/** One invented storage unit, won at auction, with what the seller expects each item to sell for. */
export const STORAGE_UNIT_EXAMPLE = {
  bidCents: 40000,
  premiumCents: 4000,
  items: [
    { id: "dining", title: "Oak dining set", expectedCents: 30000, soldCents: 28000 },
    { id: "tools", title: "Rolling tool chest", expectedCents: 15000, soldCents: null },
    { id: "records", title: "Box of records", expectedCents: 10000, soldCents: 9000 },
    { id: "lamp", title: "Floor lamp", expectedCents: 2500, soldCents: null },
    { id: "kitchen", title: "Box of kitchenware", expectedCents: 2500, soldCents: null },
  ],
};

/**
 * A lot's cost split over its items, worked here without the app: "even" gives leftover cents to the first
 * items, "value" splits in proportion to expected price with leftover cents to the largest remainders
 * (ties to the earlier item). The test checks both against the app's allocateLotCost.
 */
export function splitLot(totalCents, items, split) {
  if (split === "even") {
    const base = Math.floor(totalCents / items.length);
    let extra = totalCents - base * items.length;
    return items.map((i) => ({ id: i.id, cents: base + (extra-- > 0 ? 1 : 0) }));
  }
  const sum = items.reduce((s, i) => s + i.expectedCents, 0);
  const parts = items.map((i, k) => ({
    id: i.id,
    k,
    cents: Math.floor((totalCents * i.expectedCents) / sum),
    rem: (totalCents * i.expectedCents) % sum,
  }));
  let extra = totalCents - parts.reduce((s, p) => s + p.cents, 0);
  for (const p of [...parts].sort((a, b) => b.rem - a.rem || a.k - b.k)) {
    if (extra-- <= 0) break;
    p.cents += 1;
  }
  return parts.map(({ id, cents }) => ({ id, cents }));
}

/** The year's figures under one split: cost of goods sold for the items that sold, the rest in stock. */
export function storageUnitYear(split, ex = STORAGE_UNIT_EXAMPLE) {
  const lotCents = ex.bidCents + ex.premiumCents;
  const shares = splitLot(lotCents, ex.items, split);
  const share = (id) => shares.find((s) => s.id === id).cents;
  const sold = ex.items.filter((i) => i.soldCents != null);
  const salesCents = sold.reduce((s, i) => s + i.soldCents, 0);
  const cogsCents = sold.reduce((s, i) => s + share(i.id), 0);
  return {
    lotCents,
    shares,
    salesCents,
    cogsCents,
    grossProfitCents: salesCents - cogsCents,
    closingCents: lotCents - cogsCents,
  };
}

function storageUnitTaxes() {
  const path = "/storage-unit-taxes";
  const title = "Storage unit and pallet flipping taxes";
  const description =
    "One price for a whole storage unit, pallet or bin haul: how it becomes a cost per item, why the split moves profit between years, and a unit worked both ways.";
  const cents = (c) =>
    `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const ex = STORAGE_UNIT_EXAMPLE;
  const even = storageUnitYear("even", ex);
  const value = storageUnitYear("value", ex);
  const shareOf = (y, id) => y.shares.find((s) => s.id === id).cents;
  const dining = ex.items[0];
  const faqs = [
    {
      q: "Do I have to pay taxes on flipping storage units?",
      a: "On the profit, yes, if you buy units to resell what is in them: that is a business (or, rarely, a hobby), and its sales go on Schedule C whether or not a Form 1099-K arrives. Profit is the sales less what the items cost you, the fees, the labels and the other costs of the business. Items from a unit that you keep for yourself are not part of it.",
    },
    {
      q: "What is my cost basis in a storage unit I won at auction?",
      a: "What you paid for the unit: the winning bid plus the buyer's premium, and any sales tax the auction charged you. A cleaning deposit you get back when the unit is empty is not a cost. That one figure is then shared over the items you sell or keep in stock.",
    },
    {
      q: "Do I have to split the cost evenly over every item?",
      a: `No rule says evenly. The general rule for selling part of something bought for one price, in Treas. Reg. § 1.61-6(a), is that its cost is “${REG_161_6_QUOTE}”. Splitting by what each item is expected to sell for is the common reading of “equitably”; an even split is simpler and can be fine for a box of near-identical things. Pick one per lot, write down why, and keep to it. Which suits a particular lot is for you or your tax preparer.`,
    },
    {
      q: "Does the split change how much tax I pay?",
      a: `Over the life of the lot, not the total: once every item has sold, the shares add up to the same cost either way. It changes which year the profit lands in. In the unit above, an even split shows ${cents(even.grossProfitCents)} of profit this year and a split by value ${cents(value.grossProfitCents)}, because the dining set that sold carries more of the cost.`,
    },
    {
      q: "What about pallets from a liquidation site, or the Goodwill bins?",
      a: "The same rule. A pallet is one lot at its invoice price plus the freight you paid to get it; a bins trip paid by the pound is one lot at the receipt total. A pallet's manifest lists retail prices well above what the items sell for, but the split by value only uses their proportions, so a manifest's retail prices give the same shares as any fixed fraction of them.",
    },
    {
      q: "What do I do with the things in the unit that are junk?",
      a: `In ${SITE_NAME}, an item you never add to the lot takes no share, so the cost rides on the items you do add. Whether to list worthless items, and how to treat things you donate, is a question for your preparer. Dump fees and a truck rental are costs of the business too: put each one either in the lot's cost or on an expense line, not both.`,
    },
  ];
  const rows = ex.items
    .map(
      (i) =>
        `        <tr><th scope="row">${esc(i.title)}</th><td>${cents(i.expectedCents)}</td><td>${cents(shareOf(even, i.id))}</td><td>${cents(shareOf(value, i.id))}</td><td>${i.soldCents == null ? "in stock" : `sold, ${cents(i.soldCents)}`}</td></tr>`,
    )
    .join("\n");
  const yearRow = (label, k) =>
    `        <tr><th scope="row">${esc(label)}</th><td>${cents(even[k])}</td><td>${cents(value[k])}</td></tr>`;
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">A storage unit is bought for one price, sight mostly unseen, and comes out as a dining set, a tool chest, records and boxes of odds and ends that sell over months. The tax question every unit raises, and a marketplace's sales report never answers, is what each of those things cost you.</p>
  <h2>Is it taxable?</h2>
  <p>Buying units, pallets or bins to resell what is in them is a business, and its profit is taxable whether or not a <a href="${href("/1099-k")}">Form 1099-K</a> arrives. Sales go on <a href="${href("/schedule-c-worksheet")}">Schedule C</a> line 1, the marketplace fees and labels on their own lines (<a href="${href("/reseller-tax-deductions")}">which line each goes on</a>), and what the items cost through <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>, but only as each item sells. Things from a unit you keep for yourself are not stock.</p>
  <h2>What the unit cost</h2>
  <p>The winning bid, plus the buyer's premium, plus any sales tax the auction charged you (with a resale certificate you may not have paid it: see <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>). A cleaning deposit you get back is not a cost. For a liquidation pallet, the invoice plus the freight you paid; for a bins trip, the receipt. Keep the auction's receipt or invoice with the lot: it is the only record of what you paid.</p>
  <h2>One price, many items</h2>
  <p>Cost of goods needs a cost for each item that sells and each item left at year end, but the unit had one price. The general rule for selling part of something bought whole, <a href="${REG_161_6_URL}">Treas. Reg. &sect; 1.61-6(a)</a>, is that its cost is &ldquo;${esc(REG_161_6_QUOTE)}&rdquo;. It does not say evenly. Two ways sellers do it:</p>
  <ul>
    <li><strong>Evenly</strong>: the cost divided by the number of items. Simple, and fair for a box of near-identical things.</li>
    <li><strong>By expected price</strong>: each item takes the share of the cost that its expected price is of the whole unit's. One valuable piece carries most of the cost, as it carried most of the bid.</li>
  </ul>
  <p>Which suits a lot is your call or your preparer's; write it down and keep to it.</p>
  <h2>One unit, worked both ways</h2>
  <div class="worked">
    <p class="muted">An invented unit: a ${cents(ex.bidCents)} winning bid and a ${cents(ex.premiumCents)} buyer's premium, ${cents(even.lotCents)} in all, holding five things worth listing. Two sold this year.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Item</th><th scope="col">Expected price</th><th scope="col">Cost, even</th><th scope="col">Cost, by price</th><th scope="col">This year</th></tr></thead>
      <tbody>
${rows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">This year</th><th scope="col">Even</th><th scope="col">By price</th></tr></thead>
      <tbody>
${yearRow("Sales", "salesCents")}
${yearRow("Cost of goods sold", "cogsCents")}
${yearRow("Profit before fees", "grossProfitCents")}
${yearRow("Still in stock at year end (line 41)", "closingCents")}
      </tbody>
    </table></div>
  </div>
  <p>Split evenly, the ${esc(dining.title.toLowerCase())} cost ${cents(shareOf(even, dining.id))} and sold for ${cents(dining.soldCents)}, so this year shows ${cents(even.grossProfitCents)} of profit, and ${cents(even.closingCents)} of cost sits on the three items left, the lamp and the kitchenware at ${cents(shareOf(even, "lamp"))} each though they are expected to sell for ${cents(ex.items[3].expectedCents)}. Split by price, it carries ${cents(shareOf(value, dining.id))}, the year shows ${cents(value.grossProfitCents)}, and the stock left is costed at ${cents(value.closingCents)}. Once everything sells, both add up to the same ${cents(even.lotCents)} of cost: the split moves profit between years, it does not make it disappear.</p>
  <h2>Pallets and bins</h2>
  <p>A liquidation pallet is one lot at its invoice price plus freight. Its manifest lists retail prices far above what anything resells for, but a split by price uses only the proportions, so typing the manifest's retail (or any fixed fraction of it) gives the same shares. Change an item's expected price when you know better and the split follows. A bins trip paid by the pound is one lot at the receipt total; if it was a mixed haul, the split by price keeps the one good jacket from costing the same as a T-shirt.</p>
  <h2>The lot in ${esc(SITE_NAME)}</h2>
  <p>On the Inventory page, &ldquo;Add a lot&rdquo; takes the unit's name, date and total cost and one item per line, with an expected price on each; lines paste straight from a spreadsheet, and a receipt photo can fill the form. Choose &ldquo;by expected price&rdquo; and the cost is shared in proportion, to the cent, adding back up to exactly what you paid; until every item has a price the lot is split evenly and says so. An item with a cost you know can take it, and the rest is shared over the others. Link each item to its sale when it sells and its share moves to cost of goods sold; the stock report shows how much of each lot's cost has come back and <a href="${href("/reseller-sell-through-rate")}">how fast it sells</a>. The figures above are that split.</p>
  <p class="muted">The regulation's wording was read through search excerpts ${esc(STORAGE_UNIT_CHECKED_ON)}; check the text before relying on it. The unit above is invented.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "storage-unit" })}</div>`;
  const text = `# ${title}

A storage unit, pallet or bins haul is bought for one price and sold item by item. The question it raises is what each item cost.

## Is it taxable?

Buying to resell is a business: sales on Schedule C line 1, fees on their own lines, the items' cost through cost of goods sold as each sells.

## What the unit cost

Winning bid plus buyer's premium plus any sales tax charged; a refundable cleaning deposit is not a cost. A pallet: invoice plus freight. Bins: the receipt.

## One price, many items

Treas. Reg. § 1.61-6(a) (${REG_161_6_URL}): the cost is "${REG_161_6_QUOTE}". Evenly, or by expected price; which suits a lot is for you or your preparer.

## Worked both ways

Invented unit: ${cents(ex.bidCents)} bid + ${cents(ex.premiumCents)} premium = ${cents(even.lotCents)}.

${mdList(ex.items.map((i) => `${i.title}: expected ${cents(i.expectedCents)}; even ${cents(shareOf(even, i.id))}, by price ${cents(shareOf(value, i.id))}; ${i.soldCents == null ? "in stock" : `sold ${cents(i.soldCents)}`}.`))}

This year, even: sales ${cents(even.salesCents)}, cost of goods ${cents(even.cogsCents)}, profit before fees ${cents(even.grossProfitCents)}, in stock ${cents(even.closingCents)}. By price: cost of goods ${cents(value.cogsCents)}, profit ${cents(value.grossProfitCents)}, in stock ${cents(value.closingCents)}. Once everything sells both total ${cents(even.lotCents)}.

## In ${SITE_NAME}

"Add a lot" takes the unit's total and one item per line with an expected price; "by expected price" shares the cost in proportion, to the cent, and falls back to even until every item has a price. Regulation wording read through search excerpts ${STORAGE_UNIT_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Storage unit taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /trading-card-taxes: the search a sports-card or Pokémon-card seller makes ("do I pay taxes on selling
// sports cards?", "pokemon card taxes", "how to figure cost basis of a hobby box"). Two questions set card
// sellers apart: a collection sold off is not a business, and a sealed box, a break or a bought collection
// has one price for cards worth wildly different amounts. No new outside source: the personal-collection
// lines are the IRS pages the personal-items page already quotes, and the split is the storage-unit page's
// rule (Treas. Reg. § 1.61-6(a)). The box is invented and labelled so; test/trading-card-taxes.test.mjs
// runs it through the app's own allocateLotCost.
/** One invented hobby box, with what the seller expects each card or group of cards to sell for. */
export const CARD_BOX_EXAMPLE = {
  boxCents: 30000,
  shippingCents: 1500,
  items: [
    { id: "auto", title: "Numbered rookie autograph", expectedCents: 18000, soldCents: 17000 },
    { id: "gold", title: "Gold parallel", expectedCents: 4500, soldCents: 5000 },
    { id: "refractor", title: "Rookie refractor", expectedCents: 4500, soldCents: null },
    { id: "inserts", title: "Six inserts, as one lot", expectedCents: 2000, soldCents: null },
    { id: "base", title: "The base cards, as one lot", expectedCents: 2500, soldCents: 2200 },
  ],
};
/** One invented break: a box sold as spots, every card shipped to a spot holder the same night. */
export const CARD_BREAK_EXAMPLE = { boxCents: 30000, spots: 10, spotCents: 3600 };

/** The box's year under one split, worked with the storage-unit page's splitLot. */
export function cardBoxYear(split, ex = CARD_BOX_EXAMPLE) {
  const lotCents = ex.boxCents + ex.shippingCents;
  const shares = splitLot(lotCents, ex.items, split);
  const share = (id) => shares.find((s) => s.id === id).cents;
  const sold = ex.items.filter((i) => i.soldCents != null);
  const salesCents = sold.reduce((s, i) => s + i.soldCents, 0);
  const cogsCents = sold.reduce((s, i) => s + share(i.id), 0);
  return {
    lotCents,
    shares,
    salesCents,
    cogsCents,
    grossProfitCents: salesCents - cogsCents,
    closingCents: lotCents - cogsCents,
  };
}

/** A break: the spots are the sales and the whole box is cost of goods the night it is broken. */
export function cardBreakLines(ex = CARD_BREAK_EXAMPLE) {
  const salesCents = ex.spots * ex.spotCents;
  return { salesCents, cogsCents: ex.boxCents, grossProfitCents: salesCents - ex.boxCents };
}

function tradingCardTaxes() {
  const path = "/trading-card-taxes";
  const title = "Sports card and Pokémon card taxes";
  const description =
    "Selling your collection or flipping cards: what is taxable, where it goes, and a hobby box's cost split over its hits and its base cards, worked both ways.";
  const cents = (c) =>
    `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const ex = CARD_BOX_EXAMPLE;
  const even = cardBoxYear("even", ex);
  const value = cardBoxYear("value", ex);
  const brk = cardBreakLines();
  const shareOf = (y, id) => y.shares.find((s) => s.id === id).cents;
  const auto = ex.items[0];
  const base = ex.items[4];
  const faqs = [
    {
      q: "Do I pay taxes on selling my sports cards or Pokémon cards?",
      a: "It depends on why you had them. Cards from your own collection sold for less than you paid are not income, and the loss is not deductible. Cards from your collection sold for more than you paid are a capital gain, on Form 8949 and Schedule D. Cards bought in order to resell them are a business (or, rarely, a hobby): the profit goes on Schedule C, whether or not a Form 1099-K arrives.",
    },
    {
      q: "I got a 1099-K for selling part of my collection. Is all of it income?",
      a: "No. A 1099-K reports what buyers paid, not your profit, and it does not know what you paid for a card. For 2025 returns, the Form 1040 instructions say to enter the part that was personal items sold at a loss in the entry space at the top of Schedule 1, so it is accounted for without adding to your income. Cards that sold for more than you paid go on Form 8949 and Schedule D, with the selling and payment fees counted in your basis.",
    },
    {
      q: "How do I figure the cost of each card from a box I opened?",
      a: `The box is one lot: what you paid for it plus the shipping and any sales tax. That cost is shared over the cards you sell or keep as stock. The general rule for selling part of something bought for one price, Treas. Reg. § 1.61-6(a), is that its cost is “${REG_161_6_QUOTE}”, and for cards a split by expected price is the reading that fits: the autograph that carries the box's value carries most of its cost.`,
    },
    {
      q: "I run breaks. What is my cost of goods?",
      a: `The whole box, the night you break it, because every card in it ships to a spot holder. The spots you sold are the sales. In the invented break on this page, ${CARD_BREAK_EXAMPLE.spots} spots at ${cents(CARD_BREAK_EXAMPLE.spotCents)} are ${cents(brk.salesCents)} of sales, the ${cents(brk.cogsCents)} box is cost of goods, and the platform's fees come off on their own line. A box you buy and keep for your own collection is not part of it.`,
    },
    {
      q: "Are grading fees deductible?",
      a: "For a card you buy to resell, the grading fee and the postage to and from the grader are costs of the business. Whether one belongs in the card's cost, coming off profit the year the card sells, or on an expense line the year you pay it depends on how you keep your inventory, which is a question for your preparer. Count each fee in one place, not both. For a card in your own collection, the fee goes into its basis if you later sell it.",
    },
  ];
  const rows = ex.items
    .map(
      (i) =>
        `        <tr><th scope="row">${esc(i.title)}</th><td>${cents(i.expectedCents)}</td><td>${cents(shareOf(even, i.id))}</td><td>${cents(shareOf(value, i.id))}</td><td>${i.soldCents == null ? "in stock" : `sold, ${cents(i.soldCents)}`}</td></tr>`,
    )
    .join("\n");
  const yearRow = (label, k) =>
    `        <tr><th scope="row">${esc(label)}</th><td>${cents(even[k])}</td><td>${cents(value[k])}</td></tr>`;
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Card sellers are two different people for tax purposes, and many are both: a collector selling off cards they kept, and a flipper buying boxes, lots and singles to resell. The forms are different for each, and a sealed box raises a question a marketplace's sales report never answers: what did each card in it cost?</p>
  <h2>Your collection, or stock</h2>
  <ul>
    <li><strong>Cards you collected, sold for less than you paid:</strong> not income, and the loss is not deductible. Nothing goes on Schedule C. If a <a href="${href("/1099-k")}">Form 1099-K</a> reported the sales, the 2025 <a href="${IRS_1040_INSTRUCTIONS}">Form 1040 instructions</a> say to enter that part in the entry space at the top of Schedule 1.</li>
    <li><strong>Cards you collected, sold for more than you paid:</strong> a capital gain, on Form 8949 and Schedule D; long-term if you held the card more than a year. The IRS's <a href="${IRS_1099K_IN_ERROR}">guidance on 1099-Ks</a> says to count the selling and payment fees in your basis, and that a loss on another personal item does not reduce a gain.</li>
    <li><strong>Cards bought to resell:</strong> a business, or a <a href="${IRS_HOBBY}">hobby</a> if it is not run for profit. A business puts its sales on <a href="${href("/schedule-c-worksheet")}">Schedule C</a> line 1, the platform's fees on their own lines, and what each card cost through <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a> as it sells.</li>
  </ul>
  <p>If you do both, keep them apart from the start: the cards in your binder are not stock, and the boxes you open to sell are. <a href="${href("/personal-items-or-business")}">Personal items or a business</a> has the IRS's factors for telling which one you are.</p>
  <h2>A box is one lot</h2>
  <p>A hobby box, a blaster, a case or a collection bought from someone else has one price: what you paid, plus the shipping and any sales tax. Cost of goods needs a cost for each card that sells and each one left at year end. The general rule, <a href="${REG_161_6_URL}">Treas. Reg. &sect; 1.61-6(a)</a>, is that the cost is &ldquo;${esc(REG_161_6_QUOTE)}&rdquo;. An even split is simple, but in a box of cards the hits and the base cards are not near-identical things, so most sellers split by expected price: each card or group takes the share of the cost that its expected price is of the whole box's. Write down which you chose and keep to it.</p>
  <h2>One box, worked both ways</h2>
  <div class="worked">
    <p class="muted">An invented hobby box: ${cents(ex.boxCents)} plus ${cents(ex.shippingCents)} shipping, ${cents(even.lotCents)} in all. The seller lists the two parallels and the rookie on their own, and the inserts and the base cards as lots. Three listings sold this year.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Card</th><th scope="col">Expected price</th><th scope="col">Cost, even</th><th scope="col">Cost, by price</th><th scope="col">This year</th></tr></thead>
      <tbody>
${rows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">This year</th><th scope="col">Even</th><th scope="col">By price</th></tr></thead>
      <tbody>
${yearRow("Sales", "salesCents")}
${yearRow("Cost of goods sold", "cogsCents")}
${yearRow("Profit before fees", "grossProfitCents")}
${yearRow("Still in stock at year end (line 41)", "closingCents")}
      </tbody>
    </table></div>
  </div>
  <p>Split evenly, the ${esc(auto.title.toLowerCase())} cost ${cents(shareOf(even, auto.id))} and the base cards the same ${cents(shareOf(even, base.id))}, so the year shows ${cents(even.grossProfitCents)} of profit before fees, and the cards left in stock carry ${cents(even.closingCents)} of cost though they are expected to sell for ${cents(ex.items[2].expectedCents + ex.items[3].expectedCents)}. Split by price, the autograph carries ${cents(shareOf(value, auto.id))} and the year shows ${value.grossProfitCents < 0 ? `a loss of ${cents(-value.grossProfitCents)}` : cents(value.grossProfitCents)}: the box has not yet paid for itself, which is closer to the truth of it. Once every card sells, both add up to the same ${cents(even.lotCents)} of cost; the split moves profit between years, it does not make it disappear.</p>
  <h2>Breaks</h2>
  <p>Running a break is simpler: every card in the box ships to a spot holder, so the whole box is cost of goods the night it is broken, and the spots are the sales. An invented break: ${CARD_BREAK_EXAMPLE.spots} spots at ${cents(CARD_BREAK_EXAMPLE.spotCents)} are ${cents(brk.salesCents)} of sales against the ${cents(brk.cogsCents)} box, ${cents(brk.grossProfitCents)} before the platform's fees and the shipping. Breaks on Whatnot or TikTok Shop come through their reports: <a href="${href("/whatnot-taxes")}">Whatnot taxes</a> and <a href="${href("/tiktok-shop-taxes")}">TikTok Shop taxes</a> work one of each to Schedule C, and singles sold on eBay are on <a href="${href("/ebay-taxes")}">eBay taxes</a>.</p>
  <h2>Grading</h2>
  <p>For a card bought to resell, the grading fee and the postage to and from the grader are costs of the business. They can sit in the card's cost, coming off profit the year it sells, or on an expense line the year you pay; which your books should use depends on how you keep inventory, so ask your preparer, and count each fee in one place only. For a card in your own collection, the fee is part of its basis when you sell it.</p>
  <h2>The box in ${esc(SITE_NAME)}</h2>
  <p>On the Inventory page, &ldquo;Add a lot&rdquo; takes the box's name, date and total cost and one card or group per line, each with an expected price; lines paste straight from a spreadsheet, and a receipt photo can fill the form. Choose &ldquo;by expected price&rdquo; and the cost is shared in proportion, to the cent, adding back up to exactly what you paid. A card with a cost you know (one you bought as a single) can take it, and the rest is shared over the others. Link each card to its sale when it sells and its share moves to cost of goods sold; the stock report shows <a href="${href("/reseller-sell-through-rate")}">whether each box has paid for itself</a>. The figures above are that split.</p>
  <p class="muted">The box and the break above are invented. The rule's wording was read through search excerpts ${esc(STORAGE_UNIT_CHECKED_ON)}; check the text before relying on it.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "cards" })}</div>`;
  const text = `# ${title}

Card sellers are collectors selling off cards they kept, flippers buying to resell, or both.

## Your collection, or stock

- Collection cards sold for less than you paid: not income, loss not deductible; a 1099-K's share of them goes in the entry space at the top of Schedule 1 (2025 Form 1040 instructions, ${IRS_1040_INSTRUCTIONS}).
- Collection cards sold for more: a capital gain (Form 8949, Schedule D), long-term after a year; fees count in basis (${IRS_1099K_IN_ERROR}).
- Cards bought to resell: Schedule C, fees on their own lines, each card's cost through cost of goods sold as it sells.

## A box is one lot

Box price plus shipping and sales tax, shared over the cards. Treas. Reg. § 1.61-6(a) (${REG_161_6_URL}): "${REG_161_6_QUOTE}". By expected price suits cards, whose values differ widely.

## Worked both ways

Invented box: ${cents(ex.boxCents)} + ${cents(ex.shippingCents)} shipping = ${cents(even.lotCents)}.

${mdList(ex.items.map((i) => `${i.title}: expected ${cents(i.expectedCents)}; even ${cents(shareOf(even, i.id))}, by price ${cents(shareOf(value, i.id))}; ${i.soldCents == null ? "in stock" : `sold ${cents(i.soldCents)}`}.`))}

This year, even: sales ${cents(even.salesCents)}, cost of goods ${cents(even.cogsCents)}, profit before fees ${cents(even.grossProfitCents)}, in stock ${cents(even.closingCents)}. By price: cost of goods ${cents(value.cogsCents)}, profit ${cents(value.grossProfitCents)}, in stock ${cents(value.closingCents)}.

## Breaks

The whole box is cost of goods the night it is broken; the spots are the sales. Invented: ${CARD_BREAK_EXAMPLE.spots} spots at ${cents(CARD_BREAK_EXAMPLE.spotCents)} = ${cents(brk.salesCents)} against a ${cents(brk.cogsCents)} box, ${cents(brk.grossProfitCents)} before fees.

## Grading

A cost of the business for a card bought to resell: in the card's cost or on an expense line, depending on how you keep inventory; count it once. For a collection card, part of its basis.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Trading card taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /unsold-inventory: the search a reseller makes at year end about stock that never sold or never will ("can
// I write off unsold inventory?", "deduct inventory I donated", "damaged inventory tax deduction"). The rules
// are read from irs.gov on 2026-11-29: Publication 526 (for 2025 returns), "Inventory", on donated stock;
// Publication 334 (for 2025 returns), "Line 36", on stock taken for personal use; Publication 538 (01/2022),
// "Loss of Inventory" and subnormal goods. The year is invented and labelled so;
// test/unsold-inventory.test.mjs runs its items through the app's own buildScheduleC, so the page's Part III
// lines and the worksheet's cannot drift apart.
export const UNSOLD_CHECKED_ON = "2026-11-29";
const IRS_PUB_526 = "https://www.irs.gov/publications/p526";
const IRS_PUB_538 = "https://www.irs.gov/publications/p538";
export const PUB_526_IN_OPENING_QUOTE =
  "the amount you can deduct is the smaller of its FMV on the day you contributed it or its basis.";
export const PUB_526_REMOVE_QUOTE =
  "You must remove the amount of your charitable contribution deduction from your opening inventory.";
export const PUB_526_SAME_YEAR_QUOTE =
  "If the cost of donated inventory isn’t included in your opening inventory, the inventory’s basis is zero and you can’t claim a charitable contribution deduction.";
export const PUB_334_PERSONAL_QUOTE =
  "If you withdraw merchandise for your personal or family use, you must exclude this cost from the total amount of merchandise you bought for sale.";
export const PUB_538_LOSS_QUOTE =
  "You claim a casualty or theft loss of inventory, including items you hold for sale to customers, through the increase in the cost of goods sold by properly reporting your opening and closing inventories. You cannot claim the loss again as a casualty or theft loss.";
export const PUB_538_SUBNORMAL_QUOTE =
  "You should value these goods at their bona fide selling price minus direct cost of disposition, no matter which method you use to value the rest of your inventory.";

/**
 * One invented shop's stock for 2026: three items on hand at the start of the year, four bought during it.
 * `status` and `disposedDate` are the app's own (in_stock, sold, written_off, personal_use).
 */
export const UNSOLD_YEAR = 2026;
export const UNSOLD_EXAMPLE = [
  {
    id: "coat",
    title: "Wool coat, bought 2025",
    acquiredDate: "2025-10-04",
    costCents: 6000,
    status: "written_off",
    disposedDate: "2026-03-14",
    what: "donated to a charity shop in March",
  },
  {
    id: "lamp",
    title: "Table lamp, bought 2025",
    acquiredDate: "2025-11-20",
    costCents: 2500,
    status: "written_off",
    disposedDate: "2026-05-02",
    what: "broke on the shelf, thrown away",
  },
  {
    id: "tees",
    title: "Band tees, bought 2025",
    acquiredDate: "2025-08-30",
    costCents: 4000,
    status: "in_stock",
    disposedDate: null,
    what: "listed all year, still unsold",
  },
  {
    id: "jacket",
    title: "Rain jacket, bought 2026",
    acquiredDate: "2026-02-11",
    costCents: 3000,
    status: "personal_use",
    disposedDate: "2026-06-10",
    what: "kept to wear",
  },
  {
    id: "mixer",
    title: "Stand mixer, bought 2026",
    acquiredDate: "2026-04-18",
    costCents: 5000,
    status: "written_off",
    disposedDate: "2026-09-20",
    what: "donated in September",
  },
  {
    id: "sneakers",
    title: "Sneakers, bought 2026",
    acquiredDate: "2026-03-05",
    costCents: 8000,
    status: "sold",
    disposedDate: "2026-04-01",
    what: "sold in April",
  },
  {
    id: "lens",
    title: "Camera lens, bought 2026",
    acquiredDate: "2026-07-22",
    costCents: 12000,
    status: "in_stock",
    disposedDate: null,
    what: "still listed at year end",
  },
];

/**
 * Schedule C Part III for the invented year, worked the way the app's worksheet works it (an item is on hand at
 * a day's end when bought by then and not yet gone): 35 opening, 36 purchases less personal use, 40, 41, 42.
 * `marked: false` is the same shelf with nothing marked: every item that did not sell left as in stock.
 */
export function unsoldPartIII(items = UNSOLD_EXAMPLE, year = UNSOLD_YEAR, { marked = true } = {}) {
  const rows = marked
    ? items
    : items.map((i) =>
        i.status === "sold" ? i : { ...i, status: "in_stock", disposedDate: null },
      );
  const onHand = (i, day) =>
    i.acquiredDate <= day && !(i.status !== "in_stock" && i.disposedDate && i.disposedDate <= day);
  const inYear = (d) => d?.startsWith(`${year}-`);
  const sum = (f) => rows.filter(f).reduce((s, i) => s + i.costCents, 0);
  const line35 = sum((i) => onHand(i, `${year - 1}-12-31`));
  const purchases = sum((i) => inYear(i.acquiredDate));
  const personalUse = sum((i) => i.status === "personal_use" && inYear(i.disposedDate));
  const line36 = purchases - personalUse;
  const line40 = line35 + line36;
  const line41 = sum((i) => onHand(i, `${year}-12-31`));
  return { line35, purchases, personalUse, line36, line40, line41, line42: line40 - line41 };
}

function unsoldInventory() {
  const path = "/unsold-inventory";
  const title = "Unsold, donated or damaged inventory: what to write off";
  const description =
    "Stock that sits unsold, breaks, is donated or kept for yourself: what each does to Schedule C Part III, in the IRS's words, with one invented year worked.";
  const cents = (c) =>
    `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const y = UNSOLD_YEAR;
  const marked = unsoldPartIII();
  const unmarked = unsoldPartIII(UNSOLD_EXAMPLE, y, { marked: false });
  const item = (id) => UNSOLD_EXAMPLE.find((i) => i.id === id);
  const writtenOff = UNSOLD_EXAMPLE.filter((i) => i.status === "written_off").reduce(
    (s, i) => s + i.costCents,
    0,
  );
  const faqs = [
    {
      q: "Can I write off inventory that didn't sell?",
      a: `Not just because it didn't sell. Stock still on your shelves on December 31 is closing inventory, line 41, at what you paid, and its cost comes off your profit in the year it sells. What leaves the business without a sale is different: an item thrown away, lost, broken or donated is no longer on hand at year end, so its cost stays in cost of goods sold (line 42) and lowers your profit that year.`,
    },
    {
      q: "Can I deduct inventory I donated to charity?",
      a: `It depends on when you bought it. IRS Publication 526: for an item bought and donated in the same year, “${PUB_526_SAME_YEAR_QUOTE}” Its cost stays in cost of goods sold. For an item that was in your opening inventory, “${PUB_526_IN_OPENING_QUOTE}”, and “${PUB_526_REMOVE_QUOTE}” A charitable deduction is on Schedule A, which helps only if you itemize; count each item's cost once, in cost of goods or as a donation, never both, and ask your preparer which.`,
    },
    {
      q: "What about stock I kept for myself?",
      a: `It is not a write-off. Publication 334: “${PUB_334_PERSONAL_QUOTE}” Its cost comes off line 36, so it is neither a purchase of the business nor part of cost of goods sold.`,
    },
    {
      q: "Stock was stolen or ruined in a flood. Is that a casualty loss?",
      a: `For stock you hold for sale, Publication 538 says: “${PUB_538_LOSS_QUOTE}” Any insurance paid for it is taxable. The same section says you can choose instead to claim the loss separately as a casualty or theft loss; that is a question for your preparer.`,
    },
    {
      q: "Can I value slow, damaged or out-of-style stock below what I paid?",
      a: `Publication 538 calls goods you cannot sell at normal prices because of damage, imperfections, shop wear, changes of style or odd lots “subnormal goods”: “${PUB_538_SUBNORMAL_QUOTE}” ${SITE_NAME} keeps every item at cost; whether any of yours qualify, and what they are worth, is for your preparer.`,
    },
  ];
  const statusLabel = {
    in_stock: "in stock",
    sold: "sold",
    written_off: "written off",
    personal_use: "personal use",
  };
  const rows = UNSOLD_EXAMPLE.map(
    (i) =>
      `        <tr><th scope="row">${esc(i.title)}</th><td>${cents(i.costCents)}</td><td>${esc(i.what)}</td><td>${esc(statusLabel[i.status])}</td></tr>`,
  ).join("\n");
  const lineRow = (label, k) =>
    `        <tr><th scope="row">${esc(label)}</th><td>${cents(marked[k])}</td><td>${cents(unmarked[k])}</td></tr>`;
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Every reseller ends the year with stock that didn't sell, and most have some that never will: the lamp that broke, the bag of clothes that went to a charity shop, the jacket you kept. These are four different things on Schedule C, and only some of them lower your profit this year.</p>
  <h2>Four ways stock leaves, or doesn't</h2>
  <ul>
    <li><strong>Still on the shelf, just slow:</strong> not a write-off. It is closing inventory, <a href="${href("/cost-of-goods-sold")}">line 41</a>, at what you paid, and its cost comes off your profit the year it sells.</li>
    <li><strong>Thrown away, lost, broken or stolen:</strong> it is no longer on hand at year end, so it is not in line 41 and its cost stays in cost of goods sold, line 42. For a theft or casualty, <a href="${IRS_PUB_538}">Publication 538</a>: &ldquo;${esc(PUB_538_LOSS_QUOTE)}&rdquo; Insurance paid for it is income.</li>
    <li><strong>Donated:</strong> bought and donated the same year, its cost stays in cost of goods sold and there is no charitable deduction. From opening inventory, <a href="${IRS_PUB_526}">Publication 526</a> allows a charitable deduction of the smaller of what it was worth and what it cost, and &ldquo;${esc(PUB_526_REMOVE_QUOTE)}&rdquo; Either way, its cost counts once.</li>
    <li><strong>Kept for yourself:</strong> not a write-off. <a href="${IRS_PUB_334}">Publication 334</a>: &ldquo;${esc(PUB_334_PERSONAL_QUOTE)}&rdquo; It comes off line 36.</li>
  </ul>
  <h2>One year, worked line by line</h2>
  <div class="worked">
    <p class="muted">An invented shop's ${y}: three items on hand at the start of the year, four bought during it.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Item</th><th scope="col">Cost</th><th scope="col">What happened in ${y}</th><th scope="col">Marked as</th></tr></thead>
      <tbody>
${rows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Schedule C Part III, ${y}</th><th scope="col">Each item marked</th><th scope="col">Nothing marked</th></tr></thead>
      <tbody>
${lineRow("Line 35, inventory at beginning of year", "line35")}
${lineRow("Line 36, purchases less items withdrawn for personal use", "line36")}
${lineRow("Line 40, lines 35 to 39 added", "line40")}
${lineRow("Line 41, inventory at end of year", "line41")}
${lineRow("Line 42, cost of goods sold", "line42")}
      </tbody>
    </table></div>
  </div>
  <p>Marked as they happened, cost of goods sold is ${cents(marked.line42)}: the ${cents(item("sneakers").costCents)} sneakers that sold, plus ${cents(writtenOff)} of stock that left without a sale (the coat, the lamp and the mixer). The ${cents(item("jacket").costCents)} jacket comes off line 36, and the tees and the lens, ${cents(marked.line41)}, are next year's line 35. Left unmarked, the same shelf shows only ${cents(unmarked.line42)} of cost of goods, and line 41 reads ${cents(unmarked.line41)}, ${cents(unmarked.line41 - marked.line41)} of it stock that is not there. That stock never sells, so its cost reaches cost of goods in no later year either: until it is marked gone, it is carried from one year's line 41 to the next. A count of the shelves on December 31 is how you find it: <a href="${href("/year-end-inventory-count")}">the year-end inventory count</a> works one.</p>
  <h2>Donations, in this year</h2>
  <p>The mixer was bought and donated in ${y}, so Publication 526's rule for stock not in opening inventory applies: its ${cents(item("mixer").costCents)} stays in cost of goods sold, and there is no charitable deduction for it. The coat was in opening inventory. If the shop's owner itemizes and claims it on Schedule A, the deduction is the smaller of what the coat was worth that day and its ${cents(item("coat").costCents)} cost, and that amount comes out of line 35, so the coat is no longer in cost of goods sold. The table above takes the other reading, the coat's cost in cost of goods, which is what ${esc(SITE_NAME)}'s write-off does. Tell your preparer which items you donated and when, so the cost is counted once.</p>
  <h2>Marking it in ${esc(SITE_NAME)}</h2>
  <p>On the Inventory page, each item in stock has &ldquo;Write off&rdquo; and &ldquo;Personal use&rdquo;; either takes it out of stock on the day you choose, and either can be undone. A stock count does it for a whole shelf at once: tick what you find, and what is missing leaves inventory on the count's date, as written off (&ldquo;lost, damaged, thrown away or donated&rdquo;) or taken for personal use. The <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a> then puts personal use on line 36 and leaves written-off items out of line 41, as in the table above. An item marked gone with no date is treated as still on hand, with a warning.</p>
  <p>&ldquo;Donated&rdquo; on an item writes it off on the day you gave it and keeps what it was worth then. The worksheet lists each donation under Part III with its cost, its value and the most a charitable deduction can be: the smaller of value and cost for stock from opening inventory, nothing for stock bought the same year. It leaves line 35 alone, since only you know whether you will itemize, and says so when a donation came from opening inventory; the CSV and PDF carry the same list for your preparer.</p>
  <p class="muted">The year above is invented. The IRS wording was read from irs.gov ${esc(UNSOLD_CHECKED_ON)}: Publications 526 and 334 for 2025 returns, Publication 538 (revised January 2022). Check the current editions before relying on it.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "unsold" })}</div>`;
  const text = `# ${title}

Stock that didn't sell, broke, was donated or kept: four different things on Schedule C Part III.

## Four ways stock leaves, or doesn't

- Still on the shelf: not a write-off. Closing inventory (line 41) at cost; its cost comes off profit the year it sells.
- Thrown away, lost, broken or stolen: not on hand at year end, so its cost stays in cost of goods sold (line 42). Publication 538 (${IRS_PUB_538}): "${PUB_538_LOSS_QUOTE}"
- Donated: Publication 526 (${IRS_PUB_526}). Bought and donated the same year: "${PUB_526_SAME_YEAR_QUOTE}" From opening inventory, "${PUB_526_IN_OPENING_QUOTE}"; and "${PUB_526_REMOVE_QUOTE}"
- Kept for yourself: Publication 334 (${IRS_PUB_334}): "${PUB_334_PERSONAL_QUOTE}" It comes off line 36.

In the app, "Donated" on an item writes it off with the day and its value; the Schedule C worksheet lists each donation with the smaller of value and cost (opening inventory) or nothing (bought the same year), and leaves line 35 for you and your preparer.

## One invented year (${y})

${mdList(UNSOLD_EXAMPLE.map((i) => `${i.title}: ${cents(i.costCents)}, ${i.what} (${statusLabel[i.status]}).`))}

Each item marked: line 35 ${cents(marked.line35)}, line 36 ${cents(marked.line36)}, line 40 ${cents(marked.line40)}, line 41 ${cents(marked.line41)}, line 42 ${cents(marked.line42)}.
Nothing marked: line 35 ${cents(unmarked.line35)}, line 36 ${cents(unmarked.line36)}, line 40 ${cents(unmarked.line40)}, line 41 ${cents(unmarked.line41)}, line 42 ${cents(unmarked.line42)}. Stock that is not there is carried in line 41 until it is marked gone.

## Subnormal goods

Publication 538: "${PUB_538_SUBNORMAL_QUOTE}" ${SITE_NAME} keeps items at cost.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Unsold inventory", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /zelle-taxes: the search a reseller paid by Zelle makes ("does Zelle report to the IRS?", "do I pay taxes
// on Zelle payments?"). Zelle's FAQ answer "Does Zelle® report how much money I receive to the IRS?" was read
// through search-engine excerpts on 2026-11-29 (zellepay.com and zelle.com are not reachable from the build
// environment); the three sentences quoted are its wording as the excerpts gave it. The IRS lines are the
// ones the PayPal page already quotes ("Understanding your Form 1099-K", read 2026-11-28). The worked example
// is invented and labelled so; test/zelle-taxes.test.mjs runs it through the app's own deposit check
// (apps/seller-books/src/shared/reconcile-payouts.ts) at each of its three steps.
export const ZELLE_CHECKED_ON = "2026-11-29";
export const ZELLE_FAQ_URL = "https://www.zellepay.com/node/11666";
// A fragment of the FAQ's first sentence, word for word; the rest of that sentence names the old $600
// line, which the site never repeats (the federal line is $20,000 and 200 transactions).
export const ZELLE_NO_REPORT_QUOTE =
  "does not report any transactions made on the Zelle Network® to the IRS";
export const ZELLE_LAW_QUOTE =
  "The law requiring certain payment networks to provide forms 1099K for information reporting does not apply to the Zelle Network®.";
export const ZELLE_YOUR_JOB_QUOTE =
  "If payments you receive on the Zelle Network® are taxable, it is your responsibility to report them to the IRS.";
/**
 * One invented September: a reseller's bank statement and the books before the check. Step 1 runs the
 * check as is; step 2 unticks the roommate's share of the bills; step 3 adds the lamp as a typed-in sale.
 */
export const ZELLE_EXAMPLE = {
  from: "2026-09-01",
  to: "2026-09-30",
  deposits: [
    { line: 2, date: "2026-09-05", description: "ZELLE FROM DRESSER BUYER", amountCents: 4500 },
    { line: 4, date: "2026-09-09", description: "EBAY COMMERCE PAYOUT", amountCents: 16300 },
    { line: 6, date: "2026-09-12", description: "ZELLE FROM ROOMMATE", amountCents: 6000 },
    { line: 8, date: "2026-09-19", description: "ZELLE FROM LAMP BUYER", amountCents: 2500 },
  ],
  books: [
    {
      platform: "ebay",
      month: "2026-09",
      orders: 5,
      revenueCents: 20000,
      feesCents: 2700,
      postageCents: 1000,
    },
    {
      platform: "direct",
      month: "2026-09",
      orders: 1,
      revenueCents: 4500,
      feesCents: 0,
      postageCents: 0,
    },
  ],
  /** Step 2: the roommate's line, unticked as not a sale. */
  notASale: 6,
  /** Step 3: the lamp, typed in as a sale made off the marketplaces. */
  lampCents: 2500,
};
/** The example's three steps, worked here without the app; the test checks them against the app's check. */
export function zelleExampleSteps(ex = ZELLE_EXAMPLE) {
  const zelle = (excluded) =>
    ex.deposits.filter((d) => /\bZELLE\b/.test(d.description) && !excluded.includes(d.line));
  const step = (excluded, directCents) => {
    const zelleCents = zelle(excluded).reduce((s, d) => s + d.amountCents, 0);
    return {
      zelleCents,
      zelleCount: zelle(excluded).length,
      directSalesCents: directCents,
      uncoveredCents: Math.max(0, zelleCents - directCents),
    };
  };
  const typed = ex.books.find((b) => b.platform === "direct").revenueCents;
  return [step([], typed), step([ex.notASale], typed), step([ex.notASale], typed + ex.lampCents)];
}

function zelleTaxes() {
  const path = "/zelle-taxes";
  const title = "Zelle taxes for resellers";
  const description =
    "Does Zelle report to the IRS? No, and it sends no 1099-K, but a sale paid by Zelle is still income. How to find every Zelle sale on a bank statement.";
  const cents = (c) => `$${(c / 100).toFixed(2)}`;
  const ex = ZELLE_EXAMPLE;
  const [s1, s2, s3] = zelleExampleSteps(ex);
  const dep = (line) => ex.deposits.find((d) => d.line === line);
  const roommate = dep(ex.notASale);
  const lamp = dep(8);
  const ebay = ex.books.find((b) => b.platform === "ebay");
  const ebayExpected = ebay.revenueCents - ebay.feesCents - ebay.postageCents;
  const faqs = [
    {
      q: "Does Zelle report payments to the IRS?",
      a: `No. Zelle's FAQ says Zelle “${ZELLE_NO_REPORT_QUOTE}”, and that “${ZELLE_LAW_QUOTE}” So there is no Form 1099-K for Zelle payments, at any amount.`,
    },
    {
      q: "Do I have to pay taxes on money I get through Zelle?",
      a: `Only on the part that is income. Zelle's FAQ: “${ZELLE_YOUR_JOB_QUOTE}” A buyer paying for something you bought to resell is sales income, the same as a marketplace sale. A friend paying back their half of dinner is not: the IRS says “${IRS_PERSONAL_PAYMENTS_QUOTE}”`,
    },
    {
      q: "If Zelle sends no 1099-K, how would anyone know?",
      a: "That is the wrong question for your books: the income is reportable whether or not a form exists, and a form never sets what you owe. What the missing form does change is that nothing reminds you of these sales, so the bank statement is the only record. The deposit check below is how to read it.",
    },
    {
      q: "Do I need a business Zelle account?",
      a: "Not for the tax. A bank account used only for the reselling makes the books easier, because every Zelle line on it is likely a sale and nothing personal has to be sorted out, but the tax is the same either way. Whether your bank lets you take business payments on a personal profile is its terms, not a tax rule.",
    },
    {
      q: "Do I charge sales tax on a sale paid by Zelle?",
      a: "No marketplace collected it, so it is a sale you made yourself and your state's rule decides, the same as cash at a flea market.",
    },
  ];
  const stepRows = [
    ["1. Run the check", s1],
    [`2. Untick “${roommate.description}”`, s2],
    [`3. Type in the lamp, ${cents(ex.lampCents)}`, s3],
  ]
    .map(
      ([label, s]) =>
        `        <tr><th scope="row">${esc(label)}</th><td>${cents(s.zelleCents)} (${s.zelleCount})</td><td>${cents(s.directSalesCents)}</td><td>${cents(s.uncoveredCents)}</td></tr>`,
    )
    .join("\n");
  const depRows = ex.deposits
    .map(
      (d) =>
        `        <tr><th scope="row">${esc(shortDate(d.date))}</th><td>${esc(d.description)}</td><td>${cents(d.amountCents)}</td></tr>`,
    )
    .join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Zelle is how a lot of local sales get paid: a dresser picked up from the curb, a box of records at a meetup. It moves money bank to bank, sends no sales report and no tax form, and that is exactly why its sales are the easiest ones to leave out of the books.</p>
  <h2>Does Zelle report to the IRS?</h2>
  <p>No. Zelle's own <a href="${ZELLE_FAQ_URL}">FAQ answer</a> says Zelle &ldquo;${esc(ZELLE_NO_REPORT_QUOTE)}&rdquo;, at any total. It gives the reason: &ldquo;${esc(ZELLE_LAW_QUOTE)}&rdquo; Venmo, PayPal and Cash App are payment platforms that can send a <a href="${href("/1099-k")}">Form 1099-K</a>; Zelle is not one of them.</p>
  <p>The next sentence matters more: &ldquo;${esc(ZELLE_YOUR_JOB_QUOTE)}&rdquo; No form means no reminder, not no tax.</p>
  <h2>What is taxable</h2>
  <p>The same as anywhere else: it is what you sold, not how you were paid. Your own things sold for less than you paid are not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Things you bought to resell are business or hobby income. Money that is not a sale at all is not income: the IRS says &ldquo;${esc(IRS_PERSONAL_PAYMENTS_QUOTE)}&rdquo; A business reports its gross sales on <a href="${href("/schedule-c-worksheet")}">Schedule C</a>, Zelle sales included, and deducts what made them: <a href="${href("/cost-of-goods-sold")}">what the items cost</a>, <a href="${href("/mileage-deduction")}">the miles</a> to source and to meet buyers.</p>
  <h2>Finding the Zelle sales on a bank statement</h2>
  <p>A Zelle sale exists in exactly one place: a line on your bank statement, next to your marketplace payouts and whatever your friends paid you back. One invented September, four deposits:</p>
  <div class="worked">
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${depRows}
      </tbody>
    </table></div>
    <p class="muted">The books already hold September's eBay sales, which should pay out ${cents(ebayExpected)}, and one sale typed in by hand: the dresser, ${cents(ex.books.find((b) => b.platform === "direct").revenueCents)}.</p>
  </div>
  <p>The eBay payout matches its sales. The three Zelle lines come to ${cents(s1.zelleCents)} against ${cents(s1.directSalesCents)} of sales typed in, so up to ${cents(s1.uncoveredCents)} of Zelle money has no sale behind it in the books. Two things close that gap, and you need both:</p>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Step</th><th scope="col">Zelle in</th><th scope="col">Sales typed in</th><th scope="col">Not covered</th></tr></thead>
    <tbody>
${stepRows}
    </tbody>
  </table></div>
  <p>The ${cents(roommate.amountCents)} from the roommate was their share of the bills: not a sale, so it is unticked and drops out. The ${cents(lamp.amountCents)} &ldquo;${esc(lamp.description)}&rdquo; was a sale nobody typed in; once it is in the books, with the lamp's cost moved to cost of goods sold, nothing is left uncovered. Typed-in sales can also be cash sales, so a month where they run above the Zelle total proves nothing and is not flagged; only Zelle money above them is.</p>
  <h2>The check in ${esc(SITE_NAME)}</h2>
  <p>On the Imports page, &ldquo;Did I import everything?&rdquo; reads the CSV of your bank account (every US bank offers one). Deposits that name a marketplace are set against the payouts your books expect (<a href="${href("/reconcile-payouts")}">how that part works</a>). Deposits with Zelle in the description are set against the sales you typed in as sales made off the marketplaces, month by month, and each month with Zelle money above them is named with the amount. Every deposit that names no platform is listed with a tick box, so the roommate, the refund and the birthday money can be unticked. The statement is read to make the comparison and is not saved.</p>
  <p>Zelle sales are typed in on the Imports page: the date, what sold, what the buyer paid. Pick the item from your stock and its cost moves to cost of goods sold. Sales paid by <a href="${href("/venmo-taxes")}">Venmo</a>, <a href="${href("/paypal-taxes")}">PayPal</a> or <a href="${href("/cash-app-taxes")}">Cash App</a> import from those apps' statements instead, and <a href="${href("/facebook-marketplace-taxes")}">Facebook Marketplace</a> pickups paid by Zelle are typed in the same way as any other.</p>
  <h2>Sales tax</h2>
  <p>Nobody collected tax on a Zelle sale for you. It is a sale you made yourself, and whether tax was due on it is your state's rule. If you charged it, ${esc(SITE_NAME)} keeps it apart from your sales as tax you collected, by month, for your state return. More in <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <p class="muted">Zelle's wording is from its FAQ answer &ldquo;Does Zelle&reg; report how much money I receive to the IRS?&rdquo;, read through search excerpts ${esc(ZELLE_CHECKED_ON)}; check the page before relying on it. The IRS wording is from &ldquo;Understanding your Form 1099-K&rdquo;. The September above is invented.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "zelle" })}</div>`;
  const text = `# ${title}

Zelle moves money bank to bank and sends no sales report and no tax form, so its sales are the easiest ones to leave out of the books.

## Does Zelle report to the IRS?

No. Zelle's FAQ (${ZELLE_FAQ_URL}) says Zelle "${ZELLE_NO_REPORT_QUOTE}", and "${ZELLE_LAW_QUOTE}" And: "${ZELLE_YOUR_JOB_QUOTE}"

## What is taxable

What you sold decides it, not how you were paid. Personal items sold at a loss are not income; items bought to resell are. IRS: "${IRS_PERSONAL_PAYMENTS_QUOTE}"

## Finding the Zelle sales on a bank statement

Invented September: ${ex.deposits.map((d) => `${d.date} ${d.description} ${cents(d.amountCents)}`).join("; ")}. Books: eBay expects ${cents(ebayExpected)}; one sale typed in, the dresser.

${mdList([
  `Run the check: Zelle in ${cents(s1.zelleCents)}, typed in ${cents(s1.directSalesCents)}, not covered ${cents(s1.uncoveredCents)}.`,
  `Untick the roommate's ${cents(roommate.amountCents)} (not a sale): not covered ${cents(s2.uncoveredCents)}.`,
  `Type in the lamp, ${cents(ex.lampCents)}: not covered ${cents(s3.uncoveredCents)}.`,
])}

## In ${SITE_NAME}

The deposit check sets Zelle deposits against the sales typed in as made off the marketplaces, month by month, names each month with Zelle money above them, and lists every deposit that names no platform with a tick box. The statement is not saved. Zelle wording read through search excerpts ${ZELLE_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Zelle taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /poshmark-taxes: the search Poshmark sellers make ("do I have to pay taxes on Poshmark"). The worked
// example is the app's own Poshmark fixture (apps/seller-books/test/fixtures/poshmark-my-sales-report.csv,
// an invented My Sales Report) taken through the importer's arithmetic: Poshmark's fee is not a column, so
// it is Order Price - Seller Shipping Discount - Upgraded Shipping Label Fee - Texas Seller Fee Tax - Net
// Earnings (importers/poshmark.ts), the discount and label are postage (line 27a) and the fees line 10
// (services/books/schedule-c.ts). test/site.test.mjs re-reads the fixture and checks every figure.
// Poshmark's own fee article did not load on 2026-11-28 (503), so the page states no Poshmark rate as
// fact: it says what third-party pages report and that the seller's report is what counts. Sales tax:
// Poshmark's own Posh Remit release (28 Mar 2019), quoted. The 1099-K threshold: IRS general FAQs.
export const POSHMARK_CHECKED_ON = "2026-11-28";
export const POSH_REMIT_URL =
  "https://www.prnewswire.com/news-releases/poshmark-announces-posh-remit-simplifying-sales-tax-for-sellers-across-the-country-300820038.html";
export const POSH_REMIT_QUOTE =
  "calculates, collects and submits state and local sales tax on all eligible orders";
const POSHMARK_FEE_ARTICLE = "https://support.poshmark.com/s/article/297755057?language=en_US";
/** The four sold rows of the app's Poshmark fixture (the fifth, cancelled, is skipped as the importer skips it). */
export const POSHMARK_EXAMPLE = [
  {
    title: "Madewell Perry Street Tote",
    priceCents: 4800,
    discountCents: 0,
    texasCents: 0,
    netCents: 3840,
  },
  {
    title: "J.Crew sweater (bundle)",
    priceCents: 3000,
    discountCents: 199,
    texasCents: 0,
    netCents: 2201,
  },
  {
    title: "Gap tee (same bundle)",
    priceCents: 1000,
    discountCents: 0,
    texasCents: 0,
    netCents: 705,
  },
  { title: "Kids rain boots", priceCents: 1200, discountCents: 0, texasCents: 6, netCents: 899 },
];
/** Poshmark's fee on one row, as the importer derives it. */
export function poshmarkFeeCents(r) {
  return r.priceCents - r.discountCents - r.texasCents - r.netCents;
}
/** The example's Schedule C lines: 1 gross receipts, 10 fees (Poshmark's plus the Texas tax on it), 27a postage. */
export function poshmarkLines(rows = POSHMARK_EXAMPLE) {
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  const line1 = sum((r) => r.priceCents);
  const poshFee = sum(poshmarkFeeCents);
  const texas = sum((r) => r.texasCents);
  const line27a = sum((r) => r.discountCents);
  const net = sum((r) => r.netCents);
  return { line1, poshFee, texas, line10: poshFee + texas, line27a, net };
}

function poshmarkTaxes() {
  const path = "/poshmark-taxes";
  const title = "Poshmark taxes for resellers";
  const description =
    "Do you pay taxes on Poshmark sales? What is taxable, when Poshmark sends a 1099-K, why your earnings are not your income, and the sales tax Poshmark collects.";
  const cents = (c) => `$${(c / 100).toFixed(2)}`;
  const L = poshmarkLines();
  const faqs = [
    {
      q: "Do I have to pay taxes on Poshmark sales?",
      a: "It depends on what you sold. Your own clothes sold for less than you paid for them are not income. Things you bought to resell are business (or hobby) income, whether or not Poshmark sends you a form.",
    },
    {
      q: "Does Poshmark send a 1099-K?",
      a: "For federal reporting, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions. Some states require one at lower amounts, and a platform may send one below the line. Business income is reportable either way.",
    },
    {
      q: "Do I report the order price or my earnings?",
      a: `The order price. Poshmark pays you your earnings, the order price less its fee and any shipping discount you offered. Gross receipts start from the sale; the fee and the discount are expenses. In the example on this page, ${cents(L.net)} reached the seller's balance from ${cents(L.line1)} of sales.`,
    },
    {
      q: "Do I collect sales tax on Poshmark?",
      a: `No. Poshmark's Posh Remit, in Poshmark's words, “${POSH_REMIT_QUOTE}”, so the tax the buyer paid is not yours to report. A sale you make off Poshmark (cash at a market, a payment app) is your own, and follows your state's rule.`,
    },
    {
      q: "What is the Texas Seller Fee Tax on my report?",
      a: `A column on Poshmark's My Sales Report for some Texas sellers, a tax charged on Poshmark's fee, taken out of your earnings. ${SITE_NAME} reads it from the column and files it with Poshmark's fee as a cost of selling, so the earnings still add up.`,
    },
  ];
  const exRows = POSHMARK_EXAMPLE.map(
    (r) =>
      `        <tr><th scope="row">${esc(r.title)}</th><td>${cents(r.priceCents)}</td><td>${cents(r.discountCents)}</td><td>${cents(r.texasCents)}</td><td>${cents(r.netCents)}</td><td>${cents(poshmarkFeeCents(r))}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Poshmark pays you what is left after its fee, so the number you see is not the number you report. Here is what is taxable, who sends a form, and how one month of a Poshmark report becomes Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>Selling your own closet for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Buying to resell is business or hobby income, whatever the forms say. A business reports its gross sales on Schedule C and deducts what made them: Poshmark's fee, shipping discounts it offered, <a href="${href("/cost-of-goods-sold")}">the cost of the items</a> that sold, <a href="${href("/mileage-deduction")}">the miles</a> to source them and to the post office.</p>
  <h2>When Poshmark sends a 1099-K</h2>
  <p>Under the <a href="${IRS_1099K_FAQ_GENERAL}">IRS general FAQs</a>, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions; some states are lower, and a form can come below the line. When one comes, <a href="${href("/1099-k")}">box 1a counts gross payments</a>, before fees and refunds, so it will not match your earnings. No form does not mean no income.</p>
  <h2>Your earnings are not your income</h2>
  <p>Poshmark's My Sales Report gives each item's order price and your net earnings, but not the fee as its own figure. ${esc(SITE_NAME)} works the fee out from the report itself: order price, less the seller shipping discount, the upgraded label fee and the Texas seller fee tax, less net earnings. The buyer's shipping pays for Poshmark's label and never reaches you, so it is neither income nor your expense.</p>
  <div class="worked">
    <p class="muted">One invented month: the four sold rows of the sample report ${esc(SITE_NAME)}'s Poshmark importer is tested on (a fifth, cancelled, is skipped):</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Item</th><th scope="col">Order price</th><th scope="col">Shipping discount</th><th scope="col">Texas seller fee tax</th><th scope="col">Net earnings</th><th scope="col">Poshmark's fee (worked out)</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong>; line 10, commissions and fees, <strong>${cents(L.line10)}</strong> (${cents(L.poshFee)} of Poshmark's fee and ${cents(L.texas)} of Texas tax on it); line 27a, postage, <strong>${cents(L.line27a)}</strong> (the shipping discount). Line 1 less those two is ${cents(L.line1 - L.line10 - L.line27a)}, exactly the earnings Poshmark paid out; the items' cost comes off after that.</p>
    <p class="muted">The fees worked out here, 20% on the two items of $15 or more and $2.95 on the two under it, match the rates third-party fee pages report for Poshmark. Poshmark's own <a href="${POSHMARK_FEE_ARTICLE}">fee article</a> did not load when we checked (${esc(POSHMARK_CHECKED_ON)}), so we state no rate as Poshmark's: your report's figures are what was charged.</p>
  </div>
  <h2>Sales tax</h2>
  <p>Poshmark's <a href="${POSH_REMIT_URL}">Posh Remit announcement</a> (28 March 2019) says the service &ldquo;${esc(POSH_REMIT_QUOTE)}&rdquo;. The Sales Tax column on your report is the buyer's tax, already handled: ${esc(SITE_NAME)} keeps it out of income and out of the sales tax you collected. More in <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Request My Sales Report from your Poshmark account, import the CSV, and each row becomes a sale with its fee, discount and Texas tax beside it; a bundle stays one order, with each item's own cost. Link items to your stock and their cost moves to cost of goods sold. Sell on eBay, Mercari or Depop too? They go in the same books (see the <a href="${href("/platforms/poshmark")}">Poshmark page</a> and the others), and the worksheet adds them up.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "posh" })}</div>`;
  const text = `# ${title}

Poshmark pays you what is left after its fee, so the number you see is not the number you report.

## Is it taxable?

Personal items sold at a loss are not income. Items bought to resell are business or hobby income. A business reports gross sales on Schedule C and deducts Poshmark's fee, shipping discounts, cost of goods and mileage.

## When Poshmark sends a 1099-K

Federal threshold: over $20,000 and more than 200 transactions (${IRS_1099K_FAQ_GENERAL}); some states are lower. Box 1a is gross, before fees and refunds.

## Your earnings are not your income

Poshmark's fee is worked out from My Sales Report: order price − seller shipping discount − upgraded label fee − Texas seller fee tax − net earnings. Invented example (the importer's sample report): ${POSHMARK_EXAMPLE.map((r) => `${r.title}: ${cents(r.priceCents)}, fee ${cents(poshmarkFeeCents(r))}`).join("; ")}. Schedule C: line 1 ${cents(L.line1)}, line 10 ${cents(L.line10)}, line 27a ${cents(L.line27a)}; earnings ${cents(L.net)}. Poshmark's fee article did not load on ${POSHMARK_CHECKED_ON}; no rate is stated as Poshmark's.

## Sales tax

Posh Remit "${POSH_REMIT_QUOTE}" (${POSH_REMIT_URL}, 28 March 2019).

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Poshmark taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /ebay-taxes: the search eBay sellers make ("do I pay taxes on eBay sales", "eBay seller taxes"). The
// worked example is the app's own eBay fixture (apps/seller-books/test/fixtures/ebay-transaction-report.csv,
// an invented Transaction report) taken through the importer's arithmetic (importers/ebay.ts): an Order row's
// item subtotal and shipping are the sale, its fee columns are the fees, eBay-collected tax is kept out; a
// Refund row's gross less the tax refunded is the refund, with the fee credited back; a Shipping label row is
// postage and a Promoted Listings "Other fee" is advertising; Payout rows and non-USD rows are skipped. Lines
// from services/books/schedule-c.ts. test/site.test.mjs re-reads the fixture and checks every figure. The
// fixture's fees are invented and do not follow eBay's rates, so the page says so and works eBay's own
// published rate (fee page, quoted, read 2026-11-28) on one sale beside it.
export const EBAY_CHECKED_ON = "2026-11-28";
export const EBAY_FEES_URL =
  "https://www.ebay.com/help/selling/fees-credits-invoices/selling-fees?id=4822";
export const EBAY_FEES_QUOTE =
  "This fee is calculated as a percentage of the total amount of the sale, plus a per order fee. For orders $10.00 or less the per order fee is $0.30, for orders over $10.00 the per order fee is $0.40.";
export const EBAY_TOTAL_QUOTE =
  "includes the item price, any handling charges, any shipping costs collected from the buyer (some exceptions apply), sales tax, and any other applicable fees";
export const EBAY_MOST_CATEGORIES_RATE =
  "13.6% on total amount of the sale up to $7,500 calculated per item";
export const EBAY_TAX_URL =
  "https://www.ebay.com/help/selling/selling/taxes-import-charges?id=4121";
export const EBAY_TAX_QUOTE =
  "eBay calculates, collects, and remits sales tax on behalf of sellers for items shipped to customers in the states and territories listed below.";
export const EBAY_FEE_TAX_STATES =
  "Hawaii, New Mexico, South Dakota, Texas, Washington, and West Virginia";
/** The USD rows of the app's eBay fixture that reach the books (the payout and the GBP order are skipped). */
export const EBAY_EXAMPLE = {
  orders: [
    {
      title: "Vintage Levi's 501 jeans",
      itemCents: 4000,
      shippingCents: 500,
      taxCents: 330,
      feeCents: { fixed: 40, variable: 594, international: 0 },
      netCents: 3866,
    },
    {
      title: "Pyrex Butterprint bowl set (2)",
      itemCents: 125000,
      shippingCents: 0,
      taxCents: 7813,
      feeCents: { fixed: 40, variable: 16813, international: 1875 },
      netCents: 106272,
    },
  ],
  // The jeans came back: the buyer got $48.30, $3.30 of it eBay's tax; the variable fee was credited.
  refund: { grossCents: 4830, taxCents: 330, feeCreditCents: 594, netCents: -3906 },
  labelCents: 875,
  promotedCents: 1240,
};
const ebayOrderFees = (o) => o.feeCents.fixed + o.feeCents.variable + o.feeCents.international;
/** The example's Schedule C lines: 1 gross receipts, 2 returns, 8 advertising, 10 fees, 27a postage. */
export function ebayLines(ex = EBAY_EXAMPLE) {
  const line1 = ex.orders.reduce((a, o) => a + o.itemCents + o.shippingCents, 0);
  const line2 = ex.refund.grossCents - ex.refund.taxCents;
  const line10 = ex.orders.reduce((a, o) => a + ebayOrderFees(o), 0) - ex.refund.feeCreditCents;
  const tax = ex.orders.reduce((a, o) => a + o.taxCents, 0);
  const net =
    ex.orders.reduce((a, o) => a + o.netCents, 0) +
    ex.refund.netCents -
    ex.labelCents -
    ex.promotedCents;
  return { line1, line2, line8: ex.promotedCents, line10, line27a: ex.labelCents, tax, net };
}
/** eBay's published most-categories final value fee on one order's total: 13.6% plus the per order fee. */
export function ebayPublishedFeeCents(totalCents) {
  return Math.round(totalCents * 0.136) + (totalCents > 1000 ? 40 : 30);
}

function ebayTaxes() {
  const path = "/ebay-taxes";
  const title = "eBay taxes for resellers";
  const description =
    "Do you pay taxes on eBay sales? What is taxable, when eBay sends a 1099-K, the sales tax eBay collects, and how a Transaction report becomes Schedule C lines.";
  const cents = (c) => `$${(c / 100).toFixed(2)}`;
  const money = (c) =>
    `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const L = ebayLines();
  const jeans = EBAY_EXAMPLE.orders[0];
  const jeansTotal = jeans.itemCents + jeans.shippingCents + jeans.taxCents;
  const faqs = [
    {
      q: "Do I have to pay taxes on eBay sales?",
      a: "It depends on what you sold. Your own things sold for less than you paid for them are not income. Things you bought to resell are business (or hobby) income, whether or not eBay sends you a form.",
    },
    {
      q: "Does eBay send a 1099-K?",
      a: "For federal reporting, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions. Some states require one at lower amounts, and a platform may send one below the line. Business income is reportable either way.",
    },
    {
      q: "Do I report my payouts or my sales?",
      a: `Your sales. A payout is money moving from eBay to your bank, after fees, refunds and labels have come out. Gross receipts are the item price and the shipping the buyer paid; the fees, labels and promoted listing charges are expenses. In the example on this page, ${money(L.net)} was left for the seller from ${money(L.line1)} of sales.`,
    },
    {
      q: "Do I report the sales tax eBay collected?",
      a: `No. In eBay's words, “${EBAY_TAX_QUOTE}” That tax is in the buyer's total and in eBay's fee base, but it is not your income, and ${SITE_NAME} keeps it out of gross receipts.`,
    },
    {
      q: "Where do promoted listing fees go?",
      a: 'On Schedule C line 8, advertising, not with eBay\'s selling fees on line 10. eBay lists them in the Transaction report as an "Other fee" row; Seller Books reads the description and files them as advertising.',
    },
  ];
  const orderRows = EBAY_EXAMPLE.orders
    .map(
      (o) =>
        `        <tr><th scope="row">${esc(o.title)}</th><td>${money(o.itemCents)}</td><td>${cents(o.shippingCents)}</td><td>${cents(o.taxCents)}</td><td>${money(ebayOrderFees(o))}</td><td>${money(o.netCents)}</td></tr>`,
    )
    .join("\n");
  const R = EBAY_EXAMPLE.refund;
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">eBay's payouts are what is left after fees, refunds and labels, and the buyer's total includes sales tax that was never yours. Here is what is taxable, who sends a form, and how a month of eBay's Transaction report becomes Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>Clearing out your own closet or garage for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Buying to resell is business or hobby income, whatever the forms say. A business reports its gross sales on Schedule C and deducts what made them: eBay's fees, shipping labels, promoted listings, <a href="${href("/cost-of-goods-sold")}">the cost of the items</a> that sold, <a href="${href("/mileage-deduction")}">the miles</a> to source them and to the post office.</p>
  <h2>When eBay sends a 1099-K</h2>
  <p>Under the <a href="${IRS_1099K_FAQ_GENERAL}">IRS general FAQs</a>, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions; some states are lower, and a form can come below the line. When one comes, <a href="${href("/1099-k")}">box 1a counts gross payments</a>, before fees and refunds, so it will not match your payouts. No form does not mean no income.</p>
  <h2>Sales tax eBay collects</h2>
  <p>eBay's <a href="${EBAY_TAX_URL}">sales tax page</a> says &ldquo;${esc(EBAY_TAX_QUOTE)}&rdquo; The eBay collected tax column on your report is the buyer's tax, already handled: ${esc(SITE_NAME)} keeps it out of income and out of the sales tax you collected (<a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>). The same page says eBay may also charge tax on its selling fees to sellers in ${esc(EBAY_FEE_TAX_STATES)}, shown on your tax invoice: that is part of the cost of selling.</p>
  <h2>A Transaction report, line by line</h2>
  <p>eBay's Transaction report (Seller Hub, Payments, Reports) has one row per ledger entry: an Order row carries the sale with its fees in their own columns, and refunds, shipping labels, other fees and payouts arrive as separate rows, often on other days. Payout rows are money moving to your bank and are left out, or the same sale would count twice.</p>
  <div class="worked">
    <p class="muted">One invented month: the rows of the sample report ${esc(SITE_NAME)}'s eBay importer is tested on that reach the books (a payout row and a sale in pounds are skipped). Its fees are made up, not eBay's rates:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Order</th><th scope="col">Item subtotal</th><th scope="col">Shipping</th><th scope="col">eBay collected tax</th><th scope="col">eBay fees</th><th scope="col">Net amount</th></tr></thead>
      <tbody>
${orderRows}
      </tbody>
    </table></div>
    <p>Then the jeans came back: a Refund row of ${cents(R.grossCents)} to the buyer, ${cents(R.taxCents)} of it eBay's tax, with ${cents(R.feeCreditCents)} of the fee credited back (net &minus;${cents(-R.netCents)}). A Shipping label row charged ${cents(EBAY_EXAMPLE.labelCents)}, and an Other fee row, &ldquo;Promoted Listings - General fee&rdquo;, ${cents(EBAY_EXAMPLE.promotedCents)}.</p>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${money(L.line1)}</strong> (item subtotals plus shipping, without the ${cents(L.tax)} of tax); line 2, returns and allowances, <strong>${cents(L.line2)}</strong> (the refund less the tax that went back through eBay); line 8, advertising, <strong>${cents(L.line8)}</strong>; line 10, commissions and fees, <strong>${cents(L.line10)}</strong> (the order fees less the credit); line 27a, postage, <strong>${cents(L.line27a)}</strong>. Line 1 less those four is ${money(L.line1 - L.line2 - L.line8 - L.line10 - L.line27a)}, exactly the net of every row; the items' cost comes off after that.</p>
  </div>
  <h2>What eBay's own rate gives</h2>
  <p>eBay's <a href="${EBAY_FEES_URL}">selling fees page</a> (read ${esc(EBAY_CHECKED_ON)}): &ldquo;${esc(EBAY_FEES_QUOTE)}&rdquo; The total amount of the sale &ldquo;${esc(EBAY_TOTAL_QUOTE)}&rdquo;, and for most categories the rate is &ldquo;${esc(EBAY_MOST_CATEGORIES_RATE)}&rdquo;. On the jeans' total of ${cents(jeansTotal)}, that is ${cents(ebayPublishedFeeCents(jeansTotal) - 40)} plus $0.40, or ${cents(ebayPublishedFeeCents(jeansTotal))}. The fee is worked on the sales tax too, so it is a larger share of your price than the rate suggests. Rates differ by category and change; ${esc(SITE_NAME)} applies none of them and reads what your report says was charged.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Download the Transaction report from Seller Hub and import the CSV. Each order becomes a sale with its fees beside it, refunds and labels keep their order number, promoted listings go to advertising and payouts are skipped. Link items to your stock and their cost moves to cost of goods sold. Sell on Poshmark, Mercari or Whatnot too? They go in the same books (see the <a href="${href("/platforms/ebay")}">eBay page</a> and the others), and the worksheet adds them up.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "ebay" })}</div>`;
  const text = `# ${title}

eBay's payouts are what is left after fees, refunds and labels; the buyer's total includes sales tax that was never yours.

## Is it taxable?

Personal items sold at a loss are not income. Items bought to resell are business or hobby income. A business reports gross sales on Schedule C and deducts eBay's fees, labels, promoted listings, cost of goods and mileage.

## When eBay sends a 1099-K

Federal threshold: over $20,000 and more than 200 transactions (${IRS_1099K_FAQ_GENERAL}); some states are lower. Box 1a is gross, before fees and refunds.

## Sales tax eBay collects

"${EBAY_TAX_QUOTE}" (${EBAY_TAX_URL}). Not your income. eBay may charge tax on its fees to sellers in ${EBAY_FEE_TAX_STATES}.

## A Transaction report, line by line

Invented example (the importer's sample report; fees made up): ${EBAY_EXAMPLE.orders.map((o) => `${o.title}: ${money(o.itemCents)} + ${cents(o.shippingCents)} shipping, fees ${money(ebayOrderFees(o))}`).join("; ")}; a refund of ${cents(R.grossCents)} with ${cents(R.taxCents)} tax and ${cents(R.feeCreditCents)} fee credit; label ${cents(EBAY_EXAMPLE.labelCents)}; promoted listings ${cents(EBAY_EXAMPLE.promotedCents)}. Schedule C: line 1 ${money(L.line1)}, line 2 ${cents(L.line2)}, line 8 ${cents(L.line8)}, line 10 ${cents(L.line10)}, line 27a ${cents(L.line27a)}; net ${money(L.net)}. Payout rows are skipped.

## What eBay's own rate gives

"${EBAY_FEES_QUOTE}" (${EBAY_FEES_URL}, read ${EBAY_CHECKED_ON}). Most categories: ${EBAY_MOST_CATEGORIES_RATE}. On a ${cents(jeansTotal)} total: ${cents(ebayPublishedFeeCents(jeansTotal))}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "eBay taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /whatnot-taxes: the search Whatnot sellers make ("do I have to pay taxes on Whatnot", "Whatnot 1099-K").
// The worked example is the app's own Whatnot fixture (apps/seller-books/test/fixtures/whatnot-orders-report.csv,
// an invented Seller Weekly Orders Report) taken through the importer's arithmetic (importers/whatnot.ts):
// an Order Earnings row's sale is Post Coupon Price, its fees are commission, payment processing and the
// taxes on them (line 10), seller-paid Shipping Fee (a giveaway's) and Shipping Charge rows are postage
// (line 27a), a tip is income, a refund is returns (line 2), and the CAD row is skipped
// (services/books/schedule-c.ts). test/site.test.mjs re-reads the fixture and checks every figure.
// Whatnot's own help articles, read 2026-11-28 through the help centre's public article API (the HTML
// pages answer automated readers with 403): the 1099-K (31543985599245), U.S. sales tax collection
// (360061196012), taxes on its commissions and fees (32083195713421) and giveaways (11329417780365).
export const WHATNOT_CHECKED_ON = "2026-11-28";
const WN_HELP = "https://help.whatnot.com/hc/en-us/articles/";
export const WHATNOT_1099K_URL = `${WN_HELP}31543985599245-2026-Form-1099-K-for-U-S-Sellers`;
export const WHATNOT_1099K_QUOTE =
  "The 1099-K issued by Whatnot will report all 2026 Whatnot earnings.";
export const WHATNOT_PAYPAL_QUOTE =
  "If you do not have a connected Stripe account linked to your Whatnot profile, i.e., you have exclusively used PayPal to process your cash-outs, you will not receive a 1099-K from Whatnot.";
export const WHATNOT_SALES_TAX_URL = `${WN_HELP}360061196012-U-S-Sales-Tax-Collection-on-Whatnot`;
export const WHATNOT_SALES_TAX_QUOTE =
  "Where required in the states and territories of the U.S., Whatnot collects sales taxes on behalf of sellers.";
export const WHATNOT_FEE_TAX_URL = `${WN_HELP}32083195713421-Taxes-on-Whatnot-commissions-and-fees`;
export const WHATNOT_FEE_TAX_QUOTE =
  "Taxes are deducted from U.S. sellers' order earnings and remitted to the applicable state by Whatnot.";
export const WHATNOT_GIVEAWAY_URL = `${WN_HELP}11329417780365-About-giveaways-on-Whatnot`;
export const WHATNOT_GIVEAWAY_QUOTE =
  "Giveaway shipping costs are deducted directly from the Seller's Whatnot balance when the Giveaway is run.";
// Whatnot's seller fees page (4847069165965, read 2026-11-28 through the same article API): in the US the
// standard-tier commission is 8% of the sale price (shipping and buyer tax not included; tiered by four-week
// sales and category since 21 September 2026) and payment processing is 2.9% + $0.30 of everything the buyer
// paid. The fixture's two sales follow those rates to the cent; test/site.test.mjs checks it.
export const WHATNOT_FEES_URL = `${WN_HELP}4847069165965-Whatnot-seller-fees`;
export const WHATNOT_FEE = {
  commissionRate: 0.08,
  processingRate: 0.029,
  processingFixedCents: 30,
};
/** The fixture's two sales with their fee columns split out, and what the buyer paid (Buyer Paid). */
export const WHATNOT_FEE_CHECK = [
  {
    title: "Pokemon booster pack",
    priceCents: 2500,
    buyerPaidCents: 3205,
    commissionCents: 200,
    processingCents: 123,
  },
  {
    title: "Vintage Starter jacket",
    priceCents: 7500,
    buyerPaidCents: 9118,
    commissionCents: 600,
    processingCents: 294,
  },
];
/** Whatnot's published US fees on one sale: [commission, processing], rounded to the cent. */
export function whatnotPublishedFeesCents(r, fee = WHATNOT_FEE) {
  return [
    Math.round(r.priceCents * fee.commissionRate),
    Math.round(r.buyerPaidCents * fee.processingRate + fee.processingFixedCents),
  ];
}
/**
 * The USD rows of the app's Whatnot fixture, in file order (the seventh, in CAD, is skipped as the importer
 * skips it). kind: sale (Order Earnings), tip, giveaway (Order Earnings with Buy Format Giveaway), refund,
 * label (Shipping Charge). fees: commission + processing + the taxes on them.
 */
export const WHATNOT_EXAMPLE = [
  {
    title: "Pokemon booster pack (auction)",
    kind: "sale",
    priceCents: 2500,
    feesCents: 323,
    shipCents: 0,
    amountCents: 2177,
  },
  {
    title: "Vintage Starter jacket ($5 coupon)",
    kind: "sale",
    priceCents: 7500,
    feesCents: 907,
    shipCents: 0,
    amountCents: 6593,
  },
  {
    title: "Partial refund on the jacket",
    kind: "refund",
    priceCents: 0,
    feesCents: 0,
    shipCents: 0,
    amountCents: -4000,
  },
  {
    title: "Tip from a buyer",
    kind: "tip",
    priceCents: 500,
    feesCents: 45,
    shipCents: 0,
    amountCents: 455,
  },
  {
    title: "Sticker pack giveaway",
    kind: "giveaway",
    priceCents: 0,
    feesCents: 0,
    shipCents: 499,
    amountCents: -499,
  },
  {
    title: "Shipping label adjustment",
    kind: "label",
    priceCents: 0,
    feesCents: 0,
    shipCents: 125,
    amountCents: -125,
  },
];
/** The example's Schedule C lines: 1 gross receipts, 2 returns, 10 fees, 27a postage; net is the balance change. */
export function whatnotLines(rows = WHATNOT_EXAMPLE) {
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  return {
    line1: sum((r) => r.priceCents),
    line2: sum((r) => (r.kind === "refund" ? -r.amountCents : 0)),
    line10: sum((r) => r.feesCents),
    line27a: sum((r) => r.shipCents),
    net: sum((r) => r.amountCents),
  };
}

function whatnotTaxes() {
  const path = "/whatnot-taxes";
  const title = "Whatnot taxes for resellers";
  const description =
    "Do you pay taxes on Whatnot sales? When Whatnot sends a 1099-K, the sales tax it collects, and one week of tips, giveaways and fees worked to Schedule C.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = whatnotLines();
  const faqs = [
    {
      q: "Do I have to pay taxes on Whatnot sales?",
      a: "On the profit from things you bought to resell, yes, whether or not a form arrives. Your own collection sold for less than you paid is not income. Sellers who buy to flip, rip packs or run regular shows are usually running a business and report it on Schedule C.",
    },
    {
      q: "Does Whatnot send a 1099-K?",
      a: `To U.S. sellers who cash out through Stripe and pass the reporting threshold: for 2026, more than $20,000 and more than 200 transactions federally, lower in some states. In Whatnot's words, “${WHATNOT_PAYPAL_QUOTE}” Those sellers may get one from PayPal instead. The income is reportable either way.`,
    },
    {
      q: "Are Whatnot tips taxable?",
      a: `A tip a buyer sends during your show is money your selling brought in, so it belongs in gross receipts with your sales. In the example on this page, a ${cents(500)} tip arrives as ${cents(455)} after processing: ${cents(500)} is income and ${cents(45)} a fee.`,
    },
    {
      q: "How do I handle giveaways?",
      a: `A giveaway brings in nothing, but it costs you its shipping and the item. Whatnot takes the shipping from your balance; in the books it is postage. The item's cost leaves your stock like any other item's. Neither is a sale.`,
    },
    {
      q: "Do I collect sales tax on Whatnot?",
      a: `No, not on Whatnot orders in the states Whatnot lists. Whatnot: “${WHATNOT_SALES_TAX_QUOTE}” Sales you make off Whatnot (a card show table, a payment app) follow your state's own rules.`,
    },
  ];
  const exRows = WHATNOT_EXAMPLE.map(
    (r) =>
      `        <tr><th scope="row">${esc(r.title)}</th><td>${r.priceCents ? cents(r.priceCents) : "—"}</td><td>${r.feesCents ? cents(r.feesCents) : "—"}</td><td>${r.shipCents ? cents(r.shipCents) : "—"}</td><td>${cents(r.amountCents)}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">A live show turns into dozens of small rows: sales, tips, giveaways, a refund, a label adjustment. Whatnot pays you the net of all of them, so the money in your balance is not the number you report. Here is what is taxable, who sends a form, and one week of a Whatnot report worked into Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>Selling cards from your own collection for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Buying sealed product, lots or singles to resell is business or hobby income, whatever the forms say. A business reports gross sales on Schedule C and deducts what made them: Whatnot's fees, the shipping you paid, <a href="${href("/cost-of-goods-sold")}">the cost of the items</a> that sold or went out as giveaways, and <a href="${href("/mileage-deduction")}">the miles</a> to source them and to the post office.</p>
  <h2>When Whatnot sends a 1099-K</h2>
  <p>Whatnot's <a href="${WHATNOT_1099K_URL}">2026 Form 1099-K article</a> says it issues the form through Stripe to U.S. sellers who cashed out with Stripe and pass the threshold, in Seller Hub by 31 January 2027, and that &ldquo;${esc(WHATNOT_1099K_QUOTE)}&rdquo; The federal threshold is more than $20,000 and more than 200 transactions (<a href="${IRS_1099K_FAQ_GENERAL}">IRS general FAQs</a>); some states are lower. A seller who only cashed out through PayPal gets no Whatnot form, and may get one from PayPal. When one comes, <a href="${href("/1099-k")}">box 1a counts gross payments</a>, so it will not match what you cashed out. No form does not mean no income.</p>
  <h2>What one week looks like</h2>
  <p>Whatnot's Seller Weekly Orders Report (Seller Hub, Financials, Statements) has one row per transaction. Each sale's row gives the price after your coupons, the commission, the payment processing fee and any tax on those fees, and the Transaction Amount that reached your balance. Tips, refunds and label charges are rows of their own, and a giveaway is a row with no price and your shipping cost.</p>
  <div class="worked">
    <p class="muted">One invented week: the U.S. rows of the sample report ${esc(SITE_NAME)}'s Whatnot importer is tested on (a seventh row, paid in Canadian dollars, is skipped):</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Row</th><th scope="col">Sale or tip</th><th scope="col">Whatnot's fees</th><th scope="col">Shipping you paid</th><th scope="col">Transaction Amount</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong> (two sales and the tip; the giveaway adds nothing); line 2, returns and allowances, <strong>${cents(L.line2)}</strong> (the partial refund); line 10, commissions and fees, <strong>${cents(L.line10)}</strong>; line 27a, postage, <strong>${cents(L.line27a)}</strong> (the giveaway's shipping and the label adjustment). Line 1 less those three is ${cents(L.line1 - L.line2 - L.line10 - L.line27a)}, exactly the week's Transaction Amounts added up; the items' cost comes off after that.</p>
    <p class="muted">The jacket's $5 coupon is not an expense: the sale is the price after it, which is also the price Whatnot charges commission on. The ${cents(13)} in the jacket's fees is tax on Whatnot's commission, which Whatnot charges sellers in some states (<a href="${WHATNOT_FEE_TAX_URL}">its article</a>: &ldquo;${esc(WHATNOT_FEE_TAX_QUOTE)}&rdquo;). It is a cost of selling, filed with the fee.</p>
    <p class="muted">The two sales' fees follow <a href="${WHATNOT_FEES_URL}">Whatnot's seller fees page</a> (read ${esc(WHATNOT_CHECKED_ON)}): in the US the standard commission is 8% of the sale price, not counting shipping and the buyer's tax, and payment processing is 2.9% + $0.30 of everything the buyer paid. ${WHATNOT_FEE_CHECK.map(
      (r) => {
        const [c, pr] = whatnotPublishedFeesCents(r);
        return `${esc(r.title)}: ${cents(c)} commission on ${cents(r.priceCents)}, ${cents(pr)} processing on the buyer's ${cents(r.buyerPaidCents)}`;
      },
    ).join(
      "; ",
    )}. Since 21 September 2026 the commission falls by tier as your four-week sales grow and differs by category, so your report's fee columns, not a published rate, are what you deduct.</p>
  </div>
  <h2>Giveaways</h2>
  <p>Whatnot's <a href="${WHATNOT_GIVEAWAY_URL}">giveaway article</a>: &ldquo;${esc(WHATNOT_GIVEAWAY_QUOTE)}&rdquo; A show with ten giveaways can cost more in shipping than one sale earns, and none of it shows as a fee. In ${esc(SITE_NAME)} each giveaway row is a zero sale with its shipping as postage, so the show's real profit includes it; link the item given away and its cost leaves your stock with it.</p>
  <h2>Sales tax</h2>
  <p>Whatnot's <a href="${WHATNOT_SALES_TAX_URL}">sales tax article</a> says &ldquo;${esc(WHATNOT_SALES_TAX_QUOTE)}&rdquo; It lists the states and adds that sellers may still have their own reporting duties. The tax in the report's Buyer Paid column is the buyer's, already handled, so ${esc(SITE_NAME)} does not read it as income. More in <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Download each week's orders report from Seller Hub and import the CSVs; every row is kept once by its ledger ID, so an overlapping week is not counted twice. Sales, tips, giveaways, refunds and label charges land on the right lines, and rows in another currency are set aside with a reason. Split a mystery lot's cost across its items, link the items to their sales, and cost of goods follows. Sell on eBay, Poshmark or Mercari too? They go in the same books (see the <a href="${href("/platforms/whatnot")}">Whatnot page</a>).</p>
  <p class="muted">Whatnot's articles were read on ${esc(WHATNOT_CHECKED_ON)}; rules and thresholds change, so check its help centre and the IRS before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "wn" })}</div>`;
  const text = `# ${title}

Whatnot pays you the net of a show's sales, tips, giveaways, refunds and fees, so your balance is not the number you report.

## Is it taxable?

Personal items sold at a loss are not income. Items bought to resell are business or hobby income. A business reports gross sales on Schedule C and deducts Whatnot's fees, shipping it paid (giveaways included), cost of goods and mileage.

## When Whatnot sends a 1099-K

Through Stripe, to U.S. sellers who cashed out with Stripe and pass the threshold (${WHATNOT_1099K_URL}): "${WHATNOT_1099K_QUOTE}" "${WHATNOT_PAYPAL_QUOTE}" Federal threshold: more than $20,000 and more than 200 transactions (${IRS_1099K_FAQ_GENERAL}); some states are lower.

## One week worked through

Invented example (the importer's sample Seller Weekly Orders Report, U.S. rows): ${WHATNOT_EXAMPLE.map((r) => `${r.title}: amount ${cents(r.amountCents)}`).join("; ")}. Schedule C: line 1 ${cents(L.line1)}, line 2 ${cents(L.line2)}, line 10 ${cents(L.line10)}, line 27a ${cents(L.line27a)}; net ${cents(L.net)}, the Transaction Amounts' total.

## Giveaways

"${WHATNOT_GIVEAWAY_QUOTE}" (${WHATNOT_GIVEAWAY_URL}). Booked as a zero sale with the shipping as postage.

## Sales tax

"${WHATNOT_SALES_TAX_QUOTE}" (${WHATNOT_SALES_TAX_URL}). Taxes on Whatnot's own fees: "${WHATNOT_FEE_TAX_QUOTE}" (${WHATNOT_FEE_TAX_URL}). Read ${WHATNOT_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Whatnot taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /mercari-taxes: the search Mercari sellers make ("do I have to pay taxes on Mercari", "Mercari 1099-K").
// The worked example is the app's own Mercari fixture (apps/seller-books/test/fixtures/mercari-sales-report.csv,
// an invented Gross Sales Report with Mercari's own column names) taken through the importer's rules
// (importers/mercari.ts): cancelled and not-yet-completed rows are skipped, a sale is dated by Completed Date,
// the selling, payment processing and shipping adjustment fees are line 10, and the label (seller-paid plus
// buyer-paid shipping) is postage, line 27a, with the buyer's shipping also in gross receipts
// (services/books/schedule-c.ts). test/site.test.mjs re-reads the fixture and checks every figure. Mercari's
// rules are quoted from its help centre, read 2026-11-28: "1099-K related FAQs" (article 163) and "Sales Tax
// Policy" (article 465). No Mercari fee rate is stated: the report's charged amounts are what count.
export const MERCARI_CHECKED_ON = "2026-11-28";
export const MERCARI_1099K_URL = "https://www.mercari.com/us/help_center/article/163";
export const MERCARI_COMPLETED_QUOTE = "Only completed transactions are reported on the 1099-K.";
export const MERCARI_GROSS_QUOTE = "Payments are calculated based on unadjusted gross payments";
export const MERCARI_SALES_TAX_URL = "https://www.mercari.com/us/help_center/article/465";
export const MERCARI_SALES_TAX_QUOTE =
  "Mercari began calculating, collecting, reporting, and remitting applicable sales tax on behalf of our third-party sellers";
/** The three completed rows of the app's Mercari fixture, in the importer's order (the bad-date row is skipped). */
export const MERCARI_EXAMPLE = [
  {
    title: "Nintendo DS Lite (pink)",
    sold: "2026-02-01",
    completed: "2026-02-05",
    itemCents: 4500,
    buyerShipCents: 0,
    sellerShipCents: 750,
    feeCents: 450,
    adjustmentCents: 0,
    salesTaxCents: 360,
    netCents: 3300,
  },
  {
    title: "Lego minifig lot",
    sold: "2026-02-03",
    completed: "2026-02-08",
    itemCents: 2000,
    buyerShipCents: 599,
    sellerShipCents: 0,
    feeCents: 260,
    adjustmentCents: 125,
    salesTaxCents: 160,
    netCents: 1615,
  },
  {
    title: "Vintage tee, sold over New Year",
    sold: "2025-12-30",
    completed: "2026-01-03",
    itemCents: 1500,
    buyerShipCents: 0,
    sellerShipCents: 500,
    feeCents: 150,
    adjustmentCents: 0,
    salesTaxCents: 120,
    netCents: 850,
  },
];
/** The example's Schedule C lines as the worksheet adds them: 1 gross receipts, 10 fees, 27a postage. */
export function mercariLines(rows = MERCARI_EXAMPLE) {
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  const items = sum((r) => r.itemCents);
  const buyerShip = sum((r) => r.buyerShipCents);
  return {
    items,
    buyerShip,
    line1: items + buyerShip,
    line10: sum((r) => r.feeCents + r.adjustmentCents),
    line27a: sum((r) => r.sellerShipCents + r.buyerShipCents),
    salesTax: sum((r) => r.salesTaxCents),
    net: sum((r) => r.netCents),
  };
}

function mercariTaxes() {
  const path = "/mercari-taxes";
  const title = "Mercari taxes for resellers";
  const description =
    "Do you pay taxes on Mercari sales? When Mercari sends a 1099-K, why it won't match your proceeds, which year a sale counts in, and Mercari's sales tax.";
  const cents = (c) => `$${(c / 100).toFixed(2)}`;
  const L = mercariLines();
  const tee = MERCARI_EXAMPLE[2];
  const faqs = [
    {
      q: "Do I have to pay taxes on Mercari sales?",
      a: "It depends on what you sold. Your own things sold for less than you paid for them are not income. Things you bought to resell are business (or hobby) income, whether or not Mercari sends you a form.",
    },
    {
      q: "Does Mercari send a 1099-K?",
      a: "For federal reporting, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions. Some states require one at lower amounts. Business income is reportable either way.",
    },
    {
      q: "Why is my Mercari 1099-K higher than what I was paid?",
      a: `Mercari says ${MERCARI_GROSS_QUOTE.toLowerCase()}: its help page counts the item price, the shipping the buyer paid and the sales tax the buyer paid, before Mercari's fees and the labels you paid for. Your proceeds are after all of those. In the example on this page, ${cents(L.net)} reached the seller's balance, while the same three sales come to ${cents(L.line1 + L.salesTax)} as that help page describes the count.`,
    },
    {
      q: "Which year does a Mercari sale count in?",
      a: `Mercari's 1099-K help page says: “${MERCARI_COMPLETED_QUOTE}” ${SITE_NAME} dates each sale by its Completed Date, so an item sold on 30 December and completed on 3 January counts in the new year, the same year Mercari's form counts it.`,
    },
    {
      q: "Do I collect sales tax on Mercari?",
      a: `No, for sales Mercari handles. Its Sales Tax Policy says “${MERCARI_SALES_TAX_QUOTE}”, so the tax the buyer paid is not your income and not yours to send in. A sale you make off Mercari is your own, and follows your state's rule.`,
    },
  ];
  const exRows = MERCARI_EXAMPLE.map(
    (r) =>
      `        <tr><th scope="row">${esc(r.title)}</th><td>${esc(r.completed)}</td><td>${cents(r.itemCents)}</td><td>${cents(r.buyerShipCents)}</td><td>${cents(r.sellerShipCents)}</td><td>${cents(r.feeCents + r.adjustmentCents)}</td><td>${cents(r.netCents)}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Mercari's 1099-K counts more than you were paid, and your proceeds count less than you earned. Here is what is taxable, which year a sale lands in, and how three sales from a Mercari report become Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>Selling your own things for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Buying to resell is business or hobby income, whatever the forms say. A business reports its gross sales on Schedule C and deducts what made them: Mercari's fees, the shipping labels, <a href="${href("/cost-of-goods-sold")}">the cost of the items</a> that sold and <a href="${href("/mileage-deduction")}">the miles</a> to source them.</p>
  <h2>When Mercari sends a 1099-K, and why it won't match</h2>
  <p>Under the <a href="${IRS_1099K_FAQ_GENERAL}">IRS general FAQs</a>, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions; some states are lower. No form does not mean no income.</p>
  <p>Mercari's <a href="${MERCARI_1099K_URL}">1099-K FAQs</a> say two things that shape your books. First, &ldquo;${esc(MERCARI_GROSS_QUOTE)}&rdquo;: the item price, the shipping the buyer paid and the sales tax the buyer paid, before fees and labels. Second, &ldquo;${esc(MERCARI_COMPLETED_QUOTE)}&rdquo; So the form is gross of everything, and it follows the date a sale completed, not the date it sold. More on reading the form in <a href="${href("/1099-k")}">Form 1099-K for resellers</a>.</p>
  <h2>Three sales, worked to the worksheet</h2>
  <p>Mercari's Gross Sales Report lists each fee in its own column, so nothing needs working out. ${esc(SITE_NAME)} books only completed orders, because Mercari's fees are estimates until then and an order in progress can still be cancelled, and it dates each one by its Completed Date.</p>
  <div class="worked">
    <p class="muted">Invented sales: the three completed rows of the sample report ${esc(SITE_NAME)}'s Mercari importer is tested on (a cancelled order, one still in transit and a row with an impossible date are skipped and named on import):</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Item</th><th scope="col">Completed</th><th scope="col">Item price</th><th scope="col">Buyer paid shipping</th><th scope="col">Seller paid shipping</th><th scope="col">Mercari fees</th><th scope="col">Net proceeds</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong> (${cents(L.items)} of items and the ${cents(L.buyerShip)} of shipping the buyer paid); line 10, commissions and fees, <strong>${cents(L.line10)}</strong> (selling fees and a shipping adjustment); line 27a, postage, <strong>${cents(L.line27a)}</strong> (every label, the buyer-paid one included, since Mercari bought it with that money). Line 1 less those two is ${cents(L.line1 - L.line10 - L.line27a)}, exactly the proceeds Mercari paid out; the items' cost comes off after that. The buyers' ${cents(L.salesTax)} of sales tax is on the report but in none of these lines.</p>
    <p>The tee sold on ${esc(tee.sold)} and completed on ${esc(tee.completed)}, so it is a ${esc(tee.completed.slice(0, 4))} sale in ${esc(SITE_NAME)}, as on Mercari's form. Booked by sold date it would land a year early, in the wrong year's return.</p>
    <p class="muted">We state no Mercari fee rate: Mercari has changed its fees several times, and the charged amounts on your report are what counts. Mercari's help pages were read ${esc(MERCARI_CHECKED_ON)}.</p>
  </div>
  <h2>Sales tax</h2>
  <p>Mercari's <a href="${MERCARI_SALES_TAX_URL}">Sales Tax Policy</a> says that under marketplace facilitator laws &ldquo;${esc(MERCARI_SALES_TAX_QUOTE)}&rdquo;. The Sales Tax Charged to Buyer column is the buyer's tax, already handled: ${esc(SITE_NAME)} keeps it out of income and out of the sales tax you collected. Columns ending &ldquo;Charged to Buyer&rdquo; are the buyer's too, and are never read as your fees. More in <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Download the Gross Sales Report from your Mercari account, import the CSV, and each completed row becomes a sale with its fees and label beside it. Link items to your stock and their cost moves to cost of goods sold. Sell on eBay, Poshmark or Depop too? They go in the same books (see the <a href="${href("/platforms/mercari")}">Mercari page</a> and the others), and the worksheet adds them up.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "mercari-tax" })}</div>`;
  const text = `# ${title}

Mercari's 1099-K counts more than you were paid, and your proceeds count less than you earned.

## Is it taxable?

Personal items sold at a loss are not income. Items bought to resell are business or hobby income. A business reports gross sales on Schedule C and deducts Mercari's fees, shipping labels, cost of goods and mileage.

## When Mercari sends a 1099-K

Federal threshold: over $20,000 and more than 200 transactions (${IRS_1099K_FAQ_GENERAL}); some states are lower. Mercari (${MERCARI_1099K_URL}): "${MERCARI_GROSS_QUOTE}" (item price, buyer-paid shipping and buyer-paid sales tax), and "${MERCARI_COMPLETED_QUOTE}"

## Three sales, worked

Invented example (the importer's sample report, completed rows only, dated by Completed Date): ${MERCARI_EXAMPLE.map((r) => `${r.title}: completed ${r.completed}, item ${cents(r.itemCents)}, fees ${cents(r.feeCents + r.adjustmentCents)}, net ${cents(r.netCents)}`).join("; ")}. Schedule C: line 1 ${cents(L.line1)}, line 10 ${cents(L.line10)}, line 27a ${cents(L.line27a)}; proceeds ${cents(L.net)}. The tee sold ${tee.sold} and completed ${tee.completed}, so it counts in ${tee.completed.slice(0, 4)}. No Mercari fee rate is stated; help pages read ${MERCARI_CHECKED_ON}.

## Sales tax

Mercari (${MERCARI_SALES_TAX_URL}): "${MERCARI_SALES_TAX_QUOTE}".

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Mercari taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// The StockX taxes page. StockX publishes no column list for StockX Pro's sales export, so unlike the eBay,
// Poshmark and Whatnot pages the example is not an importer fixture: it is three invented Verified
// Marketplace sales at the Level 1 rates StockX publishes, entered through the column-mapped import
// (apps/seller-books/docs/IMPORTERS.md, "Column-mapped CSV"). The app reads each fee from the seller's own
// file and never applies these rates; test/site.test.mjs holds the arithmetic. StockX's help articles were
// read 2026-11-28 with a page-reading tool (a plain HTTP client gets 403 from its help centre): the
// seller fees article and the tax and 1099 article (the 2025 tax year's). No StockX help article on sales
// tax was found; the marketplace-collects reading is from a secondary source, linked and labelled as such.
export const STOCKX_CHECKED_ON = "2026-11-28";
export const STOCKX_FEES_URL =
  "https://stockx.com/help/en-US/articles/What-are-StockXs-fees-for-sellers";
export const STOCKX_FEES_QUOTE =
  "The seller pays a 3% payment processing fee plus a transaction fee determined by Seller Level in the StockX Seller Program.";
export const STOCKX_FEE_BASE_QUOTE =
  "The transaction fee decreases as Seller Level increases, and StockX calculates the transaction fee on the final sale price.";
export const STOCKX_LIVE_QUOTE =
  "Starting December 1, 2026, StockX is implementing a transaction fee for all sellers on the StockX Live Marketplace.";
export const STOCKX_LISTINGS_QUOTE =
  "The buyer covers the processing fee, shipping fee, and optional verification fee.";
export const STOCKX_TAX_URL =
  "https://stockx.com/help/articles/tax-and-1099-information-for-us-sellers";
export const STOCKX_GROSS_QUOTE =
  "The gross amount is the total payout amount of each sale made on StockX.";
export const STOCKX_HYPERWALLET_QUOTE =
  "Form 1099-K in Hyperwallet cannot be accessed via mobile web or the StockX app.";
export const STOCKX_EXPORT_URL = "https://stockx.com/news/export-your-sales-history-in-stockx-pro/";
const STOCKX_SALES_TAX_SECONDARY = "https://zamp.com/blog/stockx-collect-sales-tax-sellers";
/** Level 1 of the Verified Marketplace, as StockX's fees article lists it (basis points). */
export const STOCKX_LEVEL1 = { transactionBp: 900, processingBp: 300, minimumFeeCents: 500 };
/** Three invented Verified Marketplace sales and what each pair cost; every figure is made up. */
export const STOCKX_EXAMPLE = [
  { title: "Running shoe, size 10 (deadstock)", priceCents: 22000, costCents: 16000 },
  { title: "Retro basketball shoe, size 9", priceCents: 15000, costCents: 11000 },
  { title: "Graphic hoodie, size L", priceCents: 9500, costCents: 6000 },
];
/** A fee in cents from a rate in basis points, rounded half up. */
const bpOf = (cents, bp) => Math.round((cents * bp) / 10000);
/** One sale's fees at the published Level 1 rates; the minimum never binds in the example (checked in the test). */
export function stockxFees(priceCents, level = STOCKX_LEVEL1) {
  const transaction = Math.max(bpOf(priceCents, level.transactionBp), level.minimumFeeCents);
  const processing = bpOf(priceCents, level.processingBp);
  return { transaction, processing, payout: priceCents - transaction - processing };
}
/** The example's Schedule C lines: 1 gross receipts, 10 fees, Part III cost of goods, and the payouts. */
export function stockxLines(rows = STOCKX_EXAMPLE) {
  const f = rows.map((r) => stockxFees(r.priceCents));
  const sum = (xs) => xs.reduce((a, b) => a + b, 0);
  const line1 = sum(rows.map((r) => r.priceCents));
  const line10 = sum(f.map((x) => x.transaction + x.processing));
  const cogs = sum(rows.map((r) => r.costCents));
  return {
    line1,
    line10,
    cogs,
    payouts: sum(f.map((x) => x.payout)),
    profit: line1 - line10 - cogs,
  };
}

function stockxTaxes() {
  const path = "/stockx-taxes";
  const title = "StockX taxes for sneaker resellers";
  const description =
    "Do you pay taxes on StockX sales? StockX's seller fees, when it sends a 1099-K and what its gross amount counts, and three sneaker flips worked to Schedule C.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = stockxLines();
  const pct = (bp) => `${bp / 100}%`;
  const faqs = [
    {
      q: "Do I have to pay taxes on StockX sales?",
      a: "On the profit from pairs you bought to resell, yes, whether or not a form arrives. A pair from your own closet sold for less than you paid is not income. Buying releases, restocks or lots to flip is usually a business, reported on Schedule C, where the fees and what each pair cost you come off before any tax.",
    },
    {
      q: "Does StockX send a 1099-K?",
      a: `When a U.S. seller passes the federal threshold: for 2025 and 2026, $20,000 in gross payments and 200 transactions; some states are lower. The form comes through Hyperwallet, on a computer: “${STOCKX_HYPERWALLET_QUOTE}” The income is reportable either way.`,
    },
    {
      q: "Why doesn't my StockX 1099-K match my sales?",
      a: `StockX's tax article says “${STOCKX_GROSS_QUOTE}” A payout is what is left after StockX's fees, so a form built on payouts comes in below your sale prices by about the fees. In the example on this page the three sale prices add up to ${cents(L.line1)} and the payouts to ${cents(L.payouts)}; the ${cents(L.line1 - L.payouts)} between them is the fees, which you report on line 10 rather than leave out of line 1.`,
    },
    {
      q: "Are StockX fees tax deductible?",
      a: `For a business, yes: the transaction fee and the ${pct(STOCKX_LEVEL1.processingBp)} payment processing fee are costs of selling, on Schedule C line 10, commissions and fees. They are only deductible once, so if you report payouts as your sales, the fees are already out and must not be deducted again.`,
    },
    {
      q: "Do I collect sales tax on StockX sales?",
      a: "StockX charges the buyer sales tax at checkout, and it is generally counted as a marketplace facilitator that collects and remits it, so it is not your sale and not your income. StockX's own help centre had no current article saying which states; check it, and your state, if you also sell off StockX.",
    },
  ];
  const exRows = STOCKX_EXAMPLE.map((r) => {
    const f = stockxFees(r.priceCents);
    return `        <tr><th scope="row">${esc(r.title)}</th><td>${cents(r.priceCents)}</td><td>${cents(f.transaction)}</td><td>${cents(f.processing)}</td><td>${cents(f.payout)}</td><td>${cents(r.costCents)}</td></tr>`;
  }).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">StockX pays you the sale price less two fees, and the pair you sold cost you something before it ever shipped. Neither the payout nor the sale price is your profit. Here is what is taxable, what StockX charges, when it sends a 1099-K and why that form can read lower than your sales, with three invented flips worked into Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>Selling pairs from your own rotation for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Buying releases or restocks to resell is business or hobby income, whatever the forms say. A business reports gross sales on Schedule C and deducts what made them: StockX's fees, <a href="${href("/cost-of-goods-sold")}">what each pair cost</a>, shipping you paid and <a href="${href("/mileage-deduction")}">the miles</a> to pick up and drop off.</p>
  <h2>What StockX charges a seller</h2>
  <p>On the Verified Marketplace, StockX's <a href="${STOCKX_FEES_URL}">seller fees article</a>: &ldquo;${esc(STOCKX_FEES_QUOTE)}&rdquo; and &ldquo;${esc(STOCKX_FEE_BASE_QUOTE)}&rdquo; It lists base transaction fees of 9% at Level 1 down to 7% at Level 5, and a $5.00 minimum seller fee in the U.S. Its other two marketplaces differ. On Listings, &ldquo;${esc(STOCKX_LISTINGS_QUOTE)}&rdquo; And on Live, &ldquo;${esc(STOCKX_LIVE_QUOTE)}&rdquo; with discounts for early sellers. Your Seller Level moves with your sales, so the rate on one sale can differ from the rate on the next: the books should take each fee from your sales history, not from a rate.</p>
  <h2>When StockX sends a 1099-K</h2>
  <p>StockX's <a href="${STOCKX_TAX_URL}">tax and 1099 article</a> (written for the 2025 tax year) says it issues the form to U.S. sellers with $20,000 or more in gross payments and 200 or more transactions, the federal threshold that also holds for 2026 (<a href="${IRS_1099K_FAQ_GENERAL}">IRS general FAQs</a>); some states are lower. The form is in your Hyperwallet portal: &ldquo;${esc(STOCKX_HYPERWALLET_QUOTE)}&rdquo; No form does not mean no income.</p>
  <p>Read the article's definition before you compare the form with your books: &ldquo;${esc(STOCKX_GROSS_QUOTE)}&rdquo; If box 1a adds up payouts, it is your sales less StockX's fees. Report the sale prices on line 1 and the fees on line 10, and the two routes meet at the same net; just do not take the fees off twice. More on matching a form to your books: <a href="${href("/1099-k")}">Form 1099-K for resellers</a>.</p>
  <h2>Three flips worked through</h2>
  <div class="worked">
    <p class="muted">Three invented Verified Marketplace sales by a Level 1 seller, at the rates StockX's fees article lists: a ${pct(STOCKX_LEVEL1.transactionBp)} transaction fee and a ${pct(STOCKX_LEVEL1.processingBp)} processing fee, both taken here on the sale price (the article says so of the transaction fee). Every figure, the costs included, is made up.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Sale</th><th scope="col">Sale price</th><th scope="col">Transaction fee</th><th scope="col">Processing fee</th><th scope="col">Payout</th><th scope="col">What the pair cost</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong>; line 10, commissions and fees, <strong>${cents(L.line10)}</strong>; cost of goods sold (Part III, onto line 4), <strong>${cents(L.cogs)}</strong>. The payouts add up to ${cents(L.payouts)}, which is line 1 less line 10. The profit before any other expense is <strong>${cents(L.profit)}</strong>, less than a fifth of what StockX paid out.</p>
    <p class="muted">Every fee here is above the $5.00 minimum. On a cheap item the minimum can be most of the fee; that is one reason the books read each fee from your file instead of applying a rate.</p>
  </div>
  <h2>Sales tax</h2>
  <p>The sales tax a StockX buyer pays at checkout is collected by StockX, as a marketplace facilitator, in the states that require it (a <a href="${STOCKX_SALES_TAX_SECONDARY}">secondary summary</a>; StockX's help centre had no current article listing the states on ${esc(STOCKX_CHECKED_ON)}). It is the buyer's tax, already handled, so ${esc(SITE_NAME)} keeps it out of your sales and your income. More in <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>StockX Pro's Export History gives the past two years of sales as a CSV (<a href="${STOCKX_EXPORT_URL}">StockX's announcement</a>). StockX does not publish that file's columns, so ${esc(SITE_NAME)} does not guess them: you choose the file once, say which column is the date, the price, each fee and the payout, and the choice is saved for the next file. Each sale lands with its own fees, and a re-imported file adds nothing twice. Record what each pair cost, link it to its sale, and cost of goods follows. Sell on eBay or Grailed too? They go in the same books (see the <a href="${href("/platforms/stockx")}">StockX page</a> and the others). A whole sneaker year, with a release receipt split over a pair to flip and a pair to wear, eBay and a cash sale beside StockX, is on <a href="${href("/sneaker-reselling-taxes")}">sneaker reselling taxes</a>.</p>
  <p class="muted">StockX's articles were read on ${esc(STOCKX_CHECKED_ON)}; fees, levels and thresholds change, so check its help centre and the IRS before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "sx" })}</div>`;
  const text = `# ${title}

StockX pays you the sale price less two fees; neither the payout nor the sale price is your profit.

## Is it taxable?

Personal pairs sold at a loss are not income. Pairs bought to resell are business or hobby income. A business reports gross sales on Schedule C and deducts StockX's fees, what each pair cost, shipping it paid and mileage.

## Seller fees

"${STOCKX_FEES_QUOTE}" "${STOCKX_FEE_BASE_QUOTE}" Base transaction fee 9% at Level 1 to 7% at Level 5; $5.00 minimum seller fee in the U.S. Listings: "${STOCKX_LISTINGS_QUOTE}" Live: "${STOCKX_LIVE_QUOTE}" (${STOCKX_FEES_URL})

## The 1099-K

$20,000 and 200 transactions federally (${IRS_1099K_FAQ_GENERAL}); some states are lower. "${STOCKX_HYPERWALLET_QUOTE}" "${STOCKX_GROSS_QUOTE}" (${STOCKX_TAX_URL}) Report sale prices on line 1 and fees on line 10; do not deduct the fees twice.

## Three flips worked through

Invented Level 1 Verified Marketplace sales: ${STOCKX_EXAMPLE.map((r) => `${r.title}: price ${cents(r.priceCents)}, payout ${cents(stockxFees(r.priceCents).payout)}, cost ${cents(r.costCents)}`).join("; ")}. Schedule C: line 1 ${cents(L.line1)}, line 10 ${cents(L.line10)}, cost of goods ${cents(L.cogs)}; payouts ${cents(L.payouts)}; profit ${cents(L.profit)}.

## Keeping the books

StockX Pro's Export History CSV (${STOCKX_EXPORT_URL}), imported by matching its columns once. Read ${STOCKX_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "StockX taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /reverb-taxes: the search Reverb sellers make ("do I pay taxes on Reverb sales", "Reverb 1099-K",
// "selling my own guitar on Reverb taxes"). The worked month is the app's own fixture
// (apps/seller-books/test/fixtures/reverb-orders-like.csv, invented in the field layout Reverb's help centre
// lists for its orders export; docs/IMPORTERS.md, "Reverb"), which apps/seller-books/test/unit/mapped-import.test.ts
// runs through the real column-mapped import, and test/reverb-taxes.test.mjs re-reads here, so the page, the
// fixture and the importer cannot drift apart. reverb.com and help.reverb.com return 403 to this environment:
// what this page says about Reverb was read through search-engine excerpts of the linked pages on
// 2026-11-28 and 2026-11-29, so nothing is quoted from Reverb and no fee rate is stated as Reverb's.
export const REVERB_CHECKED_ON = "2026-11-29";
export const REVERB_TAX_INFO_URL = "https://reverb.com/page/reverb-sales-tax-information";
export const REVERB_TAX_NEWS_URL =
  "https://reverb.com/news/what-reverb-sellers-need-to-know-about-new-sales-tax-rules";
export const REVERB_1099K_URL =
  "https://help.reverb.com/hc/en-us/articles/41988499111579-What-are-the-US-tax-reporting-requirements-for-2025";
export const REVERB_EXPORT_URL = "https://help.reverb.com/hc/en-us/articles/41988480773019";
export const REVERB_EARNINGS_URL =
  "https://help.reverb.com/hc/en-us/articles/360006133434-Why-are-my-total-earnings-lower-than-what-I-sold-my-gear-for";
/**
 * The fixture's rows, in file order (cents). `kind`: "business" (bought to resell; `costCents` is what it
 * cost), "personal" (the seller's own gear; `paidCents` is what they paid for it) or "cancelled".
 */
export const REVERB_EXAMPLE = [
  {
    id: "R-101",
    title: "Used Stratocaster (bought to resell)",
    kind: "business",
    status: "Shipped",
    totalCents: 103200,
    shippingCents: 6000,
    taxCents: 7200,
    sellingCents: 4800,
    paymentsCents: 3341,
    bumpCents: 900,
    labelCents: 4500,
    payoutCents: 82459,
    costCents: 58000,
  },
  {
    id: "R-102",
    title: "Overdrive pedal",
    kind: "business",
    status: "Delivered",
    totalCents: 10300,
    shippingCents: 800,
    taxCents: 0,
    sellingCents: 515,
    paymentsCents: 378,
    bumpCents: 0,
    labelCents: 950,
    payoutCents: 8457,
    costCents: 4000,
  },
  {
    id: "R-103",
    title: "Delay pedal",
    kind: "cancelled",
    status: "Cancelled",
    totalCents: 9440,
    shippingCents: 800,
    taxCents: 640,
    sellingCents: 0,
    paymentsCents: 0,
    bumpCents: 0,
    labelCents: 0,
    payoutCents: 0,
  },
  {
    id: "R-104",
    title: "Tube amp (my own)",
    kind: "personal",
    status: "Shipped",
    totalCents: 80600,
    shippingCents: 5000,
    taxCents: 5600,
    sellingCents: 3750,
    paymentsCents: 2620,
    bumpCents: 0,
    labelCents: 5200,
    payoutCents: 63430,
    paidCents: 120000,
  },
];
/** The month's figures: Schedule C lines from the business rows, and the gross every sold row adds to. */
export function reverbLines(rows = REVERB_EXAMPLE) {
  const sum = (xs, f) => xs.reduce((a, r) => a + f(r), 0);
  const biz = rows.filter((r) => r.kind === "business");
  const sold = rows.filter((r) => r.kind !== "cancelled");
  const line1 = sum(biz, (r) => r.totalCents - r.taxCents);
  const line10 = sum(biz, (r) => r.sellingCents + r.paymentsCents);
  const line8 = sum(biz, (r) => r.bumpCents);
  const postage = sum(biz, (r) => r.labelCents);
  const cogs = sum(biz, (r) => r.costCents);
  return {
    line1,
    line8,
    line10,
    postage,
    cogs,
    payouts: sum(biz, (r) => r.payoutCents),
    profit: line1 - line8 - line10 - postage - cogs,
    taxCollected: sum(sold, (r) => r.taxCents),
    soldGross: sum(sold, (r) => r.totalCents - r.taxCents),
  };
}

function reverbTaxes() {
  const path = "/reverb-taxes";
  const title = "Reverb taxes for gear sellers";
  const description =
    "Do you pay taxes on Reverb sales? Your own gear or gear you flip, the 1099-K, the sales tax Reverb collects, and one month worked to Schedule C.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = reverbLines();
  const amp = REVERB_EXAMPLE.find((r) => r.kind === "personal");
  const ampSale = amp.totalCents - amp.taxCents - amp.shippingCents;
  const faqs = [
    {
      q: "Do I have to pay taxes on Reverb sales?",
      a: "On gear you bought to resell, yes, on the profit, whether or not a form arrives. Your own guitar, amp or pedal sold for less than you paid is not income and the loss is not deductible. Buying used gear, fixing it up and selling it is usually a business, reported on Schedule C, where Reverb's fees, shipping labels and what the gear cost come off before any tax.",
    },
    {
      q: "Does Reverb send a 1099-K?",
      a: `Reverb is an online marketplace, which the IRS counts as a third party settlement organization: “${IRS_1099K_THRESHOLD_QUOTE}” Some states are lower. Reverb's own help centre has an article on its US tax reporting for 2025. A form can also reach a seller below the line, and the income is reportable either way.`,
    },
    {
      q: "I sold my own gear on Reverb and got a 1099-K. Do I owe tax?",
      a: `Not on gear sold for less than you paid. The 2025 Form 1040 instructions say to enter that part of the form in the entry space at the top of Schedule 1, so it is accounted for without adding to your income. Gear sold for more than you paid is a capital gain (Form 8949 and Schedule D). In the month on this page, the amp is ${cents(ampSale)} of the ${cents(L.soldGross)} sold, bought for ${cents(amp.paidCents)}: none of it is income.`,
    },
    {
      q: "Are Reverb fees tax deductible?",
      a: "For a business, yes: the selling fee and the payment processing fee are costs of selling (Schedule C line 10, commissions and fees), a Bump is advertising (line 8), and a shipping label you bought through Reverb is postage. On your own gear sold at a loss they deduct nothing, because that sale is not income to begin with.",
    },
    {
      q: "Do I collect sales tax on Reverb sales?",
      a: "Not in the states where Reverb is the marketplace facilitator: Reverb collects and sends that tax itself, and sellers cannot opt out. It is the buyer's tax, not your sale and not your income. In a state where Reverb does not collect, and on sales you make off Reverb, your state's own rules apply.",
    },
  ];
  const row = (r) => {
    const note =
      r.kind === "business"
        ? `cost ${cents(r.costCents)}`
        : r.kind === "personal"
          ? `your own; paid ${cents(r.paidCents)}`
          : "not a sale";
    return `        <tr><th scope="row">${esc(r.id)} ${esc(r.title)}</th><td>${esc(r.status)}</td><td>${cents(r.totalCents)}</td><td>${cents(r.shippingCents)}</td><td>${cents(r.taxCents)}</td><td>${cents(r.sellingCents + r.paymentsCents + r.bumpCents)}</td><td>${cents(r.labelCents)}</td><td>${cents(r.payoutCents)}</td><td>${esc(note)}</td></tr>`;
  };
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Most people selling on Reverb are selling one of two things: their own gear, which is rarely taxable, or gear they bought to sell, which is a business. A 1099-K counts both the same way. Here is how to tell them apart, what Reverb takes out of a sale, what the 1099-K counts and the sales tax Reverb handles, with one invented month of Reverb orders worked into Schedule C lines.</p>
  <h2>Your own gear or gear you flip</h2>
  <p>A guitar you played for years and sell for less than you paid is a personal item sold at a loss: not income, and the loss is not deductible. Sold for more than you paid (a vintage piece that went up), it is a capital gain. Both stay off Schedule C (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Gear you buy to resell, from pawn shops, local listings or trade-ins, is business or hobby income, whatever the forms say. A business reports gross sales on Schedule C and deducts what made them: Reverb's fees, shipping, <a href="${href("/cost-of-goods-sold")}">what each piece cost</a>, parts and repairs that went into it, and <a href="${href("/mileage-deduction")}">the miles</a> to pick it up.</p>
  <h2>What comes out of a Reverb sale</h2>
  <p>Reverb's orders export lists, for each order, a selling fee, a Reverb payments fee (payment processing), a Bump fee when you promoted the listing, and a shipping label fee when you bought the label through Reverb, beside the shipping and tax the buyer paid and the order's payout (<a href="${REVERB_EXPORT_URL}">Reverb's article on exporting orders</a>). Reverb's help centre also explains <a href="${REVERB_EARNINGS_URL}">why your earnings are lower than what you sold the gear for</a>. Rates differ by seller and change, so this page states none: the books take each fee from your own export.</p>
  <h2>The 1099-K</h2>
  <p>&ldquo;${esc(IRS_1099K_THRESHOLD_QUOTE)}&rdquo; (<a href="${IRS_1099K}">IRS</a>). Some states set lower thresholds. Reverb has a help article on <a href="${REVERB_1099K_URL}">its US tax reporting for 2025</a>; as its pages were summarised to us (we could not open them directly), the amount it reports is gross, before its fees, and leaves out the sales tax Reverb collected. That means a form counts your own gear and your flips alike, and is higher than your profit by the fees, the shipping you paid and what the gear cost. More on matching a form to your books: <a href="${href("/1099-k")}">Form 1099-K for resellers</a>.</p>
  <h2>One month worked through</h2>
  <div class="worked">
    <p class="muted">Four invented orders in the columns Reverb's orders export lists: two pieces bought to resell, one cancelled order and the seller's own amp. Every figure, the fees and costs included, is made up; none is a Reverb rate.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Order</th><th scope="col">Status</th><th scope="col">Order total</th><th scope="col">Shipping</th><th scope="col">Tax (Reverb's)</th><th scope="col">Reverb fees</th><th scope="col">Label</th><th scope="col">Payout</th><th scope="col">Note</th></tr></thead>
      <tbody>
${REVERB_EXAMPLE.map(row).join("\n")}
      </tbody>
    </table></div>
    <p>Leave out the cancelled order (no sale) and the amp (your own, sold for ${cents(ampSale)} plus shipping after costing ${cents(amp.paidCents)}). The two flips give, on the Schedule C worksheet: line 1, gross receipts, the order totals less the tax Reverb collected, <strong>${cents(L.line1)}</strong>; line 8, advertising (the Bump), <strong>${cents(L.line8)}</strong>; line 10, commissions and fees (selling and payment fees), <strong>${cents(L.line10)}</strong>; line 27a, postage and shipping labels, <strong>${cents(L.postage)}</strong>; cost of goods sold (Part III, onto line 4), <strong>${cents(L.cogs)}</strong>. Their payouts add up to ${cents(L.payouts)}, which is line 1 less lines 8 and 10 and the labels. The profit before any other expense is <strong>${cents(L.profit)}</strong>.</p>
    <p>A gross figure of the kind the form reports would count every sold order before fees and without Reverb's tax: ${cents(L.soldGross)} for this month. The ${cents(L.soldGross - L.line1)} between that and line 1 is the amp, which belongs at the top of Schedule 1 if the form includes it, not on Schedule C.</p>
  </div>
  <h2>Sales tax</h2>
  <p>Reverb's <a href="${REVERB_TAX_INFO_URL}">sales tax page</a> says it collects and remits sales tax as the marketplace facilitator in the states with those laws, and that sellers cannot opt out (its <a href="${REVERB_TAX_NEWS_URL}">news post on the change</a> said the same when it began). The tax in the example's Tax column, ${cents(L.taxCollected)} on the sold orders, is the buyer's, already handled, so ${esc(SITE_NAME)} keeps it out of your sales, your income and the tax you collected yourself. In other states, and on sales off Reverb, your own state's rules apply: <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Export your orders from the Orders page in your Reverb shop (a start and end date, then Export) and import the CSV. Reverb lists the export's fields but not their exact headers, so ${esc(SITE_NAME)} suggests a match for each column and you confirm it once: the order total as the price, with shipping and tax taken back out; each fee on its own line, with the total-fees column left out so nothing counts twice; cancelled orders skipped. The choice is saved for the next file. ${esc(SITE_NAME)} books every row you import and cannot tell your own gear from stock, so take your personal sales out of the file first. Record what each flip cost, link it to its sale, and cost of goods follows. Sell on eBay or Facebook Marketplace too? They go in the same books (see the <a href="${href("/platforms/reverb")}">Reverb page</a>).</p>
  <p class="muted">Reverb's pages were read through search-engine excerpts on ${esc(REVERB_CHECKED_ON)} (reverb.com did not answer our reader directly). Fees, thresholds and the states Reverb collects in change, so check Reverb's help centre and the IRS before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "rv" })}</div>`;
  const text = `# ${title}

Your own gear sold at a loss is not income; gear bought to resell is a business. A 1099-K counts both.

## Your own gear or gear you flip

Personal gear sold for less than you paid: not income, loss not deductible. Sold for more: a capital gain (Form 8949, Schedule D). Gear bought to resell: Schedule C, less Reverb's fees, shipping, cost of goods and mileage.

## What comes out of a Reverb sale

Selling fee, Reverb payments fee, Bump fee, shipping label fee, each a column of the orders export (${REVERB_EXPORT_URL}). No rate is stated here.

## The 1099-K

"${IRS_1099K_THRESHOLD_QUOTE}" Some states are lower. Reverb's 2025 reporting article: ${REVERB_1099K_URL}. As summarised (not read directly), the amount is gross, before fees, without Reverb-collected tax.

## One month worked through

Invented orders: ${REVERB_EXAMPLE.map((r) => `${r.id} ${r.title} (${r.status}): total ${cents(r.totalCents)}, shipping ${cents(r.shippingCents)}, tax ${cents(r.taxCents)}, payout ${cents(r.payoutCents)}`).join("; ")}. The two flips: line 1 ${cents(L.line1)}, line 8 ${cents(L.line8)}, line 10 ${cents(L.line10)}, line 27a postage ${cents(L.postage)}, cost of goods ${cents(L.cogs)}; payouts ${cents(L.payouts)}; profit ${cents(L.profit)}. Gross of every sold order without tax: ${cents(L.soldGross)}; the ${cents(L.soldGross - L.line1)} gap is the seller's own amp (Schedule 1 entry space if reported).

## Sales tax

Reverb collects and remits as marketplace facilitator; sellers cannot opt out (${REVERB_TAX_INFO_URL}). Kept out of income.

## Keeping the books

Orders CSV from the Reverb shop's Orders page, imported by matching its columns once; personal sales taken out of the file first. Read ${REVERB_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Reverb taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /discogs-taxes: the search Discogs sellers make ("do I pay taxes on Discogs sales", "Discogs 1099-K",
// "selling my record collection on Discogs taxes"). The worked month is the app's own fixture
// (apps/seller-books/test/fixtures/discogs-orders-like.csv, invented in the layout the app's Discogs test
// writes from Discogs' description of its fee statement; docs/IMPORTERS.md, "Discogs"), which
// apps/seller-books/test/unit/mapped-import.test.ts runs through the real column-mapped import, and
// test/discogs-taxes.test.mjs re-reads here, so the page, the fixture and the importer cannot drift apart.
// support.discogs.com does not answer this environment: what this page says about Discogs was read through
// search-engine excerpts of the linked articles on 2026-11-29 (the same reads IMPORTERS.md records), so
// nothing is quoted from Discogs, no fee rate is stated as Discogs', and nothing is said about which form
// Discogs or PayPal sends.
export const DISCOGS_CHECKED_ON = "2026-11-29";
export const DISCOGS_TAX_FAQ_URL = "https://support.discogs.com/hc/articles/4409783155981";
export const DISCOGS_FEE_URL = "https://support.discogs.com/hc/articles/7485742491789";
export const DISCOGS_STATEMENT_URL = "https://support.discogs.com/hc/articles/4422862070029";
/**
 * The fixture's rows, in file order (cents). `kind`: "business" (bought to resell; `costCents` is what it
 * cost), "personal" (from the seller's own collection; `paidCents` is what they paid) or "cancelled".
 * `mfTaxCents` is the tax Discogs collected as the marketplace facilitator: the buyer's, not the seller's.
 */
export const DISCOGS_EXAMPLE = [
  {
    id: "D-201",
    title: "Blue Note reissue LP (bought to resell)",
    kind: "business",
    status: "Shipped",
    itemCents: 4500,
    shippingCents: 600,
    mfTaxCents: 408,
    discogsFeeCents: 459,
    paypalFeeCents: 213,
    payoutCents: 4428,
    costCents: 1200,
  },
  {
    id: "D-202",
    title: "1970s prog LP (bought to resell)",
    kind: "business",
    status: "Shipped",
    itemCents: 8000,
    shippingCents: 800,
    mfTaxCents: 704,
    discogsFeeCents: 880,
    paypalFeeCents: 362,
    payoutCents: 7558,
    costCents: 2500,
  },
  {
    id: "D-203",
    title: "Jazz 45",
    kind: "cancelled",
    status: "Cancelled",
    itemCents: 1500,
    shippingCents: 400,
    mfTaxCents: 152,
    discogsFeeCents: 0,
    paypalFeeCents: 0,
    payoutCents: 0,
  },
  {
    id: "D-204",
    title: "First pressing (my own collection)",
    kind: "personal",
    status: "Shipped",
    itemCents: 3000,
    shippingCents: 600,
    mfTaxCents: 288,
    discogsFeeCents: 360,
    paypalFeeCents: 166,
    payoutCents: 3074,
    paidCents: 5500,
  },
];
/** Postage the seller bought for the two flips outside Discogs (the export has no label column): invented. */
export const DISCOGS_POSTAGE_CENTS = 1140;
/** The month's figures: Schedule C lines from the business rows, and the gross every sold row adds to. */
export function discogsLines(rows = DISCOGS_EXAMPLE, postage = DISCOGS_POSTAGE_CENTS) {
  const sum = (xs, f) => xs.reduce((a, r) => a + f(r), 0);
  const biz = rows.filter((r) => r.kind === "business");
  const sold = rows.filter((r) => r.kind !== "cancelled");
  const line1 = sum(biz, (r) => r.itemCents + r.shippingCents);
  const line10 = sum(biz, (r) => r.discogsFeeCents + r.paypalFeeCents);
  const cogs = sum(biz, (r) => r.costCents);
  return {
    line1,
    line10,
    postage,
    cogs,
    payouts: sum(biz, (r) => r.payoutCents),
    profit: line1 - line10 - postage - cogs,
    taxCollected: sum(sold, (r) => r.mfTaxCents),
    soldGross: sum(sold, (r) => r.itemCents + r.shippingCents),
  };
}

function discogsTaxes() {
  const path = "/discogs-taxes";
  const title = "Discogs taxes for record sellers";
  const description =
    "Do you pay taxes on Discogs sales? Your own collection or records you flip, the 1099-K, the sales tax Discogs collects, and a month worked to Schedule C.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = discogsLines();
  const own = DISCOGS_EXAMPLE.find((r) => r.kind === "personal");
  const ownSale = own.itemCents + own.shippingCents;
  const faqs = [
    {
      q: "Do I have to pay taxes on Discogs sales?",
      a: "On records you bought to resell, yes, on the profit, whether or not a form arrives. A record from your own collection sold for less than you paid is not income and the loss is not deductible. Digging crates, buying collections and selling the records is usually a business, reported on Schedule C, where the Discogs fee, PayPal's fee, postage and what the records cost come off before any tax.",
    },
    {
      q: "I'm selling my record collection on Discogs. Is that taxable?",
      a: `Records sold for less than you paid for them are not income. Records that sold for more than you paid (an original pressing bought cheap years ago) are a capital gain, reported on Form 8949 and Schedule D, not Schedule C. Keep what you can of what you paid; with no record of it, ask a tax professional how to support a cost. In the month on this page, the first pressing is ${cents(ownSale)} of the ${cents(L.soldGross)} sold, bought for ${cents(own.paidCents)}: none of it is income.`,
    },
    {
      q: "Will I get a 1099-K for Discogs sales?",
      a: `A form comes from whoever processed the payments, and the IRS line is: “${IRS_1099K_THRESHOLD_QUOTE}” Some states are lower. The form counts gross payments, before fees, and counts your own collection and your flips alike. Below the line there may be no form, and the profit is reportable either way.`,
    },
    {
      q: "Are Discogs fees tax deductible?",
      a: "For a business, yes: the Discogs selling fee and the payment processor's fee are costs of selling (Schedule C line 10, commissions and fees), and postage you buy is line 27a. On your own records sold at a loss they deduct nothing, because that sale is not income to begin with.",
    },
    {
      q: "Do I collect sales tax on Discogs sales?",
      a: "Not in the US states where Discogs is the marketplace facilitator: Discogs collects and sends that tax itself, and sellers cannot opt out there. It is the buyer's tax, not your income. Tax you set for a state where Discogs does not collect is yours to report and pay to that state, and so is tax on sales you make off Discogs.",
    },
  ];
  const row = (r) => {
    const note =
      r.kind === "business"
        ? `cost ${cents(r.costCents)}`
        : r.kind === "personal"
          ? `your own; paid ${cents(r.paidCents)}`
          : "not a sale";
    return `        <tr><th scope="row">${esc(r.id)} ${esc(r.title)}</th><td>${esc(r.status)}</td><td>${cents(r.itemCents)}</td><td>${cents(r.shippingCents)}</td><td>${cents(r.mfTaxCents)}</td><td>${cents(r.discogsFeeCents)}</td><td>${cents(r.paypalFeeCents)}</td><td>${cents(r.payoutCents)}</td><td>${esc(note)}</td></tr>`;
  };
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Most people selling on Discogs are selling one of two things: records from their own collection, which are rarely taxable, or records they bought to sell, which is a business. A 1099-K counts both the same way. Here is how to tell them apart, what comes out of a Discogs sale, what the 1099-K counts and the sales tax Discogs handles, with one invented month of Discogs orders worked into Schedule C lines.</p>
  <h2>Your own collection or records you flip</h2>
  <p>A record you bought to listen to and sell for less than you paid is a personal item sold at a loss: not income, and the loss is not deductible. Sold for more than you paid (an original pressing that went up), it is a capital gain. Both stay off Schedule C (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Records you buy to resell, from estate sales, thrift stores, record fairs or whole collections, are business or hobby income, whatever the forms say. A business reports gross sales on Schedule C and deducts what made them: the Discogs fee, the payment fee, postage and mailers, <a href="${href("/cost-of-goods-sold")}">what each record cost</a>, and <a href="${href("/mileage-deduction")}">the miles</a> to a collection pickup. A collection bought for one price is split across its records: see <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a> for lots.</p>
  <h2>What comes out of a Discogs sale</h2>
  <p>Discogs charges its selling fee on the item price and the shipping (<a href="${DISCOGS_FEE_URL}">Discogs on its selling fee</a>), and the payment processor takes its own fee. Discogs' monthly fee statement lists, per order, the Discogs fee, any tax charged on that fee (sellers in some countries pay VAT or GST on it), the PayPal fee and the payout (<a href="${DISCOGS_STATEMENT_URL}">Discogs on its transaction history</a>). Rates differ by seller and change, so this page states none: the books take each fee from your own file.</p>
  <h2>The 1099-K</h2>
  <p>&ldquo;${esc(IRS_1099K_THRESHOLD_QUOTE)}&rdquo; (<a href="${IRS_1099K}">IRS</a>). Some states set lower thresholds. The form comes from whoever processed your payments, and it reports gross payments, before fees. That means it counts your own collection and your flips alike, and is higher than your profit by the fees, the postage you paid and what the records cost. More on matching a form to your books: <a href="${href("/1099-k")}">Form 1099-K for resellers</a>; if your Discogs money arrives through PayPal, see <a href="${href("/paypal-taxes")}">PayPal taxes</a> too, so the same sale is not counted twice.</p>
  <h2>One month worked through</h2>
  <div class="worked">
    <p class="muted">Four invented orders in a layout like Discogs' fee statement: two records bought to resell, one cancelled order and a record from the seller's own collection. Every figure, the fees and costs included, is made up; none is a Discogs rate.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Order</th><th scope="col">Status</th><th scope="col">Item price</th><th scope="col">Shipping</th><th scope="col">Tax (Discogs')</th><th scope="col">Discogs fee</th><th scope="col">PayPal fee</th><th scope="col">Payout</th><th scope="col">Note</th></tr></thead>
      <tbody>
${DISCOGS_EXAMPLE.map(row).join("\n")}
      </tbody>
    </table></div>
    <p>Leave out the cancelled order (no sale) and the first pressing (your own, sold for ${cents(ownSale)} with shipping after costing ${cents(own.paidCents)}). The two flips give, on the Schedule C worksheet: line 1, gross receipts, the item prices and the shipping charged, without the tax Discogs collected, <strong>${cents(L.line1)}</strong>; line 10, commissions and fees (the Discogs and PayPal fees), <strong>${cents(L.line10)}</strong>; line 27a, postage, <strong>${cents(L.postage)}</strong> bought outside Discogs and entered as an expense; cost of goods sold (Part III, onto line 4), <strong>${cents(L.cogs)}</strong>. Their payouts add up to ${cents(L.payouts)}, which is line 1 less line 10. The profit before any other expense is <strong>${cents(L.profit)}</strong>.</p>
    <p>A gross figure of the kind the form reports would count every sold order before fees and without Discogs' tax: ${cents(L.soldGross)} for this month. The ${cents(L.soldGross - L.line1)} between that and line 1 is the first pressing, which belongs at the top of Schedule 1 if the form includes it, not on Schedule C.</p>
  </div>
  <h2>Sales tax</h2>
  <p>Discogs says it collects and sends the tax on orders under US marketplace facilitator laws (and VAT and GST abroad), that sellers cannot opt out in those states, and that US sales tax a seller sets for other states goes to the seller (<a href="${DISCOGS_TAX_FAQ_URL}">Discogs' taxes FAQ</a>). In the example, the ${cents(L.taxCollected)} Discogs collected on the sold orders is the buyer's, already handled, so it stays out of your sales and your income. Because a Discogs file can hold either kind of tax, ${esc(SITE_NAME)} counts a tax column you match as yours and says so on its sales tax report: match the tax you charged, not Discogs'. More: <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Export your orders from your Discogs seller dashboard as CSV and import it. Discogs does not publish the export's exact headers, so ${esc(SITE_NAME)} suggests a match for each column and you confirm it once: item price, shipping, the Discogs fee and the payment fee on their own lines, a tax charged on the fee as another fee, and no column of the tax Discogs collected or of a rate counted as money; cancelled orders skipped. The choice is saved for the next file. ${esc(SITE_NAME)} books every row you import and cannot tell your own records from stock, so take your personal sales out of the file first. Record what each record or collection cost, link it to its sale, and cost of goods follows. Sell on eBay or Reverb too? They go in the same books (see the <a href="${href("/platforms/discogs")}">Discogs page</a>).</p>
  <p class="muted">Discogs' pages were read through search-engine excerpts on ${esc(DISCOGS_CHECKED_ON)} (support.discogs.com did not answer our reader directly). Fees, thresholds and the states Discogs collects in change, so check Discogs' help centre and the IRS before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "dg" })}</div>`;
  const text = `# ${title}

Records from your own collection sold at a loss are not income; records bought to resell are a business. A 1099-K counts both.

## Your own collection or records you flip

Personal records sold for less than you paid: not income, loss not deductible. Sold for more: a capital gain (Form 8949, Schedule D). Records bought to resell: Schedule C, less the Discogs fee, the payment fee, postage, cost of goods and mileage.

## What comes out of a Discogs sale

The Discogs selling fee, charged on item price and shipping (${DISCOGS_FEE_URL}); the payment processor's fee; tax on the fee in some countries. The fee statement lists each per order (${DISCOGS_STATEMENT_URL}). No rate is stated here.

## The 1099-K

"${IRS_1099K_THRESHOLD_QUOTE}" Some states are lower. The form comes from whoever processed the payments and reports gross, before fees.

## One month worked through

Invented orders: ${DISCOGS_EXAMPLE.map((r) => `${r.id} ${r.title} (${r.status}): item ${cents(r.itemCents)}, shipping ${cents(r.shippingCents)}, Discogs-collected tax ${cents(r.mfTaxCents)}, payout ${cents(r.payoutCents)}`).join("; ")}. The two flips: line 1 ${cents(L.line1)}, line 10 ${cents(L.line10)}, line 27a postage ${cents(L.postage)}, cost of goods ${cents(L.cogs)}; payouts ${cents(L.payouts)}; profit ${cents(L.profit)}. Gross of every sold order without tax: ${cents(L.soldGross)}; the ${cents(L.soldGross - L.line1)} gap is the seller's own record (Schedule 1 entry space if reported).

## Sales tax

Discogs collects and remits as marketplace facilitator in the US states with those laws; sellers cannot opt out there; tax a seller sets for other states is the seller's (${DISCOGS_TAX_FAQ_URL}). Discogs-collected tax is kept out of income.

## Keeping the books

Orders CSV from the Discogs seller dashboard, imported by matching its columns once; personal sales taken out of the file first. Read ${DISCOGS_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Discogs taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /grailed-taxes: the searches Grailed sellers make ("do I pay taxes on Grailed sales", "Grailed 1099-K",
// "selling my clothes on Grailed taxes"). The worked month is the app's own fixture
// (apps/seller-books/test/fixtures/grailed-sales-sheet.csv, invented): Grailed offers no sales export we
// could find (docs/IMPORTERS.md, "Column-mapped CSV"), so the fixture is the kind of sheet a seller keeps of
// their sold listings, and apps/seller-books/test/unit/mapped-import.test.ts runs it through the real
// column-mapped import with the suggested mapping. test/grailed-taxes.test.mjs re-reads it here, so the page,
// the fixture and the importer cannot drift apart. support.grailed.com and help.grailed.com do not answer
// this environment: Grailed's fee article was read through search-engine excerpts on 2026-11-29, so nothing
// is quoted from Grailed, no fee rate is stated as Grailed's, and nothing is said about who sends the 1099-K.
export const GRAILED_CHECKED_ON = "2026-11-29";
export const GRAILED_FEES_URL =
  "https://support.grailed.com/hc/en-us/articles/30282580172045-What-are-the-fees";
/**
 * The fixture's rows, in file order (cents). `kind`: "business" (bought to resell; `costCents` is what it
 * cost), "personal" (from the seller's own wardrobe; `paidCents` is what they paid) or "cancelled".
 * `mfTaxCents` is the tax Grailed collected as the marketplace: the buyer's, not the seller's.
 */
export const GRAILED_EXAMPLE = [
  {
    id: "G-301",
    title: "Selvedge jeans (bought to resell)",
    kind: "business",
    status: "Sold",
    itemCents: 14000,
    shippingCents: 1500,
    mfTaxCents: 1240,
    commissionCents: 1260,
    processingCents: 590,
    labelCents: 950,
    payoutCents: 12700,
    costCents: 4500,
  },
  {
    id: "G-302",
    title: "Vintage field jacket (bought to resell)",
    kind: "business",
    status: "Sold",
    itemCents: 9500,
    shippingCents: 1200,
    mfTaxCents: 856,
    commissionCents: 570,
    processingCents: 420,
    labelCents: 875,
    payoutCents: 8835,
    costCents: 2200,
  },
  {
    id: "G-303",
    title: "Leather boots",
    kind: "cancelled",
    status: "Cancelled",
    itemCents: 21000,
    shippingCents: 0,
    mfTaxCents: 1680,
    commissionCents: 0,
    processingCents: 0,
    labelCents: 0,
    payoutCents: 0,
  },
  {
    id: "G-304",
    title: "Designer overcoat (my own wardrobe)",
    kind: "personal",
    status: "Sold",
    itemCents: 38000,
    shippingCents: 0,
    mfTaxCents: 3040,
    commissionCents: 3420,
    processingCents: 1375,
    labelCents: 1420,
    payoutCents: 31785,
    paidCents: 90000,
  },
];
/** The month's figures: Schedule C lines from the business rows, and the gross every sold row adds to. */
export function grailedLines(rows = GRAILED_EXAMPLE) {
  const sum = (xs, f) => xs.reduce((a, r) => a + f(r), 0);
  const biz = rows.filter((r) => r.kind === "business");
  const sold = rows.filter((r) => r.kind !== "cancelled");
  const line1 = sum(biz, (r) => r.itemCents + r.shippingCents);
  const line10 = sum(biz, (r) => r.commissionCents + r.processingCents);
  const postage = sum(biz, (r) => r.labelCents);
  const cogs = sum(biz, (r) => r.costCents);
  return {
    line1,
    line10,
    postage,
    cogs,
    payouts: sum(biz, (r) => r.payoutCents),
    profit: line1 - line10 - postage - cogs,
    taxCollected: sum(sold, (r) => r.mfTaxCents),
    soldGross: sum(sold, (r) => r.itemCents + r.shippingCents),
  };
}

function grailedTaxes() {
  const path = "/grailed-taxes";
  const title = "Grailed taxes for resellers";
  const description =
    "Do you pay taxes on Grailed sales? Your own clothes or pieces you flip, the 1099-K, the sales tax Grailed collects, and a month worked to Schedule C.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = grailedLines();
  const own = GRAILED_EXAMPLE.find((r) => r.kind === "personal");
  const ownSale = own.itemCents + own.shippingCents;
  const faqs = [
    {
      q: "Do I have to pay taxes on Grailed sales?",
      a: "On pieces you bought to resell, yes, on the profit, whether or not a form arrives. Clothes from your own wardrobe sold for less than you paid are not income, and the loss is not deductible. Buying at thrift stores, sample sales or retail drops and selling on Grailed is usually a business, reported on Schedule C, where Grailed's commission, the processing fee, shipping labels and what each piece cost come off before any tax.",
    },
    {
      q: "I'm selling my own clothes on Grailed. Is that taxable?",
      a: `Clothes sold for less than you paid for them are not income. A piece that sold for more than you paid (a collaboration bought at retail that went up) is a capital gain, reported on Form 8949 and Schedule D, not Schedule C. Keep the receipt or order email for anything you sell above what you paid. In the month on this page, the overcoat is ${cents(ownSale)} of the ${cents(L.soldGross)} sold, bought for ${cents(own.paidCents)}: none of it is income.`,
    },
    {
      q: "Will I get a 1099-K for Grailed sales?",
      a: `A form comes from whoever processed the payments, and the IRS line is: “${IRS_1099K_THRESHOLD_QUOTE}” Some states are lower. The form counts gross payments, before fees, and counts your own wardrobe and your flips alike. Below the line there may be no form, and the profit is reportable either way.`,
    },
    {
      q: "Are Grailed fees tax deductible?",
      a: "For a business, yes: Grailed's commission and the payment processing fee are costs of selling (Schedule C line 10, commissions and fees), and the shipping labels you pay for are line 27a. On your own clothes sold at a loss they deduct nothing, because that sale is not income to begin with.",
    },
    {
      q: "Do I collect sales tax on Grailed sales?",
      a: "Grailed charges the buyer sales tax at checkout and sends it to the states with marketplace facilitator laws, so in those states it is the buyer's tax, handled by Grailed, and not your income. Sales you make off Grailed, at a pop-up or to a buyer paying you directly, are yours to collect and report where your state requires it.",
    },
  ];
  const row = (r) => {
    const note =
      r.kind === "business"
        ? `cost ${cents(r.costCents)}`
        : r.kind === "personal"
          ? `your own; paid ${cents(r.paidCents)}`
          : "not a sale";
    return `        <tr><th scope="row">${esc(r.id)} ${esc(r.title)}</th><td>${esc(r.status)}</td><td>${cents(r.itemCents)}</td><td>${cents(r.shippingCents)}</td><td>${cents(r.mfTaxCents)}</td><td>${cents(r.commissionCents)}</td><td>${cents(r.processingCents)}</td><td>${cents(r.labelCents)}</td><td>${cents(r.payoutCents)}</td><td>${esc(note)}</td></tr>`;
  };
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">People selling on Grailed are selling one of two things: clothes from their own wardrobe, which are rarely taxable, or pieces they bought to sell, which is a business. A 1099-K counts both the same way. Here is how to tell them apart, what comes out of a Grailed sale, what the 1099-K counts and the sales tax Grailed handles, with one invented month of Grailed sales worked into Schedule C lines.</p>
  <h2>Your own wardrobe or pieces you flip</h2>
  <p>A jacket you bought to wear and sell for less than you paid is a personal item sold at a loss: not income, and the loss is not deductible. Sold for more than you paid (a limited release bought at retail), it is a capital gain. Both stay off Schedule C (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Pieces you buy to resell, from thrift stores, sample sales, outlets, drops or other marketplaces, are business or hobby income, whatever the forms say. A business reports gross sales on Schedule C and deducts what made them: Grailed's commission, the processing fee, shipping labels and mailers, <a href="${href("/cost-of-goods-sold")}">what each piece cost</a>, and <a href="${href("/mileage-deduction")}">the miles</a> to the stores you source from.</p>
  <h2>What comes out of a Grailed sale</h2>
  <p>Grailed takes a commission on each sale, and a payment processing fee comes off as well; a shipping label bought through Grailed comes out of the payout too (<a href="${GRAILED_FEES_URL}">Grailed on its fees</a>). Grailed has changed its commission more than once, and the processing fee differs for domestic and international sales, so this page states no rate: the books take each fee from your own records, sale by sale.</p>
  <h2>The 1099-K</h2>
  <p>&ldquo;${esc(IRS_1099K_THRESHOLD_QUOTE)}&rdquo; (<a href="${IRS_1099K}">IRS</a>). Some states set lower thresholds. The form comes from whoever processed your payments, and it reports gross payments, before fees. That means it counts your own wardrobe and your flips alike, and is higher than your profit by the fees, the labels and what the pieces cost. More on matching a form to your books: <a href="${href("/1099-k")}">Form 1099-K for resellers</a>; if your Grailed money arrives through PayPal, see <a href="${href("/paypal-taxes")}">PayPal taxes</a> too, so the same sale is not counted twice.</p>
  <h2>One month worked through</h2>
  <div class="worked">
    <p class="muted">Four invented sales, as a seller might keep them in a sheet: two pieces bought to resell, one cancelled order and a coat from the seller's own wardrobe. Every figure, the fees and costs included, is made up; none is a Grailed rate.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Sale</th><th scope="col">Status</th><th scope="col">Sold price</th><th scope="col">Shipping</th><th scope="col">Tax (Grailed's)</th><th scope="col">Commission</th><th scope="col">Processing</th><th scope="col">Label</th><th scope="col">Payout</th><th scope="col">Note</th></tr></thead>
      <tbody>
${GRAILED_EXAMPLE.map(row).join("\n")}
      </tbody>
    </table></div>
    <p>Leave out the cancelled order (no sale) and the overcoat (your own, sold for ${cents(ownSale)} after costing ${cents(own.paidCents)}). The two flips give, on the Schedule C worksheet: line 1, gross receipts, the sold prices and the shipping the buyers paid, without the tax Grailed collected, <strong>${cents(L.line1)}</strong>; line 10, commissions and fees (commission and processing), <strong>${cents(L.line10)}</strong>; line 27a, postage, the two labels, <strong>${cents(L.postage)}</strong>; cost of goods sold (Part III, onto line 4), <strong>${cents(L.cogs)}</strong>. Their payouts add up to ${cents(L.payouts)}, which is line 1 less line 10 and the labels. The profit before any other expense is <strong>${cents(L.profit)}</strong>.</p>
    <p>A gross figure of the kind the form reports would count every sold order before fees and without Grailed's tax: ${cents(L.soldGross)} for this month. The ${cents(L.soldGross - L.line1)} between that and line 1 is the overcoat, which belongs at the top of Schedule 1 if the form includes it, not on Schedule C. One designer piece of your own can be most of a month's gross, which is why a 1099-K from a Grailed seller often looks far larger than the business.</p>
  </div>
  <h2>Sales tax</h2>
  <p>Grailed adds sales tax for the buyer at checkout and collects and sends it in the states whose marketplace facilitator laws require it. In the example, the ${cents(L.taxCollected)} collected on the sold orders is the buyer's, already handled, so it stays out of your sales and your income. ${esc(SITE_NAME)} keeps the tax on Grailed sales out of your books and off the tax you collected yourself. More: <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Grailed offers no sales export we could find, so keep a sheet of your sold listings (one row per sale: date, price, shipping, each fee, the label and the payout) and import it as CSV. ${esc(SITE_NAME)} suggests a match for each column and you confirm it once: the commission and the processing fee on their own lines, the label as postage, and no column of the tax Grailed collected counted as money; cancelled orders skipped. The choice is saved for the next file, and a re-imported file adds nothing twice. ${esc(SITE_NAME)} books every row you import and cannot tell your own clothes from stock, so leave your personal sales out of the sheet. Record what each piece cost, link it to its sale, and cost of goods follows. Sell on eBay, Depop or StockX too? They go in the same books (see the <a href="${href("/platforms/grailed")}">Grailed page</a>).</p>
  <p class="muted">Grailed's fee page was read through search-engine excerpts on ${esc(GRAILED_CHECKED_ON)} (Grailed's help centre did not answer our reader directly), and what this page says about Grailed's sales tax comes from secondary sources, not a Grailed page. Fees, thresholds and the states Grailed collects in change, so check Grailed's help centre and the IRS before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "gr" })}</div>`;
  const text = `# ${title}

Clothes from your own wardrobe sold at a loss are not income; pieces bought to resell are a business. A 1099-K counts both.

## Your own wardrobe or pieces you flip

Personal clothes sold for less than you paid: not income, loss not deductible. Sold for more: a capital gain (Form 8949, Schedule D). Pieces bought to resell: Schedule C, less Grailed's commission, the processing fee, shipping labels, cost of goods and mileage.

## What comes out of a Grailed sale

Grailed's commission, a payment processing fee, and a shipping label bought through Grailed (${GRAILED_FEES_URL}). No rate is stated here.

## The 1099-K

"${IRS_1099K_THRESHOLD_QUOTE}" Some states are lower. The form comes from whoever processed the payments and reports gross, before fees.

## One month worked through

Invented sales: ${GRAILED_EXAMPLE.map((r) => `${r.id} ${r.title} (${r.status}): price ${cents(r.itemCents)}, shipping ${cents(r.shippingCents)}, Grailed-collected tax ${cents(r.mfTaxCents)}, payout ${cents(r.payoutCents)}`).join("; ")}. The two flips: line 1 ${cents(L.line1)}, line 10 ${cents(L.line10)}, line 27a labels ${cents(L.postage)}, cost of goods ${cents(L.cogs)}; payouts ${cents(L.payouts)}; profit ${cents(L.profit)}. Gross of every sold order without tax: ${cents(L.soldGross)}; the ${cents(L.soldGross - L.line1)} gap is the seller's own coat (Schedule 1 entry space if reported).

## Sales tax

Grailed charges the buyer sales tax and remits it in the states with marketplace facilitator laws; that tax is kept out of income.

## Keeping the books

Grailed has no sales export we could find: a sheet of sold listings, imported as CSV by matching its columns once; personal sales left out. Read ${GRAILED_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Grailed taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /offerup-taxes: the searches OfferUp sellers make ("do I pay taxes on OfferUp sales", "OfferUp 1099-K",
// "selling stuff on OfferUp taxes"). OfferUp is mostly local pickups, paid in cash or off the app, plus
// shipped sales paid through OfferUp. The worked month is the app's own fixture
// (apps/seller-books/test/fixtures/offerup-shipped-sales.csv, invented): OfferUp offers no sales export we
// could find (docs/IMPORTERS.md, "OfferUp"), so the fixture is a sheet a seller keeps of their shipped sales,
// and apps/seller-books/test/unit/mapped-import.test.ts runs it through the real column-mapped import with the
// suggested mapping; the local cash sale is a direct sale, typed in. test/offerup-taxes.test.mjs re-reads the
// fixture here. help.offerup.com does not answer this environment: its sales tax and 1099-K articles were read
// through search-engine excerpts on 2026-11-29, so nothing is quoted from OfferUp and no fee rate is stated.
export const OFFERUP_CHECKED_ON = "2026-11-29";
export const OFFERUP_TAX_URL = "https://help.offerup.com/hc/en-us/articles/360032329751";
export const OFFERUP_1099K_URL = "https://help.offerup.com/hc/en-us/articles/360032336471";
/**
 * The fixture's rows (shipped sales), in file order (cents). `kind`: "business" (bought to resell;
 * `costCents`), "personal" (the seller's own; `paidCents`) or "cancelled". `mfTaxCents` is the tax OfferUp
 * collected as the marketplace: the buyer's, not the seller's.
 */
export const OFFERUP_EXAMPLE = [
  {
    id: "O-501",
    title: "Cast-iron skillet set (bought to resell)",
    kind: "business",
    status: "Sold",
    itemCents: 8500,
    mfTaxCents: 723,
    feeCents: 980,
    payoutCents: 7520,
    costCents: 1200,
  },
  {
    id: "O-502",
    title: "Vintage Pyrex bowls (bought to resell)",
    kind: "business",
    status: "Sold",
    itemCents: 6400,
    mfTaxCents: 544,
    feeCents: 745,
    payoutCents: 5655,
    costCents: 900,
  },
  {
    id: "O-503",
    title: "Kids' bike",
    kind: "cancelled",
    status: "Cancelled",
    itemCents: 12000,
    mfTaxCents: 0,
    feeCents: 0,
    payoutCents: 0,
  },
  {
    id: "O-504",
    title: "Stand mixer (my own kitchen)",
    kind: "personal",
    status: "Sold",
    itemCents: 15000,
    mfTaxCents: 1275,
    feeCents: 1820,
    payoutCents: 13180,
    paidCents: 32900,
  },
];
/** The same month's local pickup, paid in cash: in no OfferUp file, typed in as a direct sale. */
export const OFFERUP_LOCAL = {
  title: "Oak side table (bought to resell), local pickup, cash",
  itemCents: 4000,
  costCents: 1000,
};
/** The month's figures: Schedule C lines from the business sales, and the shipped gross a 1099-K counts. */
export function offerupLines(rows = OFFERUP_EXAMPLE, local = OFFERUP_LOCAL) {
  const sum = (xs, f) => xs.reduce((a, r) => a + f(r), 0);
  const biz = rows.filter((r) => r.kind === "business");
  const sold = rows.filter((r) => r.kind !== "cancelled");
  const shipped1 = sum(biz, (r) => r.itemCents);
  const line1 = shipped1 + local.itemCents;
  const line10 = sum(biz, (r) => r.feeCents);
  const cogs = sum(biz, (r) => r.costCents) + local.costCents;
  return {
    shipped1,
    line1,
    line10,
    cogs,
    payouts: sum(biz, (r) => r.payoutCents),
    profit: line1 - line10 - cogs,
    taxCollected: sum(sold, (r) => r.mfTaxCents),
    shippedGross: sum(sold, (r) => r.itemCents),
  };
}

function offerupTaxes() {
  const path = "/offerup-taxes";
  const title = "OfferUp taxes for resellers";
  const description =
    "Do you pay taxes on OfferUp sales? Cash pickups and shipped orders, the 1099-K that counts only shipped sales, OfferUp's sales tax, a month worked out.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = offerupLines();
  const own = OFFERUP_EXAMPLE.find((r) => r.kind === "personal");
  const faqs = [
    {
      q: "Do I have to pay taxes on OfferUp sales?",
      a: "On things you bought to resell, yes, on the profit, whether you were paid in cash at a pickup or through the app, and whether or not a form arrives. Your own furniture, tools or electronics sold for less than you paid are not income, and the loss is not deductible. Buying at garage sales, thrift stores or estate sales and reselling on OfferUp is usually a business, reported on Schedule C, where OfferUp's fees and what each item cost come off before any tax.",
    },
    {
      q: "Does OfferUp report cash sales to the IRS?",
      a: "OfferUp says its 1099-K covers shipped sales paid through the app, not in-person sales. That changes the paperwork, not the tax: income from reselling is reportable whether it was paid in cash, by Zelle at a pickup or through OfferUp. Keep a note of every local sale, with what the item cost you, so the books are complete.",
    },
    {
      q: "Will I get a 1099-K from OfferUp?",
      a: `OfferUp says it sends one when your shipped sales pass the federal line, and the IRS line is: “${IRS_1099K_THRESHOLD_QUOTE}” Some states are lower. The form counts gross shipped sales, before fees, your own things and your flips alike. Below the line there may be no form, and the profit is reportable either way.`,
    },
    {
      q: "Are OfferUp fees tax deductible?",
      a: "For a business, yes: the fee OfferUp takes on a shipped sale is a cost of selling (Schedule C line 10, commissions and fees), and promoting a listing is advertising (line 8). On your own things sold at a loss they deduct nothing, because that sale is not income to begin with.",
    },
    {
      q: "Do I collect sales tax on OfferUp sales?",
      a: "OfferUp says it collects and sends the sales tax on shipped sales in most states, as the marketplace facilitator, so that tax is the buyer's and not your income. It says it does not collect on in-person sales. Whether your state wants tax on a local resale, and whether you need a permit, depends on the state: see sales tax for resellers.",
    },
  ];
  const row = (r) => {
    const note =
      r.kind === "business"
        ? `cost ${cents(r.costCents)}`
        : r.kind === "personal"
          ? `your own; paid ${cents(r.paidCents)}`
          : "not a sale";
    return `        <tr><th scope="row">${esc(r.id)} ${esc(r.title)}</th><td>${esc(r.status)}</td><td>${cents(r.itemCents)}</td><td>${cents(r.mfTaxCents)}</td><td>${cents(r.feeCents)}</td><td>${cents(r.payoutCents)}</td><td>${esc(note)}</td></tr>`;
  };
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Most OfferUp sales are local: a buyer comes to the door, pays cash and drives off. Some are shipped and paid through the app. The tax treats both the same; the paperwork does not. OfferUp's 1099-K counts only the shipped ones. Here is what is taxable, what the form counts, the sales tax OfferUp handles, and one invented month of OfferUp sales, a cash pickup included, worked into Schedule C lines.</p>
  <h2>Your own things or things you flip</h2>
  <p>A couch, a drill or a phone you bought to use and sell for less than you paid is a personal item sold at a loss: not income, and the loss is not deductible. Sold for more than you paid, it is a capital gain. Both stay off Schedule C (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Things you buy to resell, from garage sales, estate sales, thrift stores, liquidation pallets or other listings, are business or hobby income, however the buyer paid. A business reports gross sales on Schedule C and deducts what made them: OfferUp's fees, <a href="${href("/cost-of-goods-sold")}">what each item cost</a>, and <a href="${href("/mileage-deduction")}">the miles</a> to source it and to meet buyers.</p>
  <h2>Cash at the door is still a sale</h2>
  <p>A local pickup paid in cash leaves no record at OfferUp and no form. It is income all the same, and it is the sale most often left out of an OfferUp seller's books, which also leaves out what the item cost. Write each one down when it happens: the date, what sold, what you were paid and what you paid for it.</p>
  <h2>The 1099-K</h2>
  <p>OfferUp says its Form 1099-K reports the gross of your shipped sales processed through the app, and that in-person sales are not on it (<a href="${OFFERUP_1099K_URL}">OfferUp on the 1099-K</a>). The federal line: &ldquo;${esc(IRS_1099K_THRESHOLD_QUOTE)}&rdquo; (<a href="${IRS_1099K}">IRS</a>). Some states set lower thresholds. So the form can read lower than your sales, because it leaves out the cash pickups, and higher than your profit, because it is before fees and costs and counts your own things too. More on matching a form to your books: <a href="${href("/1099-k")}">Form 1099-K for resellers</a>; if local buyers paid you by Venmo, PayPal or Cash App, see <a href="${href("/venmo-taxes")}">Venmo taxes</a> too, since that money can be on another form.</p>
  <h2>One month worked through</h2>
  <div class="worked">
    <p class="muted">Four invented shipped sales, as a seller might keep them in a sheet: two things bought to resell, one cancelled order and a mixer from the seller's own kitchen. Every figure, the fees and costs included, is made up; none is an OfferUp rate.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Sale</th><th scope="col">Status</th><th scope="col">Sale price</th><th scope="col">Tax (OfferUp's)</th><th scope="col">OfferUp fee</th><th scope="col">Payout</th><th scope="col">Note</th></tr></thead>
      <tbody>
${OFFERUP_EXAMPLE.map(row).join("\n")}
      </tbody>
    </table></div>
    <p>The same month, one local pickup that no file shows: ${esc(OFFERUP_LOCAL.title)}, ${cents(OFFERUP_LOCAL.itemCents)}, bought for ${cents(OFFERUP_LOCAL.costCents)}.</p>
    <p>Leave out the cancelled order (no sale) and the mixer (your own, sold for ${cents(own.itemCents)} after costing ${cents(own.paidCents)}). The two shipped flips and the cash pickup give, on the Schedule C worksheet: line 1, gross receipts, ${cents(L.shipped1)} shipped plus ${cents(OFFERUP_LOCAL.itemCents)} in cash, without the tax OfferUp collected, <strong>${cents(L.line1)}</strong>; line 10, commissions and fees, OfferUp's fees on the two flips, <strong>${cents(L.line10)}</strong>; cost of goods sold (Part III, onto line 4), all three items, <strong>${cents(L.cogs)}</strong>. The two flips' payouts add up to ${cents(L.payouts)}, their prices less the fees. The profit before any other expense is <strong>${cents(L.profit)}</strong>.</p>
    <p>A gross figure of the kind the form reports would count the shipped sales before fees and without OfferUp's tax: ${cents(L.shippedGross)} for this month. It includes the ${cents(own.itemCents)} mixer, which belongs at the top of Schedule 1 if the form includes it, not on Schedule C, and it leaves out the ${cents(OFFERUP_LOCAL.itemCents)} cash table, which does belong on Schedule C. A form and a business can disagree in both directions in the same month.</p>
  </div>
  <h2>Sales tax</h2>
  <p>OfferUp says it calculates, collects and sends the sales tax on shipped sales in most states, under marketplace facilitator laws, and not on in-person sales (<a href="${OFFERUP_TAX_URL}">OfferUp on sales tax</a>). In the example, the ${cents(L.taxCollected)} collected on the shipped orders is the buyer's, already handled, so it stays out of your sales and your income. ${esc(SITE_NAME)} keeps the tax on OfferUp's shipped sales out of your books and off the tax you collected yourself. For local sales, the rules are your state's: <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>OfferUp offers no sales export we could find, so keep a sheet of your shipped sales (one row per sale: date, price, the fee and the payout) and import it as CSV. ${esc(SITE_NAME)} suggests a match for each column and you confirm it once: the fee on line 10, and no column of the tax OfferUp collected counted as money; cancelled orders skipped. The choice is saved for the next file, and a re-imported file adds nothing twice. Type each cash pickup in as a direct sale. ${esc(SITE_NAME)} books every row you import and cannot tell your own things from stock, so leave personal sales out of the sheet. Record what each item cost, link it to its sale, and cost of goods follows. Sell on Facebook Marketplace, eBay or Mercari too? They go in the same books (see the <a href="${href("/platforms/offerup")}">OfferUp page</a> and <a href="${href("/facebook-marketplace-taxes")}">Facebook Marketplace taxes</a>).</p>
  <p class="muted">OfferUp's sales tax and 1099-K articles were read through search-engine excerpts on ${esc(OFFERUP_CHECKED_ON)} (OfferUp's help centre did not answer our reader directly), so nothing here is quoted from OfferUp. Fees, thresholds and the states OfferUp collects in change, so check OfferUp's help centre and the IRS before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "ou" })}</div>`;
  const text = `# ${title}

Local cash pickups and shipped sales are taxed alike; OfferUp's 1099-K counts only the shipped ones.

## Your own things or things you flip

Personal items sold for less than you paid: not income, loss not deductible. Sold for more: a capital gain. Things bought to resell: Schedule C, however the buyer paid, less OfferUp's fees, cost of goods and mileage.

## Cash at the door is still a sale

A cash pickup leaves no OfferUp record and no form; it is income all the same. Write each one down with what the item cost.

## The 1099-K

OfferUp says its 1099-K reports gross shipped sales processed through the app, not in-person sales (${OFFERUP_1099K_URL}). "${IRS_1099K_THRESHOLD_QUOTE}" Some states are lower.

## One month worked through

Invented shipped sales: ${OFFERUP_EXAMPLE.map((r) => `${r.id} ${r.title} (${r.status}): price ${cents(r.itemCents)}, OfferUp-collected tax ${cents(r.mfTaxCents)}, fee ${cents(r.feeCents)}, payout ${cents(r.payoutCents)}`).join("; ")}. Local cash pickup: ${OFFERUP_LOCAL.title}, ${cents(OFFERUP_LOCAL.itemCents)}, cost ${cents(OFFERUP_LOCAL.costCents)}. Line 1 ${cents(L.line1)}, line 10 ${cents(L.line10)}, cost of goods ${cents(L.cogs)}; flips' payouts ${cents(L.payouts)}; profit ${cents(L.profit)}. Shipped gross without tax: ${cents(L.shippedGross)}, which includes the seller's own mixer and leaves out the cash sale.

## Sales tax

OfferUp says it collects and remits sales tax on shipped sales in most states (${OFFERUP_TAX_URL}), not on in-person sales; that tax is kept out of income.

## Keeping the books

No OfferUp sales export we could find: a sheet of shipped sales, imported as CSV by matching its columns once; cash pickups typed in as direct sales; personal sales left out. Read ${OFFERUP_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "OfferUp taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /vinted-taxes: the searches Vinted sellers in the US make ("do I pay taxes on Vinted", "Vinted 1099-K",
// "Vinted taxes US"). What sets Vinted apart: Vinted says there are no selling fees, and the buyer pays the
// Vinted fee (formerly the Buyer Protection fee) at checkout, so the seller's payout is the price and Schedule
// C line 10 has nothing from Vinted on it. A seller who keeps the order's "Vinted fee" in a sheet and deducts
// it is deducting the buyer's money. The worked month is the app's own fixture
// (apps/seller-books/test/fixtures/vinted-sales-sheet.csv, invented): Vinted documents no sales export
// (docs/IMPORTERS.md), and apps/seller-books/test/unit/mapped-import.test.ts runs the sheet through the real
// column-mapped import with the suggested mapping, which leaves the "Vinted Fee" column out as the buyer's.
// test/vinted-taxes.test.mjs re-reads the fixture here. vinted.com's help articles on fees (1653, 342) and
// sales tax (1014) were read through search-engine excerpts on 2026-11-29; no Vinted article on the 1099-K
// turned up, so the page says so and states nothing about what Vinted's form counts. No Vinted rate is stated.
export const VINTED_CHECKED_ON = "2026-11-29";
export const VINTED_FEE_URL = "https://www.vinted.com/help/1653";
export const VINTED_BUYER_FEE_URL = "https://www.vinted.com/help/342";
export const VINTED_TAX_URL = "https://www.vinted.com/help/1014";
/**
 * The fixture's rows, in file order (cents). `kind`: "business" (bought to resell; `costCents`), "personal"
 * (the seller's own; `paidCents`) or "cancelled". `buyerFeeCents` is the Vinted fee the buyer paid and
 * `mfTaxCents` the tax Vinted collected as the marketplace: neither is the seller's.
 */
export const VINTED_EXAMPLE = [
  {
    id: "V-701",
    title: "Wool sweater (bought to resell)",
    kind: "business",
    status: "Sold",
    itemCents: 3800,
    buyerFeeCents: 260,
    mfTaxCents: 323,
    payoutCents: 3800,
    costCents: 600,
  },
  {
    id: "V-702",
    title: "Vintage denim jeans (bought to resell)",
    kind: "business",
    status: "Sold",
    itemCents: 4500,
    buyerFeeCents: 295,
    mfTaxCents: 383,
    payoutCents: 4500,
    costCents: 800,
  },
  {
    id: "V-703",
    title: "Silk scarf",
    kind: "cancelled",
    status: "Cancelled",
    itemCents: 2200,
    buyerFeeCents: 0,
    mfTaxCents: 0,
    payoutCents: 0,
  },
  {
    id: "V-704",
    title: "Winter coat (my own wardrobe)",
    kind: "personal",
    status: "Sold",
    itemCents: 6000,
    buyerFeeCents: 370,
    mfTaxCents: 510,
    payoutCents: 6000,
    paidCents: 18000,
  },
];
/** The month's figures: Schedule C lines from the business sales, and what was the buyer's. */
export function vintedLines(rows = VINTED_EXAMPLE) {
  const sum = (xs, f) => xs.reduce((a, r) => a + f(r), 0);
  const biz = rows.filter((r) => r.kind === "business");
  const sold = rows.filter((r) => r.kind !== "cancelled");
  const line1 = sum(biz, (r) => r.itemCents);
  const cogs = sum(biz, (r) => r.costCents);
  // Vinted charges its sellers no selling fee: nothing from Vinted goes on line 10.
  const line10 = 0;
  return {
    line1,
    line10,
    cogs,
    payouts: sum(biz, (r) => r.payoutCents),
    profit: line1 - line10 - cogs,
    // What deducting the sheet's Vinted fee column would wrongly take off the flips' profit.
    buyerFeesOnFlips: sum(biz, (r) => r.buyerFeeCents),
    buyerFees: sum(sold, (r) => r.buyerFeeCents),
    taxCollected: sum(sold, (r) => r.mfTaxCents),
    soldGross: sum(sold, (r) => r.itemCents),
  };
}

function vintedTaxes() {
  const path = "/vinted-taxes";
  const title = "Vinted taxes for US resellers";
  const description =
    "Do you pay taxes on Vinted sales? No selling fee to deduct, the Vinted fee is the buyer's, the 1099-K and sales tax, with one month worked out.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = vintedLines();
  const own = VINTED_EXAMPLE.find((r) => r.kind === "personal");
  const faqs = [
    {
      q: "Do I have to pay taxes on Vinted sales?",
      a: "On clothes and shoes you bought to resell, yes, on the profit, whether or not a form arrives. Your own wardrobe sold for less than you paid is not income, and the loss is not deductible. Buying at thrift stores, outlets or sales and reselling on Vinted is usually a business, reported on Schedule C, where what each item cost and your other selling costs come off before any tax.",
    },
    {
      q: "Are Vinted fees tax deductible?",
      a: "Vinted says there are no selling fees: the Vinted fee (formerly the Buyer Protection fee) is added to the buyer's total at checkout. It never came out of your payout, so it is not your cost and there is nothing to deduct. What you paid yourself is deductible for a business: a Bump or other paid promotion is advertising (Schedule C line 8), and mailers, tape and labels you bought are supplies.",
    },
    {
      q: "Will I get a 1099-K from Vinted?",
      a: `We found no Vinted help article on the 1099-K, so check Vinted's help centre or your account's tax section. Marketplaces that pay sellers send a 1099-K when a seller passes the federal line, and the IRS line is: “${IRS_1099K_THRESHOLD_QUOTE}” Some states are lower. Below the line there may be no form, and the profit is reportable either way.`,
    },
    {
      q: "Do I collect sales tax on Vinted sales?",
      a: "Vinted says marketplace facilitator laws require it to collect the sales tax from buyers and send it to the states. That tax is the buyer's, already handled, and it is not your income. Whether you need a permit for sales outside Vinted depends on your state: see sales tax for resellers.",
    },
    {
      q: "Why is my Vinted payout the same as my price?",
      a: "Because Vinted takes its fee from the buyer, not from you, and in the usual flow the buyer pays the shipping on a prepaid label. So the price is your gross receipt and also what reaches your balance. Your profit is still lower than the payout: what the item cost you, your supplies and your miles come off it.",
    },
  ];
  const row = (r) => {
    const note =
      r.kind === "business"
        ? `cost ${cents(r.costCents)}`
        : r.kind === "personal"
          ? `your own; paid ${cents(r.paidCents)}`
          : "not a sale";
    return `        <tr><th scope="row">${esc(r.id)} ${esc(r.title)}</th><td>${esc(r.status)}</td><td>${cents(r.itemCents)}</td><td>${cents(r.buyerFeeCents)}</td><td>${cents(r.mfTaxCents)}</td><td>${cents(r.payoutCents)}</td><td>${esc(note)}</td></tr>`;
  };
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Vinted works differently from Poshmark, Depop or eBay: Vinted says sellers pay no selling fee, and the buyer pays the Vinted fee at checkout. That makes the books simpler, and it sets one trap: the Vinted fee printed on an order is the buyer's money, not a cost you can deduct. Here is what is taxable, what the fee means for your Schedule C, the 1099-K and the sales tax Vinted collects, and one invented month of Vinted sales worked into Schedule C lines.</p>
  <h2>Your own wardrobe or clothes you flip</h2>
  <p>A coat or a pair of boots you bought to wear and sell for less than you paid is a personal item sold at a loss: not income, and the loss is not deductible. Sold for more than you paid, it is a capital gain. Both stay off Schedule C (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Clothes you buy to resell, from thrift stores, outlets, bins or clearance racks, are business or hobby income. A business reports gross sales on Schedule C and deducts what made them: <a href="${href("/cost-of-goods-sold")}">what each item cost</a>, supplies, paid promotion and <a href="${href("/mileage-deduction")}">the miles</a> to source it.</p>
  <h2>The Vinted fee is the buyer's</h2>
  <p>Vinted says there are no selling fees, and that the Vinted fee, its new name for the Buyer Protection fee, is added to the buyer's total at checkout (<a href="${VINTED_FEE_URL}">Vinted on its fee</a>, <a href="${VINTED_BUYER_FEE_URL}">the buyer's fee</a>). It never came out of your payout, so it is not a commission, not a selling expense and not on Schedule C line 10. A seller who copies each order's Vinted fee into a sheet and subtracts it understates their profit by money that was never theirs. What you did pay is deductible: a Bump or another paid promotion (advertising, line 8), and the mailers and tape you bought (supplies, line 22).</p>
  <h2>The 1099-K</h2>
  <p>We found no Vinted help article on the 1099-K, so we say nothing about what Vinted's form counts; check Vinted's help centre or your account's tax section. The federal line for the form: &ldquo;${esc(IRS_1099K_THRESHOLD_QUOTE)}&rdquo; (<a href="${IRS_1099K}">IRS</a>). Some states set lower thresholds. If a form arrives, it reports gross payments, before what your items cost, and it counts your own wardrobe as well as your flips, so it will read higher than your profit. More on matching a form to your books: <a href="${href("/1099-k")}">Form 1099-K for resellers</a>.</p>
  <h2>One month worked through</h2>
  <div class="worked">
    <p class="muted">Four invented sales, as a seller might keep them in a sheet: two things bought to resell, one cancelled order and a coat from the seller's own wardrobe. Every figure, the buyers' Vinted fees and the costs included, is made up; none is a Vinted rate.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Sale</th><th scope="col">Status</th><th scope="col">Item price</th><th scope="col">Vinted fee (buyer's)</th><th scope="col">Tax (Vinted's)</th><th scope="col">Payout</th><th scope="col">Note</th></tr></thead>
      <tbody>
${VINTED_EXAMPLE.map(row).join("\n")}
      </tbody>
    </table></div>
    <p>Leave out the cancelled order (no sale) and the coat (your own, sold for ${cents(own.itemCents)} after costing ${cents(own.paidCents)}). The two flips give, on the Schedule C worksheet: line 1, gross receipts, without the buyers' Vinted fees or the tax Vinted collected, <strong>${cents(L.line1)}</strong>; line 10, commissions and fees, nothing from Vinted, <strong>${cents(L.line10)}</strong>; cost of goods sold (Part III, onto line 4), <strong>${cents(L.cogs)}</strong>. The two flips' payouts add up to ${cents(L.payouts)}, the same as their prices. The profit before any other expense is <strong>${cents(L.profit)}</strong>.</p>
    <p>Deducting the sheet's Vinted fee column would have taken ${cents(L.buyerFeesOnFlips)} off that profit for fees the buyers paid. The ${cents(L.buyerFees)} in buyers' fees and the ${cents(L.taxCollected)} in tax on the three sales are neither your income nor your cost. The three sales' prices add up to ${cents(L.soldGross)}; that includes the ${cents(own.itemCents)} coat, which belongs at the top of Schedule 1 if a form includes it, not on Schedule C.</p>
  </div>
  <h2>Sales tax</h2>
  <p>Vinted says marketplace facilitator laws require it to collect the sales tax from buyers and send it to the states (<a href="${VINTED_TAX_URL}">Vinted on sales tax</a>). In the example, the ${cents(L.taxCollected)} collected is the buyers', already handled, so it stays out of your sales and your income. ${esc(SITE_NAME)} keeps the tax on Vinted sales out of your books and off the tax you collected yourself. For sales outside Vinted, the rules are your state's: <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Vinted publishes no layout for a sales export that we could find, so keep a sheet of your sold items (one row per sale: date, item, price, payout) and import it as CSV, as Vinted. ${esc(SITE_NAME)} suggests a match for each column and you confirm it once. A column of the Vinted fee, or any buyer protection or buyer fee, is not suggested as a fee, and the form says why; no column of the tax Vinted collected is counted as money; cancelled orders are skipped. The choice is saved for the next file, and a re-imported file adds nothing twice. ${esc(SITE_NAME)} books every row you import and cannot tell your own clothes from stock, so leave personal sales out of the sheet. Record what each item cost, link it to its sale, and cost of goods follows. Sell on Poshmark, Depop or Mercari too? They go in the same books (see the <a href="${href("/platforms/vinted")}">Vinted page</a>, <a href="${href("/poshmark-taxes")}">Poshmark taxes</a> and <a href="${href("/depop-taxes")}">Depop taxes</a>).</p>
  <p class="muted">Vinted's help articles on its fee and on sales tax were read through search-engine excerpts on ${esc(VINTED_CHECKED_ON)}, so nothing here is quoted from Vinted. Fees, thresholds and the states Vinted collects in change, so check Vinted's help centre and the IRS before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "vt" })}</div>`;
  const text = `# ${title}

Vinted says sellers pay no selling fee; the Vinted fee is the buyer's, so it is not a deduction.

## Your own wardrobe or clothes you flip

Personal items sold for less than you paid: not income, loss not deductible. Sold for more: a capital gain. Clothes bought to resell: Schedule C, less cost of goods, supplies, paid promotion and mileage.

## The Vinted fee is the buyer's

Vinted says there are no selling fees and the Vinted fee (formerly Buyer Protection) is added to the buyer's total (${VINTED_FEE_URL}, ${VINTED_BUYER_FEE_URL}). Not on Schedule C line 10. Bumps (advertising) and supplies you paid for are deductible.

## The 1099-K

No Vinted help article on the 1099-K was found. "${IRS_1099K_THRESHOLD_QUOTE}" Some states are lower.

## One month worked through

Invented sales: ${VINTED_EXAMPLE.map((r) => `${r.id} ${r.title} (${r.status}): price ${cents(r.itemCents)}, buyer's Vinted fee ${cents(r.buyerFeeCents)}, Vinted-collected tax ${cents(r.mfTaxCents)}, payout ${cents(r.payoutCents)}`).join("; ")}. Line 1 ${cents(L.line1)}, line 10 ${cents(L.line10)}, cost of goods ${cents(L.cogs)}; flips' payouts ${cents(L.payouts)}; profit ${cents(L.profit)}. Deducting the buyers' fees on the flips would have wrongly taken ${cents(L.buyerFeesOnFlips)} off.

## Sales tax

Vinted says it collects and remits sales tax as the marketplace facilitator (${VINTED_TAX_URL}); that tax is kept out of income.

## Keeping the books

No Vinted sales export we could find: a sheet of sold items, imported as CSV as Vinted; a Vinted fee or buyer fee column is not suggested as a fee; personal sales left out. Read ${VINTED_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Vinted taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /amazon-taxes: the search Amazon sellers make ("do I pay taxes on Amazon sales", "Amazon FBA taxes",
// "Amazon seller 1099-K"). The worked example is the app's own Amazon fixture
// (apps/seller-books/test/fixtures/amazon-date-range-report.csv, an invented Date Range Report in the widely
// quoted US layout; the importer reads its columns by name) taken through the importer's rules
// (importers/amazon.ts) and the worksheet's (services/books/schedule-c.ts): an Order's product sales and
// promotional rebates are the item, its shipping and gift wrap credits are shipping charged (both line 1); a
// Refund's item and shipping are line 2 and the fees it credits back lower line 10; a Service Fee is the
// selling plan (line 27a, software and platform subscriptions) or advertising (line 8) by its description;
// FBA Inventory Fees and Adjustments are line 10 (a reimbursement is a credit there, with a warning); a
// Shipping Services label is line 27a postage; a Transfer, another marketplace and an unknown type are
// skipped and named. test/site.test.mjs re-reads the fixture and those rules. Amazon's sales tax rule is
// quoted from its Marketplace Tax Collection help page (amazon.com, nodeId 202211260), read 2026-11-28 in a
// browser. No Amazon fee rate is stated: the report's charged amounts are what count.
export const AMAZON_CHECKED_ON = "2026-11-28";
export const AMAZON_TAX_URL =
  "https://www.amazon.com/gp/help/customer/display.html?nodeId=202211260";
export const AMAZON_TAX_QUOTE =
  "As the marketplace facilitator, Amazon calculates, collects, remits, and refunds sales tax on third party sellers transactions destined to states where this legislation is enacted.";
/**
 * The amazon.com rows of the app's Amazon fixture that the importer books, in file order, with where each
 * lands on the worksheet (cents; a fee credited back is a negative line 10).
 */
export const AMAZON_EXAMPLE = [
  {
    date: "2026-03-03",
    type: "Order",
    what: "LEGO Technic set, sealed (sent in to FBA)",
    totalCents: 1705,
    line1: 2500,
    line10: 795,
  },
  {
    date: "2026-03-05",
    type: "Order",
    what: "First edition hardcover (shipped yourself, $1.00 promotion)",
    totalCents: 3811,
    line1: 4499,
    line10: 688,
  },
  {
    date: "2026-03-09",
    type: "Refund",
    what: "LEGO Technic set, sealed",
    totalCents: -2200,
    line2: 2500,
    line10: -300,
  },
  {
    date: "2026-03-01",
    type: "Service Fee",
    what: "Subscription",
    totalCents: -3999,
    software: 3999,
  },
  {
    date: "2026-03-08",
    type: "Service Fee",
    what: "Cost of Advertising",
    totalCents: -1234,
    line8: 1234,
  },
  {
    date: "2026-03-07",
    type: "FBA Inventory Fee",
    what: "FBA storage fee",
    totalCents: -321,
    line10: 321,
  },
  {
    date: "2026-03-07",
    type: "FBA Inventory Fee",
    what: "FBA storage fee",
    totalCents: -321,
    line10: 321,
  },
  {
    date: "2026-03-10",
    type: "Adjustment",
    what: "FBA Inventory Reimbursement - Lost:Warehouse",
    totalCents: 850,
    line10: -850,
  },
  {
    date: "2026-03-06",
    type: "Shipping Services",
    what: "Shipping label purchase",
    totalCents: -610,
    postage: 610,
  },
];
/** The rows the importer skips, and why, as the page names them. */
export const AMAZON_SKIPPED = [
  {
    type: "Transfer",
    what: "To account ending in: 123",
    totalCents: -20000,
    why: "a payout to the bank: money moving, not income",
  },
  {
    type: "Order",
    what: "First edition hardcover, on amazon.ca",
    totalCents: 3750,
    why: "another Amazon marketplace (only amazon.com, in USD)",
  },
];
/** Buyers' sales tax on the two orders, taken back out on the same rows as "marketplace withheld tax". */
export const AMAZON_WITHHELD_TAX_CENTS = 175 + 315;
/** The example's Schedule C lines as the worksheet adds them. */
export function amazonLines(rows = AMAZON_EXAMPLE) {
  const sum = (f) => rows.reduce((a, r) => a + (r[f] ?? 0), 0);
  return {
    line1: sum("line1"),
    line2: sum("line2"),
    line8: sum("line8"),
    line10: sum("line10"),
    postage: sum("postage"),
    software: sum("software"),
    net: sum("totalCents"),
  };
}

function amazonTaxes() {
  const path = "/amazon-taxes";
  const title = "Amazon seller taxes for resellers";
  const description =
    "Do you pay taxes on Amazon sales? Why deposits aren't income, where FBA fees, the selling plan and reimbursements go on Schedule C, and Amazon's sales tax.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = amazonLines();
  const transfer = AMAZON_SKIPPED[0];
  const reimbursement = AMAZON_EXAMPLE.find((r) => r.type === "Adjustment");
  const where = (r) =>
    [
      r.line1 && `line 1 ${cents(r.line1)}`,
      r.line2 && `line 2 ${cents(r.line2)}`,
      r.line8 && `line 8 ${cents(r.line8)}`,
      r.line10 && `line 10 ${cents(r.line10)}`,
      r.postage && `line 27a postage ${cents(r.postage)}`,
      r.software && `line 27a subscriptions ${cents(r.software)}`,
    ]
      .filter(Boolean)
      .join(", ");
  const faqs = [
    {
      q: "Do I have to pay taxes on Amazon sales?",
      a: "On profit from things you bought to resell, yes: retail and online arbitrage, wholesale and book flips are business (or hobby) income, whether or not Amazon sends you a form. Your own things sold for less than you paid for them are not income.",
    },
    {
      q: "Does Amazon send a 1099-K?",
      a: "For federal reporting, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions. Some states require one at lower amounts. Business income is reportable either way.",
    },
    {
      q: "Why doesn't my Amazon 1099-K match my deposits?",
      a: `The IRS instructions say box 1a is figured “${BOX_1A_QUOTE}”: refunds, fees and the shipping buyers paid stay in. Your deposits are after Amazon's fees, refunds, the selling plan, advertising and labels. Neither is your income: your books start from the orders, take out returns and expenses, and the deposits are only money moving to your bank. Whether Amazon's box 1a includes the sales tax it collected is not stated on a page we could check, so ${SITE_NAME} doesn't assume it.`,
    },
    {
      q: "Do I collect sales tax on Amazon?",
      a: `Not on the sales Amazon handles. Amazon's Marketplace Tax Collection page says: “${AMAZON_TAX_QUOTE}” So the tax on each order is not your income and not yours to send in. Sales you make off Amazon, on your own store or at a market, follow your state's rule.`,
    },
    {
      q: "Is an FBA reimbursement income?",
      a: `It is money Amazon paid you for stock it lost or damaged. ${SITE_NAME} books it as a credit against fees, so your profit is right, and tells you how many there were, because your preparer may want it on line 6 (other income) instead, with the lost items marked written off so their cost isn't counted twice. Ask them which.`,
    },
    {
      q: "Where do the selling plan and advertising go?",
      a: `${SITE_NAME} puts the monthly selling plan on line 27a with other software and platform subscriptions, Sponsored Products advertising on line 8, and FBA fulfillment and storage fees with the referral fees on line 10. It is a worksheet to check with your preparer, not a return.`,
    },
  ];
  const exRows = AMAZON_EXAMPLE.map(
    (r) =>
      `        <tr><td>${esc(r.date)}</td><th scope="row">${esc(r.type)}: ${esc(r.what)}</th><td>${cents(r.totalCents)}</td><td>${esc(where(r))}</td></tr>`,
  ).join("\n");
  const skipRows = AMAZON_SKIPPED.map(
    (r) => `<li>${esc(r.type)}, ${esc(r.what)} (${cents(r.totalCents)}): ${esc(r.why)}.</li>`,
  ).join("");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Amazon's deposits are not your income, and neither is its 1099-K. Here is what is taxable, where Amazon's many fees go, and how one month of a Date Range Report becomes Schedule C lines that add back up to the money that moved.</p>
  <h2>Is it taxable?</h2>
  <p>Buying to resell, whether retail arbitrage, online arbitrage, wholesale lots or used books, is business or hobby income, whatever the forms say. Selling your own things for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). A business reports its gross sales on Schedule C and deducts what made them: Amazon's fees, the selling plan, advertising, labels, <a href="${href("/cost-of-goods-sold")}">the cost of the items</a> that sold, and <a href="${href("/mileage-deduction")}">the miles</a> driven to source them.</p>
  <h2>The 1099-K, and why deposits don't match it</h2>
  <p>Under the <a href="${IRS_1099K_FAQ_GENERAL}">IRS general FAQs</a>, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions; some states are lower. No form does not mean no income.</p>
  <p>The <a href="${IRS_1099K_INSTRUCTIONS}">IRS instructions</a> say box 1a is figured &ldquo;${esc(BOX_1A_QUOTE)}.&rdquo; So a sale that was later refunded is still in it, and so is the shipping the buyer paid. Your deposits go the other way: they are what is left after every fee, refund and charge Amazon takes from your balance. The Date Range Report sits between the two, one row per order, refund, fee and payout, and that is what your books are built from. More on reading the form in <a href="${href("/1099-k")}">Form 1099-K for resellers</a>.</p>
  <h2>One month, worked to the worksheet</h2>
  <p>Each row of the report says what it added to or took from your balance (its total), with the item, shipping, tax and each kind of fee in its own column. ${esc(SITE_NAME)} reads every fee from its own column, never from a rate, and books each type of row in its place.</p>
  <div class="worked">
    <p class="muted">Invented sales: the sample Date Range Report ${esc(SITE_NAME)}'s Amazon importer is tested on, every row it books, in the report's order:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Date</th><th scope="col">Row</th><th scope="col">Total</th><th scope="col">On the worksheet</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p>Two more rows are left out, and the import names each:</p>
    <ul>${skipRows}</ul>
    <p class="muted">(The sample also has one row of a made-up type, there to test that a type the importer doesn't read yet is named on import rather than guessed at.)</p>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong> (items after the seller's own promotion, and the $5.99 of shipping the buyer paid); line 2, returns, <strong>${cents(L.line2)}</strong>; line 8, advertising, <strong>${cents(L.line8)}</strong>; line 10, commissions and fees, <strong>${cents(L.line10)}</strong> (referral and FBA fees, storage and the report's regulatory fee, less the ${cents(-AMAZON_EXAMPLE[2].line10)} of referral fee the refund credited back and the ${cents(reimbursement.totalCents)} reimbursement); line 27a, <strong>${cents(L.postage)}</strong> of postage and <strong>${cents(L.software)}</strong> for the selling plan.</p>
    <p>Line 1 less all of those is ${cents(L.line1 - L.line2 - L.line8 - L.line10 - L.postage - L.software)}, exactly the nine totals added up: the month cost this seller money before the items' cost even comes off. The ${cents(transfer.totalCents)} transfer is not in any line. Counting deposits as income would have put ${cents(-transfer.totalCents)} on line 1 for a month that lost money.</p>
    <p>The refund gave back ${cents(-AMAZON_EXAMPLE[2].line10)} of the ${cents(375)} referral fee charged on the sale; the report nets the two, and ${esc(SITE_NAME)} books what was actually credited. The ${cents(AMAZON_WITHHELD_TAX_CENTS)} of buyers' sales tax on the two orders is taken back out on the same rows as &ldquo;marketplace withheld tax&rdquo;, so it is in none of these lines.</p>
    <p class="muted">We state no Amazon fee rate: referral and FBA fees vary by category, size and date, and the charged amounts on your report are what count. Amazon's help page was read ${esc(AMAZON_CHECKED_ON)}. The sample uses the widely quoted US column layout; the importer matches columns by name and checks that each order's columns add up to its total.</p>
  </div>
  <h2>FBA reimbursements</h2>
  <p>When Amazon loses or damages stock you sent in, it pays you for it as an Adjustment. ${esc(SITE_NAME)} books that as a credit against fees, which keeps profit right, and the import warns you how many there were and what they came to. Your preparer may prefer it on line 6, other income; either way, mark the lost items written off in your stock so their cost leaves inventory once, not twice.</p>
  <h2>Sales tax</h2>
  <p>Amazon's <a href="${AMAZON_TAX_URL}">Marketplace Tax Collection</a> page says: &ldquo;${esc(AMAZON_TAX_QUOTE)}&rdquo; The tax on each order line is the buyer's, collected and taken back out by Amazon on the same row, and ${esc(SITE_NAME)} keeps it out of your income and out of the sales tax you collected. Your own sales off Amazon are different: see <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>In Seller Central, download the Date Range Report, transaction kind (Payments, then Reports Repository), import the CSV, and each order, refund, fee and reimbursement lands in its place, with the payouts and other marketplaces named and left out. Link items to your stock and their cost moves to cost of goods sold. Sell on eBay, Mercari or Poshmark too? They go in the same books (see the <a href="${href("/platforms/amazon")}">Amazon page</a> and the others), and the worksheet adds them up.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "amazon-tax" })}</div>`;
  const text = `# ${title}

Amazon's deposits are not your income, and neither is its 1099-K.

## Is it taxable?

Items bought to resell (retail or online arbitrage, wholesale, books) are business or hobby income. Personal items sold at a loss are not income. A business reports gross sales on Schedule C and deducts Amazon's fees, the selling plan, advertising, labels, cost of goods and mileage.

## The 1099-K

Federal threshold: over $20,000 and more than 200 transactions (${IRS_1099K_FAQ_GENERAL}); some states are lower. Box 1a is figured "${BOX_1A_QUOTE}" (${IRS_1099K_INSTRUCTIONS}). Deposits are after fees, refunds and charges. Neither is income; the books are built from the Date Range Report.

## One month, worked

Invented example (the importer's sample Date Range Report, the rows it books): ${AMAZON_EXAMPLE.map((r) => `${r.date} ${r.type}: ${r.what}, total ${cents(r.totalCents)} -> ${where(r)}`).join("; ")}. Skipped and named: ${AMAZON_SKIPPED.map((r) => `${r.type} (${r.what}, ${cents(r.totalCents)}): ${r.why}`).join("; ")}. Schedule C: line 1 ${cents(L.line1)}, line 2 ${cents(L.line2)}, line 8 ${cents(L.line8)}, line 10 ${cents(L.line10)}, line 27a postage ${cents(L.postage)} and selling plan ${cents(L.software)}; together ${cents(L.net)}, the sum of the booked rows' totals. The transfer is not income. Buyers' sales tax (${cents(AMAZON_WITHHELD_TAX_CENTS)}) is withheld by Amazon on the same rows. FBA reimbursements are booked against fees with a warning; a preparer may put them on line 6. No Amazon fee rate is stated; help page read ${AMAZON_CHECKED_ON}.

## Sales tax

Amazon (${AMAZON_TAX_URL}): "${AMAZON_TAX_QUOTE}"

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Amazon taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /walmart-taxes: the search Walmart Marketplace sellers make ("Walmart seller taxes", "Walmart Marketplace
// 1099-K", "WFS fees taxes"). The worked example is the app's own Walmart fixture
// (apps/seller-books/test/fixtures/walmart-recon-report.csv, an invented reconciliation report written to the
// column names of Walmart's Recon Report JSON sample; not a real export) taken through the importer's rules
// (importers/walmart.ts, docs/IMPORTERS.md "Walmart Marketplace"): the rows of one order line are put back
// together as one sale, Product Price is the item and Shipping the shipping charged (both line 1), Product Tax
// and its "Withheld" twin net out (the buyer's tax, never income), each Commission and any WFS fee is line 10,
// a Refund is line 2 with the commission it credits back lowering line 10, an ADJMNT row is a charge (WFS
// storage on line 10, a Fee/Reimbursement credit lowering it, with a warning), and a PaymentSummary row or an
// Amount Type the importer does not know is skipped and named. The worksheet adds every non-advertising fee
// and charge to line 10 (services/books/schedule-c.ts). test/walmart-taxes.test.mjs re-reads the fixture.
// No Walmart fee rate is stated, and no Walmart page is quoted: none was readable from this session, so the
// page says only what the report itself shows.
/** The fixture's sales and charges as the importer books them, in date order (cents). */
export const WALMART_EXAMPLE = [
  {
    date: "2026-03-03",
    type: "Sale",
    what: "Invented vintage building set, shipped yourself",
    rows: 6,
    totalCents: 2498 + 599 - 375 - 90,
    line1: 2498 + 599,
    line10: 375 + 90,
    taxCents: 206,
  },
  {
    date: "2026-03-05",
    type: "Sale",
    what: "Invented stoneware mug pair, sent in to WFS",
    rows: 5,
    totalCents: 4000 - 600 - 710,
    line1: 4000,
    line10: 600 + 710,
    taxCents: 290,
  },
  {
    date: "2026-03-09",
    type: "Refund",
    what: "Invented vintage building set, returned",
    rows: 4,
    totalCents: -2498 + 375,
    line2: 2498,
    line10: -375,
  },
  {
    date: "2026-03-12",
    type: "ADJMNT",
    what: "WFS storage",
    rows: 1,
    totalCents: -425,
    line10: 425,
  },
  {
    date: "2026-03-13",
    type: "ADJMNT",
    what: "Lost inventory (Fee/Reimbursement)",
    rows: 1,
    totalCents: 1200,
    line10: -1200,
  },
];
/** The rows the importer skips, and why, as the page names them. */
export const WALMART_SKIPPED = [
  {
    type: "PaymentSummary",
    what: "Total Payable",
    why: "the statement's total: money moving to your bank, not income",
  },
  {
    type: "Sale",
    what: 'an Amount Type of "Brand New Amount"',
    why: "a type the importer does not read yet, named on import rather than guessed at",
  },
];
/** The example's Schedule C lines as the worksheet adds them. */
export function walmartLines(rows = WALMART_EXAMPLE) {
  const sum = (f) => rows.reduce((a, r) => a + (r[f] ?? 0), 0);
  return {
    line1: sum("line1"),
    line2: sum("line2"),
    line10: sum("line10"),
    tax: sum("taxCents"),
    net: sum("totalCents"),
  };
}

function walmartTaxes() {
  const path = "/walmart-taxes";
  const title = "Walmart Marketplace seller taxes";
  const description =
    "Taxes on Walmart Marketplace sales: why the recon report's many rows per order are one sale, where commission and WFS fees go on Schedule C, and the 1099-K.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = walmartLines();
  const rowCount = WALMART_EXAMPLE.reduce((a, r) => a + r.rows, 0) + WALMART_SKIPPED.length;
  const reimbursement = WALMART_EXAMPLE[4];
  const where = (r) =>
    [
      r.line1 && `line 1 ${cents(r.line1)}`,
      r.line2 && `line 2 ${cents(r.line2)}`,
      r.line10 && `line 10 ${cents(r.line10)}`,
    ]
      .filter(Boolean)
      .join(", ");
  const faqs = [
    {
      q: "Do I have to pay taxes on Walmart Marketplace sales?",
      a: "On profit from things you bought to resell, yes: online and retail arbitrage, wholesale and liquidation stock are business income, whether or not Walmart sends you a form. What is taxed is the profit, after Walmart's fees, returns, the items' cost and your other business expenses, not the sales or the deposits.",
    },
    {
      q: "Does Walmart send a 1099-K?",
      a: "For federal reporting, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions. Some states require one at lower amounts. Business income is reportable either way, form or no form.",
    },
    {
      q: "Why are there so many rows for one order?",
      a: `Walmart's reconciliation report gives each amount of an order line its own row: the item price, the shipping, the tax, the tax withheld, each commission, any WFS fee. ${SITE_NAME} groups the rows that share an order, line, type and day back into one sale, so the sample's ${rowCount} rows become ${WALMART_EXAMPLE.length} entries in the books.`,
    },
    {
      q: "Is the sales tax on the report my income?",
      a: "No. On every sale in the sample the tax row is matched by a “withheld” row for the same amount: Walmart keeps the buyer's tax back from your payout, so it never reaches you and is not on any Schedule C line. If a sale shows more tax than Walmart withheld, the import warns you to check it before you treat any of it as yours to file.",
    },
    {
      q: "Is a WFS reimbursement for lost stock income?",
      a: `It is money Walmart paid you for stock it lost or damaged. ${SITE_NAME} books it as a credit against fees, so your profit is right, and the import says how many there were, because your preparer may want it on line 6 (other income) instead, with the lost items marked written off so their cost isn't counted twice. Ask them which.`,
    },
    {
      q: "Where do commission and WFS fees go?",
      a: `${SITE_NAME} puts Walmart's commission on the item and on the shipping, WFS fulfillment fees and WFS storage on line 10, commissions and fees. A fee whose description says advertising goes on line 8. It is a worksheet to check with your preparer, not a return.`,
    },
  ];
  const exRows = WALMART_EXAMPLE.map(
    (r) =>
      `        <tr><td>${esc(r.date)}</td><th scope="row">${esc(r.type)}: ${esc(r.what)}</th><td>${r.rows}</td><td>${cents(r.totalCents)}</td><td>${esc(where(r))}</td></tr>`,
  ).join("\n");
  const skipRows = WALMART_SKIPPED.map(
    (r) => `<li>${esc(r.type)}, ${esc(r.what)}: ${esc(r.why)}.</li>`,
  ).join("");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Walmart pays you net of its commission and any WFS fees, and its reconciliation report spreads one order over half a dozen rows. Here is what is taxable, where each amount goes, and one statement period worked from the report to Schedule C lines that add back up to the money that moved.</p>
  <h2>Is it taxable?</h2>
  <p>Buying to resell on Walmart, whether online arbitrage, retail arbitrage, wholesale or liquidation stock, is a business, and its profit is taxable whatever the forms say (see <a href="${href("/personal-items-or-business")}">personal items or a business</a> for the rare case it is not). A business reports its gross sales on Schedule C and deducts what made them: Walmart's commission, WFS fees, labels, <a href="${href("/cost-of-goods-sold")}">the cost of the items</a> that sold, and <a href="${href("/mileage-deduction")}">the miles</a> driven to source them. Buying from store shelves to list online? <a href="${href("/retail-arbitrage-taxes")}">Retail arbitrage taxes</a> puts the sales tax on your receipt into each item's cost.</p>
  <h2>The 1099-K, and why deposits don't match it</h2>
  <p>Under the <a href="${IRS_1099K_FAQ_GENERAL}">IRS general FAQs</a>, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions; some states are lower. No form does not mean no income.</p>
  <p>The <a href="${IRS_1099K_INSTRUCTIONS}">IRS instructions</a> say box 1a is figured &ldquo;${esc(BOX_1A_QUOTE)}.&rdquo; So a sale that was later refunded is still in it, and so is the shipping the buyer paid. Your deposits go the other way: they are what is left after commission, WFS fees, refunds and adjustments. Neither is your income. The reconciliation report sits between the two, with every amount on its own row, and that is what your books are built from. More on reading the form in <a href="${href("/1099-k")}">Form 1099-K for resellers</a>.</p>
  <h2>One statement period, worked to the worksheet</h2>
  <p>In Seller Center, Payments, then Statements, download the reconciliation report (the detailed version) as CSV. Each row is one amount with an Amount Type: Product Price, Shipping, Product Tax, Product Tax Withheld, Commission on Product, Commission on Shipping, a WFS fee. ${esc(SITE_NAME)} reads what each amount is from its type, never from a rate, and puts the rows of one order line back together.</p>
  <div class="worked">
    <p class="muted">Invented sales: the sample reconciliation report ${esc(SITE_NAME)}'s Walmart importer is tested on, as the entries it books:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Date</th><th scope="col">Entry</th><th scope="col">Report rows</th><th scope="col">Net</th><th scope="col">On the worksheet</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p>Two more rows are left out, and the import names each:</p>
    <ul>${skipRows}</ul>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong> (two items and the ${cents(599)} of shipping the first buyer paid); line 2, returns, <strong>${cents(L.line2)}</strong>; line 10, commissions and fees, <strong>${cents(L.line10)}</strong> (commission on both sales and on the shipping, the WFS fulfillment fee and a month of WFS storage, less the ${cents(-WALMART_EXAMPLE[2].line10)} of commission the return credited back and the ${cents(reimbursement.totalCents)} reimbursement for lost stock).</p>
    <p>Line 1 less lines 2 and 10 is ${cents(L.line1 - L.line2 - L.line10)}, exactly the five nets added up. The ${cents(L.tax)} of buyers' sales tax on the two sales is in none of these lines: each tax row has a withheld row beside it for the same amount.</p>
    <p>Without the reimbursement, line 10 would be ${cents(L.line10 - reimbursement.line10)}. That ${cents(reimbursement.totalCents)} is why the import warns you: if your preparer moves it to line 6, line 10 goes back up by the same amount and profit doesn't change, but the lost items must leave your inventory so their cost is counted once.</p>
    <p class="muted">We state no Walmart commission or WFS rate: they vary by category, size and date, and the charged amounts on your report are what count. Walmart's pages don't say whether amounts are written as positive or negative, so the importer reads each one's size and type, and gives the same books either way. The sample is written to the column names Walmart publishes; it is not a real export.</p>
  </div>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Import each statement period's reconciliation report and every sale, return, WFS fee and reimbursement lands in its place; importing the same statement twice adds nothing. Link items to your stock and their cost moves to cost of goods sold. Sell on <a href="${href("/amazon-taxes")}">Amazon</a>, <a href="${href("/ebay-taxes")}">eBay</a> or your own <a href="${href("/shopify-taxes")}">Shopify</a> store too? They go in the same books (see the <a href="${href("/platforms/walmart")}">Walmart page</a> and the others), and the worksheet adds them up.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "walmart-tax" })}</div>`;
  const text = `# ${title}

Walmart's deposits are not your income, and neither is its 1099-K.

## Is it taxable?

Items bought to resell (online or retail arbitrage, wholesale, liquidation) are business income. A business reports gross sales on Schedule C and deducts Walmart's commission, WFS fees, labels, cost of goods and mileage.

## The 1099-K

Federal threshold: over $20,000 and more than 200 transactions (${IRS_1099K_FAQ_GENERAL}); some states are lower. Box 1a is figured "${BOX_1A_QUOTE}" (${IRS_1099K_INSTRUCTIONS}). Deposits are after commission, fees, refunds and adjustments. Neither is income; the books are built from the reconciliation report.

## One statement period, worked

Invented example (the importer's sample reconciliation report, ${rowCount} rows, booked as ${WALMART_EXAMPLE.length} entries): ${WALMART_EXAMPLE.map((r) => `${r.date} ${r.type}: ${r.what} (${r.rows} rows), net ${cents(r.totalCents)} -> ${where(r)}`).join("; ")}. Skipped and named: ${WALMART_SKIPPED.map((r) => `${r.type} (${r.what}): ${r.why}`).join("; ")}. Schedule C: line 1 ${cents(L.line1)}, line 2 ${cents(L.line2)}, line 10 ${cents(L.line10)}; together ${cents(L.net)}, the sum of the entries' nets. Buyers' sales tax (${cents(L.tax)}) is withheld by Walmart on its own rows. A WFS reimbursement is booked against fees with a warning; a preparer may put it on line 6. No Walmart fee rate is stated.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Walmart taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /tiktok-shop-taxes: the search TikTok Shop sellers make ("do I have to pay taxes on TikTok Shop",
// "TikTok Shop 1099-K"). The worked example is the app's own fixture (apps/seller-books/test/fixtures/
// tiktok-shop-statement.csv, an invented statement's Order details sheet) taken through the importer's
// arithmetic (importers/tiktok.ts): an order's sale is Gross sales less Seller discount plus the
// Customer-paid shipping fee, the label TikTok Shop charged is postage (line 27a), the referral and
// refund administration fees are line 10, affiliate commissions are advertising (line 8), a refund is
// returns (line 2), an adjustment row is a charge (a logistics reimbursement credits postage, a deduction
// is a fee), and the GBP and Reserve rows are skipped (services/books/schedule-c.ts). test/site.test.mjs
// re-reads the fixture and checks every figure. TikTok's own 1099-K FAQ (Seller University) could not be
// opened from the build environment (its host does not resolve here), so the page links it and states only
// the IRS threshold and what the form counts, not quotes.
export const TIKTOK_CHECKED_ON = "2026-11-28";
export const TIKTOK_1099K_FAQ_URL =
  "https://seller-us.tiktok.com/university/essay?knowledge_id=80339993577259&lang=en";
/**
 * The USD rows of the app's TikTok Shop fixture that the importer books, in file order (the GBP row and
 * the Reserve row are skipped). kind: order, refunded (an order fully refunded on a later statement),
 * credit (a logistics reimbursement), deduction. sale = Gross sales − Seller discount + Customer-paid
 * shipping; fees = referral + transaction + refund administration; affiliate = Affiliate commission;
 * ship = the label postage; refund = the item value given back.
 */
export const TIKTOK_EXAMPLE = [
  {
    title: "Order 1: $40 item, $8 seller discount, creator-sold",
    kind: "order",
    saleCents: 3200,
    feesCents: 192,
    affiliateCents: 640,
    shipCents: 550,
    refundCents: 0,
    totalCents: 1818,
    salesTaxCents: 256,
  },
  {
    title: "Order 2: two items, buyer paid $4.99 shipping",
    kind: "order",
    saleCents: 2999,
    feesCents: 150,
    affiliateCents: 0,
    shipCents: 499,
    refundCents: 0,
    totalCents: 2350,
    salesTaxCents: 175,
  },
  {
    title: "Order 3: sold, then refunded in full",
    kind: "refunded",
    saleCents: 3000,
    feesCents: 36,
    affiliateCents: 0,
    shipCents: 500,
    refundCents: 3000,
    totalCents: -536,
    salesTaxCents: 0,
  },
  {
    title: "Logistics reimbursement",
    kind: "credit",
    saleCents: 0,
    feesCents: 0,
    affiliateCents: 0,
    shipCents: -325,
    refundCents: 0,
    totalCents: 325,
    salesTaxCents: 0,
  },
  {
    title: "Deduction incurred by seller",
    kind: "deduction",
    saleCents: 0,
    feesCents: 200,
    affiliateCents: 0,
    shipCents: 0,
    refundCents: 0,
    totalCents: -200,
    salesTaxCents: 0,
  },
];
/** Schedule C lines 1, 2, 8, 10 and 27a; net is the settlement total; tax is the sales tax TikTok Shop collected. */
export function tiktokLines(rows = TIKTOK_EXAMPLE) {
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  return {
    line1: sum((r) => r.saleCents),
    line2: sum((r) => r.refundCents),
    line8: sum((r) => r.affiliateCents),
    line10: sum((r) => r.feesCents),
    line27a: sum((r) => r.shipCents),
    net: sum((r) => r.totalCents),
    salesTax: sum((r) => r.salesTaxCents),
  };
}

function tiktokShopTaxes() {
  const path = "/tiktok-shop-taxes";
  const title = "TikTok Shop taxes for sellers";
  const description =
    "Do you pay taxes on TikTok Shop sales? The 1099-K, the sales tax TikTok Shop collects, creator commissions and one statement worked line by line to Schedule C.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = tiktokLines();
  const faqs = [
    {
      q: "Do I have to pay taxes on TikTok Shop sales?",
      a: "On the profit from things you bought or made to sell, yes, whether or not a form arrives. Clearing out your own closet at a loss is not income. Selling regularly to make money is usually a business, reported on Schedule C.",
    },
    {
      q: "Does TikTok Shop send a 1099-K?",
      a: "To U.S. sellers who pass the reporting threshold: for 2026, more than $20,000 and more than 200 transactions federally, lower in some states. It counts gross sales, before TikTok Shop's fees, creator commissions and the shipping labels it charged you, so it is larger than what was paid out. The income is reportable with or without the form.",
    },
    {
      q: "Are affiliate creator commissions deductible?",
      a: `Yes, as a cost of selling. ${SITE_NAME} files them as advertising (Schedule C line 8), apart from TikTok Shop's own referral fee (line 10), so you can see what creators cost you. In the example, a creator-sold $32 order paid ${cents(640)} in commission against ${cents(192)} in referral fee.`,
    },
    {
      q: "Do I collect sales tax on TikTok Shop?",
      a: "Not on TikTok Shop orders in states with marketplace facilitator laws, which is every state with a sales tax: the marketplace collects and sends it. The tax is on your statement but it is the buyer's money, not your income. Sales you ring up yourself off the platform follow your state's own rules.",
    },
    {
      q: "Why doesn't my payout match my statement?",
      a: "A statement can hold part of the money back as a reserve and release it later. A reserve is a timing difference, not a cost, so the books leave it out; the sales and fees behind it are counted when they settle.",
    },
  ];
  const cell = (c) => (c ? cents(c) : "—");
  const exRows = TIKTOK_EXAMPLE.map(
    (r) =>
      `        <tr><th scope="row">${esc(r.title)}</th><td>${cell(r.saleCents)}</td><td>${cell(r.feesCents)}</td><td>${cell(r.affiliateCents)}</td><td>${cell(r.shipCents)}</td><td>${cell(r.refundCents)}</td><td>${cents(r.totalCents)}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">TikTok Shop pays you what is left of each order after its referral fee, a creator's commission and the shipping label, and a statement mixes those orders with refunds, reimbursements, deductions and reserves. The total settled is not the number you report. Here is what is taxable, what the 1099-K counts, and one statement worked into Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>Selling your own used things for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Buying stock to resell, or making products to sell, is business or hobby income, whatever the forms say. A business reports gross sales on Schedule C and deducts what made them: TikTok Shop's fees, creator commissions, the labels you paid for, <a href="${href("/cost-of-goods-sold")}">the cost of the items</a> that sold and <a href="${href("/mileage-deduction")}">the miles</a> to source them.</p>
  <h2>When TikTok Shop sends a 1099-K</h2>
  <p>The federal threshold is more than $20,000 and more than 200 transactions in the year (<a href="${IRS_1099K_FAQ_GENERAL}">IRS general FAQs</a>); some states are lower. TikTok Shop answers its sellers' questions about the form in its <a href="${TIKTOK_1099K_FAQ_URL}">1099-K and tax form FAQs</a>, and Seller Center keeps the form with your tax details. <a href="${href("/1099-k")}">Box 1a counts gross payments</a>, before fees, commissions and labels come out, so it will be larger than your payouts. No form does not mean no income.</p>
  <h2>What one statement looks like</h2>
  <p>A statement exported from Seller Center (Finances, Statements) is an Excel workbook; its Order details sheet has one row per order line or adjustment. Each order row gives Gross sales, your Seller discount, the shipping the buyer paid and the label TikTok Shop charged, Fees broken into the referral fee, transaction fee, refund administration fee and Affiliate commission, the Sales tax payment and the Total settlement amount. TikTok Shop defines that total as net sales plus shipping plus fees plus adjustments, with costs negative.</p>
  <div class="worked">
    <p class="muted">One invented statement: the U.S. rows of the sample Order details sheet ${esc(SITE_NAME)}'s TikTok Shop importer is tested on (a row in pounds and a reserve hold are skipped):</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Row</th><th scope="col">Sale (after discount, with buyer's shipping)</th><th scope="col">TikTok Shop fees</th><th scope="col">Creator commission</th><th scope="col">Label postage</th><th scope="col">Refund</th><th scope="col">Total settlement amount</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong> (the three orders after the seller discount, with the ${cents(499)} the buyer paid for shipping); line 2, returns and allowances, <strong>${cents(L.line2)}</strong> (the refunded order); line 8, advertising, <strong>${cents(L.line8)}</strong> (the creator's commission); line 10, commissions and fees, <strong>${cents(L.line10)}</strong> (referral and refund administration fees, and the deduction); line 27a, postage, <strong>${cents(L.line27a)}</strong> (three labels less the ${cents(325)} logistics reimbursement). Line 1 less those four is ${cents(L.line1 - L.line2 - L.line8 - L.line10 - L.line27a)}, exactly the rows' Total settlement amounts added up; the items' cost comes off after that.</p>
    <p class="muted">The ${cents(800)} seller discount on order 1 is not an expense: the sale is the price after it. Order 3 was sold in March and refunded on the April statement, so it shows in both line 1 and line 2, and its label and the ${cents(36)} refund administration fee stay as costs. The ${cents(L.salesTax)} of sales tax on the two kept orders is not on any line: TikTok Shop collected it for the states.</p>
  </div>
  <h2>Creator commissions</h2>
  <p>An affiliate creator who sells your item through a video or live stream takes a commission you set, and on order 1 it was more than three times TikTok Shop's referral fee. Both are costs of the sale, but only one is the platform's fee. ${esc(SITE_NAME)} keeps the Affiliate commission column on line 8, so the profit-by-platform report shows what creators cost you next to what they sold.</p>
  <h2>Reimbursements, deductions and reserves</h2>
  <p>Adjustment rows have their own Type. A logistics reimbursement credits back postage; a deduction incurred by the seller is a charge filed with fees. A reimbursement for stock TikTok Shop lost or damaged may belong on line 6, other income, instead: the importer counts them and says so, and the stock should be marked written off. A Reserve row moves money between your balance and a hold. It is not income or a cost, so it is skipped with a reason.</p>
  <h2>Sales tax</h2>
  <p>TikTok Shop collects and sends sales tax on its orders in the states whose marketplace facilitator laws require it. The Sales tax payment column is the buyer's tax, already handled, so ${esc(SITE_NAME)} keeps it out of gross receipts. More in <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Export each statement from Seller Center, save its Order details sheet as CSV and import it; every row is kept once, so an overlapping export is not counted twice. Orders, refunds, creator commissions, labels and adjustments land on the right lines, rows in another currency are set aside with a reason, and a row whose columns do not add up to its Total settlement amount is named. Link the items to their sales and cost of goods follows. Sell on eBay, Poshmark or Whatnot too? They go in the same books (see the <a href="${href("/platforms/tiktok-shop")}">TikTok Shop page</a>).</p>
  <p class="muted">Checked on ${esc(TIKTOK_CHECKED_ON)}. TikTok Shop's statement columns and its tax pages change, so check Seller Center and the IRS before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "tt" })}</div>`;
  const text = `# ${title}

TikTok Shop pays you what is left of each order after its referral fee, a creator's commission and the shipping label, so the total settled is not the number you report.

## Is it taxable?

Personal items sold at a loss are not income. Items bought or made to sell are business or hobby income. A business reports gross sales on Schedule C and deducts TikTok Shop's fees, creator commissions, labels, cost of goods and mileage.

## The 1099-K

Federal threshold: more than $20,000 and more than 200 transactions (${IRS_1099K_FAQ_GENERAL}); some states are lower. TikTok Shop's FAQ: ${TIKTOK_1099K_FAQ_URL}. Box 1a is gross, before fees, commissions and labels.

## One statement worked through

Invented example (the importer's sample Order details sheet, U.S. rows): ${TIKTOK_EXAMPLE.map((r) => `${r.title}: total ${cents(r.totalCents)}`).join("; ")}. Schedule C: line 1 ${cents(L.line1)}, line 2 ${cents(L.line2)}, line 8 ${cents(L.line8)} (creator commission), line 10 ${cents(L.line10)}, line 27a ${cents(L.line27a)}; net ${cents(L.net)}, the Total settlement amounts' total. Sales tax collected by TikTok Shop, ${cents(L.salesTax)}, is not income.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "TikTok Shop taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /paypal-taxes: the search sellers paid through PayPal make ("do I pay taxes on PayPal sales", "PayPal
// 1099-K", "PayPal goods and services taxes"). The worked example is the app's own PayPal fixture
// (apps/seller-books/test/fixtures/paypal-activity-download.csv, an invented Activity download) taken
// through the importer's rules (importers/paypal.ts): a completed payment received is a sale, its Gross
// less shipping, insurance and sales tax is the item, shipping is in gross receipts and the tax is kept
// apart; the Fee column is a fee (line 10), given back in part on a refund; a chargeback fee row is a fee;
// holds, transfers, currency conversions, payments sent, credits back, marketplace payouts, pending rows
// and other currencies are left out with a reason (services/books/schedule-c.ts sums the lines).
// test/site.test.mjs re-reads the fixture and the importer and checks every figure. The IRS wording is
// from "Understanding your Form 1099-K" (page last reviewed 17-Nov-2026), read 2026-11-28. PayPal's own
// help article served no readable text to an automated reader that day, so nothing here quotes PayPal.
export const PAYPAL_CHECKED_ON = "2026-11-28";
export const IRS_1099K_THRESHOLD_QUOTE =
  "Third party settlement organizations (TPSOs) (payment apps and online marketplaces) are required to report payments on Form 1099-K when the total amount of payments you receive for goods or services through the platform exceeds $20,000 in more than 200 transactions.";
export const IRS_PERSONAL_PAYMENTS_QUOTE =
  "Money you received from friends and family as a gift or repayment for a personal expense should not be reported on a Form 1099-K. These payments aren't taxable income.";
export const IRS_MARK_NON_BUSINESS_QUOTE =
  "Be sure to note these types of payments as non-business in the payment apps when possible.";
/**
 * The rows of the app's PayPal fixture the importer keeps, in file order (PayPal lists newest first).
 * kind: sale (a completed payment received), refund (money sent back to a buyer), fee (a fee row of its
 * own). grossCents is PayPal's Gross; feeCents is the fee charged (negative when given back, as on a
 * refund); netCents is PayPal's Net.
 */
export const PAYPAL_EXAMPLE = [
  {
    title: "Refund on the denim jacket",
    kind: "refund",
    grossCents: -2000,
    shipCents: 0,
    taxCents: 0,
    feeCents: -40,
    netCents: -1960,
  },
  {
    title: "Vintage lamp, local pickup",
    kind: "sale",
    grossCents: 2500,
    shipCents: 0,
    taxCents: 0,
    feeCents: 117,
    netCents: 2383,
  },
  {
    title: "Wool coat, shipped",
    kind: "sale",
    grossCents: 6350,
    shipCents: 800,
    taxCents: 350,
    feeCents: 271,
    netCents: 6079,
  },
  {
    title: "Chargeback fee",
    kind: "fee",
    grossCents: -2000,
    shipCents: 0,
    taxCents: 0,
    feeCents: 2000,
    netCents: -2000,
  },
  {
    title: "Denim jacket",
    kind: "sale",
    grossCents: 4000,
    shipCents: 0,
    taxCents: 0,
    feeCents: 175,
    netCents: 3825,
  },
];
/** The fixture's rows the importer leaves out, in file order, with what to do about each. */
export const PAYPAL_LEFT_OUT = [
  ["Transfer to the bank, $100.00", "Your own money moving, not income or a cost."],
  [
    "Payment from eBay, $50.00",
    "eBay's own report carries the sales behind it; counting both would count them twice.",
  ],
  [
    "Hold for a dispute on the wool coat, $15.00",
    "Money set aside, not earned or spent. If the dispute is lost, the reversal is a later row.",
  ],
  [
    "Listing app subscription you paid, $9.99",
    "A payment you sent: enter it as an expense (it is a business cost).",
  ],
  [
    "Payment still pending, $15.00",
    "Only completed payments are imported; it comes in with a later download.",
  ],
  [
    "Payment in euros, €30.00",
    "The books are in US dollars: download in USD, or type the sale in.",
  ],
  [
    "Refund from a supply store, $12.00",
    "Money back on something you bought: lower that cost instead.",
  ],
  ["Currency conversion, $5.00", "Your own money changing currency."],
  ["Poly mailers you bought, $30.00", "A payment you sent: enter it as a supplies expense."],
];
/** The example's Schedule C lines: 1 gross receipts (items and the shipping buyers paid), 2 returns, 10 fees; tax kept apart. */
export function paypalLines(rows = PAYPAL_EXAMPLE) {
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  return {
    line1: sum((r) => (r.kind === "sale" ? r.grossCents - r.taxCents : 0)),
    line2: sum((r) => (r.kind === "refund" ? -r.grossCents - r.taxCents : 0)),
    line10: sum((r) => r.feeCents),
    salesTax: sum((r) => (r.kind === "sale" ? r.taxCents : 0)),
    net: sum((r) => r.netCents),
  };
}

function paypalTaxes() {
  const path = "/paypal-taxes";
  const title = "PayPal taxes for resellers";
  const description =
    "Do you pay taxes on PayPal sales? Goods and services or friends and family, when a 1099-K comes, and one month of an Activity download worked to Schedule C.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = paypalLines();
  const faqs = [
    {
      q: "Do I have to pay taxes on PayPal sales?",
      a: "On the profit from things you bought to resell, yes, whether or not a form arrives. PayPal is only how the money reached you: what makes it income is what was sold. Your own things sold for less than you paid are not income, and neither is a friend paying you back.",
    },
    {
      q: "Does PayPal send a 1099-K?",
      a: `PayPal is a payment app, which the IRS calls a third party settlement organization. In the IRS's words, “${IRS_1099K_THRESHOLD_QUOTE}” Some states are lower, and a form can arrive below the line. The income is reportable either way.`,
    },
    {
      q: "Is friends and family money taxable?",
      a: `Not when it really is a gift or a repayment. The IRS: “${IRS_PERSONAL_PAYMENTS_QUOTE}” A buyer who pays for an item as friends and family is still paying for an item, though: the sale is income however the payment was labelled.`,
    },
    {
      q: "Are PayPal fees deductible?",
      a: `Yes, for a business: the fee on each payment received, and chargeback or dispute fees, are costs of selling and sit with the other fees on line 10. When you refund a buyer, PayPal may give part of the original fee back; that part lowers the fee. In the example on this page, the refund handed back ${cents(40)} of fee.`,
    },
    {
      q: "My eBay or Poshmark payouts go to PayPal. Do I count them?",
      a: `Not again. A payout is the net of sales the marketplace already reports, so count the sales from the marketplace's own report and leave the payout out. ${SITE_NAME}'s PayPal importer skips payments from the marketplaces it imports for that reason.`,
    },
  ];
  const amt = (c) => `<span class="nowrap">${cents(c)}</span>`;
  const inGross = (r) =>
    [
      r.shipCents && `${cents(r.shipCents)} shipping`,
      r.taxCents && `${cents(r.taxCents)} sales tax`,
    ]
      .filter(Boolean)
      .join(" and ");
  const exRows = PAYPAL_EXAMPLE.map(
    (r) =>
      `        <tr><th scope="row">${esc(r.title)}${inGross(r) ? `<br><span class="muted">${esc(inGross(r))} in the gross</span>` : ""}</th><td>${amt(r.grossCents)}</td><td>${amt(r.feeCents)}</td><td>${amt(r.netCents)}</td></tr>`,
  ).join("\n");
  const outRows = PAYPAL_LEFT_OUT.map(
    ([a, b]) => `        <tr><th scope="row">${esc(a)}</th><td class="words">${esc(b)}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">PayPal is where the sales no marketplace pays out land: a local pickup, an Instagram or Facebook sale paid by PayPal, your own site's checkout. It is also where friends pay you back, marketplaces send payouts and you pay for supplies. So the PayPal balance is not the number you report. Here is what is taxable, when a 1099-K comes, and one month of PayPal activity worked into Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>What you sold decides it, not how you were paid. Selling your own things for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Things bought to resell are business or hobby income, paid by PayPal, cash or anything else. And money that is not a sale at all is not income: the <a href="${IRS_1099K}">IRS page on Form 1099-K</a> says &ldquo;${esc(IRS_PERSONAL_PAYMENTS_QUOTE)}&rdquo;</p>
  <h2>Goods and services, or friends and family</h2>
  <p>A PayPal payment is sent either for goods and services or to friends and family. That label is what the 1099-K follows: the form reports payments for goods or services, and the IRS asks you to mark personal ones that way: &ldquo;${esc(IRS_MARK_NON_BUSINESS_QUOTE)}&rdquo; The label does not change the tax. A buyer who pays for a jacket as friends and family has still bought a jacket, and that sale is income; it just reaches no form, and the buyer gives up PayPal's purchase protection.</p>
  <h2>When PayPal sends a 1099-K</h2>
  <p>&ldquo;${esc(IRS_1099K_THRESHOLD_QUOTE)}&rdquo; (<a href="${IRS_1099K}">IRS</a>). Some states set lower thresholds, and the IRS adds that you may get one below the line anyway. When one comes, <a href="${href("/1099-k")}">box 1a counts gross payments</a>, before refunds and fees, so it will not match your profit. No form does not mean no income.</p>
  <h2>What one month looks like</h2>
  <p>PayPal's Activity download (Activity, Statements, Activity download, as a CSV) has one row per balance entry: a payment received or sent, a refund, a fee, a hold, a transfer to your bank, a currency conversion. For a payment received, Gross is what the buyer paid, shipping and any sales tax included; Fee is PayPal's fee; Net is what reached your balance.</p>
  <div class="worked">
    <p class="muted">One invented month: the sample download ${esc(SITE_NAME)}'s PayPal importer is tested on. Of its 14 rows, these 5 are income, refunds or fees:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Row</th><th scope="col">Gross</th><th scope="col">Fee</th><th scope="col">Net</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong> (three sales, with the ${cents(800)} the coat's buyer paid for shipping; the ${cents(350)} of sales tax is not yours and is kept apart); line 2, returns and allowances, <strong>${cents(L.line2)}</strong> (the jacket's refund); line 10, commissions and fees, <strong>${cents(L.line10)}</strong> (the three payments' fees, less the ${cents(40)} given back on the refund, plus the ${cents(2000)} chargeback fee). Line 1 less those two is ${cents(L.line1 - L.line2 - L.line10)}: the month's Net added up (${cents(L.net)}) less the sales tax. The postage you paid and the items' cost come off after that.</p>
    <p class="muted">The other 9 rows are left out, each for a reason:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Row</th><th scope="col">Why it is not income or a fee</th></tr></thead>
      <tbody>
${outRows}
      </tbody>
    </table></div>
  </div>
  <h2>Payouts from marketplaces</h2>
  <p>eBay, Poshmark, Etsy and the others can pay out to PayPal. Each payout is the net of sales the marketplace already counted, so the sales come from the marketplace's own report, with its fees beside them, and the payout is left out. Count both and the same sale is income twice. See the <a href="${href("/ebay-taxes")}">eBay</a> and <a href="${href("/poshmark-taxes")}">Poshmark</a> pages for their reports.</p>
  <h2>Sales tax</h2>
  <p>On a sale through a marketplace, the marketplace usually collects the sales tax. On a sale paid straight into your PayPal account, nobody collected it but you: whatever tax the buyer paid at your checkout is the state's money, to file and pay on your state return. ${esc(SITE_NAME)} keeps it out of gross receipts and lists it as sales tax you collected. Whether your state taxes the item, and whether you need a permit, is your state's rule: <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Download the Activity CSV in US dollars and import it; each row is kept once by its transaction ID, so overlapping months are not counted twice. Payments received come in as sales with their fees, shipping and tax split out, refunds lower the month they were given, and every row left out is listed with its reason. Every payment received is imported as a sale, because the file cannot tell a buyer from a friend paying you back: delete the ones that were not sales. Supplies you paid for by PayPal go in as expenses, stock as inventory. More on the <a href="${href("/platforms/paypal")}">PayPal page</a>; paid by Venmo too? It goes in the same books (see <a href="${href("/venmo-taxes")}">Venmo taxes</a>).</p>
  <p class="muted">The IRS page was read on ${esc(PAYPAL_CHECKED_ON)}; rules and thresholds change, so check it before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "pp" })}</div>`;
  const text = `# ${title}

PayPal holds sales no marketplace pays out, plus payouts, repayments from friends and purchases, so the balance is not the number you report.

## Is it taxable?

What was sold decides it, not how it was paid. Personal items sold at a loss are not income; items bought to resell are business or hobby income. IRS (${IRS_1099K}): "${IRS_PERSONAL_PAYMENTS_QUOTE}"

## Goods and services, or friends and family

The 1099-K reports payments for goods or services. "${IRS_MARK_NON_BUSINESS_QUOTE}" A sale paid as friends and family is still a sale.

## When PayPal sends a 1099-K

"${IRS_1099K_THRESHOLD_QUOTE}" Some states are lower. Box 1a is gross payments, before refunds and fees.

## One month worked through

Invented example (the importer's sample Activity download; 5 of 14 rows count): ${PAYPAL_EXAMPLE.map((r) => `${r.title}: gross ${cents(r.grossCents)}, fee ${cents(r.feeCents)}, net ${cents(r.netCents)}`).join("; ")}. Schedule C: line 1 ${cents(L.line1)} (shipping in, ${cents(L.salesTax)} sales tax kept apart), line 2 ${cents(L.line2)}, line 10 ${cents(L.line10)} (fees less ${cents(40)} given back on the refund, plus a ${cents(2000)} chargeback fee). Left out: ${PAYPAL_LEFT_OUT.map(([a]) => a).join("; ")}.

## Marketplace payouts

Count the marketplace's own report, not the payout to PayPal, or each sale is counted twice.

## Sales tax

Tax a buyer paid at your own checkout is the state's money, kept out of gross receipts. IRS page read ${PAYPAL_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "PayPal taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /venmo-taxes: the search sellers paid by Venmo make ("do I pay taxes on Venmo sales", "Venmo 1099-K",
// "is Venmo money taxable"). The worked example is the app's own Venmo fixture
// (apps/seller-books/test/fixtures/venmo-statement.csv, an invented March statement) taken through the
// importer's rules (importers/venmo.ts: a complete payment or charge received is a sale, Amount (total) read
// as what the buyer sent with any tip included, Amount (fee) is a fee on line 10, a refund sent is line 2 with
// the fee given back lowering line 10; transfers, Venmo card activity and rewards, pending rows, payments
// sent and refunds credited to you are left out; services/books/schedule-c.ts sums the lines).
// test/venmo-taxes.test.mjs re-reads the fixture and the importer and checks every figure, including that
// the fees add up to the statement's own "Statement Period Venmo Fees" cell. The IRS wording is the PayPal
// page's (read 2026-11-28; irs.gov refused this environment on 2026-11-29). Venmo's own pages did not answer
// from this environment either, so nothing here quotes Venmo or states a Venmo fee rate.
export const VENMO_CHECKED_ON = "2026-11-28";
/**
 * The rows of the app's Venmo fixture the importer keeps, in file order (oldest first). kind: sale (a
 * payment or paid charge received) or refund (money sent back to a buyer). totalCents is Amount (total),
 * signed as the statement shows it; tipCents is Amount (tip); feeCents is the fee charged (negative when
 * given back, as on a refund).
 */
export const VENMO_EXAMPLE = [
  {
    title: "Vintage lamp, local pickup",
    type: "Payment",
    kind: "sale",
    totalCents: 2500,
    tipCents: 0,
    feeCents: 0,
  },
  {
    title: "Wool coat, FB Marketplace",
    type: "Payment",
    kind: "sale",
    totalCents: 6350,
    tipCents: 0,
    feeCents: 131,
  },
  {
    title: "Denim jacket",
    type: "Charge",
    kind: "sale",
    totalCents: 4000,
    tipCents: 500,
    feeCents: 86,
  },
  {
    title: "Refund on the denim jacket",
    type: "Refund",
    kind: "refund",
    totalCents: -2000,
    tipCents: 0,
    feeCents: -43,
  },
];
/** The statement's own fee total for the period (its closing row), which the kept rows' fees add up to. */
export const VENMO_PERIOD_FEES_CENTS = 174;
/** The fixture's transaction rows the importer leaves out, in file order, with what to do about each. */
export const VENMO_LEFT_OUT = [
  [
    "Thrift haul you paid for, $30.00",
    "A payment you sent: stock you bought goes in Inventory, so its cost comes off when it sells.",
  ],
  ["Standard transfer to the bank, $100.00", "Your own money moving, not income or a cost."],
  [
    "Record player, payment still pending, $80.00",
    "Only complete payments are imported; it comes in with the next statement.",
  ],
  [
    "Venmo debit card purchase at a supply store, $12.49",
    "Card activity, not a sale: enter it as a supplies expense.",
  ],
  ["Credit card reward, $3.10", "A card reward, not a sale."],
  [
    "Refund from a supply store for mailers, $8.00",
    "Money back on something you bought: lower that expense instead.",
  ],
];
/** The example's Schedule C lines: 1 gross receipts (tips included), 2 returns, 10 fees. */
export function venmoLines(rows = VENMO_EXAMPLE) {
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  return {
    line1: sum((r) => (r.kind === "sale" ? r.totalCents : 0)),
    line2: sum((r) => (r.kind === "refund" ? -r.totalCents : 0)),
    line10: sum((r) => r.feeCents),
    tips: sum((r) => r.tipCents),
  };
}

function venmoTaxes() {
  const path = "/venmo-taxes";
  const title = "Venmo taxes for resellers";
  const description =
    "Do you pay taxes on Venmo sales? Goods and services or a friend paying you back, when a 1099-K comes, and one month's Venmo statement worked to Schedule C.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = venmoLines();
  const faqs = [
    {
      q: "Do I have to pay taxes on Venmo sales?",
      a: "On the profit from things you bought to resell, yes, whether or not a form arrives. Venmo is only how the money reached you: what makes it income is what was sold. Your own things sold for less than you paid are not income, and neither is a roommate's share of the rent.",
    },
    {
      q: "Does Venmo send a 1099-K?",
      a: `Venmo is a payment app, which the IRS calls a third party settlement organization. In the IRS's words, “${IRS_1099K_THRESHOLD_QUOTE}” Some states are lower, and a form can arrive below the line. The income is reportable either way.`,
    },
    {
      q: "Is money from friends on Venmo taxable?",
      a: `Not when it really is a gift or a repayment. The IRS: “${IRS_PERSONAL_PAYMENTS_QUOTE}” A buyer who pays for an item without marking it as a purchase is still paying for an item, though: the sale is income however the payment was labelled.`,
    },
    {
      q: "Are Venmo fees deductible?",
      a: `Yes, for a business: the fee on a goods and services payment, or on a payment to a business profile, is a cost of selling and sits with the other fees on line 10. When you refund a buyer and part of the fee comes back, that part lowers the fee. In the example on this page, the refund gave back ${cents(43)}.`,
    },
    {
      q: "Are tips on Venmo taxable?",
      a: `A tip a buyer adds to a sale is part of what you earned from it, so it goes in gross receipts with the price. The example's denim jacket came with a ${cents(500)} tip, counted in its ${cents(4000)}.`,
    },
  ];
  const amt = (c) => `<span class="nowrap">${cents(c)}</span>`;
  const exRows = VENMO_EXAMPLE.map(
    (r) =>
      `        <tr><th scope="row">${esc(r.title)}<br><span class="muted">${esc(r.type)}${r.tipCents ? `, ${esc(cents(r.tipCents))} of it a tip` : ""}</span></th><td>${amt(r.totalCents)}</td><td>${r.feeCents ? amt(r.feeCents) : "none"}</td></tr>`,
  ).join("\n");
  const outRows = VENMO_LEFT_OUT.map(
    ([a, b]) => `        <tr><th scope="row">${esc(a)}</th><td class="words">${esc(b)}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Venmo is where a lot of local sales get paid: a porch pickup, a flea market table, a Facebook Marketplace meetup. It is also where friends pay you back for dinner, where you pay for a thrift haul and where money moves to your bank. So the Venmo balance is not the number you report. Here is what is taxable, when a 1099-K comes, and one month's Venmo statement worked into Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>What you sold decides it, not how you were paid. Selling your own things for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Things bought to resell are business or hobby income, paid by Venmo, cash or anything else. And money that is not a sale at all is not income: the <a href="${IRS_1099K}">IRS page on Form 1099-K</a> says &ldquo;${esc(IRS_PERSONAL_PAYMENTS_QUOTE)}&rdquo;</p>
  <h2>Goods and services, or a friend paying you back</h2>
  <p>On a personal Venmo profile a payment can be marked as a purchase of goods or services, and a payment to a business profile is one. That label is what the 1099-K follows: the form reports payments for goods or services, and the IRS asks you to mark personal ones that way: &ldquo;${esc(IRS_MARK_NON_BUSINESS_QUOTE)}&rdquo; The label does not change the tax. A buyer who pays for a jacket as an ordinary payment has still bought a jacket, and that sale is income; it just reaches no form.</p>
  <h2>When Venmo sends a 1099-K</h2>
  <p>&ldquo;${esc(IRS_1099K_THRESHOLD_QUOTE)}&rdquo; (<a href="${IRS_1099K}">IRS</a>). Some states set lower thresholds, and the IRS adds that you may get one below the line anyway. When one comes, <a href="${href("/1099-k")}">box 1a counts gross payments</a>, before refunds and fees, so it will not match your profit. No form does not mean no income. If you are paid by both Venmo and PayPal, each platform reports its own payments.</p>
  <h2>What one month looks like</h2>
  <p>Venmo's monthly statement (Statements, then Download CSV) has two title lines, a header, a row with the opening balance, one row per transaction and a closing row with the ending balance and the period's Venmo fees. Each transaction has a Type (Payment, Charge, Refund, Standard Transfer, Merchant Transaction and others), a Status, a Note, who it was from and to, and its amounts: total, tip and fee, signed from your side, so money in reads &ldquo;+&rdquo; and money out &ldquo;−&rdquo;.</p>
  <div class="worked">
    <p class="muted">One invented month: the sample statement ${esc(SITE_NAME)}'s Venmo importer is tested on. Of its 10 transactions, these 4 are income, refunds or fees:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Transaction</th><th scope="col">Amount</th><th scope="col">Venmo fee</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong> (three sales, the ${cents(L.tips)} tip included); line 2, returns and allowances, <strong>${cents(L.line2)}</strong> (half the jacket's price sent back); line 10, commissions and fees, <strong>${cents(L.line10)}</strong> (${cents(131)} and ${cents(86)} on two of the payments, less the ${cents(43)} given back on the refund). That fee figure is the statement's own: its closing row puts the period's Venmo fees at ${cents(VENMO_PERIOD_FEES_CENTS)}. Line 1 less those two is ${cents(L.line1 - L.line2 - L.line10)}. The items' cost and any postage come off after that.</p>
    <p class="muted">The other 6 transactions are left out, each for a reason:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Transaction</th><th scope="col">Why it is not income or a fee</th></tr></thead>
      <tbody>
${outRows}
      </tbody>
    </table></div>
    <p class="muted">The lamp's buyer paid with no fee and the coat's with one: whether a payment carries a fee depends on how it was sent and to what kind of profile, so ${esc(SITE_NAME)} reads the fee column rather than applying a rate.</p>
  </div>
  <h2>What the statement does not tell you</h2>
  <p>A refund row names the buyer and the note, not the payment it refunds, so it is booked on its own date, in the month the money went back, and you check the sale it belongs to is in your books. The statement also cannot tell a buyer from a friend: every payment received looks the same. Write a note on each sale (the item is enough) and the sales are easy to keep apart from the dinner money.</p>
  <h2>Sales tax</h2>
  <p>On a marketplace sale, the marketplace usually collects the sales tax. On a sale paid by Venmo, nobody collected it but you. Whether your state taxes the item, and whether you need a permit for a flea market or a pop-up, is your state's rule: <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Download each month's statement as a CSV and import it; each transaction is kept once by its ID, so importing a month twice does not count it twice. Payments received come in as sales with their fees, refunds you sent lower the month they were given, and every row left out is listed with its reason. Every payment received is imported as a sale, because the file cannot tell a buyer from a friend paying you back: delete the ones that were not sales. Stock you paid for by Venmo goes in as inventory, supplies as expenses. More on the <a href="${href("/platforms/venmo")}">Venmo page</a>; paid by PayPal or Cash App too? They go in the same books (see <a href="${href("/paypal-taxes")}">PayPal taxes</a> and <a href="${href("/platforms/cash-app")}">Cash App</a>).</p>
  <p class="muted">The IRS page was read on ${esc(VENMO_CHECKED_ON)}; rules and thresholds change, so check it before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "venmo" })}</div>`;
  const text = `# ${title}

Venmo holds local sales, plus friends paying you back, purchases and bank transfers, so the balance is not the number you report.

## Is it taxable?

What was sold decides it, not how it was paid. Personal items sold at a loss are not income; items bought to resell are business or hobby income. IRS (${IRS_1099K}): "${IRS_PERSONAL_PAYMENTS_QUOTE}"

## Goods and services, or a friend paying you back

The 1099-K reports payments for goods or services. "${IRS_MARK_NON_BUSINESS_QUOTE}" A sale paid as an ordinary payment is still a sale.

## When Venmo sends a 1099-K

"${IRS_1099K_THRESHOLD_QUOTE}" Some states are lower. Box 1a is gross payments, before refunds and fees.

## One month worked through

Invented example (the importer's sample statement; 4 of 10 transactions count): ${VENMO_EXAMPLE.map((r) => `${r.title} (${r.type}): ${cents(r.totalCents)}, fee ${cents(r.feeCents)}`).join("; ")}. Schedule C: line 1 ${cents(L.line1)} (a ${cents(L.tips)} tip included), line 2 ${cents(L.line2)}, line 10 ${cents(L.line10)}, the statement's own period fee total. Left out: ${VENMO_LEFT_OUT.map(([a]) => a).join("; ")}.

## Refunds

A refund row does not name the payment it refunds; it is booked on its own date.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Venmo taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /cash-app-taxes: the search sellers paid by Cash App make ("do I have to pay taxes on Cash App", "Cash App
// taxes for selling", "Cash App 1099-K"). The worked example is the app's own Cash App fixture
// (apps/seller-books/test/fixtures/cashapp-report.csv, an invented month) taken through the importer's rules
// (importers/cashapp.ts): a complete payment received is a sale at its Amount, before the fee; the Fee column
// is a payment fee on line 10, part of it given back on a refund; a refund sent is line 2; payments sent,
// Cash Card, cash-outs and deposits, Bitcoin, failed rows and notices are left out with a reason
// (services/books/schedule-c.ts sums the lines). test/cash-app-taxes.test.mjs re-reads the fixture and the
// importer and checks every figure. The IRS wording is the "Understanding your Form 1099-K" text the PayPal
// and Venmo pages quote (read 2026-11-28). Cash App's own help pages render client-side and could not be read
// (importers/cashapp.ts), so the page quotes nothing from Cash App and states no fee rate as theirs.
/** The rows of the Cash App fixture the importer keeps, in file order (Cash App lists newest first). */
export const CASHAPP_EXAMPLE = [
  { title: "Nike Air Max, pickup", kind: "sale", amountCents: 4500, feeCents: 0, netCents: 4500 },
  { title: "Vintage Pyrex lot", kind: "sale", amountCents: 10000, feeCents: 275, netCents: 9725 },
  { title: "Payment with no note", kind: "sale", amountCents: 3000, feeCents: 0, netCents: 3000 },
  {
    title: "Refund on a returned lamp",
    kind: "refund",
    amountCents: -2000,
    feeCents: -55,
    netCents: -1945,
  },
];
/** The fixture's rows the importer leaves out, in file order, with what to do about each. */
export const CASHAPP_LEFT_OUT = [
  ["Estate sale haul you paid for, $60.00", "A payment you sent: enter it as inventory."],
  ["Cash Card purchase at USPS, $12.40", "Card spending: enter the postage as an expense."],
  [
    "Cash out to the bank, $150.00 and its $2.25 fee",
    "Your own money moving. If the money was the business's, the transfer fee can be entered as an expense.",
  ],
  ["Deposit from the bank, $200.00", "Your own money moving, not income."],
  ["Bitcoin buy, $10.00", "Investing, not the resale business."],
  ["Failed payment for a denim jacket, $25.00", "No money moved."],
  ["Account notification, $0.00", "A notice, not a transaction."],
  ["Shipping supplies you paid for, $18.00", "A payment you sent: enter it as a supplies expense."],
];
/** The example's Schedule C lines: 1 gross receipts, 2 returns, 10 payment fees; net is what reached the balance. */
export function cashAppLines(rows = CASHAPP_EXAMPLE) {
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  const line1 = sum((r) => (r.kind === "sale" ? r.amountCents : 0));
  const line2 = sum((r) => (r.kind === "refund" ? -r.amountCents : 0));
  const line10 = sum((r) => r.feeCents);
  return { line1, line2, line10, net: line1 - line2 - line10 };
}

function cashAppTaxes() {
  const path = "/cash-app-taxes";
  const title = "Cash App taxes for resellers";
  const description =
    "Do you pay taxes on Cash App sales? What is taxable, friends and family money, when a 1099-K comes, and one month of Cash App activity worked to Schedule C.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const amt = (c) => `<span class="nowrap">${cents(c)}</span>`;
  const L = cashAppLines();
  const faqs = [
    {
      q: "Do I have to pay taxes on Cash App sales?",
      a: "On the profit from things you bought to resell, yes, whether or not a form arrives. Cash App is only how the buyer paid you: what makes it income is what was sold. Your own things sold for less than you paid are not income, and neither is a friend paying you back.",
    },
    {
      q: "Will Cash App send me a 1099-K?",
      a: `Cash App is a payment app, which the IRS calls a third party settlement organization. In the IRS's words, “${IRS_1099K_THRESHOLD_QUOTE}” Some states are lower, and a form can arrive below the line. The income is reportable either way, and box 1a is gross payments, before refunds and fees.`,
    },
    {
      q: "Is money from friends on Cash App taxable?",
      a: `Not when it really is a gift or a repayment. The IRS: “${IRS_PERSONAL_PAYMENTS_QUOTE}” A buyer who sends a personal payment for a pair of sneakers has still bought them, though: the sale is income however the payment was labelled.`,
    },
    {
      q: "Are Cash App fees deductible?",
      a: `Yes, for a business: the fee taken on a payment received is a cost of selling and sits with the other fees on line 10. When you refund a buyer, part of the fee may come back, and that part lowers the fee. In the example on this page, ${cents(55)} came back.`,
    },
    {
      q: "Do I count both the Cash App payment and my bank deposit?",
      a: "No. A cash-out from Cash App to your bank is your own money moving; count the payments the buyers sent, from Cash App's activity file, and leave the cash-out out. Count both and every sale is income twice.",
    },
  ];
  const exRows = CASHAPP_EXAMPLE.map(
    (r) =>
      `        <tr><th scope="row">${esc(r.title)}</th><td>${amt(r.amountCents)}</td><td>${amt(r.feeCents)}</td><td>${amt(r.netCents)}</td></tr>`,
  ).join("\n");
  const outRows = CASHAPP_LEFT_OUT.map(
    ([a, b]) => `        <tr><th scope="row">${esc(a)}</th><td class="words">${esc(b)}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Cash App is how a lot of local sales get paid: a sneaker meetup, a flea market table, a Facebook Marketplace pickup. It is also where friends pay you back, where you pay for an estate sale haul and where money moves to your bank, so the balance is not the number you report. Here is what is taxable, when a 1099-K comes, and one month of Cash App activity worked into Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>What you sold decides it, not how you were paid. Selling your own things for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Things bought to resell are business or hobby income, paid by Cash App, cash or anything else. Money that is not a sale is not income: the <a href="${IRS_1099K}">IRS page on Form 1099-K</a> says &ldquo;${esc(IRS_PERSONAL_PAYMENTS_QUOTE)}&rdquo;</p>
  <h2>Personal payments and business payments</h2>
  <p>Cash App has personal and business accounts. The 1099-K reports payments for goods or services, and the IRS asks you to keep the personal ones apart: &ldquo;${esc(IRS_MARK_NON_BUSINESS_QUOTE)}&rdquo; The label does not change the tax. A buyer who pays a personal account for an item has still bought it, and that sale is income; it just reaches no form.</p>
  <h2>When a 1099-K comes</h2>
  <p>&ldquo;${esc(IRS_1099K_THRESHOLD_QUOTE)}&rdquo; (<a href="${IRS_1099K}">IRS</a>). Some states set lower thresholds, and you may get one below the line anyway. When one comes, <a href="${href("/1099-k")}">box 1a counts gross payments</a>, before refunds and fees, so it will not match your profit. No form does not mean no income.</p>
  <h2>What one month looks like</h2>
  <p>Cash App's activity CSV (Statements, on cash.app in a browser) has one row per entry, newest first: Amount, Fee and Net Amount, where Net Amount is Amount plus the (negative) fee. Older files say &ldquo;Received P2P&rdquo; and &ldquo;Sent P2P&rdquo;; newer ones say &ldquo;P2P&rdquo; and give the direction by the sign. The same file holds Cash Card spending, cash-outs, deposits and Bitcoin trades.</p>
  <div class="worked">
    <p class="muted">One invented month: the sample file ${esc(SITE_NAME)}'s Cash App importer is tested on. Of its 12 rows, these 4 are income, refunds or fees:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Row</th><th scope="col">Amount</th><th scope="col">Fee</th><th scope="col">Net</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong> (three payments received, at what the buyer sent); line 2, returns and allowances, <strong>${cents(L.line2)}</strong> (the lamp's refund); line 10, commissions and fees, <strong>${cents(L.line10)}</strong> (the Pyrex lot's fee less the ${cents(55)} given back on the refund). Line 1 less the other two is ${cents(L.net)}, the four rows' Net Amount added up. The items' cost and the postage come off after that.</p>
    <p class="muted">The other 8 rows are left out, each for a reason:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Row</th><th scope="col">Why it is not income or a fee</th></tr></thead>
      <tbody>
${outRows}
      </tbody>
    </table></div>
    <p class="muted">Two payments carry no fee and one does: whether a payment carries a fee depends on how it was sent and to what kind of account, so ${esc(SITE_NAME)} reads the Fee column rather than applying a rate.</p>
  </div>
  <h2>Sales tax</h2>
  <p>On a marketplace sale, the marketplace usually collects the sales tax. On a sale paid by Cash App, nobody collected it but you: whether the item is taxable, and whether you need a permit, is your state's rule. See <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Import each month's activity CSV; each row is kept once by its transaction ID, so overlapping files are not counted twice. Payments received come in as sales with their fees, refunds lower the month they were given, and every row left out is listed with its reason. The file cannot tell a buyer from a friend paying you back, so every payment received is imported as a sale and the import says so: delete the ones that were not sales. Stock you paid for goes in as inventory, supplies and postage as expenses. More on the <a href="${href("/platforms/cash-app")}">Cash App page</a>; paid by <a href="${href("/venmo-taxes")}">Venmo</a> or <a href="${href("/paypal-taxes")}">PayPal</a> too? They go in the same books.</p>
  <p class="muted">The IRS page was read on ${esc(PAYPAL_CHECKED_ON)}; rules and thresholds change, so check it before you file. The file layout is the one the importer reads; the Cash App page says what is confirmed.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "cashapp" })}</div>`;
  const text = `# ${title}

Cash App holds local sales, plus repayments from friends, purchases, Cash Card spending, Bitcoin and bank transfers, so the balance is not the number you report.

## Is it taxable?

What was sold decides it, not how it was paid. Personal items sold at a loss are not income; items bought to resell are business or hobby income. IRS (${IRS_1099K}): "${IRS_PERSONAL_PAYMENTS_QUOTE}"

## Personal and business payments

The 1099-K reports payments for goods or services. "${IRS_MARK_NON_BUSINESS_QUOTE}" A sale paid as a personal payment is still a sale.

## When a 1099-K comes

"${IRS_1099K_THRESHOLD_QUOTE}" Some states are lower. Box 1a is gross payments, before refunds and fees.

## One month worked through

Invented example (the importer's sample file; 4 of 12 rows count): ${CASHAPP_EXAMPLE.map((r) => `${r.title}: ${cents(r.amountCents)}, fee ${cents(r.feeCents)}, net ${cents(r.netCents)}`).join("; ")}. Schedule C: line 1 ${cents(L.line1)}, line 2 ${cents(L.line2)}, line 10 ${cents(L.line10)}; net ${cents(L.net)}. Left out: ${CASHAPP_LEFT_OUT.map(([a]) => a).join("; ")}.

## Bank transfers

A cash-out to your bank is your own money moving; count the buyers' payments, not the cash-out, or each sale is counted twice. IRS page read ${PAYPAL_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Cash App taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /antique-mall-booth-taxes: the searches antique mall and vintage booth dealers make ("antique booth taxes",
// "antique mall booth rent tax deduction", "vendor booth taxes", "antique mall commission taxes"). What sets
// them apart: the buyer pays the mall, not the dealer. The mall rings up the sale at its own register, keeps a
// commission and often a card fee, takes the booth rent out of the monthly check, and may hold the sales tax
// permit itself. So the check is neither the income nor the profit. The worked month is the app's own fixture
// (apps/seller-books/test/fixtures/antique-mall-statement.csv, an invented dealer statement; malls use many
// systems and none publishes a layout), which apps/seller-books/test/unit/mapped-import.test.ts runs through
// the real column-mapped import as "Another marketplace". The commission and card fee rates are the invented
// mall's, not any real mall's. No new outside source: Schedule C's lines as the worksheet already names them
// (line 20b's booth example is on the deductions page), the 1099-K wording the Square page quotes.
// test/antique-mall-booth-taxes.test.mjs re-reads the fixture and runs it through the app's importer.
export const MALL_MONTH = "March 2026";
/** The invented statement's rows the import keeps, in file order, in cents. */
export const MALL_EXAMPLE = [
  {
    sale: "M-1041",
    date: "2026-03-02",
    title: "Pyrex mixing bowls",
    kind: "sale",
    soldCents: 4800,
    tagCents: 4800,
    taxCents: 336,
    commissionCents: 480,
    cardFeeCents: 144,
    netCents: 4176,
  },
  {
    sale: "M-1057",
    date: "2026-03-07",
    title: "Oak quilt rack",
    kind: "sale",
    soldCents: 8550,
    tagCents: 9500,
    taxCents: 599,
    commissionCents: 855,
    cardFeeCents: 0,
    netCents: 7695,
  },
  {
    sale: "M-1078",
    date: "2026-03-14",
    title: "Brass candlesticks (pair)",
    kind: "sale",
    soldCents: 3600,
    tagCents: 3600,
    taxCents: 252,
    commissionCents: 360,
    cardFeeCents: 108,
    netCents: 3132,
  },
  {
    sale: "M-1102",
    date: "2026-03-21",
    title: "Stoneware crock with lid",
    kind: "sale",
    soldCents: 10800,
    tagCents: 12000,
    taxCents: 756,
    commissionCents: 1080,
    cardFeeCents: 324,
    netCents: 9396,
  },
  {
    sale: "M-1078R",
    date: "2026-03-24",
    title: "Brass candlesticks returned",
    kind: "return",
    soldCents: -3600,
    tagCents: 3600,
    taxCents: -252,
    commissionCents: -360,
    cardFeeCents: 0,
    netCents: -3240,
  },
];
/** The statement's rows the import leaves out, with why. */
export const MALL_LEFT_OUT = [
  ["M-1063, cast iron skillet, $40.00, status Voided", "The ticket was voided: not a sale."],
];
/** The month's booth rent, taken out of the check: an expense, not a fee on any sale. */
export const MALL_RENT_CENTS = 9500;
/** The invented mall's terms, as its statement shows them (not any real mall's rates). */
export const MALL_TERMS = { commissionPct: 10, cardFeePct: 3 };

/** The month on Schedule C's lines, the sales tax, and the check the mall writes. */
export function mallMonth(rows = MALL_EXAMPLE, rentCents = MALL_RENT_CENTS) {
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  const line1 = sum((r) => (r.kind === "sale" ? r.soldCents : 0));
  const line2 = sum((r) => (r.kind === "return" ? -r.soldCents : 0));
  const commission = sum((r) => r.commissionCents);
  const cardFees = sum((r) => r.cardFeeCents);
  const line10 = commission + cardFees;
  const net = sum((r) => r.netCents);
  return {
    line1,
    line2,
    commission,
    cardFees,
    line10,
    line20b: rentCents,
    taxCollected: sum((r) => (r.kind === "sale" ? r.taxCents : 0)),
    taxGivenBack: sum((r) => (r.kind === "return" ? -r.taxCents : 0)),
    /** The statement's Dealer Net column, summed. */
    net,
    /** The check: the dealer net less the rent (the mall keeps the tax it files). */
    check: net - rentCents,
    /** Before cost of goods: lines 1 less 2, 10 and 20b. */
    beforeCost: line1 - line2 - line10 - rentCents,
  };
}

function antiqueMallBoothTaxes() {
  const path = "/antique-mall-booth-taxes";
  const title = "Antique mall booth taxes for dealers";
  const description =
    "Taxes for antique mall and vintage booth dealers: the mall's commission, card fees, booth rent and sales tax, one month's dealer statement worked to Schedule C.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const amt = (c) => `<span class="nowrap">${cents(c)}</span>`;
  const M = mallMonth();
  const faqs = [
    {
      q: "Do I report the check from the antique mall as my income?",
      a: `No: report what your items sold for. The check is what is left after the mall took its commission, its card fees and your booth rent, and each of those is a deduction of its own. In the example on this page the items sold for ${cents(M.line1)} and the check was ${cents(M.check)}; reporting the check would hide ${cents(M.line10 + M.line20b)} of costs inside a smaller income figure, and no form you might get would match it.`,
    },
    {
      q: "Is antique mall booth rent tax deductible?",
      a: `For a business, yes. Rent for a booth or space you sell from goes on Schedule C line 20b, rent of other business property, whether you pay it by check or the mall takes it out of your sales. It is not a fee on any one sale, so it is not line 10. In the example, ${cents(M.line20b)} of rent comes out of March's check.`,
    },
    {
      q: "Where does the mall's commission go on Schedule C?",
      a: `Line 10, commissions and fees, with the card fee the mall passes on. Your sales stay at the full sold price on line 1. In the example that is ${cents(M.commission)} of commission and ${cents(M.cardFees)} of card fees, after the commission the mall credited back on a return.`,
    },
    {
      q: "Do I have to collect sales tax in an antique mall booth?",
      a: "It depends on your state and on the mall. Some malls collect the tax at their register and file it under their own permit; others collect it and hand it to each dealer, who files it under theirs. Ask your mall whose permit the tax goes on, and see your state's rule on the sales tax page. Either way the tax is not your income.",
    },
    {
      q: "Is selling my own old things in a booth taxable?",
      a: "Your own things sold for less than you paid are not income, whoever rings them up. Things you bought to resell are business income. Most booth dealers sell both, so keep them apart from the start.",
    },
  ];
  const rows = MALL_EXAMPLE.map(
    (r) =>
      `        <tr><th scope="row">${esc(r.title)}<br><span class="muted">${esc(r.sale)}, ${esc(r.date)}${r.kind === "sale" && r.soldCents < r.tagCents ? `, tagged ${cents(r.tagCents)}` : ""}</span></th><td>${amt(r.soldCents)}</td><td>${amt(r.taxCents)}</td><td>${amt(r.commissionCents)}</td><td>${r.cardFeeCents ? amt(r.cardFeeCents) : "none"}</td><td>${amt(r.netCents)}</td></tr>`,
  ).join("\n");
  const outRows = MALL_LEFT_OUT.map(
    ([a, b]) => `        <tr><th scope="row">${esc(a)}</th><td class="words">${esc(b)}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">In an antique mall or a vintage marketplace, the buyer pays the mall, not you. The mall rings up the sale at its register, keeps a commission and often a card fee, takes your booth rent out of what it owes you, and may keep the sales tax to file itself. Once a month you get a dealer statement and a check. The check is not your income and it is not your profit. Here is where each part goes, and one invented month of a dealer statement worked to Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>What you sold decides it. Your own things sold for less than you paid are not income, whoever rings them up (<a href="${href("/personal-items-or-business")}">personal items or a business</a>). Pieces you bought to resell, at estate sales, auctions or thrift stores, are business or hobby income, and the booth is where most dealers find out they are running a business: rent every month, a commission on every sale, stock on the shelves on December 31.</p>
  <h2>The four numbers on a dealer statement</h2>
  <ul>
    <li><strong>The sold price</strong> is your gross receipts (line 1), at the price the buyer paid, so after any dealer discount the mall gave with your say-so. A tag of ${cents(9500)} sold at ${cents(8550)} is ${cents(8550)} of income.</li>
    <li><strong>The commission</strong> and <strong>the card fee</strong> the mall passes on are costs of selling: line 10, commissions and fees. They are not taken off line 1 first.</li>
    <li><strong>Booth rent</strong> is rent for a place you sell from: line 20b. A month's rent is one expense, not a fee on any sale, even when the mall takes it out of the check.</li>
    <li><strong>Sales tax</strong> is never your income. If the mall files it under its own permit, it is the mall's to send and none of it is yours to report; if the mall hands it to you, you file it. Ask the mall which, and see <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a> for your state.</li>
  </ul>
  <h2>What one month looks like</h2>
  <div class="worked">
    <p class="muted">One invented ${esc(MALL_MONTH)} statement for booth B-14: the sample file ${esc(SITE_NAME)}'s import is tested on. The invented mall keeps ${MALL_TERMS.commissionPct}% commission and passes on a ${MALL_TERMS.cardFeePct}% card fee on card sales (the quilt rack was paid in cash), files the sales tax itself and takes ${cents(MALL_RENT_CENTS)} of booth rent out of the check. Your mall's terms will differ: the statement's own columns are what count.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Ticket</th><th scope="col">Sold</th><th scope="col">Sales tax</th><th scope="col">Commission</th><th scope="col">Card fee</th><th scope="col">Dealer net</th></tr></thead>
      <tbody>
${rows}
      </tbody>
    </table></div>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(M.line1)}</strong> (the four items at their sold prices); line 2, returns and allowances, <strong>${cents(M.line2)}</strong> (the candlesticks brought back on the 24th); line 10, commissions and fees, <strong>${cents(M.line10)}</strong> (${cents(M.commission)} of commission after the ${cents(360)} credited back on the return, and ${cents(M.cardFees)} of card fees, which this mall did not give back); line 20b, rent, <strong>${cents(M.line20b)}</strong>. That leaves ${cents(M.beforeCost)} before what the pieces cost you.</p>
    <p>The check: the statement's dealer net, ${cents(M.net)}, less the ${cents(M.line20b)} rent, is <strong>${cents(M.check)}</strong>. Kept apart: <strong>${cents(M.taxCollected)}</strong> of sales tax collected on the sales and ${cents(M.taxGivenBack)} handed back with the return. This mall files it, so it never reaches the dealer and is no part of the books. Had the mall paid it out for the dealer to file, the dealer would owe the state ${cents(M.taxCollected - M.taxGivenBack)} for the month, and it would still not be income.</p>
    <p class="muted">The other row is left out:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Row</th><th scope="col">Why it is not income or a fee</th></tr></thead>
      <tbody>
${outRows}
      </tbody>
    </table></div>
  </div>
  <h2>What the statement does not tell you</h2>
  <p>What each piece cost you. The statement has the sold price, not the estate sale receipt, so link each sale to its item, or a share of a box lot, and cost of goods follows: <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>. Pieces still in the booth on December 31 are closing inventory, counted at cost: <a href="${href("/year-end-inventory-count")}">year-end inventory count</a>. Nor the drives to restock the booth and to buy: those are on the <a href="${href("/mileage-deduction")}">mileage deduction</a> page. Price tags, display shelves and cleaning supplies are expenses you add (<a href="${href("/reseller-tax-deductions")}">reseller tax deductions</a>).</p>
  <h2>If a 1099-K comes</h2>
  <p>In the example, the buyer's card paid the mall, not you, so the card payments are the mall's. Ask your mall whether it sends any tax form for dealers' sales; this page does not guess. A payment app or marketplace that paid you directly reports on Form 1099-K once you are over the federal line: &ldquo;${esc(IRS_1099K_THRESHOLD_QUOTE)}&rdquo; (<a href="${IRS_1099K}">IRS</a>). No form does not mean no income: <a href="${href("/1099-k")}">the 1099-K page</a> says how one is matched to your books.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Ask the mall for the month's statement as a spreadsheet or CSV, and import it as &ldquo;Another marketplace&rdquo;. ${esc(SITE_NAME)} shows your own header row and suggests which column is which; you confirm. On the example it picks the sold price rather than the tag, the commission as a commission and the card fee as a processing fee, the dealer net for the payout check, and leaves the voided ticket out with its reason. A row with a negative price is a return, with its commission credited back. If your mall files the sales tax, take the suggested sales tax column off before you import, so none of it is listed as yours to file; if you file it, keep it, and the tax handed back on a return lowers what you owe. Add the booth rent once a month as an expense in the &ldquo;rent&rdquo; category (line 20b). Sell on eBay or Etsy too? They go in the same books.</p>
  <p class="muted">Every figure on this page is invented and checked by <code>test/antique-mall-booth-taxes.test.mjs</code> against the app's own import. Rules and thresholds change; check them before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "mall" })}</div>`;
  const text = `# ${title}

In an antique mall the buyer pays the mall. It keeps a commission and often a card fee, takes the booth rent out of the check, and may file the sales tax itself. The check is neither income nor profit.

## Where each part goes

- Sold price: gross receipts, line 1 (after any dealer discount).
- Commission and card fee: line 10, commissions and fees.
- Booth rent: line 20b, rent of other business property, even when taken out of the check.
- Sales tax: never income. If the mall files it under its permit, none is yours to report; if it pays it to you, you file it. Ask the mall.

## One month worked through

Invented ${MALL_MONTH} statement (the import's sample file; the invented mall keeps ${MALL_TERMS.commissionPct}% commission and a ${MALL_TERMS.cardFeePct}% card fee): ${MALL_EXAMPLE.map((r) => `${r.title} (${r.sale}, ${r.date}): sold ${cents(r.soldCents)}, tax ${cents(r.taxCents)}, commission ${cents(r.commissionCents)}, card fee ${cents(r.cardFeeCents)}, net ${cents(r.netCents)}`).join("; ")}. Left out: ${MALL_LEFT_OUT.map(([a]) => a).join("; ")}. Booth rent ${cents(M.line20b)}.

Schedule C: line 1 ${cents(M.line1)}, line 2 ${cents(M.line2)}, line 10 ${cents(M.line10)} (commission ${cents(M.commission)}, card fees ${cents(M.cardFees)}), line 20b ${cents(M.line20b)}; ${cents(M.beforeCost)} before cost of goods. The check: dealer net ${cents(M.net)} less rent = ${cents(M.check)}. Sales tax ${cents(M.taxCollected)} collected and ${cents(M.taxGivenBack)} given back, filed by the mall.

## In ${SITE_NAME}

Import the mall's statement CSV as "Another marketplace" and confirm the suggested columns; drop the sales tax column when the mall files it. Add booth rent as an expense in the "rent" category.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Antique mall booth taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /square-taxes: the search market, flea-market and pop-up sellers make ("Square taxes for small business",
// "Square 1099-K", "do I pay taxes on Square sales", "Square sales tax at a craft fair"). The worked example is
// the app's own Square fixture (apps/seller-books/test/fixtures/square-transactions.csv, an invented March of
// market days built to a header row a seller posted on the Square Community) taken through the importer's
// rules (importers/square.ts: a payment's income is Net Sales plus Tip and Service Charges; Tax is kept out of
// income; Fees is line 10; a gift card sold alone books only its fee; a refund is its own row on its own date,
// the goods and tip given back on line 2 and the tax handed back netted off the tax collected; a failed,
// canceled, declined, voided or pending row is left out; services/books/schedule-c.ts sums the lines).
// test/square-taxes.test.mjs re-reads the fixture and the importer and checks every figure. squareup.com and
// irs.gov refused this environment on 2026-11-29, so nothing here quotes Square, states a Square fee rate or
// says when Square sends a 1099-K; the IRS wording is the PayPal page's (read 2026-11-28) and box 1a's
// definition the 1099-K page's (read 2026-11-26).
export const SQUARE_CHECKED_ON = "2026-11-28";
/**
 * The rows of the app's Square fixture the importer books, in file order. kind: sale (a payment with goods),
 * fee (a payment for a gift card alone: only its fee is booked) or refund. goodsCents is Net Sales (after
 * any discount), tipCents Tip, taxCents Tax, giftCardCents Gift Card Sales, feeCents the fee charged
 * (negative when given back), all from the seller's side: a refund's amounts are positive here.
 */
export const SQUARE_EXAMPLE = [
  {
    title: "Vintage denim jacket",
    date: "2026-03-14",
    kind: "sale",
    tender: "card, a $5.00 discount",
    goodsCents: 3500,
    tipCents: 0,
    taxCents: 210,
    giftCardCents: 0,
    feeCents: 97,
  },
  {
    title: "2 x Paperback",
    date: "2026-03-14",
    kind: "sale",
    tender: "cash",
    goodsCents: 1200,
    tipCents: 0,
    taxCents: 0,
    giftCardCents: 0,
    feeCents: 0,
  },
  {
    title: "Cast iron skillet",
    date: "2026-03-15",
    kind: "sale",
    tender: "card, with a $3.00 tip",
    goodsCents: 6000,
    tipCents: 300,
    taxCents: 0,
    giftCardCents: 0,
    feeCents: 164,
  },
  {
    title: "Part of the skillet's price given back",
    date: "2026-03-18",
    kind: "refund",
    tender: "refund",
    goodsCents: 1000,
    tipCents: 0,
    taxCents: 0,
    giftCardCents: 0,
    feeCents: 0,
  },
  {
    title: "eGift Card",
    date: "2026-03-16",
    kind: "fee",
    tender: "card, a gift card sold",
    goodsCents: 0,
    tipCents: 0,
    taxCents: 0,
    giftCardCents: 2500,
    feeCents: 66,
  },
  {
    title: "Vintage denim jacket returned",
    date: "2026-03-20",
    kind: "refund",
    tender: "refund, the fee given back",
    goodsCents: 3500,
    tipCents: 0,
    taxCents: 210,
    giftCardCents: 0,
    feeCents: -97,
  },
];
/** The fixture's rows the importer leaves out, with why. */
export const SQUARE_LEFT_OUT = [
  ["Lamp, $20.00, status Failed", "No money moved: only completed payments are booked."],
];
/** The example's Schedule C lines (1 gross receipts, tips included; 2 returns; 10 fees) and the sales tax. */
export function squareLines(rows = SQUARE_EXAMPLE) {
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  return {
    line1: sum((r) => (r.kind === "sale" ? r.goodsCents + r.tipCents : 0)),
    line2: sum((r) => (r.kind === "refund" ? r.goodsCents + r.tipCents : 0)),
    line10: sum((r) => r.feeCents),
    tips: sum((r) => (r.kind === "sale" ? r.tipCents : 0)),
    giftCards: sum((r) => r.giftCardCents),
    taxCollected: sum((r) => (r.kind === "sale" ? r.taxCents : 0)),
    taxGivenBack: sum((r) => (r.kind === "refund" ? r.taxCents : 0)),
  };
}

function squareTaxes() {
  const path = "/square-taxes";
  const title = "Square taxes for resellers";
  const description =
    "Taxes on Square sales at a flea market, craft fair or pop-up: card and cash, the sales tax you collect, gift cards, refunds, one month worked to Schedule C.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const L = squareLines();
  const faqs = [
    {
      q: "Do I have to pay taxes on sales I take with Square?",
      a: "On the profit from things you bought or made to sell, yes, whether or not a form arrives. Square is only how the buyer paid. Your own things sold for less than you paid are not income, wherever you sold them.",
    },
    {
      q: "Are cash sales rung up in Square taxable?",
      a: `The same as card sales. Cash you ring up in the Square app is in the Transactions CSV with no fee, so it comes into the books with the card sales; cash you took without ringing it up is still income and is typed in by hand. In the example on this page, the ${cents(1200)} of paperbacks was paid in cash.`,
    },
    {
      q: "Is the sales tax I collect on Square income?",
      a: `No. The tax a buyer pays at your table is the state's money that you hold until you file; it is not gross receipts. In the example, ${cents(L.taxCollected)} was collected on the jacket and handed back with it when it was returned.`,
    },
    {
      q: "Are Square fees deductible?",
      a: `Yes, for a business: the processing fee on each card payment is a cost of selling and sits with the other fees on line 10. Read it from the Fees column rather than working it out from a rate, because what Square charged is in the file. A fee given back on a refund lowers the total.`,
    },
    {
      q: "If Square sends me a 1099-K, will it match my sales?",
      a: "Rarely. Box 1a counts gross payments before refunds, fees and anything else is taken off, so tax, tips and refunded sales are in it, and cash is not. Your books are how you match it month by month.",
    },
  ];
  const amt = (c) => `<span class="nowrap">${cents(c)}</span>`;
  const exRows = SQUARE_EXAMPLE.map(
    (r) =>
      `        <tr><th scope="row">${esc(r.title)}<br><span class="muted">${esc(r.date)}, ${esc(r.tender)}</span></th><td>${r.kind === "fee" ? `none (${amt(r.giftCardCents)} gift card)` : `${r.kind === "refund" ? "−" : ""}${amt(r.goodsCents + r.tipCents)}`}</td><td>${r.taxCents ? amt(r.kind === "refund" ? -r.taxCents : r.taxCents) : "none"}</td><td>${r.feeCents ? amt(r.feeCents) : "none"}</td></tr>`,
  ).join("\n");
  const outRows = SQUARE_LEFT_OUT.map(
    ([a, b]) => `        <tr><th scope="row">${esc(a)}</th><td class="words">${esc(b)}</td></tr>`,
  ).join("\n");
  const net = L.line1 - L.line2 - L.line10;
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Square is the card reader on a lot of folding tables: a flea market, a craft fair, a vintage pop-up, a booth in an antique mall (where the mall usually takes the payment instead: <a href="${href("/antique-mall-booth-taxes")}">antique mall booth taxes</a>). The money from a market day mixes your sales with the sales tax you collected, tips, the odd gift card and a refund a week later, and the deposit has Square's fees taken out. So neither the day's total nor the deposit is the number you report. Here is what is taxable, what to do with the sales tax, and one invented month of market sales worked into Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>What you sold decides it, not how you were paid. Selling your own things for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Things bought or made to sell are business or hobby income, paid by card, by cash or by <a href="${href("/venmo-taxes")}">Venmo</a> at the same table. Cash counts the same as card, though no payment form will ever count it for you.</p>
  <h2>The sales tax you collect at the booth</h2>
  <p>On a marketplace, the marketplace usually collects and sends the sales tax. At your own table, nobody does but you: the tax you charge at checkout is money you hold for the state. It is not income, so it stays out of line 1, and a refund that hands it back lowers what you owe, not your sales. Whether your state taxes the item, and whether a one-day event needs its own permit, is your state's rule: <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>If a 1099-K comes</h2>
  <p>Payment platforms report on Form 1099-K. For payment apps and online marketplaces the IRS puts the federal line this way: &ldquo;${esc(IRS_1099K_THRESHOLD_QUOTE)}&rdquo; (<a href="${IRS_1099K}">IRS</a>). Square is a card processor rather than an app you send friends money on, so check Square's own tax help in your Dashboard for when it files one for you; this page could not read Square's pages when it was written and does not guess. Either way, <a href="${href("/1099-k")}">box 1a counts gross payments</a> &ldquo;${esc(BOX_1A_QUOTE)}&rdquo;, so it includes the tax and tips you collected and the sales you refunded, while cash paid into your hand was never a card payment for it to count. No form does not mean no income.</p>
  <h2>What one month looks like</h2>
  <p>Square's Transactions CSV (Dashboard, Transactions, pick the dates, Export) has one row per payment and one per refund, marked in Event Type. Each row splits the money: Gross Sales, Discounts, Net Sales (the goods after discounts), Gift Card Sales, Tax, Tip, Total Collected, Fees and Net Total, plus the tender (card or cash), the Description and a Transaction Status. Net Total is what reaches your balance, and it still has the sales tax in it.</p>
  <div class="worked">
    <p class="muted">One invented March: the sample file ${esc(SITE_NAME)}'s Square importer is tested on. Of its 7 rows, these 6 are income, refunds or fees:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Row</th><th scope="col">Goods and tips</th><th scope="col">Sales tax</th><th scope="col">Square fee</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong> (the jacket after its discount, the paperbacks and the skillet, its ${cents(L.tips)} tip included); line 2, returns and allowances, <strong>${cents(L.line2)}</strong> (${cents(1000)} off the skillet and the jacket's ${cents(3500)}, each in the month it went back); line 10, commissions and fees, <strong>${cents(L.line10)}</strong> (${cents(97)}, ${cents(164)} and the ${cents(66)} on the gift card, less the ${cents(97)} given back with the jacket). Line 1 less those two is ${cents(net)}. The items' cost comes off after that.</p>
    <p>Kept apart: <strong>${cents(L.taxCollected)}</strong> of sales tax collected on the jacket and ${cents(L.taxGivenBack)} handed back when it was returned, so this month owes the state ${cents(L.taxCollected - L.taxGivenBack)} on it; and the <strong>${cents(L.giftCards)}</strong> gift card, which is not a sale yet. The money is owed to whoever holds the card until it is spent, and the spend shows up later as an ordinary payment's sales; only the fee Square took on it is a cost now.</p>
    <p class="muted">The other row is left out:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Row</th><th scope="col">Why it is not income or a fee</th></tr></thead>
      <tbody>
${outRows}
      </tbody>
    </table></div>
    <p class="muted">The jacket's fee came back with its refund in this invented file. Whether Square gives a fee back on a refund is shown in your own export, so ${esc(SITE_NAME)} reads the Fees column on each row rather than assuming either way, and states no fee rate.</p>
  </div>
  <h2>What the file does not tell you</h2>
  <p>What each item cost you. The file has the price, not the thrift receipt, so link each sale to its item (or a share of a mixed lot) and cost of goods follows: <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>. Nor the booth fee, the table rental or the miles to the market: those are expenses you add, and the drive to an event is on the <a href="${href("/mileage-deduction")}">mileage deduction</a> page. A partial refund also shows on the payment's own row; it is booked from its separate Refund row, so export a date range that includes it.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Export the month's Transactions CSV and import it; each row is kept once by its transaction and payment IDs, so an overlapping range is not counted twice. Payments come in as sales with their fees, tips and service charges in income and the tax kept apart, refunds lower the month they were given, gift cards wait until they are spent, and every row left out is listed with its reason. Cash you took without ringing it up is typed in as a sale made off the marketplaces. Sell on eBay, Etsy or Poshmark between markets? They go in the same books. More on the <a href="${href("/platforms/square")}">Square page</a>.</p>
  <p class="muted">The IRS pages quoted here were read between 2026-11-26 and ${esc(SQUARE_CHECKED_ON)}; rules and thresholds change, so check it before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "square" })}</div>`;
  const text = `# ${title}

A market day on Square mixes sales with the sales tax you collected, tips, gift cards and refunds, and the deposit has fees taken out, so neither is the number you report.

## Is it taxable?

What was sold decides it, not how it was paid. Personal items sold at a loss are not income; items bought or made to sell are business or hobby income. Cash counts the same as card.

## Sales tax

At your own table you collect the sales tax: it is the state's money, not income, and a refund that hands it back lowers what you owe. See ${href("/reseller-sales-tax")}.

## If a 1099-K comes

IRS (${IRS_1099K}), for payment apps and marketplaces: "${IRS_1099K_THRESHOLD_QUOTE}" Square's own rule was not readable when this was written; check Square's tax help. Box 1a counts gross payments "${BOX_1A_QUOTE}"; cash paid in hand was never a card payment for it to count.

## One month worked through

Invented example (the importer's sample Transactions CSV; 6 of 7 rows count): ${SQUARE_EXAMPLE.map((r) => `${r.title} (${r.date}, ${r.tender}): ${r.kind === "fee" ? `gift card ${cents(r.giftCardCents)}` : `${r.kind === "refund" ? "-" : ""}${cents(r.goodsCents + r.tipCents)}`}, tax ${cents(r.taxCents)}, fee ${cents(r.feeCents)}`).join("; ")}. Schedule C: line 1 ${cents(L.line1)} (a ${cents(L.tips)} tip included), line 2 ${cents(L.line2)}, line 10 ${cents(L.line10)}; ${cents(net)} before cost of goods. Sales tax ${cents(L.taxCollected)} collected and ${cents(L.taxGivenBack)} given back, kept out of income; the ${cents(L.giftCards)} gift card is not a sale until spent. Left out: ${SQUARE_LEFT_OUT.map(([a]) => a).join("; ")}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Square taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /shopify-taxes: the search Shopify store owners who resell make ("do I pay taxes on Shopify sales",
// "Shopify 1099-K", "Shopify marketplace sales tax"). The worked example is the app's own two Shopify
// fixtures (apps/seller-books/test/fixtures/shopify-orders-export.csv and
// shopify-payments-transactions.csv, invented files with Shopify's documented headers) taken through the
// importer's rules (importers/shopify.ts): one sale per paid USD order, goods = Total - Shipping - Taxes,
// shipping charged in gross receipts, the tax kept apart, Refunded Amount a return on the order's date;
// from the Payments file only the fee on a charge (line 10), a chargeback a return and a won chargeback
// its reversal, an adjustment a fee, a bill payment a subscription (line 27a); reserved funds, Shop Cash,
// marketplace sales tax, refund failures, other currencies and unknown types are left out with a reason
// (services/books/schedule-c.ts sums the lines). test/shopify-taxes.test.mjs re-reads both fixtures and the
// importer and checks every figure. Shopify's wording is quoted from its help centre's Markdown copies, read
// 2026-11-29 (the 1099-K page for Shopify Payments in the United States, and "Sales tax in Shop"); the IRS
// wording is the "Understanding your Form 1099-K" text the PayPal page quotes (read 2026-11-28).
export const SHOPIFY_CHECKED_ON = "2026-11-29";
export const SHOPIFY_1099K_URL =
  "https://help.shopify.com/en/manual/payments/shopify-payments/supported-countries/united-states/tax-reporting";
export const SHOPIFY_SHOP_TAX_URL =
  "https://help.shopify.com/en/manual/online-sales-channels/shop/sales-tax";
export const SHOPIFY_1099K_GROSS_QUOTE =
  "The form reports the gross amount of payments that you received through Shopify Payments during the year.";
export const SHOPIFY_1099K_ONLY_QUOTE =
  "The Form 1099-K that Shopify issues to you accounts only for transactions processed through Shopify Payments.";
export const SHOPIFY_SHOP_TAX_QUOTE =
  "As of January 1, 2025, the Shop channel automatically collects, remits, and files taxes for all orders shipping to or within the United States.";
export const SHOPIFY_SHOP_PAY_QUOTE =
  "Orders placed using Shop Pay on your online store checkout are excluded from these tax calculations, unless your US sales tax is managed by Shopify.";
/** The orders the importer keeps from the orders export, in file order, in cents. */
export const SHOPIFY_ORDERS = [
  {
    order: "#1001",
    title: "Vintage denim jacket and a wool scarf",
    totalCents: 9440,
    shippingCents: 800,
    taxCents: 640,
    refundedCents: 0,
    paidBy: "card, through Shopify Payments",
  },
  {
    order: "#1002",
    title: "Brass desk lamp",
    totalCents: 4860,
    shippingCents: 0,
    taxCents: 360,
    refundedCents: 2000,
    paidBy: "card, through Shopify Payments",
  },
  {
    order: "#1005",
    title: "Three stoneware mugs, local pickup",
    totalCents: 3600,
    shippingCents: 0,
    taxCents: 0,
    refundedCents: 0,
    paidBy: "not through Shopify Payments (no charge in that file)",
  },
];
/** The orders export's rows left out, with the reason. */
export const SHOPIFY_ORDERS_LEFT_OUT = [
  [
    "#1003, linen napkins, $35.00",
    "Financial status pending: no money was captured, so nothing was earned yet.",
  ],
  [
    "#1004, an enamel pin, CAD 35.00",
    "Not in US dollars: Seller Books reads USD only and says so.",
  ],
];
/** The Payments file's rows the importer keeps, in file order: fee, return or cost, in cents (signed). */
export const SHOPIFY_PAYMENTS_KEPT = [
  { row: "Charge on #1001", what: "processing fee", line: "10", cents: 304 },
  { row: "Charge on #1002", what: "processing fee", line: "10", cents: 171 },
  {
    row: "Chargeback on #1001, 20 May",
    what: "return of the disputed $94.40",
    line: "2",
    cents: 9440,
  },
  {
    row: "Adjustment on #1001, 20 May",
    what: "the chargeback's $15.00 fee",
    line: "10",
    cents: 1500,
  },
  {
    row: "Bill payment, 28 May",
    what: "the Shopify bill paid from the balance",
    line: "27a",
    cents: 3900,
  },
  {
    row: "Chargeback won on #1001, 10 June",
    what: "the dispute won, the return reversed",
    line: "2",
    cents: -9440,
  },
];
/** The Payments file's rows left out, with the reason. */
export const SHOPIFY_PAYMENTS_LEFT_OUT = [
  [
    "Refund on #1002, $20.00, no fee",
    "The refund is already in the orders export's Refunded Amount; counting it here too would count it twice.",
  ],
  ["Charge on #1004, not in US dollars", "Left out like the order it pays for."],
  ["Reserved funds, $50.00", "Money held back from a payout, not income or a cost."],
  [
    "Shop Cash credit on #1002, $2.00",
    "Part of the order's payment; the order's total already counts it.",
  ],
  [
    "Marketplace sales tax on #1002, $3.60",
    "Tax Shopify collected and remitted on a Shop channel order: not yours, and already kept out of income.",
  ],
  [
    "Refund failure on #1002, $20.00",
    "A refund that did not go through: check the order's Refunded Amount.",
  ],
  [
    "Loan withdrawal, $10.00",
    "A type the importer does not know: named in the skip list, never guessed.",
  ],
];
/** The two files' Schedule C lines: 1 gross receipts, 2 returns, 10 fees, 27a software and subscriptions. */
export function shopifyLines(orders = SHOPIFY_ORDERS, kept = SHOPIFY_PAYMENTS_KEPT) {
  const sum = (xs, f) => xs.reduce((a, r) => a + f(r), 0);
  const onLine = (l) => sum(kept, (r) => (r.line === l ? r.cents : 0));
  const line1 = sum(orders, (o) => o.totalCents - o.taxCents);
  const line2 = sum(orders, (o) => o.refundedCents) + onLine("2");
  const line10 = onLine("10");
  const line27a = onLine("27a");
  return {
    line1,
    line2,
    line10,
    line27a,
    tax: sum(orders, (o) => o.taxCents),
    net: line1 - line2 - line10 - line27a,
    // What Shopify Payments' 1099-K would count for these orders: what buyers paid through it, tax and
    // shipping included, before refunds and fees.
    box1a: sum(orders, (o) => (o.paidBy.startsWith("card") ? o.totalCents : 0)),
  };
}

function shopifyTaxes() {
  const path = "/shopify-taxes";
  const title = "Shopify taxes for resellers";
  const description =
    "Taxes on Shopify store sales: the Shopify Payments 1099-K, the tax the Shop channel collects, and one store's two exports worked to Schedule C.";
  const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
  const amt = (c) => `<span class="nowrap">${cents(c)}</span>`;
  const L = shopifyLines();
  const faqs = [
    {
      q: "Do I have to pay taxes on Shopify sales?",
      a: "On the profit from what you sell, yes, whether or not a 1099-K arrives. Shopify is your shop and, if you use Shopify Payments, how buyers pay; what makes it income is that you sold something you bought or made to sell. Your own things sold for less than you paid are not income.",
    },
    {
      q: "Will Shopify send me a 1099-K?",
      a: `If you use Shopify Payments and pass the year's threshold. Shopify's help centre: “${SHOPIFY_1099K_GROSS_QUOTE}” And: “${SHOPIFY_1099K_ONLY_QUOTE}” Sales paid through PayPal, cash at a pickup or another gateway are not on it, but they are income all the same.`,
    },
    {
      q: "Why doesn't my Shopify 1099-K match my income?",
      a: `Box 1a is gross payments: what buyers paid, sales tax and shipping included, before refunds, chargebacks and fees. Gross receipts on Schedule C leave the sales tax out and count every sale, however it was paid. In the example on this page, Shopify Payments' form would count ${cents(L.box1a)} for the two card orders, while line 1 is ${cents(L.line1)} for all three.`,
    },
    {
      q: "Do I pay sales tax on Shop app orders?",
      a: `Usually not yourself. Shopify: “${SHOPIFY_SHOP_TAX_QUOTE}” The tax is taken out of your Shopify Payments payout as a “Marketplace sales tax” row. Orders on your own store's checkout are different: “${SHOPIFY_SHOP_PAY_QUOTE}” Shopify also says you might still need to include these transactions when you report to your state.`,
    },
    {
      q: "Are Shopify fees and my Shopify plan deductible?",
      a: "For a business, yes. The processing fee on each card payment and a chargeback's fee are commissions and fees (line 10). The monthly plan and apps are a software subscription, which Seller Books lists on line 27a. Shopify Shipping labels are postage. The plan and labels are billed on your Shopify bill, not taken from sales, so add them from the bill or from the card that paid it unless the bill was paid from your Payments balance.",
    },
    {
      q: "Do I count my Shopify payouts as income?",
      a: "No. A payout is the net of sales, refunds, fees, holds and marketplace tax, moved to your bank. Count the orders from the orders export and the fees from the Payments file, and leave the payouts out, or the same sale is counted twice.",
    },
  ];
  const orderRows = SHOPIFY_ORDERS.map(
    (o) =>
      `        <tr><th scope="row">${esc(o.order)} ${esc(o.title)}</th><td>${amt(o.totalCents)}</td><td>${amt(o.shippingCents)}</td><td>${amt(o.taxCents)}</td><td>${amt(o.totalCents - o.shippingCents - o.taxCents)}</td><td>${amt(o.refundedCents)}</td></tr>`,
  ).join("\n");
  const ordersOut = SHOPIFY_ORDERS_LEFT_OUT.map(
    ([a, b]) => `        <tr><th scope="row">${esc(a)}</th><td class="words">${esc(b)}</td></tr>`,
  ).join("\n");
  const keptRows = SHOPIFY_PAYMENTS_KEPT.map(
    (r) =>
      `        <tr><th scope="row">${esc(r.row)}</th><td class="words">${esc(r.what)}</td><td>${esc(r.line)}</td><td>${amt(r.cents)}</td></tr>`,
  ).join("\n");
  const paymentsOut = SHOPIFY_PAYMENTS_LEFT_OUT.map(
    ([a, b]) => `        <tr><th scope="row">${esc(a)}</th><td class="words">${esc(b)}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">A Shopify store is where a lot of resellers end up once the marketplaces' fees add up: vintage, sneakers, cards, refurbished electronics. Its money is split across two exports and a monthly bill, and its payouts are not your income. Here is what is taxable, what the Shopify Payments 1099-K counts, the sales tax the Shop channel collects for you, and one store's two exports worked into Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>What you sold decides it, not where. Selling your own things for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>); things bought or made to sell are business or hobby income, on your store or anywhere else. A form arriving, or not, changes nothing about that.</p>
  <h2>The Shopify Payments 1099-K</h2>
  <p>Shopify's <a href="${SHOPIFY_1099K_URL}">1099-K page for US stores</a>: &ldquo;${esc(SHOPIFY_1099K_GROSS_QUOTE)}&rdquo; and &ldquo;${esc(SHOPIFY_1099K_ONLY_QUOTE)}&rdquo; The IRS threshold for payment apps and marketplaces: &ldquo;${esc(IRS_1099K_THRESHOLD_QUOTE)}&rdquo; (<a href="${IRS_1099K}">IRS</a>). Some states are lower; Shopify's page lists them. Two things follow. <a href="${href("/1099-k")}">Box 1a</a> is gross, with tax, shipping and refunded orders in it, so it will be higher than your sales. And it leaves out every sale not paid through Shopify Payments, so it can be lower too. Neither changes what you report.</p>
  <h2>Sales tax: the Shop channel and your own checkout</h2>
  <p>Shopify's <a href="${SHOPIFY_SHOP_TAX_URL}">Sales tax in Shop</a>: &ldquo;${esc(SHOPIFY_SHOP_TAX_QUOTE)}&rdquo; That tax is taken out of your Shopify Payments payout and shows in the transactions file as &ldquo;Marketplace sales tax&rdquo;. Your own store's checkout is not the Shop channel: &ldquo;${esc(SHOPIFY_SHOP_PAY_QUOTE)}&rdquo; So on most of your own store's orders, the tax the buyer paid is yours to send to the state, and whether you need a permit is your state's rule (see <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>). Either way, sales tax is not income: Seller Books keeps it out of line 1 and lists the tax on your own sales apart, by month.</p>
  <h2>Two exports, one set of books</h2>
  <p>The <strong>orders export</strong> (Orders &gt; Export) has one row per line item: Shopify says &ldquo;orders with multiple line items display their additional line items on separate lines. Many of the fields are left blank&rdquo;, so an order's totals sit on its first row. It has what each buyer paid, the shipping and tax, and the refunded amount, but no fees. The <strong>Shopify Payments transactions</strong> file (Finance &gt; Payouts, View transactions, Export) has every balance movement: the fee on each charge, chargebacks, adjustments and bills paid from the balance. It repeats the charges and refunds too, which is why counting both files whole would count each sale twice.</p>
  <div class="worked">
    <p class="muted">One invented store, May and June of one year: the two sample files ${esc(SITE_NAME)}'s Shopify importer is tested on, built to the column names on Shopify's help pages. Of the orders export's 5 orders, these 3 are paid sales in US dollars:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Order</th><th scope="col">Total</th><th scope="col">Shipping</th><th scope="col">Tax</th><th scope="col">Goods</th><th scope="col">Refunded</th></tr></thead>
      <tbody>
${orderRows}
      </tbody>
    </table></div>
    <p>Goods is the total less shipping and tax, which holds whether a discount code was taken off before or after Shopify's Subtotal (the jacket's ${cents(500)} code here). The ${cents(L.tax)} of tax stays out of income. The other 2 orders are left out:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Order</th><th scope="col">Why it is left out</th></tr></thead>
      <tbody>
${ordersOut}
      </tbody>
    </table></div>
    <p class="muted">Of the transactions file's 13 rows, these 6 are fees, returns or costs the orders export does not have:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Row</th><th scope="col">What it is</th><th scope="col">Line</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${keptRows}
      </tbody>
    </table></div>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong> (the three orders' goods and the shipping buyers paid); line 2, returns and allowances, <strong>${cents(L.line2)}</strong> (the lamp's ${cents(2000)} refund; the jacket's chargeback and the won dispute cancel out within the year, though May alone would show ${cents(2000 + 9440)}); line 10, commissions and fees, <strong>${cents(L.line10)}</strong> (two processing fees and the chargeback fee); line 27a, software and subscriptions, <strong>${cents(L.line27a)}</strong> (the bill paid from the balance). That leaves ${cents(L.net)} before what the items cost you. For comparison, the Shopify Payments form would count ${cents(L.box1a)} for these orders: the two card orders' totals with their tax and shipping, before the lamp's refund and the fees; the mugs, not paid through Shopify Payments, are not on it.</p>
    <p class="muted">The other 7 rows are left out, each for a reason:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Row</th><th scope="col">Why it is not income or a fee here</th></tr></thead>
      <tbody>
${paymentsOut}
      </tbody>
    </table></div>
    <p class="muted">The adjustment row could have been a fee refund or a Shopify Capital repayment instead: Shopify's file uses one type for all three, and a loan repayment is not a cost, so the import lists each adjustment's line for you to check against the Payouts page.</p>
  </div>
  <h2>What neither file has</h2>
  <p>Your Shopify plan, apps and Shopify Shipping labels are on your Shopify bill. When the bill is paid from the Payments balance it shows as a bill payment (above); when a card pays it, add the plan and apps as a subscription expense and the labels as postage from the bill. Sales paid through PayPal or another gateway have their fees on that processor's statement. And what each item cost you is yours to add: see <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Import both files for the same months. Each order is one sale, dated by when it was paid; a refunded amount becomes a return on the order's date (the export gives no refund date, and the import says so); each Payments row is kept once, so importing a month twice does not count it twice. Every row left out is listed with its reason. More on the <a href="${href("/platforms/shopify")}">Shopify page</a>; selling on <a href="${href("/etsy-taxes")}">Etsy</a> or <a href="${href("/ebay-taxes")}">eBay</a> too? They go in the same books.</p>
  <p class="muted">Shopify's help pages were read on ${esc(SHOPIFY_CHECKED_ON)} and the IRS page on ${esc(PAYPAL_CHECKED_ON)}; thresholds and rules change, so check them before you file.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "shopify-taxes" })}</div>`;
  const text = `# ${title}

A Shopify store's money is split across the orders export, the Shopify Payments transactions file and the Shopify bill, and payouts are not income.

## The Shopify Payments 1099-K

Shopify (${SHOPIFY_1099K_URL}): "${SHOPIFY_1099K_GROSS_QUOTE}" "${SHOPIFY_1099K_ONLY_QUOTE}" IRS (${IRS_1099K}): "${IRS_1099K_THRESHOLD_QUOTE}" Box 1a is gross (tax, shipping, refunded orders in) and leaves out sales not paid through Shopify Payments.

## Sales tax

Shopify (${SHOPIFY_SHOP_TAX_URL}): "${SHOPIFY_SHOP_TAX_QUOTE}" It shows as "Marketplace sales tax" in the Payments file. "${SHOPIFY_SHOP_PAY_QUOTE}" Sales tax is not income.

## Two exports worked through

Invented example (the importer's sample files). Orders kept: ${SHOPIFY_ORDERS.map((o) => `${o.order} ${o.title}: total ${cents(o.totalCents)}, shipping ${cents(o.shippingCents)}, tax ${cents(o.taxCents)}, refunded ${cents(o.refundedCents)}`).join("; ")}. Left out: ${SHOPIFY_ORDERS_LEFT_OUT.map(([a]) => a).join("; ")}. Payments rows kept: ${SHOPIFY_PAYMENTS_KEPT.map((r) => `${r.row}, ${r.what}, line ${r.line}, ${cents(r.cents)}`).join("; ")}. Left out: ${SHOPIFY_PAYMENTS_LEFT_OUT.map(([a]) => a).join("; ")}. Schedule C: line 1 ${cents(L.line1)}, line 2 ${cents(L.line2)}, line 10 ${cents(L.line10)}, line 27a ${cents(L.line27a)}; ${cents(L.net)} before cost of goods. Shopify Payments' form would count ${cents(L.box1a)} for these orders.

## Not in either file

The plan, apps and Shopify Shipping labels (on the Shopify bill), other gateways' fees, and what each item cost. Shopify pages read ${SHOPIFY_CHECKED_ON}; IRS page read ${PAYPAL_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Shopify taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /depop-taxes: the search Depop sellers make ("do I pay taxes on Depop"). The worked example is the app's
// own Depop fixture (apps/seller-books/test/fixtures/depop-sales.csv, an invented sales download) taken
// through the importer's arithmetic (importers/depop.ts: item price plus buyer shipping is gross, the USPS
// label is postage, the Depop Payments and Depop fees are line 10, boosting is advertising on line 8, a
// refund is its own row on line 2; services/books/schedule-c.ts). test/site.test.mjs re-reads the fixture
// and checks every figure. Depop's zero US selling fee is quoted from its own newsroom post (15 July 2024,
// read 2026-11-28). Depop's help centre fee article and its sales tax blog post returned 403 when we
// checked, so the page states no processing or boosting rate as Depop's and quotes nothing from them. The
// download's exact header strings are not verified either (docs/IMPORTERS.md, "Depop"), and the page says so.
export const DEPOP_CHECKED_ON = "2026-11-28";
export const DEPOP_FEE_NEWS_URL =
  "https://news.depop.com/depop-removes-selling-fees-in-the-united-states-evolves-fee-structure/";
export const DEPOP_FEE_NEWS_QUOTE =
  "Zero selling fees are available to sellers located in the U.S. and to USD sales only";
const DEPOP_FEE_ARTICLE = "https://depophelp.zendesk.com/hc/en-gb/articles/360001791127";
/** The two rows of the app's Depop fixture, in cents. */
export const DEPOP_EXAMPLE = [
  {
    title: "Y2K baby tee",
    itemCents: 2200,
    shippingCents: 500,
    labelCents: 500,
    taxCents: 176,
    paymentFeeCents: 129,
    depopFeeCents: 0,
    boostCents: 176,
    refundCents: 0,
    netCents: 1895,
  },
  {
    title: "Carhartt chore coat",
    itemCents: 9500,
    shippingCents: 0,
    labelCents: 1240,
    taxCents: 760,
    paymentFeeCents: 395,
    depopFeeCents: 0,
    boostCents: 0,
    refundCents: 9500,
    netCents: 7865,
  },
];
/** The example's Schedule C lines: 1 gross receipts, 2 returns, 8 advertising (boosting), 10 fees, 27a postage. */
export function depopLines(rows = DEPOP_EXAMPLE) {
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  return {
    line1: sum((r) => r.itemCents + r.shippingCents),
    line2: sum((r) => r.refundCents),
    line8: sum((r) => r.boostCents),
    line10: sum((r) => r.paymentFeeCents + r.depopFeeCents),
    line27a: sum((r) => r.labelCents),
    tax: sum((r) => r.taxCents),
    net: sum((r) => r.netCents),
  };
}

function depopTaxes() {
  const path = "/depop-taxes";
  const title = "Depop taxes for resellers";
  const description =
    "Do you pay taxes on Depop sales? What is taxable, when a 1099-K comes, why your payout is not income, and where fees, boosting and refunds go on Schedule C.";
  const cents = (c) => `$${(c / 100).toFixed(2)}`;
  const L = depopLines();
  const faqs = [
    {
      q: "Do I have to pay taxes on Depop sales?",
      a: "It depends on what you sold. Your own clothes sold for less than you paid for them are not income. Things you bought to resell, vintage you sourced or pieces you made are business (or hobby) income, whether or not you get a form.",
    },
    {
      q: "Will I get a 1099-K from Depop?",
      a: "For federal reporting, a payment platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions. Some states require one at lower amounts, and one can come below the line. Business income is reportable either way.",
    },
    {
      q: "Do I report the item price or what Depop paid me?",
      a: `The sale: the item price plus the shipping the buyer paid. What reaches you is that less the label, the payment processing fee and any boosting fee, and those are expenses. In the example on this page, ${cents(L.net)} was paid out from ${cents(L.line1)} of sales.`,
    },
    {
      q: "Is the Depop boosting fee deductible?",
      a: "A business can deduct the costs of selling. Boosting is paid promotion, so the worksheet puts it on line 8, advertising, apart from the processing fee on line 10. Your preparer may group it differently; the total deducted is the same.",
    },
    {
      q: "Are there still Depop selling fees in the US?",
      a: `Depop's own post of 15 July 2024 says “${DEPOP_FEE_NEWS_QUOTE}”, and that the payment processing fee still applies. A sale from before then, or in another currency, can carry a selling fee; ${SITE_NAME} reads whatever your download shows on each row.`,
    },
  ];
  const exRows = DEPOP_EXAMPLE.map(
    (r) =>
      `        <tr><th scope="row">${esc(r.title)}</th><td>${cents(r.itemCents)}</td><td>${cents(r.shippingCents)}</td><td>${cents(r.labelCents)}</td><td>${cents(r.paymentFeeCents)}</td><td>${cents(r.boostCents)}</td><td>${cents(r.taxCents)}</td><td>${cents(r.netCents)}</td><td>${r.refundCents ? cents(r.refundCents) : "none"}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Depop pays you what is left after the label and its fees, so your payout is not the number you report. Here is what is taxable, who sends a form, and how a Depop sales download becomes Schedule C lines, refund included.</p>
  <h2>Is it taxable?</h2>
  <p>Clearing out your own wardrobe for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). Sourcing vintage to flip, or making and selling pieces, is business or hobby income, whatever the forms say. A business reports its gross sales on Schedule C and deducts what made them: Depop's fees, boosting, the labels, <a href="${href("/cost-of-goods-sold")}">the cost of the items</a> that sold and <a href="${href("/mileage-deduction")}">the miles</a> to thrift stores and the post office.</p>
  <h2>When you get a 1099-K</h2>
  <p>Under the <a href="${IRS_1099K_FAQ_GENERAL}">IRS general FAQs</a>, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions; some states are lower, and a form can come below the line. When one comes, <a href="${href("/1099-k")}">box 1a counts gross payments</a>, before fees and refunds, so it will not match your payouts. No form does not mean no income.</p>
  <h2>Your payout is not your income</h2>
  <p>Depop's sales download (Selling Hub, then Stats, then Download sales) gives each sale's item price, the buyer's shipping, the label, the sales tax and each fee, and the total paid to you. ${esc(SITE_NAME)} counts the item price and the buyer's shipping as gross receipts, the label as postage, the payment processing and any selling fee as fees, and boosting as advertising. The buyer's sales tax is in its own column and is not in the total paid to you, so it is not income.</p>
  <div class="worked">
    <p class="muted">One invented month: the two rows of the sample download ${esc(SITE_NAME)}'s Depop importer is tested on. The coat was refunded in full.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Item</th><th scope="col">Item price</th><th scope="col">Buyer shipping</th><th scope="col">USPS label</th><th scope="col">Payments fee</th><th scope="col">Boosting fee</th><th scope="col">Sales tax</th><th scope="col">Total paid</th><th scope="col">Refunded</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p>The Depop fee column reads $0.00 on both rows. On the Schedule C worksheet: line 1, gross receipts, <strong>${cents(L.line1)}</strong>; line 2, returns and allowances, <strong>${cents(L.line2)}</strong> (the coat); line 8, advertising, <strong>${cents(L.line8)}</strong> (boosting); line 10, commissions and fees, <strong>${cents(L.line10)}</strong>; line 27a, postage, <strong>${cents(L.line27a)}</strong>. Line 1 less lines 8, 10 and 27a is ${cents(L.line1 - L.line8 - L.line10 - L.line27a)}, exactly the two totals paid; the ${cents(L.tax)} of sales tax is in neither. The refund then comes off on line 2, and the items' cost after that.</p>
    <p class="muted">The download has no separate refund date, so ${esc(SITE_NAME)} records a refund on the sale date and says so on import; move it if it fell in another year. Whether Depop returned any of its fee on a refund shows in your account, not in this file. Depop's <a href="${DEPOP_FEE_ARTICLE}">fee article</a> did not load when we checked (${esc(DEPOP_CHECKED_ON)}), so we state no processing or boosting rate as Depop's: your download's figures are what was charged. Depop documents what the file contains but not its exact column names, so the importer accepts several spellings; if yours is refused, the column-mapped import reads it.</p>
  </div>
  <h2>Selling fees</h2>
  <p>Depop's <a href="${DEPOP_FEE_NEWS_URL}">post of 15 July 2024</a> says &ldquo;${esc(DEPOP_FEE_NEWS_QUOTE)}&rdquo; and that the usual payment processing fee still applies. Older sales and non-US sales can carry a selling fee; it lands on line 10 with the rest.</p>
  <h2>Sales tax</h2>
  <p>The buyer's sales tax is a separate column on the download. ${esc(SITE_NAME)} counts tax on marketplace sales, Depop's included, as collected by the marketplace, keeping it out of income and out of the tax you collected yourself. A sale you make off Depop, at a market or by a payment app, is your own and follows your state's rule. More in <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Download your sales from Depop (up to three months per file), import the CSV, and each row becomes a sale with its label and fees beside it and any refund as its own entry. Link items to your stock and their cost moves to cost of goods sold. Sell on Poshmark, eBay or Mercari too? They go in the same books (see the <a href="${href("/platforms/depop")}">Depop page</a> and the others), and the worksheet adds them up.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "depop" })}</div>`;
  const text = `# ${title}

Depop pays you what is left after the label and its fees, so your payout is not the number you report.

## Is it taxable?

Personal items sold at a loss are not income. Items bought or made to sell are business or hobby income. A business reports gross sales on Schedule C and deducts Depop's fees, boosting, labels, cost of goods and mileage.

## When you get a 1099-K

Federal threshold: over $20,000 and more than 200 transactions (${IRS_1099K_FAQ_GENERAL}); some states are lower. Box 1a is gross, before fees and refunds.

## Your payout is not your income

Gross receipts are item price plus buyer shipping; the label is postage (27a), payment processing and selling fees line 10, boosting line 8 (advertising), refunds line 2. Sales tax is its own column and not income. Invented example (the importer's sample download): ${DEPOP_EXAMPLE.map((r) => `${r.title}: ${cents(r.itemCents)} + ${cents(r.shippingCents)} shipping, paid ${cents(r.netCents)}${r.refundCents ? `, refunded ${cents(r.refundCents)}` : ""}`).join("; ")}. Schedule C: line 1 ${cents(L.line1)}, line 2 ${cents(L.line2)}, line 8 ${cents(L.line8)}, line 10 ${cents(L.line10)}, line 27a ${cents(L.line27a)}; totals paid ${cents(L.net)}. Depop's fee article did not load on ${DEPOP_CHECKED_ON}; no processing or boosting rate is stated as Depop's.

## Selling fees

Depop, 15 July 2024: "${DEPOP_FEE_NEWS_QUOTE}" (${DEPOP_FEE_NEWS_URL}); the payment processing fee still applies.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Depop taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /etsy-taxes: the search Etsy sellers make ("do I pay taxes on Etsy sales", "Etsy taxes", "Etsy 1099-K").
// The worked example is the app's own two Etsy fixtures (apps/seller-books/test/fixtures/etsy-sold-orders.csv
// and etsy-statement.csv, both invented) taken through the importer's arithmetic (importers/etsy.ts): an
// Orders row's Order Value less its Discount Amount is the item price, Shipping less Shipping Discount is the
// shipping charged, Sales Tax is kept out and Card Processing Fees is the processing fee; the statement's Fee
// rows are Etsy's other fees, Marketing rows advertising, Shipping rows postage and Refund rows refunds, while
// its Sale, Tax, Deposit and processing-fee rows are skipped. Lines from services/books/schedule-c.ts.
// test/site.test.mjs re-reads both fixtures and checks every figure. Etsy's words are quoted from its Help
// Center (fees: article 115014483627; US sales tax: article 360000343968), read 2026-11-28. Etsy's legal fee
// policy page answers automated readers with 403, so the page quotes the help article only.
export const ETSY_CHECKED_ON = "2026-11-28";
export const ETSY_FEES_URL = "https://help.etsy.com/hc/en-us/articles/115014483627";
export const ETSY_LISTING_QUOTE = "$0.20 per listing.";
export const ETSY_TRANSACTION_QUOTE =
  "6.5% of the total order amount in your designated listing currency.";
export const ETSY_TRANSACTION_SHIPPING_QUOTE =
  "This fee applies to shipping and gift wrapping (if you charge your customers for those).";
export const ETSY_PROCESSING_QUOTE = "This rate and percent vary by country.";
export const ETSY_TAX_URL = "https://help.etsy.com/hc/en-us/articles/360000343968";
export const ETSY_TAX_QUOTE =
  "Etsy automatically calculates, collects, and remits US sales tax on behalf of sellers located anywhere in the world when:";
export const ETSY_OPT_OUT_QUOTE =
  "Sellers can't opt out of Etsy automatically collecting sales tax.";
/** The rows of the app's two Etsy fixtures that reach the books. */
export const ETSY_EXAMPLE = {
  orders: [
    {
      id: "3011111111",
      what: "Blue glass vase, 10% coupon",
      valueCents: 3800,
      discountCents: 380,
      shippingCents: 650,
      taxCents: 0,
      totalCents: 4070,
      processingCents: 147,
    },
    {
      id: "3022222222",
      what: "Two items",
      valueCents: 6400,
      discountCents: 0,
      shippingCents: 800,
      taxCents: 662,
      totalCents: 7862,
      processingCents: 261,
    },
  ],
  // Statement rows: the vase's transaction fees, one listing fee, a label, Etsy Ads, a $20 partial refund on
  // the second order with its transaction fee credited back. Sale, Tax, Deposit and processing rows skipped.
  transactionCents: 222,
  transactionShippingCents: 42,
  listingCents: 20,
  labelCents: 510,
  adsCents: 300,
  refundCents: 2000,
  feeCreditCents: 130,
};
const etsyItem = (o) => o.valueCents - o.discountCents;
/** The example's Schedule C lines: 1 gross receipts, 2 returns, 8 advertising, 10 fees, 27a postage. */
export function etsyLines(ex = ETSY_EXAMPLE) {
  const line1 = ex.orders.reduce((a, o) => a + etsyItem(o) + o.shippingCents, 0);
  const line10 =
    ex.orders.reduce((a, o) => a + o.processingCents, 0) +
    ex.transactionCents +
    ex.transactionShippingCents +
    ex.listingCents -
    ex.feeCreditCents;
  const tax = ex.orders.reduce((a, o) => a + o.taxCents, 0);
  const net = line1 - ex.refundCents - ex.adsCents - line10 - ex.labelCents;
  return {
    line1,
    line2: ex.refundCents,
    line8: ex.adsCents,
    line10,
    line27a: ex.labelCents,
    tax,
    net,
  };
}
/** Etsy's published 6.5% transaction fee on an amount, to the cent. */
export function etsyTransactionFeeCents(cents) {
  return Math.round(cents * 0.065);
}

function etsyTaxes() {
  const path = "/etsy-taxes";
  const title = "Etsy taxes for sellers";
  const description =
    "Do you pay taxes on Etsy sales? What is taxable, when Etsy sends a 1099-K, the sales tax Etsy remits, and how Etsy's two downloads become Schedule C lines.";
  const cents = (c) => `$${(c / 100).toFixed(2)}`;
  const money = (c) =>
    `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const L = etsyLines();
  const E = ETSY_EXAMPLE;
  const [vase, two] = E.orders;
  const twoFee = etsyTransactionFeeCents(etsyItem(two) + two.shippingCents);
  const faqs = [
    {
      q: "Do I have to pay taxes on Etsy sales?",
      a: "On the profit from things you make or buy to sell, yes, whether or not Etsy sends you a form. Selling your own used things for less than you paid is not income. A handmade shop deducts its materials as cost of goods sold, a vintage shop what it paid for the pieces.",
    },
    {
      q: "Does Etsy send a 1099-K?",
      a: "For federal reporting, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions. Some states require one at lower amounts, and a platform may send one below the line. Business income is reportable either way.",
    },
    {
      q: "Do I report my deposits or my sales?",
      a: `Your sales. A deposit is money moving from your Etsy payment account to your bank, after fees, labels, ads and refunds have come out. Gross receipts are the item price after any coupon, plus the shipping the buyer paid; the fees, labels and ads are expenses. In the example on this page, ${money(L.net)} was left for the seller from ${money(L.line1)} of sales.`,
    },
    {
      q: "Do I report the sales tax Etsy collected?",
      a: `No. In Etsy's words, “${ETSY_TAX_QUOTE}” (followed by the states' conditions), and “${ETSY_OPT_OUT_QUOTE}” That tax is in the buyer's order total, but it is not your income, and ${SITE_NAME} keeps it out of gross receipts.`,
    },
    {
      q: "Why do I need two Etsy files?",
      a: "The Orders file (Shop Manager, Settings, Options, Download Data) has each order's price, shipping, tax and processing fee, but not Etsy's other fees. The monthly payment account statement has the transaction, listing and ads fees, labels and refunds, but its sale rows are payments, not prices. Seller Books reads the sales from the first and the costs from the second, and skips what both carry so nothing counts twice.",
    },
  ];
  const orderRows = E.orders
    .map(
      (o) =>
        `        <tr><th scope="row">${esc(o.id)}</th><td>${esc(o.what)}</td><td>${cents(etsyItem(o))}</td><td>${cents(o.shippingCents)}</td><td>${cents(o.taxCents)}</td><td>${cents(o.totalCents)}</td><td>${cents(o.processingCents)}</td></tr>`,
    )
    .join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Etsy's deposits are what is left after fees, labels, ads and refunds, and the buyer's total can include sales tax Etsy pays to the state for you. Here is what is taxable, who sends a form, and how a month of Etsy's two downloads becomes Schedule C lines.</p>
  <h2>Is it taxable?</h2>
  <p>A shop that makes or buys things to sell has business (or hobby) income, whatever the forms say. Clearing out your own things for less than you paid is not income (see <a href="${href("/personal-items-or-business")}">personal items or a business</a>). A business reports its gross sales on Schedule C and deducts what made them: Etsy's fees, shipping labels, Etsy Ads, <a href="${href("/cost-of-goods-sold")}">the cost of the goods</a> that sold (materials for handmade, the purchase price for vintage), <a href="${href("/mileage-deduction")}">the miles</a> to the craft store and the post office.</p>
  <h2>When Etsy sends a 1099-K</h2>
  <p>Under the <a href="${IRS_1099K_FAQ_GENERAL}">IRS general FAQs</a>, a platform files a Form 1099-K when its payments to you for the year are over $20,000 and more than 200 transactions; some states are lower, and a form can come below the line. When one comes, <a href="${href("/1099-k")}">box 1a counts gross payments</a>, before fees and refunds, so it will not match your deposits. No form does not mean no income.</p>
  <h2>Sales tax Etsy collects</h2>
  <p>Etsy's <a href="${ETSY_TAX_URL}">US sales tax article</a> says &ldquo;${esc(ETSY_TAX_QUOTE)}&rdquo; followed by each state's conditions, and &ldquo;${esc(ETSY_OPT_OUT_QUOTE)}&rdquo; The Sales Tax column of your Orders file is that tax, and your statement shows it going back out as &ldquo;Sales tax paid by buyer&rdquo;. It is not your income: ${esc(SITE_NAME)} keeps it out of gross receipts and out of the sales tax you collected yourself, at a craft fair for instance (<a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>).</p>
  <h2>Two files, line by line</h2>
  <p>The Orders file has one row per order: the order value, any coupon, shipping, sales tax, the total and the card processing fee. The payment account statement has one row per ledger entry: Sale, Fee, Marketing, Shipping, Refund, Tax and Deposit. Sales come from the first file; Etsy's other fees, labels, ads and refunds from the second. The statement's Sale, Tax and Deposit rows, and its processing fee rows, are skipped, because the Orders file already holds them.</p>
  <div class="worked">
    <p class="muted">One invented month: the two sample files ${esc(SITE_NAME)}'s Etsy importer is tested on. The orders:</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Order</th><th scope="col">What</th><th scope="col">Item after coupon</th><th scope="col">Shipping</th><th scope="col">Sales tax</th><th scope="col">Order total</th><th scope="col">Processing fee</th></tr></thead>
      <tbody>
${orderRows}
      </tbody>
    </table></div>
    <p>From the statement: transaction fees on the vase of ${cents(E.transactionCents)} (its price) and ${cents(E.transactionShippingCents)} (its shipping), a ${cents(E.listingCents)} listing fee, a ${cents(E.labelCents)} USPS label, ${cents(E.adsCents)} of Etsy Ads, and a ${cents(E.refundCents)} partial refund on order ${esc(two.id)} with ${cents(E.feeCreditCents)} of its transaction fee credited back.</p>
    <p>On the Schedule C worksheet: line 1, gross receipts, <strong>${money(L.line1)}</strong> (items after the coupon plus shipping, without the ${cents(L.tax)} of tax); line 2, returns and allowances, <strong>${cents(L.line2)}</strong>; line 8, advertising, <strong>${cents(L.line8)}</strong> (Etsy Ads); line 10, commissions and fees, <strong>${cents(L.line10)}</strong> (processing, transaction and listing fees, less the credit); line 27a, postage, <strong>${cents(L.line27a)}</strong>. What is left is <strong>${money(L.net)}</strong>; the goods' cost comes off after that.</p>
  </div>
  <h2>What Etsy's own rates give</h2>
  <p>Etsy's <a href="${ETSY_FEES_URL}">fees article</a> (read ${esc(ETSY_CHECKED_ON)}) gives the listing fee as &ldquo;${esc(ETSY_LISTING_QUOTE)}&rdquo; and the transaction fee as &ldquo;${esc(ETSY_TRANSACTION_QUOTE)}&rdquo; &ldquo;${esc(ETSY_TRANSACTION_SHIPPING_QUOTE)}&rdquo; The sample's vase follows it: 6.5% of ${cents(etsyItem(vase))} is ${cents(etsyTransactionFeeCents(etsyItem(vase)))}, and of ${cents(vase.shippingCents)} shipping ${cents(etsyTransactionFeeCents(vase.shippingCents))}; the ${cents(E.feeCreditCents)} credit is 6.5% of the ${cents(E.refundCents)} refund. The sample statement is short, though: it has no transaction fee rows for order ${esc(two.id)}, which at 6.5% of ${cents(etsyItem(two) + two.shippingCents)} would be ${cents(twoFee)}, so a real month's line 10 would be that much higher. On payment processing the article says only that it is a set rate plus a percent, and &ldquo;${esc(ETSY_PROCESSING_QUOTE)}&rdquo; The sample's processing fees are invented. ${esc(SITE_NAME)} applies none of these rates and books what your files say was charged.</p>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Download the Orders file and the same month's payment account statement and import both. Each order becomes a sale with its processing fee, the statement's fees, labels and ads are booked by month, refunds keep their order number and deposits are skipped. Link sales to your stock by SKU and their cost moves to cost of goods sold. Sell on eBay, Poshmark or at craft fairs too? They go in the same books (see the <a href="${href("/platforms/etsy")}">Etsy page</a> and the others), and the worksheet adds them up.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "etsy" })}</div>`;
  const text = `# ${title}

Etsy's deposits are what is left after fees, labels, ads and refunds; the buyer's total can include sales tax Etsy remits for you.

## Is it taxable?

Things you make or buy to sell are business or hobby income; personal items sold at a loss are not. A business reports gross sales on Schedule C and deducts Etsy's fees, labels, Etsy Ads, cost of goods (materials or purchase price) and mileage.

## When Etsy sends a 1099-K

Federal threshold: over $20,000 and more than 200 transactions (${IRS_1099K_FAQ_GENERAL}); some states are lower. Box 1a is gross, before fees and refunds.

## Sales tax Etsy collects

"${ETSY_TAX_QUOTE}" ... "${ETSY_OPT_OUT_QUOTE}" (${ETSY_TAX_URL}). Not your income.

## Two files, line by line

Sales from the Orders file; Etsy's other fees, labels, ads and refunds from the monthly payment account statement (its Sale, Tax, Deposit and processing rows skipped). Invented example (the importer's sample files): ${E.orders.map((o) => `order ${o.id}: ${cents(etsyItem(o))} after coupon + ${cents(o.shippingCents)} shipping, ${cents(o.taxCents)} tax, processing ${cents(o.processingCents)}`).join("; ")}; transaction fees ${cents(E.transactionCents)} + ${cents(E.transactionShippingCents)}; listing ${cents(E.listingCents)}; label ${cents(E.labelCents)}; Etsy Ads ${cents(E.adsCents)}; refund ${cents(E.refundCents)} with ${cents(E.feeCreditCents)} fee credit. Schedule C: line 1 ${money(L.line1)}, line 2 ${cents(L.line2)}, line 8 ${cents(L.line8)}, line 10 ${cents(L.line10)}, line 27a ${cents(L.line27a)}; net ${money(L.net)}.

## What Etsy's own rates give

Listing: "${ETSY_LISTING_QUOTE}" Transaction: "${ETSY_TRANSACTION_QUOTE}" "${ETSY_TRANSACTION_SHIPPING_QUOTE}" (${ETSY_FEES_URL}, read ${ETSY_CHECKED_ON}). The sample statement omits order ${two.id}'s transaction fee, ${cents(twoFee)} at 6.5%. Processing: "${ETSY_PROCESSING_QUOTE}"

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Etsy taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// The cost of goods sold page: Schedule C Part III for a reseller, line by line. The IRS wording quoted
// here is from the Instructions for Schedule C (2025) and Publication 334 (2025), read on irs.gov
// 2026-11-26. Every figure in the worked example is invented and labelled so; test/site.test.mjs holds
// its sums.
const IRS_SC_INSTRUCTIONS = "https://www.irs.gov/instructions/i1040sc";
const IRS_PUB_334 = "https://www.irs.gov/publications/p334";
const IRS_PUB_583 = "https://www.irs.gov/publications/p583";
// Publication 583, "Supporting Business Documents", Inventory (read 2026-11-28).
const INVENTORY_DOCS_QUOTE =
  "Your supporting documents should show the amount paid and that the amount was for inventory.";
const INVENTORY_DOCS = [
  "Canceled checks",
  "Cash register tape receipts",
  "Credit card sales slips",
  "Invoices",
];
const IRS_FORM_3115 = "https://www.irs.gov/forms-pubs/about-form-3115";
// Schedule C instructions (2025), Part III, "Exception for small business taxpayers".
const NO_INVENTORY_QUOTE =
  "If you are a small business taxpayer, you can choose not to keep an inventory, but you must still use a method of accounting for inventory that clearly reflects income.";
// Same section: the gross receipts test.
const SMALL_BUSINESS_QUOTE =
  "have average annual gross receipts of $31 million or less for the 3 prior tax years (indexed for inflation)";
// Same section, "Treating inventory as nonincidental material or supplies".
const SUPPLIES_QUOTE = "in the year in which they are first used or consumed in your operations";
// Schedule C instructions (2025), line 33.
const VALUATION_QUOTE =
  "Your inventories can be valued at cost, the lower of cost or market, or any other method approved by the IRS.";
// Publication 334 (2025), chapter 6, line 39, "Freight-in".
const FREIGHT_IN_QUOTE =
  "Freight-in, express-in, and cartage-in on raw materials, supplies you use in production, and merchandise you purchase for sale are all part of cost of goods sold.";
// Publication 334 (2025), chapter 6, line 37.
const LABOR_QUOTE =
  "Small merchandisers (wholesalers, retailers, etc.) usually do not have labor costs that can properly be charged to cost of goods sold.";
// Publication 334 (2025), chapter 6, line 35.
const OPENING_QUOTE = "You must explain any difference in a schedule attached to your return.";

export const COGS_EXAMPLE = {
  opening: 1800,
  purchases: 6400,
  personalUse: 150,
  freightIn: 0,
  closing: 2250,
};

export function cogsLines(ex = COGS_EXAMPLE) {
  const line36 = ex.purchases - ex.personalUse;
  const line40 = ex.opening + line36 + ex.freightIn;
  return {
    line35: ex.opening,
    line36,
    line39: ex.freightIn,
    line40,
    line41: ex.closing,
    line42: line40 - ex.closing,
  };
}

function costOfGoodsSold() {
  const path = "/cost-of-goods-sold";
  const title = "Cost of goods sold for resellers";
  const description =
    "Schedule C Part III for resellers, lines 35 to 42: opening inventory, purchases, closing inventory and cost of goods sold, with a worked example.";
  const ex = COGS_EXAMPLE;
  const l = cogsLines(ex);
  const lines = [
    [
      "35",
      "Inventory at beginning of year",
      "Last year's line 41: the cost of what was on your shelves on January 1. If it differs from last year's closing figure, the IRS asks for an explanation attached to the return.",
    ],
    [
      "36",
      "Purchases less cost of items withdrawn for personal use",
      "What you paid for everything you bought to resell this year (thrift, retail, wholesale, bulk lots), less the cost of anything you took out of stock to keep or give away.",
    ],
    ["37", "Cost of labor", "Usually empty for a reseller. Never what you pay yourself."],
    [
      "38",
      "Materials and supplies",
      "Usually empty for a reseller: it is for materials used in making goods. Mailers and tape are shipping supplies, an expense on their own line.",
    ],
    ["39", "Other costs", "For example freight-in: what you paid to have stock delivered to you."],
    ["40", "Add lines 35 through 39", "Everything you could have sold this year, at cost."],
    [
      "41",
      "Inventory at end of year",
      "The cost of what is still unsold on December 31. It becomes next year's line 35.",
    ],
    [
      "42",
      "Cost of goods sold",
      "Line 40 minus line 41, carried to line 4 on the front of Schedule C.",
    ],
  ];
  const mistakes = [
    [
      "Deducting every purchase in the year you made it",
      "If you keep an inventory, an item's cost reaches line 42 the year it sells. Stock bought in December and sold in March counts in March's year.",
    ],
    [
      "A line 35 that isn't last year's line 41",
      `Publication 334 expects opening inventory to match the year before's closing inventory: “${OPENING_QUOTE}”`,
    ],
    [
      "Forgetting the items you kept",
      "The cost of things you pulled out of stock for yourself or as gifts comes off line 36; they are not a business cost.",
    ],
    [
      "Mixing up freight-in and outbound shipping",
      "Freight-in, what it cost to get stock delivered to you, is part of cost of goods (Publication 334, line 39). Labels to send orders to buyers are usually reported as a selling expense instead; where yours go is a choice you make with your preparer, and the worksheet lets you set it.",
    ],
    [
      "A sale that never took its item out of stock",
      `If a sale isn't matched to the item that sold, that item is still counted on line 41, which overstates closing inventory and understates cost of goods. ${SITE_NAME} names those sales before you use Part III.`,
    ],
  ];
  const faqs = [
    {
      q: "What counts as cost of goods sold for a reseller?",
      a: "What you paid for the items that sold during the year, worked out on Schedule C Part III as opening inventory, plus purchases (less anything you kept for yourself) and costs such as freight-in, minus the inventory still unsold at year end. Platform fees and mileage are expenses on their own lines, not cost of goods.",
    },
    {
      q: "Do I have to keep an inventory?",
      a: `Not always. The Schedule C instructions say: “${NO_INVENTORY_QUOTE}” You qualify as a small business taxpayer if you “${SMALL_BUSINESS_QUOTE}” and are not a tax shelter. Which method suits you, and whether changing method needs Form 3115, is a question for your tax preparer.`,
    },
    {
      q: "How do I split the cost of a bulk lot or a mystery box?",
      a: `${SITE_NAME} spreads a lot's total cost evenly over the items in it, or in proportion to what you expect each to sell for when you choose that split, unless you type a cost for an item yourself; the shares always add back up to what you paid. A storage unit worked both ways is on the storage unit taxes page.`,
    },
    {
      q: "What value do I use for unsold stock at year end?",
      a: `The Schedule C instructions say: “${VALUATION_QUOTE}” ${SITE_NAME} values each item at what you paid for it.`,
    },
  ];
  const lineRows = lines
    .map(
      ([n, label, what]) =>
        `      <tr><td>${esc(n)}</td><th scope="row">${esc(label)}</th><td>${esc(what)}</td></tr>`,
    )
    .join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Cost of goods sold is not what you spent on inventory this year. It is the cost of what sold: what you started the year with, plus what you bought, minus what was still on the shelves at the end. On Schedule C it is Part III, lines 35 to 42.</p>
  <h2>Part III, line by line</h2>
  <p>The line names are the form's own, as reproduced in <a href="${IRS_PUB_334}">IRS Publication 334</a>, chapter 6. What goes in each is how a reseller usually fills it.</p>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Line</th><th scope="col">On the form</th><th scope="col">For a reseller</th></tr></thead>
    <tbody>
${lineRows}
    </tbody>
  </table></div>
  <p>Two lines are usually empty for resellers. On labor, Publication 334 says: &ldquo;${esc(LABOR_QUOTE)}&rdquo; On line 39 it says: &ldquo;${esc(FREIGHT_IN_QUOTE)}&rdquo;</p>
  <div class="worked">
    <p class="muted">An invented example, to show the arithmetic:</p>
    <table>
      <tbody>
        <tr><th scope="row">Line 35, stock on hand January 1, at cost</th><td>${usd(l.line35)}</td></tr>
        <tr><th scope="row">Bought to resell during the year</th><td>${usd(ex.purchases)}</td></tr>
        <tr><th scope="row">Less items kept for yourself, at cost</th><td>&minus;${usd(ex.personalUse)}</td></tr>
        <tr><th scope="row">Line 36</th><td>${usd(l.line36)}</td></tr>
        <tr class="total"><th scope="row">Line 40, lines 35 to 39</th><td>${usd(l.line40)}</td></tr>
        <tr><th scope="row">Line 41, still unsold December 31, at cost</th><td>&minus;${usd(l.line41)}</td></tr>
        <tr class="total"><th scope="row">Line 42, cost of goods sold</th><td>${usd(l.line42)}</td></tr>
      </tbody>
    </table>
    <p class="muted">${usd(ex.purchases)} was spent on stock, but only ${usd(l.line42)} is cost of goods sold this year. The ${usd(l.line41)} still on the shelves is next year's line 35, and becomes cost of goods when it sells.</p>
  </div>
  <h2>Bulk lots, bins and mystery boxes</h2>
  <p>Part III needs a cost for each item that sold and each item still unsold, but a lot is bought for one price. ${esc(SITE_NAME)} spreads a lot's cost evenly over the items in it, or in proportion to each item's expected price when you choose that split, unless you type a cost for an item yourself; the shares always add back up to exactly what you paid. Which split suits a particular lot is your call: <a href="${href("/storage-unit-taxes")}">storage unit and pallet flipping taxes</a> works one unit both ways and shows how the choice moves profit between years. A sealed box of cards is the same rule: <a href="${href("/trading-card-taxes")}">sports card and Pokémon card taxes</a> splits one over its hits and its base cards. So is a season ticket package: <a href="${href("/ticket-resale-taxes")}">ticket resale taxes</a> splits one over its games. So is a thrift store receipt for a cartful of pieces: <a href="${href("/thrift-flipping-taxes")}">thrift flipping taxes</a> splits two hauls and works the year, sourcing miles included, to Schedule C. A last-day box at an estate sale is the even-split case, and an online estate auction adds its buyer&rsquo;s premium and tax to the lot: <a href="${href("/estate-sale-flipping-taxes")}">estate and garage sale flipping taxes</a> works both, and says when a garage sale or an inherited estate is not a business at all. A library sale bag of used books is the even-split case: <a href="${href("/book-flipping-taxes")}">book flipping taxes</a> splits one and follows its books to Amazon's warehouse, the recycling bin and Schedule C. Refinishing adds cost after the purchase: <a href="${href("/furniture-flipping-taxes")}">furniture flipping taxes</a> puts the stain, the pulls and the hauler into each piece&rsquo;s cost and carries an unsold piece&rsquo;s into next year. A store receipt with sales tax and a coupon on it is shared by price: <a href="${href("/retail-arbitrage-taxes")}">retail arbitrage taxes</a> puts each item&rsquo;s part of the tax in its cost, with a return and a kept item worked to Schedule C. A release receipt with a pair to flip and a pair to wear on it is the same split: <a href="${href("/sneaker-reselling-taxes")}">sneaker reselling taxes</a> shares one by retail price, takes the worn pair out of line 36 and works StockX, eBay and a cash sale to Schedule C. The stock report then shows <a href="${href("/reseller-sell-through-rate")}">whether each lot has paid for itself</a>, along with sell-through and days to sell. Keeping purchases in a spreadsheet for now? The free <a href="${href("/reseller-inventory-spreadsheet")}">reseller inventory spreadsheet</a> has a row per purchase, the lot rule and a year summary of these lines, and imports into ${esc(SITE_NAME)} later.</p>
  <h2>Receipts for what you paid</h2>
  <p>Line 36 is only as good as the records behind it. <a href="${IRS_PUB_583}">IRS Publication 583</a> on inventory: &ldquo;${esc(INVENTORY_DOCS_QUOTE)}&rdquo; The documents it names are ${esc(
    INVENTORY_DOCS.map((d) => d.toLowerCase())
      .join(", ")
      .replace(/, ([^,]*)$/, " and $1"),
  )}. A thrift-store or estate-sale receipt is the cash register tape; a pallet or wholesale order is the invoice. Photograph it the day you buy, because thermal paper fades. Already lost one, or bought with cash where none was printed? <a href="${href("/reseller-no-receipts")}">Rebuilding the record without a receipt</a>.</p>
  <p>In ${esc(SITE_NAME)} the receipt goes on the purchase it paid for: a lot's receipt covers every item in the lot, and an item bought on its own carries its own. The Inventory page counts the year's items that have one and lists the costliest without, so you know which receipts to find before you file, and the year-end ZIP has them in a <code>purchase-receipts/</code> folder named by date, vendor and amount.</p>
  <h2>Keeping an inventory, or not</h2>
  <p>The <a href="${IRS_SC_INSTRUCTIONS}">Schedule C instructions</a> start Part III with the general rule, that a business selling merchandise must take inventories into account at the start and end of the year, then an exception: &ldquo;${esc(NO_INVENTORY_QUOTE)}&rdquo; You are a small business taxpayer if you &ldquo;${esc(SMALL_BUSINESS_QUOTE)}&rdquo; and are not a tax shelter.</p>
  <p>Without an inventory, the instructions name two methods the IRS accepts as clearly reflecting income: treating inventory as non-incidental materials and supplies, deducted &ldquo;${esc(SUPPLIES_QUOTE)},&rdquo; or following how your own books treat it. When goods bought to resell count as used or consumed is a point to settle with your preparer. Switching methods is a change of accounting method, made with <a href="${IRS_FORM_3115}">Form 3115</a>. Which method fits you is a question for your tax preparer.</p>
  <p>${esc(SITE_NAME)} keeps an inventory: each item at what you paid, tracked from purchase to the sale, write-off or personal use that takes it out of stock, so line 41 is a list of real items you can hand over. On value, the instructions say: &ldquo;${esc(VALUATION_QUOTE)}&rdquo; ${esc(SITE_NAME)} uses cost. Stock that broke, was donated or was kept for yourself leaves line 41 in different ways: <a href="${href("/unsold-inventory")}">unsold, donated or damaged inventory</a> works one year of each. Checking the shelf against those records before December 31: <a href="${href("/year-end-inventory-count")}">the year-end inventory count</a>.</p>
  <h2>Mistakes that move line 42</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Mistake</th><th scope="col">Why it matters</th></tr></thead>
    <tbody>
${mistakes.map(([a, b]) => `      <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <h2>Part III in ${esc(SITE_NAME)}</h2>
  <p>Import your sales from ${PLATFORMS.map((p) => `<a href="${href(`/platforms/${p.slug}`)}">${esc(p.name)}</a>`).join(", ")}, record what you buy, and each sale is matched to the item that sold. At year end the <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a> fills lines 35, 36, 41 and 42 from those records, with the closing inventory listed item by item. Type in line 41 from last year's return and it becomes line 35, with a warning if your item records disagree. A refunded item that comes back goes back into stock at its cost. It is a worksheet for you or your tax preparer, not a filed return.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "cogs" })}</div>`;
  const text = `# ${title}

Cost of goods sold is the cost of what sold: opening inventory, plus purchases, minus closing inventory. On Schedule C it is Part III, lines 35 to 42 (line names from IRS Publication 334, chapter 6: ${IRS_PUB_334}).

## Part III, line by line

${mdList(lines.map(([n, label, what]) => `Line ${n}, ${label}: ${what}`))}

Publication 334 on labor: "${LABOR_QUOTE}" On line 39: "${FREIGHT_IN_QUOTE}"

An invented example: line 35 ${usd(l.line35)}; purchases ${usd(ex.purchases)} less ${usd(ex.personalUse)} kept for personal use is line 36, ${usd(l.line36)}; line 40 ${usd(l.line40)}; line 41 ${usd(l.line41)}; line 42, cost of goods sold, ${usd(l.line42)}.

## Bulk lots

${SITE_NAME} spreads a lot's cost evenly over its items, or by each item's expected price when that split is chosen, unless an item has a typed-in cost; the shares add back up to the lot total. A storage unit worked both ways: /storage-unit-taxes.

## Receipts for what you paid

IRS Publication 583 (${IRS_PUB_583}) on inventory: "${INVENTORY_DOCS_QUOTE}" It names ${INVENTORY_DOCS.join(", ").toLowerCase()}. In ${SITE_NAME} a lot's receipt covers every item in it; an item bought alone carries its own. The Inventory page counts the year's items with and without one, and the year-end ZIP holds them in purchase-receipts/.

## Keeping an inventory, or not

Schedule C instructions (${IRS_SC_INSTRUCTIONS}): "${NO_INVENTORY_QUOTE}" A small business taxpayer has "${SMALL_BUSINESS_QUOTE}" and is not a tax shelter. The two accepted methods without an inventory: non-incidental materials and supplies, deducted "${SUPPLIES_QUOTE}", or your books' own treatment. A change of method uses Form 3115. Valuation: "${VALUATION_QUOTE}" ${SITE_NAME} keeps an inventory at cost.

## Mistakes that move line 42

${mdList(mistakes.map(([a, b]) => `${a}: ${b}`))}

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Cost of goods sold", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

function pricing() {
  const path = "/pricing";
  const title = "Pricing";
  const { open, paidOn } = launch();
  const description = !open
    ? "Proposed Seller Books plans, priced by how many orders you ship and how many platforms you sell on, from $15 a month. Nothing is charged during early access."
    : "Seller Books is free on one platform and up to 25 orders a month. Paid plans from $15 a month are sized by orders and platforms.";
  const paidNote = !open
    ? ""
    : paidOn
      ? ""
      : `<p class="note">Paid plans are not on sale yet: the app does not take payment details, and nothing is charged. Until they are, everyone is on the Free plan.</p>`;
  const freeCard = open
    ? `<div class="card tier">
  <h2>Free</h2>
  <p class="muted">See your own profit before you pay anything</p>
  <p class="price"><span class="amount">$0</span></p>
  <p class="muted">No card · one platform</p>
  ${list(FREE_INCLUDES)}
  <p><a class="button" href="${esc(signupUrl("/pricing/free"))}">Start free</a></p>
</div>`
    : "";
  const cards = TIERS.map(
    (t) => `<div class="card tier${t.featured ? " featured" : ""}">
  <h2>${esc(t.name)}</h2>
  <p class="muted">${esc(t.for)}</p>
  <p class="price"><span class="amount">${usd(t.monthly)}</span> a month</p>
  <p class="muted">or ${usd(t.annual)} a year · ${esc(t.platforms)}${open && !paidOn ? " · not on sale yet" : ""}</p>
  ${list(t.includes)}
</div>`,
  ).join("\n");
  const top = TIERS[TIERS.length - 1];
  const heading = open ? "Pricing" : "Proposed pricing";
  const lead = !open
    ? "Priced by what you sell, not by feature checklists: how many orders you ship each month across all platforms, and how many platforms you sell on. These are proposed prices for launch; during early access nothing is charged and we don't ask for payment details."
    : "Priced by what you sell, not by feature checklists: how many orders you ship each month across all platforms, and how many platforms you sell on. Start on the Free plan; every report is on it.";
  const body = `<section class="wrap">
  <h1>${heading}</h1>
  <p class="lead">${esc(lead)}</p>
  ${paidNote}
  <div class="grid tiers">
${freeCard}
${cards}
  </div>
  <p>Shipping more than ${top.orders.toLocaleString("en-US")} orders a month? <a href="mailto:hello@marisstella.app">Email us</a> and we'll talk about it.</p>
  <h2>How the limits work</h2>
  <ul>
    <li>An order is one sale on one platform, whatever the number of items in it.</li>
    <li>${open ? "On a paid plan, going over its orders in a busy month never locks anything; if it keeps happening the billing page suggests the next plan, and you choose. The Free plan's 25 orders a month is a hard limit: an import that would pass it is refused, with the reason." : "If you go over your plan's orders in a busy month, nothing stops working. If it keeps happening we'll suggest the next plan; you choose."}</li>
    <li>Annual plans cost ten times the monthly price.</li>
    <li>Cancel any time, and a full refund is available within 30 days of your first paid payment: see the <a href="${href("/refunds")}">refund policy</a> and the <a href="${href("/terms")}">terms of service</a>.</li>
    <li>${open ? "Prices may change before paid plans go on sale; anyone on the Free plan sees the price before being asked to pay." : "Early-access members will see the final price before they're asked to pay anything."}</li>
  </ul>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "pricing" })}</div>`;
  const text = `# ${heading}

${lead}${open && !paidOn ? " Paid plans are not on sale yet; nothing is charged." : ""}
${open ? `\n## Free: $0\n\n${mdList(FREE_INCLUDES)}\n` : ""}
${TIERS.map((t) => `## ${t.name}: ${usd(t.monthly)} a month (${usd(t.annual)} a year)\n\n${t.for}. ${t.platforms}.\n\n${mdList(t.includes)}`).join("\n\n")}

More than ${top.orders.toLocaleString("en-US")} orders a month: email hello@marisstella.app. Cancel any time; a full refund within 30 days of the first paid payment (refund policy: ${canonicalUrl("/refunds")}).`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [webPage(path, title, description), breadcrumbs([{ name: "Pricing", path }])],
    text,
  };
}

function faq() {
  const path = "/faq";
  const title = "Questions";
  const description =
    "Answers about Seller Books: availability, platforms, fees, Form 1099-K, pricing and data.";
  const FAQ = faqItems();
  const items = FAQ.map(
    (f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>Questions</h1>
  <div class="faq">
${items}
  </div>
</section>`;
  const jsonLd = [
    webPage(path, title, description),
    breadcrumbs([{ name: "Questions", path }]),
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];
  const text = `# Questions\n\n${FAQ.map((f) => `## ${f.q}\n\n${f.a}`).join("\n\n")}`;
  return { path, title, description, body, jsonLd, text };
}

function earlyAccess() {
  const path = "/early-access";
  if (launch().open) {
    // Kept so old links and the confirmation emails' back links still land somewhere useful.
    const title = "Seller Books is open";
    return {
      path,
      title,
      description:
        "Early access is over: Seller Books is open, free on one platform. Create an account.",
      noindex: true,
      body: `<section class="wrap narrow">
  <h1>Early access is over: ${esc(SITE_NAME)} is open</h1>
  <p class="lead">You no longer need an invite. Create an account and import one platform's report; the Free plan covers one platform and up to 25 orders a month, with no card.</p>
  <p><a class="button" href="${esc(signupUrl(path))}">Start free</a> <a class="button ghost" href="${href("/pricing")}">See the plans</a></p>
  <p class="muted">If you joined the early-access list, you can still leave it from the unsubscribe link in any email we sent.</p>
</section>`,
    };
  }
  const title = "Join early access";
  const description =
    "Join the Seller Books early-access list. We'll email you an invite when it's ready. No payment details asked.";
  const body = `<section class="wrap narrow">
  <h1>Join early access</h1>
  <p class="lead">${esc(SITE_NAME)} is being built now. Join the list and we'll email you an invite when there's a place for you. Telling us where you sell and how much helps us decide what to build first and check the proposed prices.</p>
  ${earlyAccessForm(path, { heading: "Your details", idPrefix: "page" })}
</section>`;
  const text = `# Join early access\n\nJoin the list at ${canonicalUrl(path)}. We'll email an invite when it's ready. No payment details asked.`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [webPage(path, title, description), breadcrumbs([{ name: "Early access", path }])],
    text,
  };
}

function thanks() {
  const path = "/early-access/thanks";
  const title = "Check your email";
  return {
    path,
    title,
    description: "Confirm your early-access signup from the email we sent.",
    noindex: true,
    body: `<section class="wrap narrow">
  <h1>Check your email</h1>
  <p class="lead">${esc(EARLY_ACCESS_SUBSCRIBE_MESSAGE)}</p>
  <p><a href="${href("/")}">Back to ${esc(SITE_NAME)}</a></p>
</section>`,
  };
}

// The app's own Terms, Refund Policy and Acceptable Use Policy as plain HTML (src/legal.mjs), for
// customers and a payment provider's website review, which reads them beside /pricing.
const LEGAL_DESCRIPTIONS = {
  terms: `The terms you accept to use ${SITE_NAME}: you check your books, the worksheet is not a tax return, plans and billing, your data, liability and the law.`,
  refunds: `${SITE_NAME}'s refund policy: a free plan to try first, a full refund within 30 days of your first paid payment, and cancel any time.`,
  "acceptable-use": `What ${SITE_NAME} may not be used for: books for accounts that are not yours, false records, getting round plan limits, probing the service or reselling access.`,
};

function legalPage(key) {
  const doc = legalDoc(key);
  const path = LEGAL_PATHS[key];
  const title = doc.title;
  const description = LEGAL_DESCRIPTIONS[key];
  const appUrl = launch().appUrl;
  const others = Object.keys(LEGAL_PATHS).filter((k) => k !== key);
  const lead = `Version ${doc.version} · ${doc.operator}. This is the same text the ${
    appUrl ? `<a href="${esc(`${appUrl}/legal/${key}`)}">app</a>` : "app"
  } asks every account to accept.`;
  const body = `<section class="wrap narrow legal">
  <h1>${esc(title)}</h1>
  <p class="lead">${lead}</p>
${legalBodyHtml(doc)}
  <h2>Related</h2>
  <ul>
    ${others.map((k) => `<li><a href="${href(LEGAL_PATHS[k])}">${esc(legalDoc(k).title)}</a></li>`).join("\n    ")}
    <li>${appUrl ? `<a href="${esc(appPrivacyUrl())}">Privacy Policy</a> (your account and books) and this website's ` : "This website's "}<a href="${href("/privacy")}">privacy notice</a></li>
    <li><a href="${href("/pricing")}">Pricing</a></li>
  </ul>
</section>`;
  const text = `# ${title}\n\nVersion ${doc.version} · ${doc.operator}. The same text the app asks every account to accept.\n\n${legalBodyMarkdown(doc)}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [webPage(path, title, description), breadcrumbs([{ name: title, path }])],
    text,
  };
}

function privacy() {
  const path = "/privacy";
  const title = "Privacy";
  const description =
    "What the Seller Books early-access list stores, why, how long, and how to leave it.";
  const body = `<section class="wrap narrow">
  <h1>Privacy</h1>
  <p class="lead">${
    launch().open
      ? `This page covers the early-access list, the only thing this site collected. Your books in the app are covered by <a href="${esc(appPrivacyUrl())}">the app's own privacy notice</a>.`
      : "This page covers the early-access list, which is the only thing this site collects. The product will have its own privacy policy before anyone puts their books in it."
  }</p>
  <h2>What we store</h2>
  <ul>
    <li>Your email address.</li>
    <li>The platforms and monthly order range you chose, if you chose any.</li>
    <li>The page you signed up on, the version of the consent wording you saw, and when you signed up and confirmed.</li>
    <li>A salted hash of your IP address as a record of consent. We don't store the address itself.</li>
  </ul>
  <h2>What we use it for</h2>
  <p>To email you about early access to ${esc(SITE_NAME)}, and to count (not profile) which platforms and order volumes people want, so we can decide what to build and how to price it. We don't sell or share the list. No advertising scripts run on this site.</p>
  <h2>Visit counts</h2>
  <p>Like the rest of marisstella.app, these pages load Cloudflare Web Analytics, which counts page views, the page you came from and how fast pages load. It sets no cookies and keeps no identifier for you, so the counts are aggregate. Blocking scripts from <code>static.cloudflareinsights.com</code> stops it and the pages still work. The site's <a href="../privacy/">privacy policy</a> has the details.</p>
  <h2>Who can see it</h2>
  <p>Only the people who run ${esc(SITE_NAME)} can see the list: your email address, the page you signed up on, whether you confirmed, and the date. Each time they view it, that view is logged.</p>
  <h2>How long</h2>
  <p>Signups that aren't confirmed are deleted after 30 days, or once the last confirmation link has expired if that is later (a link works for 7 days). If you unsubscribe, we keep your address only so we never email it again, and delete the rest.</p>
  <h2>Leaving</h2>
  <p>Every email has an unsubscribe link. To have your address deleted entirely, email <a href="mailto:hello@marisstella.app">hello@marisstella.app</a>.</p>
</section>`;
  const text = `# Privacy (early-access list)\n\nStores: email, optional platforms and order range, signup page, consent wording version, timestamps, salted hash of IP. Used only for early-access emails and aggregate counts. Visits are counted by cookieless Cloudflare Web Analytics, as on all of marisstella.app. Only the people who run the site can see the list (email, signup page, confirmed or not, date); each view is logged. Unconfirmed signups deleted after 30 days, or when the last 7-day confirmation link expires if later. Unsubscribe link in every email; deletion on request at hello@marisstella.app.`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [webPage(path, title, description), breadcrumbs([{ name: "Privacy", path }])],
    text,
  };
}

// IRS business standard mileage rates, copied from apps/seller-books src/shared/reference/mileage-rates.ts
// (read from the IRS table on 2026-11-26). test/site.test.mjs checks the two agree, so the page and the
// worksheet never price a mile differently.
export const MILEAGE_RATES = [
  { from: "2023-01-01", to: "2023-12-31", cents: 65.5, source: "IR-2022-234" },
  { from: "2024-01-01", to: "2024-12-31", cents: 67, source: "IR-2023-239" },
  { from: "2025-01-01", to: "2025-12-31", cents: 70, source: "IR-2024-312" },
  { from: "2026-01-01", to: "2026-06-30", cents: 72.5, source: "IR-2025-128" },
  { from: "2026-07-01", to: "2026-12-31", cents: 76, source: "IR-2026-29" },
];
const MILEAGE_RATES_CHECKED_ON = "2026-11-26";
const IRS_PUB_463 = "https://www.irs.gov/publications/p463";

/** An invented 2026: business miles before and after the July 1 change. */
export const MILEAGE_EXAMPLE = { firstHalfMiles: 1200, secondHalfMiles: 1500 };

/** Line 9 for the example at each trip's rate, and at one rate for the whole year, in cents. */
export function mileageLines(ex = MILEAGE_EXAMPLE) {
  const [h1, h2] = MILEAGE_RATES.filter((r) => r.from.startsWith("2026"));
  const miles = ex.firstHalfMiles + ex.secondHalfMiles;
  const firstHalf = Math.round(ex.firstHalfMiles * h1.cents);
  const secondHalf = Math.round(ex.secondHalfMiles * h2.cents);
  return {
    miles,
    firstHalfRate: h1.cents,
    secondHalfRate: h2.cents,
    firstHalf,
    secondHalf,
    byTripDate: firstHalf + secondHalf,
    allAtJanuaryRate: Math.round(miles * h1.cents),
    allAtJulyRate: Math.round(miles * h2.cents),
  };
}

const dollars = (cents) =>
  `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const rateDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

function mileageDeduction() {
  const path = "/mileage-deduction";
  const title = "Mileage deduction for resellers";
  const description =
    "Sourcing trips and post office runs on Schedule C line 9: the IRS mileage rates, why 2026 has two (72.5¢, then 76¢ from July 1), and the log to keep.";
  const m = mileageLines();
  const rows = MILEAGE_RATES.slice()
    .reverse()
    .map(
      (r) =>
        `      <tr><th scope="row">${esc(rateDate(r.from))} to ${esc(rateDate(r.to))}</th><td>${r.cents}¢</td><td>${esc(r.source)}</td></tr>`,
    )
    .join("\n");
  const trips = [
    "Thrift stores, garage sales, estate sales, auctions and liquidation stores you drive to for stock",
    "The post office or a carrier drop-off with orders",
    "Buying shipping supplies",
    "Meeting a buyer for a local pickup, or setting up at a market or flea market",
  ];
  const mistakes = [
    [
      "Pricing all of 2026 at one rate",
      `The rate rose on July 1, 2026. In the example below one rate for the year is off by ${dollars(m.byTripDate - m.allAtJanuaryRate)} one way or ${dollars(m.allAtJulyRate - m.byTripDate)} the other; with more miles the gap grows.`,
    ],
    [
      "Rebuilding the log from memory in April",
      "The deduction rests on the record behind it: each trip's date, where you went, why, and the miles. A log kept as you go (or a tracker app's export) is easier to stand behind than a total estimated later.",
    ],
    [
      "Counting personal stops",
      "A trip that is partly personal is not all business miles. Log the business part, and leave personal drives out.",
    ],
    [
      "Deducting gas on top of the standard rate",
      "The standard rate stands in for the car's running costs, gas included. Choosing between it and your actual car expenses, and when you can switch, follows the IRS rules in Publication 463.",
    ],
    [
      "Putting mileage in cost of goods",
      "Mileage is an expense on its own line (line 9, car and truck expenses), not part of what an item cost you on Part III.",
    ],
  ];
  const faqs = [
    {
      q: "What is the 2026 IRS mileage rate for business?",
      a: `Two rates: ${m.firstHalfRate} cents a mile for business miles driven January 1 to June 30, 2026, and ${m.secondHalfRate} cents from July 1 to December 31, 2026, per the IRS standard mileage rates table (read ${MILEAGE_RATES_CHECKED_ON}). Each trip takes the rate in force on the day it was driven.`,
    },
    {
      q: "Can a reseller deduct mileage to thrift stores?",
      a: "Driving to buy stock for your reselling business can be business mileage, as can trips to ship orders or buy supplies. Whether a particular drive counts, for example the first trip of the day from home, depends on the IRS rules for local transportation in Publication 463; your tax preparer can say how they apply to you.",
    },
    {
      q: "Standard mileage rate or actual car expenses?",
      a: `Either, under the IRS rules for choosing between them (Publication 463). ${SITE_NAME} prices line 9 at the standard rate, or at a rate you type in; if you deduct actual expenses, the trip log is still your record of business use.`,
    },
    {
      q: "What goes in Schedule C Part IV?",
      a: "The car behind line 9: the date it went into business use (line 43), its business, commuting and other miles for the year (44a to 44c), whether it was available for personal use off duty and whether there is another car for personal use (45, 46), and whether you have written evidence for the deduction (47a, 47b). The other miles are the year's total, from the odometer, less business and commuting miles.",
    },
    {
      q: "Can I import trips from a mileage tracker app?",
      a: `Yes. Export your drives as CSV and ${SITE_NAME} reads the business trips, asks for a purpose where one is missing, and leaves personal drives out with the reason. Reading the same file again adds nothing twice.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Resellers drive a lot: to thrift stores and estate sales for stock, to the post office with orders. Those business miles go on Schedule C line 9, car and truck expenses, and at the IRS standard rate they add up. In 2026 the rate changed halfway through the year, so every trip needs its date.</p>
  <h2>The IRS business mileage rates</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Miles driven</th><th scope="col">Business rate</th><th scope="col">IRS release</th></tr></thead>
    <tbody>
${rows}
    </tbody>
  </table></div>
  <p class="muted">From the table on <a href="${IRS_MILEAGE}">the IRS standard mileage rates page</a>, read ${esc(MILEAGE_RATES_CHECKED_ON)}. The IRS usually announces the next year's rate late in the year; check the page before you file.</p>
  <h2>Two rates in one year</h2>
  <p>A mile is priced at the rate in force on the day you drove it. For 2026 that means splitting the year at July 1, the way the IRS did in 2022. A single annual rate under- or overstates line 9.</p>
  <div class="worked">
    <p class="muted">An invented example, to show the arithmetic:</p>
    <table>
      <tbody>
        <tr><th scope="row">${num(MILEAGE_EXAMPLE.firstHalfMiles)} business miles, January to June, at ${m.firstHalfRate}¢</th><td>${dollars(m.firstHalf)}</td></tr>
        <tr><th scope="row">${num(MILEAGE_EXAMPLE.secondHalfMiles)} business miles, July to December, at ${m.secondHalfRate}¢</th><td>${dollars(m.secondHalf)}</td></tr>
        <tr class="total"><th scope="row">Line 9 at each trip's rate</th><td>${dollars(m.byTripDate)}</td></tr>
        <tr><th scope="row">All ${num(m.miles)} miles at ${m.firstHalfRate}¢</th><td>${dollars(m.allAtJanuaryRate)}</td></tr>
        <tr><th scope="row">All ${num(m.miles)} miles at ${m.secondHalfRate}¢</th><td>${dollars(m.allAtJulyRate)}</td></tr>
      </tbody>
    </table>
  </div>
  <h2>Trips a reseller logs</h2>
  ${list(trips)}
  <p>For each one, the log needs the date, where you went, the business reason and the miles (a round trip counts both ways). Parking and tolls for a business trip are a separate cost from the mileage rate; see <a href="${IRS_PUB_463}">IRS Publication 463</a> for how car expenses are deducted and what records it expects.</p>
  <h2>Mistakes that move line 9</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Mistake</th><th scope="col">Why it matters</th></tr></thead>
    <tbody>
${mistakes.map(([a, b]) => `      <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <h2>Part IV: the questions about your car</h2>
  <p>Claiming car expenses on line 9 brings Part IV of Schedule C with it (unless the car goes on Form 4562 instead). Besides the business miles (line 44a), it asks:</p>
  ${list([
    "Line 43: the date the car was placed in service for business",
    "Line 44b and 44c: your commuting miles and your other miles for the year, so the year's total miles on the car are needed too",
    "Lines 45 and 46: whether the car was available for personal use off duty, and whether you or your spouse have another car for personal use",
    "Lines 47a and 47b: whether you have evidence for the deduction, and whether it is written",
  ])}
  <p>The total is the one people miss: it comes from the odometer, so note the reading on January 1 and again on December 31. A trip log covers the business miles; it does not tell you the rest.</p>
  <h2>Mileage in ${esc(SITE_NAME)}</h2>
  <p>Type trips in as you go, or import a mileage tracker app's CSV export: business drives come in, personal ones are left out with the reason, and a trip without a purpose waits for one. The <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a> prices each trip at the IRS rate for its date, so 2026's two rates are handled without a spreadsheet, and says which rate covered how many miles. If you'd rather use one rate, type it in and every trip uses it. At year end the mileage log downloads as a CSV, one row per trip with its date, purpose, miles, rate and amount, totalling exactly to line 9. A date the IRS table has no rate for yet is left out of line 9 and named, never guessed. Save the car's details for the year (the date it went into business use, the odometer at each end of the year or the total, commuting miles, the yes-or-no questions) and the worksheet fills every Part IV line, works out line 44c, and says what is still blank or does not add up: more business miles than the car drove, or a trip logged before the car went into business use.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "mileage" })}</div>`;
  const text = `# ${title}

Business miles go on Schedule C line 9, car and truck expenses. Each mile is priced at the IRS standard rate in force on the day it was driven.

## IRS business mileage rates

${mdList(
  MILEAGE_RATES.slice()
    .reverse()
    .map((r) => `${r.from} to ${r.to}: ${r.cents} cents a mile (${r.source})`),
)}

Source: ${IRS_MILEAGE}, read ${MILEAGE_RATES_CHECKED_ON}.

## Two rates in 2026

An invented example: ${MILEAGE_EXAMPLE.firstHalfMiles} miles January to June at ${m.firstHalfRate} cents is ${dollars(m.firstHalf)}; ${MILEAGE_EXAMPLE.secondHalfMiles} miles July to December at ${m.secondHalfRate} cents is ${dollars(m.secondHalf)}; line 9 is ${dollars(m.byTripDate)}. All ${m.miles} miles at ${m.firstHalfRate} cents would be ${dollars(m.allAtJanuaryRate)}; at ${m.secondHalfRate} cents, ${dollars(m.allAtJulyRate)}.

## Trips a reseller logs

${mdList(trips)}

Each needs its date, destination, business reason and miles. Car expense rules and records: IRS Publication 463, ${IRS_PUB_463}.

## Mistakes that move line 9

${mdList(mistakes.map(([a, b]) => `${a}: ${b}`))}

## Schedule C Part IV

Line 43 (date placed in service for business), 44a business miles, 44b commuting miles, 44c other miles (the year's total from the odometer, less 44a and 44b), 45 (available for personal use off duty), 46 (another vehicle for personal use), 47a and 47b (evidence, and whether written). Note the odometer on January 1 and December 31.

## Mileage in ${SITE_NAME}

Trips typed in or imported from a mileage tracker's CSV (business drives only, a purpose required). The worksheet prices each trip at the IRS rate for its date, or at one rate you type in; the year-end mileage log CSV totals to line 9. With the car's details saved for the year, the worksheet fills every Part IV line, works out 44c, and flags blank lines, business miles above the year's total and trips logged before the car went into business use.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Mileage deduction", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// Quarterly estimated tax. The due dates and the invented example's figures are the app's own: copied from
// apps/seller-books src/shared/estimated-tax.ts (estimatedDueDates, estimate), and test/site.test.mjs runs
// that engine on ESTIMATE_EXAMPLE and checks it gives these numbers, so the page and the app's quarterly
// estimates page never disagree.
export const ESTIMATE_DUE_DATES_2026 = ["2026-04-15", "2026-06-15", "2026-09-15", "2027-01-15"];
const ESTIMATE_PERIODS = [
  "January 1 to March 31",
  "April 1 to May 31",
  "June 1 to August 31",
  "September 1 to December 31",
];
/** Schedule AI's cumulative periods (Form 2210), each ending where a payment period above ends. */
const ESTIMATE_AI_PERIODS = [
  "Jan 1 to Mar 31",
  "Jan 1 to May 31",
  "Jan 1 to Aug 31",
  "Jan 1 to Dec 31",
];
/** An invented 2026 reseller: single, no wages, most of the year's profit in the fourth quarter. Cents. */
export const ESTIMATE_EXAMPLE = {
  year: 2026,
  filing: "single",
  profitToDate: [300000, 600000, 1000000, 3000000],
  priorYearTax: 350000,
};
/** What the app's engine gives for ESTIMATE_EXAMPLE, in cents (checked by the test). */
export const ESTIMATE_RESULT = {
  seTax: 423887,
  incomeTax: 94245,
  total: 518132,
  current90: 466319,
  prior: 350000,
  required: 350000,
  regular: [87500, 87500, 87500, 87500],
  annualized: [38150, 53409, 51503, 206938],
};
const IRS_1040ES = "https://www.irs.gov/forms-pubs/about-form-1040-es";
const IRS_2210 = "https://www.irs.gov/forms-pubs/about-form-2210";
const IRS_SCHEDULE_SE = "https://www.irs.gov/forms-pubs/about-schedule-se-form-1040";
const IRS_PUB_505 = "https://www.irs.gov/publications/p505";
const SS_WAGE_BASE_2026 = 184500;
const dueDate = (iso) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

// Line 30 (simplified method) and the equipment split, copied from apps/seller-books
// src/worker/services/books/schedule-c.ts. test/site.test.mjs reads that file and checks these agree, so the
// page never states a rate or limit the worksheet does not use.
export const HOME_OFFICE_RATE_CENTS = 500;
export const HOME_OFFICE_MAX_SQFT = 300;
export const DE_MINIMIS_LIMIT_CENTS = 250_000;
export const DE_MINIMIS_ELECTION_TITLE = "Section 1.263(a)-1(f) de minimis safe harbor election";
// Read through search-engine excerpts of the official pages on 2026-11-27 (irs.gov is not reachable from
// the build environment): the IRS simplified-option page and its FAQ (rate, 300 square feet, the average
// over 12 months, no carryover past the gross income limit), Publication 587 (the inventory storage
// exception), and the IRS "Tangible property final regulations" page and Notice 2015-82 (the $2,500 limit
// without an applicable financial statement, the annual election statement on the timely filed original return).
const HOME_OFFICE_CHECKED_ON = "2026-11-27";
const IRS_SIMPLIFIED_HOME_OFFICE =
  "https://www.irs.gov/businesses/small-businesses-self-employed/simplified-option-for-home-office-deduction";
const IRS_SIMPLIFIED_FAQ =
  "https://www.irs.gov/businesses/small-businesses-self-employed/faqs-simplified-method-for-home-office-deduction";
const IRS_PUB_587 = "https://www.irs.gov/publications/p587";
const IRS_TANGIBLE_PROPERTY =
  "https://www.irs.gov/businesses/small-businesses-self-employed/tangible-property-final-regulations";
const IRS_FORM_4562 = "https://www.irs.gov/forms-pubs/about-form-4562";
// Form 8829 (2026, "Created 4/15/26") and its Instructions (2025), read from irs.gov's PDFs on 2026-11-30.
const IRS_FORM_8829 = "https://www.irs.gov/forms-pubs/about-form-8829";
const FORM_8829_CHECKED_ON = "2026-11-30";

/**
 * An invented home for the regular method (Form 8829): a 200 sq ft stock room in a 2,000 sq ft owned home,
 * all year, standard deduction. test/home-office-8829.test.mjs runs these figures through the app's own
 * form8829 (apps/seller-books src/worker/services/books/form-8829.ts) and checks every result below.
 */
export const FORM_8829_EXAMPLE = {
  officeSqft: 200,
  homeSqft: 2000,
  mortgageInterestCents: 1_200_000,
  realEstateTaxesCents: 400_000,
  insuranceCents: 120_000,
  utilitiesCents: 360_000,
  repairsCents: 80_000,
  basisCents: 30_000_000,
  landCents: 6_000_000,
  firstUsed: "2022-03",
  year: 2026,
  profitCents: 2_000_000,
  thinProfitCents: 100_000,
  // Results
  operatingCents: 216_000,
  depreciationCents: 61_536,
  line30Cents: 277_536,
  simplifiedCents: 100_000,
  thinLine30Cents: 100_000,
  thinCarryCents: 177_536,
};

/** An invented reseller: a spare room of stock from April, and the same year with a thin profit. */
export const HOME_OFFICE_EXAMPLE = { sqft: 150, months: 9, thinProfitCents: 40_000 };

/**
 * Line 30 the way the worksheet works it out (homeOfficeLine30 in the app): the business area, at most 300
 * square feet, times the months counted, over 12, at $5 a square foot; then never more than line 29.
 */
export function homeOfficeLines(ex = HOME_OFFICE_EXAMPLE) {
  const allowed = Math.min(ex.sqft, HOME_OFFICE_MAX_SQFT);
  const full = Math.round((allowed * ex.months * HOME_OFFICE_RATE_CENTS) / 12);
  const limited = Math.min(full, Math.max(0, ex.thinProfitCents));
  return {
    averageSqft: (allowed * ex.months) / 12,
    full,
    limited,
    lost: full - limited,
    yearCap: HOME_OFFICE_MAX_SQFT * HOME_OFFICE_RATE_CENTS,
  };
}

/** Invented equipment purchases and where the worksheet puts each. */
export const EQUIPMENT_EXAMPLE = [
  { what: "Camera for listing photos", cents: 89_900 },
  { what: "Thermal label printer", cents: 18_999 },
  { what: "Laptop", cents: 279_900 },
];

export function equipmentLine(cents) {
  return cents > DE_MINIMIS_LIMIT_CENTS ? "Form 4562, then line 13" : "Line 27a, its own row";
}

function homeOfficeAndEquipment() {
  const path = "/home-office-and-equipment";
  const title = "Home office and equipment deductions for resellers";
  const description =
    "Stock stored at home on Schedule C line 30 ($5 a square foot, up to 300), and a camera, label printer or shelving under the de minimis safe harbor.";
  const h = homeOfficeLines();
  const limit = usd(DE_MINIMIS_LIMIT_CENTS / 100);
  const storage = [
    "You sell products at wholesale or retail as your trade or business.",
    "You keep the inventory or product samples in your home for use in that business.",
    "Your home is the only fixed location of the business.",
    "You use the storage space on a regular basis.",
    "The space is a separately identifiable space suitable for storage.",
  ];
  const mistakes = [
    [
      "Counting the whole year for a room set up in spring",
      "The simplified method averages the space over all 12 months. A room used from April counts nine of the twelve, not all of them.",
    ],
    [
      "Claiming more than 300 square feet",
      `Only 300 square feet count in any month, so the simplified method tops out at ${dollars(h.yearCap)} for a full year however big the garage is.`,
    ],
    [
      "Expecting a loss year to carry the deduction forward",
      "Line 30 cannot be more than the business's profit before it (line 29). Under the simplified method the part that does not fit is lost, not carried to next year; the regular method on Form 8829 can carry it.",
    ],
    [
      "Deducting a laptop as supplies",
      `Equipment you keep and use is not a supply. At ${limit} or less an item it can be deducted at once under the de minimis safe harbor, with an election statement; over that it goes through Form 4562.`,
    ],
    [
      "Forgetting the election statement",
      `The de minimis safe harbor is elected each year with a statement titled "${DE_MINIMIS_ELECTION_TITLE}" attached to the timely filed original return. Without it, the safe harbor does not apply.`,
    ],
    [
      "Putting stock bought to resell on the equipment line",
      "Items you buy to sell are inventory and go through cost of goods sold, never the de minimis safe harbor.",
    ],
  ];
  const faqs = [
    {
      q: "Can a reseller take the home office deduction for storing inventory?",
      a: "Often, yes. Publication 587 lets a seller deduct a storage space without using it only for the business, when it is used regularly, is a separately identifiable space suitable for storage, and home is the business's only fixed location. Whether your space qualifies is for you or your tax preparer to decide.",
    },
    {
      q: "How much is the simplified home office deduction?",
      a: `$5 a square foot of the space used for the business, up to 300 square feet, so at most ${dollars(h.yearCap)} for a full year. A space used for part of the year is averaged over 12 months, and the deduction is never more than the business's profit before it.`,
    },
    {
      q: "Can I deduct a camera or label printer I bought for my reselling business?",
      a: `Equipment you keep and use in the business is deductible, but not always all at once. At ${limit} or less an item (or invoice), a seller without an applicable (for example, audited) financial statement can deduct it in the year bought under the de minimis safe harbor, by attaching the election statement to the return. More expensive equipment is depreciated or expensed by election on Form 4562.`,
    },
    {
      q: `Does ${SITE_NAME} do the regular method or Form 4562?`,
      a: `Both. For each piece of equipment over ${limit}, ${SITE_NAME} works out line 13: bonus depreciation by default (100% for equipment bought after January 19, 2025), or section 179 or no bonus if you choose, over 5 or 7 years by the IRS MACRS tables, at the business-use share you enter, carried into the later years. Section 179 is held to the shop's profit. Line 30 is by the simplified method or by Form 8829, your choice each year: Form 8829 takes the business share of the home's costs and its depreciation, holds them to line 29 and carries the rest to next year, and the worksheet shows the simplified figure beside it. Both are worksheets for you or your preparer to check, not filings.`,
    },
  ];
  const equipmentRows = EQUIPMENT_EXAMPLE.map(
    (e) =>
      `        <tr><th scope="row">${esc(e.what)}, ${dollars(e.cents)}</th><td>${esc(equipmentLine(e.cents))}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Most resellers run the business from home: a spare room of bins, a closet of stock, shelving in the garage, a camera and a label printer on the desk. Two parts of Schedule C are about exactly that. Line 30 is the business use of your home, and the equipment you buy to keep has its own rules for when it can be deducted.</p>
  <h2>Line 30: storing stock at home</h2>
  <p>Normally a home office has to be used only for the business. Storage of inventory is an exception in <a href="${IRS_PUB_587}">IRS Publication 587</a>: the space does not have to be used exclusively for the business when all of these hold.</p>
  ${list(storage)}
  <p>That is the usual reseller's case: the basement corner of bins can count even if the family walks through it.</p>
  <h2>The simplified method</h2>
  <p>The <a href="${IRS_SIMPLIFIED_HOME_OFFICE}">simplified option</a> skips the utility bills and depreciation of the regular method (Form 8829). It is $5 a square foot of the space you use, at most 300 square feet in any month. A space used for part of the year is averaged over all 12 months, and a month counts when the space was used for the business on 15 or more days. The result is never more than the profit on line 29, and under this method what does not fit is not carried forward (the <a href="${IRS_SIMPLIFIED_FAQ}">IRS FAQ on the simplified method</a>).</p>
  <div class="worked">
    <p class="muted">An invented example, to show the arithmetic:</p>
    <table>
      <tbody>
        <tr><th scope="row">A ${num(HOME_OFFICE_EXAMPLE.sqft)} square foot storage room, used from April (${HOME_OFFICE_EXAMPLE.months} months)</th><td>${num(h.averageSqft)} sq ft average</td></tr>
        <tr class="total"><th scope="row">Line 30 at $5 a square foot</th><td>${dollars(h.full)}</td></tr>
        <tr><th scope="row">The same year with ${dollars(HOME_OFFICE_EXAMPLE.thinProfitCents)} of profit on line 29</th><td>${dollars(h.limited)}</td></tr>
        <tr><th scope="row">Lost under the simplified method, not carried forward</th><td>${dollars(h.lost)}</td></tr>
      </tbody>
    </table>
  </div>
  <p class="muted">Rates and rules from the IRS pages linked here, read through search excerpts ${esc(HOME_OFFICE_CHECKED_ON)}. You choose the simplified or the regular method each year; check the current instructions before you file.</p>
  <h2>The regular method: Form 8829</h2>
  <p><a href="${IRS_FORM_8829}">Form 8829</a> uses what the home actually costs. The business percentage is the space you use over the whole home (line 7). That share of the indirect costs (mortgage interest and real estate taxes, insurance, rent, utilities, repairs to the whole home) counts, plus all of a repair to the business space alone, plus depreciation if you own the home: the building's basis (land left out) times the business percentage times 2.564% a year for a home first used for business after 1993, less in the first year by the month you started. Everything except an itemizer's mortgage interest and taxes is held to line 29, and what does not fit carries to next year (Part IV), unlike the simplified method. If you take the standard deduction, the business share of mortgage interest and taxes goes on lines 16 and 17 with the operating costs.</p>
  <div class="worked">
    <p class="muted">An invented example: a ${num(FORM_8829_EXAMPLE.officeSqft)} square foot stock room in a ${num(FORM_8829_EXAMPLE.homeSqft)} square foot owned home, all year, standard deduction.</p>
    <table>
      <tbody>
        <tr><th scope="row">Business percentage</th><td>${((FORM_8829_EXAMPLE.officeSqft / FORM_8829_EXAMPLE.homeSqft) * 100).toFixed(2)}%</td></tr>
        <tr><th scope="row">Mortgage interest ${dollars(FORM_8829_EXAMPLE.mortgageInterestCents)}, taxes ${dollars(FORM_8829_EXAMPLE.realEstateTaxesCents)}, insurance ${dollars(FORM_8829_EXAMPLE.insuranceCents)}, utilities ${dollars(FORM_8829_EXAMPLE.utilitiesCents)}, repairs ${dollars(FORM_8829_EXAMPLE.repairsCents)}: the business share</th><td>${dollars(FORM_8829_EXAMPLE.operatingCents)}</td></tr>
        <tr><th scope="row">Depreciation: ${dollars(FORM_8829_EXAMPLE.basisCents)} home less ${dollars(FORM_8829_EXAMPLE.landCents)} land, times the business percentage, times 2.564%</th><td>${dollars(FORM_8829_EXAMPLE.depreciationCents)}</td></tr>
        <tr class="total"><th scope="row">Line 30 by Form 8829, with ${dollars(FORM_8829_EXAMPLE.profitCents)} of profit on line 29</th><td>${dollars(FORM_8829_EXAMPLE.line30Cents)}</td></tr>
        <tr><th scope="row">The simplified method for the same room</th><td>${dollars(FORM_8829_EXAMPLE.simplifiedCents)}</td></tr>
        <tr><th scope="row">Line 30 by Form 8829 with ${dollars(FORM_8829_EXAMPLE.thinProfitCents)} of profit</th><td>${dollars(FORM_8829_EXAMPLE.thinLine30Cents)}</td></tr>
        <tr><th scope="row">Carried to next year instead of lost</th><td>${dollars(FORM_8829_EXAMPLE.thinCarryCents)}</td></tr>
      </tbody>
    </table>
  </div>
  <p class="muted">Line arithmetic from the 2026 Form 8829 and the line 41 table in its instructions, read ${esc(FORM_8829_CHECKED_ON)}. Depreciation you take (or could have taken) on the home is taxed when you sell it, so the bigger number is not always the better choice; that is for you or your preparer.</p>
  <h2>Equipment: a camera, a label printer, shelving</h2>
  <p>What you buy to keep and use is not a supply and not inventory. Under the de minimis safe harbor in the <a href="${IRS_TANGIBLE_PROPERTY}">tangible property regulations</a>, a business without an applicable financial statement (an audited one, for example; most small sellers have none) can deduct an item costing ${limit} or less per item or invoice in the year it is bought. It is elected every year with a statement titled "${esc(DE_MINIMIS_ELECTION_TITLE)}" attached to the timely filed original return, and the business should already treat such purchases as expenses in its own books. Anything over the limit is depreciated, or expensed by election, on <a href="${IRS_FORM_4562}">Form 4562</a>, which feeds line 13.</p>
  <div class="worked">
    <p class="muted">Invented purchases, and where the worksheet puts each:</p>
    <table>
      <tbody>
${equipmentRows}
      </tbody>
    </table>
  </div>
  <h2>Mistakes that move these lines</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Mistake</th><th scope="col">Why it matters</th></tr></thead>
    <tbody>
${mistakes.map(([a, b]) => `      <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <h2>Home office and equipment in ${esc(SITE_NAME)}</h2>
  <p>Save the space once for the year: its square feet, the whole home's, and the months you used it. The <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a> works out line 30 by the simplified method, holds it to line 29 and says so when it does, and the <a href="${href("/quarterly-estimated-tax")}">quarterly estimates</a> take it by the months to each period's end. Equipment has its own expense category: ${limit} or less an item lands on line 27a with a reminder of the election statement, anything over it is named for Form 4562 and left out of the totals with a warning, and a large office or supplies expense that may really be equipment is flagged. Or choose Form 8829 and enter the home's costs for the year: the worksheet fills the form line by line, puts line 36 on line 30, shows what the simplified method would give for the same space, and names what carries to next year.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "home-office" })}</div>`;
  const text = `# ${title}

## Line 30: storing stock at home

Publication 587 (${IRS_PUB_587}) lets a seller deduct a storage space at home without using it only for the business when:

${mdList(storage)}

## The simplified method

$5 a square foot, at most 300 square feet in any month (${dollars(h.yearCap)} for a full year). A space used for part of the year is averaged over 12 months; a month counts with 15 or more days of business use. Never more than line 29; the excess is not carried forward under this method. Sources: ${IRS_SIMPLIFIED_HOME_OFFICE} and ${IRS_SIMPLIFIED_FAQ}, read through search excerpts ${HOME_OFFICE_CHECKED_ON}.

An invented example: ${HOME_OFFICE_EXAMPLE.sqft} square feet from April (${HOME_OFFICE_EXAMPLE.months} months) averages ${h.averageSqft} square feet, so line 30 is ${dollars(h.full)}. With ${dollars(HOME_OFFICE_EXAMPLE.thinProfitCents)} of profit on line 29 it is ${dollars(h.limited)}, and ${dollars(h.lost)} is lost.

## The regular method: Form 8829

Form 8829 (${IRS_FORM_8829}) takes the business percentage (business space over the whole home) of the home's mortgage interest, taxes, insurance, rent, utilities and repairs, all of a repair to the business space alone, and depreciation for an owned home (2.564% a year of the building's business basis after the first year). All but an itemizer's mortgage interest and taxes is held to line 29; the rest carries to next year. Read ${FORM_8829_CHECKED_ON}.

An invented example: ${FORM_8829_EXAMPLE.officeSqft} of ${FORM_8829_EXAMPLE.homeSqft} square feet, standard deduction, ${dollars(FORM_8829_EXAMPLE.profitCents)} profit: costs ${dollars(FORM_8829_EXAMPLE.operatingCents)} plus depreciation ${dollars(FORM_8829_EXAMPLE.depreciationCents)} = line 30 of ${dollars(FORM_8829_EXAMPLE.line30Cents)}, against ${dollars(FORM_8829_EXAMPLE.simplifiedCents)} by the simplified method. With ${dollars(FORM_8829_EXAMPLE.thinProfitCents)} of profit, line 30 is ${dollars(FORM_8829_EXAMPLE.thinLine30Cents)} and ${dollars(FORM_8829_EXAMPLE.thinCarryCents)} carries to next year.

## Equipment

Under the de minimis safe harbor (${IRS_TANGIBLE_PROPERTY}), a business without an applicable financial statement can deduct equipment costing ${limit} or less per item or invoice in the year bought, elected each year with the statement "${DE_MINIMIS_ELECTION_TITLE}". Over that: Form 4562 (${IRS_FORM_4562}), line 13.

${mdList(EQUIPMENT_EXAMPLE.map((e) => `${e.what}, ${dollars(e.cents)} (invented): ${equipmentLine(e.cents)}`))}

## Mistakes that move these lines

${mdList(mistakes.map(([a, b]) => `${a}: ${b}`))}

## Home office and equipment in ${SITE_NAME}

Line 30 by the simplified method from the space saved for the year, held to line 29; quarterly estimates take it by months. Equipment at or under ${limit} on line 27a with the election reminder; over it, line 13 worked out for Form 4562 (bonus by default, section 179 or no bonus by choice, 5- or 7-year MACRS, business-use share), carried into later years. Or line 30 by Form 8829 from the home's costs, line by line, with the simplified figure beside it and the carryovers named; next year's form starts from them.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Home office and equipment", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

function estimatedTax() {
  const path = "/quarterly-estimated-tax";
  const title = "Quarterly estimated taxes for resellers";
  const description =
    "The 2026 Form 1040-ES due dates, what a reseller pays by each (the 90/100/110% safe harbours), self-employment tax, and the annualized method.";
  const ex = ESTIMATE_EXAMPLE;
  const r = ESTIMATE_RESULT;
  const cum = (xs, i) => xs.slice(0, i + 1).reduce((a, b) => a + b, 0);
  const dueRows = ESTIMATE_DUE_DATES_2026.map(
    (d, i) =>
      `      <tr><th scope="row">${esc(ESTIMATE_PERIODS[i])}</th><td>${esc(dueDate(d))}</td></tr>`,
  ).join("\n");
  const exRows = ESTIMATE_DUE_DATES_2026.map(
    (d, i) =>
      `        <tr><th scope="row">${esc(rateDate(d))}</th><td>${dollars(ex.profitToDate[i])}</td><td>${dollars(r.regular[i])}</td><td>${dollars(r.annualized[i])}</td><td>${dollars(cum(r.annualized, i))}</td></tr>`,
  ).join("\n");
  const mistakes = [
    [
      "Setting money aside from payouts, not profit",
      "Tax is figured on profit: sales less fees, cost of goods, mileage and other expenses. A percentage of every payout overstates it in a month you restocked and understates it in a month you sold old stock.",
    ],
    [
      "Forgetting self-employment tax",
      "Social security and Medicare on reselling profit come on top of income tax. For many small sellers they are the larger part of the bill (in the example below, about four fifths of it).",
    ],
    [
      "Treating the quarters as equal",
      "The second payment covers only April and May, and the last covers four months. A seller who pays a quarter of a guess on each date, without the annualized method, can be early on some and short on others.",
    ],
    [
      "Starting from the Form 1099-K",
      "The 1099-K reports gross payments before fees and refunds, so it is larger than profit. Your own books are the starting point.",
    ],
    [
      "Missing the January payment",
      "The fourth payment for a tax year is due the following January. It belongs to the year just ended, not the new one.",
    ],
    [
      "Forgetting your state",
      "Many states with an income tax have their own estimated payments and dates. These figures are federal only.",
    ],
  ];
  const faqs = [
    {
      q: "When are 2026 quarterly estimated taxes due?",
      a: `${ESTIMATE_DUE_DATES_2026.map(dueDate).join("; ")}. A due date that falls on a weekend or a Washington, DC legal holiday moves to the next business day; none of 2026's do. Check the dates on Form 1040-ES before you pay.`,
    },
    {
      q: "Do I have to pay estimated tax if I sell part time?",
      a: "The IRS generally expects estimated payments when you expect to owe $1,000 or more for the year after withholding and refundable credits. If you also have a job, raising your W-4 withholding can cover the reselling profit instead; withholding counts as paid evenly through the year.",
    },
    {
      q: "How much should a reseller pay each quarter?",
      a: "Enough that, by each date, you have paid a quarter of the smaller of 90% of this year's tax and 100% of last year's (110% if last year's AGI was over $150,000, or $75,000 married filing separately). Last year's figure is known in April, so it is the more certain target; the annualized method can ask less early in a year whose sales come late.",
    },
    {
      q: "What is the self-employment tax rate?",
      a: `15.3% of 92.35% of your profit: 12.4% for social security, up to the year's wage base ($${num(SS_WAGE_BASE_2026)} for 2026, less any W-2 wages), and 2.9% for Medicare on all of it. There is none when that 92.35% is under $400. Half of it is deducted when figuring income tax. See Schedule SE.`,
    },
    {
      q: "Is the underpayment penalty worth worrying about?",
      a: "It is interest-like, figured on Form 2210 for each date you were short and for how long, not a flat fine: the IRS underpayment rate (7% a year for most of 2026, 6% from April to June) on each shortfall, day by day, until it is paid or until April 15 of the next year. Three missed $2,000 payments in 2026 come to about $174 by late November, and about $35 more each month after. Paying the safe-harbour amounts by each date generally avoids it, and Seller Books shows the penalty so far once a date has passed short. Your tax preparer can say how it applies to you.",
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">No one withholds tax from a marketplace payout. A reseller who makes a profit pays income tax and self-employment tax on it, and the IRS expects that tax during the year, on four dates, not all in April. The amount can come from your own books instead of a guess.</p>
  <h2>The 2026 due dates</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Profit earned</th><th scope="col">Payment due</th></tr></thead>
    <tbody>
${dueRows}
    </tbody>
  </table></div>
  <p class="muted">From the due dates on <a href="${IRS_1040ES}">Form 1040-ES</a>: April 15, June 15, September 15 and January 15, moved to the next business day when one falls on a weekend or a Washington, DC legal holiday. The periods are uneven: the second is two months, the last is four. Every ${CALENDAR_YEAR + 1} date, as a calendar file: <a href="${href("/reseller-tax-calendar")}">reseller tax calendar</a>.</p>
  <h2>Who pays</h2>
  <p>Generally, anyone who expects to owe $1,000 or more for the year after withholding and refundable credits. That includes most people who buy to resell and make a profit, part time or full time. If you also have a job, more withholding on your W-4 can stand in for the payments. Full rules and exceptions: <a href="${IRS_PUB_505}">IRS Publication 505</a>.</p>
  <h2>How much: the safe harbours</h2>
  <p>To avoid the underpayment penalty, by each date you generally need to have paid a quarter of the smaller of:</p>
  <ul>
    <li>90% of this year's tax, or</li>
    <li>100% of last year's total tax (110% if last year's adjusted gross income was over $150,000, or $75,000 married filing separately).</li>
  </ul>
  <p>Both of last year's figures are on last year's Form 1040: total tax on line 24, adjusted gross income on line 11. "Over" means more than: AGI of exactly $150,000 stays at 100%. The $75,000 line follows how you file this year, not last year, so a couple who filed jointly last year and file separately now each compare last year's AGI to $75,000. In Seller Books you type both figures once and the estimated-tax page picks 100% or 110% and says which and why.</p>
  <p>Last year's tax is on last year's return, so it is a number you know in April. This year's depends on sales you have not made yet. The rules are in section 6654 of the tax code and on <a href="${IRS_2210}">Form 2210</a>.</p>
  <h2>Self-employment tax is most of it for many sellers</h2>
  <p>On top of income tax, reselling profit carries social security and Medicare: 15.3% of 92.35% of the profit (12.4% up to the year's social security wage base, $${num(SS_WAGE_BASE_2026)} in 2026, and 2.9% on all of it), and none when that 92.35% is under $400. Half of it is deducted before income tax is figured. See <a href="${IRS_SCHEDULE_SE}">Schedule SE</a>, and the line-by-line walk, worked at six profits and with a W-2 job, in <a href="${href("/self-employment-tax")}">self-employment tax for resellers</a>. Because the standard deduction can cover much of a small seller's income tax but not this, self-employment tax is often the larger part.</p>
  <h2>Sellers whose profit comes late: the annualized method</h2>
  <p>Many resellers sell most in November and December. Paying equal amounts from April means paying for profit not yet made. Form 2210's Schedule AI lets each payment follow the profit earned so far, annualized, so the early payments are smaller and the January one larger. You file Schedule AI with your return to use it, and use it for all four dates.</p>
  <div class="worked">
    <p class="muted">An invented example, to show the arithmetic: a single filer, no other job, ${dollars(ex.profitToDate[3])} of 2026 profit, ${dollars(ex.profitToDate[3] - ex.profitToDate[2])} of it from September to December, and ${dollars(ex.priorYearTax)} of total tax last year. This year's tax is ${dollars(r.total)} (${dollars(r.seTax)} self-employment tax, ${dollars(r.incomeTax)} income tax), so 90% is ${dollars(r.current90)}; last year's ${dollars(r.prior)} is smaller and sets the required payment.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Due</th><th scope="col">Profit, Jan 1 to period end</th><th scope="col">Equal</th><th scope="col">Annualized</th><th scope="col">Annualized, paid so far</th></tr></thead>
      <tbody>
${exRows}
      </tbody>
    </table></div>
    <p class="muted">Both reach ${dollars(r.required)} by January. By September 15 the annualized method has asked for ${dollars(cum(r.annualized, 2))} instead of ${dollars(cum(r.regular, 2))}. Figured with the standard deduction and the <a href="${href("/qbi-deduction")}">qualified business income deduction</a>; credits, itemized deductions and state tax are left out.</p>
  </div>
  <h2>Married sellers: filing separately changes three numbers</h2>
  <p>Most married resellers file jointly. A seller who files separately (to keep their books apart from a spouse's, or for a student-loan plan) figures the estimates on a return of their own, and three limits are lower: the 110% prior-year rule starts at $75,000 of last year's AGI instead of $150,000 (IRC 6654(d)(1)(C)); the 0.9% Additional Medicare Tax starts at $125,000 of combined wages and self-employment income instead of $200,000 (<a href="${IRS_FORM_8959}">Form 8959</a>); and the 35% bracket ends at $384,350 for 2026, half the joint return's $768,700 (Rev. Proc. 2025-32). The standard deduction is the single filer's, $16,100 for 2026. A qualifying surviving spouse uses the joint return's brackets and $32,200 standard deduction, with the single filer's thresholds for the other two.</p>
  <h2>Mistakes that make the payments wrong</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Mistake</th><th scope="col">Why it matters</th></tr></thead>
    <tbody>
${mistakes.map(([a, b]) => `      <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <h2>Quarterly estimates in ${esc(SITE_NAME)}</h2>
  <p>The quarterly estimates page reads the Schedule C profit in your books to each period's end: sales from your imported marketplace reports less their fees, <a href="${href("/cost-of-goods-sold")}">cost of goods</a>, <a href="${href("/mileage-deduction")}">mileage</a>, expenses and the home office you saved. Choose your filing status (single, married filing jointly or separately, head of household or qualifying surviving spouse), type in last year's total tax, any W-2 wages and withholding, and the payments you have made, and it shows what to have paid by each date both ways, equal and annualized, and what is still to pay by the next one. A year still in progress is projected from the days so far, and the page says so. It is federal only and leaves out credits and itemized deductions, and it names each thing it leaves out. The same profit feeds the <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a>.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "estimates" })}</div>`;
  const text = `# ${title}

No tax is withheld from marketplace payouts. A profitable reseller generally pays income tax and self-employment tax during the year on four dates (Form 1040-ES), when the year's tax after withholding and refundable credits is expected to be $1,000 or more.

## 2026 due dates

${mdList(ESTIMATE_DUE_DATES_2026.map((d, i) => `${ESTIMATE_PERIODS[i]}: due ${d}`))}

Source: ${IRS_1040ES}. A date on a weekend or a Washington, DC legal holiday moves to the next business day.

## How much

By each date, a quarter of the smaller of 90% of this year's tax and 100% of last year's total tax (110% if last year's AGI was over $150,000, or $75,000 married filing separately): IRC 6654(d)(1), Form 2210 (${IRS_2210}). Publication 505: ${IRS_PUB_505}.

## Married filing separately

The 110% prior-year rule starts at $75,000 of last year's AGI (not $150,000); the Additional Medicare Tax at $125,000 (not $200,000; Form 8959); the 2026 35% bracket ends at $384,350 and the standard deduction is $16,100 (Rev. Proc. 2025-32). A qualifying surviving spouse uses the joint brackets and $32,200 standard deduction.

## Self-employment tax

15.3% of 92.35% of profit (12.4% social security up to the wage base, $${num(SS_WAGE_BASE_2026)} for 2026; 2.9% Medicare on all); none under $400 of net earnings; half deducted for income tax. Schedule SE: ${IRS_SCHEDULE_SE}.

## The annualized method (Form 2210 Schedule AI)

Each payment follows the profit earned to the period's end, annualized, so a seller whose sales come late pays less early. An invented example: single, no wages, ${dollars(ex.profitToDate[3])} of 2026 profit (${ESTIMATE_AI_PERIODS.map((p, i) => `${p}: ${dollars(ex.profitToDate[i])}`).join("; ")}), last year's tax ${dollars(ex.priorYearTax)}. This year's tax ${dollars(r.total)} (self-employment ${dollars(r.seTax)}, income ${dollars(r.incomeTax)}); required payment ${dollars(r.required)} (last year's tax, below 90% of this year's ${dollars(r.current90)}). Equal payments: ${r.regular.map(dollars).join(", ")}. Annualized: ${r.annualized.map(dollars).join(", ")}.

## Mistakes

${mdList(mistakes.map(([a, b]) => `${a}: ${b}`))}

## Quarterly estimates in ${SITE_NAME}

Profit to each period's end from the seller's own books (imported sales less fees, cost of goods, mileage, expenses, home office); last year's tax, wages, withholding and payments typed in; what to have paid by each date, equal and annualized, and what is still due by the next. Federal only; credits and itemized deductions left out and named.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Quarterly estimated tax", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// Self-employment tax. Every figure in the tables is the app's own: test/self-employment-tax.test.mjs runs
// apps/seller-books src/shared/estimated-tax.ts (selfEmploymentTax, SS_WAGE_BASE) on these profits and
// wages and checks it gives these cents, so this page and the app's quarterly estimates never disagree.
// The line numbers, the $184,500 wage base and the optional method's limits are from the 2026 Schedule SE
// (irs.gov/pub/irs-pdf/f1040sse.pdf, "Created 4/27/26"), read with pdftotext on SE_TAX_CHECKED_ON.
export const SE_TAX_CHECKED_ON = "2026-11-29";
export const SE_FORM_URL = "https://www.irs.gov/pub/irs-pdf/f1040sse.pdf";
const IRS_SE_TAX_TOPIC =
  "https://www.irs.gov/businesses/small-businesses-self-employed/self-employment-tax-social-security-and-medicare-taxes";
const IRS_FORM_8959 = "https://www.irs.gov/forms-pubs/about-form-8959";
/** The 2026 form's line 4c wording, quoted by the test against the PDF text it was read from. */
export const SE_LINE_4C_QUOTE = "If less than $400, stop; you don’t owe self-employment tax.";
/** The smallest profit, in cents, whose 92.35% reaches $400 in the app's cent rounding. */
export const SE_THRESHOLD_PROFIT_CENTS = 43313;
/** A 2026 reseller with no W-2 job, at several Schedule C profits (cents), and what the app gives. */
export const SE_TAX_TABLE = [
  { profit: 43312, netEarnings: 39999, tax: 0, deduction: 0 },
  { profit: 100000, netEarnings: 92350, tax: 14129, deduction: 7065 },
  { profit: 750000, netEarnings: 692625, tax: 105972, deduction: 52986 },
  { profit: 1000000, netEarnings: 923500, tax: 141296, deduction: 70648 },
  { profit: 2500000, netEarnings: 2308750, tax: 353239, deduction: 176620 },
  { profit: 5000000, netEarnings: 4617500, tax: 706478, deduction: 353239 },
];
/** One $20,000 reselling profit, with and without a W-2 job that has used most of the wage base. */
export const SE_WAGES_EXAMPLE = {
  profit: 2000000,
  wages: 18000000,
  withWages: { socialSecurity: 55800, medicare: 53563, tax: 109363 },
  withoutWages: { socialSecurity: 229028, medicare: 53563, tax: 282591 },
};
/** 2026 nonfarm optional method limits, from Part II of the 2026 form. */
export const SE_OPTIONAL_2026 = { maxIncome: 7560, profitBelow: 8186, ratio: "72.189%" };

// /reseller-tax-calendar: the search for "reseller tax deadlines" / "self-employed tax calendar 2027". Every
// date is worked out by src/tax-calendar.mjs from the rules it names (the app's own due-date code among them),
// and the same events are the .ics download build.mjs writes. test/tax-calendar.test.mjs checks the dates
// against the app and the page against the events.
const IRS_4868 = "https://www.irs.gov/forms-pubs/about-form-4868";
const KIND_LABEL = {
  inventory: "Inventory",
  estimate: "Estimated tax",
  form: "Form arrives",
  return: "Return",
};

function resellerTaxCalendar() {
  const path = "/reseller-tax-calendar";
  const y = CALENDAR_YEAR;
  const n = y + 1;
  const title = `Reseller tax calendar ${n}`;
  const description = `Every federal tax date in a reseller's ${n}, from the December 31 stock count to the January ${n + 1} payment, to the business day, as a calendar file.`;
  const events = resellerCalendar(y);
  const icsHref = href(`/${ICS_FILE}`);
  const moved = events.filter((e) => e.moved);
  const row = (e) =>
    `      <tr><th scope="row">${esc(dueDate(e.date))}${e.moved ? `<br><span class="muted">moved from ${esc(rateDate(e.moved))}</span>` : ""}</th><td>${esc(Object.hasOwn(KIND_LABEL, e.kind) ? KIND_LABEL[e.kind] : e.kind)}</td><td><strong>${esc(e.title)}</strong><br>${esc(e.what)}${e.guide ? ` <a href="${href(e.guide)}">More</a>` : ""}</td></tr>`;
  const es = estimatedDueDates(n);
  const faqs = [
    {
      q: `When are ${n} quarterly estimated taxes due?`,
      a: `${es.map(dueDate).join("; ")}. The last one is for ${n} even though it falls in ${n + 1}: January 15, ${n + 1} is a Saturday and the Monday after is Martin Luther King Jr. Day, a Washington, DC legal holiday, so the date moves to Tuesday.`,
    },
    {
      q: `When should my ${y} Form 1099-K arrive?`,
      a: `A platform that must send you one sends your copy by ${dueDate(form1099kDate(y))} (January 31, ${n} is a Sunday). Box 1a is gross payments before fees, refunds and shipping adjustments, so it is usually more than your sales after refunds. Your return is figured from your books, not the form.`,
    },
    {
      q: "Can I skip the January estimated payment?",
      a: `Yes, if you file your ${y} return and pay all the tax by ${dueDate(fileAndPayDate(y))}: under section 6654(h) of the tax code (and the Form 2210 instructions), no underpayment penalty applies to the fourth installment then. It suits a seller whose books are closed early in January; otherwise make the January payment.`,
    },
    {
      q: `When is the ${y} return due, and does an extension help?`,
      a: `${dueDate(returnDueDate(y))}. An extension on Form 4868 asked for by then moves the filing date to ${dueDate(extendedDueDate(y))}, not the payment: tax paid after April carries interest and can carry a late-payment penalty.`,
    },
    {
      q: "Why is December 31 on a tax calendar?",
      a: "Cost of goods sold on Schedule C is opening inventory plus purchases less closing inventory, and closing inventory is what is on hand at the close of the year. Count it then, or as close as you can, and the year's cost of goods follows from the books. An item missing from the shelf at the count is not still in stock.",
    },
    {
      q: "Is there a state calendar too?",
      a: "Most states with an income tax have their own estimated payments and return dates, and a seller registered for sales tax has return dates set by each state. They are not on this calendar, which is federal only.",
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">A reseller's tax year has more dates than April 15: four estimated payments, the last of them in the following January, a 1099-K from each platform that sends one, a filing deadline, and a stock count on December 31 that sets cost of goods sold. Here they are for the close of ${y} and all of ${n}, worked out to the business day.</p>
  <p><a class="button" href="${icsHref}" download>Download the calendar (.ics)</a></p>
  <p class="muted">${events.length} all-day events with a reminder a week before each. Opens in Google Calendar (Settings, Import), Apple Calendar and Outlook. Importing it again later replaces the same events instead of adding copies.</p>
  <h2>The dates</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Date</th><th scope="col">What</th><th scope="col">Detail</th></tr></thead>
    <tbody>
${events.map(row).join("\n")}
    </tbody>
  </table></div>
  <p class="muted">Each date as the law writes it (April 15, June 15, September 15 and January 15 for <a href="${IRS_1040ES}">Form 1040-ES</a>; January 31 for <a href="${IRS_1099K_INSTRUCTIONS}">Form 1099-K</a>; April 15 and, with <a href="${IRS_4868}">Form 4868</a>, October 15 for the return), moved to the next business day when it falls on a weekend or a Washington, DC legal holiday (section 7503 of the tax code). ${moved.length === 0 ? "None move this year." : `${moved.length === 1 ? "One moves" : `${moved.length} move`}: ${moved.map((e) => `${e.title.toLowerCase()} to ${dueDate(e.date)}`).join("; ")}.`} Check a date against the form before you rely on it.</p>
  <h2>Three dates resellers miss</h2>
  <h3>The January payment belongs to last year</h3>
  <p>The fourth estimated payment for ${y} is due ${esc(dueDate(estimatedDueDates(y)[3]))}, and for ${n} it is ${esc(dueDate(es[3]))}. A seller whose best months are November and December earns most of the year's profit in that last period, which runs four months, so the January payment is often the largest. Form 2210's annualized method lets the earlier payments follow the profit instead: <a href="${href("/quarterly-estimated-tax")}">quarterly estimated taxes for resellers</a> works an example.</p>
  <h3>The count on December 31</h3>
  <p>Closing inventory is what is on hand at the close of the year, and it is the next year's opening inventory too. A count in March finds what sold in January, February and March missing. How to count, and what to do with what is missing, broken or kept: <a href="${href("/year-end-inventory-count")}">year-end inventory count</a>.</p>
  <h3>The 1099-K is not your sales</h3>
  <p>Forms 1099-K come by ${esc(dueDate(form1099kDate(y)))}, and box 1a counts what buyers paid before fees and refunds. Checking it month by month against your books before you file is the step that catches a missing report or a double-counted sale: <a href="${href("/1099-k")}">why your 1099-K is higher than your sales</a>.</p>
  <h2>The calendar in ${esc(SITE_NAME)}</h2>
  <p>The app keeps the dates and the amounts together. Its estimated tax page reads your profit to each period's end from your imported marketplace reports, fees, cost of goods and mileage, and shows what to have paid by the next date; turn on the reminder and it emails you a week before each date with what is still to pay, and stays quiet when the date is covered. Or make a private calendar link from the same page: Google Calendar, Apple Calendar or Outlook then shows each estimated-tax date with your own amount on it, worked out again from your books whenever the calendar refreshes, where the download above has the dates only. The year-end count sheet lists what your books say is on the shelf, and the <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a> is ready for the April date.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "calendar" })}</div>`;
  const text = `# ${title}

The federal dates a reseller's year runs on, for the close of ${y} and all of ${n}, each moved to the next business day when it falls on a weekend or a Washington, DC legal holiday (IRC 7503). Calendar file: ${SITE_URL}/${ICS_FILE}

${mdList(events.map((e) => `${e.date}${e.moved ? ` (moved from ${e.moved})` : ""}: ${e.title}. ${e.what}`))}

Sources: Form 1040-ES (${IRS_1040ES}); Instructions for Form 1099-K (${IRS_1099K_INSTRUCTIONS}); Form 4868 (${IRS_4868}); IRC 6654(h) and the Form 2210 instructions for filing and paying by January 31 in place of the January payment. Federal only; state income and sales tax dates are not included.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Reseller tax calendar", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

function selfEmploymentTaxPage() {
  const path = "/self-employment-tax";
  const title = "Self-employment tax for resellers";
  const description =
    "How Schedule SE taxes reseller profit in 2026: 15.3% of 92.35%, the $400 line, the $184,500 wage base a W-2 job uses up, worked at six profits.";
  const w = SE_WAGES_EXAMPLE;
  const o = SE_OPTIONAL_2026;
  const pct = (part, whole) => `${((part / whole) * 100).toFixed(1)}%`;
  const tableRows = SE_TAX_TABLE.map(
    (r) =>
      `      <tr><th scope="row">${dollars(r.profit)}</th><td>${dollars(r.netEarnings)}</td><td>${dollars(r.tax)}</td><td>${dollars(r.deduction)}</td></tr>`,
  ).join("\n");
  const lines = [
    [
      "2",
      "Net profit from Schedule C, line 31: sales less fees, cost of goods sold, mileage and other expenses.",
    ],
    ["4a", "Line 3 (line 2 for most resellers) times 92.35%."],
    ["4c", "If less than $400, stop: no self-employment tax."],
    ["7", `The year's social security wage base: $${num(SS_WAGE_BASE_2026)} for 2026.`],
    ["8a to 8d", "Social security wages from any W-2 job (boxes 3 and 7) and tips."],
    ["9", "Line 7 less line 8d: how much of the wage base is left for the business."],
    ["10", "The smaller of line 6 and line 9, times 12.4% (social security)."],
    ["11", "Line 6 times 2.9% (Medicare), with no cap."],
    ["12", "Lines 10 and 11 added: the self-employment tax, carried to Schedule 2."],
    ["13", "Half of line 12, deducted on Schedule 1 before income tax is figured."],
  ];
  const mistakes = [
    [
      "Figuring it on sales or on the 1099-K",
      "It is figured on Schedule C profit, after cost of goods sold. A seller with $20,000 of sales and $14,000 of fees, stock and miles starts Schedule SE from $6,000, not $20,000.",
    ],
    [
      "Thinking a small profit is exempt from all tax",
      "The $400 line is for self-employment tax only. Income tax and the filing rules are separate, and a profit under $400 is still reported.",
    ],
    [
      "Paying social security twice with a W-2 job",
      "Wages already taxed for social security use up the wage base first (lines 8 and 9). A seller whose job paid near the base pays mostly the 2.9% Medicare part.",
    ],
    [
      "Forgetting the half you deduct",
      "Half of the self-employment tax comes off income before income tax (line 13, Schedule 1). It does not lower the self-employment tax itself.",
    ],
    [
      "Netting a spouse's business on a joint return",
      "Each spouse with self-employment income files their own Schedule SE on their own business's profit; a joint return does not merge them.",
    ],
  ];
  const faqs = [
    {
      q: "Do I pay self-employment tax on eBay, Poshmark or Mercari sales?",
      a: "On the profit from reselling, yes, once 92.35% of the year's Schedule C profit is $400 or more. It does not depend on whether a Form 1099-K arrives. Selling your own used things for less than you paid is not a business and has no profit to tax.",
    },
    {
      q: "What is the self-employment tax rate for 2026?",
      a: `15.3% of 92.35% of profit: 12.4% for social security up to $${num(SS_WAGE_BASE_2026)} (less any W-2 social security wages) and 2.9% for Medicare on all of it. That is about 14.1% of profit for most small sellers. Above $200,000 ($250,000 on a joint return) of combined wages and self-employment income, a further 0.9% Additional Medicare Tax applies on Form 8959.`,
    },
    {
      q: "How much profit before I owe self-employment tax?",
      a: `Net earnings (92.35% of profit) of $400. That is a Schedule C profit of about $${(SE_THRESHOLD_PROFIT_CENTS / 100).toFixed(2)}. At ${dollars(SE_TAX_TABLE[0].profit)} the tax is $0; one cent more and the whole amount is taxed, about $61.`,
    },
    {
      q: "Does a W-2 job lower my self-employment tax?",
      a: `Only the social security part, and only once the job's wages have used up much of the wage base. With $${num(w.wages / 100)} of 2026 wages, a ${dollars(w.profit)} reselling profit owes ${dollars(w.withWages.tax)} instead of ${dollars(w.withoutWages.tax)}. Medicare's 2.9% is the same either way.`,
    },
    {
      q: "Can I pay in to build social security credits in a low-profit year?",
      a: `The nonfarm optional method on Part II of Schedule SE lets some sellers report more net earnings than their profit, which earns credits: for 2026, net nonfarm profit under $${num(o.profitBelow)} and under ${o.ratio} of gross income, $400 of net earnings in two of the prior three years, and at most five uses. It is a choice to pay more tax, not less; ask your tax preparer whether it is worth it for you.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Reselling profit carries social security and Medicare tax on top of income tax, because no employer pays its half. It is figured on Schedule SE from your Schedule C profit, and for many small sellers it is the larger part of the tax bill, since the standard deduction can cover their income tax but never covers this.</p>
  <h2>The rule in one line</h2>
  <p>15.3% of 92.35% of your Schedule C profit: 12.4% for social security, on earnings up to the year's wage base ($${num(SS_WAGE_BASE_2026)} for 2026) less any W-2 wages, and 2.9% for Medicare on all of it. None at all when that 92.35% is under $400. Half of the tax is then deducted before income tax.</p>
  <h2>What 2026 looks like at six profits</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Schedule C profit</th><th scope="col">Net earnings (92.35%)</th><th scope="col">Self-employment tax</th><th scope="col">Half deducted</th></tr></thead>
    <tbody>
${tableRows}
    </tbody>
  </table></div>
  <p class="muted">A single seller with no W-2 job, 2026. Figured by the same function as the quarterly estimates in ${esc(SITE_NAME)}, in cents; the form itself lets you round to whole dollars. ${dollars(SE_TAX_TABLE[0].profit)} is the largest profit with no self-employment tax (net earnings ${dollars(SE_TAX_TABLE[0].netEarnings)}, under $400). From there to the wage base the tax is ${pct(SE_TAX_TABLE[3].tax, SE_TAX_TABLE[3].profit)} of profit.</p>
  <h2>Schedule SE, line by line</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Line</th><th scope="col">What goes on it</th></tr></thead>
    <tbody>
${lines.map(([l, t]) => `      <tr><th scope="row">${esc(l)}</th><td>${esc(t)}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <p class="muted">Line numbers and the wage base are from the <a href="${SE_FORM_URL}">2026 Schedule SE</a> as posted on irs.gov, read ${esc(SE_TAX_CHECKED_ON)}. Lines 1a and 1b (farms) and 5a and 5b (church employees) do not apply to most resellers. More: <a href="${IRS_SCHEDULE_SE}">about Schedule SE</a> and the IRS <a href="${IRS_SE_TAX_TOPIC}">self-employment tax</a> page.</p>
  <h2>With a W-2 job</h2>
  <p>Wages taxed for social security count toward the same wage base first. Take a ${dollars(w.profit)} reselling profit in 2026:</p>
  <div class="table-scroll"><table>
    <thead><tr><td></td><th scope="col">No W-2 job</th><th scope="col">$${num(w.wages / 100)} of W-2 wages</th></tr></thead>
    <tbody>
      <tr><th scope="row">Social security (line 10)</th><td>${dollars(w.withoutWages.socialSecurity)}</td><td>${dollars(w.withWages.socialSecurity)}</td></tr>
      <tr><th scope="row">Medicare (line 11)</th><td>${dollars(w.withoutWages.medicare)}</td><td>${dollars(w.withWages.medicare)}</td></tr>
      <tr><th scope="row">Self-employment tax (line 12)</th><td>${dollars(w.withoutWages.tax)}</td><td>${dollars(w.withWages.tax)}</td></tr>
    </tbody>
  </table></div>
  <p class="muted">With the job, only $${num(SS_WAGE_BASE_2026 - w.wages / 100)} of the wage base is left (line 9), so only that much of the net earnings carries the 12.4%. A job paying less than that leaves room for all of a ${dollars(w.profit)} profit and changes nothing here. Above $200,000 of combined wages and self-employment income ($250,000 married filing jointly, $125,000 married filing separately), <a href="${IRS_FORM_8959}">Form 8959</a> adds 0.9% Additional Medicare Tax.</p>
  <h2>Mistakes that make it wrong</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Mistake</th><th scope="col">Why it matters</th></tr></thead>
    <tbody>
${mistakes.map(([a, b]) => `      <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <p>Selling your own clothes or furniture for less than you paid is not a business, so there is no profit and no self-employment tax on it: see <a href="${href("/personal-items-or-business")}">personal items or a business</a>. Buying to resell is a business, part time or not, and a one-owner LLC pays it the same way: see <a href="${href("/reseller-llc")}">do I need an LLC to resell?</a></p>
  <h2>Paying it during the year</h2>
  <p>No tax is withheld from payouts, so self-employment tax is part of the quarterly estimated payments. The <a href="${href("/quarterly-estimated-tax")}">quarterly estimated tax page</a> has the 2026 dates, the safe harbours and Form 2210's annualized method, which figures self-employment tax period by period for a seller whose profit comes late.</p>
  <h2>Self-employment tax in ${esc(SITE_NAME)}</h2>
  <p>The quarterly estimates page reads your Schedule C profit from your own books (imported sales less their fees, <a href="${href("/cost-of-goods-sold")}">cost of goods</a>, <a href="${href("/mileage-deduction")}">mileage</a> and expenses), takes the W-2 wages you type in against the wage base, and shows the self-employment tax for the year and in each period, with the half deducted before income tax. The profit it starts from is line 31 of the <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a>. It does not fill in Schedule SE or use the optional methods; your tax preparer or tax software does that.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "setax" })}</div>`;
  const text = `# ${title}

Reselling profit carries self-employment tax (social security and Medicare) on top of income tax, figured on Schedule SE from Schedule C profit.

## The rule

15.3% of 92.35% of Schedule C profit: 12.4% social security up to the wage base ($${num(SS_WAGE_BASE_2026)} for 2026) less W-2 social security wages, 2.9% Medicare on all. None when 92.35% of profit is under $400. Half deducted on Schedule 1. Above $200,000 ($250,000 joint) of wages plus self-employment income, 0.9% Additional Medicare Tax on Form 8959.

## 2026, single, no W-2 job

${mdList(SE_TAX_TABLE.map((r) => `Profit ${dollars(r.profit)}: net earnings ${dollars(r.netEarnings)}, self-employment tax ${dollars(r.tax)}, half deducted ${dollars(r.deduction)}`))}

## Schedule SE lines (2026 form, ${SE_FORM_URL}, read ${SE_TAX_CHECKED_ON})

${mdList(lines.map(([l, t]) => `Line ${l}: ${t}`))}

## With a W-2 job

${dollars(w.profit)} profit in 2026: no job, ${dollars(w.withoutWages.tax)} (social security ${dollars(w.withoutWages.socialSecurity)}, Medicare ${dollars(w.withoutWages.medicare)}); with $${num(w.wages / 100)} of W-2 wages, ${dollars(w.withWages.tax)} (social security ${dollars(w.withWages.socialSecurity)}, Medicare ${dollars(w.withWages.medicare)}).

## Mistakes

${mdList(mistakes.map(([a, b]) => `${a}: ${b}`))}

## In ${SITE_NAME}

The quarterly estimates page figures self-employment tax for the year and each period from the books' Schedule C profit and the W-2 wages typed in. It does not fill in Schedule SE or use the optional methods.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Self-employment tax", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /qbi-deduction: the search for "QBI deduction reseller" / "does eBay income qualify for QBI". Every figure in
// the tables is the app's own: test/qbi-deduction.test.mjs runs apps/seller-books src/shared/estimated-tax.ts
// (yearTax, bracketTax) on these profits and wages and checks it gives these cents, so this page and the app's
// quarterly estimates never disagree. Sources, read on QBI_CHECKED_ON:
//  - Rev. Proc. 2025-32, section 4.26 (2026 thresholds and phase-in ranges) and section 2.12 (the OBBBA's
//    $400 minimum and $1,000 of QBI, for tax years beginning after 2025): irs.gov/pub/irs-drop/rp-25-32.pdf.
//  - Instructions for Form 8995 (2025): what QBI includes and leaves out, the taxable-income cap, the loss
//    carryforward (line 16) and where the deduction goes (Form 1040 line 13a): irs.gov/pub/irs-pdf/i8995.pdf.
export const QBI_CHECKED_ON = "2026-12-01";
export const QBI_RP_URL = "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf";
export const QBI_8995_URL = "https://www.irs.gov/forms-pubs/about-form-8995";
export const QBI_8995_INSTRUCTIONS_URL = "https://www.irs.gov/instructions/i8995";
/** Form 8995 instructions (2025), "Purpose of Form": the cap, quoted by the test against the PDF text. */
export const QBI_CAP_QUOTE =
  "limited to 20% of your taxable income, calculated before the QBI deduction, minus net capital gain";
/** Rev. Proc. 2025-32 section 4.26, 2026, in dollars: threshold and where the phase-in range ends. */
export const QBI_2026 = {
  single: { threshold: 201750, top: 276750 },
  joint: { threshold: 403500, top: 553500 },
};
/** A single 2026 seller with no W-2 job and no other income, at several Schedule C profits (cents). */
export const QBI_TABLE = [
  { profit: 300000, qbiIncome: 278806, beforeQbi: 0, qbi: 0, saved: 0 },
  { profit: 1000000, qbiIncome: 929352, beforeQbi: 0, qbi: 0, saved: 0 },
  { profit: 2000000, qbiIncome: 1858704, beforeQbi: 248704, qbi: 49741, saved: 4974 },
  { profit: 4000000, qbiIncome: 3717409, beforeQbi: 2107409, qbi: 421482, saved: 50578 },
  { profit: 8000000, qbiIncome: 7434818, beforeQbi: 5824818, qbi: 1164964, saved: 218278 },
  { profit: 20000000, qbiIncome: 18588285, beforeQbi: 16978285, qbi: 3395657, saved: 814957 },
  { profit: 30000000, qbiIncome: 28454377, beforeQbi: 26844377, qbi: 630263, saved: 220592 },
];
/** The largest 2026 profit (cents) a single seller with no other income has no taxable income at. */
export const QBI_ZERO_UP_TO_CENTS = 1732390;
/** Side sellers with a W-2 job (single, 2026): one small enough for the $400 minimum, one ordinary. */
export const QBI_WAGES_EXAMPLES = [
  {
    profit: 150000,
    wages: 3000000,
    qbiIncome: 139403,
    beforeQbi: 1529403,
    qbi: 40000,
    saved: 4800,
  },
  {
    profit: 1000000,
    wages: 5000000,
    qbiIncome: 929352,
    beforeQbi: 4319352,
    qbi: 185870,
    saved: 22304,
  },
];

function qbiDeductionPage() {
  const path = "/qbi-deduction";
  const title = "The QBI deduction for resellers";
  const description =
    "The 20% QBI deduction on reselling profit in 2026: what counts, why small sellers often get $0, the new $400 minimum and the $201,750 line.";
  const s = QBI_2026.single;
  const j = QBI_2026.joint;
  const [small, side] = QBI_WAGES_EXAMPLES;
  const pct = (part, whole) => `${((part / whole) * 100).toFixed(1)}%`;
  const phased = QBI_TABLE[QBI_TABLE.length - 1];
  const below = QBI_TABLE[QBI_TABLE.length - 2];
  const firstPaid = QBI_TABLE.find((r) => r.qbi > 0);
  const tableRows = QBI_TABLE.map(
    (r) =>
      `      <tr><th scope="row">${dollars(r.profit)}</th><td>${dollars(r.qbiIncome)}</td><td>${dollars(r.beforeQbi)}</td><td>${dollars(r.qbi)}</td><td>${dollars(r.saved)}</td></tr>`,
  ).join("\n");
  const counts = [
    [
      "In QBI",
      "Schedule C net profit (line 31), after fees, cost of goods sold, mileage and other expenses, less the deductible half of self-employment tax, the self-employed health insurance deduction and retirement plan contributions that come from the business.",
    ],
    [
      "Not in QBI",
      "W-2 wages, interest, dividends, and capital gains, such as on a coin or stock you held as an investment.",
    ],
    [
      "Loss years",
      "A Schedule C loss is negative QBI. It is carried forward and reduces the next year's QBI (Form 8995, line 16), even though the same loss also lowered this year's income.",
    ],
  ];
  const mistakes = [
    [
      "Taking 20% of sales or of the 1099-K",
      "It is 20% of profit, after cost of goods and expenses, and after the half of self-employment tax. A seller with $20,000 of sales and $6,000 of profit starts from under $6,000.",
    ],
    [
      "Expecting it to lower self-employment tax",
      "It comes off taxable income for income tax only. Schedule SE is figured on Schedule C profit with no QBI deduction.",
    ],
    [
      "Expecting a deduction when the standard deduction already covers everything",
      "It cannot be more than 20% of taxable income before it. A seller with no other income and a profit near the standard deduction has little or nothing for it to reduce.",
    ],
    [
      "Forgetting last year's loss",
      "A reselling loss carries forward against the next year's QBI. Tax software asks for it on Form 8995; it is easy to leave blank when you change software or preparer.",
    ],
    [
      "Thinking it needs itemizing",
      "It does not. It is taken on top of the standard deduction, on Form 1040, with Form 8995 attached.",
    ],
  ];
  const faqs = [
    {
      q: "Does eBay, Poshmark or Mercari income qualify for the QBI deduction?",
      a: "Profit from a reselling business reported on Schedule C is qualified business income, whatever platform it came through. Selling goods is not one of the specified service trades (law, health, accounting, consulting and the like) that lose the deduction at high incomes. Selling your own used things for less than you paid is not a business and has no profit to count.",
    },
    {
      q: "Why is my QBI deduction $0?",
      a: `Usually because taxable income before it is $0: with no other income, the 2026 standard deduction covers a single seller's whole profit up to ${dollars(QBI_ZERO_UP_TO_CENTS)}, so there is nothing for the deduction to reduce (the table above). A loss carried from last year, or a Schedule C loss this year, does the same.`,
    },
    {
      q: "What is the $400 minimum QBI deduction?",
      a: `From 2026, anyone with at least $1,000 of QBI from a business they actively run gets at least $400 (Rev. Proc. 2025-32; both amounts are indexed after 2026). A side seller with ${dollars(small.profit)} of profit and a W-2 job has ${dollars(small.qbiIncome)} of QBI; 20% of that is ${dollars(Math.round(small.qbiIncome * 0.2))}, so the minimum lifts the deduction to ${dollars(small.qbi)}, which saves ${dollars(small.saved)} in the 12% bracket. It still cannot lower taxable income below zero.`,
    },
    {
      q: "What are the 2026 QBI income limits?",
      a: `Taxable income before the deduction of $${num(s.threshold)} ($${num(j.threshold)} married filing jointly). Below that, a reseller simply gets 20% of QBI, capped at 20% of taxable income. Above it, the deduction is limited by W-2 wages the business pays and its depreciable property, and the limit phases in fully by $${num(s.top)} ($${num(j.top)} jointly). A seller with no employees then loses most or all of it.`,
    },
    {
      q: "Which form do I use?",
      a: `Form 8995 when taxable income before the deduction is at or under the threshold, which is most resellers; Form 8995-A above it. The result goes on Form 1040 (line 13a on the 2025 form).`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Reselling profit on Schedule C is qualified business income, so up to 20% of it comes off your taxable income before income tax is figured. It is the largest deduction most sellers never see, because tax software takes it on its own. What it is worth depends less on your profit than on your other income: plenty of small sellers get nothing from it, and from 2026 some get a $400 minimum.</p>
  <h2>The rule in one line</h2>
  <p>The smaller of 20% of qualified business income and 20% of taxable income before the deduction (less net capital gain), for taxable income up to $${num(s.threshold)} in 2026 ($${num(j.threshold)} married filing jointly). It lowers income tax only, not self-employment tax, and it does not need itemizing. Form 8995 figures it.</p>
  <h2>What counts as QBI for a reseller</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col"></th><th scope="col">What</th></tr></thead>
    <tbody>
${counts.map(([a, b]) => `      <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <p class="muted">From the <a href="${QBI_8995_INSTRUCTIONS_URL}">Instructions for Form 8995</a> (2025), read ${esc(QBI_CHECKED_ON)}: the deduction is &ldquo;${esc(QBI_CAP_QUOTE)}&rdquo; (increased by qualified dividends).</p>
  <h2>What 2026 looks like at seven profits</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Schedule C profit</th><th scope="col">QBI (less half of SE tax)</th><th scope="col">Taxable income before it</th><th scope="col">QBI deduction</th><th scope="col">Income tax it saves</th></tr></thead>
    <tbody>
${tableRows}
    </tbody>
  </table></div>
  <p class="muted">A single seller, no W-2 job and no other income, standard deduction, 2026 brackets. Figured by the same function as the quarterly estimates in ${esc(SITE_NAME)}, in cents. Up to ${dollars(QBI_ZERO_UP_TO_CENTS)} of profit the standard deduction leaves no taxable income, so the deduction is $0. Above that, the cap binds on every row: with no other income, taxable income before the deduction is the QBI less the standard deduction, so the deduction is 20% of that (at ${dollars(firstPaid.profit)}, 20% of ${dollars(firstPaid.beforeQbi)}), never 20% of the whole QBI. At ${dollars(phased.profit)} taxable income is past $${num(s.threshold)}, and with no payroll the deduction falls to ${dollars(phased.qbi)} from ${dollars(below.qbi)} at ${dollars(below.profit)}.</p>
  <h2>With a W-2 job</h2>
  <p>A paycheck uses up the standard deduction, so a side seller's whole QBI counts from the first dollar:</p>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Reselling profit</th><th scope="col">W-2 wages</th><th scope="col">QBI</th><th scope="col">QBI deduction</th><th scope="col">Income tax it saves</th></tr></thead>
    <tbody>
${QBI_WAGES_EXAMPLES.map((r) => `      <tr><th scope="row">${dollars(r.profit)}</th><td>${dollars(r.wages)}</td><td>${dollars(r.qbiIncome)}</td><td>${dollars(r.qbi)}</td><td>${dollars(r.saved)}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <p class="muted">Single, 2026. The first row is the new minimum: 20% of ${dollars(small.qbiIncome)} is ${dollars(Math.round(small.qbiIncome * 0.2))}, under $400, and QBI is at least $1,000, so the deduction is $400. The second is 20% of ${dollars(side.qbiIncome)}, saving ${pct(side.saved, side.qbi)} of the deduction in the 12% bracket.</p>
  <h2>The 2026 limits</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Filing status</th><th scope="col">Plain 20% up to</th><th scope="col">Limit fully in by</th></tr></thead>
    <tbody>
      <tr><th scope="row">Single, head of household</th><td>$${num(s.threshold)}</td><td>$${num(s.top)}</td></tr>
      <tr><th scope="row">Married filing jointly</th><td>$${num(j.threshold)}</td><td>$${num(j.top)}</td></tr>
    </tbody>
  </table></div>
  <p class="muted">Taxable income before the QBI deduction, from <a href="${QBI_RP_URL}">Rev. Proc. 2025-32</a>, section 4.26, read ${esc(QBI_CHECKED_ON)} (married filing separately: $201,775 to $276,775). Above the first figure the deduction is limited to the greater of 50% of W-2 wages the business pays, or 25% of them plus 2.5% of the cost of its depreciable property; Form 8995-A works it out. A seller with employees or a lot of equipment keeps more than the table above shows. The same revenue procedure (section 2.12) sets the $400 minimum and the $1,000 of QBI it needs for tax years after 2025.</p>
  <h2>Mistakes that make it wrong</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Mistake</th><th scope="col">Why it matters</th></tr></thead>
    <tbody>
${mistakes.map(([a, b]) => `      <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <p>Every dollar of cost of goods, fees and mileage you record lowers QBI as well as profit, but the deduction never makes an expense worth leaving out: a dollar of expense takes about 20 cents off the QBI deduction and still lowers taxable income by about 80 cents, and lowers self-employment tax besides. Where the expenses come from: <a href="${href("/reseller-tax-deductions")}">reseller tax deductions</a>, <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a> and the <a href="${href("/mileage-deduction")}">mileage deduction</a>.</p>
  <h2>The QBI deduction in ${esc(SITE_NAME)}</h2>
  <p>The <a href="${href("/quarterly-estimated-tax")}">quarterly estimates page</a> projects the year from your own books (imported sales less their fees, cost of goods and mileage), takes off half of the <a href="${href("/self-employment-tax")}">self-employment tax</a> and the standard deduction, and shows the QBI deduction as its own line, figured as above, with the $400 minimum and, past the threshold, the phase-out for a business with no payroll. It says so when your income is past the threshold. It carries a loss forward too: a loss year in the app's books (or the figure from last year's Form 8995 line 16, typed in) comes off this year's QBI before the 20%, and a loss larger than this year's QBI shows what carries on to next year. The Schedule C worksheet (on screen, CSV and PDF) lists this business's Form 8995 lines 2, 3, 4 and 16, so the loss to keep for next year is written down with the rest of the year. Self-employed health insurance premiums and SEP, SIMPLE or solo 401(k) contributions, typed once on that page, come off both your income and QBI (line 2), the premiums held, as Form 7206 holds them, to the business's profit less half the self-employment tax and the contributions; the plans' own limits are left to you. It does not fill in the rest of Form 8995 or model the wage and property limit for a business with employees; your tax preparer or tax software does that.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "qbi" })}</div>`;
  const text = `# ${title}

Reselling profit on Schedule C is qualified business income (section 199A). Up to 20% of it comes off taxable income for income tax (not self-employment tax), with no need to itemize, figured on Form 8995 (${QBI_8995_URL}).

## The rule

The smaller of 20% of QBI and 20% of taxable income before the deduction less net capital gain. Plain 20% up to taxable income of $${num(s.threshold)} in 2026 ($${num(j.threshold)} married filing jointly); above it, limited by W-2 wages and depreciable property, fully by $${num(s.top)} ($${num(j.top)}). From 2026, at least $400 when QBI from an actively run business is $1,000 or more. Source: Rev. Proc. 2025-32 (${QBI_RP_URL}), sections 4.26 and 2.12, read ${QBI_CHECKED_ON}.

## What counts

${mdList(counts.map(([a, b]) => `${a}: ${b}`))}

## 2026, single, no W-2 job, no other income

${mdList(QBI_TABLE.map((r) => `Profit ${dollars(r.profit)}: QBI ${dollars(r.qbiIncome)}, taxable income before it ${dollars(r.beforeQbi)}, deduction ${dollars(r.qbi)}, income tax saved ${dollars(r.saved)}`))}

## With a W-2 job (single, 2026)

${mdList(QBI_WAGES_EXAMPLES.map((r) => `Profit ${dollars(r.profit)} and wages ${dollars(r.wages)}: QBI ${dollars(r.qbiIncome)}, deduction ${dollars(r.qbi)}, income tax saved ${dollars(r.saved)}`))}

## Mistakes

${mdList(mistakes.map(([a, b]) => `${a}: ${b}`))}

## In ${SITE_NAME}

The quarterly estimates page shows the QBI deduction as its own line in the year's projection, from the books' Schedule C profit, with the $400 minimum and the phase-out for a business with no payroll. It takes a qualified business loss carried in (Form 8995 line 3) off the year's QBI, worked out from the books' earlier years or typed from last year's line 16. The Schedule C worksheet lists this business's Form 8995 lines 2, 3, 4 and 16. It does not fill in the rest of Form 8995 or model the wage and property limit.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "QBI deduction", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

/**
 * Every expense category the app offers, in its order, with the Schedule C line it lands on (the app's
 * `EXPENSE_LINE` in schedule-c.ts, line number only; test/site.test.mjs holds the two equal) and what a
 * reseller usually files there. The examples are ordinary reseller costs, not a list of what is allowed.
 */
export const DEDUCTION_LINES = [
  {
    category: "advertising",
    line: "8",
    name: "Advertising",
    examples:
      "Promoted or boosted listings, Etsy Ads and offsite ads, paid social posts. Advertising fees read from a marketplace report land here too.",
  },
  {
    category: "commissions_fees",
    line: "10",
    name: "Commissions and fees",
    examples:
      "Marketplace selling fees, commissions, final value and per-order fees, payment processing. The fees in your imported reports land here on their own.",
  },
  {
    category: "insurance",
    line: "15",
    name: "Insurance (other than health)",
    examples: "Business insurance, or coverage for stock in storage.",
  },
  {
    category: "legal_professional",
    line: "17",
    name: "Legal and professional services",
    examples: "A tax preparer's fee for the business part of the return, a bookkeeper.",
  },
  {
    category: "office",
    line: "18",
    name: "Office expense",
    examples: "Printer ink, paper, small office items used up in the year.",
  },
  {
    category: "rent",
    line: "20b",
    name: "Rent or lease: other business property",
    examples: "A storage unit for stock, a booth or table fee at a flea market.",
  },
  {
    category: "repairs",
    line: "21",
    name: "Repairs and maintenance",
    examples: "Fixing a label printer or a clothes steamer you use for the business.",
  },
  {
    category: "supplies",
    line: "22",
    name: "Supplies",
    examples: "Poly mailers, boxes, tape, bubble wrap, hangers, cleaning supplies for stock.",
  },
  {
    category: "taxes_licenses",
    line: "23",
    name: "Taxes and licenses",
    examples:
      "A business licence or a seller's permit fee. Not income tax, and not the sales tax a marketplace collected for you.",
  },
  {
    category: "travel",
    line: "24a",
    name: "Travel",
    examples: "An overnight sourcing trip: the hotel and fares, not the miles (those are line 9).",
  },
  {
    category: "meals",
    line: "24b",
    name: "Deductible meals",
    examples:
      "Business meals, generally 50% deductible. The worksheet takes half of what you enter.",
  },
  {
    category: "utilities",
    line: "25",
    name: "Utilities",
    examples: "A separate business phone line or internet service, where it is a business cost.",
  },
  {
    category: "shipping_postage",
    line: "27a",
    name: "Other expenses: postage and labels",
    examples:
      "Shipping labels you paid for and postage. Labels bought through a marketplace and shown in its report land here on their own.",
  },
  {
    category: "software_subscriptions",
    line: "27a",
    name: "Other expenses: software and subscriptions",
    examples:
      "Crosslisting and inventory tools, a store or seller subscription on a platform, bookkeeping software.",
  },
  {
    category: "equipment",
    line: "27a",
    name: "Other expenses: equipment under the de minimis limit",
    examples:
      "A camera, label printer, scale or shelving at $2,500 or less an item, with the election statement. Over that: Form 4562 and line 13.",
  },
  {
    category: "other",
    line: "27a",
    name: "Other expenses: other",
    examples: "A business cost that fits none of the lines above.",
  },
];

function taxDeductions() {
  const path = "/reseller-tax-deductions";
  const title = "Reseller tax deductions by Schedule C line";
  const description =
    "Where resellers deduct each cost on Schedule C: fees on line 10, promoted listings on 8, mileage on 9, mailers on 22, labels on 27a, stock via cost of goods.";
  const outside = [
    [
      "Stock you buy to resell",
      `Not an expense line. Inventory goes through cost of goods sold (Part III, line 42, then line 4): its cost counts when the item sells, and what is left on December 31 waits for next year. See <a href="${href("/cost-of-goods-sold")}">cost of goods sold for resellers</a>.`,
      "Inventory goes through cost of goods sold (Part III, line 42, then line 4): its cost counts when the item sells.",
    ],
    [
      "Miles driven to source and ship",
      `Line 9, at the IRS standard mileage rate for the day each trip was driven, from a log of date, purpose and miles. See <a href="${href("/mileage-deduction")}">the mileage deduction for resellers</a>.`,
      "Line 9, at the IRS standard mileage rate, from a log of date, purpose and miles.",
    ],
    [
      "Stock stored at home",
      `Line 30, the business use of your home (the simplified method is $5 a square foot, up to 300). See <a href="${href("/home-office-and-equipment")}">home office and equipment deductions</a>.`,
      "Line 30, the business use of your home (simplified method: $5 a square foot, up to 300).",
    ],
    [
      "Equipment over $2,500 an item",
      "Depreciated, or expensed by election, on Form 4562; the result is line 13.",
      "Form 4562, then line 13.",
    ],
  ];
  const mistakes = [
    [
      "Reporting net payouts and deducting the fees too",
      "If the income you report is what landed in the bank, the fees are already out of it; deducting them again counts them twice. If you report gross sales (what the 1099-K shows), the fees are a deduction on line 10 and leaving them out overpays. Pick one; line 1 asks for gross receipts, so gross sales with the fees deducted is the usual way.",
    ],
    [
      "Deducting stock as supplies",
      "A haul from the bins is inventory, not supplies. It reaches the return through cost of goods sold as items sell, not all in the month you bought it.",
    ],
    [
      "Deducting fuel and the standard mileage rate",
      "The standard mileage rate stands in for fuel, repairs and the other running costs of the car. A seller who takes it does not also deduct the gas receipts.",
    ],
    [
      "Counting marketplace-collected sales tax as income",
      "Most states with a sales tax make the marketplace collect and pay it on your sales there. It is not your income and not your deduction; it should be out of gross receipts on both sides.",
    ],
    [
      "Putting promoted listing fees in with selling fees",
      "Both are deductible, but on different lines: promoted and boosted listings are advertising (line 8), commissions and processing are line 10. The total is the same; the return reads truer.",
    ],
    [
      "Deducting a laptop as office expense",
      "Equipment you keep is not a supply. At $2,500 or less an item it can go on line 27a under the de minimis safe harbor, with its election statement; over that it is Form 4562.",
    ],
  ];
  const faqs = [
    {
      q: "What can resellers write off on their taxes?",
      a: "The ordinary and necessary costs of the business: marketplace fees, promoted listings, shipping labels and mailers, sourcing miles, a storage unit, the space at home where stock is kept, software, equipment, and the cost of the items that sold. Each has a Schedule C line; the cost of stock is not an expense but goes through cost of goods sold as items sell. Whether a particular cost qualifies is for you or your tax preparer to decide.",
    },
    {
      q: "Are eBay, Poshmark and Mercari fees tax deductible?",
      a: "Selling fees, commissions and payment processing are a cost of selling and go on Schedule C line 10 (commissions and fees) when you report gross sales; promoted listing fees are advertising on line 8. If you report only the net payout, the fees are already out of it and are not deducted again.",
    },
    {
      q: "Can I deduct the clothes or items I buy to resell?",
      a: "Not as an expense when you buy them. Items bought to resell are inventory: their cost is deducted through cost of goods sold in the year each one sells, and what is still unsold at year end is closing inventory, carried to next year.",
    },
    {
      q: "Can I deduct shipping supplies and labels?",
      a: "Mailers, boxes and tape are supplies (line 22). Postage and shipping labels you pay for are usually listed under other expenses (line 27a). A label the buyer paid for still counts: the shipping they paid is in your gross receipts, and the label you bought is the expense.",
    },
    {
      q: `How does ${SITE_NAME} decide the line?`,
      a: `Each expense you type in, or read from a bank or card statement, has a category, and each category has one Schedule C line (equipment over $2,500 goes to Form 4562 instead). Fees from your imported marketplace reports go to line 10, or line 8 for advertising, without being typed in. Purchases that look like inventory, marketplace fees or fuel are left unticked on a statement, with the reason, so nothing is deducted twice. You can change any category.`,
    },
  ];
  const lineRows = DEDUCTION_LINES.map(
    (d) =>
      `      <tr><th scope="row">${esc(d.line)}</th><td>${esc(d.name)}</td><td>${esc(d.examples)}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">A reseller's deductions are mostly small and many: a fee on every sale, a label on every parcel, a box of mailers a month, the drive to the bins. Each one belongs on a particular line of <a href="${IRS_SCHEDULE_C}">Schedule C</a>, and the biggest cost of all, the stock itself, is not an expense line in the first place.</p>
  <h2>Expense lines, and what resellers file on each</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Line</th><th scope="col">Schedule C line</th><th scope="col">Usual reseller costs</th></tr></thead>
    <tbody>
${lineRows}
    </tbody>
  </table></div>
  <p class="muted">Line names from Schedule C (Form 1040); where a cost goes is the usual placement in the <a href="${IRS_SC_INSTRUCTIONS}">Schedule C instructions</a> and <a href="${IRS_PUB_334}">Publication 334</a>, not a ruling on your return. Lines 11 to 14, 16, 19, 20a and 26 (contract labour, depletion, interest, pensions, a vehicle lease, wages and so on) are rare for a one-person resale business and not shown.</p>
  <h2>What is not on an expense line</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Cost</th><th scope="col">Where it goes</th></tr></thead>
    <tbody>
${outside.map(([a, b]) => `      <tr><th scope="row">${esc(a)}</th><td>${b}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <h2>Mistakes that cost resellers money, or count it twice</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Mistake</th><th scope="col">Why it matters</th></tr></thead>
    <tbody>
${mistakes.map(([a, b]) => `      <tr><th scope="row">${esc(a)}</th><td>${esc(b)}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <p>Which sales tax is yours to file at all, and which the marketplace already sent, is on <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <h2>Deductions in ${esc(SITE_NAME)}</h2>
  <p>The fees come from the reports you import, not from a typed-in total: each marketplace's own fee columns are read and filed on line 10, with promoted listings on line 8 and the labels bought through the platform on line 27a. Everything else is an expense with a category, typed in or read from a bank or card statement CSV, and each category above lands on its line on the <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a>, with meals halved and equipment split at the de minimis limit. On a statement, purchases that look like inventory, marketplace fees or fuel are left unticked with the reason, so a cost already counted elsewhere is not deducted twice. A year-end expense list gives every expense with the line it landed on, for you or your preparer.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "deductions" })}</div>`;
  const text = `# ${title}

## Expense lines

${mdList(DEDUCTION_LINES.map((d) => `Line ${d.line}, ${d.name}: ${d.examples}`))}

Line names from Schedule C; placement as usual in the Schedule C instructions (${IRS_SC_INSTRUCTIONS}) and Publication 334 (${IRS_PUB_334}).

## Not on an expense line

${mdList(outside.map(([a, , c]) => `${a}: ${c}`))}

## Mistakes

${mdList(mistakes.map(([a, b]) => `${a}: ${b}`))}

## Deductions in ${SITE_NAME}

Fees read from imported marketplace reports go to line 10 (advertising to line 8, platform labels to 27a). Other expenses have a category, typed in or read from a bank or card statement; each category lands on its line; meals halved; equipment split at the de minimis limit. Statement lines that look like inventory, fees or fuel are left unticked with the reason. A year-end expense list names each expense's line.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Reseller tax deductions", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// ---------------------------------------------------------------------------------------------
// /reseller-sales-tax: who collects the sales tax on a reseller's sales, from the Streamlined Sales
// Tax Governing Board's (SSTGB) state charts and one state page. Each row below is a summary of that
// state's own answer on the SSTGB marketplace seller chart, not our reading of its law.
export const SALES_TAX_CHECKED_ON = "2026-11-28";
const SST_MARKETPLACE_SELLERS =
  "https://www.streamlinedsalestax.org/for-businesses/marketplace-sellers";
const SST_REMOTE_SELLERS =
  "https://www.streamlinedsalestax.org/for-businesses/remote-seller-faqs/remote-seller-state-guidance";
const SST_EXEMPTIONS = "https://www.streamlinedsalestax.org/for-businesses/exemptions";
const SST_STATE_CONTACTS = "https://www.streamlinedsalestax.org/contacts/state-contact-information";
const TX_MARKETPLACE = "https://comptroller.texas.gov/taxes/sales/marketplace-providers.php";
const TX_MARKETPLACE_QUOTE =
  "Marketplace providers must collect and remit state and local sales and use tax on all third-party sales.";
const SST_PHYSICAL_QUOTE =
  "If you have a physical presence in a state, you are not a Remote Seller and are generally required to register in that state regardless of the amount of sales.";
const SST_DIRECT_QUOTE =
  "A remote seller that sells through a Marketplace Facilitator and also sells products direct to its customers, is required to register to collect and remit sales tax in the state if its sales in that state meet that state's Remote Seller Threshold.";

/**
 * The SSTGB marketplace seller chart, one row per state that answers it (Illinois' row is blank).
 * `register`: does a seller who sells only through a marketplace that collects the tax have to
 * register and file? `threshold`: do marketplace sales count toward the state's remote seller threshold?
 */
export const MARKETPLACE_SELLER_STATES = [
  { state: "Alaska", register: "No", threshold: "Yes" },
  {
    state: "Arkansas",
    register:
      "No; a seller with a physical presence may want to, to buy stock for resale without paying tax",
    threshold: "No",
  },
  { state: "Georgia", register: "No", threshold: "No" },
  {
    state: "Indiana",
    register: "No, unless the seller has a physical presence in Indiana",
    threshold: "No",
  },
  { state: "Iowa", register: "No", threshold: "Yes" },
  { state: "Kansas", register: "No", threshold: "Yes" },
  {
    state: "Kentucky",
    register: "No, if the marketplace is registered and filing in Kentucky",
    threshold: "Yes",
  },
  { state: "Michigan", register: "No", threshold: "Yes" },
  {
    state: "Minnesota",
    register: "No without a physical presence in Minnesota; yes with one",
    threshold: "Yes",
  },
  {
    state: "Nebraska",
    register:
      "Yes, a remote seller over the filing threshold files, with a credit for the tax the marketplace sent",
    threshold: "Yes",
  },
  { state: "Nevada", register: "No", threshold: "Yes" },
  {
    state: "New Jersey",
    register:
      "Yes if over the economic threshold or with a physical presence, and may ask to be non-reporting (Form C-6205-ST)",
    threshold: "Yes",
  },
  { state: "North Carolina", register: "No", threshold: "Yes" },
  {
    state: "North Dakota",
    register: "No without a physical presence; yes with one",
    threshold: "No",
  },
  {
    state: "Ohio",
    register: "No, as long as the marketplace reports and collects on all of the seller's sales",
    threshold: "Yes",
  },
  {
    state: "Oklahoma",
    register: "No, even with a physical presence",
    threshold: "No, while the marketplace collects",
  },
  { state: "Pennsylvania", register: "No", threshold: "Yes" },
  { state: "Rhode Island", register: "Yes with a physical presence", threshold: "Yes" },
  { state: "South Dakota", register: "Yes", threshold: "Yes" },
  {
    state: "Tennessee",
    register: "No without a physical presence; yes with a location or physical presence",
    threshold: "No",
  },
  {
    state: "Texas",
    register:
      "No without a physical presence (with the marketplace's certification that it collects); yes with one, though stock held only in a marketplace's fulfillment center does not count",
    threshold: "No",
  },
  { state: "Utah", register: "No without a physical presence; yes with one", threshold: "No" },
  {
    state: "Vermont",
    register: "No, though Vermont use tax may be owed for physical-presence activities",
    threshold: "Yes",
  },
  { state: "Washington", register: "Yes, if the seller has nexus for B&O tax", threshold: "Yes" },
  {
    state: "West Virginia",
    register: "No without a physical presence; yes with one",
    threshold: "Yes",
  },
  { state: "Wisconsin", register: "No", threshold: "Yes" },
  { state: "Wyoming", register: "No", threshold: "No" },
];

/** Where each kind of reseller sale stands; `channels` are the app's seller-collected channels (src/shared/sales-tax.ts). */
export const SELLER_COLLECTED_SALES = [
  {
    channel: "square",
    name: "Square",
    what: "a card reader or the Square app at a market booth or flea market",
  },
  {
    channel: "paypal",
    name: "PayPal",
    what: "a buyer who paid you by PayPal off the marketplaces",
  },
  { channel: "venmo", name: "Venmo", what: "a local or Facebook Marketplace sale paid by Venmo" },
  {
    channel: "cashapp",
    name: "Cash App",
    what: "a local or Facebook Marketplace sale paid by Cash App",
  },
  {
    channel: "shopify",
    name: "Your own Shopify store",
    what: "orders on your own store (Shop channel orders aside, which Shopify collects on as a marketplace)",
  },
  {
    channel: "discogs",
    name: "Discogs",
    what: "orders shipped to US states where Discogs is not the marketplace facilitator, with the tax you set",
  },
  {
    channel: "other",
    name: "Another marketplace matched by hand",
    what: "counted as yours until you take it out, since the file does not say who collected",
  },
  {
    channel: "direct",
    name: "Sales you type in",
    what: "cash, Cash App or Zelle at a pickup or a market, with the tax you charged",
  },
];

function salesTax() {
  const path = "/reseller-sales-tax";
  const title = "Sales tax for resellers: who collects it";
  const description =
    "Marketplaces collect the sales tax on your eBay, Poshmark or Etsy sales; booth, Venmo and own-store sales are yours. A state chart, with sources.";
  const faqs = [
    {
      q: "Do I have to collect sales tax on eBay, Poshmark or Mercari sales?",
      a: "In the states with marketplace facilitator laws, the marketplace collects and sends the sales tax on the sales made through it. Texas, for one, says marketplace providers must collect and remit state and local sales and use tax on all third-party sales. Whether you still have to register and file in a state is a separate question, and the states answer it differently: see the chart on this page.",
    },
    {
      q: "Do I need a seller's permit if I only sell on marketplaces?",
      a: "It depends on the state, and usually on whether you have a physical presence there; living and storing stock in a state is the common reseller case. On the Streamlined Sales Tax Governing Board's chart, Georgia, Pennsylvania and Wisconsin say no, while Indiana, Minnesota, Texas, Utah and others say yes once the seller has a physical presence, and South Dakota and Nebraska say yes in more cases. Your own state's revenue department has the answer that counts.",
    },
    {
      q: "Do I charge sales tax at a flea market or on a Venmo sale?",
      a: "No marketplace is in the middle of those sales, so no marketplace collects. A seller with a physical presence in a state is generally required to register there whatever the amount of sales, in the SSTGB's words. Which items are taxable, and whether a one-off or occasional sale is exempt, is set by the state.",
    },
    {
      q: "Is the sales tax a marketplace collected part of my income?",
      a: `The marketplace collected it from the buyer and sent it to the state; it never was yours to keep. ${SITE_NAME} keeps it out of your sales, your profit and your Schedule C worksheet.`,
    },
    {
      q: "Can I buy inventory tax-free with a resale certificate?",
      a: "Generally a business that buys goods to resell gives its supplier an exemption (resale) certificate and keeps a copy, and the supplier does not charge sales tax. The Streamlined Sales Tax Exemption Certificate is accepted by all 24 Streamlined member states, with the state's ID number for the purchase where you are registered. Not every seller has to accept one, and not every state allows every exemption on it: check the state.",
    },
  ];
  const stateRows = MARKETPLACE_SELLER_STATES.map(
    (s) =>
      `      <tr><th scope="row">${esc(s.state)}</th><td>${esc(s.register)}</td><td>${esc(s.threshold)}</td></tr>`,
  ).join("\n");
  const sellerRows = SELLER_COLLECTED_SALES.map(
    (s) => `      <tr><th scope="row">${esc(s.name)}</th><td>${esc(s.what)}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Most of a reseller's sales tax is not theirs to handle: the marketplace collects it on every eBay, Poshmark, Mercari, Etsy or Depop sale and sends it to the state. The sales you ring up yourself are different. A Square reader at a flea market, a Venmo payment at a pickup or your own Shopify store has no marketplace in the middle, so the tax on those, and the permit, are yours.</p>
  <h2>Sales on a marketplace: the marketplace collects</h2>
  <p>Most states with a sales tax have a marketplace facilitator law (some call it a marketplace provider law), which makes the marketplace collect and send the tax on the sales it facilitates for third-party sellers. Texas puts it plainly: &ldquo;${esc(TX_MARKETPLACE_QUOTE)}&rdquo; (<a href="${TX_MARKETPLACE}">Texas Comptroller</a>). The tax a buyer paid on your eBay order was charged and sent by eBay, not by you.</p>
  <p>That leaves two questions a marketplace does not answer for you: whether you still have to register and file in your state when every sale is on a marketplace, and whether your marketplace sales count toward another state's threshold for remote sellers once you also sell direct. The <a href="${SST_MARKETPLACE_SELLERS}">Streamlined Sales Tax Governing Board</a> (SSTGB) keeps a chart of each member state's answers, and they differ:</p>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">State</th><th scope="col">Sell only on a marketplace that collects: register and file?</th><th scope="col">Marketplace sales count toward the remote seller threshold?</th></tr></thead>
    <tbody>
${stateRows}
    </tbody>
  </table></div>
  <p class="muted">Summarised from the SSTGB marketplace seller chart, read ${esc(SALES_TAX_CHECKED_ON)}; its rows were last updated by the states between June 2020 and November 2021, and Illinois' row is blank. The chart covers the Streamlined member states and a few others, so California, Florida, New York and other large states are not on it. It is general guidance, and the SSTGB says nothing in it overrides a state's own law: <a href="${SST_STATE_CONTACTS}">ask the state</a> before you rely on a row.</p>
  <p>&ldquo;Physical presence&rdquo; matters in most rows, and a reseller who lives and keeps stock in a state usually has it there. In the SSTGB's words: &ldquo;${esc(SST_PHYSICAL_QUOTE)}&rdquo; Texas is the state on the chart that says stock kept only in a marketplace's fulfillment center does not, on its own, require a remote seller to register.</p>
  <h2>Sales you ring up yourself: you collect</h2>
  <p>When a buyer pays you directly, no marketplace collects the tax. These are the reseller sales where the tax, if the state taxes the item, is yours to charge and send:</p>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Sale</th><th scope="col">Typical case</th></tr></thead>
    <tbody>
${sellerRows}
    </tbody>
  </table></div>
  <p>Selling direct into other states adds the remote seller thresholds: each state sets a level of sales (and in some, a number of transactions) above which a seller with no physical presence there must register. &ldquo;${esc(SST_DIRECT_QUOTE)}&rdquo; The SSTGB's <a href="${SST_REMOTE_SELLERS}">remote seller chart</a> lists each state's threshold; California's, for example, is total combined sales over $500,000 in the preceding or current calendar year, and Arkansas' is sales over $100,000 or 200 transactions. Whether marketplace sales count toward a threshold is the third column above.</p>
  <h2>Buying stock: resale certificates</h2>
  <p>A business that buys goods to resell can usually give its supplier an exemption certificate for resale, keep a copy, and not be charged sales tax; the tax is then collected when the item is sold to the end buyer. The <a href="${SST_EXEMPTIONS}">Streamlined Sales Tax Exemption Certificate</a> is accepted by all 24 Streamlined member states. You give the ID number of the state you are claiming the exemption in where you are registered there, a number issued by another state where you are not, and the SSTGB notes that not all states allow every exemption on the form. Do not send the certificate to the state; the supplier keeps it. This is also why the SSTGB chart's Arkansas row says a seller who only sells on marketplaces may want to register anyway.</p>
  <h2>Sales tax in ${esc(SITE_NAME)}</h2>
  <p>${esc(SITE_NAME)} reads who collected each sale's tax from where the sale came from. Tax on the marketplaces' sales (eBay, Poshmark, Mercari, Whatnot, Depop, Etsy, Amazon, TikTok Shop, and Grailed, StockX, Vinted and Reverb) is kept out of your sales, your profit and your <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a>. Tax on the sales in the second table is listed on its own as &ldquo;Sales tax you collected&rdquo;, by month and channel with quarter totals and the tax handed back on refunds, and downloads as a CSV to fill your state return from. When a <a href="${href("/1099-k")}">Form 1099-K</a> looks higher than your books, the 1099-K check adds the tax the platform collected so you can see whether that is the difference. Which items your state taxes, and whether you need a permit, it does not decide.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "salestax" })}</div>`;
  const text = `# ${title}

Marketplaces collect and send the sales tax on the sales made through them in states with marketplace facilitator laws. Texas: "${TX_MARKETPLACE_QUOTE}" (${TX_MARKETPLACE}). Sales you ring up yourself (a market booth, PayPal, Venmo, your own store) have no marketplace in the middle, so the tax and the permit are yours.

## Sell only on a marketplace that collects: register and file? Do marketplace sales count toward the remote seller threshold?

From the SSTGB marketplace seller chart (${SST_MARKETPLACE_SELLERS}), read ${SALES_TAX_CHECKED_ON}; rows last updated June 2020 to November 2021; general guidance that does not override a state's law.

${mdList(MARKETPLACE_SELLER_STATES.map((s) => `${s.state}: register: ${s.register}; counts toward threshold: ${s.threshold}`))}

"${SST_PHYSICAL_QUOTE}"

## Sales you collect on

${mdList(SELLER_COLLECTED_SALES.map((s) => `${s.name}: ${s.what}`))}

"${SST_DIRECT_QUOTE}" Thresholds by state: ${SST_REMOTE_SELLERS}.

## Resale certificates

The Streamlined Sales Tax Exemption Certificate is accepted by all 24 Streamlined member states (${SST_EXEMPTIONS}); not all states allow every exemption on it; the supplier keeps it.

## Sales tax in ${SITE_NAME}

Marketplace-collected tax is kept out of sales, profit and the Schedule C worksheet. Tax on sales you rang up yourself is listed on its own by month and channel, with quarter totals and refunds, and downloads as a CSV. It does not decide what a state taxes or whether you need a permit.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Sales tax for resellers", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

/**
 * The sell-through page's worked example: one invented reseller's quarter, in the shape the app's stock
 * report takes (apps/seller-books/src/worker/services/books/stock.ts, buildStockReport). Cents, dates
 * YYYY-MM-DD. test/site.test.mjs runs the app's own report over it and checks every figure the page shows.
 */
export const STOCK_EXAMPLE = {
  from: "2026-07-01",
  to: "2026-09-30",
  asOf: "2026-09-30",
  lots: [
    {
      id: "elm",
      name: "Estate sale lot",
      acquiredDate: "2026-08-08",
      totalCostCents: 4000,
      vendor: "Estate sale",
    },
  ],
  items: [
    {
      id: "jeans",
      title: "Denim jeans",
      lotId: null,
      source: "Thrift store",
      acquiredDate: "2026-05-10",
      costCents: 400,
      status: "sold",
      disposedDate: "2026-07-12",
    },
    {
      id: "bowl",
      title: "Glass mixing bowl",
      lotId: null,
      source: "Thrift store",
      acquiredDate: "2026-03-02",
      costCents: 300,
      status: "in_stock",
      disposedDate: null,
    },
    {
      id: "bag",
      title: "Leather handbag",
      lotId: null,
      source: "Garage sale",
      acquiredDate: "2026-06-20",
      costCents: 1200,
      status: "sold",
      disposedDate: "2026-08-01",
    },
    {
      id: "tee",
      title: "Band T-shirt",
      lotId: null,
      source: "Thrift store",
      acquiredDate: "2025-11-15",
      costCents: 200,
      status: "in_stock",
      disposedDate: null,
    },
    {
      id: "shoes",
      title: "Running shoes",
      lotId: null,
      source: "Outlet store",
      acquiredDate: "2026-07-05",
      costCents: 1500,
      status: "in_stock",
      disposedDate: null,
    },
    {
      id: "skillet",
      title: "Cast iron skillet",
      lotId: "elm",
      source: null,
      acquiredDate: "2026-08-08",
      costCents: 1000,
      status: "sold",
      disposedDate: "2026-08-20",
    },
    {
      id: "blanket",
      title: "Wool blanket",
      lotId: "elm",
      source: null,
      acquiredDate: "2026-08-08",
      costCents: 1000,
      status: "sold",
      disposedDate: "2026-09-14",
    },
    {
      id: "candles",
      title: "Brass candlesticks",
      lotId: "elm",
      source: null,
      acquiredDate: "2026-08-08",
      costCents: 1000,
      status: "in_stock",
      disposedDate: null,
    },
    {
      id: "dishes",
      title: "Stoneware dishes",
      lotId: "elm",
      source: null,
      acquiredDate: "2026-08-08",
      costCents: 1000,
      status: "in_stock",
      disposedDate: null,
    },
  ],
  // One order row per sold item, as its platform's report gave it: fees and postage as charged.
  sales: [
    {
      itemId: "jeans",
      platform: "ebay",
      kind: "order",
      date: "2026-07-12",
      itemCents: 3800,
      shippingChargedCents: 0,
      refundCents: 0,
      feesCents: 540,
      shippingLabelCents: 510,
    },
    {
      itemId: "bag",
      platform: "poshmark",
      kind: "order",
      date: "2026-08-01",
      itemCents: 6500,
      shippingChargedCents: 0,
      refundCents: 0,
      feesCents: 1300,
      shippingLabelCents: 0,
    },
    {
      itemId: "skillet",
      platform: "ebay",
      kind: "order",
      date: "2026-08-20",
      itemCents: 4500,
      shippingChargedCents: 0,
      refundCents: 0,
      feesCents: 630,
      shippingLabelCents: 920,
    },
    {
      itemId: "blanket",
      platform: "mercari",
      kind: "order",
      date: "2026-09-14",
      itemCents: 3000,
      shippingChargedCents: 0,
      refundCents: 0,
      feesCents: 300,
      shippingLabelCents: 700,
    },
  ],
};

const DAY_MS = 86_400_000;
const daysBetween = (a, b) =>
  Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
const dayBefore = (d) => new Date(Date.parse(`${d}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);
const medianOf = (v) => {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** The example's figures, by the stock report's definitions (stock.ts's header comment). */
export function stockExampleFigures(ex = STOCK_EXAMPLE) {
  const inStockOn = (i, day) =>
    i.acquiredDate <= day && (i.status === "in_stock" || i.disposedDate > day);
  const proceeds = (id) =>
    ex.sales
      .filter((s) => s.itemId === id)
      .reduce(
        (t, s) =>
          t +
          s.itemCents +
          s.shippingChargedCents -
          s.refundCents -
          s.feesCents -
          s.shippingLabelCents,
        0,
      );
  const startItems = ex.items.filter((i) => inStockOn(i, dayBefore(ex.from))).length;
  const acquiredItems = ex.items.filter(
    (i) => i.acquiredDate >= ex.from && i.acquiredDate <= ex.to,
  ).length;
  const sold = ex.items.filter(
    (i) => i.status === "sold" && i.disposedDate >= ex.from && i.disposedDate <= ex.to,
  );
  const days = sold.map((i) => daysBetween(i.acquiredDate, i.disposedDate));
  const held = ex.items.filter((i) => inStockOn(i, ex.asOf));
  const lots = ex.lots.map((l) => {
    const mine = ex.items.filter((i) => i.lotId === l.id);
    const p = mine.reduce((t, i) => t + proceeds(i.id), 0);
    const soldMine = mine.filter((i) => i.status === "sold");
    return {
      name: l.name,
      costCents: l.totalCostCents,
      items: mine.length,
      sold: soldMine.length,
      proceedsCents: p,
      paybackCents: p - l.totalCostCents,
      recoveredPercent: Math.round((p / l.totalCostCents) * 100),
      soldCostCents: soldMine.reduce((t, i) => t + i.costCents, 0),
      inStockCostCents: mine
        .filter((i) => inStockOn(i, ex.asOf))
        .reduce((t, i) => t + i.costCents, 0),
    };
  });
  return {
    startItems,
    acquiredItems,
    soldItems: sold.length,
    sellThroughPercent: Math.round((sold.length / (startItems + acquiredItems)) * 100),
    daysToSell: Object.fromEntries(sold.map((i, k) => [i.id, days[k]])),
    medianDays: medianOf(days),
    proceeds: Object.fromEntries(sold.map((i) => [i.id, proceeds(i.id)])),
    inStock: { items: held.length, costCents: held.reduce((t, i) => t + i.costCents, 0) },
    daysHeld: Object.fromEntries(held.map((i) => [i.id, daysBetween(i.acquiredDate, ex.asOf)])),
    lots,
  };
}

const cents = (c) => `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toFixed(2)}`;
const PLATFORM_NAME = new Map([
  ["ebay", "eBay"],
  ["poshmark", "Poshmark"],
  ["mercari", "Mercari"],
]);
/** "2026-07-12" → "Jul 12" (the example's year), "2025-11-15" → "Nov 15, 2025". */
const shortDate = (d) => {
  const t = new Date(`${d}T00:00:00Z`);
  const md = t.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return d.startsWith("2026") ? md : `${md}, ${d.slice(0, 4)}`;
};

function sellThrough() {
  const path = "/reseller-sell-through-rate";
  const title = "Sell-through rate for resellers: formula and example";
  const description =
    "How to work out a reseller's sell-through rate and days to sell, whether a bulk lot has paid for itself, and how old your unsold stock is: a worked example.";
  const ex = STOCK_EXAMPLE;
  const f = stockExampleFigures();
  const lot = f.lots[0];
  const lotName = (i) => (i.lotId ? ex.lots.find((l) => l.id === i.lotId).name : i.source);
  const saleOf = (id) => ex.sales.find((s) => s.itemId === id);
  const itemRows = ex.items
    .map((i) => {
      const s = saleOf(i.id);
      const sold = s
        ? `${esc(shortDate(i.disposedDate))}, ${esc(PLATFORM_NAME.get(s.platform) ?? s.platform)}`
        : `<span class="muted">unsold</span>`;
      return `      <tr><th scope="row">${esc(i.title)}</th><td>${esc(lotName(i))}</td><td class="nowrap">${esc(shortDate(i.acquiredDate))}</td><td>${cents(i.costCents)}</td><td>${sold}</td><td>${s ? cents(f.proceeds[i.id]) : ""}</td><td>${s ? f.daysToSell[i.id] : ""}</td></tr>`;
    })
    .join("\n");
  const days = Object.values(f.daysToSell).sort((a, b) => a - b);
  const faqs = [
    {
      q: "How do you calculate sell-through rate for a reseller?",
      a: `Items sold in a period divided by the items you had to sell in it: those on the shelf the day before it began plus those you bought during it. In the example on this page that is ${f.soldItems} ÷ (${f.startItems} + ${f.acquiredItems}) = ${f.sellThroughPercent}%. Items you wrote off or kept for yourself left the shelf but were not sold, so they count in the bottom of the fraction and not the top.`,
    },
    {
      q: "What is a good sell-through rate for a reseller?",
      a: "There is no one standard: it moves with the length of the period, the category and how much you bought in it, and other tools divide by different things (some count only the items bought in the period, some only listed items). The useful comparison is your own rate, figured the same way, from one quarter to the next and from one source to another.",
    },
    {
      q: "How do I know if a bulk lot was worth it?",
      a: `Add up what its items have brought in after fees and postage and set that against what the lot cost. The example's ${lot.name.toLowerCase()} cost ${cents(lot.costCents)}; two of its ${lot.items} items have brought in ${cents(lot.proceedsCents)}, so it has paid back ${lot.recoveredPercent}% of its cost with ${cents(lot.inStockCostCents)} of it still on the shelf. Expenses not tied to a sale, such as supplies and subscriptions, are not in that figure.`,
    },
    {
      q: "What happens to unsold inventory at the end of the year?",
      a: `It stays in inventory at what you paid for it: the cost of what is on the shelf on December 31 is your closing inventory on Schedule C line 41, and next year's opening inventory. It becomes a cost only when it sells, or when you write it off. See cost of goods sold for resellers. Whether and when to write an item off is a question for your tax preparer.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead"><strong>Sell-through rate = items sold in a period ÷ (items in stock the day before it began + items bought during it).</strong> If you started the quarter with ${f.startItems} items, bought ${f.acquiredItems} more and sold ${f.soldItems}, your sell-through for the quarter is ${f.soldItems} ÷ ${f.startItems + f.acquiredItems} = ${f.sellThroughPercent}%. It tells you how much of what you could have sold, you did sell. Days to sell, how old your unsold stock is, and whether a bulk lot has paid for itself answer the rest of &ldquo;is my inventory working?&rdquo;.</p>
  <h2>A worked example: one quarter</h2>
  <p>An invented reseller's third quarter of 2026, July 1 to September 30. On June 30 they had ${f.startItems} items on the shelf; they bought running shoes in July and a ${cents(lot.costCents)} estate sale lot of ${lot.items} items in August, its cost split evenly. What each sale brought in is the item price less the fees and postage on that platform's own report, before the item's cost.</p>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Item</th><th scope="col">Bought at</th><th scope="col">Bought</th><th scope="col">Cost</th><th scope="col">Sold</th><th scope="col">Brought in</th><th scope="col">Days to sell</th></tr></thead>
    <tbody>
${itemRows}
    </tbody>
  </table></div>
  <p class="muted">Items, dates and amounts are invented to show the arithmetic; the fees are only this example's, not any platform's rates. The test behind this page runs ${esc(SITE_NAME)}' own stock report over these rows and checks every figure below against it.</p>
  <h2>Sell-through rate</h2>
  <div class="worked">
    <table>
      <tbody>
        <tr><th scope="row">In stock on June 30</th><td>${f.startItems}</td></tr>
        <tr><th scope="row">Bought July to September</th><td>+${f.acquiredItems}</td></tr>
        <tr><th scope="row">Available to sell</th><td>${f.startItems + f.acquiredItems}</td></tr>
        <tr><th scope="row">Sold July to September</th><td>${f.soldItems}</td></tr>
        <tr class="total"><th scope="row">Sell-through</th><td>${f.sellThroughPercent}%</td></tr>
      </tbody>
    </table>
  </div>
  <p>Count items that left as sales only. A write-off, a donation or something you kept for yourself also left the shelf, but counting it as sold would flatter the rate. A long window always shows a higher rate than a short one, so compare a quarter with a quarter.</p>
  <h2>Days to sell</h2>
  <p>For each item sold, the sale date less the date you bought it. The example's four sales took ${days.join(", ")} days, so the median is ${f.medianDays} days. The median is the better summary for a reseller: one item that sat for a year would drag an average a long way, and the middle of the list barely moves. Splitting it by platform shows where things move fastest; splitting it by where you bought shows which sources turn over.</p>
  <h2>Has a bulk lot paid for itself?</h2>
  <p>A bin, a pallet or an estate sale haul is bought for one price, so the question is whether its sales have earned that price back yet:</p>
  <div class="worked">
    <table>
      <tbody>
        <tr><th scope="row">${esc(lot.name)}, ${lot.items} items</th><td>${cents(lot.costCents)}</td></tr>
        <tr><th scope="row">Brought in by the ${lot.sold} sold so far</th><td>${cents(lot.proceedsCents)}</td></tr>
        <tr class="total"><th scope="row">Paid back</th><td>${lot.paybackCents >= 0 ? "+" : ""}${cents(lot.paybackCents)} (${lot.recoveredPercent}% of its cost)</td></tr>
        <tr><th scope="row">Cost still on the shelf, ${lot.items - lot.sold} items</th><td>${cents(lot.inStockCostCents)}</td></tr>
      </tbody>
    </table>
  </div>
  <p>Its sales have already covered what it cost, with half its items unsold. On the books it is a little different: the ${lot.sold} sold items carry ${cents(lot.soldCostCents)} of the lot's cost as <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>, so their profit so far is ${cents(lot.proceedsCents - lot.soldCostCents)}, and the other ${cents(lot.inStockCostCents)} waits in inventory until those items sell. Both are before expenses not tied to a sale: supplies, subscriptions, ads bought separately, mileage to the sale.</p>
  <h2>How old is your unsold stock?</h2>
  <p>On September 30 the example has ${f.inStock.items} items on the shelf at a cost of ${cents(f.inStock.costCents)}. Two have sat more than six months: the band T-shirt (${f.daysHeld.tee} days) and the glass bowl (${f.daysHeld.bowl} days). Bucketing stock by days held (0 to 30, 31 to 90, 91 to 180, 181 to 365, over a year) with the cost in each bucket shows how much money is sitting still, and the oldest items are the ones to reprice, cross-list or bundle. Which to do is your call.</p>
  <p>Unsold stock is not an expense. Whatever is still on the shelf at the end of the year is your closing inventory at cost on Schedule C line 41, and next year's opening inventory; see <a href="${href("/cost-of-goods-sold")}">cost of goods sold for resellers</a>.</p>
  <h2>The stock report in ${esc(SITE_NAME)}</h2>
  <p>The stock report in ${esc(SITE_NAME)} works all of this out from your own records: the items and lots you entered or imported (from your <a href="${href("/reseller-inventory-spreadsheet")}">inventory spreadsheet</a>, for one) and the sales reports you imported from each <a href="${href("/platforms")}">platform</a>, linked to the items they sold. Pick the dates and it shows sell-through, days to sell by platform (median and mean), stock by age with the 25 items held longest, each lot's payback and the cost still in it, and profit and return on cost by where you bought. Sales tax is left out of what a sale brought in. Nothing is estimated: an item marked sold with no linked order, or with a sale date before its bought date, is named for you to fix rather than guessed at.</p>
  <h2>Questions</h2>
${faqs.map((q) => `  <h3>${esc(q.q)}</h3>\n  <p>${esc(q.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "stock" })}</div>`;
  const text = `# ${title}

Sell-through rate = items sold in a period ÷ (items in stock the day before it began + items bought during it). Only items that left as sales count as sold; write-offs and personal use do not.

## Worked example (invented)

${ex.from} to ${ex.to}: ${f.startItems} items in stock on June 30, ${f.acquiredItems} bought, ${f.soldItems} sold: sell-through ${f.sellThroughPercent}%. Days to sell ${days.join(", ")}; median ${f.medianDays}. ${lot.name} cost ${cents(lot.costCents)}; ${lot.sold} of ${lot.items} items sold brought in ${cents(lot.proceedsCents)} after fees and postage: paid back ${cents(lot.paybackCents)} (${lot.recoveredPercent}%), ${cents(lot.inStockCostCents)} of cost still on the shelf; profit on the sold items after their ${cents(lot.soldCostCents)} cost: ${cents(lot.proceedsCents - lot.soldCostCents)}. On ${ex.asOf}: ${f.inStock.items} items in stock costing ${cents(f.inStock.costCents)}.

## Definitions the stock report in ${SITE_NAME} uses

${mdList([
  "In stock on a day: bought on or before it and not yet sold, written off or taken for personal use.",
  "Days to sell: sale date minus bought date, median and mean, by platform and by source.",
  "Brought in by a sale: item price + shipping charged − refunds − fees − postage, from the platform's own report; sales tax left out.",
  "Lot payback: what the lot's sold items brought in minus the lot's cost; before expenses not tied to a sale.",
  "Stock age buckets: 0–30, 31–90, 91–180, 181–365 days, over a year, with the cost in each.",
])}

Unsold stock at year end is closing inventory at cost (Schedule C line 41), not an expense.

## Questions

${faqs.map((q) => `### ${q.q}\n\n${q.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Sell-through rate for resellers", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((q) => ({
          "@type": "Question",
          name: q.q,
          acceptedAnswer: { "@type": "Answer", text: q.a },
        })),
      },
    ],
    text,
  };
}

// The deposit check's guide page. Every figure is invented and labelled so; test/site.test.mjs runs the
// app's own reconcilePayouts (apps/seller-books/src/shared/reconcile-payouts.ts) over this example and
// checks the page's figures and findings against it.
export const DEPOSIT_EXAMPLE = {
  from: "2026-07-01",
  to: "2026-09-30",
  // What the books hold after the imports: per platform and month, as the P&L's cells. Mercari's August
  // and September reports were never imported.
  books: [
    {
      platform: "ebay",
      month: "2026-07",
      orders: 14,
      revenueCents: 61240,
      feesCents: 8130,
      postageCents: 7410,
    },
    {
      platform: "ebay",
      month: "2026-08",
      orders: 11,
      revenueCents: 48890,
      feesCents: 6420,
      postageCents: 5960,
    },
    {
      platform: "ebay",
      month: "2026-09",
      orders: 16,
      revenueCents: 70310,
      feesCents: 9280,
      postageCents: 8640,
    },
    {
      platform: "poshmark",
      month: "2026-08",
      orders: 4,
      revenueCents: 18800,
      feesCents: 3760,
      postageCents: 0,
    },
    {
      platform: "poshmark",
      month: "2026-09",
      orders: 3,
      revenueCents: 12600,
      feesCents: 2520,
      postageCents: 0,
    },
    {
      platform: "mercari",
      month: "2026-07",
      orders: 6,
      revenueCents: 21500,
      feesCents: 2150,
      postageCents: 2870,
    },
  ],
  // The statement's money-in rows (line = the CSV's line number).
  deposits: [
    { line: 3, date: "2026-07-08", description: "EBAY COMMERCE PAYOUT", amountCents: 12010 },
    { line: 6, date: "2026-07-15", description: "EBAY COMMERCE PAYOUT", amountCents: 15880 },
    { line: 8, date: "2026-07-20", description: "MERCARI INC TRANSFER", amountCents: 8200 },
    { line: 10, date: "2026-07-29", description: "EBAY COMMERCE PAYOUT", amountCents: 14200 },
    { line: 13, date: "2026-08-06", description: "MERCARI INC TRANSFER", amountCents: 7900 },
    { line: 15, date: "2026-08-07", description: "EBAY COMMERCE PAYOUT", amountCents: 10450 },
    { line: 17, date: "2026-08-12", description: "AMAZON.COM REFUND", amountCents: 2399 },
    { line: 19, date: "2026-08-19", description: "EBAY COMMERCE PAYOUT", amountCents: 13370 },
    { line: 21, date: "2026-08-24", description: "MERCARI INC TRANSFER", amountCents: 9350 },
    { line: 23, date: "2026-08-28", description: "EBAY COMMERCE PAYOUT", amountCents: 11920 },
    { line: 25, date: "2026-09-05", description: "ZELLE FROM PICKUP BUYER", amountCents: 4500 },
    { line: 27, date: "2026-09-09", description: "EBAY COMMERCE PAYOUT", amountCents: 16300 },
    { line: 29, date: "2026-09-15", description: "MERCARI INC TRANSFER", amountCents: 11200 },
    { line: 31, date: "2026-09-18", description: "EBAY COMMERCE PAYOUT", amountCents: 17440 },
    { line: 34, date: "2026-09-29", description: "EBAY COMMERCE PAYOUT", amountCents: 14980 },
  ],
  /** The Amazon refund, unticked as not a payout. */
  exclude: [17],
  platforms: ["ebay", "poshmark", "mercari", "amazon"],
  labels: { ebay: "eBay", poshmark: "Poshmark", mercari: "Mercari", amazon: "Amazon" },
};
const DEPOSIT_MATCH = {
  ebay: /\bEBAY\b/,
  mercari: /\bMERCARI\b/,
  amazon: /\bAMAZON\b/,
  poshmark: /\bPOSHMARK\b/,
};

/** The example's figures, worked here without the app; the test checks them against the app's check. */
export function depositExampleFigures(ex = DEPOSIT_EXAMPLE) {
  const months = ["2026-07", "2026-08", "2026-09"];
  const excluded = new Set(ex.exclude);
  const platformOf = (d) =>
    Object.keys(DEPOSIT_MATCH).find((p) => DEPOSIT_MATCH[p].test(d.description)) ?? null;
  const counted = ex.deposits.filter((d) => platformOf(d) && !excluded.has(d.line));
  const platforms = ["ebay", "poshmark", "mercari"].map((p) => {
    let running = 0;
    const rows = months.map((month) => {
      const cell = ex.books.find((b) => b.platform === p && b.month === month);
      const expectedCents = cell ? cell.revenueCents - cell.feesCents - cell.postageCents : 0;
      const depositsCents = counted
        .filter((d) => platformOf(d) === p && d.date.startsWith(month))
        .reduce((t, d) => t + d.amountCents, 0);
      running += expectedCents - depositsCents;
      return {
        month,
        orders: cell?.orders ?? 0,
        expectedCents,
        depositsCents,
        runningGapCents: running,
      };
    });
    const expectedCents = rows.reduce((t, r) => t + r.expectedCents, 0);
    const depositsCents = rows.reduce((t, r) => t + r.depositsCents, 0);
    const depositCount = counted.filter((d) => platformOf(d) === p).length;
    const gapCents = expectedCents - depositsCents;
    const thresholdCents = Math.max(2500, Math.round(Math.abs(expectedCents) * 0.15));
    const status =
      depositCount === 0
        ? "no_deposits"
        : Math.abs(gapCents) <= thresholdCents
          ? "matches"
          : gapCents > 0
            ? "books_ahead"
            : "deposits_ahead";
    return {
      platform: p,
      label: ex.labels[p],
      expectedCents,
      depositsCents,
      depositCount,
      gapCents,
      thresholdCents,
      status,
      months: rows,
    };
  });
  const otherDepositsCents = ex.deposits
    .filter((d) => !platformOf(d) && !excluded.has(d.line))
    .reduce((t, d) => t + d.amountCents, 0);
  return { months, platforms, otherDepositsCents };
}

function depositCheck() {
  const usdc = (c) =>
    `${c < 0 ? "−" : ""}$${(Math.abs(c) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const path = "/reconcile-payouts";
  const title = "Reconcile marketplace payouts with your bank deposits";
  const description =
    "Why a reseller's bank deposits don't match their sales, and how to check eBay, Poshmark and Mercari payouts against the books month by month: a worked example.";
  const ex = DEPOSIT_EXAMPLE;
  const f = depositExampleFigures();
  const by = Object.fromEntries(f.platforms.map((p) => [p.platform, p]));
  const { ebay, poshmark, mercari } = by;
  const monthName = (m) =>
    new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  const gap = (c) => (c === 0 ? "$0.00" : c > 0 ? `${usdc(c)} short` : `${usdc(-c)} over`);
  const STATUS = {
    matches: "Matches",
    books_ahead: "Books expect more",
    deposits_ahead: "More deposited",
    no_deposits: "No deposits found",
  };
  const monthRows = f.platforms
    .flatMap((p) =>
      p.months.map(
        (r) =>
          `      <tr><th scope="row">${esc(p.label)}, ${esc(monthName(r.month))}</th><td>${r.orders}</td><td>${usdc(r.expectedCents)}</td><td>${usdc(r.depositsCents)}</td><td>${gap(r.runningGapCents)}</td></tr>`,
      ),
    )
    .join("\n");
  const totalRows = f.platforms
    .map(
      (p) =>
        `      <tr><th scope="row">${esc(p.label)}</th><td>${usdc(p.expectedCents)}</td><td>${usdc(p.depositsCents)} (${p.depositCount})</td><td>${gap(p.gapCents)}</td><td>${STATUS[p.status]}</td></tr>`,
    )
    .join("\n");
  const ebayJul = ex.books.find((b) => b.platform === "ebay" && b.month === "2026-07");
  const mercariSep = mercari.months[2];
  const zelle = ex.deposits.find((d) => d.description.startsWith("ZELLE"));
  const refund = ex.deposits.find((d) => d.line === ex.exclude[0]);
  const faqs = [
    {
      q: "Why don't my bank deposits match my sales?",
      a: "Because a deposit is what a platform paid out, not what you sold. The platform takes its fees, and often the postage you bought through it, out of your balance first; refunds come out too; sales tax it collected from the buyer is sent on by the platform and never reaches you. And a payout lands days after the sale, so a sale near the end of a month is often paid out in the next one. Expected payout = item sales + shipping buyers paid − refunds − fees − postage, for each platform and month; that, not the sales figure, is what the deposits should add up to.",
    },
    {
      q: "How do I know if I'm missing a sales report?",
      a: `Line up your bank statement's deposits by platform and month beside what your books say each platform should have paid. A month with deposits from a platform and no sales from it in your books that month or the month before is a report you haven't imported. In the example on this page, ${mercariSep ? "September's" : "a month's"} Mercari deposit of ${usdc(mercariSep.depositsCents)} has no Mercari sales in August or September to come from.`,
    },
    {
      q: "Why are my deposits lower than my books say?",
      a: "Usually money still on the platform at the statement's end (sales not paid out yet, or a balance you left there to spend), payouts going to a different bank account or a debit card, the same report imported twice, or charges the platform billed to your card instead of taking them from the balance, which makes the books expect too much. A small gap of a few days' sales is normal.",
    },
    {
      q: "Should I report my payouts or my sales on Schedule C?",
      a: "Your books start from the sales: gross receipts, with refunds, platform fees and postage taken off as their own lines, and the cost of what sold as cost of goods. Adding up payouts mixes those together and leaves out anything still on the platform. Checking deposits against the books is how you find what the books are missing, not a replacement for them. Your tax preparer can say how your figures go on the return.",
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead"><strong>What a platform should have paid you for a month = item sales + shipping buyers paid − refunds − platform fees − postage.</strong> Set that beside the deposits on your bank statement that name the platform. A month with deposits and no sales in your books is a report you haven't imported; deposits running behind your books usually mean money still on the platform, or paid to another account. Sales tax the platform collected is left out on both sides: it never reaches you.</p>
  <h2>Why check deposits at all</h2>
  <p>Books built from each platform's sales report can only add up the reports you gave them. Forget to download Mercari for two months and nothing inside the books looks wrong: the totals are just lower. The money still landed in your bank, though, so the bank statement is the one record that can show a report is missing. Those missing sales are income on <a href="${href("/schedule-c-worksheet")}">Schedule C</a> whether or not they were imported, and a platform's <a href="${href("/1099-k")}">Form 1099-K</a> counts them too.</p>
  <h2>A worked example: one quarter</h2>
  <p>An invented reseller sells on eBay, Poshmark and Mercari and has every payout sent to one checking account. For July to September 2026 they imported eBay's report for every month, Poshmark's for August and September (they started there in August), and Mercari's for July only. Their books then expect, for July on eBay, ${usdc(ebayJul.revenueCents)} of sales and shipping less ${usdc(ebayJul.feesCents)} of fees and ${usdc(ebayJul.postageCents)} of postage: ${usdc(ebay.months[0].expectedCents)}. The bank statement for the quarter has ${ex.deposits.length} deposits.</p>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Platform, month</th><th scope="col">Orders in books</th><th scope="col">Books expect</th><th scope="col">Deposited</th><th scope="col">Running gap</th></tr></thead>
    <tbody>
${monthRows}
    </tbody>
  </table></div>
  <p class="muted">Sales, fees, deposits and the statement's wording are invented to show the arithmetic, not any platform's rates or any bank's descriptions. The running gap is what the books expect less what was deposited, from July to that month. The test behind this page runs ${esc(SITE_NAME)}' own deposit check over these rows and checks every figure and finding below against it.</p>
  <h2>For the quarter</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Platform</th><th scope="col">Books expect</th><th scope="col">Deposited (payouts)</th><th scope="col">Gap</th><th scope="col">Result</th></tr></thead>
    <tbody>
${totalRows}
    </tbody>
  </table></div>
  <h3>eBay: ${usdc(ebay.gapCents)} short, and that is fine</h3>
  <p>The books expect ${usdc(ebay.expectedCents)} and ${ebay.depositCount} payouts brought in ${usdc(ebay.depositsCents)}. A gap is only worth chasing when it is more than $25 and more than 15% of what the books expect, here ${usdc(ebay.thresholdCents)}: a payout lands days after the sale, so the end of any statement has sales not yet paid out. September's late sales arrive in October's statement.</p>
  <h3>Mercari: ${usdc(-mercari.gapCents)} more deposited than the books know about</h3>
  <p>July's ${usdc(mercari.months[0].expectedCents)} is in the books, but ${mercari.depositCount} Mercari deposits came to ${usdc(mercari.depositsCents)}. September's ${usdc(mercariSep.depositsCents)} has no Mercari sale in the books that month or the month before, so the August and September reports were never imported. August's deposits alone would not prove it, since a payout early in a month can be the last month's sales; the size of the quarter's gap does. Import both months and the gap closes to the few days' lag eBay shows.</p>
  <h3>Poshmark: ${usdc(poshmark.expectedCents)} expected and nothing deposited</h3>
  <p>The books are complete here; the money is not in this account. Either it is still on Poshmark (some sellers leave a balance to shop with), or it is paid to another bank account or card. Neither is an error in the books, but the other account's statement is the one to check.</p>
  <h2>Money in that isn't a payout</h2>
  <p>Not every deposit that names a platform is a payout. The ${usdc(refund.amountCents)} &ldquo;${esc(refund.description)}&rdquo; on ${shortDate(refund.date)} is a refund of something the reseller bought; counted as a payout, it would look like Amazon sales missing from the books. Untick it and it drops out. PayPal, Venmo and Cash App lines are the same: they can be money from friends as easily as sales.</p>
  <p>Money in that names no platform is counted apart: here ${usdc(f.otherDepositsCents)}, the &ldquo;${esc(zelle.description)}&rdquo; on ${shortDate(zelle.date)}. If that was a sale, it belongs in the books as a sale made off the marketplaces, with its item's cost. If it was a friend paying you back, it is not income. Zelle lines are also set against the sales you typed in for the month, since Zelle sends no report of its own: see <a href="${href("/zelle-taxes")}">Zelle taxes</a>.</p>
  <h2>The deposit check in ${esc(SITE_NAME)}</h2>
  <p>On the Imports page, &ldquo;Did I import everything?&rdquo; reads the CSV of the account your payouts go to (every US bank and card issuer offers one) and does this table for you: each deposit whose description names a platform is set against what your books expect from that platform, month by month, over the statement's dates, for all the <a href="${href("/platforms")}">platforms</a> you import. It names the months with deposits and no sales, the platforms whose deposits run ahead of or behind the books, and the money in that names no platform. Every matched deposit is listed so you can check it and untick any that isn't a payout. The statement is read to make the comparison and is not saved.</p>
  <p>Matching is by the platform's name in the bank's description, which banks word differently, so the list of matches is there to be read, not trusted blindly. Charges a platform bills to your card instead of taking from your balance make the books expect more than it pays out; if a platform runs short every month by about the same amount, that is the place to look.</p>
  <h2>Questions</h2>
${faqs.map((q) => `  <h3>${esc(q.q)}</h3>\n  <p>${esc(q.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "deposits" })}</div>`;
  const text = `# ${title}

Expected payout for a platform and month = item sales + shipping buyers paid − refunds − platform fees − postage. Sales tax the platform collected is left out. Compare it with the bank deposits that name that platform.

## Reading the comparison

${mdList([
  "Deposits from a platform in a month with no sales from it that month or the month before: a report not imported.",
  "Deposits ahead of the books overall: a month or a second account not imported, a payout of a balance from before the statement, or money in that is not a payout.",
  "Books ahead of deposits: money still on the platform, payouts to another account, a report imported twice, or charges billed to a card rather than taken from the balance.",
  "A gap is worth chasing above $25 and above 15% of what the books expect; payouts land days after sales.",
])}

## Worked example (invented), July to September 2026

${f.platforms.map((p) => `- ${p.label}: books expect ${usdc(p.expectedCents)}, ${p.depositCount ? `${p.depositCount} deposits of ${usdc(p.depositsCents)}` : "no deposits"}, gap ${gap(p.gapCents)}: ${STATUS[p.status]}.`).join("\n")}
- Mercari, September: ${usdc(mercariSep.depositsCents)} deposited and no Mercari sales in August or September: those reports were not imported.
- An Amazon refund of ${usdc(refund.amountCents)} was unticked as not a payout; ${usdc(f.otherDepositsCents)} of other money in (a Zelle payment) names no platform.

## Questions

${faqs.map((q) => `### ${q.q}\n\n${q.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Reconcile payouts with bank deposits", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((q) => ({
          "@type": "Question",
          name: q.q,
          acceptedAnswer: { "@type": "Answer", text: q.a },
        })),
      },
    ],
    text,
  };
}

const money = (n) => `$${n.toFixed(2)}`;

function inventorySpreadsheet() {
  const path = "/reseller-inventory-spreadsheet";
  const title = "Free reseller inventory spreadsheet (Excel)";
  const description =
    "A free Excel inventory spreadsheet for resellers: cost per item and per lot, profit per sale, days to sell, and the year's Schedule C Part III figures at cost.";
  const ex = EXAMPLE_SUMMARY;
  const imported = COLUMNS.filter((c) => c.imported).map((c) => c.header);
  const colRows = COLUMNS.map(
    (c) =>
      `      <tr><th scope="row">${esc(c.header)}</th><td>${c.kind === "formula" ? "Worked out" : "You"}</td><td>${c.imported ? "Yes" : "No"}</td><td>${esc(c.about)}</td></tr>`,
  ).join("\n");
  const summaryRows = summaryLines()
    .map(
      (l) =>
        `      <tr><th scope="row">${esc(l.label)}</th><td>${l.line ? `Line ${esc(l.line)}` : ""}</td><td>${esc(l.note)}</td></tr>`,
    )
    .join("\n");
  const exRows = [
    ["On hand January 1, at cost (line 35)", ex.onHandJan1],
    ["Bought during the year, at cost", ex.bought],
    ["Kept for yourself, at cost", -ex.kept],
    ["Purchases less items kept (line 36)", ex.line36],
    ["Sold during the year, at cost", ex.soldAtCost],
    ["Donated, at cost", ex.writtenOff],
    ["Still in stock December 31, at cost (line 41)", ex.onHandDec31],
  ];
  const faqs = [
    {
      q: "What should a reseller inventory spreadsheet track?",
      a: "For each purchase: what it is, a SKU, how many, what you paid (each, or for the whole lot), the date you bought it, and where it went: sold on a date, or kept, donated or lost on a date. Those are the facts Schedule C Part III needs at year end. Where you bought it, the platform, the sale price, fees and shipping are useful for profit per sale and are in the sheet too.",
    },
    {
      q: "How do I record a bulk lot or a bin haul?",
      a: "Put the number of items in Qty and the price you paid for the whole lot in Total Cost. The sheet counts the row at that price; Seller Books splits it evenly over the items when you import, leftover cents to the first items, so the shares add back up to what you paid. If one piece is clearly worth more, give it its own row and cost.",
    },
    {
      q: "Does the spreadsheet work in Google Sheets or Numbers?",
      a: "It is an .xlsx file built for Excel and checked by recalculating it in LibreOffice Calc. Google Sheets and Numbers open .xlsx files; check the Year summary figures against a few rows by hand after opening it there.",
    },
    {
      q: "Can I import this spreadsheet into Seller Books?",
      a: `Yes. Save the Inventory sheet as CSV and import it on the Inventory page, under "Import your sourcing sheet". It reads ${imported.join(", ")}; it shows what it found before anything is saved, and importing the same sheet again later adds only the new rows. The import is on the Free plan.`,
    },
    {
      q: "When is a spreadsheet enough?",
      a: "When you sell on one platform, a few dozen items a month, and are happy to copy each sale's price and fees in by hand. It stops being enough when sales come from several platforms, when refunds and returns need matching to items, or when you want the payouts checked against the bank and a 1099-K checked against your sales.",
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">One row per purchase: what you paid, when, and where each item went. The sheet works out profit per sale and how long things sit, and its Year summary gives the cost figures <a href="${href("/cost-of-goods-sold")}">Schedule C Part III</a> asks for. Free, no sign-up, no email.</p>
  <p><a class="button" href="${href(`/${TEMPLATE_FILE}`)}" download>Download the spreadsheet (.xlsx)</a> <a class="button ghost" href="${href(`/${EXAMPLE_FILE}`)}" download>Download the filled-in example</a></p>
  <p class="muted">Three sheets: Inventory (500 rows), Year summary and Read me. Built for Excel and checked by recalculating it in LibreOffice Calc. The example's ${EXAMPLE_ITEMS.length} rows are invented.</p>
  <h2>The columns</h2>
  <p>Shaded cells are for you; the last four columns are worked out. The "Imported" column says which ones Seller Books reads if you move the sheet into it later.</p>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Column</th><th scope="col">Filled by</th><th scope="col">Imported</th><th scope="col">What goes in it</th></tr></thead>
    <tbody>
${colRows}
    </tbody>
  </table></div>
  <h2>Lots, and items that leave without a sale</h2>
  <p>A bin haul, pallet or mystery box bought for one price goes on one row: the number of items in Qty and the price in Total Cost. An item you keep for yourself, give away, lose or throw out still left your stock, and Part III needs the year it left: set Status to ${esc(STATUSES.slice(3).join(", "))} and fill in Date Removed. Kept items come off purchases on line 36; donated and lost ones stop counting as stock on hand. The Status column offers ${esc(STATUSES.join(", "))}.</p>
  <h2>The Year summary</h2>
  <p>Type a tax year and the sheet adds up the Inventory rows for it, at cost. The line numbers are Schedule C Part III's (<a href="${IRS_PUB_334}">Publication 334</a>, chapter 6). The last row is a check that should read zero: it catches a row with both a date sold and a date removed, or a date removed with no status.</p>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Figure</th><th scope="col">Part III</th><th scope="col">What it counts</th></tr></thead>
    <tbody>
${summaryRows}
    </tbody>
  </table></div>
  <div class="worked">
    <p class="muted">The example file, for 2026 (invented rows, figures as the sheet works them out):</p>
    <table>
      <tbody>
${exRows.map(([label, v]) => `        <tr><th scope="row">${esc(label)}</th><td>${v < 0 ? "&minus;" : ""}${money(Math.abs(v))}</td></tr>`).join("\n")}
        <tr class="total"><th scope="row">Profit on the ${ex.itemsSold} items sold in 2026</th><td>${money(ex.profit)}</td></tr>
      </tbody>
    </table>
    <p class="muted">${money(ex.onHandJan1)} + ${money(ex.bought)} &minus; ${money(ex.kept)} &minus; ${money(ex.soldAtCost)} &minus; ${money(ex.writtenOff)} = ${money(ex.onHandDec31)}, so the check reads zero. The ski jacket bought in December and sold in January is in the December 31 stock, and its cost counts in 2027, the year it sold. Profit is ${money(ex.soldFor)} sold for, less ${money(ex.fees)} fees, ${money(ex.shipping)} shipping and ${money(ex.soldAtCost)} cost.</p>
  </div>
  <p>The Year summary covers stock only. Fees, supplies, miles and a storage unit are expenses on their own Schedule C lines (see <a href="${href("/reseller-tax-deductions")}">reseller tax deductions</a>), and the cost of goods sold on line 42 comes from your full records, not from a template. Check the figures with your tax preparer.</p>
  <h2>Moving the sheet into ${esc(SITE_NAME)}</h2>
  <p>With the Inventory sheet open, save it as CSV, then in ${esc(SITE_NAME)} open Inventory and use "Import your sourcing sheet". It reads ${esc(imported.join(", "))}, by column name, so the sheet can also be one you made yourself with those headings. It shows what it found and which rows it would skip, and why, before anything is saved, and importing the same sheet again adds only the new rows. Sales then come from each platform's own report and are matched to these items by SKU, which is why the SKU column is worth filling in.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "sheet", openHeading: "When the spreadsheet gets too long" })}</div>`;
  const text = `# ${title}

One row per purchase. The sheet works out profit per sale and days to sell, and a Year summary gives the Schedule C Part III cost figures (lines 35, 36 and 41). Free download, no sign-up: ${SITE_URL}/${TEMPLATE_FILE} (example: ${SITE_URL}/${EXAMPLE_FILE}).

## Columns

${mdList(COLUMNS.map((c) => `${c.header} (${c.kind === "formula" ? "worked out" : "you"}${c.imported ? ", imported by Seller Books" : ""}): ${c.about}`))}

## Year summary

${mdList(summaryLines().map((l) => `${l.label}${l.line ? ` (line ${l.line})` : ""}: ${l.note}`))}

Invented example for 2026: ${exRows.map(([l, v]) => `${l} ${money(v)}`).join("; ")}; profit on ${ex.itemsSold} sales ${money(ex.profit)}.

## Moving the sheet into ${SITE_NAME}

Save the Inventory sheet as CSV and import it on the Inventory page ("Import your sourcing sheet"). It reads ${imported.join(", ")}, shows a preview first, and a re-import adds only new rows. Sales come from marketplace reports, matched by SKU.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Reseller inventory spreadsheet", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// The alternatives a reseller weighs, with each price from a page this repository already cites
// (portfolio/monetization/bets.md, bet #5, read 2026-11-24) or a search excerpt read on COMPARE_CHECKED_ON.
// Vendor pages did not answer from the session that wrote this, so every price says where it came from
// and the page tells the reader to check the vendor's own page. Nothing here rates or ranks a rival.
export const COMPARE_CHECKED_ON = "2026-11-27";
export const ALTERNATIVES = [
  {
    name: "A spreadsheet",
    kind: "Free; you type every sale, fee and cost",
    price: "Free",
    source: null,
    fits: "A few sales a month on one platform, and you like spreadsheets.",
    watch:
      "Every fee and refund is typed or pasted by hand, and the Schedule C totals are only as right as the formulas.",
  },
  {
    name: "Seller Ledger",
    kind: "Bookkeeping app for online sellers",
    price: "$10, $20 or $50 a month (250, 1,000 or 5,000 transactions a month)",
    source: {
      label: "its Shopify App Store listing",
      url: "https://apps.shopify.com/seller-ledger",
    },
    fits: "Online sellers who want a bookkeeping app of their own rather than QuickBooks.",
    watch:
      "Check on its own pages which platforms it reads and how it handles cost per item and per lot.",
  },
  {
    name: "My Reseller Genie",
    kind: "Bookkeeping app for resellers, with platform and bank connections on its higher plans",
    price: "Entry plan around $10 a month; Basic, Premium and Ultimate plans",
    source: {
      label: "a Voolist guide",
      url: "https://www.voolist.com/blog/best-tools-to-manage-poshmark-business",
    },
    fits: "Resellers who want eBay, Poshmark and Mercari sales to arrive through a connection (its Ultimate plan, per its FAQ).",
    watch:
      "Check on its own pages which plan connects which platform, and how it handles a bulk lot's cost and sourcing miles.",
  },
  {
    name: "A2X",
    kind: "Connector that posts marketplace payouts into an accounting ledger",
    price: "From $29 a month (eBay Mini, up to 200 orders); more than one channel from $89 a month",
    source: { label: "A2X's eBay pricing page", url: "https://www.a2xaccounting.com/ebay/pricing" },
    fits: "Amazon, Shopify, eBay, Etsy or Walmart sellers who already keep books in QuickBooks Online, Xero or NetSuite.",
    watch:
      "It needs that ledger as well (a second subscription), and the price is per channel, so crosslisting to several platforms adds up.",
  },
  {
    name: "Link My Books",
    kind: "Connector that posts marketplace payouts into an accounting ledger",
    price: "About $21 to $136 a month",
    source: {
      label: "Capterra's pricing page",
      url: "https://www.capterra.com/p/184768/Link-My-Books/pricing/",
    },
    fits: "Sellers who already keep books in Xero or QuickBooks and want the payouts posted for them.",
    watch: "Like A2X, it is a layer on top of an accounting ledger, not the ledger itself.",
  },
  {
    name: "QuickBooks Solopreneur",
    kind: "General bookkeeping for one-person businesses, from a bank feed",
    price: "Not quoted here: see Intuit's own pricing",
    source: {
      label: "Intuit's QuickBooks Self-Employed to Solopreneur page",
      url: "https://quickbooks.intuit.com/r/product-update/quickbooks-self-employed-vs-quickbooks-solopreneur",
    },
    fits: "Someone whose income is mostly services, or who wants one app for every kind of self-employment.",
    watch:
      "Intuit's replacement for QuickBooks Self-Employed. A bank feed sees net payouts, not the fees inside them or what each item cost; check how it handles inventory before you rely on it for reselling.",
  },
];

function compare() {
  const path = "/compare";
  const title = "Bookkeeping software for resellers, compared";
  const description =
    "Seller Ledger, My Reseller Genie, A2X, Link My Books, QuickBooks and a spreadsheet next to Seller Books: what each is for, its price, and who it fits.";
  const paid = TIERS.map((t) => `${t.name} $${t.monthly}`).join(", ");
  const ours = {
    price: `Free for 1 platform and ${FREE_INCLUDES.find((s) => /orders/.test(s)).replace(/^Up to /, "up to ")}; paid plans ${paid} a month${launch().paidOn ? "" : " (not on sale yet)"}`,
    fits: "Resellers who source stock and sell it on one or more marketplaces, and want profit per item and a Schedule C worksheet without running QuickBooks or Xero.",
    watch:
      "It is not a general ledger: no bank feed, no invoicing, no payroll. If your accountant wants the books in QuickBooks Online, it hands them monthly journal entries to import.",
  };
  const sourceHtml = (s) => (s ? `<a href="${esc(s.url)}">${esc(s.label)}</a>` : "");
  const rows = ALTERNATIVES.map(
    (a) =>
      `      <tr><th scope="row">${esc(a.name)}</th><td>${esc(a.kind)}</td><td>${esc(a.price)}${a.source ? `<br><span class="muted">per ${sourceHtml(a.source)}</span>` : ""}</td><td>${esc(a.fits)}</td><td>${esc(a.watch)}</td></tr>`,
  ).join("\n");
  const differences = [
    [
      "It reads each platform's own report",
      `The sales, fees, shipping, refunds and the sales tax the platform collected come from the marketplace's export, not from a bank deposit, so the fees inside a payout are not lost. See <a href="${href("/platforms")}">the platforms it reads</a>.`,
      "Sales, fees, shipping, refunds and collected sales tax come from the marketplace's export, not from a bank deposit.",
    ],
    [
      "It keeps what each item cost",
      `Cost per item, a bulk lot split across its items, and stock on hand at December 31 for <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>, so profit is per sale and closing inventory is at cost.`,
      "Cost per item and per lot, and closing inventory at cost, for cost of goods sold.",
    ],
    [
      "It ends in a Schedule C worksheet",
      `Every figure lands on its line of the <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a>, with the sourcing miles priced on line 9 and the lists behind each total, for you or your preparer. It is a worksheet, not a filing.`,
      "Every figure lands on its Schedule C line, with the lists behind each total. A worksheet, not a filing.",
    ],
    [
      "It needs no second subscription",
      "No QuickBooks or Xero account is needed, and the price is by orders a month, not per channel, so crosslisting does not multiply it.",
      "No QuickBooks or Xero account needed; priced by orders a month, not per channel.",
    ],
  ];
  const faqs = [
    {
      q: "What is the best bookkeeping software for resellers?",
      a: `It depends on where your books already live. If you or your accountant keep them in QuickBooks Online or Xero, a connector such as A2X or Link My Books posts the marketplace payouts into it. If you do not, and you sell secondhand stock on several marketplaces, an app built for resellers (Seller Ledger, or ${SITE_NAME}) does the fees, cost of goods and Schedule C without a ledger behind it. With only a few sales a month, a spreadsheet is enough.`,
    },
    {
      q: "Is there an alternative to QuickBooks Self-Employed for resellers?",
      a: `Intuit replaced QuickBooks Self-Employed with QuickBooks Solopreneur. For reselling, the question to ask of any replacement is whether it sees the fees inside each payout and what each item cost; a bank feed sees neither. ${SITE_NAME} reads the platforms' own reports and keeps cost per item, and it can hand QuickBooks Online monthly journal entries if you move to it later.`,
    },
    {
      q: "Do I need A2X or Link My Books if I am not using QuickBooks or Xero?",
      a: "They are built to post payouts into an accounting ledger, so on their own they do not give you a Schedule C. Without a ledger, you would need one as well, or an app that keeps the books itself.",
    },
    {
      q: `How much does ${SITE_NAME} cost?`,
      a: `Free for one platform and up to 25 orders a month, with every report. Paid plans are ${paid} a month (two months off when paid yearly)${launch().paidOn ? "" : "; they are not on sale yet"}. See the pricing page.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Resellers end up choosing between four kinds of tool: a spreadsheet, a bookkeeping app for online sellers, a connector that posts payouts into QuickBooks or Xero, and general self-employed bookkeeping. Each is right for someone. Here is what each is built for, what it costs as listed, and where ${esc(SITE_NAME)} fits.</p>
  <h2>The options</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">Tool</th><th scope="col">What it is</th><th scope="col">Price as listed</th><th scope="col">Fits</th><th scope="col">Worth checking</th></tr></thead>
    <tbody>
      <tr><th scope="row">${esc(SITE_NAME)}</th><td>Books for resellers, from the marketplaces' own reports</td><td>${esc(ours.price)}<br><span class="muted">per <a href="${href("/pricing")}">our pricing page</a></span></td><td>${esc(ours.fits)}</td><td>${esc(ours.watch)}</td></tr>
${rows}
    </tbody>
  </table></div>
  <p class="muted">Other tools' prices are as the linked pages showed them, read through search excerpts ${esc(COMPARE_CHECKED_ON)} or in our research of 2026-11-24 (the vendors' own pages did not load for us). Prices and plans change: check each vendor's own page before you choose. Names are their owners' trademarks; no tool here endorses ${esc(SITE_NAME)}.</p>
  <h2>What ${esc(SITE_NAME)} does differently</h2>
  <div class="table-scroll"><table>
    <tbody>
${differences.map(([a, b]) => `      <tr><th scope="row">${esc(a)}</th><td>${b}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <p>Coming from Seller Ledger? <a href="${href("/seller-ledger-alternative")}">Seller Ledger and ${esc(SITE_NAME)}, side by side</a>. Coming from A2X? <a href="${href("/a2x-alternative")}">A2X and ${esc(SITE_NAME)}, side by side</a>. Coming from Link My Books? <a href="${href("/link-my-books-alternative")}">Link My Books and ${esc(SITE_NAME)}, side by side</a>. Coming from My Reseller Genie? <a href="${href("/my-reseller-genie-alternative")}">My Reseller Genie and ${esc(SITE_NAME)}, side by side</a>.</p>
  <p>If you only sell a few things a month, start with the free <a href="${href("/reseller-inventory-spreadsheet")}">reseller inventory spreadsheet</a>: its columns are the ones ${esc(SITE_NAME)} imports, so nothing is retyped if you move over.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "compare" })}</div>`;
  const text = `# ${title}

## The options

- ${SITE_NAME}: books for resellers from the marketplaces' own reports. ${ours.price}. Fits: ${ours.fits} Worth checking: ${ours.watch}
${mdList(ALTERNATIVES.map((a) => `${a.name}: ${a.kind}. ${a.price}${a.source ? ` (per ${a.source.label}, ${a.source.url})` : ""}. Fits: ${a.fits} Worth checking: ${a.watch}`))}

Other tools' prices read through search excerpts ${COMPARE_CHECKED_ON}; check each vendor's own page. No tool here endorses ${SITE_NAME}.

## What ${SITE_NAME} does differently

${mdList(differences.map(([a, , c]) => `${a}: ${c}`))}

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Compare", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// The Seller Ledger alternative page. Every fact about Seller Ledger is from a source named next to it,
// read through search excerpts on SELLER_LEDGER_CHECKED_ON (its own site and app listing did not load
// from the session). Where a source is silent, the page says "check", never "it can't".
// Tags come off until nothing changes, so no `<...>` pair survives a nested
// fragment such as `<scr<b>ipt>` (CodeQL js/incomplete-multi-character-sanitization).
export function stripTags(html) {
  let prev;
  let out = html;
  do {
    prev = out;
    out = out.replace(/<[^>]+>/g, "");
  } while (out !== prev);
  return out;
}

export const SELLER_LEDGER_CHECKED_ON = "2026-11-29";
export const SELLER_LEDGER_SOURCES = {
  listing: {
    label: "its Shopify App Store listing",
    url: "https://apps.shopify.com/seller-ledger",
  },
  poshmark: {
    label: "EcommerceBytes, 2023-10-23",
    url: "https://www.ecommercebytes.com/2023/10/23/bookkeeping-solution-now-supports-amazon-poshmark-in-addition-to-ebay-and-etsy/",
  },
  sku: {
    label: "CPA Practice Advisor, 2024-03-21",
    url: "https://www.cpapracticeadvisor.com/2024/03/21/seller-ledger-offers-new-ecommerce-accounting-option/103022/",
  },
};
/** Seller Ledger's plans as its Shopify App Store listing showed them (search excerpt). */
export const SELLER_LEDGER_PLANS = [
  { name: "Starter", monthly: 10, transactions: 250 },
  { name: "Growth", monthly: 20, transactions: 1000 },
  { name: "Professional", monthly: 50, transactions: 5000 },
];

function sellerLedgerAlternative() {
  const path = "/seller-ledger-alternative";
  const title = "A Seller Ledger alternative for resellers";
  const description = `Seller Ledger and ${SITE_NAME} side by side: what each reads, what each costs as listed, and which fits a reseller who crosslists secondhand stock.`;
  const src = SELLER_LEDGER_SOURCES;
  const a = (s) => `<a href="${esc(s.url)}">${esc(s.label)}</a>`;
  const slPlans = SELLER_LEDGER_PLANS.map(
    (p) => `${p.name} $${p.monthly} a month (up to ${num(p.transactions)} transactions a month)`,
  ).join(", ");
  const ourPlans = TIERS.map(
    (t) =>
      `${t.name} $${t.monthly} a month (about ${num(t.orders)} orders, ${t.platforms.toLowerCase()})`,
  ).join(", ");
  const notOnSale = launch().paidOn ? "" : " Paid plans are not on sale yet.";
  const platformNames = PLATFORMS.map((p) => p.name);
  const rows = [
    [
      "Price as listed",
      `${slPlans}, with a 30-day free trial, per ${a(src.listing)}.`,
      `Free for ${FREE_INCLUDES[0]} and ${FREE_INCLUDES[1].replace(/^Up to /, "up to ")}, with every report. ${ourPlans}.${notOnSale} See <a href="${href("/pricing")}">pricing</a>.`,
    ],
    [
      "Where sales come from",
      `Amazon, eBay, Etsy, PayPal, Walmart, and banks and credit cards, per ${a(src.listing)}; Poshmark was added in 2023, with Mercari then in beta, per ${a(src.poshmark)}.`,
      `Each platform's own export: ${esc(platformNames.join(", "))}, and any other marketplace by matching its columns. No bank or card feed. See <a href="${href("/platforms")}">the platforms</a>.`,
    ],
    [
      "Cost of goods",
      `An item's cost moves from inventory to cost of goods when its SKU sells, per ${a(src.sku)} and ${a(src.poshmark)}.`,
      `Cost per item, and a bulk lot's cost split across its items evenly or by what each should sell for, then stock at cost on December 31. See <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>.`,
    ],
    [
      "Sourcing miles",
      "Not covered by the sources we could read: check its own pages.",
      `A mileage log priced at the standard rate on line 9, with the vehicle questions of Schedule C Part IV. See <a href="${href("/mileage-deduction")}">the mileage deduction</a>.`,
    ],
    [
      "Did I import everything?",
      "A bank feed sees each deposit as it arrives.",
      `No bank feed, so you upload a statement and each platform's deposits are set against what the books say it should have paid. See <a href="${href("/reconcile-payouts")}">the deposit check</a>.`,
    ],
    [
      "What you hand your preparer",
      "Not covered by the sources we could read: check its own pages.",
      `A <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a> with the lists behind each line, as CSV and PDF, or monthly journal entries for QuickBooks Online.`,
    ],
  ];
  const fitsThem = [
    "You want your bank and card accounts in the same app as your sales, so business spending comes in without typing or uploading.",
    "Price matters most at your volume: its listed plans start lower than ours.",
  ];
  const fitsUs = [
    `You crosslist secondhand stock on marketplaces such as ${platformNames.slice(1, 6).join(", ")}, and want each one's fees, shipping and refunds read from its own report.`,
    "You buy in lots (a bin, a storage unit, an estate sale) and want the lot's cost spread over what each item should sell for.",
    "You drive to source and want the miles on Schedule C with the Part IV answers ready.",
    "You want to try it free on one platform without a trial clock.",
  ];
  const faqs = [
    {
      q: "Is there a free alternative to Seller Ledger?",
      a: `A spreadsheet is free, and our free reseller inventory spreadsheet uses the same columns ${SITE_NAME} imports. ${SITE_NAME} itself is free for one platform and up to 25 orders a month, with every report; Seller Ledger's listing shows a 30-day free trial on each plan.`,
    },
    {
      q: `Does ${SITE_NAME} connect to my bank like Seller Ledger?`,
      a: `No. ${SITE_NAME} reads each marketplace's own report, which carries the fees, shipping and refunds a bank deposit hides, and checks a bank statement you upload against it. If a live bank feed is what you want, Seller Ledger's listing names bank and credit card connections.`,
    },
    {
      q: `Can I move from Seller Ledger to ${SITE_NAME}?`,
      a: `Start the year (or the month) in ${SITE_NAME} from each platform's own export, which you download from the platform, not from Seller Ledger. Items still in stock go in with their cost through the sourcing-sheet import. Keep your Seller Ledger reports for the months before you moved.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Seller Ledger is a bookkeeping app for online sellers. ${esc(SITE_NAME)} is books built for resellers who source secondhand stock and sell it on several marketplaces. They overlap; here is where each one fits, from what the sources below say about Seller Ledger and what ${esc(SITE_NAME)} does.</p>
  <div class="table-scroll"><table>
    <thead><tr><td></td><th scope="col">Seller Ledger</th><th scope="col">${esc(SITE_NAME)}</th></tr></thead>
    <tbody>
${rows.map(([h, them, us]) => `      <tr><th scope="row">${esc(h)}</th><td>${them}</td><td>${us}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <p class="muted">Seller Ledger's facts were read through search excerpts of the linked pages on ${esc(SELLER_LEDGER_CHECKED_ON)} (its own site did not load for us), and two of them are news articles from 2023 and 2024. Plans and platforms change: check Seller Ledger's own pages before you choose. Seller Ledger is its owner's trademark and does not endorse ${esc(SITE_NAME)}.</p>
  <h2>Seller Ledger may fit you if</h2>
  ${list(fitsThem)}
  <h2>${esc(SITE_NAME)} may fit you if</h2>
  ${list(fitsUs)}
  <p>Weighing more tools (A2X, Link My Books, QuickBooks Solopreneur, a spreadsheet)? See <a href="${href("/compare")}">bookkeeping software for resellers, compared</a>, or <a href="${href("/a2x-alternative")}">A2X and ${esc(SITE_NAME)}, side by side</a>.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "slalt" })}</div>`;
  const strip = (s) =>
    stripTags(s)
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&");
  const text = `# ${title}

Seller Ledger is a bookkeeping app for online sellers. ${SITE_NAME} is books built for resellers who source secondhand stock and sell it on several marketplaces.

${rows.map(([h, them, us]) => `## ${h}\n\n- Seller Ledger: ${strip(them)}\n- ${SITE_NAME}: ${strip(us)}`).join("\n\n")}

Sources (search excerpts read ${SELLER_LEDGER_CHECKED_ON}): ${Object.values(src)
    .map((s) => `${s.label}, ${s.url}`)
    .join(
      "; ",
    )}. Check Seller Ledger's own pages before you choose; it does not endorse ${SITE_NAME}.

## Seller Ledger may fit you if

${mdList(fitsThem)}

## ${SITE_NAME} may fit you if

${mdList(fitsUs)}

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([
        { name: "Compare", path: "/compare" },
        { name: "Seller Ledger alternative", path },
      ]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// The A2X alternative page. A2X is a connector: it posts marketplace payouts into QuickBooks, Xero and the
// like, so it sits beside a ledger rather than replacing one. Every fact about A2X is from one of its own
// pages, read through search excerpts on A2X_CHECKED_ON (a2xaccounting.com, its help centre and its app
// listings did not load from the session). Where a source is silent the page says "check", never "it can't".
// test/a2x-alternative.test.mjs holds the page to that and to the app's own code.
export const A2X_CHECKED_ON = "2026-11-30";
export const A2X_SOURCES = {
  ebay: { label: "A2X's eBay pricing page", url: "https://www.a2xaccounting.com/ebay/pricing" },
  etsy: { label: "A2X's Etsy pricing page", url: "https://www.a2xaccounting.com/etsy/pricing" },
  multi: {
    label: "A2X's multi-channel pricing page",
    url: "https://www.a2xaccounting.com/multi-channel/pricing",
  },
  cogs: {
    label: "A2X's cost of goods sold page",
    url: "https://www.a2xaccounting.com/solutions/cost-of-goods-sold",
  },
};
/** A2X's entry plans as its own pricing pages showed them (search excerpts). */
export const A2X_PLANS = [
  { name: "Mini (eBay)", monthly: 29, orders: 200, channels: 1 },
  { name: "Multi 1K", monthly: 89, orders: 1000, channels: 2 },
];

function a2xAlternative() {
  const path = "/a2x-alternative";
  const title = "An A2X alternative for resellers";
  const description = `A2X posts payouts into QuickBooks or Xero; ${SITE_NAME} keeps a reseller's books and Schedule C itself. Prices as listed, and who each fits.`;
  const src = A2X_SOURCES;
  const a = (s) => `<a href="${esc(s.url)}">${esc(s.label)}</a>`;
  const [mini, multi] = A2X_PLANS;
  const ourPlans = TIERS.map(
    (t) =>
      `${t.name} $${t.monthly} a month (about ${num(t.orders)} orders, ${t.platforms.toLowerCase()})`,
  ).join(", ");
  const notOnSale = launch().paidOn ? "" : " Paid plans are not on sale yet.";
  const platformNames = PLATFORMS.map((p) => p.name);
  const rows = [
    [
      "What it is",
      "A connector: it summarises each marketplace payout and posts it to an accounting ledger, which you keep (and pay for) separately.",
      `Books for resellers in one app: sales, fees, cost of goods, mileage and a Schedule C worksheet, with no ledger needed behind it.`,
    ],
    [
      "Price as listed",
      `${mini.name} $${mini.monthly} a month for up to ${num(mini.orders)} orders a month on ${mini.channels} eBay seller account, with 3 months of history and no cost of goods, per ${a(src.ebay)}; selling on more than one channel starts at ${multi.name} $${multi.monthly} a month, for up to ${num(multi.orders)} combined orders across up to ${multi.channels} channels, per ${a(src.multi)}. Plus the ledger's own subscription.`,
      `Free for ${FREE_INCLUDES[0]} and ${FREE_INCLUDES[1].replace(/^Up to /, "up to ")}, with every report. ${ourPlans}.${notOnSale} See <a href="${href("/pricing")}">pricing</a>.`,
    ],
    [
      "Where sales come from",
      `Its cost of goods page names Shopify, Amazon, eBay, Etsy and Walmart, per ${a(src.cogs)}. For Poshmark, Mercari, Whatnot or Depop, the sources we could read are silent: check its own pages.`,
      `Each platform's own export: ${esc(platformNames.join(", "))}, and any other marketplace by matching its columns. See <a href="${href("/platforms")}">the platforms</a>.`,
    ],
    [
      "Cost of goods",
      `Posts cost of goods to QuickBooks and Xero from the cost per SKU, per ${a(src.cogs)}; on Etsy it needs the Basic plan or above, per ${a(src.etsy)}.`,
      `Cost per item, a bulk lot's cost split across its items evenly or by what each should sell for, and stock at cost on December 31, on every plan, free included. See <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>.`,
    ],
    [
      "Sourcing miles",
      "Not covered by the sources we could read: check its own pages (a ledger usually keeps them).",
      `A mileage log priced at the standard rate on line 9, with the vehicle questions of Schedule C Part IV. See <a href="${href("/mileage-deduction")}">the mileage deduction</a>.`,
    ],
    [
      "If your accountant uses QuickBooks Online",
      "It posts there itself, through its connection.",
      "It writes one summary journal entry per platform per month (sales, shipping, refunds, ads, fees, postage, optional cost of goods, and the net to a clearing account) as a CSV for QuickBooks Online's journal-entry import. A file you import, not a live connection.",
    ],
    [
      "What you hand your preparer",
      "The ledger's own reports, once the payouts are posted.",
      `A <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a> with the lists behind each line, as CSV and PDF, or the QuickBooks Online journal entries above.`,
    ],
  ];
  const fitsThem = [
    "Your books already live in QuickBooks Online or Xero (or your accountant's do), and you want every payout posted there without typing.",
    "You sell mostly on Shopify or Amazon, at a volume where having every payout posted into a full ledger is worth a second subscription.",
    "You need inventory, bank feeds, invoicing or payroll in one ledger, which A2X feeds and we do not replace.",
  ];
  const fitsUs = [
    `You crosslist secondhand stock on marketplaces such as ${platformNames.slice(1, 6).join(", ")}, and want each one's fees, shipping and refunds read from its own report.`,
    "You file a Schedule C and have no QuickBooks or Xero subscription, and do not want one just to have something to post payouts into.",
    "You buy in lots (a bin, a storage unit, an estate sale) and want the lot's cost spread over what each item should sell for.",
    "You want to try it free on one platform, cost of goods included, without a trial clock.",
  ];
  const faqs = [
    {
      q: "Do I need QuickBooks or Xero to use A2X?",
      a: `A2X posts payouts into an accounting ledger, so you need one (its own pages name QuickBooks and Xero for cost of goods). ${SITE_NAME} needs no ledger: it keeps the books and ends in a Schedule C worksheet.`,
    },
    {
      q: "Is there a cheaper alternative to A2X for a small reseller?",
      a: `A2X's eBay Mini plan is listed at $29 a month for up to 200 orders on one eBay account, before the ledger's own subscription. ${SITE_NAME} is free for one platform and up to 25 orders a month, and its paid plans are ${TIERS.map((t) => `$${t.monthly}`).join(", ")} a month by orders, not per channel${launch().paidOn ? "" : " (not on sale yet)"}. Compare at your own volume: above a few thousand orders a month on Shopify or Amazon, a connector into a full ledger may be the better tool.`,
    },
    {
      q: `Can I use ${SITE_NAME} and still give my accountant QuickBooks entries?`,
      a: `Yes. ${SITE_NAME} writes a summary journal entry per platform per month as a CSV for QuickBooks Online's journal-entry import, the same summary-posting approach connectors use. The accounts must exist in QuickBooks before the import.`,
    },
    {
      q: `Can I move from A2X to ${SITE_NAME}?`,
      a: `Start the year (or the month) in ${SITE_NAME} from each platform's own export, downloaded from the platform. Items still in stock go in with their cost through the sourcing-sheet import. Your ledger keeps the months A2X already posted.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">A2X posts each marketplace payout into QuickBooks, Xero or another ledger. ${esc(SITE_NAME)} is the books themselves, built for resellers who source secondhand stock and sell it on several marketplaces. Which you want depends on whether you run a ledger already. Here is where each fits, from what A2X's own pages say and what ${esc(SITE_NAME)} does.</p>
  <div class="table-scroll"><table>
    <thead><tr><td></td><th scope="col">A2X</th><th scope="col">${esc(SITE_NAME)}</th></tr></thead>
    <tbody>
${rows.map(([h, them, us]) => `      <tr><th scope="row">${esc(h)}</th><td>${them}</td><td>${us}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <p class="muted">A2X's facts were read through search excerpts of the linked pages on ${esc(A2X_CHECKED_ON)} (its site did not load for us), so we quote only its entry plans; higher tiers exist. Plans and channels change: check A2X's own pages before you choose. A2X is its owner's trademark and does not endorse ${esc(SITE_NAME)}.</p>
  <h2>A2X may fit you if</h2>
  ${list(fitsThem)}
  <h2>${esc(SITE_NAME)} may fit you if</h2>
  ${list(fitsUs)}
  <p>Weighing more tools (Seller Ledger, Link My Books, QuickBooks Solopreneur, a spreadsheet)? See <a href="${href("/compare")}">bookkeeping software for resellers, compared</a>, <a href="${href("/seller-ledger-alternative")}">Seller Ledger and ${esc(SITE_NAME)}, side by side</a>, or <a href="${href("/link-my-books-alternative")}">Link My Books and ${esc(SITE_NAME)}, side by side</a>.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "a2xalt" })}</div>`;
  const strip = (s) =>
    stripTags(s)
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&");
  const text = `# ${title}

A2X posts each marketplace payout into QuickBooks, Xero or another ledger. ${SITE_NAME} is the books themselves, built for resellers who source secondhand stock and sell it on several marketplaces.

${rows.map(([h, them, us]) => `## ${h}\n\n- A2X: ${strip(them)}\n- ${SITE_NAME}: ${strip(us)}`).join("\n\n")}

Sources (search excerpts read ${A2X_CHECKED_ON}): ${Object.values(src)
    .map((s) => `${s.label}, ${s.url}`)
    .join("; ")}. Check A2X's own pages before you choose; it does not endorse ${SITE_NAME}.

## A2X may fit you if

${mdList(fitsThem)}

## ${SITE_NAME} may fit you if

${mdList(fitsUs)}

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([
        { name: "Compare", path: "/compare" },
        { name: "A2X alternative", path },
      ]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// The My Reseller Genie alternative page. Every fact about My Reseller Genie is from a source named next to
// it, read through search excerpts on MRG_CHECKED_ON (its own pages did not load from the session). The
// excerpts disagreed on its dollar prices, so the page quotes only the third-party entry figure the pricing
// doc already cites and sends the reader to its pricing page. Where a source is silent the page says
// "check", never "it can't". test/my-reseller-genie-alternative.test.mjs holds the page to that.
export const MRG_CHECKED_ON = "2026-11-30";
export const MRG_SOURCES = {
  faq: { label: "its FAQ", url: "https://www.myresellergenie.com/faqs" },
  integrations: {
    label: "its platform integrations page",
    url: "https://www.myresellergenie.com/selling-platform-integrations",
  },
  guide: {
    label: "a Voolist guide",
    url: "https://www.voolist.com/blog/best-tools-to-manage-poshmark-business",
  },
};

function myResellerGenieAlternative() {
  const path = "/my-reseller-genie-alternative";
  const title = "A My Reseller Genie alternative for resellers";
  const description = `My Reseller Genie and ${SITE_NAME} side by side: how each gets your sales in, what each costs, and which fits a reseller who crosslists and buys in lots.`;
  const src = MRG_SOURCES;
  const a = (s) => `<a href="${esc(s.url)}">${esc(s.label)}</a>`;
  const ourPlans = TIERS.map(
    (t) =>
      `${t.name} $${t.monthly} a month (about ${num(t.orders)} orders, ${t.platforms.toLowerCase()})`,
  ).join(", ");
  const notOnSale = launch().paidOn ? "" : " Paid plans are not on sale yet.";
  const platformNames = PLATFORMS.map((p) => p.name);
  const beyond = [
    "Amazon",
    "Shopify",
    "TikTok Shop",
    "Square",
    "Venmo",
    "Cash App",
    "StockX",
    "Reverb",
  ].filter((n) => platformNames.includes(n));
  const rows = [
    [
      "Plans",
      `Three plans, Basic, Premium and Ultimate; Basic is described as fitting hobby sellers who need little accounting automation, per ${a(src.faq)}. An entry plan around $10 a month, per ${a(src.guide)}. The excerpts we read disagreed on today's prices, so check its pricing page.`,
      `Free for ${FREE_INCLUDES[0]} and ${FREE_INCLUDES[1].replace(/^Up to /, "up to ")}, with every report. ${ourPlans}.${notOnSale} See <a href="${href("/pricing")}">pricing</a>.`,
    ],
    [
      "How sales get in",
      `A connection to the platforms: eBay, Poshmark and Mercari on the Ultimate plan, per ${a(src.faq)} and ${a(src.integrations)}; its top tier also connects Whatnot, Etsy, Depop and Vinted, per ${a(src.guide)}.`,
      `You download each platform's own report and upload it, on every plan: ${esc(platformNames.join(", "))}, and any other marketplace by matching its columns. No live connection. See <a href="${href("/platforms")}">the platforms</a>.`,
    ],
    [
      "Bank, card and PayPal",
      `Bank, PayPal and credit card connections on the middle and top plans, per ${a(src.faq)}.`,
      `No bank feed. You upload a PayPal, Venmo or Cash App activity file or a bank statement; expenses are sorted to Schedule C lines and each platform's deposits are checked against what the books say it paid. See <a href="${href("/reconcile-payouts")}">the deposit check</a>.`,
    ],
    [
      "Cost of a bulk lot",
      "Not covered by the sources we could read: check its own pages.",
      `A lot's price (a bin, a storage unit, a pallet) split across its items evenly or by what each should sell for, and stock at cost on December 31. See <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>.`,
    ],
    [
      "Sourcing miles",
      "Not covered by the sources we could read: check its own pages.",
      `A mileage log priced at the standard rate on line 9, with the vehicle questions of Schedule C Part IV. See <a href="${href("/mileage-deduction")}">the mileage deduction</a>.`,
    ],
    [
      "What you hand your preparer",
      "Not covered by the sources we could read: check its own pages.",
      `A <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a> with the lists behind each line, as CSV and PDF, or monthly journal entries for QuickBooks Online.`,
    ],
  ];
  const fitsThem = [
    "You want eBay, Poshmark and Mercari sales to arrive through a connection rather than by downloading a report each month.",
    "You want bank, card and PayPal accounts connected in the same app.",
    "Price matters most at your volume: its entry plan, as the guide lists it, starts lower than our paid plans.",
  ];
  const fitsUs = [
    `You sell on platforms the sources we read do not name for it, such as ${beyond.join(", ")}, alongside the usual resale apps.`,
    "You buy in lots (a bin, a storage unit, an estate sale) and want the lot's cost spread over what each item should sell for.",
    "You drive to source and want the miles on Schedule C with the Part IV answers ready.",
    "You want to try it free on one platform with every report, without a trial clock.",
  ];
  const faqs = [
    {
      q: "Is there a free alternative to My Reseller Genie?",
      a: `A spreadsheet is free, and our free reseller inventory spreadsheet uses the same columns ${SITE_NAME} imports. ${SITE_NAME} itself is free for one platform and up to 25 orders a month, with every report, including the Schedule C worksheet.`,
    },
    {
      q: `Does ${SITE_NAME} connect to eBay and Poshmark like My Reseller Genie?`,
      a: `No. ${SITE_NAME} reads the report each platform lets you download (eBay's transaction report, Poshmark's sales report and so on), which carries the fees, shipping and refunds. It takes a minute a platform each month instead of none. If a live connection is what you want, My Reseller Genie's FAQ puts its eBay, Poshmark and Mercari integration on the Ultimate plan.`,
    },
    {
      q: `Can I move from My Reseller Genie to ${SITE_NAME}?`,
      a: `Start the year (or the month) in ${SITE_NAME} from each platform's own export, downloaded from the platform. Items still in stock go in with their cost through the sourcing-sheet import. Keep your My Reseller Genie reports for the months before you moved.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">My Reseller Genie is bookkeeping software for resellers. So is ${esc(SITE_NAME)}. The main difference is how your sales get in: a live connection there, each platform's own report here. Here is where each one fits, from what the sources below say about My Reseller Genie and what ${esc(SITE_NAME)} does.</p>
  <div class="table-scroll"><table>
    <thead><tr><td></td><th scope="col">My Reseller Genie</th><th scope="col">${esc(SITE_NAME)}</th></tr></thead>
    <tbody>
${rows.map(([h, them, us]) => `      <tr><th scope="row">${esc(h)}</th><td>${them}</td><td>${us}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <p class="muted">My Reseller Genie's facts were read through search excerpts of the linked pages on ${esc(MRG_CHECKED_ON)} (its own site did not load for us), and one source is a third-party guide. Plans and integrations change: check My Reseller Genie's own pages before you choose. My Reseller Genie is its owner's trademark and does not endorse ${esc(SITE_NAME)}.</p>
  <h2>My Reseller Genie may fit you if</h2>
  ${list(fitsThem)}
  <h2>${esc(SITE_NAME)} may fit you if</h2>
  ${list(fitsUs)}
  <p>Weighing more tools? See <a href="${href("/compare")}">bookkeeping software for resellers, compared</a>, <a href="${href("/seller-ledger-alternative")}">Seller Ledger and ${esc(SITE_NAME)}, side by side</a>, or <a href="${href("/a2x-alternative")}">A2X and ${esc(SITE_NAME)}, side by side</a>.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "mrgalt" })}</div>`;
  const strip = (s) =>
    stripTags(s)
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&");
  const text = `# ${title}

My Reseller Genie is bookkeeping software for resellers. So is ${SITE_NAME}. The main difference is how your sales get in: a live connection there, each platform's own report here.

${rows.map(([h, them, us]) => `## ${h}\n\n- My Reseller Genie: ${strip(them)}\n- ${SITE_NAME}: ${strip(us)}`).join("\n\n")}

Sources (search excerpts read ${MRG_CHECKED_ON}): ${Object.values(src)
    .map((s) => `${s.label}, ${s.url}`)
    .join(
      "; ",
    )}. Check My Reseller Genie's own pages before you choose; it does not endorse ${SITE_NAME}.

## My Reseller Genie may fit you if

${mdList(fitsThem)}

## ${SITE_NAME} may fit you if

${mdList(fitsUs)}

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([
        { name: "Compare", path: "/compare" },
        { name: "My Reseller Genie alternative", path },
      ]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// The Link My Books alternative page. Link My Books, like A2X, is a connector: it summarises each marketplace
// settlement and posts it to Xero or QuickBooks, so it sits beside a ledger rather than replacing one. Its own
// site did not load from the session (linkmybooks.com is outside the session's network), so every fact is from
// search excerpts of the linked pages, read on LMB_CHECKED_ON: its pricing page, two help-centre articles and
// Capterra's pricing listing (the same source as the /compare row). The excerpts disagree on order caps per
// tier, so the page quotes only the price range and the channels per plan, and says to check. Where a source is
// silent the page says "check", never "it can't". test/link-my-books-alternative.test.mjs holds the page to
// that and to the app's own code.
export const LMB_CHECKED_ON = "2026-11-30";
export const LMB_SOURCES = {
  pricing: { label: "Link My Books' pricing page", url: "https://linkmybooks.com/pricing" },
  channels: {
    label: "its help article on connecting several sales channels",
    url: "https://help.linkmybooks.com/en/articles/8063564-can-i-have-multiple-sales-channels-connected-to-link-my-books",
  },
  cogs: {
    label: "its help article on the cost of goods sold feature",
    url: "https://help.linkmybooks.com/en/articles/2570701-how-to-use-the-cost-of-goods-sold-feature",
  },
  capterra: {
    label: "Capterra's pricing page",
    url: "https://www.capterra.com/p/184768/Link-My-Books/pricing/",
  },
};
/** The price range Capterra lists, and the channels per plan from Link My Books' help centre. */
export const LMB_PRICE = { from: 21, to: 136 };
export const LMB_CHANNELS = [
  { plan: "Lite", channels: 1 },
  { plan: "Plus", channels: 2 },
  { plan: "Pro", channels: 5 },
  { plan: "Premium", channels: 10 },
];

function linkMyBooksAlternative() {
  const path = "/link-my-books-alternative";
  const title = "A Link My Books alternative for resellers";
  const description = `Link My Books posts marketplace payouts into Xero or QuickBooks; ${SITE_NAME} keeps a reseller's books and Schedule C itself. Prices, and who each fits.`;
  const src = LMB_SOURCES;
  const a = (s) => `<a href="${esc(s.url)}">${esc(s.label)}</a>`;
  const ourPlans = TIERS.map(
    (t) =>
      `${t.name} $${t.monthly} a month (about ${num(t.orders)} orders, ${t.platforms.toLowerCase()})`,
  ).join(", ");
  const notOnSale = launch().paidOn ? "" : " Paid plans are not on sale yet.";
  const platformNames = PLATFORMS.map((p) => p.name);
  const channelPlans = LMB_CHANNELS.map(
    (c) => `${c.plan} ${c.channels} channel${c.channels === 1 ? "" : "s"}`,
  ).join(", ");
  const rows = [
    [
      "What it is",
      `A connector: it summarises each marketplace settlement and posts it to Xero or QuickBooks, which you keep (and pay for) separately, per ${a(src.pricing)}.`,
      "Books for resellers in one app: sales, fees, cost of goods, mileage and a Schedule C worksheet, with no ledger needed behind it.",
    ],
    [
      "Price as listed",
      `About $${LMB_PRICE.from} to $${LMB_PRICE.to} a month by order volume, per ${a(src.capterra)}; its own pricing page quotes US dollars, pounds and Australian dollars, before VAT. Plus the ledger's own subscription.`,
      `Free for ${FREE_INCLUDES[0]} and ${FREE_INCLUDES[1].replace(/^Up to /, "up to ")}, with every report. ${ourPlans}.${notOnSale} See <a href="${href("/pricing")}">pricing</a>.`,
    ],
    [
      "How many platforms",
      `By plan: ${channelPlans}, per ${a(src.channels)}.`,
      `By plan too, with every platform's own export read the same way: see <a href="${href("/pricing")}">pricing</a>.`,
    ],
    [
      "Where sales come from",
      `Its pricing page names Amazon, eBay, Shopify and Etsy, per ${a(src.pricing)}. For Poshmark, Mercari, Whatnot or Depop, the sources we could read are silent: check its own pages.`,
      `Each platform's own export: ${esc(platformNames.join(", "))}, and any other marketplace by matching its columns. See <a href="${href("/platforms")}">the platforms</a>.`,
    ],
    [
      "Cost of goods",
      `Records the cost of the units sold in each settlement as a bill that moves them from an inventory asset account to cost of goods in the ledger, switched on per channel, per ${a(src.cogs)}. Which plans include it: check its own pages.`,
      `Cost per item, a bulk lot's cost split across its items evenly or by what each should sell for, and stock at cost on December 31, on every plan, free included. See <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>.`,
    ],
    [
      "Sourcing miles",
      "Not covered by the sources we could read: check its own pages (a ledger usually keeps them).",
      `A mileage log priced at the standard rate on line 9, with the vehicle questions of Schedule C Part IV. See <a href="${href("/mileage-deduction")}">the mileage deduction</a>.`,
    ],
    [
      "If your accountant uses QuickBooks Online",
      "It posts there itself, through its connection.",
      "It writes one summary journal entry per platform per month (sales, shipping, refunds, ads, fees, postage, optional cost of goods, and the net to a clearing account) as a CSV for QuickBooks Online's journal-entry import. A file you import, not a live connection.",
    ],
    [
      "What you hand your preparer",
      "The ledger's own reports, once the settlements are posted.",
      `A <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a> with the lists behind each line, as CSV and PDF, or the QuickBooks Online journal entries above.`,
    ],
  ];
  const fitsThem = [
    "Your books already live in Xero or QuickBooks (or your accountant's do), and you want every settlement posted there without typing.",
    "You sell mostly on Amazon, eBay, Shopify or Etsy, new stock with a cost per SKU, and keep inventory in the ledger.",
    "You sell from the UK or Australia as well as the US and want one connector priced in your own currency.",
  ];
  const fitsUs = [
    `You crosslist secondhand stock on marketplaces such as ${platformNames.slice(1, 6).join(", ")}, and want each one's fees, shipping and refunds read from its own report.`,
    "You file a Schedule C and have no Xero or QuickBooks subscription, and do not want one just to have something to post payouts into.",
    "You buy in lots (a bin, a storage unit, an estate sale) and want the lot's cost spread over what each item should sell for, not one cost per SKU.",
    "You want to try it free on one platform, cost of goods included, without a trial clock.",
  ];
  const faqs = [
    {
      q: "Do I need Xero or QuickBooks to use Link My Books?",
      a: `Yes: Link My Books posts each settlement into Xero or QuickBooks, so you keep one of them as well. ${SITE_NAME} needs no ledger: it keeps the books and ends in a Schedule C worksheet.`,
    },
    {
      q: "Is there a cheaper alternative to Link My Books for a small reseller?",
      a: `Capterra lists Link My Books at about $${LMB_PRICE.from} to $${LMB_PRICE.to} a month, before the ledger's own subscription. ${SITE_NAME} is free for one platform and up to 25 orders a month, and its paid plans are ${TIERS.map((t) => `$${t.monthly}`).join(", ")} a month${launch().paidOn ? "" : " (not on sale yet)"}. Compare at your own volume, with the ledger counted in: if you need Xero or QuickBooks anyway, a connector into it may be the better tool.`,
    },
    {
      q: "Link My Books or A2X?",
      a: `Both are connectors into a ledger. If you are choosing between them, you already run (or want) Xero or QuickBooks; compare their own pages for your channels and volume. If you do not, see where ${SITE_NAME} fits on this page and on the A2X one.`,
    },
    {
      q: `Can I move from Link My Books to ${SITE_NAME}?`,
      a: `Start the year (or the month) in ${SITE_NAME} from each platform's own export, downloaded from the platform. Items still in stock go in with their cost through the sourcing-sheet import. Your ledger keeps the months Link My Books already posted.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Link My Books posts each marketplace settlement into Xero or QuickBooks. ${esc(SITE_NAME)} is the books themselves, built for resellers who source secondhand stock and sell it on several marketplaces. Which you want depends on whether you run a ledger already. Here is where each fits, from what Link My Books' own pages say and what ${esc(SITE_NAME)} does.</p>
  <div class="table-scroll"><table>
    <thead><tr><td></td><th scope="col">Link My Books</th><th scope="col">${esc(SITE_NAME)}</th></tr></thead>
    <tbody>
${rows.map(([h, them, us]) => `      <tr><th scope="row">${esc(h)}</th><td>${them}</td><td>${us}</td></tr>`).join("\n")}
    </tbody>
  </table></div>
  <p class="muted">Link My Books' facts were read through search excerpts of the linked pages on ${esc(LMB_CHECKED_ON)} (its site did not load for us). The excerpts disagree on how many orders each tier covers, so we quote only the price range and the channels per plan. Plans change: check Link My Books' own pages before you choose. Link My Books is its owner's trademark and does not endorse ${esc(SITE_NAME)}.</p>
  <h2>Link My Books may fit you if</h2>
  ${list(fitsThem)}
  <h2>${esc(SITE_NAME)} may fit you if</h2>
  ${list(fitsUs)}
  <p>Weighing more tools? See <a href="${href("/compare")}">bookkeeping software for resellers, compared</a>, <a href="${href("/a2x-alternative")}">A2X and ${esc(SITE_NAME)}, side by side</a>, or <a href="${href("/seller-ledger-alternative")}">Seller Ledger and ${esc(SITE_NAME)}, side by side</a>.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "lmbalt" })}</div>`;
  const strip = (s) =>
    stripTags(s)
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, "&");
  const text = `# ${title}

Link My Books posts each marketplace settlement into Xero or QuickBooks. ${SITE_NAME} is the books themselves, built for resellers who source secondhand stock and sell it on several marketplaces.

${rows.map(([h, them, us]) => `## ${h}\n\n- Link My Books: ${strip(them)}\n- ${SITE_NAME}: ${strip(us)}`).join("\n\n")}

Sources (search excerpts read ${LMB_CHECKED_ON}): ${Object.values(src)
    .map((s) => `${s.label}, ${s.url}`)
    .join(
      "; ",
    )}. Check Link My Books' own pages before you choose; it does not endorse ${SITE_NAME}.

## Link My Books may fit you if

${mdList(fitsThem)}

## ${SITE_NAME} may fit you if

${mdList(fitsUs)}

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([
        { name: "Compare", path: "/compare" },
        { name: "Link My Books alternative", path },
      ]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /ticket-resale-taxes: the searches ticket sellers make ("do I pay taxes on StubHub sales?", "1099-K for
// season tickets", "cost basis of season tickets"). No ticket site's own help page could be read from the build
// environment on 2026-11-30 (StubHub's US help desk did not load; its other pages still name the old $600
// line, which this site never repeats), so nothing from a ticket site is quoted and no fee rate is stated: the
// fees in both examples are invented. The rules are the IRS pages the personal-items page already cites
// (fees in the basis, a personal loss does not offset a gain, more than a year is long-term), the $20,000 and
// 200 transactions line from the general 1099-K FAQs, and Treas. Reg. 1.61-6's "equitably apportioned" for a
// package's cost split over its games. Both examples are invented and labelled so.
// test/ticket-resale-taxes.test.mjs splits the season through the app's own allocateLotCost and runs the
// broker's year through its buildScheduleC; apps/seller-books/test/unit/mapped-import.test.ts imports the
// broker's sales file (test/fixtures/ticket-resale-sales.csv) through the column-mapped importer.
export const TICKETS_CHECKED_ON = "2026-11-30";
/** One invented season: a ten-game package for two seats; four games' pairs sold on a resale site. */
export const SEASON_EXAMPLE = {
  packageCents: 240000,
  games: 10,
  seats: 2,
  heldDays: "under a year",
  sold: [
    { game: 3, priceCents: 40000, feeCents: 6000 },
    { game: 5, priceCents: 20000, feeCents: 3000 },
    { game: 7, priceCents: 58000, feeCents: 8700 },
    { game: 9, priceCents: 30000, feeCents: 4500 },
  ],
};
/** The season worked here without the app: each game's even share, each sale's gain or loss, and the totals. */
export function seasonLines(ex = SEASON_EXAMPLE) {
  const perGame = Math.floor(ex.packageCents / ex.games);
  const rows = ex.sold.map((s) => {
    const proceeds = s.priceCents - s.feeCents;
    return { ...s, basisCents: perGame, proceedsCents: proceeds, gainCents: proceeds - perGame };
  });
  const sum = (f) => rows.reduce((a, r) => a + f(r), 0);
  return {
    perGameCents: perGame,
    rows,
    grossCents: sum((r) => r.priceCents),
    gainsCents: sum((r) => Math.max(0, r.gainCents)),
    lossesCents: sum((r) => Math.max(0, -r.gainCents)),
  };
}
/**
 * One invented broker's 2026, cut to five purchases: the sales file is apps/seller-books/test/fixtures/
 * ticket-resale-sales.csv (the cancelled show is skipped by the import and its tickets were refunded by the
 * site); `item` is the stock the seller entered, with the app's statuses.
 */
export const BROKER_YEAR = 2026;
export const BROKER_EXAMPLE = [
  {
    id: "T-701",
    title: "2 tickets, spring concert",
    acquiredDate: "2026-01-20",
    costCents: 22000,
    status: "sold",
    disposedDate: "2026-03-03",
    priceCents: 36000,
    feeCents: 5400,
    payoutCents: 30600,
  },
  {
    id: "T-702",
    title: "4 tickets, home opener",
    acquiredDate: "2026-02-14",
    costCents: 32000,
    status: "sold",
    disposedDate: "2026-05-08",
    priceCents: 28000,
    feeCents: 4200,
    payoutCents: 23800,
  },
  {
    id: "T-704",
    title: "2 tickets, playoff game",
    acquiredDate: "2026-09-30",
    costCents: 40000,
    status: "sold",
    disposedDate: "2026-10-22",
    priceCents: 90000,
    feeCents: 13500,
    payoutCents: 76500,
  },
  {
    id: "X-1",
    title: "2 tickets, August game, never sold",
    acquiredDate: "2026-06-01",
    costCents: 15000,
    status: "written_off",
    disposedDate: "2026-08-09",
    priceCents: null,
    feeCents: null,
    payoutCents: null,
  },
  {
    id: "H-1",
    title: "2 tickets, January 2027 game, still held",
    acquiredDate: "2026-12-05",
    costCents: 18000,
    status: "in_stock",
    disposedDate: null,
    priceCents: null,
    feeCents: null,
    payoutCents: null,
  },
];
/** The broker's Schedule C lines, worked the way the app's worksheet works them; `marked: false` leaves the expired pair in stock. */
export function brokerLines(items = BROKER_EXAMPLE, { marked = true } = {}) {
  const rows = marked
    ? items
    : items.map((i) =>
        i.status === "written_off" ? { ...i, status: "in_stock", disposedDate: null } : i,
      );
  const sum = (xs, f) => xs.reduce((a, r) => a + f(r), 0);
  const sold = rows.filter((r) => r.status === "sold");
  const line1 = sum(sold, (r) => r.priceCents);
  const line10 = sum(sold, (r) => r.feeCents);
  const line36 = sum(rows, (r) => r.costCents);
  const line41 = sum(
    rows.filter((r) => r.status === "in_stock"),
    (r) => r.costCents,
  );
  const line42 = line36 - line41;
  return {
    line1,
    line10,
    line35: 0,
    line36,
    line40: line36,
    line41,
    line42,
    payouts: sum(sold, (r) => r.payoutCents),
    profit: line1 - line42 - line10,
  };
}

function ticketResaleTaxes() {
  const path = "/ticket-resale-taxes";
  const title = "Ticket resale taxes: StubHub and season tickets";
  const description =
    "Do you pay tax on tickets resold on StubHub or SeatGeek? Season seats you couldn't use, a gain or a loss, a 1099-K, and when reselling tickets is a business.";
  const cents = (c) => `$${(c / 100).toFixed(2)}`;
  const ex = SEASON_EXAMPLE;
  const S = seasonLines(ex);
  const B = brokerLines();
  const U = brokerLines(BROKER_EXAMPLE, { marked: false });
  const expired = BROKER_EXAMPLE.find((i) => i.status === "written_off");
  const held = BROKER_EXAMPLE.find((i) => i.status === "in_stock");
  const faqs = [
    {
      q: "Do I have to pay taxes on tickets I sold on StubHub?",
      a: `It depends on what you paid and why you bought them. Tickets you bought to go to yourself and sold for less than you paid: no tax, and the loss is not deductible. Sold for more: the difference after the site's fees is a capital gain. Tickets bought in order to resell them, as a regular thing: business income on Schedule C, with what the tickets cost you deducted as cost of goods sold. The same answer holds on SeatGeek, Vivid Seats, Ticketmaster's resale or any other site.`,
    },
    {
      q: "Will StubHub send me a 1099-K?",
      a: `A ticket site that pays sellers can send a Form 1099-K. Federal reporting starts when its payments to you are over $20,000 and more than 200 transactions, some states are lower, and a site may send one below the line. The form shows the gross amount of the sales, before the site's fees, and it never knows what you paid for the tickets, so it is not what you owe. Some sites pay through PayPal; then the form may come from PayPal instead. A form or no form, the rules above are the same.`,
    },
    {
      q: "What is the cost basis of one game from a season ticket package?",
      a: `The package's cost spread over the games it covers. The tax regulation on income from dealings in property says that when part of a property is sold, its cost is "${REG_161_6_QUOTE}" of it. For games of the same kind an even split per game is the plain way to do that; if the package mixes priced-up games with ordinary ones, a split by what each game's seats were worth is closer. Parking passes and fees in the package are part of the cost. Keep the invoice.`,
    },
    {
      q: "Can I deduct the games I lost money on against the ones I made money on?",
      a: "Not when the seats were yours to use. A loss on a personal item is not deductible and does not offset a gain on another one, so each game sold at a gain counts on its own. If you resell tickets as a business, the losing pairs are just low-profit sales: their cost is in cost of goods sold like everything else.",
    },
    {
      q: "What happens to tickets I couldn't sell before the event?",
      a: `For a business, they are stock that became worthless on the day of the event. Mark them as written off so they leave year-end inventory: their cost then stays in cost of goods sold. Left in stock, they sit in line 41 at what they cost and the profit reads too high. For your own seats, an unused game is not a loss you can deduct.`,
    },
    {
      q: "Do I need a business to resell tickets?",
      a: `Whether ticket reselling is a business is decided on all the facts, as with any selling: whether you run it like one with complete books, do it regularly, depend on the income, and have made a profit. Some states and cities also have their own rules on reselling tickets, and some ask resellers to register or collect tax on admissions; that is state law, not something ${SITE_NAME} decides. Ask a tax professional if you are not sure which side you are on.`,
    },
  ];
  const seasonRows = S.rows
    .map(
      (r) =>
        `        <tr><th scope="row">Game ${r.game}</th><td>${cents(r.priceCents)}</td><td>${cents(r.feeCents)}</td><td>${cents(r.proceedsCents)}</td><td>${cents(r.basisCents)}</td><td>${r.gainCents >= 0 ? cents(r.gainCents) : `(${cents(-r.gainCents)}) not deductible`}</td></tr>`,
    )
    .join("\n");
  const brokerRows = BROKER_EXAMPLE.map(
    (i) =>
      `        <tr><th scope="row">${esc(i.title)}</th><td>${cents(i.costCents)}</td><td>${i.priceCents == null ? "&mdash;" : cents(i.priceCents)}</td><td>${i.feeCents == null ? "&mdash;" : cents(i.feeCents)}</td><td>${esc(i.status === "sold" ? "sold" : i.status === "written_off" ? "expired: written off" : "in stock at year end")}</td></tr>`,
  ).join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">A ticket sold on StubHub or SeatGeek is taxed like anything else you sell: by what you paid for it and why you bought it, not by the site or by a tax form. Three cases cover almost every seller.</p>
  <h2>Three kinds of ticket seller</h2>
  <ul>
    <li><strong>Your own seats, sold for less than you paid</strong> (you couldn't go, the team slumped): not income, and the loss is not deductible.</li>
    <li><strong>Your own seats, sold for more than you paid</strong> (a playoff run, a sold-out tour): a capital gain, on Form 8949 and Schedule D, short-term if you held the tickets a year or less. The IRS's <a href="${IRS_1099K_IN_ERROR}">guidance on 1099-Ks</a> says to count the selling and payment fees in your basis, and that a loss on another personal item does not reduce a gain.</li>
    <li><strong>Tickets bought to resell, as a regular thing</strong>: business income on <a href="${href("/schedule-c-worksheet")}">Schedule C</a>: every sale's price on line 1, the site's fees on line 10, and what the tickets cost you through <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>. This is the side ${esc(SITE_NAME)} keeps the books for.</li>
  </ul>
  <p>Which one you are is a judgment on all the facts (<a href="${href("/personal-items-or-business")}">personal items or a business</a> has the IRS's factors). A season ticket holder who sells the games they can't make is usually the first two; someone who buys seats on release to sell them on is the third.</p>
  <h2>Season tickets: one game's cost</h2>
  <p>A season package is one purchase that covers many games, so the first question is what one game cost. The regulation on gains from dealings in property says that when part of a property is sold, the cost is <a href="${REG_161_6_URL}">&ldquo;${esc(REG_161_6_QUOTE)}&rdquo;</a> of it. For games of the same kind, the plain split is even. One invented season: a ${ex.games}-game package for ${ex.seats} seats at ${cents(ex.packageCents)}, so each game's pair cost ${cents(S.perGameCents)}. Four games' pairs were sold:</p>
  <div class="worked">
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Pair sold</th><th scope="col">Price</th><th scope="col">Site's fee</th><th scope="col">Proceeds</th><th scope="col">Cost</th><th scope="col">Gain</th></tr></thead>
      <tbody>
${seasonRows}
        <tr class="total"><th scope="row">Short-term gain to report</th><td></td><td></td><td></td><td></td><td>${cents(S.gainsCents)}</td></tr>
      </tbody>
    </table></div>
    <p class="muted">The ${cents(S.lossesCents)} lost on game 5 is not deducted and does not reduce the ${cents(S.gainsCents)}. A form from the site would count ${cents(S.grossCents)}: the gross of the four sales, before fees, with nothing about the ${cents(S.perGameCents * S.rows.length)} the seats cost. The fees in this example are invented; read your own on each sale.</p>
  </div>
  <p>The six games kept and attended are not a loss: what you paid to watch a game is a personal cost. If you bought the package mostly to resell it, the answer moves toward the business case below; that call is yours or your preparer's.</p>
  <h2>A ticket broker's year</h2>
  <p>For someone who resells tickets as a business, each purchase is stock. One invented broker's 2026, cut down to five purchases:</p>
  <div class="worked">
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Tickets</th><th scope="col">Cost</th><th scope="col">Sold for</th><th scope="col">Site's fee</th><th scope="col">At year end</th></tr></thead>
      <tbody>
${brokerRows}
      </tbody>
    </table></div>
    <table>
      <tbody>
        <tr><th scope="row">Line 1, gross sales</th><td>${cents(B.line1)}</td></tr>
        <tr><th scope="row">Line 36, purchases</th><td>${cents(B.line36)}</td></tr>
        <tr><th scope="row">Line 41, inventory at year end</th><td>${cents(B.line41)}</td></tr>
        <tr><th scope="row">Line 42, cost of goods sold</th><td>${cents(B.line42)}</td></tr>
        <tr><th scope="row">Line 10, the site's fees</th><td>${cents(B.line10)}</td></tr>
        <tr class="total"><th scope="row">Profit before other costs</th><td>${cents(B.profit)}</td></tr>
      </tbody>
    </table>
  </div>
  <p>The home-opener pairs sold for less than they cost; for a business that is not a separate loss to argue about, just a sale whose cost is in line 42 with the rest. The ${cents(expired.costCents)} pair that never sold expired on the day of the game: marked as written off, it leaves inventory and its cost stays in cost of goods sold. Left in stock by mistake, line 41 would read ${cents(U.line41)} and the profit ${cents(U.profit)}, ${cents(U.profit - B.profit)} too high. The ${cents(held.costCents)} of tickets for a game next January are real stock and stay in line 41 until they sell. A show cancelled before it happened is no sale at all: the import skips the cancelled order, and tickets you bought for it and got refunded are not a purchase: take that item out of stock rather than writing it off. More on stock that never sells in <a href="${href("/unsold-inventory")}">unsold, donated or damaged inventory</a>.</p>
  <h2>Ticket sales in ${esc(SITE_NAME)}</h2>
  <p>${esc(SITE_NAME)} has no ticket site's report built in. Download your sales as CSV from the site's seller account (or keep a sheet of them), and on the Imports page choose &ldquo;Another marketplace&rdquo; and say once which column is the date, the price, the fee and the payout; the choice is saved for the next file, and a cancelled order is skipped. Enter each purchase as an item with what it cost, a whole season as one lot split over its games, and link it to its sale so its cost moves to cost of goods sold. If the site sends a 1099-K, the <a href="${href("/1099-k")}">1099-K check</a> sets box 1a against the sales you imported from it. ${esc(SITE_NAME)} is not affiliated with StubHub, SeatGeek, Vivid Seats or Ticketmaster.</p>
  <h2>Sales tax and local rules</h2>
  <p>Some states tax admissions, and some cities and states set their own rules on reselling tickets, including who collects the tax on a resale and whether a reseller registers. None of that is a federal income tax question and ${esc(SITE_NAME)} does not decide it: the file you match may hold tax the site collected, and the app shows any tax column you match as yours to file unless you take it out. See <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a> and your state's revenue department.</p>
  <p class="muted">Rules from the IRS pages linked here and on <a href="${href("/personal-items-or-business")}">personal items or a business</a>, and the eCFR text of Treas. Reg. 1.61-6, as of ${esc(TICKETS_CHECKED_ON)}. No ticket site's own help page could be read when this was written, so no ticket site's wording or fee rate is given here. Both examples are invented.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "tickets" })}</div>`;
  const text = `# ${title}

A ticket sold on StubHub or SeatGeek is taxed by what you paid and why you bought it, not by the site or a tax form.

## Three kinds of ticket seller

${mdList([
  "Your own seats sold for less than you paid: not income; the loss is not deductible.",
  `Your own seats sold for more: a capital gain (Form 8949, Schedule D), short-term if held a year or less; fees count in basis; a personal loss does not offset it (${IRS_1099K_IN_ERROR}).`,
  "Tickets bought to resell, regularly: Schedule C; price on line 1, fees on line 10, ticket cost through cost of goods sold.",
])}

## Season tickets: one game's cost

Treas. Reg. 1.61-6 (${REG_161_6_URL}): cost "${REG_161_6_QUOTE}". Invented season: ${ex.games} games, ${ex.seats} seats, ${cents(ex.packageCents)}; ${cents(S.perGameCents)} per game's pair.

${mdList(S.rows.map((r) => `Game ${r.game}: price ${cents(r.priceCents)}, fee ${cents(r.feeCents)}, proceeds ${cents(r.proceedsCents)}, cost ${cents(r.basisCents)}, ${r.gainCents >= 0 ? `gain ${cents(r.gainCents)}` : `loss ${cents(-r.gainCents)}, not deductible`}.`))}

Short-term gain: ${cents(S.gainsCents)}. A form from the site would count ${cents(S.grossCents)}, gross before fees.

## A ticket broker's year

Invented 2026: ${BROKER_EXAMPLE.map((i) => `${i.title}, cost ${cents(i.costCents)}${i.priceCents == null ? "" : `, sold ${cents(i.priceCents)}, fee ${cents(i.feeCents)}`}`).join("; ")}.

Line 1 ${cents(B.line1)}; line 36 ${cents(B.line36)}; line 41 ${cents(B.line41)}; line 42 ${cents(B.line42)}; line 10 ${cents(B.line10)}; profit before other costs ${cents(B.profit)}. The expired pair marked written off; left in stock, line 41 reads ${cents(U.line41)} and profit ${cents(U.profit)}.

## In ${SITE_NAME}

Ticket sales import through "Another marketplace" with the columns matched once; a season is one lot split over its games; the 1099-K check compares the site's form with the books. Not affiliated with StubHub, SeatGeek, Vivid Seats or Ticketmaster. Admissions tax and resale rules are state and local law. Checked ${TICKETS_CHECKED_ON}; no ticket site's own page quoted; both examples invented.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Ticket resale taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /thrift-flipping-taxes: the searches thrift flippers make ("thrift flipping taxes", "do I have to pay taxes
// on thrift flipping", "can I deduct mileage to thrift stores"). What sets them apart from other sellers: one
// register receipt covers a haul of unrelated pieces, some of a haul ends up in their own closet, and the
// driving to stores is a large share of their costs. No new outside source: the haul split is the
// storage-unit page's rule (Treas. Reg. § 1.61-6(a)), records are Publication 583 as quoted on the cost of
// goods page, the closet piece is Publication 334 as quoted on the unsold-inventory page, and the miles are
// priced at the IRS rates copied from the app (MILEAGE_RATES). Nothing from a thrift chain is quoted and no
// marketplace fee rate is stated: the fees in the year are invented amounts. test/thrift-flipping-taxes.test.mjs
// runs the year through the app's own allocateLotCost, priceMileage and buildScheduleC.
export const THRIFT_YEAR = 2026;
/** One invented thrift flipper's 2026, cut down: two hauls, one piece bought alone, four sourcing trips. */
export const THRIFT_EXAMPLE = {
  lots: [
    {
      id: "haul",
      title: "Thrift store haul, one receipt",
      date: "2026-03-14",
      totalCents: 4620,
      items: [
        {
          id: "denim",
          title: "Denim jacket",
          expectedCents: 6000,
          sold: { date: "2026-04-02", cents: 5800, feeCents: 754, labelCents: 0 },
        },
        {
          id: "boots",
          title: "Leather boots",
          expectedCents: 4500,
          sold: { date: "2026-05-10", cents: 4200, feeCents: 546, labelCents: 899 },
        },
        { id: "sweater", title: "Wool sweater", expectedCents: 3000 },
        {
          id: "tee",
          title: "Band tee",
          expectedCents: 2000,
          sold: { date: "2026-06-21", cents: 2400, feeCents: 312, labelCents: 0 },
        },
        { id: "flannel", title: "Flannel shirt", expectedCents: 1500, kept: "2026-03-20" },
      ],
    },
    {
      id: "bins",
      title: "Bins trip, paid by the pound",
      date: "2026-08-22",
      totalCents: 3150,
      items: [
        {
          id: "pyrex",
          title: "Pyrex mixing bowl",
          expectedCents: 3500,
          sold: { date: "2026-09-05", cents: 3200, feeCents: 416, labelCents: 1045 },
        },
        { id: "blouse", title: "Silk blouse", expectedCents: 1800 },
        {
          id: "kids",
          title: "Kids' snow jacket",
          expectedCents: 1500,
          sold: { date: "2026-11-02", cents: 1400, feeCents: 182, labelCents: 0 },
        },
        { id: "scarf", title: "Vintage scarf", expectedCents: 1200 },
      ],
    },
  ],
  singles: [
    {
      id: "bag",
      title: "Leather bag, bought on its own",
      date: "2026-10-03",
      costCents: 1299,
      sold: { date: "2026-10-20", cents: 6500, feeCents: 845, labelCents: 0 },
    },
  ],
  trips: [
    { date: "2026-03-14", miles: 18.4, purpose: "Three thrift stores, the haul" },
    { date: "2026-05-02", miles: 12, purpose: "Two thrift stores, nothing bought" },
    { date: "2026-08-22", miles: 22.6, purpose: "The bins outlet" },
    { date: "2026-10-03", miles: 9.5, purpose: "One thrift store, the bag" },
  ],
  suppliesCents: 1840,
};

/** Each trip at the IRS rate in force on its date, rounded once on the total, as the app's priceMileage does. */
export function thriftMileage(trips = THRIFT_EXAMPLE.trips) {
  const byRate = [];
  let raw = 0;
  for (const t of trips) {
    const r = MILEAGE_RATES.find((p) => t.date >= p.from && t.date <= p.to);
    let g = byRate.find((b) => b.from === r.from);
    if (!g) {
      g = { from: r.from, to: r.to, cents: r.cents, miles: 0 };
      byRate.push(g);
    }
    g.miles = Math.round((g.miles + t.miles) * 10) / 10;
    raw += t.miles * r.cents;
  }
  return {
    miles: byRate.reduce((s, g) => Math.round((s + g.miles) * 10) / 10, 0),
    byRate,
    cents: Math.round(raw),
  };
}

/** Every item with its cost (a lot's share by expected price, or its own) and what happened to it. */
export function thriftItems(ex = THRIFT_EXAMPLE) {
  const out = [];
  for (const lot of ex.lots) {
    const shares = splitLot(lot.totalCents, lot.items, lot.split ?? "value");
    for (const i of lot.items) {
      out.push({
        ...i,
        lot: lot.id,
        acquiredDate: lot.date,
        costCents: shares.find((s) => s.id === i.id).cents,
      });
    }
  }
  for (const s of ex.singles) out.push({ ...s, lot: null, acquiredDate: s.date });
  return out;
}

/** The year's Schedule C lines and Part III, worked here; the test checks them against the app's worksheet. */
export function thriftYear(ex = THRIFT_EXAMPLE) {
  const items = thriftItems(ex);
  const sold = items.filter((i) => i.sold);
  const purchasesCents = items.reduce((s, i) => s + i.costCents, 0);
  const keptCents = items.filter((i) => i.kept).reduce((s, i) => s + i.costCents, 0);
  const closingCents = items.filter((i) => !i.sold && !i.kept).reduce((s, i) => s + i.costCents, 0);
  const line36 = purchasesCents - keptCents;
  const line42 = line36 - closingCents;
  const line1 = sold.reduce((s, i) => s + i.sold.cents, 0);
  const line10 = sold.reduce((s, i) => s + i.sold.feeCents, 0);
  const postage = sold.reduce((s, i) => s + i.sold.labelCents, 0);
  const mileage = thriftMileage(ex.trips);
  const line5 = line1 - line42;
  const line28 = mileage.cents + line10 + ex.suppliesCents + postage;
  return {
    items,
    mileage,
    purchasesCents,
    keptCents,
    lines: {
      1: line1,
      4: line42,
      5: line5,
      9: mileage.cents,
      10: line10,
      22: ex.suppliesCents,
      "27a": postage,
      28: line28,
      31: line5 - line28,
    },
    partIII: { 35: 0, 36: line36, 40: line36, 41: closingCents, 42: line42 },
  };
}

function thriftFlippingTaxes() {
  const path = "/thrift-flipping-taxes";
  const title = "Thrift flipping taxes: hauls, mileage, receipts";
  const description =
    "Do thrift flippers pay tax? A haul receipt split into a cost per piece, sourcing miles at 2026's two rates, the piece you kept, and a year to Schedule C.";
  const ex = THRIFT_EXAMPLE;
  const y = thriftYear(ex);
  const m = y.mileage;
  const [h1, h2] = m.byRate;
  const haul = ex.lots[0];
  const bins = ex.lots[1];
  const item = (id) => y.items.find((i) => i.id === id);
  const flannel = item("flannel");
  const bag = item("bag");
  const fate = (i) =>
    i.sold
      ? `sold ${rateDate(i.sold.date)}, ${dollars(i.sold.cents)}`
      : i.kept
        ? "kept for yourself"
        : "in stock Dec 31";
  const itemRows = (lot) =>
    y.items
      .filter((i) => i.lot === lot.id)
      .map(
        (i) =>
          `        <tr><th scope="row">${esc(i.title)}</th><td>${dollars(i.expectedCents)}</td><td>${dollars(i.costCents)}</td><td>${esc(fate(i))}</td></tr>`,
      )
      .join("\n");
  const lotTable = (lot) => `<div class="table-scroll"><table>
      <caption>${esc(lot.title)}, ${esc(rateDate(lot.date))}: ${dollars(lot.totalCents)} with tax</caption>
      <thead><tr><th scope="col">Piece</th><th scope="col">Expected price</th><th scope="col">Its cost</th><th scope="col">This year</th></tr></thead>
      <tbody>
${itemRows(lot)}
      </tbody>
    </table></div>`;
  const tripRows = ex.trips
    .map(
      (t) =>
        `        <tr><th scope="row">${esc(rateDate(t.date))}</th><td>${esc(t.purpose)}</td><td>${t.miles.toFixed(1)}</td><td>${MILEAGE_RATES.find((r) => t.date >= r.from && t.date <= r.to).cents}¢</td></tr>`,
    )
    .join("\n");
  const L = y.lines;
  const P = y.partIII;
  const lineRows = [
    ["1", "Gross receipts (the six sales)", L[1]],
    ["4", "Cost of goods sold (line 42)", L[4]],
    ["5", "Gross profit", L[5]],
    ["9", "Car and truck expenses (the four trips)", L[9]],
    ["10", "Commissions and fees (the marketplace's fees)", L[10]],
    ["22", "Supplies (poly mailers, tape, hangers)", L[22]],
    ["27a", "Other expenses (shipping labels)", L["27a"]],
    ["28", "Total expenses", L[28]],
    ["31", "Net profit", L[31]],
  ]
    .map(
      ([n, label, c]) =>
        `        <tr><th scope="row">${n}</th><td>${esc(label)}</td><td>${dollars(c)}</td></tr>`,
    )
    .join("\n");
  const partRows = [
    ["35", "Inventory at the start of the year", P[35]],
    [
      "36",
      `Purchases (${dollars(y.purchasesCents)}) less the piece kept (${dollars(y.keptCents)})`,
      P[36],
    ],
    ["41", "Inventory at the end of the year (three pieces unsold)", P[41]],
    ["42", "Cost of goods sold", P[42]],
  ]
    .map(
      ([n, label, c]) =>
        `        <tr><th scope="row">${n}</th><td>${esc(label)}</td><td>${dollars(c)}</td></tr>`,
    )
    .join("\n");
  const faqs = [
    {
      q: "Do I have to pay taxes on thrift flipping?",
      a: "On the profit, yes, when you buy things in order to resell them: that is a business (or, rarely, a hobby), and its profit goes on Schedule C whether or not a Form 1099-K arrives. Profit is what the pieces sold for, less what they cost you, the marketplace's fees, the labels, your sourcing miles and the other costs of the business. Clothes from your own closet sold for less than you paid are different: not income, and the loss is not deductible.",
    },
    {
      q: "How do I work out the cost of each piece from one thrift store receipt?",
      a: `The receipt's total, tax included, is one lot, shared over the pieces in it. The general rule for something bought for one price and sold in parts, Treas. Reg. § 1.61-6(a), is that the cost is “${REG_161_6_QUOTE}”. Splitting by what each piece should sell for is the usual reading; an even split is simpler for a run of near-identical pieces. In the haul on this page, the denim jacket carries ${dollars(item("denim").costCents)} of the ${dollars(haul.totalCents)} and the band tee ${dollars(item("tee").costCents)}.`,
    },
    {
      q: "Can I deduct mileage to thrift stores?",
      a: `Driving to buy stock for the business can be business mileage, a trip that found nothing included, and so can the drive to the post office with orders. Whether a particular drive counts, for example the first trip of the day from home, follows the IRS rules for local transportation in Publication 463; your tax preparer can say how they apply to you. In 2026 a mile is ${h1.cents} cents until June 30 and ${h2.cents} cents from July 1, so each trip needs its date.`,
    },
    {
      q: "What if I keep something from a haul for myself?",
      a: `Its share of the haul comes out of your purchases. Publication 334: “${PUB_334_PERSONAL_QUOTE}” The flannel shirt on this page took ${dollars(flannel.costCents)} of its haul's cost, so line 36 is ${dollars(y.keptCents)} lower and nothing is deducted for it.`,
    },
    {
      q: "Thrift store receipts don't say what I bought. Is that enough?",
      a: `It is the record of what you paid. Publication 583: “${INVENTORY_DOCS_QUOTE}” A register receipt that prints only a department and a price shows the amount; keep it with a note of the pieces it covered, which is what a lot in ${SITE_NAME} is, with the receipt's photo attached.`,
    },
    {
      q: "Is sales tax I pay at the thrift store deductible?",
      a: "It is part of what the stock cost you, so it goes in the lot's total (as in the hauls on this page) and comes off as each piece sells, through cost of goods sold. It is not a separate expense on top. Whether you could buy without paying it, with a resale certificate, is a state question: see sales tax for resellers.",
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Thrift flipping turns a Saturday of racks and bins into a stack of listings on Poshmark, eBay, Depop or Mercari. The tax side has three snags of its own: one register receipt covers a pile of unrelated pieces, some of the pile ends up in your own closet, and the driving to stores adds up. This page works one invented year through all three.</p>
  <h2>Is it taxable?</h2>
  <p>Buying pieces to resell them is a business, and its profit is taxable whether or not a <a href="${href("/1099-k")}">Form 1099-K</a> arrives. Sales go on <a href="${href("/schedule-c-worksheet")}">Schedule C</a> line 1, the marketplace fees and labels on their own lines (<a href="${href("/reseller-tax-deductions")}">which line each goes on</a>), and what the pieces cost through <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>, but only as each one sells. Cleaning out your own closet is not part of it: see <a href="${href("/personal-items-or-business")}">personal items, a hobby or a business</a>.</p>
  <h2>One receipt, many pieces</h2>
  <p>A thrift store receipt has one total, tax included, for everything in the cart. That total is the haul's cost, and it is shared over the pieces you list. The rule for something bought for one price and sold in parts, <a href="${REG_161_6_URL}">Treas. Reg. &sect; 1.61-6(a)</a>, is that its cost is &ldquo;${esc(REG_161_6_QUOTE)}&rdquo;. Sharing it by what each piece should sell for keeps the one good jacket from costing the same as a T-shirt; an even split suits a run of near-identical pieces. A bins trip paid by the pound is the same: one lot at the receipt total. <a href="${href("/storage-unit-taxes")}">Storage unit and pallet flipping taxes</a> works one lot both ways and shows how the choice moves profit between years.</p>
  <h2>Keep the receipt</h2>
  <p>Register receipts often print a department and a price, not what the piece was. They are still the record of what you paid: <a href="${IRS_PUB_583}">Publication 583</a> on inventory, &ldquo;${esc(INVENTORY_DOCS_QUOTE)}&rdquo; Write down which pieces each receipt covered, or photograph it into the lot, before the thermal paper fades.</p>
  <h2>The piece you keep</h2>
  <p>A haul that turns up something you wear yourself is no longer all stock. <a href="${IRS_PUB_334}">Publication 334</a>: &ldquo;${esc(PUB_334_PERSONAL_QUOTE)}&rdquo; The piece keeps its share of the haul's cost, and that share comes out of line 36, so it is never deducted. More on what happens to stock that never sells, breaks or is given away: <a href="${href("/unsold-inventory")}">unsold inventory</a>.</p>
  <h2>Sourcing miles</h2>
  <p>Driving to thrift stores, estate sales and the bins for stock can be business mileage, a trip that found nothing included, and so can the post office run; whether a particular drive counts follows the IRS rules for local transportation in <a href="${IRS_PUB_463}">Publication 463</a>. At the standard rate, a mile driven in 2026 is ${h1.cents} cents until June 30 and ${h2.cents} cents from July 1 (<a href="${IRS_MILEAGE}">IRS standard mileage rates</a>, read ${esc(MILEAGE_RATES_CHECKED_ON)}), so the log needs each trip's date, where you went, why and the miles. The rest is on <a href="${href("/mileage-deduction")}">the mileage deduction for resellers</a>.</p>
  <h2>One thrift flipper's year</h2>
  <div class="worked">
    <p class="muted">An invented 2026, cut down to two hauls, one piece bought alone and four sourcing trips. Each haul is split by expected price; the marketplace fees are invented amounts, not any site's rate.</p>
    ${lotTable(haul)}
    ${lotTable(bins)}
    <p>Plus the ${esc(bag.title.toLowerCase())} for ${dollars(bag.costCents)} on ${esc(rateDate(bag.date))}, its own cost, ${esc(fate(bag))}.</p>
    <div class="table-scroll"><table>
      <caption>Sourcing trips</caption>
      <thead><tr><th scope="col">Date</th><th scope="col">Where and why</th><th scope="col">Miles</th><th scope="col">Rate</th></tr></thead>
      <tbody>
${tripRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C Part III</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${partRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C, the lines this year uses</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${lineRows}
      </tbody>
    </table></div>
  </div>
  <p>The ${m.miles.toFixed(1)} sourcing miles are worth ${dollars(L[9])}: ${h1.miles.toFixed(1)} before July 1 at ${h1.cents}¢ and ${h2.miles.toFixed(1)} after at ${h2.cents}¢. ${L[9] > L[10] ? `That is more than the marketplace took in fees on all six sales (${dollars(L[10])}), and it is the line a flipper without a log leaves blank.` : "It is the line a flipper without a log leaves blank."} The three pieces still on the rack on December 31 carry ${dollars(P[41])} of cost into 2027 (line 41), where they come off as they sell. The flannel shirt's ${dollars(flannel.costCents)} is out of line 36 and in nobody's deduction. The bag, bought alone, simply costs what its receipt says.</p>
  <h2>The year in ${esc(SITE_NAME)}</h2>
  <p>Import each marketplace's own sales report and the fees and labels land on lines 10 and 27a by themselves. On the Inventory page, &ldquo;Add a lot&rdquo; takes the haul's receipt total and one piece per line with its expected price (lines paste from a spreadsheet, and &ldquo;Fill from a receipt photo&rdquo; reads the total, date and store off the receipt and keeps the photo with the lot); &ldquo;by expected price&rdquo; shares the cost to the cent. Mark a piece you kept as personal use and line 36 leaves it out. Log trips as you go, or read a mileage tracker app's CSV export, and line 9 prices each trip at the rate on its date. The worksheet above is that app's arithmetic: <code>test/thrift-flipping-taxes.test.mjs</code> runs this year through it.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  <p class="muted">The rules quoted are from the IRS pages linked here and the eCFR text of Treas. Reg. 1.61-6, as quoted on this site's other pages; the year above is invented.</p>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "thrift" })}</div>`;
  const text = `# ${title}

Thrift flipping: one receipt covers a haul of unrelated pieces, some of a haul ends up in your own closet, and the driving to stores adds up.

## Is it taxable?

Buying to resell is a business: sales on Schedule C line 1, fees and labels on their own lines, the pieces' cost through cost of goods sold as each sells. Your own closet sold at a loss is not income.

## One receipt, many pieces

The receipt's total, tax included, is one lot. Treas. Reg. § 1.61-6(a) (${REG_161_6_URL}): the cost is "${REG_161_6_QUOTE}". By expected price, or evenly for near-identical pieces. A bins trip by the pound is one lot too.

## Records and the piece you keep

Publication 583 (${IRS_PUB_583}): "${INVENTORY_DOCS_QUOTE}" Publication 334 (${IRS_PUB_334}): "${PUB_334_PERSONAL_QUOTE}"

## Sourcing miles

Can be business mileage (Publication 463 decides which drives count). 2026: ${h1.cents}¢ a mile to June 30, ${h2.cents}¢ from July 1 (${IRS_MILEAGE}, read ${MILEAGE_RATES_CHECKED_ON}).

## One invented year (2026)

${mdList(
  ex.lots.map(
    (lot) =>
      `${lot.title}, ${lot.date}, ${dollars(lot.totalCents)}: ${y.items
        .filter((i) => i.lot === lot.id)
        .map(
          (i) =>
            `${i.title} (expected ${dollars(i.expectedCents)}, cost ${dollars(i.costCents)}, ${fate(i)})`,
        )
        .join("; ")}.`,
  ),
)}
- ${bag.title}: ${dollars(bag.costCents)}, ${fate(bag)}.
- Trips: ${ex.trips.map((t) => `${t.date} ${t.miles} mi`).join(", ")}; ${m.miles} miles, line 9 ${dollars(L[9])}.

Part III: line 36 ${dollars(P[36])} (purchases ${dollars(y.purchasesCents)} less ${dollars(y.keptCents)} kept), line 41 ${dollars(P[41])}, line 42 ${dollars(P[42])}. Schedule C: line 1 ${dollars(L[1])}, line 5 ${dollars(L[5])}, line 9 ${dollars(L[9])}, line 10 ${dollars(L[10])}, line 22 ${dollars(L[22])}, line 27a ${dollars(L["27a"])}, line 28 ${dollars(L[28])}, line 31 ${dollars(L[31])}. Fees are invented amounts, not any site's rate.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Thrift flipping taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /estate-sale-flipping-taxes: the searches estate sale and garage sale flippers make ("estate sale flipping
// taxes", "do I pay taxes on garage sale flipping", "are estate sale proceeds taxable"). What sets them apart:
// the same search is made by three different sellers (someone clearing out their own house, an heir selling a
// parent's things, and a flipper buying to resell), a last-day box price covers a run of near-identical pieces
// (an even split), an online estate auction's invoice adds a buyer's premium and sales tax to the bid (the
// storage-unit page's rule), and a Saturday of sales is several stops. No new outside source: the lot split is
// Treas. Reg. § 1.61-6(a) as quoted on the storage-unit page, the kept piece is Publication 334 as quoted on the
// unsold-inventory page, records are Publication 583 as quoted on the cost of goods page, the miles are priced at
// the IRS rates copied from the app (MILEAGE_RATES), and the inherited-basis rule (IRC § 1014, fair market value
// at the date of death) is stated as this repository's gift-vs-inherit-basis-calculator states it, with no amount
// or holding-period rule added. No estate sale company or auction site is named or quoted, and no commission,
// premium or fee rate is stated: every amount is invented. thriftYear does the arithmetic (it takes a lot's
// `split`), and test/estate-sale-flipping-taxes.test.mjs runs the year through the app's own allocateLotCost,
// priceMileage and buildScheduleC.
export const ESTATE_YEAR = 2026;
export const IRC_1014_URL = "https://www.law.cornell.edu/uscode/text/26/1014";
/** One invented estate and garage sale flipper's 2026: a last-day box, an online auction lot, two garage sale finds. */
export const ESTATE_EXAMPLE = {
  lots: [
    {
      id: "box",
      title: "Estate sale, last-day box price",
      date: "2026-04-18",
      totalCents: 4000,
      split: "even",
      items: [
        {
          id: "plate",
          title: "Depression glass plate",
          expectedCents: 2400,
          sold: { date: "2026-05-03", cents: 2600, feeCents: 338, labelCents: 0 },
        },
        {
          id: "bowl",
          title: "Depression glass bowl",
          expectedCents: 2800,
          sold: { date: "2026-05-19", cents: 2500, feeCents: 325, labelCents: 1125 },
        },
        {
          id: "cups",
          title: "Depression glass cups, set of four",
          expectedCents: 2600,
          sold: { date: "2026-07-11", cents: 3000, feeCents: 390, labelCents: 0 },
        },
        { id: "saucers", title: "Depression glass saucers, set of four", expectedCents: 2000 },
        {
          id: "platter",
          title: "Depression glass platter",
          expectedCents: 3200,
          sold: { date: "2026-09-26", cents: 3400, feeCents: 442, labelCents: 1310 },
        },
      ],
    },
    {
      id: "auction",
      title: "Online estate auction, one lot",
      date: "2026-06-09",
      bidCents: 8500,
      premiumCents: 1530,
      taxCents: 703,
      totalCents: 10733,
      split: "value",
      items: [
        {
          id: "lamp",
          title: "Mid-century table lamp",
          expectedCents: 9000,
          sold: { date: "2026-07-02", cents: 11000, feeCents: 1430, labelCents: 0 },
        },
        {
          id: "plane",
          title: "Hand plane",
          expectedCents: 4000,
          sold: { date: "2026-08-15", cents: 4500, feeCents: 585, labelCents: 1190 },
        },
        { id: "rug", title: "Wool rug", expectedCents: 6000, kept: "2026-06-12" },
        { id: "sockets", title: "Socket set", expectedCents: 3000 },
      ],
    },
  ],
  singles: [
    {
      id: "skillet",
      title: "Cast iron skillet, from a garage sale",
      date: "2026-08-08",
      costCents: 500,
      sold: { date: "2026-08-30", cents: 4500, feeCents: 585, labelCents: 1450 },
    },
    {
      id: "camera",
      title: "Film camera, from a garage sale",
      date: "2026-08-08",
      costCents: 1000,
      sold: { date: "2026-10-04", cents: 6800, feeCents: 884, labelCents: 0 },
    },
  ],
  trips: [
    { date: "2026-04-17", miles: 14.2, purpose: "Estate sale, first day, nothing bought" },
    { date: "2026-04-18", miles: 14.2, purpose: "Same sale, last day, the box" },
    { date: "2026-06-10", miles: 26.8, purpose: "Picking up the auction lot" },
    { date: "2026-08-08", miles: 11.3, purpose: "Four garage sales, the skillet and the camera" },
  ],
  suppliesCents: 2650,
};

function estateSaleFlippingTaxes() {
  const path = "/estate-sale-flipping-taxes";
  const title = "Estate and garage sale flipping taxes";
  const description =
    "Garage sale, inherited things or flipping? Who owes tax, a last-day box split evenly, an auction's premium in the cost, and a year to Schedule C.";
  const ex = ESTATE_EXAMPLE;
  const y = thriftYear(ex);
  const m = y.mileage;
  const [box, auction] = ex.lots;
  const item = (id) => y.items.find((i) => i.id === id);
  const rug = item("rug");
  const lamp = item("lamp");
  const skillet = item("skillet");
  const camera = item("camera");
  const salesCount = y.items.filter((i) => i.sold).length;
  const unsold = y.items.filter((i) => !i.sold && !i.kept);
  const rates = m.byRate.map((g) => `${g.miles.toFixed(1)} at ${g.cents}¢`).join(" and ");
  const fate = (i) =>
    i.sold
      ? `sold ${rateDate(i.sold.date)}, ${dollars(i.sold.cents)}`
      : i.kept
        ? "kept for yourself"
        : "in stock Dec 31";
  const itemRows = (lot) =>
    y.items
      .filter((i) => i.lot === lot.id)
      .map(
        (i) =>
          `        <tr><th scope="row">${esc(i.title)}</th><td>${dollars(i.expectedCents)}</td><td>${dollars(i.costCents)}</td><td>${esc(fate(i))}</td></tr>`,
      )
      .join("\n");
  const lotTable = (lot, how) => `<div class="table-scroll"><table>
      <caption>${esc(lot.title)}, ${esc(rateDate(lot.date))}: ${dollars(lot.totalCents)}, split ${esc(how)}</caption>
      <thead><tr><th scope="col">Piece</th><th scope="col">Expected price</th><th scope="col">Its cost</th><th scope="col">This year</th></tr></thead>
      <tbody>
${itemRows(lot)}
      </tbody>
    </table></div>`;
  const tripRows = ex.trips
    .map(
      (t) =>
        `        <tr><th scope="row">${esc(rateDate(t.date))}</th><td>${esc(t.purpose)}</td><td>${t.miles.toFixed(1)}</td><td>${MILEAGE_RATES.find((r) => t.date >= r.from && t.date <= r.to).cents}¢</td></tr>`,
    )
    .join("\n");
  const L = y.lines;
  const P = y.partIII;
  const rows = (list) =>
    list
      .map(
        ([n, label, c]) =>
          `        <tr><th scope="row">${n}</th><td>${esc(label)}</td><td>${dollars(c)}</td></tr>`,
      )
      .join("\n");
  const lineRows = rows([
    ["1", `Gross receipts (the ${salesCount} sales)`, L[1]],
    ["4", "Cost of goods sold (line 42)", L[4]],
    ["5", "Gross profit", L[5]],
    ["9", "Car and truck expenses (the four trips)", L[9]],
    ["10", "Commissions and fees (the marketplace's fees)", L[10]],
    ["22", "Supplies (boxes, bubble wrap, tape)", L[22]],
    ["27a", "Other expenses (shipping labels)", L["27a"]],
    ["28", "Total expenses", L[28]],
    ["31", "Net profit", L[31]],
  ]);
  const partRows = rows([
    ["35", "Inventory at the start of the year", P[35]],
    [
      "36",
      `Purchases (${dollars(y.purchasesCents)}) less the rug kept (${dollars(y.keptCents)})`,
      P[36],
    ],
    ["41", `Inventory at the end of the year (${unsold.length} pieces unsold)`, P[41]],
    ["42", "Cost of goods sold", P[42]],
  ]);
  const faqs = [
    {
      q: "Do I have to pay taxes on money from my own garage sale?",
      a: "Usually not. Your own furniture, clothes, toys and tools sold for less than you paid for them are personal items sold at a loss: not income, and the loss is not deductible. Something of yours that sells for more than you paid, an antique bought cheap years ago, is a capital gain on Form 8949 and Schedule D. Keep a note of what each larger item sold for, in case a payment app sends a Form 1099-K.",
    },
    {
      q: "Are estate sale proceeds taxable when the things were inherited?",
      a: "Under IRC § 1014 your basis in what you inherit is generally its fair market value on the date of death, not what the person who died paid. Most household contents sell at an estate sale for that value or less, so there is usually little or no gain to report. Who reports a sale made while the estate is still open, the estate or the heirs, and how the values are set, are questions for the executor and the estate's tax preparer. None of it is Schedule C: an heir clearing a house is not running a reselling business.",
    },
    {
      q: "Do I have to pay taxes on flipping estate sale and garage sale finds?",
      a: "On the profit, yes, when you buy things in order to resell them: that is a business (or, rarely, a hobby), and its profit goes on Schedule C whether or not a Form 1099-K arrives. Profit is what the pieces sold for, less what they cost you, the marketplace's fees, the labels, your sourcing miles and the other costs of the business.",
    },
    {
      q: "How do I split a last-day box price over the pieces in it?",
      a: `The box's price is one lot, shared over the pieces you list. The rule for something bought for one price and sold in parts, Treas. Reg. § 1.61-6(a), is that its cost is “${REG_161_6_QUOTE}”. A box of near-identical pieces, a run of matching glassware, suits an even split: each of the five pieces in the box on this page costs ${dollars(item("plate").costCents)}. A box with one good piece and some filler is better split by expected price, as the auction lot on this page is.`,
    },
    {
      q: "Is the buyer's premium at an online estate auction part of my cost?",
      a: `Yes. What the lot cost you is the winning bid, plus the buyer's premium, plus any sales tax the auction charged, as on the storage unit page. It is not a separate expense: it comes off through cost of goods sold as each piece sells. The auction lot on this page is a ${dollars(auction.bidCents)} bid, a ${dollars(auction.premiumCents)} premium and ${dollars(auction.taxCents)} of tax, ${dollars(auction.totalCents)} in all; the lamp's share of that is ${dollars(lamp.costCents)}.`,
    },
    {
      q: "Can I deduct the drive to estate sales and garage sales?",
      a: `Driving to buy stock for the business can be business mileage, a first-day visit that found nothing included, and so can the drive to collect an auction lot. Whether a particular drive counts follows the IRS rules for local transportation in Publication 463; your tax preparer can say how they apply to you. In 2026 a mile is ${MILEAGE_RATES.filter(
        (r) => r.from.startsWith("2026"),
      )
        .map((r) => `${r.cents} cents from ${rateDate(r.from)}`)
        .join(" and ")}, so each trip needs its date.`,
    },
    {
      q: "What if I keep something I bought for resale?",
      a: `Its share of the lot comes out of your purchases. Publication 334: “${PUB_334_PERSONAL_QUOTE}” The rug on this page took ${dollars(rug.costCents)} of the auction lot's cost, so line 36 is ${dollars(y.keptCents)} lower and nothing is deducted for it.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">&ldquo;Do I pay tax on estate sale money?&rdquo; is asked by three different people: someone clearing out their own garage, an heir selling a parent's things, and a flipper who buys at estate sales and garage sales to resell. The answers are different. This page gives all three, then works one invented flipper's year, a last-day box, an online auction lot and two garage sale finds, through to Schedule C.</p>
  <h2>Which seller are you?</h2>
  <div class="table-scroll"><table>
    <caption>The same sale, three tax answers</caption>
    <thead><tr><th scope="col">You are selling</th><th scope="col">Taxable?</th><th scope="col">Where it goes</th></tr></thead>
    <tbody>
      <tr><th scope="row">Your own things, at your garage sale</th><td>Not when sold for less than you paid; a gain if for more</td><td>A loss: nowhere, and not deductible. A gain: Form 8949 and Schedule D</td></tr>
      <tr><th scope="row">Things you inherited</th><td>Only above their value on the date of death, generally</td><td>Form 8949 and Schedule D for any gain, or the estate's own return while it is open: ask its preparer</td></tr>
      <tr><th scope="row">Things you bought to resell</th><td>The profit, yes, form or no form</td><td>Schedule C, with cost of goods sold in Part III</td></tr>
    </tbody>
  </table></div>
  <h2>Your own garage sale</h2>
  <p>A couch, a bike or a box of toys you bought to use and sell for less than you paid is a personal item sold at a loss: not income, and the loss is not deductible. Something of yours that sells for more than you paid is a capital gain, long-term if you owned it more than a year. Neither is Schedule C. More, including what to do with a <a href="${href("/1099-k")}">Form 1099-K</a> for payments that were your own things: <a href="${href("/personal-items-or-business")}">personal items, a hobby or a business</a>.</p>
  <h2>A parent's things, sold at their estate sale</h2>
  <p>Inherited property starts with a new basis. Under <a href="${IRC_1014_URL}">IRC &sect; 1014</a> your basis is generally the property's fair market value on the date of death, not what the person who died paid for it. A dresser worth $400 on that date and sold at the estate sale for $350 shows no gain. Most of a house's contents sell for that value or less, so there is usually little or nothing to report. Who reports a sale made while the estate is still open, the estate on its own return or the heirs, and how the values are set, are questions for the executor and the estate's tax preparer. None of it is a reselling business, and none of it goes on Schedule C.</p>
  <h2>Buying at estate sales and garage sales to resell</h2>
  <p>Buying pieces to resell them is a business, and its profit is taxable whether or not a form arrives. Sales go on <a href="${href("/schedule-c-worksheet")}">Schedule C</a> line 1, the marketplace fees and labels on their own lines (<a href="${href("/reseller-tax-deductions")}">which line each goes on</a>), and what each piece cost through <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>, only as each one sells. The rest of this page is for you.</p>
  <h2>The last-day box price</h2>
  <p>On an estate sale's last day, a box of pieces often goes for one price. That price is one lot, shared over the pieces you list. The rule for something bought for one price and sold in parts, <a href="${REG_161_6_URL}">Treas. Reg. &sect; 1.61-6(a)</a>, is that its cost is &ldquo;${esc(REG_161_6_QUOTE)}&rdquo;. A box of near-identical pieces, a run of matching glassware, suits an even split. A box with one good piece and some filler is better split by what each should sell for, so the good piece carries more of the cost. <a href="${href("/storage-unit-taxes")}">Storage unit and pallet flipping taxes</a> works one lot both ways and shows how the choice moves profit between years.</p>
  <h2>Online estate auctions: the premium and the tax</h2>
  <p>An online estate auction's invoice adds a buyer's premium and, often, sales tax to the winning bid. All three are what the lot cost you: the same rule as for a <a href="${href("/storage-unit-taxes")}">storage unit auction</a>. They are not a separate expense; they come off through cost of goods sold as each piece sells. Whether you could have bought without paying the tax, with a resale certificate, is a state question: see <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>. Keep the invoice: <a href="${IRS_PUB_583}">Publication 583</a> on inventory, &ldquo;${esc(INVENTORY_DOCS_QUOTE)}&rdquo; At a garage sale there is no receipt, so write the price and what it bought in your phone before you drive off.</p>
  <h2>The piece you keep</h2>
  <p>A lot that turns up something for your own house is no longer all stock. <a href="${IRS_PUB_334}">Publication 334</a>: &ldquo;${esc(PUB_334_PERSONAL_QUOTE)}&rdquo; The piece keeps its share of the lot's cost, and that share comes out of line 36, so it is never deducted. More on stock that never sells, breaks or is given away: <a href="${href("/unsold-inventory")}">unsold inventory</a>.</p>
  <h2>Saturday's miles</h2>
  <p>A morning of estate sales and garage sales is several stops, and a first-day visit to see what is there is as much a sourcing trip as the last-day visit that buys the box. Those drives can be business mileage; whether a particular drive counts follows the IRS rules for local transportation in <a href="${IRS_PUB_463}">Publication 463</a>. At the standard rate a mile is priced at the rate on the trip's date (<a href="${IRS_MILEAGE}">IRS standard mileage rates</a>, read ${esc(MILEAGE_RATES_CHECKED_ON)}), and in 2026 the rate changed on July 1, so the log needs each trip's date, where you went, why and the miles. The rest is on <a href="${href("/mileage-deduction")}">the mileage deduction for resellers</a>.</p>
  <h2>One estate sale flipper's year</h2>
  <div class="worked">
    <p class="muted">An invented 2026, cut down to two lots, two garage sale finds and four trips. The box is split evenly, the auction lot by expected price. The auction's premium and tax and the marketplace fees are invented amounts, not any company's rate.</p>
    ${lotTable(box, "evenly")}
    <p>The auction lot is a ${dollars(auction.bidCents)} winning bid, a ${dollars(auction.premiumCents)} buyer's premium and ${dollars(auction.taxCents)} of sales tax: ${dollars(auction.totalCents)}.</p>
    ${lotTable(auction, "by expected price")}
    <p>Plus two finds from a garage sale on ${esc(rateDate(skillet.date))}, each with its own price: the ${esc(skillet.title.split(",")[0].toLowerCase())} for ${dollars(skillet.costCents)}, ${esc(fate(skillet))}, and the ${esc(camera.title.split(",")[0].toLowerCase())} for ${dollars(camera.costCents)}, ${esc(fate(camera))}.</p>
    <div class="table-scroll"><table>
      <caption>Sourcing trips</caption>
      <thead><tr><th scope="col">Date</th><th scope="col">Where and why</th><th scope="col">Miles</th><th scope="col">Rate</th></tr></thead>
      <tbody>
${tripRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C Part III</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${partRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C, the lines this year uses</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${lineRows}
      </tbody>
    </table></div>
  </div>
  <p>The even split gives every piece of glassware the same ${dollars(item("plate").costCents)}, whatever it sold for. The auction's premium and tax are inside the lamp's ${dollars(lamp.costCents)} and the other pieces' shares, not on a line of their own. The ${m.miles.toFixed(1)} miles, ${rates}, are worth ${dollars(L[9])}, the first-day visit that bought nothing included. The unsold saucers and socket set carry ${dollars(P[41])} of cost into 2027 on line 41, where it comes off as they sell; the rug's ${dollars(rug.costCents)} is out of line 36 and in nobody's deduction. The garage sale finds simply cost what was paid for them.</p>
  <h2>The year in ${esc(SITE_NAME)}</h2>
  <p>Import each marketplace's own sales report and the fees and labels land on lines 10 and 27a by themselves. On the Inventory page, &ldquo;Add a lot&rdquo; takes the box price or the auction invoice's total and one piece per line, shared evenly or &ldquo;by expected price&rdquo; to the cent (&ldquo;Fill from a receipt photo&rdquo; reads the total and the date off an invoice and keeps the photo with the lot). A garage sale find is an item with its own cost. Mark a piece you kept as personal use and line 36 leaves it out. Log trips as you go, or read a mileage tracker app's CSV export, and line 9 prices each trip at the rate on its date. The worksheet above is that app's arithmetic: <code>test/estate-sale-flipping-taxes.test.mjs</code> runs this year through it.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  <p class="muted">The rules quoted are from the IRS pages linked here and the eCFR text of Treas. Reg. 1.61-6, as quoted on this site's other pages; the year above, and the dresser, are invented.</p>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "estate" })}</div>`;
  const text = `# ${title}

Three sellers ask the same question: someone clearing out their own garage, an heir selling a parent's things, and a flipper buying at estate and garage sales to resell.

## Which seller are you?

- Your own things: not income when sold for less than you paid (the loss is not deductible); a gain if for more, on Form 8949 and Schedule D.
- Inherited things: basis is generally fair market value on the date of death (IRC § 1014, ${IRC_1014_URL}), so there is usually little or no gain; while the estate is open, ask its preparer who reports. Not Schedule C.
- Things bought to resell: a business; profit on Schedule C, form or no form.

## Lots

A last-day box price is one lot. Treas. Reg. § 1.61-6(a) (${REG_161_6_URL}): the cost is "${REG_161_6_QUOTE}". Evenly for near-identical pieces, by expected price otherwise. An online estate auction's lot costs the bid plus the buyer's premium plus any sales tax charged. Publication 583 (${IRS_PUB_583}): "${INVENTORY_DOCS_QUOTE}" A kept piece, Publication 334 (${IRS_PUB_334}): "${PUB_334_PERSONAL_QUOTE}"

## Miles

Sourcing drives can be business mileage (Publication 463 decides which count), each priced at the rate on its date (${IRS_MILEAGE}, read ${MILEAGE_RATES_CHECKED_ON}).

## One invented year (2026)

${mdList(
  ex.lots.map(
    (lot) =>
      `${lot.title}, ${lot.date}, ${dollars(lot.totalCents)} split ${lot.split === "even" ? "evenly" : "by expected price"}${lot.bidCents ? ` (bid ${dollars(lot.bidCents)}, premium ${dollars(lot.premiumCents)}, tax ${dollars(lot.taxCents)})` : ""}: ${y.items
        .filter((i) => i.lot === lot.id)
        .map((i) => `${i.title} (cost ${dollars(i.costCents)}, ${fate(i)})`)
        .join("; ")}.`,
  ),
)}
${ex.singles.map((s) => `- ${s.title}: ${dollars(s.costCents)}, ${fate(item(s.id))}.`).join("\n")}
- Trips: ${ex.trips.map((t) => `${t.date} ${t.miles} mi`).join(", ")}; ${m.miles} miles, line 9 ${dollars(L[9])}.

Part III: line 36 ${dollars(P[36])} (purchases ${dollars(y.purchasesCents)} less ${dollars(y.keptCents)} kept), line 41 ${dollars(P[41])}, line 42 ${dollars(P[42])}. Schedule C: line 1 ${dollars(L[1])}, line 5 ${dollars(L[5])}, line 9 ${dollars(L[9])}, line 10 ${dollars(L[10])}, line 22 ${dollars(L[22])}, line 27a ${dollars(L["27a"])}, line 28 ${dollars(L[28])}, line 31 ${dollars(L[31])}. Premium, tax and fees are invented amounts, not any company's rate.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Estate and garage sale flipping taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /book-flipping-taxes: the searches book flippers make ("book flipping taxes", "do I pay taxes on selling books
// on Amazon", "library book sale reselling taxes", "do I pay taxes on selling my textbooks"). What sets them
// apart from other resellers: a bag-sale or by-the-box price covers dozens of near-identical books (an even
// split, where a thrift haul is split by expected price), many books are sitting in Amazon's warehouses on
// December 31, many never sell and go to recycling, and the scouting app is a fixed cost against cheap stock.
// One new outside source: Publication 538's list of merchandise to include in inventory (read on irs.gov
// 2026-11-30, the page answered this session), for the books at Amazon. The bag split is the storage-unit page's
// rule (Treas. Reg. § 1.61-6(a)) and the kept book is Publication 334 as quoted on the unsold-inventory page.
// Nothing from Amazon, eBay or a scouting app is quoted and no fee rate or app price is stated: the fees and
// the subscription in the year are invented amounts. test/book-flipping-taxes.test.mjs runs the year through
// the app's own allocateLotCost and buildScheduleC.
export const BOOK_YEAR = 2026;
export const BOOK_CHECKED_ON = "2026-11-30";
export const PUB_538_POSSESSION_QUOTE =
  "Purchased merchandise if title has passed to you, even if the merchandise is in transit or you do not have physical possession for another reason.";
/** One invented book flipper's 2026, cut down: one library bag-sale bag, two books bought alone. */
export const BOOK_EXAMPLE = {
  bag: {
    id: "bag",
    title: "Library book sale, bag day: one bag",
    date: "2026-03-07",
    totalCents: 1000,
    items: [
      {
        id: "orgo",
        title: "Organic chemistry textbook",
        sold: {
          date: "2026-04-18",
          cents: 6400,
          where: "Amazon",
          fees: { referral: 960, fba: 645 },
          labelCents: 0,
        },
      },
      {
        id: "nursing",
        title: "Nursing exam review guide",
        sold: {
          date: "2026-05-02",
          cents: 3800,
          where: "Amazon",
          fees: { referral: 570, fba: 560 },
          labelCents: 0,
        },
      },
      {
        id: "cookbook",
        title: "Hardcover cookbook",
        sold: {
          date: "2026-03-29",
          cents: 2200,
          where: "eBay",
          fees: { referral: 290 },
          labelCents: 455,
        },
      },
      {
        id: "birds",
        title: "Vintage field guide to birds",
        sold: {
          date: "2026-06-12",
          cents: 1850,
          where: "eBay",
          fees: { referral: 245 },
          labelCents: 455,
        },
      },
      { id: "python", title: "Programming handbook", atAmazon: true },
      { id: "mystery", title: "Large-print mystery", recycled: "2026-09-30" },
      { id: "thriller", title: "Paperback thriller", recycled: "2026-09-30" },
      { id: "garden", title: "Gardening book", kept: "2026-03-10" },
    ],
  },
  singles: [
    {
      id: "signed",
      title: "Signed first-edition novel, from an estate sale",
      date: "2026-05-16",
      costCents: 800,
      sold: {
        date: "2026-07-08",
        cents: 9500,
        where: "eBay",
        fees: { referral: 1240 },
        labelCents: 455,
      },
    },
    {
      id: "coding",
      title: "Medical coding manual, from a thrift store",
      date: "2026-08-15",
      costCents: 299,
      atAmazon: true,
    },
  ],
  /** The scouting app, an invented $9.99 a month all year. */
  scoutingMonthCents: 999,
  suppliesCents: 1260,
};

const bookFees = (s) => Object.values(s.fees).reduce((a, c) => a + c, 0);

/** Every book with its cost (the bag split evenly, or its own receipt) and what happened to it. */
export function bookItems(ex = BOOK_EXAMPLE) {
  const shares = splitLot(ex.bag.totalCents, ex.bag.items, "even");
  const out = ex.bag.items.map((i) => ({
    ...i,
    lot: ex.bag.id,
    acquiredDate: ex.bag.date,
    costCents: shares.find((s) => s.id === i.id).cents,
  }));
  for (const s of ex.singles) out.push({ ...s, lot: null, acquiredDate: s.date });
  return out;
}

/** The year's Schedule C lines and Part III, worked here; the test checks them against the app's worksheet. */
export function bookYear(ex = BOOK_EXAMPLE) {
  const items = bookItems(ex);
  const sold = items.filter((i) => i.sold);
  const sum = (list, f) => list.reduce((s, i) => s + f(i), 0);
  const purchasesCents = sum(items, (i) => i.costCents);
  const keptCents = sum(
    items.filter((i) => i.kept),
    (i) => i.costCents,
  );
  const recycledCents = sum(
    items.filter((i) => i.recycled),
    (i) => i.costCents,
  );
  const closingCents = sum(
    items.filter((i) => i.atAmazon),
    (i) => i.costCents,
  );
  const line36 = purchasesCents - keptCents;
  const line42 = line36 - closingCents;
  const line1 = sum(sold, (i) => i.sold.cents);
  const line10 = sum(sold, (i) => bookFees(i.sold));
  const postage = sum(sold, (i) => i.sold.labelCents);
  const softwareCents = ex.scoutingMonthCents * 12;
  const line27a = postage + softwareCents;
  const line5 = line1 - line42;
  const line28 = line10 + ex.suppliesCents + line27a;
  return {
    items,
    purchasesCents,
    keptCents,
    recycledCents,
    postageCents: postage,
    softwareCents,
    lines: {
      1: line1,
      4: line42,
      5: line5,
      10: line10,
      22: ex.suppliesCents,
      "27a": line27a,
      28: line28,
      31: line5 - line28,
    },
    partIII: { 35: 0, 36: line36, 40: line36, 41: closingCents, 42: line42 },
  };
}

function bookFlippingTaxes() {
  const path = "/book-flipping-taxes";
  const title = "Book flipping taxes: bag sales, FBA, recycled books";
  const description =
    "Do book flippers pay tax? A library bag price split per book, FBA stock on Dec 31, recycled books, the scouting app, and a year worked to Schedule C.";
  const ex = BOOK_EXAMPLE;
  const y = bookYear(ex);
  const item = (id) => y.items.find((i) => i.id === id);
  const garden = item("garden");
  const signed = item("signed");
  const coding = item("coding");
  const share = item("orgo").costCents;
  const atAmazon = y.items.filter((i) => i.atAmazon);
  const fate = (i) =>
    i.sold
      ? `sold on ${i.sold.where} ${rateDate(i.sold.date)}, ${dollars(i.sold.cents)}`
      : i.kept
        ? "kept to read"
        : i.recycled
          ? `recycled ${rateDate(i.recycled)}`
          : "at Amazon's warehouse Dec 31";
  const bagRows = y.items
    .filter((i) => i.lot === ex.bag.id)
    .map(
      (i) =>
        `        <tr><th scope="row">${esc(i.title)}</th><td>${dollars(i.costCents)}</td><td>${esc(fate(i))}</td></tr>`,
    )
    .join("\n");
  const singleRows = ex.singles
    .map((s) => {
      const i = item(s.id);
      return `        <tr><th scope="row">${esc(i.title)}</th><td>${dollars(i.costCents)}</td><td>${esc(fate(i))}</td></tr>`;
    })
    .join("\n");
  const L = y.lines;
  const P = y.partIII;
  const rows = (list) =>
    list
      .map(
        ([n, label, c]) =>
          `        <tr><th scope="row">${n}</th><td>${esc(label)}</td><td>${dollars(c)}</td></tr>`,
      )
      .join("\n");
  const soldCount = y.items.filter((i) => i.sold).length;
  const lineRows = rows([
    ["1", `Gross receipts (the ${soldCount} sales)`, L[1]],
    ["4", "Cost of goods sold (line 42)", L[4]],
    ["5", "Gross profit", L[5]],
    ["10", "Commissions and fees (referral and FBA fees, eBay's fees)", L[10]],
    ["22", "Supplies (mailers, tape, boxes)", L[22]],
    [
      "27a",
      `Other expenses: Media Mail labels ${dollars(y.postageCents)}, the scouting app ${dollars(y.softwareCents)}`,
      L["27a"],
    ],
    ["28", "Total expenses", L[28]],
    ["31", "Net profit", L[31]],
  ]);
  const partRows = rows([
    ["35", "Inventory at the start of the year", P[35]],
    [
      "36",
      `Purchases (${dollars(y.purchasesCents)}) less the book kept (${dollars(y.keptCents)})`,
      P[36],
    ],
    [
      "41",
      `Inventory at the end of the year (the ${atAmazon.length} books at Amazon's warehouse)`,
      P[41],
    ],
    ["42", "Cost of goods sold (the books sold and the two recycled)", P[42]],
  ]);
  const faqs = [
    {
      q: "Do I have to pay taxes on book flipping?",
      a: "On the profit, yes, when you buy books in order to resell them: that is a business (or, rarely, a hobby), and its profit goes on Schedule C whether or not a Form 1099-K arrives. Profit is what the books sold for, less what they cost you, Amazon's and eBay's fees, postage, the scouting app and the other costs of the business.",
    },
    {
      q: "Do I pay taxes on selling my own textbooks back?",
      a: "Usually not. A textbook you bought for a class and sell for less than you paid is a personal item sold at a loss: not income, and the loss is not deductible. Sold for more than you paid, the gain is a capital gain, not Schedule C. Books bought in order to resell them are the business this page is about.",
    },
    {
      q: "How do I split a library sale bag across the books in it?",
      a: `The bag's price is one lot, shared over the books in it. The rule for something bought for one price and sold in parts, Treas. Reg. § 1.61-6(a), is that its cost is “${REG_161_6_QUOTE}”. For a bag of used books that each might sell for a few dollars, an even split is a fair reading and the simplest; a book you expect far more for can carry a bigger share. The ${dollars(ex.bag.totalCents)} bag on this page gives each of its ${ex.bag.items.length} books ${dollars(share)}.`,
    },
    {
      q: "Do books at an Amazon warehouse count as my inventory on December 31?",
      a: `Yes, while they are yours. Publication 538 lists what to include in inventory, starting with “${PUB_538_POSSESSION_QUOTE}” Books you sent in for FBA and that have not sold are still yours, so their cost goes on line 41 and comes off as they sell next year. Here that is ${dollars(P[41])} for ${atAmazon.length} books.`,
    },
    {
      q: "What about books that never sell and go to recycling?",
      a: `They leave your stock, so they are not counted on line 41, and their cost ends up in cost of goods sold for the year. The two recycled books on this page add ${dollars(y.recycledCents)} to line 42. Write down the date and which books, so the count at year end matches. Donated stock follows its own rules: see unsold inventory.`,
    },
    {
      q: "Is the scouting app deductible?",
      a: `A subscription you pay for the business is a business expense. ${SITE_NAME} puts software and platform subscriptions on line 27a. The ${dollars(y.softwareCents)} here is an invented $9.99 a month for a full year, set against a cut-down list of books, which is why it looks large beside the sales.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Book flippers buy used books by the bag at library sales, by the box at estate sales and one at a time at thrift stores, scan them with an app, and sell the good ones on Amazon (often through FBA) and eBay. The tax side has four snags of its own: one bag price covers dozens of books, the stock is half in your house and half in Amazon's warehouses, many books never sell, and the scouting app costs money every month. This page works one invented year through all four.</p>
  <h2>Is it taxable?</h2>
  <p>Buying books to resell them is a business, and its profit is taxable whether or not a <a href="${href("/1099-k")}">Form 1099-K</a> arrives. Sales go on <a href="${href("/schedule-c-worksheet")}">Schedule C</a> line 1, Amazon's and eBay's fees on line 10, and what the books cost through <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>, but only as each one sells. Selling your own textbooks back after a class, for less than you paid, is not part of it: see <a href="${href("/personal-items-or-business")}">personal items, a hobby or a business</a>. How Amazon's own report lands on these lines: <a href="${href("/amazon-taxes")}">Amazon seller taxes</a>.</p>
  <h2>One bag, many books</h2>
  <p>A bag-sale price or a by-the-box price is one lot, shared over the books you list. The rule for something bought for one price and sold in parts, <a href="${REG_161_6_URL}">Treas. Reg. &sect; 1.61-6(a)</a>, is that its cost is &ldquo;${esc(REG_161_6_QUOTE)}&rdquo;. Used books that each might fetch a few dollars are close to identical as stock, so an even split is the simple, fair reading; a thrift haul of a jacket and a T-shirt is the other case, split by expected price on <a href="${href("/thrift-flipping-taxes")}">thrift flipping taxes</a>. Keep the sale's receipt or a note of the price, the date and the books it covered.</p>
  <h2>Books at Amazon on December 31</h2>
  <p>Books sent in for FBA are out of your house but still yours until they sell. <a href="${IRS_PUB_538}">Publication 538</a> lists what to include in inventory, starting with &ldquo;${esc(PUB_538_POSSESSION_QUOTE)}&rdquo; (read ${esc(BOOK_CHECKED_ON)}). So the year-end count covers your shelves and your FBA inventory, and those books' cost goes on line 41, not into this year's cost of goods. How to run that count: <a href="${href("/year-end-inventory-count")}">year-end inventory count</a>.</p>
  <h2>Books that never sell</h2>
  <p>A lot of every bag is never going to sell. A book you send to recycling is out of stock, so it is not on line 41, and its share of the bag ends up in cost of goods sold for the year. A book you keep to read is different: <a href="${IRS_PUB_334}">Publication 334</a>, &ldquo;${esc(PUB_334_PERSONAL_QUOTE)}&rdquo; Its share comes out of line 36 and is never deducted. Donated books have their own rules: <a href="${href("/unsold-inventory")}">unsold inventory</a>.</p>
  <h2>The scouting app and postage</h2>
  <p>The scouting app's subscription, the mailers and the Media Mail labels for books sold on eBay are costs of the business. Software and platform subscriptions go on line 27a, mailers and tape on line 22, and the labels on line 27a as postage; for FBA sales the fulfilment fee sits with Amazon's fees on line 10. <a href="${href("/reseller-tax-deductions")}">Reseller tax deductions by line</a> has the rest, and the drive to a library sale is on <a href="${href("/mileage-deduction")}">the mileage deduction</a> page.</p>
  <h2>One book flipper's year</h2>
  <div class="worked">
    <p class="muted">An invented 2026, cut down to one library-sale bag and two books bought alone. The bag is split evenly; the fees and the app's price are invented amounts, not any site's rate.</p>
    <div class="table-scroll"><table>
      <caption>${esc(ex.bag.title)}, ${esc(rateDate(ex.bag.date))}: ${dollars(ex.bag.totalCents)}</caption>
      <thead><tr><th scope="col">Book</th><th scope="col">Its share</th><th scope="col">This year</th></tr></thead>
      <tbody>
${bagRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Books bought alone</caption>
      <thead><tr><th scope="col">Book</th><th scope="col">Its cost</th><th scope="col">This year</th></tr></thead>
      <tbody>
${singleRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C Part III</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${partRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C, the lines this year uses</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${lineRows}
      </tbody>
    </table></div>
  </div>
  <p>The ${atAmazon.length} books still at Amazon on December 31 carry ${dollars(P[41])} into 2027 (line 41), where they come off as they sell. The two recycled books' ${dollars(y.recycledCents)} is in line 42 with the books that sold. The gardening book's ${dollars(garden.costCents)} is out of line 36 and in nobody's deduction. The signed novel, bought alone for ${dollars(signed.costCents)}, simply costs what its receipt says, as does the ${esc(coding.title.split(",")[0].toLowerCase())} waiting at Amazon.</p>
  <h2>The year in ${esc(SITE_NAME)}</h2>
  <p>Import Amazon's Date Range Report and eBay's transaction report and the referral, FBA and final value fees and the labels land on lines 10 and 27a by themselves. On the Inventory page, &ldquo;Add a lot&rdquo; takes the bag's price and one book per line (lines paste from a spreadsheet); &ldquo;evenly&rdquo; shares the cost to the cent. A book you sent in for FBA stays in stock until its sale is linked, so it counts on line 41 on December 31; mark a recycled book as written off and a kept one as personal use. The scouting app goes in as a software expense. The worksheet above is that app's arithmetic: <code>test/book-flipping-taxes.test.mjs</code> runs this year through it.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  <p class="muted">The rules quoted are from the IRS pages linked here and the eCFR text of Treas. Reg. 1.61-6, as quoted on this site's other pages; the year above is invented.</p>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "books" })}</div>`;
  const text = `# ${title}

Book flipping: one bag price covers dozens of books, stock sits in Amazon's warehouses, many books never sell, and the scouting app costs money every month.

## Is it taxable?

Buying books to resell is a business: sales on Schedule C line 1, Amazon's and eBay's fees on line 10, the books' cost through cost of goods sold as each sells. Your own textbooks sold back at a loss are not income.

## One bag, many books

A bag-sale or by-the-box price is one lot. Treas. Reg. § 1.61-6(a) (${REG_161_6_URL}): the cost is "${REG_161_6_QUOTE}". Near-identical used books: an even split.

## Books at Amazon on December 31

Publication 538 (${IRS_PUB_538}, read ${BOOK_CHECKED_ON}), merchandise to include in inventory: "${PUB_538_POSSESSION_QUOTE}" Unsold FBA books are still yours: line 41.

## Books that never sell

Recycled: out of stock, so its cost is in cost of goods sold. Kept to read: Publication 334 (${IRS_PUB_334}): "${PUB_334_PERSONAL_QUOTE}"

## One invented year (2026)

- ${ex.bag.title}, ${ex.bag.date}, ${dollars(ex.bag.totalCents)}, split evenly: ${y.items
    .filter((i) => i.lot === ex.bag.id)
    .map((i) => `${i.title} (${dollars(i.costCents)}, ${fate(i)})`)
    .join("; ")}.
${mdList(ex.singles.map((s) => `${item(s.id).title}: ${dollars(item(s.id).costCents)}, ${fate(item(s.id))}.`))}
- Scouting app: ${dollars(y.softwareCents)} for the year (invented). Supplies ${dollars(ex.suppliesCents)}.

Part III: line 36 ${dollars(P[36])} (purchases ${dollars(y.purchasesCents)} less ${dollars(y.keptCents)} kept), line 41 ${dollars(P[41])}, line 42 ${dollars(P[42])}. Schedule C: line 1 ${dollars(L[1])}, line 5 ${dollars(L[5])}, line 10 ${dollars(L[10])}, line 22 ${dollars(L[22])}, line 27a ${dollars(L["27a"])}, line 28 ${dollars(L[28])}, line 31 ${dollars(L[31])}. Fees are invented amounts, not any site's rate.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Book flipping taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /reseller-fees-compared: the search a reseller makes before choosing where to list ("ebay vs poshmark
// fees", "which reselling app has the lowest fees"). No new outside source: every rate here is one this site
// already quotes on a platform's own tax page, with the date it was read there (FEE_SOURCES names the page and
// the constant). Where the site states no rate (Poshmark, Mercari, Grailed, Reverb, Discogs, OfferUp; Etsy's
// and Depop's payment processing), this page states none either. The sale is invented; the fees come from the
// same functions the platform pages use, and test/reseller-fees-compared.test.mjs checks each figure.
export const FEES_SALE = { itemCents: 5000, shippingCents: 800, taxCents: 464 };
/** The same invented sale on each platform whose seller fee this site has read and quotes. */
export function feesCompared(sale = FEES_SALE) {
  const total = sale.itemCents + sale.shippingCents + sale.taxCents;
  const [wnCommission, wnProcessing] = whatnotPublishedFeesCents({
    priceCents: sale.itemCents,
    buyerPaidCents: total,
  });
  const sx = stockxFees(sale.itemCents);
  const etsyTransaction = Math.round((sale.itemCents + sale.shippingCents) * 0.065);
  const rows = [
    {
      slug: "ebay",
      name: "eBay",
      basis:
        "13.6% of the whole order (item, shipping and sales tax) in most categories, plus $0.40 on an order over $10",
      feeCents: ebayPublishedFeeCents(total),
      checkedOn: EBAY_CHECKED_ON,
      complete: true,
    },
    {
      slug: "facebook-marketplace",
      name: "Facebook Marketplace (shipped)",
      basis:
        "10% of the whole order, shipping and tax included, $0.80 minimum; a local pickup has no fee",
      feeCents: facebookFeeCents(total),
      checkedOn: FACEBOOK_CHECKED_ON,
      complete: true,
    },
    {
      slug: "whatnot",
      name: "Whatnot",
      basis: `8% commission on the item price (${dollars(wnCommission)}) plus 2.9% + $0.30 processing on everything the buyer paid (${dollars(wnProcessing)})`,
      feeCents: wnCommission + wnProcessing,
      checkedOn: WHATNOT_CHECKED_ON,
      complete: true,
    },
    {
      slug: "stockx",
      name: "StockX (Seller Level 1)",
      basis: `9% transaction fee with a $5.00 minimum (${dollars(sx.transaction)}) plus 3% processing (${dollars(sx.processing)}), on the sale price; the buyer pays shipping to StockX`,
      feeCents: sx.transaction + sx.processing,
      checkedOn: STOCKX_CHECKED_ON,
      complete: true,
    },
    {
      slug: "etsy",
      name: "Etsy",
      basis: `$0.20 listing fee plus 6.5% of the item and shipping (${dollars(etsyTransaction)}), then payment processing, whose rate Etsy says varies by country`,
      feeCents: 20 + etsyTransaction,
      checkedOn: ETSY_CHECKED_ON,
      complete: false,
    },
    {
      slug: "depop",
      name: "Depop (US seller, USD sale)",
      basis:
        "no selling fee since July 2024; the payment processing fee still applies, at a rate this site does not state",
      feeCents: 0,
      checkedOn: DEPOP_CHECKED_ON,
      complete: false,
    },
    {
      slug: "vinted",
      name: "Vinted",
      basis:
        "no selling fee: the Vinted fee is added to the buyer's total and never leaves your payout",
      feeCents: 0,
      checkedOn: VINTED_CHECKED_ON,
      complete: true,
    },
  ];
  return {
    totalCents: total,
    rows: rows.map((r) => ({ ...r, keptCents: sale.itemCents - r.feeCents })),
  };
}
/** Platforms the site's own pages decline to give a rate for, and why (each reason is that page's). */
export const FEES_NO_RATE = [
  [
    "poshmark",
    "Poshmark",
    "Poshmark's own fee article did not load when the site checked, so no rate is stated as Poshmark's; the fee is what your My Sales Report's Order Price less Net Earnings shows.",
  ],
  [
    "mercari",
    "Mercari",
    "Mercari has changed its fees several times; the amounts on your report are what counts.",
  ],
  [
    "grailed",
    "Grailed",
    "Grailed has changed its commission more than once and its processing fee differs for domestic and international sales.",
  ],
  [
    "reverb",
    "Reverb",
    "Reverb's export lists a selling fee, a payments fee, Bump and a label fee per order; its pages could not be opened directly to read rates.",
  ],
  [
    "discogs",
    "Discogs",
    "its selling fee is charged on the item price and shipping, but its pages were read only through search excerpts, so no rate is stated as Discogs'.",
  ],
  [
    "offerup",
    "OfferUp",
    "OfferUp's help centre did not answer the site's reader, so nothing about its fees is quoted.",
  ],
];

function resellerFeesCompared() {
  const path = "/reseller-fees-compared";
  const title = "Reseller fees compared: eBay, Etsy, Whatnot, StockX";
  const description =
    "One $50 sale with $8 shipping on eBay, Facebook, Whatnot, StockX, Etsy, Depop and Vinted: what each charges its fee on, what you keep, and the Schedule C line.";
  const s = FEES_SALE;
  const c = feesCompared(s);
  const pageLink = (slug, name) =>
    slug === "facebook-marketplace"
      ? `<a href="${href("/facebook-marketplace-taxes")}">${esc(name)}</a>`
      : `<a href="${href(`/${slug}-taxes`)}">${esc(name)}</a>`;
  const rowsHtml = c.rows
    .map(
      (r) =>
        `        <tr><th scope="row">${pageLink(r.slug, r.name)}</th><td>${esc(r.basis)}</td><td>${dollars(r.feeCents)}${r.complete ? "" : " + processing"}</td><td>${dollars(r.keptCents)}${r.complete ? "" : " less processing"}</td><td>${esc(r.checkedOn)}</td></tr>`,
    )
    .join("\n");
  const byName = (slug) => c.rows.find((r) => r.slug === slug);
  const ebay = byName("ebay");
  const fb = byName("facebook-marketplace");
  const sx = byName("stockx");
  const onTax = Math.round(s.taxCents * 0.136);
  const faqs = [
    {
      q: "Which reselling site has the lowest fees?",
      a: `On this one invented ${dollars(s.itemCents)} sale with ${dollars(s.shippingCents)} shipping, of the rates this site has read: Vinted and Depop charge the US seller no selling fee (Depop's payment processing still comes off), then Etsy before processing, Whatnot, Facebook Marketplace on a shipped order, StockX and eBay. The order changes with the price: StockX's $5.00 minimum and eBay's per order fee weigh most on cheap items, and a Facebook local pickup has no fee at all. Where you sell faster, or for more, usually matters more than a few points of fee.`,
    },
    {
      q: "Do marketplaces charge their fee on the sales tax?",
      a: `Some do. eBay's fee is figured on a total that ${EBAY_TOTAL_QUOTE}, and Facebook's policy says the same of its selling fee. On this page's sale that is about ${dollars(onTax)} of eBay's fee charged on the ${dollars(s.taxCents)} of tax the buyer paid, tax eBay then remits for you. The tax was never your income, but the fee on it is a fee you paid: the whole fee goes on Schedule C line 10.`,
    },
    {
      q: "Where do marketplace fees go on Schedule C?",
      a: "Selling fees, commissions and payment processing fees are line 10, commissions and fees. Promoted listings, boosts and Bump are advertising, line 8. A shipping label bought through the marketplace is postage, which this site puts on line 27a. A fee charged to the buyer (Vinted's) is not yours and goes nowhere.",
    },
    {
      q: "Why doesn't this page give Poshmark's or Mercari's fee?",
      a: "Because this site states a rate only when it has read it on the platform's own page, and for those it could not, or the platform has changed it often enough that your own report is the better source. Your sales report shows each fee you were actually charged, and that is the number for your books.",
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Every marketplace takes a cut, but they take it on different things: the item alone, the item and shipping, or the whole order with the sales tax in it. Here is the same invented sale, a ${dollars(s.itemCents)} item with ${dollars(s.shippingCents)} shipping paid by the buyer and ${dollars(s.taxCents)} of sales tax the marketplace collects, on each platform whose seller fee this site has read on the platform's own page.</p>
  <h2>One ${dollars(s.itemCents)} sale, seven platforms</h2>
  <div class="worked">
    <p class="muted">The sale is invented. The rates are the ones quoted on this site's tax page for each platform, read on the date shown; follow the platform's name to the page and its source. Fees change, so check the platform before you rely on a figure. &ldquo;Price less fee&rdquo; is the ${dollars(s.itemCents)} item price less the fee. Who pays for the label, and whether the buyer's shipping reaches you, differs by platform (on StockX and usually on Vinted it never does), so shipping and labels are left out of that column, as are the item's cost and everything else.</p>
    <div class="table-scroll"><table>
      <caption>Seller fees on a ${dollars(s.itemCents)} item, ${dollars(s.shippingCents)} shipping, ${dollars(s.taxCents)} tax (order total ${dollars(c.totalCents)})</caption>
      <thead><tr><th scope="col">Platform</th><th scope="col">What the fee is charged on</th><th scope="col" class="n">Fee</th><th scope="col" class="n">Price less fee</th><th scope="col">Rate read</th></tr></thead>
      <tbody>
${rowsHtml}
      </tbody>
    </table></div>
  </div>
  <h2>What the table shows</h2>
  <p><strong>The base matters as much as the rate.</strong> eBay's 13.6% is charged on ${dollars(c.totalCents)}, not ${dollars(s.itemCents)}, so its fee of ${dollars(ebay.feeCents)} is ${((ebay.feeCents / s.itemCents) * 100).toFixed(1)}% of the item price. Facebook's 10% works the same way on a shipped order (${dollars(fb.feeCents)}). Whatnot splits its fee: the commission on the item, the processing on everything the buyer paid.</p>
  <p><strong>Minimums bite on cheap items.</strong> At StockX's first seller level 9% of ${dollars(s.itemCents)} is ${dollars(Math.round(s.itemCents * 0.09))}, under the $5.00 minimum, so the transaction fee is $5.00 and the two fees come to ${dollars(sx.feeCents)}, ${((sx.feeCents / s.itemCents) * 100).toFixed(0)}% of the price. On a $220 pair the minimum stops mattering (the <a href="${href("/stockx-taxes")}">StockX page</a> works three sales).</p>
  <p><strong>&ldquo;No selling fee&rdquo; is not always no fee.</strong> Depop dropped its selling fee for US sellers in July 2024, but the payment processing fee still comes off each sale. Vinted's fee is the buyer's, added at checkout, so a seller who subtracts it from their sales understates their profit (<a href="${href("/vinted-taxes")}">Vinted taxes</a>).</p>
  <h2>The platforms without a rate here</h2>
  <p>This site gives a rate only when it has read it on the platform's own page. For these it has not, so this page gives none either; each platform's report shows what you were actually charged, and that is the figure your books need.</p>
  <ul>
${FEES_NO_RATE.map(([slug, name, why]) => `    <li>${pageLink(slug, name)}: ${esc(why)}</li>`).join("\n")}
  </ul>
  <h2>Fees in your books</h2>
  <p>Whatever the platform, the fee is a cost of the business, not a reduction of your sales: the sale goes on <a href="${href("/schedule-c-worksheet")}">Schedule C</a> line 1 at what the buyer paid you (without the tax the marketplace collected), and the fees on line 10, commissions and fees. Promoted listings and boosts are advertising, line 8; labels bought through the marketplace are postage, line 27a. Netting fees against sales gives the same profit but a line 1 that will not match a <a href="${href("/1099-k")}">Form 1099-K</a>, which reports gross. The full list is on <a href="${href("/reseller-tax-deductions")}">reseller tax deductions</a>.</p>
  <h2>Every platform's fees in one place</h2>
  <p>Selling on more than one of these? Import each platform's own sales report into ${esc(SITE_NAME)} and every fee lands on its line by itself: the fee each sale was charged, not a rate, so a fee change shows up in your books the day it shows up in your account. The profit report then shows what each platform left you after fees, labels and the cost of what sold, which is the comparison this table can only estimate.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "fees" })}</div>`;
  const text = `# ${title}

The same invented sale, a ${dollars(s.itemCents)} item with ${dollars(s.shippingCents)} shipping and ${dollars(s.taxCents)} sales tax (order total ${dollars(c.totalCents)}), on each platform whose seller fee this site quotes from the platform's own page. Fees change: check the platform.

${mdList(c.rows.map((r) => `${r.name}: ${r.basis}. Fee ${dollars(r.feeCents)}${r.complete ? "" : " plus processing"}; price less fee ${dollars(r.keptCents)} (rate read ${r.checkedOn}).`))}

No rate stated here:

${mdList(FEES_NO_RATE.map(([, name, why]) => `${name}: ${why}`))}

On Schedule C: sales on line 1, fees on line 10, promoted listings on line 8, marketplace labels on line 27a.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Reseller fees compared", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /year-end-inventory-count: the search a reseller makes in December about the shelf count ("how to do a
// year end inventory count", "do I need to count inventory for taxes", "ending inventory for resellers").
// Line 41 is the cost of what is really on hand on December 31; books drift from the shelf (lost, broken,
// kept), and a count is how a seller finds the difference. No new outside source: the Schedule C
// instructions and Publications 334 and 538 as quoted on the cost of goods and unsold-inventory pages. The
// shop is invented. test/year-end-inventory-count.test.mjs runs it through the app's own stock count
// (src/shared/stock-count.ts: expectedOnCount, summariseCount, countEffect, COUNT_SHEET_HEADER) and
// buildScheduleC, before and after the count, so the page and the app cannot drift apart.
export const COUNT_YEAR = 2026;
export const COUNT_DATE = "2026-12-31";
/** The app's count sheet columns (COUNT_SHEET_HEADER in the app; the test checks they match). */
export const COUNT_SHEET_COLUMNS = [
  "Item ID",
  "SKU",
  "Item",
  "Lot",
  "Where bought",
  "Bought",
  "Cost",
  "Found (Y/N)",
];
/**
 * One invented shop's items, as the books have them before the count. `count` is what the count found:
 * "found", or why it was not ("lost", "broken", "kept"). Items already sold, or bought after December 31,
 * are not on the count. The count is done on December 31 itself.
 */
export const COUNT_EXAMPLE = [
  {
    id: "peacoat",
    title: "Wool peacoat",
    sku: "C-102",
    acquiredDate: "2025-11-02",
    costCents: 1500,
    sold: "2026-01-20",
  },
  {
    id: "jeans",
    title: "Levi's 501 jeans",
    sku: "A-101",
    acquiredDate: "2025-10-12",
    costCents: 800,
    count: "found",
  },
  {
    id: "oven",
    title: "Enameled dutch oven",
    sku: "K-014",
    acquiredDate: "2026-02-08",
    costCents: 2400,
    count: "found",
  },
  {
    id: "vacuum",
    title: "Cordless stick vacuum",
    sku: "H-031",
    acquiredDate: "2026-03-02",
    costCents: 4000,
    sold: "2026-04-11",
  },
  {
    id: "runners",
    title: "Running shoes, size 10",
    sku: "S-220",
    acquiredDate: "2026-05-17",
    costCents: 3200,
    count: "lost",
  },
  {
    id: "bag",
    title: "Leather crossbody bag",
    sku: "B-045",
    acquiredDate: "2026-07-03",
    costCents: 1850,
    count: "kept",
  },
  {
    id: "casserole",
    title: "Vintage glass casserole",
    sku: "K-019",
    acquiredDate: "2026-08-29",
    costCents: 600,
    count: "broken",
  },
  {
    id: "fleece",
    title: "Fleece pullover",
    sku: "C-310",
    acquiredDate: "2026-11-14",
    costCents: 1200,
    count: "found",
  },
  {
    id: "lego",
    title: "Sealed Lego set",
    sku: "T-077",
    acquiredDate: "2026-12-20",
    costCents: 2200,
    count: "found",
  },
];

/** The item as the app stores it: before the count (everything unsold in stock) or after it. */
export function countItemState(i, after) {
  if (i.sold) return { status: "sold", disposedDate: i.sold };
  if (!after || !i.count || i.count === "found") return { status: "in_stock", disposedDate: null };
  return {
    status: i.count === "kept" ? "personal_use" : "written_off",
    disposedDate: COUNT_DATE,
  };
}

/** Part III for the year, worked here the way the app's worksheet does (the test checks it against it). */
export function countPartIII(items = COUNT_EXAMPLE, after = false, year = COUNT_YEAR) {
  const start = `${year - 1}-12-31`;
  const end = `${year}-12-31`;
  const inYear = (d) => d >= `${year}-01-01` && d <= end;
  const onHand = (i, day) => {
    const s = countItemState(i, after);
    if (i.acquiredDate > day) return false;
    return !(s.status !== "in_stock" && s.disposedDate != null && s.disposedDate <= day);
  };
  let l35 = 0;
  let purchases = 0;
  let personal = 0;
  let l41 = 0;
  for (const i of items) {
    const s = countItemState(i, after);
    if (onHand(i, start)) l35 += i.costCents;
    if (inYear(i.acquiredDate)) purchases += i.costCents;
    if (s.status === "personal_use" && inYear(s.disposedDate)) personal += i.costCents;
    if (onHand(i, end)) l41 += i.costCents;
  }
  const l36 = purchases - personal;
  const l40 = l35 + l36;
  return { 35: l35, 36: l36, 40: l40, 41: l41, 42: l40 - l41, purchases, personal };
}

/** The count itself: what it expects, what was found, and the two groups that leave inventory. */
export function countResult(items = COUNT_EXAMPLE) {
  const expected = items.filter((i) => !i.sold && i.acquiredDate <= COUNT_DATE);
  const found = expected.filter((i) => i.count === "found");
  const missing = expected.filter((i) => i.count !== "found");
  const sum = (xs) => xs.reduce((s, i) => s + i.costCents, 0);
  const kept = missing.filter((i) => i.count === "kept");
  const gone = missing.filter((i) => i.count !== "kept");
  return {
    expected,
    expectedCents: sum(expected),
    found,
    foundCents: sum(found),
    missing,
    missingCents: sum(missing),
    kept,
    keptCents: sum(kept),
    gone,
    goneCents: sum(gone),
  };
}

function yearEndInventoryCount() {
  const path = "/year-end-inventory-count";
  const title = "Year-end inventory count for resellers";
  const description =
    "How to count a reseller's stock for December 31: what line 41 needs, what to do with what's missing, broken or kept, and one shop's count worked to Schedule C.";
  const c = countResult();
  const B = countPartIII(COUNT_EXAMPLE, false);
  const A = countPartIII(COUNT_EXAMPLE, true);
  const item = (id) => COUNT_EXAMPLE.find((i) => i.id === id);
  const outcome = {
    found: "Found",
    lost: "Not found: lost, written off",
    broken: "Found cracked and thrown out: written off",
    kept: "In your own closet: personal use",
  };
  const countRows = c.expected
    .map(
      (i) =>
        `        <tr><th scope="row">${esc(i.title)}</th><td>${esc(i.sku)}</td><td>${esc(rateDate(i.acquiredDate))}</td><td>${dollars(i.costCents)}</td><td>${esc(outcome[i.count])}</td></tr>`,
    )
    .join("\n");
  const partRows = [
    ["35", "Inventory at the start of the year", B[35], A[35]],
    ["36", "Purchases less items taken for personal use", B[36], A[36]],
    ["40", "Lines 35 to 39", B[40], A[40]],
    ["41", "Inventory at the end of the year", B[41], A[41]],
    ["42", "Cost of goods sold", B[42], A[42]],
  ]
    .map(
      ([n, label, b, a]) =>
        `        <tr><th scope="row">${n}</th><td>${esc(label)}</td><td class="n">${dollars(b)}</td><td class="n">${dollars(a)}</td></tr>`,
    )
    .join("\n");
  const faqs = [
    {
      q: "Do I have to count my inventory at the end of the year?",
      a: `If you keep an inventory, Schedule C line 41 is the cost of what you still had on December 31, and it becomes next year's opening inventory. The IRS pages quoted here do not tell you how to find that figure; counting the shelf is how you know it is right rather than what your records assume. Some small businesses can choose not to keep an inventory at all. The Schedule C instructions: “${NO_INVENTORY_QUOTE}” Which applies to you is a question for your tax preparer.`,
    },
    {
      q: "Does the count have to happen on December 31?",
      a: `The figure is for December 31; the counting can be a day or two either side, as long as you account for what moved in between. Something bought on January 2 is not on a December 31 count (the list starts from items bought on or before the count's date), and something that sold on January 2 was still on hand on December 31, so it belongs in that year's line 41 even though it is gone from the shelf when you count. Books that date each purchase and each sale handle both.`,
    },
    {
      q: "What value do I put on the stock I count?",
      a: `The Schedule C instructions say: “${VALUATION_QUOTE}” Most resellers use what they paid, which is what ${SITE_NAME} uses. Stock that is damaged or out of style is a separate rule, quoted on the unsold inventory page.`,
    },
    {
      q: "What do I do with an item I can't find?",
      a: `Look first: a sale you never recorded, a return still in its box or a bin in the car is the usual answer. An item that is really gone (lost, broken and thrown out, stolen) is not on hand, so it is not in line 41 and its cost stays in cost of goods sold, line 42. For a theft or casualty, Publication 538: “${PUB_538_LOSS_QUOTE}”`,
    },
    {
      q: "I found stock I've been using myself. What happens to it?",
      a: `It leaves the business, but not as a cost. Publication 334: “${PUB_334_PERSONAL_QUOTE}” Its cost comes off line 36, so it is never deducted. In the count on this page that is the ${esc(item("bag").title.toLowerCase())}, ${dollars(item("bag").costCents)}.`,
    },
    {
      q: "What if this year's count doesn't match last year's closing inventory?",
      a: `This year's line 41 is next year's line 35, and the two years' figures are expected to agree. Publication 334, on opening inventory that differs from the year before's closing inventory: “${OPENING_QUOTE}” A count that corrects the books corrects this year's line 41, not last year's return.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Your books say what should be on the shelf. A count says what is. On Schedule C the difference matters twice: line 41, the cost of the stock you still had on December 31, comes off your cost of goods this year, and it is next year's line 35. An item you lost in June that is still in your records is a cost you never deduct, carried from one year's line 41 to the next.</p>
  <h2>What line 41 needs</h2>
  <p>Cost of goods sold, Schedule C Part III, is your opening stock plus what you bought, less what was still unsold at the end of the year (<a href="${href("/cost-of-goods-sold")}">cost of goods sold for resellers</a> goes line by line). Line 41 is that last figure: every item you still had on December 31, at what it cost you. The Schedule C instructions on value: &ldquo;${esc(VALUATION_QUOTE)}&rdquo; Items bought in December count at their cost even though they have not sold; they come off as they sell next year.</p>
  <h2>How to count</h2>
  <ol>
    <li><strong>Start from the list, not the shelf.</strong> Print or download every item your books say is in stock and was bought on or before December 31. Sales already dated after December 31 were still on hand that day; purchases dated after it are not on this count.</li>
    <li><strong>Tick what you find.</strong> By hand, by SKU label or with a scanner. Work bin by bin so nothing is counted twice.</li>
    <li><strong>Chase what is missing, oldest first.</strong> An unrecorded sale, a return still in its mailer, a bin at a friend's: the old items are the ones most likely to have gone without a record.</li>
    <li><strong>Decide each item that is really gone.</strong> Lost, broken and thrown away, or stolen: written off. In your own closet or given as a gift: personal use. Donated to a charity: its own rule (<a href="${href("/unsold-inventory")}">unsold, donated or damaged inventory</a>).</li>
    <li><strong>Date it December 31 and keep the sheet.</strong> The ticked list, with what happened to each missing item, is the record behind line 41.</li>
  </ol>
  <h2>One shop's count</h2>
  <div class="worked">
    <p class="muted">An invented shop, counted on December 31, ${COUNT_YEAR}. The books list ${c.expected.length} items in stock, at a cost of ${dollars(c.expectedCents)}; the two items that sold during the year are not on the list.</p>
    <div class="table-scroll"><table>
      <caption>Count for ${esc(rateDate(COUNT_DATE))}: ${c.found.length} of ${c.expected.length} found</caption>
      <thead><tr><th scope="col">Item</th><th scope="col">SKU</th><th scope="col">Bought</th><th scope="col" class="n">Cost</th><th scope="col">On the count</th></tr></thead>
      <tbody>
${countRows}
      </tbody>
    </table></div>
    <p>Found: ${c.found.length} items, ${dollars(c.foundCents)}. Not on the shelf: ${c.missing.length} items, ${dollars(c.missingCents)}. Of those, ${dollars(c.goneCents)} is gone (written off) and ${dollars(c.keptCents)} is the bag the seller has been carrying (personal use).</p>
    <div class="table-scroll"><table>
      <caption>Schedule C Part III, ${COUNT_YEAR}: the books before the count, and after it</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col" class="n">Before</th><th scope="col" class="n">After</th></tr></thead>
      <tbody>
${partRows}
      </tbody>
    </table></div>
  </div>
  <p>Before the count, line 41 says ${dollars(B[41])} of stock is on the shelf; after it, ${dollars(A[41])}, which is what the seller actually found. The ${dollars(c.goneCents)} of written-off stock moves into cost of goods sold (line 42 goes from ${dollars(B[42])} to ${dollars(A[42])}), so this year's profit is ${dollars(A[42] - B[42])} lower. The bag's ${dollars(c.keptCents)} comes off line 36 instead and is deducted nowhere, so it changes line 41 without changing line 42. Next year starts from ${dollars(A[41])}, not ${dollars(B[41])}: without the count, the running shoes and the casserole would sit in line 41 every year and their cost would never be deducted.</p>
  <h2>The count in ${esc(SITE_NAME)}</h2>
  <p>On the Inventory page, &ldquo;Count your stock&rdquo; (&ldquo;Start a count&rdquo;) takes the count's date and lists every item still in stock that was bought on or before it. Tick each one you find, type or scan its SKU (three items with one SKU tick one per scan), or download the count sheet, fill in its &ldquo;Found (Y/N)&rdquo; column on paper or in a spreadsheet, and read it back. The sheet's columns are ${COUNT_SHEET_COLUMNS.map((h) => `&ldquo;${esc(h)}&rdquo;`).join(", ")}; it is matched back by Item ID, never by title. Items not found are listed oldest first. An item you kept yourself can be marked &ldquo;Personal use&rdquo; from its own row, dated the day you mark it, or the whole count can finish that way; then finish the count: the rest leave inventory on the count's date, as written off or taken for personal use, in one step you can undo. The <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a> then fills lines 35 to 42 from the items, with the closing inventory listed item by item for your preparer. Keeping stock in a spreadsheet for now? The free <a href="${href("/reseller-inventory-spreadsheet")}">reseller inventory spreadsheet</a> has a Status and a Date Removed column for the same job.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  <p class="muted">The rules quoted are from the Instructions for Schedule C and Publications 334 and 538, as quoted and linked on this site's <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a> and <a href="${href("/unsold-inventory")}">unsold inventory</a> pages. The shop is invented; <code>test/year-end-inventory-count.test.mjs</code> runs it through the app's own stock count and Schedule C worksheet.</p>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "count" })}</div>`;
  const text = `# ${title}

Line 41 of Schedule C is the cost of the stock you still had on December 31, and next year's line 35. A count checks the books against the shelf.

## What line 41 needs

Every item on hand on December 31, at cost. Schedule C instructions: "${VALUATION_QUOTE}"

## How to count

1. Start from the books' list of items in stock bought on or before December 31.
2. Tick what you find, bin by bin.
3. Chase what is missing, oldest first (unrecorded sales, returns, other bins).
4. Lost, broken or stolen: written off (cost stays in line 42). Kept or gifted: personal use (off line 36). Donated: see the unsold inventory page.
5. Date it December 31 and keep the sheet.

## One invented shop's count for ${COUNT_DATE}

${mdList(c.expected.map((i) => `${i.title} (${i.sku}), bought ${i.acquiredDate}, ${dollars(i.costCents)}: ${outcome[i.count]}`))}

Expected ${c.expected.length} items, ${dollars(c.expectedCents)}; found ${c.found.length}, ${dollars(c.foundCents)}; written off ${dollars(c.goneCents)}; personal use ${dollars(c.keptCents)}.

Part III before / after: line 35 ${dollars(B[35])} / ${dollars(A[35])}; line 36 ${dollars(B[36])} / ${dollars(A[36])}; line 41 ${dollars(B[41])} / ${dollars(A[41])}; line 42 ${dollars(B[42])} / ${dollars(A[42])}.

## In ${SITE_NAME}

"Count your stock" on the Inventory page: tick, scan a SKU, or fill in the count sheet (${COUNT_SHEET_COLUMNS.join(", ")}) and read it back. Missing items leave inventory on the count's date in one undoable step.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Year-end inventory count", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /furniture-flipping-taxes: the searches furniture flippers make ("furniture flipping taxes", "can I deduct
// paint for flipping furniture", "is furniture flipping taxable"). What sets them apart from other resellers:
// money goes into a piece after it is bought (stain, new pulls, fabric and foam, a hauler to bring it home), so
// the question is where those costs land, and a piece refinished but unsold on December 31 carries them into
// next year. Sources, read 2026-11-30: IRS Publication 334 (2025 returns), chapter 6, on Schedule C lines 37,
// 38, 39 and 41 and on treating inventory as non-incidental materials and supplies; the mileage rates and
// Publication 463 as already quoted on the mileage page; the de minimis rule as on the equipment page. Nothing
// from a marketplace is quoted and the one fee in the year is an invented amount.
// test/furniture-flipping-taxes.test.mjs runs the year through the app's own priceMileage and buildScheduleC.
export const PUB_334_MATERIALS_QUOTE =
  "Materials and supplies, such as hardware and chemicals, used in manufacturing goods are charged to cost of goods sold.";
export const PUB_334_NOT_USED_QUOTE =
  "Those that are not used in the manufacturing process are treated as deferred charges. You deduct them as a business expense when you use them.";
export const PUB_334_FREIGHT_IN_QUOTE =
  "Freight-in, express-in, and cartage-in on raw materials, supplies you use in production, and merchandise you purchase for sale are all part of cost of goods sold.";
export const PUB_334_LABOR_QUOTE =
  "Small merchandisers (wholesalers, retailers, etc.) usually do not have labor costs that can properly be charged to cost of goods sold.";
/** Line 37's own wording on the form, as Publication 334 reproduces it. */
export const LINE_37_FORM_TEXT = "Cost of labor. Do not include any amounts paid to yourself";
export const PUB_334_CLOSING_QUOTE =
  "including, as appropriate, the allocable parts of the cost of raw materials and supplies, direct labor, and overhead expenses";
export const PUB_334_NIMS_QUOTE =
  "you deduct the amounts paid or incurred to acquire or produce the inventoriable items treated as non-incidental materials and supplies in the year in which they are first used or consumed in your operations";
export const FURNITURE_SOURCES_READ_ON = "2026-11-30";
export const FURNITURE_YEAR = 2026;
/** One invented furniture flipper's 2026: six pieces bought one at a time, four sold locally and one online. */
export const FURNITURE_EXAMPLE = {
  pieces: [
    {
      id: "dresser",
      title: "Oak dresser",
      date: "2026-02-07",
      paidCents: 6000,
      materialsCents: 3840,
      materials: "stain, polyurethane, six brass pulls",
      haulingCents: 3500,
      sold: { date: "2026-03-22", cents: 32500, feeCents: 0, how: "local pickup, cash" },
    },
    {
      id: "nightstands",
      title: "Pair of nightstands",
      date: "2026-04-18",
      paidCents: 4000,
      materialsCents: 2275,
      materials: "primer, paint, four knobs",
      haulingCents: 0,
      sold: { date: "2026-05-16", cents: 21000, feeCents: 0, how: "local pickup, cash" },
    },
    {
      id: "chairs",
      title: "Four dining chairs",
      date: "2026-07-25",
      paidCents: 8000,
      materialsCents: 6420,
      materials: "upholstery fabric, foam, staples",
      haulingCents: 0,
      sold: { date: "2026-08-30", cents: 36000, feeCents: 0, how: "local pickup, cash" },
    },
    {
      id: "side",
      title: "Side table",
      date: "2026-09-12",
      paidCents: 1200,
      materialsCents: 930,
      materials: "chalk paint, wax",
      haulingCents: 0,
      sold: {
        date: "2026-10-11",
        cents: 9500,
        feeCents: 975,
        how: "online marketplace, local pickup",
      },
    },
    {
      id: "coffee",
      title: "Coffee table",
      date: "2026-11-01",
      paidCents: 2500,
      materialsCents: 1860,
      materials: "stain, polyurethane",
      haulingCents: 0,
    },
    {
      id: "rocker",
      title: "Rocking chair",
      date: "2026-11-01",
      paidCents: 1500,
      materialsCents: 0,
      materials: "",
      haulingCents: 0,
    },
  ],
  trips: [
    {
      date: "2026-02-07",
      miles: 14.2,
      purpose: "To see and pay for the dresser (a hauler brought it home)",
    },
    { date: "2026-04-18", miles: 8.6, purpose: "Picking up the nightstands" },
    { date: "2026-07-25", miles: 21.3, purpose: "Picking up the chairs" },
    { date: "2026-09-12", miles: 6.4, purpose: "The side table, then the hardware store" },
    {
      date: "2026-11-01",
      miles: 11.8,
      purpose: "Picking up the coffee table and the rocking chair",
    },
  ],
  /** Sandpaper, brushes, tack cloth, drop cloths: used across every piece, not traced to one. */
  suppliesCents: 4680,
  /** A random orbital sander, kept and used: equipment, under the de minimis limit. */
  sander: { date: "2026-02-10", cents: 12900 },
};

/** A piece's whole cost: what was paid, the materials that went into it and the hauling to bring it home. */
export const pieceCost = (p) => p.paidCents + p.materialsCents + p.haulingCents;

/**
 * The year on the form's own lines: purchases on 36, materials on 38, hauling (cartage-in) on 39. The app keeps
 * all three in each piece's cost and the added parts apart ("Add to cost"), so its worksheet gives the same lines.
 */
export function furnitureYear(ex = FURNITURE_EXAMPLE) {
  const sold = ex.pieces.filter((p) => p.sold);
  const sum = (list, f) => list.reduce((s, p) => s + f(p), 0);
  const line36 = sum(ex.pieces, (p) => p.paidCents);
  const line38 = sum(ex.pieces, (p) => p.materialsCents);
  const line39 = sum(ex.pieces, (p) => p.haulingCents);
  const line40 = line36 + line38 + line39;
  const line41 = sum(
    ex.pieces.filter((p) => !p.sold),
    pieceCost,
  );
  const line42 = line40 - line41;
  const line1 = sum(sold, (p) => p.sold.cents);
  const line10 = sum(sold, (p) => p.sold.feeCents);
  const mileage = thriftMileage(ex.trips);
  const line5 = line1 - line42;
  const line28 = mileage.cents + line10 + ex.suppliesCents + ex.sander.cents;
  return {
    mileage,
    lines: {
      1: line1,
      4: line42,
      5: line5,
      9: mileage.cents,
      10: line10,
      22: ex.suppliesCents,
      "27a": ex.sander.cents,
      28: line28,
      31: line5 - line28,
    },
    partIII: { 35: 0, 36: line36, 38: line38, 39: line39, 40: line40, 41: line41, 42: line42 },
  };
}

function furnitureFlippingTaxes() {
  const path = "/furniture-flipping-taxes";
  const title = "Furniture flipping taxes: paint, hauling, profit";
  const description =
    "Is furniture flipping taxable, and where do paint, pulls and hauling go? A refinisher's year worked to Schedule C, with a piece unsold at year end.";
  const ex = FURNITURE_EXAMPLE;
  const y = furnitureYear(ex);
  const m = y.mileage;
  const [h1, h2] = m.byRate;
  const L = y.lines;
  const P = y.partIII;
  const piece = (id) => ex.pieces.find((p) => p.id === id);
  const dresser = piece("dresser");
  const coffee = piece("coffee");
  const unsold = ex.pieces.filter((p) => !p.sold);
  const materialsAll = ex.pieces.reduce((s, p) => s + p.materialsCents, 0);
  const materialsUnsold = unsold.reduce((s, p) => s + p.materialsCents, 0);
  const fate = (p) =>
    p.sold
      ? `sold ${rateDate(p.sold.date)}, ${dollars(p.sold.cents)} (${p.sold.how})`
      : "in stock Dec 31";
  const pieceRows = ex.pieces
    .map(
      (p) =>
        `        <tr><th scope="row">${esc(p.title)}</th><td>${dollars(p.paidCents)}</td><td>${p.materialsCents ? `${dollars(p.materialsCents)} <span class="muted">(${esc(p.materials)})</span>` : "&mdash;"}</td><td>${p.haulingCents ? dollars(p.haulingCents) : "&mdash;"}</td><td>${dollars(pieceCost(p))}</td><td>${esc(fate(p))}</td></tr>`,
    )
    .join("\n");
  const tripRows = ex.trips
    .map(
      (t) =>
        `        <tr><th scope="row">${esc(rateDate(t.date))}</th><td>${esc(t.purpose)}</td><td>${t.miles.toFixed(1)}</td><td>${MILEAGE_RATES.find((r) => t.date >= r.from && t.date <= r.to).cents}¢</td></tr>`,
    )
    .join("\n");
  const rows = (list) =>
    list
      .map(
        ([n, label, c]) =>
          `        <tr><th scope="row">${n}</th><td>${esc(label)}</td><td>${dollars(c)}</td></tr>`,
      )
      .join("\n");
  const partRows = rows([
    ["35", "Inventory at the start of the year (the first year)", P[35]],
    ["36", "Purchases: what the six pieces cost to buy", P[36]],
    ["38", "Materials and supplies: what went into the pieces", P[38]],
    ["39", "Other costs: the hauler who brought the dresser home", P[39]],
    ["40", "Add lines 35 through 39", P[40]],
    ["41", "Inventory at the end of the year (two pieces unsold)", P[41]],
    ["42", "Cost of goods sold", P[42]],
  ]);
  const lineRows = rows([
    ["1", "Gross receipts (the four sales)", L[1]],
    ["4", "Cost of goods sold (line 42)", L[4]],
    ["5", "Gross profit", L[5]],
    ["9", "Car and truck expenses (the five trips)", L[9]],
    ["10", "Commissions and fees (the one online sale)", L[10]],
    ["22", "Supplies (sandpaper, brushes, tack cloth, drop cloths)", L[22]],
    ["27a", "Other expenses (the sander, under the de minimis limit)", L["27a"]],
    ["28", "Total expenses", L[28]],
    ["31", "Net profit", L[31]],
  ]);
  const faqs = [
    {
      q: "Is furniture flipping taxable?",
      a: "The profit is, when you buy pieces in order to fix them up and sell them: that is a business (or, rarely, a hobby), and its profit goes on Schedule C whether you were paid in cash at the curb or through an app, and whether or not a Form 1099-K arrives. Your own furniture sold for less than you paid is different: not income, and the loss is not deductible.",
    },
    {
      q: "Can I deduct the paint and hardware I use to flip furniture?",
      a: `Yes, but usually not as a separate expense the day you buy them. What goes into a piece (stain, paint, new pulls, fabric and foam) is part of that piece's cost, and comes off through cost of goods sold when the piece sells. Publication 334, on Schedule C line 38: “${PUB_334_MATERIALS_QUOTE}” Things used across every piece and not traced to one, like sandpaper and brushes, are supplies, deducted as you use them. In the year on this page, ${dollars(materialsAll)} of materials went into pieces and ${dollars(materialsUnsold)} of it was still in a piece on December 31.`,
    },
    {
      q: "What about the cost of hauling a piece home?",
      a: `Paying someone to bring a piece home is part of what the piece cost. Publication 334, on line 39: “${PUB_334_FREIGHT_IN_QUOTE}” The ${dollars(dresser.haulingCents)} for the dresser's hauler is in its cost. Driving it home in your own car is different: those are business miles, on line 9.`,
    },
    {
      q: "Can I deduct my time spent refinishing?",
      a: `No. Your own work is what the profit pays you for. Line 37 of the form says: “${LINE_37_FORM_TEXT}.” Publication 334 adds: “${PUB_334_LABOR_QUOTE}”`,
    },
    {
      q: "I refinished a piece that hasn't sold yet. When do I deduct the paint?",
      a: `When the piece sells. Its whole cost, materials included, is closing inventory on line 41; Publication 334 describes that line as the value of what is on hand “${PUB_334_CLOSING_QUOTE}”. The coffee table on this page carries ${dollars(pieceCost(coffee))} into ${FURNITURE_YEAR + 1}, its ${dollars(coffee.materialsCents)} of stain and finish included.`,
    },
    {
      q: "Is there a simpler way for a small seller?",
      a: `Possibly. A small business taxpayer may treat inventory as non-incidental materials and supplies, and Publication 334 says that under that method “${PUB_334_NIMS_QUOTE}”. Which method you use is an accounting method, and changing it has rules of its own; it is a question for your tax preparer. The year on this page uses ordinary inventory.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Furniture flipping is buying a tired dresser for $60, giving it a weekend and some stain, and selling it for five times that. On the tax side, the question is where the stain, the new pulls and the hauler go. Most of it is part of the piece's cost, so it comes off when the piece sells, not the day you buy the paint. This page works one invented year to Schedule C.</p>
  <h2>Is it taxable?</h2>
  <p>Buying pieces to fix up and resell is a business, and its profit is taxable whether you were paid in cash at a pickup, by app, or through a marketplace, and whether or not a <a href="${href("/1099-k")}">Form 1099-K</a> arrives. Sales go on <a href="${href("/schedule-c-worksheet")}">Schedule C</a> line 1, and what each piece cost comes off through <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a> as it sells. Selling your own furniture is not part of it: see <a href="${href("/personal-items-or-business")}">personal items, a hobby or a business</a>. Most furniture sells locally, often through <a href="${href("/facebook-marketplace-taxes")}">Facebook Marketplace</a>, so many sales leave no form behind; they still count.</p>
  <h2>Paint, pulls and fabric are part of the piece</h2>
  <p>Schedule C Part III has its own line for what goes into the goods you sell. <a href="${IRS_PUB_334}">Publication 334</a>, on line 38: &ldquo;${esc(PUB_334_MATERIALS_QUOTE)}&rdquo; The publication writes this for manufacturing; refinishing a piece is the nearest fit, so the stain on a dresser and the fabric on a set of chairs go into that piece's cost. What you use across every piece and cannot trace to one, sandpaper, brushes, tack cloth, drop cloths, is supplies: &ldquo;${esc(PUB_334_NOT_USED_QUOTE)}&rdquo; That puts them on line 22. Tools you keep, like a sander, are equipment: under the de minimis limit they can be deducted at once, as <a href="${href("/home-office-and-equipment")}">home office and equipment</a> explains. Where a cost falls between the two is a call for you and your preparer; the difference is when it is deducted, not whether.</p>
  <h2>Hauling and miles</h2>
  <p>A hauler, a delivery fee or a rented truck to bring a piece home is part of its cost too. Publication 334, on line 39: &ldquo;${esc(PUB_334_FREIGHT_IN_QUOTE)}&rdquo; Driving pieces home in your own car is business mileage instead, and so is the trip to the hardware store for a piece's materials; whether a particular drive counts follows <a href="${IRS_PUB_463}">Publication 463</a>. In 2026 a mile is ${h1.cents} cents until June 30 and ${h2.cents} cents from July 1 (<a href="${IRS_MILEAGE}">IRS standard mileage rates</a>, read ${esc(MILEAGE_RATES_CHECKED_ON)}). More on the log: <a href="${href("/mileage-deduction")}">the mileage deduction for resellers</a>.</p>
  <h2>Your own time is not a cost</h2>
  <p>A weekend of sanding is what the profit pays you for, not a deduction. The form's line 37 reads &ldquo;${esc(LINE_37_FORM_TEXT)}&rdquo;, and Publication 334 adds: &ldquo;${esc(PUB_334_LABOR_QUOTE)}&rdquo;</p>
  <h2>The piece that hasn't sold by December 31</h2>
  <p>Because the materials are part of a piece, a piece refinished in November and still unsold at New Year carries them with it. Its whole cost, purchase, materials and hauling, is closing inventory on line 41, and comes off in the year it sells. Publication 334 describes line 41 as the closing inventory &ldquo;${esc(PUB_334_CLOSING_QUOTE)}&rdquo;. A year-end count, item by item, is how you know which pieces those are: see <a href="${href("/year-end-inventory-count")}">the year-end inventory count</a>.</p>
  <h2>One furniture flipper's year</h2>
  <div class="worked">
    <p class="muted">An invented 2026: six pieces bought one at a time, four sold locally for cash and one through an online marketplace whose fee is an invented amount, not any site's rate.</p>
    <div class="table-scroll"><table>
      <caption>The pieces</caption>
      <thead><tr><th scope="col">Piece</th><th scope="col">Paid</th><th scope="col">Materials</th><th scope="col">Hauling</th><th scope="col">Its cost</th><th scope="col">This year</th></tr></thead>
      <tbody>
${pieceRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Trips in your own car</caption>
      <thead><tr><th scope="col">Date</th><th scope="col">Where and why</th><th scope="col">Miles</th><th scope="col">Rate</th></tr></thead>
      <tbody>
${tripRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C Part III</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${partRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C, the lines this year uses</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${lineRows}
      </tbody>
    </table></div>
  </div>
  <p>Of the ${dollars(materialsAll)} spent on materials, ${dollars(materialsAll - materialsUnsold)} went into pieces that sold and is in this year's cost of goods; the coffee table's ${dollars(coffee.materialsCents)} waits in line 41 with the rest of its cost. Had every can of stain been deducted as supplies the day it was bought, this year's profit would be ${dollars(materialsUnsold)} lower and next year's ${dollars(materialsUnsold)} higher: the same total, in a different year. The ${m.miles.toFixed(1)} miles are worth ${dollars(L[9])}: ${h1.miles.toFixed(1)} before July 1 at ${h1.cents}¢ and ${h2.miles.toFixed(1)} after at ${h2.cents}¢.</p>
  <h2>The year in ${esc(SITE_NAME)}</h2>
  <p>On the Inventory page, add each piece with what you paid. When you buy its stain or new pulls, or pay a hauler, &ldquo;Add to cost&rdquo; on that piece adds the amount to its cost with the day you spent it, as materials or as another cost, so the materials go wherever the piece goes: into cost of goods when its sale is linked, into closing inventory while it waits. Shared supplies and the sander are expenses (Supplies, Equipment), and trips go in the mileage log, priced at the rate on each trip's day. Cash sales are typed in; a marketplace's own sales report brings its fees to line 10. The worksheet keeps what each piece was bought for on line 36 and puts the materials and hauling on lines 38 and 39 in the year you spent them: here lines 38 (${dollars(y.partIII[38])}) and 39 (${dollars(y.partIII[39])}), as in the table above. <code>test/furniture-flipping-taxes.test.mjs</code> runs this year through the app's own worksheet.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  <p class="muted">The rules quoted are from IRS Publication 334 (for 2025 returns), chapter 6, read ${esc(FURNITURE_SOURCES_READ_ON)}, and the IRS pages linked here; the year above is invented.</p>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "furniture" })}</div>`;
  const text = `# ${title}

Furniture flipping: money goes into a piece after it is bought (stain, pulls, fabric, a hauler), and most of it is part of the piece's cost, deducted when the piece sells.

## Is it taxable?

Buying pieces to fix up and resell is a business: sales on Schedule C line 1, each piece's cost through cost of goods sold as it sells. Cash pickups count. Your own furniture sold at a loss is not income.

## Materials

Publication 334 (${IRS_PUB_334}), line 38: "${PUB_334_MATERIALS_QUOTE}" Shared supplies not traced to one piece: "${PUB_334_NOT_USED_QUOTE}" (line 22). Tools you keep are equipment.

## Hauling, miles and your time

Line 39: "${PUB_334_FREIGHT_IN_QUOTE}" Your own car: business miles on line 9; 2026 is ${h1.cents}¢ to June 30, ${h2.cents}¢ from July 1 (${IRS_MILEAGE}, read ${MILEAGE_RATES_CHECKED_ON}). Line 37: "${LINE_37_FORM_TEXT}." Publication 334: "${PUB_334_LABOR_QUOTE}"

## Unsold at year end

The piece's whole cost, materials included, is closing inventory on line 41 ("${PUB_334_CLOSING_QUOTE}").

## One invented year (2026)

${mdList(
  ex.pieces.map(
    (p) =>
      `${p.title}: paid ${dollars(p.paidCents)}${p.materialsCents ? `, materials ${dollars(p.materialsCents)} (${p.materials})` : ""}${p.haulingCents ? `, hauling ${dollars(p.haulingCents)}` : ""}; cost ${dollars(pieceCost(p))}; ${fate(p)}.`,
  ),
)}
- Trips: ${ex.trips.map((t) => `${t.date} ${t.miles} mi`).join(", ")}; ${m.miles} miles, line 9 ${dollars(L[9])}.
- Supplies ${dollars(ex.suppliesCents)} (line 22); sander ${dollars(ex.sander.cents)} (line 27a, de minimis).

Part III: line 36 ${dollars(P[36])}, line 38 ${dollars(P[38])}, line 39 ${dollars(P[39])}, line 40 ${dollars(P[40])}, line 41 ${dollars(P[41])}, line 42 ${dollars(P[42])}. Schedule C: line 1 ${dollars(L[1])}, line 5 ${dollars(L[5])}, line 9 ${dollars(L[9])}, line 10 ${dollars(L[10])}, line 22 ${dollars(L[22])}, line 27a ${dollars(L["27a"])}, line 28 ${dollars(L[28])}, line 31 ${dollars(L[31])}. ${SITE_NAME}'s worksheet gives the same Part III, with "Add to cost" keeping materials (line 38) and hauling (line 39) apart from the purchase price. The fee is an invented amount.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Furniture flipping taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /retail-arbitrage-taxes: the searches retail arbitrage sellers make ("retail arbitrage taxes", "is sales tax
// part of cost of goods sold", "do I pay taxes on retail arbitrage"). What sets them apart: they buy new goods at
// full retail checkouts, so every receipt carries sales tax and often a coupon, an unsold item can go back to the
// store for a refund, and a deal is sometimes kept for the house. Sources, read 2026-11-30: IRS Publication 334
// (2025 returns), chapter 8 on sales tax and chapter 6 on Schedule C line 36 (trade discounts, purchase returns,
// merchandise withdrawn for personal use). Nothing from a store or marketplace is quoted; the year, its tax rate
// and its fees are invented. test/retail-arbitrage-taxes.test.mjs runs each receipt through the app's own
// allocateLotCost ("receipt" split) and the year through priceMileage and buildScheduleC.
export const ARBITRAGE_SOURCES_READ_ON = "2026-11-30";
export const PUB_334_SALES_TAX_QUOTE =
  "If the property is merchandise bought for resale, the sales tax is part of the cost of the merchandise.";
export const PUB_334_TRADE_DISCOUNT_QUOTE =
  "You must use the prices you pay (not the stated prices) in figuring your cost of purchases.";
export const PUB_334_RETURNS_QUOTE =
  "You must deduct all returns and allowances from your total purchases during the year.";
export const PUB_334_WITHDRAWN_QUOTE =
  "If you withdraw merchandise for your personal or family use, you must exclude this cost from the total amount of merchandise you bought for sale.";
export const ARBITRAGE_YEAR = 2026;
/**
 * One invented retail arbitrage seller's 2026: three store receipts (sales tax at an invented 7.25%, one with a
 * $10 store coupon), one item taken back for a refund, one kept for the kitchen, one unsold on December 31. Sales
 * go through an online marketplace; its fees and the labels are invented amounts, not any site's rates.
 */
export const ARBITRAGE_EXAMPLE = {
  receipts: [
    {
      id: "march",
      title: "Clearance run, March",
      date: "2026-03-14",
      totalCents: 8575,
      note: "$79.95 of shelf prices plus $5.80 sales tax",
      items: [
        {
          id: "lego",
          title: "Building set",
          priceCents: 3999,
          sold: { date: "2026-04-20", cents: 8999, feeCents: 1350, labelCents: 0 },
        },
        {
          id: "blender",
          title: "Blender",
          priceCents: 2497,
          sold: { date: "2026-05-02", cents: 5499, feeCents: 825, labelCents: 940 },
        },
        {
          id: "game",
          title: "Board game",
          priceCents: 1499,
          returned: { date: "2026-03-28", refundCents: 1608 },
        },
      ],
    },
    {
      id: "june",
      title: "Toy aisle and electronics, June",
      date: "2026-06-06",
      totalCents: 9649,
      note: "$99.97 of shelf prices, a $10.00 store coupon, plus $6.52 sales tax",
      items: [
        {
          id: "fryer",
          title: "Air fryer",
          priceCents: 5999,
          sold: { date: "2026-07-15", cents: 11999, feeCents: 1800, labelCents: 1420 },
        },
        {
          id: "phones",
          title: "Headphones",
          priceCents: 2999,
          sold: { date: "2026-08-03", cents: 6499, feeCents: 975, labelCents: 610 },
        },
        { id: "figure", title: "Collectible figure", priceCents: 999 },
      ],
    },
    {
      id: "november",
      title: "Holiday sale, November",
      date: "2026-11-27",
      totalCents: 26810,
      note: "$249.98 of shelf prices plus $18.12 sales tax",
      items: [
        { id: "mixer", title: "Stand mixer", priceCents: 19999, kept: "2026-12-01" },
        {
          id: "videogame",
          title: "Video game",
          priceCents: 4999,
          sold: { date: "2026-12-12", cents: 7999, feeCents: 1200, labelCents: 485 },
        },
      ],
    },
  ],
  trips: [
    { date: "2026-03-14", miles: 16.8, purpose: "Two stores' clearance aisles, the March receipt" },
    { date: "2026-03-28", miles: 8.2, purpose: "Back to the store to return the board game" },
    { date: "2026-06-06", miles: 23.5, purpose: "Three stores, the June receipt" },
    { date: "2026-11-27", miles: 12.4, purpose: "One store's holiday sale" },
  ],
  /** Poly mailers, boxes, tape and a label printer's labels. */
  suppliesCents: 2240,
};

/**
 * A receipt after its returns: the refund comes off the receipt's total (what the store gave back, tax
 * included) and the returned item leaves the lot, as the app does when the item is deleted and the lot's total
 * lowered. What is left is split over the remaining items in proportion to their shelf prices.
 */
export function receiptShares(r) {
  const kept = r.items.filter((i) => !i.returned);
  const refunds = r.items.reduce((s, i) => s + (i.returned ? i.returned.refundCents : 0), 0);
  const totalCents = r.totalCents - refunds;
  const shelf = kept.reduce((s, i) => s + i.priceCents, 0);
  const parts = kept.map((i, k) => ({
    id: i.id,
    k,
    cents: Math.floor((totalCents * i.priceCents) / shelf),
    rem: (totalCents * i.priceCents) % shelf,
  }));
  let extra = totalCents - parts.reduce((s, p) => s + p.cents, 0);
  for (const p of [...parts].sort((a, b) => b.rem - a.rem || a.k - b.k)) {
    if (extra-- <= 0) break;
    p.cents += 1;
  }
  return { totalCents, refunds, shelf, shares: parts.map(({ id, cents }) => ({ id, cents })) };
}

/** Every item still in the books, with its cost (its share of its receipt) and what happened to it. */
export function arbitrageItems(ex = ARBITRAGE_EXAMPLE) {
  const out = [];
  for (const r of ex.receipts) {
    const { shares } = receiptShares(r);
    for (const i of r.items.filter((x) => !x.returned)) {
      out.push({
        ...i,
        receipt: r.id,
        acquiredDate: r.date,
        costCents: shares.find((s) => s.id === i.id).cents,
      });
    }
  }
  return out;
}

/** The year's Schedule C lines and Part III, worked here; the test checks them against the app's worksheet. */
export function arbitrageYear(ex = ARBITRAGE_EXAMPLE) {
  const items = arbitrageItems(ex);
  const sold = items.filter((i) => i.sold);
  const sum = (list, f) => list.reduce((s, i) => s + f(i), 0);
  const purchasesCents = sum(items, (i) => i.costCents);
  const keptCents = sum(
    items.filter((i) => i.kept),
    (i) => i.costCents,
  );
  const closingCents = sum(
    items.filter((i) => !i.sold && !i.kept),
    (i) => i.costCents,
  );
  const line36 = purchasesCents - keptCents;
  const line42 = line36 - closingCents;
  const line1 = sum(sold, (i) => i.sold.cents);
  const line10 = sum(sold, (i) => i.sold.feeCents);
  const postage = sum(sold, (i) => i.sold.labelCents);
  const mileage = thriftMileage(ex.trips);
  const line5 = line1 - line42;
  const line28 = mileage.cents + line10 + ex.suppliesCents + postage;
  const shelfAll = sum(
    ex.receipts.flatMap((r) => r.items),
    (i) => i.priceCents,
  );
  const paidAll = sum(ex.receipts, (r) => r.totalCents);
  const refunds = sum(ex.receipts, (r) => receiptShares(r).refunds);
  return {
    items,
    mileage,
    purchasesCents,
    keptCents,
    closingCents,
    shelfAll,
    paidAll,
    refunds,
    lines: {
      1: line1,
      4: line42,
      5: line5,
      9: mileage.cents,
      10: line10,
      22: ex.suppliesCents,
      "27a": postage,
      28: line28,
      31: line5 - line28,
    },
    partIII: { 35: 0, 36: line36, 40: line36, 41: closingCents, 42: line42 },
  };
}

function retailArbitrageTaxes() {
  const path = "/retail-arbitrage-taxes";
  const title = "Retail arbitrage taxes: sales tax, coupons, returns";
  const description =
    "Is the sales tax you pay on retail arbitrage buys deductible? Yes, as part of each item's cost. Three receipts, a return and a kept item, worked to Schedule C.";
  const ex = ARBITRAGE_EXAMPLE;
  const y = arbitrageYear(ex);
  const m = y.mileage;
  const [h1, h2] = m.byRate;
  const L = y.lines;
  const P = y.partIII;
  const item = (id) => y.items.find((i) => i.id === id);
  const lego = item("lego");
  const mixer = item("mixer");
  const figure = item("figure");
  const march = ex.receipts[0];
  const june = ex.receipts[1];
  const game = march.items.find((i) => i.id === "game");
  const marchAfter = receiptShares(march);
  const taxAll = y.paidAll + 1000 - y.shelfAll; // the June coupon took $10.00 off before tax
  const fate = (i) =>
    i.sold
      ? `sold ${rateDate(i.sold.date)}, ${dollars(i.sold.cents)}`
      : i.kept
        ? `kept for the kitchen ${rateDate(i.kept)}`
        : "in stock Dec 31";
  const receiptRows = ex.receipts
    .map(
      (r) =>
        `        <tr><th scope="row">${esc(rateDate(r.date))}</th><td>${esc(r.note)}</td><td>${dollars(r.totalCents)}</td></tr>`,
    )
    .join("\n");
  const itemRows = ex.receipts
    .flatMap((r) =>
      r.items.map((i) => {
        if (i.returned)
          return `        <tr><th scope="row">${esc(i.title)}</th><td>${dollars(i.priceCents)}</td><td>&mdash;</td><td>returned ${esc(rateDate(i.returned.date))}, ${dollars(i.returned.refundCents)} refunded</td></tr>`;
        const it = item(i.id);
        return `        <tr><th scope="row">${esc(i.title)}</th><td>${dollars(i.priceCents)}</td><td>${dollars(it.costCents)}</td><td>${esc(fate(it))}</td></tr>`;
      }),
    )
    .join("\n");
  const tripRows = ex.trips
    .map(
      (t) =>
        `        <tr><th scope="row">${esc(rateDate(t.date))}</th><td>${esc(t.purpose)}</td><td>${t.miles.toFixed(1)}</td><td>${MILEAGE_RATES.find((r) => t.date >= r.from && t.date <= r.to).cents}¢</td></tr>`,
    )
    .join("\n");
  const rows = (list) =>
    list
      .map(
        ([n, label, c]) =>
          `        <tr><th scope="row">${n}</th><td>${esc(label)}</td><td>${dollars(c)}</td></tr>`,
      )
      .join("\n");
  const partRows = rows([
    ["35", "Inventory at the start of the year (the first year)", P[35]],
    ["36", "Purchases, tax included, less the return and the mixer kept", P[36]],
    ["40", "Add lines 35 through 39", P[40]],
    ["41", "Inventory at the end of the year (the figure)", P[41]],
    ["42", "Cost of goods sold", P[42]],
  ]);
  const lineRows = rows([
    ["1", "Gross receipts (the five sales)", L[1]],
    ["4", "Cost of goods sold (line 42)", L[4]],
    ["5", "Gross profit", L[5]],
    ["9", "Car and truck expenses (the four trips)", L[9]],
    ["10", "Commissions and fees (the marketplace's fees)", L[10]],
    ["22", "Supplies (mailers, boxes, tape, labels)", L[22]],
    ["27a", "Other expenses (shipping labels)", L["27a"]],
    ["28", "Total expenses", L[28]],
    ["31", "Net profit", L[31]],
  ]);
  const faqs = [
    {
      q: "Do I pay taxes on retail arbitrage?",
      a: "On the profit, yes. Buying goods in stores to resell online is a business, and its profit goes on Schedule C whether or not a marketplace sends you a Form 1099-K. What you report is the sales, less what the goods cost you, less the fees, postage, supplies and miles that made the sales.",
    },
    {
      q: "Can I deduct the sales tax I pay when I buy inventory?",
      a: `Yes, but not as a separate tax deduction: it is part of what each item cost. Publication 334: “${PUB_334_SALES_TAX_QUOTE}” So it comes off when the item sells, through cost of goods sold, and sits in closing inventory while the item waits. In the year on this page ${dollars(taxAll)} of sales tax was paid across three receipts, and each item carries its share.`,
    },
    {
      q: "What cost do I use when I bought something with a coupon?",
      a: `What you paid, not the price on the tag. Publication 334 says of trade discounts: “${PUB_334_TRADE_DISCOUNT_QUOTE}” The June receipt on this page had a $10.00 store coupon; its items' costs add up to the receipt's total, so the coupon is already out of them.`,
    },
    {
      q: "What if I return an item to the store?",
      a: `Then it was never part of the year's purchases. Publication 334: “${PUB_334_RETURNS_QUOTE}” The board game on this page went back for ${dollars(game.returned.refundCents)}, tax included; it leaves the books and the March receipt's cost is ${dollars(marchAfter.totalCents)}.`,
    },
    {
      q: "I kept one of the things I bought to resell. What happens to its cost?",
      a: `It comes out of purchases, so it is not deducted. Publication 334: “${PUB_334_WITHDRAWN_QUOTE}” The stand mixer on this page, ${dollars(mixer.costCents)} with its tax, was taken for the kitchen in December and is not in line 36.`,
    },
    {
      q: "Can I avoid paying sales tax with a resale certificate?",
      a: "Sometimes. Many states let a reseller buy goods for resale without tax on a resale certificate, but each state has its own rules and forms, and a store does not have to take one at a checkout. Where you do pay the tax, it is part of the item's cost, as above. More on certificates and who collects tax when you sell: sales tax for resellers.",
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Retail arbitrage is buying new goods on clearance or sale in a store and reselling them online for more. On the tax side it is an ordinary reselling business, with three twists: every receipt carries sales tax, many carry a coupon, and some items go back to the store or stay in the house. The tax and the coupon belong in each item's cost; the return and the kept item come out of purchases. This page works one invented year to Schedule C.</p>
  <h2>Is it taxable?</h2>
  <p>Buying to resell is a business, and its profit is taxable whether or not a <a href="${href("/1099-k")}">Form 1099-K</a> arrives. Sales go on <a href="${href("/schedule-c-worksheet")}">Schedule C</a> line 1, and what each item cost comes off through <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a> as it sells. Selling on Amazon? <a href="${href("/amazon-taxes")}">Amazon seller taxes</a> covers its reports and fees; on eBay, <a href="${href("/ebay-taxes")}">eBay seller taxes</a>.</p>
  <h2>The sales tax you pay is part of each item's cost</h2>
  <p>The tax on a receipt for goods you bought to resell is not a separate deduction; it is part of what the goods cost. <a href="${IRS_PUB_334}">Publication 334</a>: &ldquo;${esc(PUB_334_SALES_TAX_QUOTE)}&rdquo; That matters because a receipt's tax is one figure at the bottom, not a figure per item. Typing each item's shelf price as its cost leaves the tax out of every item, so it is never in cost of goods or in closing inventory. The fix is to share the receipt's total over its items in proportion to their prices: an item that was half the shelf total carries half the tax.</p>
  <h2>Coupons and discounts come off</h2>
  <p>The cost is what you paid. Publication 334, on trade discounts: &ldquo;${esc(PUB_334_TRADE_DISCOUNT_QUOTE)}&rdquo; A store coupon or a register discount on a whole receipt is shared the same way as the tax: when the items share the receipt's total, the discount is already out of each one.</p>
  <h2>Returns and the things you keep</h2>
  <p>An item that goes back to the store unsold was never part of the year's purchases: &ldquo;${esc(PUB_334_RETURNS_QUOTE)}&rdquo; Take it out of the books and lower the receipt's total by the refund. An item you keep for yourself is out of purchases too: &ldquo;${esc(PUB_334_WITHDRAWN_QUOTE)}&rdquo; Its cost is not deducted; you bought it, in the end, for the house. Stock that is still unsold on December 31 is closing inventory on line 41, deducted when it sells; see <a href="${href("/unsold-inventory")}">unsold inventory</a> and <a href="${href("/year-end-inventory-count")}">the year-end inventory count</a>.</p>
  <h2>Miles to the stores</h2>
  <p>Driving from store to store to source, and back to return something, is business mileage. Whether a particular drive counts follows <a href="${IRS_PUB_463}">Publication 463</a>. In 2026 a mile is ${h1.cents} cents until June 30 and ${h2.cents} cents from July 1 (<a href="${IRS_MILEAGE}">IRS standard mileage rates</a>, read ${esc(MILEAGE_RATES_CHECKED_ON)}). More on the log: <a href="${href("/mileage-deduction")}">the mileage deduction for resellers</a>.</p>
  <h2>One retail arbitrage seller's year</h2>
  <div class="worked">
    <p class="muted">An invented 2026: three receipts at an invented 7.25% sales tax, sales through an online marketplace whose fees and labels are invented amounts, not any site's rates.</p>
    <div class="table-scroll"><table>
      <caption>The receipts</caption>
      <thead><tr><th scope="col">Date</th><th scope="col">On the receipt</th><th scope="col">Total paid</th></tr></thead>
      <tbody>
${receiptRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Each item: its shelf price, and its cost as its share of the receipt</caption>
      <thead><tr><th scope="col">Item</th><th scope="col">Shelf price</th><th scope="col">Its cost</th><th scope="col">This year</th></tr></thead>
      <tbody>
${itemRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Trips in your own car</caption>
      <thead><tr><th scope="col">Date</th><th scope="col">Where and why</th><th scope="col">Miles</th><th scope="col">Rate</th></tr></thead>
      <tbody>
${tripRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C Part III</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${partRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C, the lines this year uses</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${lineRows}
      </tbody>
    </table></div>
  </div>
  <p>The building set was ${dollars(lego.priceCents)} on the shelf and costs ${dollars(lego.costCents)}: its share of the March receipt once the board game's refund came off. The June coupon is spread the same way, so the collectible figure, ${dollars(figure.priceCents)} on the shelf, waits in closing inventory at ${dollars(figure.costCents)}. Had each item been booked at its shelf price, the tax would be missing from the ${dollars(P[42])} of cost of goods and from line 41, and the coupon would be counted as if it had been paid. The ${m.miles.toFixed(1)} miles are worth ${dollars(L[9])}: ${h1.miles.toFixed(1)} before July 1 at ${h1.cents}¢ and ${h2.miles.toFixed(1)} after at ${h2.cents}¢.</p>
  <h2>The year in ${esc(SITE_NAME)}</h2>
  <p>On the Inventory page, add each receipt as a lot: its date, the store, the total you paid (tax included, coupons taken off) and &ldquo;Split the cost by each item's price on the receipt&rdquo;. Type one item per line with its shelf price, or read a photo of the receipt into the form, and keep the photo with the lot. The form says how much the total adds to the prices (the tax) or takes off (a coupon), and the items share the total in proportion, so every cent is in an item. For a return, &ldquo;Returned to the store&rdquo; on the item asks the day and the refund, takes the item out and lowers the lot's total by the refund in one step, and notes the return on the lot; the other items' shares follow, and a restocking fee the store kept stays in the lot. A return in the new year for a December receipt leaves last year as you filed it: the item comes out of stock on the day it went back, and the refund comes off the new year's purchases. Mark a kept item &ldquo;personal use&rdquo; with the day, and it leaves line 36. Trips go in the mileage log, priced at the rate on each trip's day, and a marketplace's own sales report brings its fees to line 10 and links each sale to its item by SKU. <code>test/retail-arbitrage-taxes.test.mjs</code> runs each receipt through the app's own split and the year through its worksheet.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  <p>Resale certificates and the sales tax you collect when you sell: <a href="${href("/reseller-sales-tax")}">sales tax for resellers</a>.</p>
  <p class="muted">The rules quoted are from IRS Publication 334 (for 2025 returns), chapters 6 and 8, read ${esc(ARBITRAGE_SOURCES_READ_ON)}, and the IRS pages linked here; the year above, its tax rate and its fees are invented.</p>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "arbitrage" })}</div>`;
  const text = `# ${title}

Retail arbitrage: new goods bought in stores to resell online. The sales tax and coupons on each receipt belong in the items' costs; returns and items kept come out of purchases.

## Is it taxable?

Buying to resell is a business: sales on Schedule C line 1, each item's cost through cost of goods sold as it sells, with or without a 1099-K.

## Sales tax, coupons, returns, items kept

Publication 334 (${IRS_PUB_334}): "${PUB_334_SALES_TAX_QUOTE}" On trade discounts: "${PUB_334_TRADE_DISCOUNT_QUOTE}" Returns: "${PUB_334_RETURNS_QUOTE}" Items kept: "${PUB_334_WITHDRAWN_QUOTE}" A receipt's total, shared over its items in proportion to their shelf prices, puts each item's part of the tax and the coupons in its own cost.

## Miles

Sourcing and return trips are business miles on line 9; 2026 is ${h1.cents}¢ to June 30, ${h2.cents}¢ from July 1 (${IRS_MILEAGE}, read ${MILEAGE_RATES_CHECKED_ON}).

## One invented year (2026)

${mdList(ex.receipts.map((r) => `${r.date}, ${r.title}: ${r.note}; paid ${dollars(r.totalCents)}.`))}
${mdList(
  ex.receipts.flatMap((r) =>
    r.items.map((i) =>
      i.returned
        ? `${i.title}: shelf ${dollars(i.priceCents)}; returned ${i.returned.date}, ${dollars(i.returned.refundCents)} refunded.`
        : `${i.title}: shelf ${dollars(i.priceCents)}, cost ${dollars(item(i.id).costCents)}; ${fate(item(i.id))}.`,
    ),
  ),
)}
- Trips: ${ex.trips.map((t) => `${t.date} ${t.miles} mi`).join(", ")}; ${m.miles} miles, line 9 ${dollars(L[9])}.
- Supplies ${dollars(ex.suppliesCents)} (line 22).

Part III: line 36 ${dollars(P[36])}, line 40 ${dollars(P[40])}, line 41 ${dollars(P[41])}, line 42 ${dollars(P[42])}. Schedule C: line 1 ${dollars(L[1])}, line 5 ${dollars(L[5])}, line 9 ${dollars(L[9])}, line 10 ${dollars(L[10])}, line 22 ${dollars(L[22])}, line 27a ${dollars(L["27a"])}, line 28 ${dollars(L[28])}, line 31 ${dollars(L[31])}. The tax rate and fees are invented.

## In ${SITE_NAME}

Each receipt is a lot split "by each item's price on the receipt": the total paid is shared in proportion to the shelf prices, so the tax and coupons land in each item's cost. A return: delete the item, lower the lot's total by the refund. A kept item: mark it personal use.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Retail arbitrage taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

function notFound() {
  return {
    path: "/404",
    title: "Page not found",
    description: "This page doesn't exist.",
    noindex: true,
    body: `<section class="wrap narrow">
  <h1>Page not found</h1>
  <p><a href="${href("/")}">Go to the ${esc(SITE_NAME)} home page</a>.</p>
</section>`,
  };
}

/** The pages a feature card can link to (the home page's cards name them by path). */
function guidePages() {
  return [
    platformsIndex(),
    scheduleC(),
    form1099k(),
    costOfGoodsSold(),
    inventorySpreadsheet(),
    sellThrough(),
    depositCheck(),
    mileageDeduction(),
    homeOfficeAndEquipment(),
    taxDeductions(),
    salesTax(),
    estimatedTax(),
    compare(),
  ];
}

// /crosslisting-taxes: the searches crosslisters make ("crosslisting taxes", "selling on multiple platforms taxes",
// "do I get a 1099-K from each platform", "which platform makes me the most money"). What sets them apart: one
// stock of items is listed on several marketplaces at once, each marketplace counts its own 1099-K threshold, so
// the forms that arrive add up to less than the year's sales, the fees differ by platform, and now and then one
// item sells on two platforms within the hour and the second order is cancelled and refunded. No new outside
// source: the 1099-K threshold is the IRS sentence already quoted on the PayPal page (IRS_1099K_THRESHOLD_QUOTE)
// and box 1a's definition the one on the 1099-K page (BOX_1A_QUOTE). No platform's fee rate is stated: every
// amount is invented. test/crosslisting-taxes.test.mjs runs the year through the app's own fullyRefundedOrderIds,
// buildScheduleC, buildPnl and reconcile1099k.
export const CROSSLIST_YEAR = 2026;
/**
 * One invented crosslister's 2026, by platform: what buyers paid for items and shipping, the orders, the fees
 * and labels each report showed, and the cost of the items each platform sold. eBay's figures include the
 * cancelled double sale (`doubleSale`), refunded in full.
 */
export const CROSSLIST_EXAMPLE = {
  platforms: [
    {
      id: "ebay",
      name: "eBay",
      orders: 238,
      itemCents: 2184000,
      shippingChargedCents: 231500,
      feeCents: 301900,
      labelCents: 228600,
      cogsCents: 652000,
    },
    {
      id: "poshmark",
      name: "Poshmark",
      orders: 291,
      itemCents: 1746000,
      shippingChargedCents: 0,
      feeCents: 349200,
      labelCents: 0,
      cogsCents: 541000,
    },
    {
      id: "mercari",
      name: "Mercari",
      orders: 132,
      itemCents: 873000,
      shippingChargedCents: 0,
      feeCents: 87300,
      labelCents: 61200,
      cogsCents: 289000,
    },
    {
      id: "depop",
      name: "Depop",
      orders: 47,
      itemCents: 396000,
      shippingChargedCents: 41000,
      feeCents: 15840,
      labelCents: 0,
      cogsCents: 134000,
    },
  ],
  /** Inventory: on hand Jan 1 (last year's line 41), bought in 2026, on hand Dec 31. */
  openingCents: 412000,
  purchasesCents: 1690000,
  closingCents: 486000,
  /** The crosslisting tool, $29.99 a month (an invented price). */
  toolMonthlyCents: 2999,
  /** Mailers, tape, tissue. */
  suppliesCents: 48500,
  /** One coat listed on three platforms, sold on one. */
  coat: {
    title: "Wool coat",
    costCents: 1400,
    listedOn: ["eBay", "Poshmark", "Mercari"],
    soldOn: "Mercari",
    soldCents: 6800,
  },
  /** Leather boots sold on Poshmark and on eBay the same hour; the eBay order was cancelled and refunded. */
  doubleSale: {
    title: "Leather boots",
    costCents: 2200,
    keptBy: "Poshmark",
    cancelledOn: "eBay",
    date: "2026-04-18",
    itemCents: 8500,
    shippingChargedCents: 900,
  },
};

/** Federal 1099-K reporting, per platform: over $20,000 and more than 200 transactions (IRS_1099K_THRESHOLD_QUOTE). */
export function crosslistFederalForm(p) {
  return p.itemCents + p.shippingChargedCents > 2000000 && p.orders > 200;
}

/** The year's figures, worked here; the test checks them against the app's own P&L, worksheet and 1099-K check. */
export function crosslistYear(ex = CROSSLIST_EXAMPLE) {
  const ds = ex.doubleSale;
  const refundCents = ds.itemCents + ds.shippingChargedCents;
  const platforms = ex.platforms.map((p) => {
    const grossCents = p.itemCents + p.shippingChargedCents;
    const refunds = p.name === ds.cancelledOn ? refundCents : 0;
    const netCents = grossCents - refunds - p.feeCents - p.labelCents - p.cogsCents;
    return {
      ...p,
      grossCents,
      refundCents: refunds,
      federalForm: crosslistFederalForm(p),
      netCents,
      /** Cents kept per dollar of sales, after fees, labels and what the items cost. */
      keptPerDollar: Math.round((netCents / (grossCents - refunds)) * 100),
    };
  });
  const sum = (k) => platforms.reduce((s, p) => s + p[k], 0);
  const line1 = sum("grossCents");
  const line2 = refundCents;
  const line3 = line1 - line2;
  const line42 = ex.openingCents + ex.purchasesCents - ex.closingCents;
  const line5 = line3 - line42;
  const toolCents = ex.toolMonthlyCents * 12;
  const line10 = sum("feeCents");
  const line27a = sum("labelCents") + toolCents;
  const line28 = line10 + ex.suppliesCents + line27a;
  const withForm = platforms.filter((p) => p.federalForm);
  return {
    platforms,
    toolCents,
    formsCents: withForm.reduce((s, p) => s + p.grossCents, 0),
    formsCount: withForm.length,
    orders: sum("orders"),
    lines: {
      1: line1,
      2: line2,
      3: line3,
      4: line42,
      5: line5,
      10: line10,
      22: ex.suppliesCents,
      "27a": line27a,
      28: line28,
      31: line5 - line28,
    },
    partIII: {
      35: ex.openingCents,
      36: ex.purchasesCents,
      40: ex.openingCents + ex.purchasesCents,
      41: ex.closingCents,
      42: line42,
    },
  };
}

function crosslistingTaxes() {
  const path = "/crosslisting-taxes";
  const title = "Crosslisting taxes: one stock, several platforms";
  const description =
    "Selling on several platforms? Each counts its own 1099-K threshold, one item sells once, a double sale is refunded: a crosslister's year worked to Schedule C.";
  const ex = CROSSLIST_EXAMPLE;
  const y = crosslistYear(ex);
  const L = y.lines;
  const P = y.partIII;
  const ds = ex.doubleSale;
  const coat = ex.coat;
  const pct = (n) => `${n}¢`;
  const best = [...y.platforms].sort((a, b) => b.keptPerDollar - a.keptPerDollar)[0];
  const formRows = y.platforms
    .map(
      (p) =>
        `        <tr><th scope="row">${esc(p.name)}</th><td>${dollars(p.grossCents)}</td><td>${num(p.orders)}</td><td>${p.federalForm ? "Yes" : "No (federal); a state may be lower"}</td></tr>`,
    )
    .join("\n");
  const platformRows = y.platforms
    .map(
      (p) =>
        `        <tr><th scope="row">${esc(p.name)}</th><td>${dollars(p.grossCents - p.refundCents)}</td><td>${dollars(p.feeCents)}</td><td>${dollars(p.labelCents)}</td><td>${dollars(p.cogsCents)}</td><td>${dollars(p.netCents)}</td><td>${pct(p.keptPerDollar)}</td></tr>`,
    )
    .join("\n");
  const rows = (list) =>
    list
      .map(
        ([n, label, c]) =>
          `        <tr><th scope="row">${n}</th><td>${esc(label)}</td><td>${dollars(c)}</td></tr>`,
      )
      .join("\n");
  const partRows = rows([
    ["35", "Inventory at the start of the year (last year's line 41)", P[35]],
    ["36", "Purchases", P[36]],
    ["40", "Add lines 35 through 39", P[40]],
    ["41", "Inventory at the end of the year, every platform's listings together", P[41]],
    ["42", "Cost of goods sold", P[42]],
  ]);
  const lineRows = rows([
    ["1", "Gross receipts, all four platforms (items and shipping buyers paid)", L[1]],
    ["2", "Returns and allowances (the cancelled double sale)", L[2]],
    ["3", "Subtract line 2 from line 1", L[3]],
    ["4", "Cost of goods sold (line 42)", L[4]],
    ["5", "Gross profit", L[5]],
    ["10", "Commissions and fees, every platform's", L[10]],
    ["22", "Supplies (mailers, tape, tissue)", L[22]],
    ["27a", "Other expenses (labels and the crosslisting tool)", L["27a"]],
    ["28", "Total expenses", L[28]],
    ["31", "Net profit", L[31]],
  ]);
  const faqs = [
    {
      q: "Do I get a 1099-K from every platform I sell on?",
      a: `Only from a platform whose own payments to you cross the line. The IRS: “${IRS_1099K_THRESHOLD_QUOTE}” Each platform counts only what went through it, so a crosslister can sell well over $20,000 in a year and get one form or none. Some states set lower thresholds, and a platform may send a form below the line anyway.`,
    },
    {
      q: "My 1099-Ks add up to less than my sales. What do I report?",
      a: `All of your sales, from every platform, with or without a form. The forms are reports of payments, not the limit of what is taxable. In the year on this page the one federal form is ${dollars(y.formsCents)}, and line 1 is ${dollars(L[1])}.`,
    },
    {
      q: "Do I need a separate Schedule C for each platform?",
      a: `${SITE_NAME} keeps every platform in one set of books and builds one Schedule C worksheet from all of them, with each platform's figures shown beside it. Whether something you do is a separate business needing its own Schedule C is a question for your preparer; selling the same stock through more than one marketplace is what this page treats as one reselling business.`,
    },
    {
      q: "An item sold on two platforms at once. What do I do with the second order?",
      a: `Cancel it and refund the buyer, and keep both rows in your books: the order and its refund. The platform's 1099-K counts the payment before the refund (box 1a is figured “${BOX_1A_QUOTE}”), so deleting the order would leave the books short of the form. On Schedule C the order is in line 1 and the refund in line 2, and they cancel. Link the item to the sale that kept it, not to the cancelled one.`,
    },
    {
      q: "The double sale was on December 30 and the refund on January 2. Which year?",
      a: `Each in its own year, on the cash method most resellers use: the order is income in the year the buyer paid, on that year's line 1, and the refund comes off the next year's sales on line 2. The 1099-K for the first year counts the payment as well. The two years do not cancel each other on one return, so the first year shows the sale with no cost against it; ${SITE_NAME} reads the later refund to see that nothing sold, so it does not ask you to link an item to it. If your books use another method, or the amounts are large, ask your preparer which year the refund belongs to.`,
    },
    {
      q: "Is a crosslisting tool's subscription deductible?",
      a: `It is a cost of running the business, and ${SITE_NAME} puts software and platform subscriptions on line 27a, other expenses, with the item listed in Part V. Where it goes is a convention your preparer may change; what matters is that it is counted once.`,
    },
    {
      q: "When I list an item on three platforms, which cost goes where?",
      a: `Nowhere until it sells. An item is bought once, so its cost is counted once: in inventory while it is listed anywhere, and in cost of goods sold the year it sells, on whichever platform that was. Listing it on more platforms changes nothing on Schedule C.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Crosslisting puts one stock of items in front of buyers on several marketplaces at once. For taxes it is still one stock and one set of books: every item is bought once and sold once, every sale counts wherever it happened, and the year ends with one Schedule C. Three things trip crosslisters up: each platform counts its own 1099-K threshold, so the forms add up to less than the sales; an item that sells on two platforms at once leaves a cancelled order and a refund behind; and the fees differ by platform, so which platform pays best is not the one with the most sales. This page works one invented year through all three.</p>
  <h2>A 1099-K per platform, counted per platform</h2>
  <p>&ldquo;${esc(IRS_1099K_THRESHOLD_QUOTE)}&rdquo; (<a href="${IRS_1099K}">IRS</a>). The test is through <em>the</em> platform: eBay counts only eBay's payments, Poshmark only Poshmark's. A seller who spreads ${dollars(L[1])} of sales over four marketplaces, as below, crosses the federal line on one of them. Some states set lower thresholds, and a platform may send a form below the line; either way the form reports payments, and every sale is income whether a form counts it or not. If a marketplace pays you through PayPal, the same sales can show on two forms; see <a href="${href("/paypal-taxes")}">PayPal taxes</a> so nothing is counted twice.</p>
  <div class="table-scroll"><table>
    <caption>Which platforms cross the federal reporting line in this invented year</caption>
    <thead><tr><th scope="col">Platform</th><th scope="col">Items and shipping buyers paid</th><th scope="col">Orders</th><th scope="col">Federal form?</th></tr></thead>
    <tbody>
${formRows}
    </tbody>
  </table></div>
  <p>${y.formsCount === 1 ? "One form" : `${y.formsCount} forms`}, ${dollars(y.formsCents)}; line 1, ${dollars(L[1])}. Poshmark has more than 200 orders but stays under $20,000, and both conditions have to be met. Whether a marketplace's box 1a also counts the sales tax it collected is not something we could find stated on a page we could check; the amounts above are items and shipping only, and none of the platforms here is near enough the line for tax to change the answer. More on matching a form to your books: <a href="${href("/1099-k")}">why your 1099-K is higher than your sales</a>.</p>
  <h2>One item, one cost, wherever it sells</h2>
  <p>An item listed on three platforms is still one item with one cost. The ${esc(coat.title.toLowerCase())} below cost ${dollars(coat.costCents)} and was listed on ${esc(coat.listedOn.join(", "))}; it sold on ${esc(coat.soldOn)} for ${dollars(coat.soldCents)}. Its ${dollars(coat.costCents)} sat in inventory while the listings were up, and moves to <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a> once, when that sale is linked to it. Unsold stock on December 31 is closing inventory (line 41) however many places it is listed: one count of the shelf, not one per platform. See <a href="${href("/year-end-inventory-count")}">the year-end inventory count</a>.</p>
  <h2>The double sale</h2>
  <p>Crosslisting's own accident: the ${esc(ds.title.toLowerCase())} sold on ${esc(ds.keptBy)} and on ${esc(ds.cancelledOn)} within the hour. The ${esc(ds.keptBy)} buyer got them; the ${esc(ds.cancelledOn)} order (${dollars(ds.itemCents)} and ${dollars(ds.shippingChargedCents)} shipping) was cancelled and the buyer refunded ${dollars(ds.itemCents + ds.shippingChargedCents)}. Keep both rows. The IRS figures box 1a &ldquo;${esc(BOX_1A_QUOTE)}&rdquo; (<a href="${IRS_1099K_INSTRUCTIONS}">Form 1099-K instructions</a>), so a payment taken and then refunded can still be in the form's total; delete the order and your books fall short of the form. Kept, the order is in line 1 and the refund in line 2, and they cancel. The boots' ${dollars(ds.costCents)} goes to the ${esc(ds.keptBy)} sale. Whatever fee a platform keeps on a cancelled order stays on line 10 as its report shows it.</p>
  <p>${esc(SITE_NAME)} reads it the same way: an order whose refunds on the same platform and order number give back the item and shipping in full is treated as nothing sold, so it is not flagged as a sale missing its item, and the boots stay linked to the sale that kept them. That holds when the refund falls in the next year, too: an order on December 30 cancelled on January 2 is not flagged in either year, while the order stays in the year it was paid and the refund in the year it was made.</p>
  <h2>Which platform pays best</h2>
  <p>Fees and postage differ by platform, and so does what sells where, so the one with the most sales need not be the one that keeps you the most. The by-platform view of the profit and loss answers it from your own reports: each platform's sales, less its refunds, fees, labels and the cost of the items it sold. Rates and how each platform charges shipping are on its own page (<a href="${href("/platforms")}">by platform</a>) and side by side on <a href="${href("/reseller-fees-compared")}">reseller fees compared</a>; every amount here is invented.</p>
  <div class="table-scroll"><table>
    <caption>The invented year by platform, as the profit and loss shows it</caption>
    <thead><tr><th scope="col">Platform</th><th scope="col">Sales less refunds</th><th scope="col">Fees</th><th scope="col">Labels</th><th scope="col">Cost of the items sold</th><th scope="col">Kept</th><th scope="col">Per $1 of sales</th></tr></thead>
    <tbody>
${platformRows}
    </tbody>
  </table></div>
  <p>In this invented year ${esc(best.name)} keeps the most per dollar of sales, ${pct(best.keptPerDollar)}. The figures before Schedule C's shared costs (supplies, the crosslisting tool, mileage) are the ones to compare platforms on, since those costs do not change with where an item sells.</p>
  <h2>The year on Schedule C</h2>
  <div class="worked">
    <p class="muted">An invented 2026: four platforms' year-end totals, the crosslisting tool at an invented $${(ex.toolMonthlyCents / 100).toFixed(2)} a month, and inventory carried in from last year.</p>
    <div class="table-scroll"><table>
      <caption>Schedule C Part III</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${partRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C, the lines this year uses</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${lineRows}
      </tbody>
    </table></div>
  </div>
  <p>${num(y.orders)} orders on four platforms make one line 1 and one line 10. The crosslisting tool (${dollars(y.toolCents)} for the year) sits beside the labels on line 27a, where ${esc(SITE_NAME)} puts software subscriptions. Driving to source stock or to the post office is <a href="${href("/mileage-deduction")}">mileage</a> on line 9; this year leaves it out.</p>
  <h2>The year in ${esc(SITE_NAME)}</h2>
  <p>Import each platform's report (eBay's Transaction report, Poshmark's sales report, Mercari's Gross Sales Report, Depop's sales export, and the others on the <a href="${href("/platforms")}">platforms page</a>); a re-imported file adds nothing twice. Add your stock once on the Inventory page, wherever it is listed, and link each item to the sale that sold it. Type a platform's box 1a into the 1099-K check and it adds up that platform's books three ways to show the gap. The profit and loss splits by platform, and the Schedule C worksheet adds them all up. <code>test/crosslisting-taxes.test.mjs</code> runs this year through the app's own profit and loss, worksheet and 1099-K check.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  <p class="muted">The rules quoted are the IRS's general page on Form 1099-K and the Instructions for Form 1099-K, as quoted elsewhere on this site; the platforms' figures, the crosslisting tool's price and every amount here are invented.</p>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "crosslist" })}</div>`;
  const text = `# ${title}

Crosslisting is one stock and one set of books: every item bought once and sold once, every sale counted wherever it happened, one Schedule C.

## A 1099-K per platform

IRS (${IRS_1099K}): "${IRS_1099K_THRESHOLD_QUOTE}" Each platform counts only its own payments. Some states are lower; every sale is income either way. A marketplace paying through PayPal can put the same sales on two forms.

${mdList(y.platforms.map((p) => `${p.name}: ${dollars(p.grossCents)}, ${num(p.orders)} orders, federal form: ${p.federalForm ? "yes" : "no"}`))}

Forms: ${dollars(y.formsCents)}. Line 1: ${dollars(L[1])}.

## One item, one cost

${coat.title}, cost ${dollars(coat.costCents)}, listed on ${coat.listedOn.join(", ")}, sold on ${coat.soldOn} for ${dollars(coat.soldCents)}: its cost moves to cost of goods sold once. Closing inventory is one count of the shelf.

## The double sale

${ds.title} sold on ${ds.keptBy} and ${ds.cancelledOn} the same hour; the ${ds.cancelledOn} order was cancelled and ${dollars(ds.itemCents + ds.shippingChargedCents)} refunded. Keep the order and the refund: box 1a is figured "${BOX_1A_QUOTE}" (${IRS_1099K_INSTRUCTIONS}). Line 1 and line 2 cancel. ${SITE_NAME} treats an order refunded in full as nothing sold, so it is not flagged as missing its item.

## Which platform pays best (invented)

${mdList(y.platforms.map((p) => `${p.name}: sales less refunds ${dollars(p.grossCents - p.refundCents)}, fees ${dollars(p.feeCents)}, labels ${dollars(p.labelCents)}, cost of items ${dollars(p.cogsCents)}, kept ${dollars(p.netCents)} (${p.keptPerDollar}¢ per $1)`))}

## Schedule C (invented 2026)

Part III: line 35 ${dollars(P[35])}, line 36 ${dollars(P[36])}, line 41 ${dollars(P[41])}, line 42 ${dollars(P[42])}.
Lines: 1 ${dollars(L[1])}, 2 ${dollars(L[2])}, 3 ${dollars(L[3])}, 5 ${dollars(L[5])}, 10 ${dollars(L[10])}, 22 ${dollars(L[22])}, 27a ${dollars(L["27a"])} (labels and the crosslisting tool, ${dollars(y.toolCents)}), 28 ${dollars(L[28])}, 31 ${dollars(L[31])}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Crosslisting taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

/** Every page, in sitemap order. */
// /sneaker-reselling-taxes: the searches sneaker resellers make ("sneaker reselling taxes", "do I pay taxes on
// reselling shoes", "is a pair I wore and sold taxable"). What sets them apart: a sneakerhead is often a collector
// and a reseller at once, a release checkout often puts a pair to flip and a pair to wear on one receipt with
// sales tax, StockX takes its fees before the payout, and some pairs go to a local buyer for cash. No new outside
// source: StockX's Level 1 fees are the StockX page's (read 2026-11-28), sales tax in cost and the pair kept are
// Publication 334 as quoted on the retail arbitrage page, the collection rules are the IRS pages the personal-items
// page cites, and the miles are priced at the app's IRS rates (MILEAGE_RATES). No eBay sneaker fee rate is stated:
// the eBay fee in the year is an invented amount. test/sneaker-reselling-taxes.test.mjs runs the year through the
// app's own allocateLotCost ("receipt" split), priceMileage and buildScheduleC.
export const SNEAKER_YEAR = 2026;
/**
 * One invented sneaker reseller's 2026: a release receipt with a pair to flip and a pair to wear, three pairs bought
 * on their own, sales on StockX (Level 1), eBay and to a local buyer for cash, one pair unsold on December 31. Sales
 * tax is an invented 8%; the eBay fee and label are invented amounts.
 */
export const SNEAKER_EXAMPLE = {
  receipts: [
    {
      id: "release",
      title: "Release day, two pairs on one receipt",
      date: "2026-03-07",
      totalCents: 35640,
      note: "$330.00 of retail prices plus $26.40 sales tax",
      items: [
        {
          id: "retro",
          title: "Retro high-top, size 10, to flip",
          priceCents: 21000,
          sold: { date: "2026-03-21", cents: 39500, via: "stockx", labelCents: 0 },
        },
        { id: "runner", title: "Runner, size 10, to wear", priceCents: 12000, kept: "2026-03-07" },
      ],
    },
  ],
  singles: [
    {
      id: "online",
      title: "Online release, with tax and shipping",
      date: "2026-05-16",
      costCents: 21520,
      note: "$190.00 + $15.20 tax + $10.00 shipping",
      sold: { date: "2026-06-02", cents: 34000, via: "stockx", labelCents: 0 },
    },
    {
      id: "deadstock",
      title: "Deadstock pair bought from another seller",
      date: "2026-08-09",
      costCents: 25000,
      note: "$250.00 cash, no tax",
      sold: { date: "2026-09-12", cents: 33000, via: "ebay", feeCents: 2640, labelCents: 1499 },
    },
    {
      id: "outlet",
      title: "Outlet pair",
      date: "2026-09-26",
      costCents: 10260,
      note: "$95.00 + $7.60 tax",
      sold: { date: "2026-10-04", cents: 16000, via: "cash", feeCents: 0, labelCents: 0 },
    },
    {
      id: "holiday",
      title: "Holiday release, unsold Dec 31",
      date: "2026-11-27",
      costCents: 19440,
      note: "$180.00 + $14.40 tax",
    },
  ],
  trips: [
    { date: "2026-03-07", miles: 14.2, purpose: "The store's release, the two-pair receipt" },
    { date: "2026-09-26", miles: 21.5, purpose: "The outlet mall" },
    { date: "2026-10-04", miles: 6.5, purpose: "Meeting the local buyer" },
  ],
  /** Shipping boxes, tape and tissue. */
  suppliesCents: 4275,
  /** A pair from the seller's own closet: bought in 2023, worn, sold for less. Not on Schedule C. */
  worn: { paidCents: 16000, soldCents: 9000 },
};

/** A sale's fee: StockX's Level 1 transaction and processing fees, or the invented amount on the report. */
export function sneakerFeeCents(sold) {
  if (sold.via === "stockx") {
    const f = stockxFees(sold.cents);
    return f.transaction + f.processing;
  }
  return sold.feeCents;
}

/** Every pair with its cost (a receipt's share by retail price, or its own) and what happened to it. */
export function sneakerItems(ex = SNEAKER_EXAMPLE) {
  const out = [];
  for (const r of ex.receipts) {
    const shares = splitLot(
      r.totalCents,
      r.items.map((i) => ({ id: i.id, expectedCents: i.priceCents })),
      "value",
    );
    for (const i of r.items) {
      out.push({
        ...i,
        lot: r.id,
        acquiredDate: r.date,
        costCents: shares.find((s) => s.id === i.id).cents,
      });
    }
  }
  for (const s of ex.singles) out.push({ ...s, lot: null, acquiredDate: s.date });
  return out.map((i) => (i.sold ? { ...i, feeCents: sneakerFeeCents(i.sold) } : i));
}

/** The year's Schedule C lines and Part III, worked here; the test checks them against the app's worksheet. */
export function sneakerYear(ex = SNEAKER_EXAMPLE) {
  const items = sneakerItems(ex);
  const sold = items.filter((i) => i.sold);
  const purchasesCents = items.reduce((s, i) => s + i.costCents, 0);
  const keptCents = items.filter((i) => i.kept).reduce((s, i) => s + i.costCents, 0);
  const closingCents = items.filter((i) => !i.sold && !i.kept).reduce((s, i) => s + i.costCents, 0);
  const line36 = purchasesCents - keptCents;
  const line42 = line36 - closingCents;
  const line1 = sold.reduce((s, i) => s + i.sold.cents, 0);
  const line10 = sold.reduce((s, i) => s + i.feeCents, 0);
  const postage = sold.reduce((s, i) => s + i.sold.labelCents, 0);
  const mileage = thriftMileage(ex.trips);
  const line5 = line1 - line42;
  const line28 = mileage.cents + line10 + ex.suppliesCents + postage;
  const stockx = sold.filter((i) => i.sold.via === "stockx");
  return {
    items,
    mileage,
    purchasesCents,
    keptCents,
    stockxPayoutCents: stockx.reduce((s, i) => s + i.sold.cents - i.feeCents, 0),
    stockxSalesCents: stockx.reduce((s, i) => s + i.sold.cents, 0),
    lines: {
      1: line1,
      4: line42,
      5: line5,
      9: mileage.cents,
      10: line10,
      22: ex.suppliesCents,
      "27a": postage,
      28: line28,
      31: line5 - line28,
    },
    partIII: { 35: 0, 36: line36, 40: line36, 41: closingCents, 42: line42 },
  };
}

function sneakerResellingTaxes() {
  const path = "/sneaker-reselling-taxes";
  const title = "Sneaker reselling taxes: pairs you flip, pairs you wear";
  const description =
    "Do sneaker resellers pay tax? A release receipt with tax, StockX fees, a pair kept to wear, a cash sale and a worn pair sold at a loss, worked to Schedule C.";
  const ex = SNEAKER_EXAMPLE;
  const y = sneakerYear(ex);
  const m = y.mileage;
  const [h1, h2] = m.byRate;
  const L = y.lines;
  const P = y.partIII;
  const item = (id) => y.items.find((i) => i.id === id);
  const retro = item("retro");
  const runner = item("runner");
  const holiday = item("holiday");
  const release = ex.receipts[0];
  const retroFees = stockxFees(retro.sold.cents);
  const via = { stockx: "on StockX", ebay: "on eBay", cash: "to a local buyer for cash" };
  const fate = (i) =>
    i.sold
      ? `sold ${via[i.sold.via]} ${rateDate(i.sold.date)}, ${dollars(i.sold.cents)}`
      : i.kept
        ? `kept to wear ${rateDate(i.kept)}`
        : "in stock Dec 31";
  const pairRows = y.items
    .map(
      (i) =>
        `        <tr><th scope="row">${esc(i.title)}</th><td>${esc(i.note ?? `${dollars(i.priceCents)} retail, its share of the receipt`)}</td><td>${dollars(i.costCents)}</td><td>${esc(fate(i))}</td><td>${i.sold ? dollars(i.feeCents) : "&mdash;"}</td></tr>`,
    )
    .join("\n");
  const tripRows = ex.trips
    .map(
      (t) =>
        `        <tr><th scope="row">${esc(rateDate(t.date))}</th><td>${esc(t.purpose)}</td><td>${t.miles.toFixed(1)}</td><td>${MILEAGE_RATES.find((r) => t.date >= r.from && t.date <= r.to).cents}¢</td></tr>`,
    )
    .join("\n");
  const rows = (list) =>
    list
      .map(
        ([n, label, c]) =>
          `        <tr><th scope="row">${n}</th><td>${esc(label)}</td><td>${dollars(c)}</td></tr>`,
      )
      .join("\n");
  const partRows = rows([
    ["35", "Inventory at the start of the year (the first year)", P[35]],
    ["36", "Purchases, tax and shipping included, less the pair kept to wear", P[36]],
    ["40", "Add lines 35 through 39", P[40]],
    ["41", "Inventory at the end of the year (the holiday pair)", P[41]],
    ["42", "Cost of goods sold", P[42]],
  ]);
  const lineRows = rows([
    ["1", "Gross receipts (the four sale prices)", L[1]],
    ["4", "Cost of goods sold (line 42)", L[4]],
    ["5", "Gross profit", L[5]],
    ["9", "Car and truck expenses (the three trips)", L[9]],
    ["10", "Commissions and fees (StockX's and eBay's)", L[10]],
    ["22", "Supplies (shipping boxes, tape, tissue)", L[22]],
    ["27a", "Other expenses (the eBay label)", L["27a"]],
    ["28", "Total expenses", L[28]],
    ["31", "Net profit", L[31]],
  ]);
  const worn = ex.worn;
  const faqs = [
    {
      q: "Do I pay taxes on reselling sneakers?",
      a: "On the profit from pairs you bought to resell, yes. Buying pairs to flip is a business, and its profit goes on Schedule C whether or not StockX, eBay or anyone else sends you a Form 1099-K, and whether the buyer paid through a marketplace or in cash. What you report is the sale prices, less what the pairs cost, less the fees, postage, supplies and miles that made the sales.",
    },
    {
      q: "I sold a pair I wore for less than I paid. Is that income?",
      a: `No. A pair from your own closet sold for less than you paid is a personal item sold at a loss: it is not income, and the loss is not deductible. Nothing goes on Schedule C. If a 1099-K counted the sale, the 2025 Form 1040 instructions say to enter that part in the entry space at the top of Schedule 1. A pair you kept and sell for more than you paid is a capital gain, on Form 8949 and Schedule D.`,
    },
    {
      q: "Is the sales tax on a release purchase deductible?",
      a: `As part of the pair's cost, yes. Publication 334: “${PUB_334_SALES_TAX_QUOTE}” It comes off when the pair sells, through cost of goods sold. On this page the release receipt's ${dollars(release.totalCents)} is shared over its two pairs by retail price, so each carries its own part of the tax.`,
    },
    {
      q: "I bought one pair to flip and one to wear on the same receipt. What do I do?",
      a: `Split the receipt over the two pairs, then take the pair you wear out of purchases. Publication 334: “${PUB_334_WITHDRAWN_QUOTE}” On this page the runner kept to wear is ${dollars(runner.costCents)} of the receipt, tax included, and it is not in line 36.`,
    },
    {
      q: "StockX pays me less than the sale price. Which do I report?",
      a: `Report the sale prices on line 1 and StockX's fees on line 10; the two routes meet at the same net, but do not take the fees off twice. The two StockX sales on this page are ${dollars(y.stockxSalesCents)} of sale prices and ${dollars(y.stockxPayoutCents)} of payouts at the Level 1 rates; the difference is the fees.`,
    },
    {
      q: "Do I report a cash sale to a local buyer?",
      a: "Yes. A sale paid in cash, by Zelle or by any other route with no form behind it is income the same as a marketplace sale. Type it into the books with its date and price, and link it to the pair so its cost comes off.",
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">A sneakerhead is often two people for tax purposes: a collector wearing and sometimes selling pairs they kept, and a reseller buying pairs to flip. The pairs bought to flip are a business, with their profit on Schedule C; the pairs you wear are not. A release checkout often mixes the two on one receipt with sales tax on top, StockX pays out after its fees, and some pairs go to a local buyer for cash. This page works one invented year to Schedule C.</p>
  <h2>Your closet, or stock</h2>
  <ul>
    <li><strong>Pairs you wore or collected, sold for less than you paid:</strong> not income, and the loss is not deductible. Nothing goes on Schedule C. If a <a href="${href("/1099-k")}">Form 1099-K</a> counted the sale, the 2025 <a href="${IRS_1040_INSTRUCTIONS}">Form 1040 instructions</a> say to enter that part in the entry space at the top of Schedule 1. An invented example: a pair bought for ${dollars(worn.paidCents)} in 2023, worn, and sold for ${dollars(worn.soldCents)}: ${dollars(worn.paidCents - worn.soldCents)} less than it cost, and no tax either way.</li>
    <li><strong>Pairs you kept, sold for more than you paid:</strong> a capital gain, on Form 8949 and Schedule D; long-term if you held the pair more than a year. The IRS's <a href="${IRS_1099K_IN_ERROR}">guidance on 1099-Ks</a> counts the selling fees in your basis, and a loss on another personal item does not reduce a gain.</li>
    <li><strong>Pairs bought to resell:</strong> a business, or a <a href="${IRS_HOBBY}">hobby</a> if it is not run for profit. A business reports the sale prices on <a href="${href("/schedule-c-worksheet")}">Schedule C</a> line 1, the fees on line 10, and each pair's cost through <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a> as it sells.</li>
  </ul>
  <p>Decide which a pair is when you buy it, and write it down: a pair bought to flip and then worn leaves the stock, and the IRS's factors for telling a business from selling off your own things are on <a href="${href("/personal-items-or-business")}">personal items or a business</a>.</p>
  <h2>Sales tax and shipping are part of each pair's cost</h2>
  <p>A pair's cost is what you paid to get it: the price, the sales tax and the shipping. <a href="${IRS_PUB_334}">Publication 334</a>: &ldquo;${esc(PUB_334_SALES_TAX_QUOTE)}&rdquo; A receipt with two pairs on it has one tax figure at the bottom, so share the receipt's total over the pairs by their retail prices, and each carries its own part of the tax. More on receipts with tax and coupons: <a href="${href("/retail-arbitrage-taxes")}">retail arbitrage taxes</a>.</p>
  <h2>The pair you wear comes out</h2>
  <p>A pair bought with stock and kept to wear is out of purchases: &ldquo;${esc(PUB_334_WITHDRAWN_QUOTE)}&rdquo; Its cost is not deducted. A pair still unsold on December 31 is closing inventory on line 41, deducted the year it sells; see <a href="${href("/unsold-inventory")}">unsold inventory</a>.</p>
  <h2>StockX's fees</h2>
  <p>StockX takes a transaction fee and a payment processing fee from each Verified Marketplace sale before the payout. At Level 1, by StockX's own fees article as read on ${esc(STOCKX_CHECKED_ON)}, they are ${STOCKX_LEVEL1.transactionBp / 100}% and ${STOCKX_LEVEL1.processingBp / 100}%, with a $5.00 minimum seller fee; the rate falls as your Seller Level rises. The ${esc(retro.title.toLowerCase())} below sold for ${dollars(retro.sold.cents)}: a ${dollars(retroFees.transaction)} transaction fee and a ${dollars(retroFees.processing)} processing fee, a ${dollars(retroFees.payout)} payout. Report the ${dollars(retro.sold.cents)} on line 1 and the fees on line 10. The rates, the 1099-K and StockX's export are on <a href="${href("/stockx-taxes")}">StockX taxes</a>. eBay's fees come from its own Transaction report (<a href="${href("/ebay-taxes")}">eBay taxes</a>); this page states no eBay rate for sneakers, and the eBay fee below is an invented amount.</p>
  <h2>Miles</h2>
  <p>Driving to a release, an outlet or a meet-up with a buyer is business mileage when the trip is for the reselling; whether a particular drive counts follows <a href="${IRS_PUB_463}">Publication 463</a>. In 2026 a mile is ${h1.cents} cents until June 30 and ${h2.cents} cents from July 1 (<a href="${IRS_MILEAGE}">IRS standard mileage rates</a>, read ${esc(MILEAGE_RATES_CHECKED_ON)}). More: <a href="${href("/mileage-deduction")}">the mileage deduction for resellers</a>.</p>
  <h2>One sneaker reseller's year</h2>
  <div class="worked">
    <p class="muted">An invented 2026: sales tax at an invented 8%, StockX's fees at the Level 1 rates its article lists, the eBay fee and label invented amounts.</p>
    <div class="table-scroll"><table>
      <caption>Each pair: what was paid, its cost and what happened to it</caption>
      <thead><tr><th scope="col">Pair</th><th scope="col">Paid</th><th scope="col">Its cost</th><th scope="col">This year</th><th scope="col">Fees</th></tr></thead>
      <tbody>
${pairRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Trips in your own car</caption>
      <thead><tr><th scope="col">Date</th><th scope="col">Where and why</th><th scope="col">Miles</th><th scope="col">Rate</th></tr></thead>
      <tbody>
${tripRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C Part III</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${partRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C, the lines this year uses</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${lineRows}
      </tbody>
    </table></div>
  </div>
  <p>The release receipt was ${dollars(release.totalCents)} for two pairs, ${esc(release.note)}. Shared by retail price, the pair to flip costs ${dollars(retro.costCents)} and the runner ${dollars(runner.costCents)}; the runner went straight on the seller's feet, so it is out of line 36 and its cost is never deducted. The holiday pair waits in closing inventory at ${dollars(holiday.costCents)}, tax included, and comes off the year it sells. The worn pair sold from the closet for ${dollars(worn.soldCents)} is not in any of these lines. The ${m.miles.toFixed(1)} miles are worth ${dollars(L[9])}: ${h1.miles.toFixed(1)} before July 1 at ${h1.cents}¢ and ${h2.miles.toFixed(1)} after at ${h2.cents}¢.</p>
  <h2>The year in ${esc(SITE_NAME)}</h2>
  <p>Import StockX's sales history (its columns matched once, then saved) and eBay's Transaction report, and each sale lands with its own fees on line 10. Type the cash sale in as a direct sale. On the Inventory page, add the release receipt as a lot with &ldquo;Split the cost by each item's price on the receipt&rdquo;, one pair per line with its retail price, and mark the pair you wear &ldquo;personal use&rdquo; with the day: line 36 leaves it out. Add each pair bought on its own with its cost, tax and shipping in, and link each pair to its sale so its cost moves to cost of goods sold. Log trips as you drive. <code>test/sneaker-reselling-taxes.test.mjs</code> runs this year through the app's own split and worksheet.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  <p class="muted">The rules quoted are from IRS Publication 334 (for 2025 returns), read ${esc(ARBITRAGE_SOURCES_READ_ON)}, StockX's fees article, read ${esc(STOCKX_CHECKED_ON)}, and the IRS pages linked here; the year above, its tax rate, the eBay fee and the worn pair are invented.</p>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "sneakers" })}</div>`;
  const text = `# ${title}

Sneakerheads are often collectors and resellers at once. Pairs bought to flip are a business (Schedule C); pairs worn or collected are not.

## Your closet, or stock

- Pairs you wore or collected, sold for less than you paid: not income, loss not deductible; a 1099-K's share of them goes in the entry space at the top of Schedule 1 (2025 Form 1040 instructions, ${IRS_1040_INSTRUCTIONS}). Invented: bought ${dollars(worn.paidCents)}, worn, sold ${dollars(worn.soldCents)}: no tax.
- Pairs kept and sold for more: a capital gain (Form 8949, Schedule D), long-term after a year (${IRS_1099K_IN_ERROR}).
- Pairs bought to resell: Schedule C, sale prices on line 1, fees on line 10, each pair's cost through cost of goods sold.

## Sales tax, shipping, and the pair you wear

Publication 334 (${IRS_PUB_334}): "${PUB_334_SALES_TAX_QUOTE}" Share a receipt's total over its pairs by retail price. A pair kept to wear: "${PUB_334_WITHDRAWN_QUOTE}"

## StockX's fees

Level 1 (StockX's fees article, read ${STOCKX_CHECKED_ON}): ${STOCKX_LEVEL1.transactionBp / 100}% transaction, ${STOCKX_LEVEL1.processingBp / 100}% processing, $5.00 minimum. Sale ${dollars(retro.sold.cents)}: fees ${dollars(retroFees.transaction)} + ${dollars(retroFees.processing)}, payout ${dollars(retroFees.payout)}. Sale price on line 1, fees on line 10. No eBay sneaker rate is stated here; the eBay fee below is invented.

## One sneaker reseller's year (invented 2026; 8% sales tax invented)

${mdList(y.items.map((i) => `${i.title}: ${i.note ?? `${dollars(i.priceCents)} retail, its share of the receipt`}; cost ${dollars(i.costCents)}; ${fate(i)}${i.sold ? `; fees ${dollars(i.feeCents)}` : ""}.`))}

Trips: ${ex.trips.map((t) => `${t.date} ${t.miles} mi (${t.purpose})`).join("; ")}.

Part III: line 36 ${dollars(P[36])}, line 41 ${dollars(P[41])}, line 42 ${dollars(P[42])}.
Schedule C: line 1 ${dollars(L[1])}, line 9 ${dollars(L[9])}, line 10 ${dollars(L[10])}, line 22 ${dollars(L[22])}, line 27a ${dollars(L["27a"])}, line 28 ${dollars(L[28])}, line 31 ${dollars(L[31])}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Sneaker reselling taxes", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /quickbooks-for-resellers: the searches resellers make about QuickBooks ("quickbooks for resellers",
// "quickbooks for ebay sellers", "how to record ebay sales in quickbooks", "poshmark quickbooks"). The page's
// point: a bank feed sees each payout net of fees and labels, and sees a sourcing trip as one card charge, so
// books kept from the feed alone understate gross receipts against a 1099-K, hide the fees, and lose cost per
// item. The fix accountants use is a summary journal entry per platform per month through a clearing account,
// which is what the app's QuickBooks Online export writes (apps/seller-books/src/worker/services/books/journal.ts).
// QB_MONTH is one invented March; qbJournal mirrors the app's buildJournal with its default account names, and
// test/quickbooks-for-resellers.test.mjs runs the same rows through the app's buildJournal and journalCsvRows so
// the page and the export cannot drift. No Intuit plan, price or feature is quoted: every amount is invented.
export const QB_MONTH = {
  month: "2026-03",
  /** The sales-ledger rows the app would read from each platform's own report (invented amounts). */
  rows: [
    {
      platform: "ebay",
      date: "2026-03-01",
      what: "Store subscription",
      itemSalesCents: 0,
      shippingChargedCents: 0,
      refundCents: 0,
      feesCents: 0,
      advertisingCents: 0,
      postageCents: 0,
      subscriptionCents: 2000,
      cogsCents: 0,
    },
    {
      platform: "ebay",
      date: "2026-03-04",
      what: "Wool coat",
      itemSalesCents: 4500,
      shippingChargedCents: 800,
      refundCents: 0,
      feesCents: 690,
      advertisingCents: 225,
      postageCents: 735,
      subscriptionCents: 0,
      cogsCents: 1200,
    },
    {
      platform: "ebay",
      date: "2026-03-12",
      what: "Leather boots",
      itemSalesCents: 2800,
      shippingChargedCents: 0,
      refundCents: 0,
      feesCents: 370,
      advertisingCents: 0,
      postageCents: 590,
      subscriptionCents: 0,
      cogsCents: 600,
    },
    {
      platform: "ebay",
      date: "2026-03-20",
      what: "Vintage camera",
      itemSalesCents: 6200,
      shippingChargedCents: 1000,
      refundCents: 0,
      feesCents: 950,
      advertisingCents: 310,
      postageCents: 980,
      subscriptionCents: 0,
      cogsCents: 1800,
    },
    {
      platform: "ebay",
      date: "2026-03-26",
      what: "Partial refund on the boots (a scuff the listing missed), with the fee credit",
      itemSalesCents: 0,
      shippingChargedCents: 0,
      refundCents: 500,
      feesCents: -60,
      advertisingCents: 0,
      postageCents: 0,
      subscriptionCents: 0,
      cogsCents: 0,
    },
    {
      platform: "poshmark",
      date: "2026-03-08",
      what: "Silk blouse",
      itemSalesCents: 3500,
      shippingChargedCents: 0,
      refundCents: 0,
      feesCents: 700,
      advertisingCents: 0,
      postageCents: 0,
      subscriptionCents: 0,
      cogsCents: 800,
    },
    {
      platform: "poshmark",
      date: "2026-03-22",
      what: "Denim skirt",
      itemSalesCents: 2200,
      shippingChargedCents: 0,
      refundCents: 0,
      feesCents: 440,
      advertisingCents: 0,
      postageCents: 0,
      subscriptionCents: 0,
      cogsCents: 500,
    },
  ],
  /** Deposits the bank feed shows in March: each pays out the rows dated up to `covers` not already paid. */
  payouts: [
    { platform: "ebay", date: "2026-03-14", covers: "2026-03-12" },
    { platform: "ebay", date: "2026-03-28", covers: "2026-03-26" },
    { platform: "poshmark", date: "2026-03-13", covers: "2026-03-08" },
  ],
};

/** The app's default QuickBooks account names (apps/seller-books/src/shared/journal-accounts.ts). */
export const QB_ACCOUNTS = {
  sales: "Sales",
  shipping: "Shipping Income",
  refunds: "Refunds and Allowances",
  advertising: "Advertising",
  fees: "Marketplace Fees",
  postage: "Postage and Shipping",
  subscriptions: "Software and Subscriptions",
  cogs: "Cost of Goods Sold",
  inventory: "Inventory Asset",
  clearing: "{platform} Clearing",
};
const QB_LABELS = { ebay: "eBay", poshmark: "Poshmark" };
const qbLabel = (p) => (Object.hasOwn(QB_LABELS, p) ? QB_LABELS[p] : p);

/** What a row moves through the platform's balance: everything but cost of goods. */
const qbNet = (r) =>
  r.itemSalesCents +
  r.shippingChargedCents -
  r.refundCents -
  r.feesCents -
  r.postageCents -
  r.subscriptionCents;

/** One summary entry per platform per month, as the app's buildJournal writes it with the default accounts. */
export function qbJournal(rows = QB_MONTH.rows, { includeCogs = false } = {}) {
  const a = QB_ACCOUNTS;
  const groups = new Map();
  for (const r of rows) {
    const key = `${r.platform}|${r.date.slice(0, 7)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const sum = (list, f) => list.reduce((s, r) => s + f(r), 0);
  const line = (account, cents, side, description) => {
    const debit = (side === "debit") === cents >= 0;
    const abs = Math.abs(cents);
    return { account, debitCents: debit ? abs : 0, creditCents: debit ? 0 : abs, description };
  };
  const entries = [];
  for (const [key, list] of groups) {
    const [platform, month] = key.split("|");
    const label = qbLabel(platform);
    const desc = (what) => `${label} ${month}: ${what} (Seller Books)`;
    const cogs = sum(list, (r) => r.cogsCents);
    const lines = [
      line(
        a.sales,
        sum(list, (r) => r.itemSalesCents),
        "credit",
        desc("item sales"),
      ),
      line(
        a.shipping,
        sum(list, (r) => r.shippingChargedCents),
        "credit",
        desc("shipping charged to buyers"),
      ),
      line(
        a.refunds,
        sum(list, (r) => r.refundCents),
        "debit",
        desc("refunds"),
      ),
      line(
        a.advertising,
        sum(list, (r) => r.advertisingCents),
        "debit",
        desc("ads and promoted listings"),
      ),
      line(
        a.fees,
        sum(list, (r) => r.feesCents - r.advertisingCents),
        "debit",
        desc("marketplace fees"),
      ),
      line(
        a.postage,
        sum(list, (r) => r.postageCents),
        "debit",
        desc("postage and shipping labels"),
      ),
      line(
        a.subscriptions,
        sum(list, (r) => r.subscriptionCents),
        "debit",
        desc("platform subscriptions"),
      ),
    ];
    if (includeCogs) {
      lines.push(line(a.cogs, cogs, "debit", desc("cost of goods sold")));
      lines.push(line(a.inventory, cogs, "credit", desc("cost of goods sold")));
    }
    const nonZero = lines.filter((l) => l.debitCents !== 0 || l.creditCents !== 0);
    if (nonZero.length === 0) continue;
    const balance = sum(nonZero, (l) => l.creditCents) - sum(nonZero, (l) => l.debitCents);
    if (balance !== 0)
      nonZero.push(
        line(
          a.clearing.replaceAll("{platform}", label),
          balance,
          "debit",
          desc("net to the platform balance"),
        ),
      );
    const [y, m] = month.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    entries.push({
      journalNo: `SB-${platform.toUpperCase()}-${month}`.slice(0, 21),
      platform,
      month,
      date: `${month}-${String(last).padStart(2, "0")}`,
      lines: nonZero,
    });
  }
  entries.sort((x, y) => x.month.localeCompare(y.month) || x.platform.localeCompare(y.platform));
  return entries;
}

/** The CSV rows QuickBooks Online's journal-entry import reads, as the app's journalCsvRows writes them. */
export function qbCsvRows(entries = qbJournal()) {
  const money = (c) => (c === 0 ? "" : (c / 100).toFixed(2));
  const us = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
  return [
    ["Journal No.", "Journal Date", "Account Name", "Journal/Description", "Debits", "Credits"],
    ...entries.flatMap((e) =>
      e.lines.map((l) => [
        e.journalNo,
        us(e.date),
        l.account,
        l.description,
        money(l.debitCents),
        money(l.creditCents),
      ]),
    ),
  ];
}

/** The month's figures the page states: what the bank feed sees, what the books say, what the platforms hold. */
export function qbFigures(ex = QB_MONTH) {
  const sum = (list, f) => list.reduce((s, r) => s + f(r), 0);
  const payouts = ex.payouts.map((p, i) => {
    const prev = ex.payouts
      .slice(0, i)
      .filter((q) => q.platform === p.platform)
      .map((q) => q.covers)
      .sort()
      .pop();
    const rows = ex.rows.filter(
      (r) => r.platform === p.platform && r.date <= p.covers && (!prev || r.date > prev),
    );
    return { ...p, cents: sum(rows, qbNet) };
  });
  const platforms = Object.keys(QB_LABELS).map((platform) => {
    const rows = ex.rows.filter((r) => r.platform === platform);
    const net = sum(rows, qbNet);
    const paid = sum(
      payouts.filter((p) => p.platform === platform),
      (p) => p.cents,
    );
    return { platform, label: qbLabel(platform), net, paid, held: net - paid };
  });
  return {
    payouts,
    platforms,
    deposits: sum(payouts, (p) => p.cents),
    gross: sum(ex.rows, (r) => r.itemSalesCents + r.shippingChargedCents),
    refunds: sum(ex.rows, (r) => r.refundCents),
    fees: sum(ex.rows, (r) => r.feesCents),
    advertising: sum(ex.rows, (r) => r.advertisingCents),
    postage: sum(ex.rows, (r) => r.postageCents),
    subscriptions: sum(ex.rows, (r) => r.subscriptionCents),
    cogs: sum(ex.rows, (r) => r.cogsCents),
  };
}

function quickbooksForResellers() {
  const path = "/quickbooks-for-resellers";
  const title = "QuickBooks for resellers: what the bank feed misses";
  const description =
    "Recording eBay and Poshmark sales in QuickBooks: why bank-feed payouts understate sales and hide fees, and the monthly journal entry that fixes it.";
  const ex = QB_MONTH;
  const f = qbFigures(ex);
  const entries = qbJournal(ex.rows);
  const csv = qbCsvRows(entries);
  const by = Object.fromEntries(f.platforms.map((p) => [p.platform, p]));
  const ebayEntry = entries.find((e) => e.platform === "ebay");
  const lowered = f.gross - f.deposits;
  const rowsTable = ex.rows
    .map(
      (r) =>
        `        <tr><th scope="row">${esc(rateDate(r.date))}</th><td>${esc(qbLabel(r.platform))}</td><td>${esc(r.what)}</td><td>${dollars(r.itemSalesCents + r.shippingChargedCents)}</td><td>${dollars(r.refundCents)}</td><td>${dollars(r.feesCents)}</td><td>${dollars(r.postageCents + r.subscriptionCents)}</td><td>${dollars(r.cogsCents)}</td></tr>`,
    )
    .join("\n");
  const payoutRows = f.payouts
    .map(
      (p) =>
        `        <tr><th scope="row">${esc(rateDate(p.date))}</th><td>${esc(qbLabel(p.platform))} payout</td><td>${dollars(p.cents)}</td></tr>`,
    )
    .join("\n");
  const csvTable = csv
    .slice(1)
    .map(
      (r) =>
        `        <tr>${r.map((c, i) => (i === 0 ? `<th scope="row">${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join("")}</tr>`,
    )
    .join("\n");
  const heldRows = f.platforms
    .map(
      (p) =>
        `        <tr><th scope="row">${esc(p.label)} Clearing</th><td>${dollars(p.net)}</td><td>${dollars(p.paid)}</td><td>${dollars(p.held)}</td></tr>`,
    )
    .join("\n");
  const faqs = [
    {
      q: "How do I record eBay sales in QuickBooks?",
      a: `Not from the deposit alone. An eBay payout is the sales and the shipping buyers paid, less fees, labels and refunds, so booking it as income records a net figure and loses the fees. Instead post a summary journal entry per platform per month: sales and shipping as income, refunds, fees, ads, labels and subscriptions on their own accounts, and the net to an eBay clearing account. Then record each payout as a transfer from that clearing account to the bank. ${SITE_NAME} writes those entries as a CSV for QuickBooks Online's journal-entry import.`,
    },
    {
      q: "Why don't my QuickBooks income and my 1099-K match?",
      a: `A Form 1099-K reports gross payments, before fees, and a bank feed shows payouts after them. In the example on this page the bank saw ${dollars(f.deposits)} of payouts in March against ${dollars(f.gross)} of sales and buyer-paid shipping, and the difference is not missing income: it is fees, labels, a refund, a subscription and money the platforms had not paid out yet.`,
    },
    {
      q: "Should I post cost of goods sold to QuickBooks?",
      a: `Only if your purchases go to an inventory asset account in QuickBooks. Many small resellers expense stock when they buy it, from the bank feed; posting cost of goods sold on top of that counts the cost twice. ${SITE_NAME} leaves cost of goods out of the journal unless you tick the box for it, and keeps cost per item on its own side either way, for profit per item and the Schedule C worksheet.`,
    },
    {
      q: "Do I need QuickBooks to sell on eBay or Poshmark?",
      a: `No. A Schedule C needs gross receipts, cost of goods sold and expenses by line, not a particular program. ${SITE_NAME} keeps those from the platforms' own reports and ends in a Schedule C worksheet; the QuickBooks journal is there for sellers whose accountant keeps the books in QuickBooks Online.`,
    },
    {
      q: "Is the journal a live connection to QuickBooks?",
      a: "No. It is a CSV file you download and import (Settings, Import data, Journal entries), with the accounts created in QuickBooks first. Each entry's number repeats for the same platform and month, so QuickBooks can warn you before a month is imported twice.",
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Most resellers who keep QuickBooks connect it to their bank and categorise what comes in. For a marketplace seller that loses three things: the sales (the bank sees payouts, net of fees), the fees themselves, and what each item cost. This page shows why with one invented month, and the summary journal entry accountants use to put it right.</p>
  <h2>What the bank feed sees</h2>
  <p>A marketplace collects the buyer's money, takes its fees, its label charges and any refund out of it, and pays you the rest, often in several deposits that do not line up with the month. A bank feed sees only those deposits. Categorise one as sales and three things go wrong:</p>
  ${list([
    `Income is understated. A <a href="${href("/1099-k")}">Form 1099-K</a> reports gross payments, so your books and the form disagree, and the difference is fees you never recorded.`,
    "Fees, ads and labels disappear. They were taken out before the money reached the bank, so they never show as expenses: deductible costs, missing from Schedule C.",
    "Timing drifts. Money sold in March and paid out in April lands in April, and a balance the platform still holds at year end is nowhere.",
  ])}
  <p>The purchase side has its own gap. A thrift run or a storage unit shows as one card charge; nothing in the feed says which item it bought or when that item sold. Tying each item's cost to its sale is a separate job, which is what <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a> is about.</p>
  <h2>The fix: one journal entry per platform per month</h2>
  <p>Accountants who keep books for marketplace sellers post a summary entry per payout period rather than one per order. Income and each kind of cost land on their own accounts, and the net goes to a clearing account for the platform. When the platform pays out, the deposit is a transfer from that clearing account to the bank, not income. What stays in the clearing account is money the platform still holds, or a difference worth a look.</p>
  <h2>One invented March</h2>
  <div class="worked">
    <p class="muted">An invented reseller selling on eBay and Poshmark. Every price, fee, label and payout here is invented, not either platform's rate.</p>
    <div class="table-scroll"><table>
      <caption>What the platforms' own reports say</caption>
      <thead><tr><th scope="col">Date</th><th scope="col">Platform</th><th scope="col">What</th><th scope="col">Sale and buyer's shipping</th><th scope="col">Refund</th><th scope="col">Fees and ads</th><th scope="col">Labels and subscription</th><th scope="col">Item's cost</th></tr></thead>
      <tbody>
${rowsTable}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>What the bank feed shows in March</caption>
      <thead><tr><th scope="col">Date</th><th scope="col">Deposit</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${payoutRows}
      </tbody>
    </table></div>
  </div>
  <p>Booked from the bank feed, March's sales would be the ${dollars(f.deposits)} deposited. The platforms' reports say ${dollars(f.gross)} of sales and buyer-paid shipping, ${dollars(lowered)} more. That gap is ${dollars(f.fees)} of fees (${dollars(f.advertising)} of it promoted listings), ${dollars(f.postage)} of labels, a ${dollars(f.refunds)} refund, a ${dollars(f.subscriptions)} store subscription, and ${dollars(by.ebay.held + by.poshmark.held)} the platforms had not paid out by March 31. None of it is missing income, and most of it is deductible.</p>
  <h2>The entries ${esc(SITE_NAME)} writes for that month</h2>
  <p>These are the rows of the CSV, exactly as the app's QuickBooks Online export writes them with its default account names. Debits equal credits in each entry; the clearing line is the balance.</p>
  <div class="table-scroll"><table>
    <caption>quickbooks-journal.csv, March ${esc(ex.month.slice(0, 4))}</caption>
    <thead><tr>${csv[0].map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead>
    <tbody>
${csvTable}
    </tbody>
  </table></div>
  <p>Then each deposit in the bank feed is matched as a transfer from its clearing account, not added as income. After March's three payouts the clearing accounts hold what the platforms still owe:</p>
  <div class="table-scroll"><table>
    <caption>Clearing accounts on March 31</caption>
    <thead><tr><th scope="col">Account</th><th scope="col">Net from the entry</th><th scope="col">Paid out in March</th><th scope="col">Still held</th></tr></thead>
    <tbody>
${heldRows}
    </tbody>
  </table></div>
  <p>The eBay entry carries ${ebayEntry.lines.length} lines because ads, labels and the subscription each have their own account; Poshmark's report charged no labels in this example, so its entry has only sales, fees and the clearing line. A line that comes to zero is left out. The ${dollars(f.cogs)} the five items cost is not in these entries: the export leaves cost of goods sold out unless you ask for it, because most small resellers already expense stock from the bank feed, and posting it again would count it twice. When your purchases go to an inventory asset instead, tick the box and each entry gains a cost of goods sold debit and an inventory credit for the same amount.</p>
  <h2>What stays in the bank feed</h2>
  <p>The journal covers what the platforms' reports know: sales, shipping charged, refunds, fees, ads, labels and subscriptions. Supplies, a storage unit's rent and stock bought by card still come in through the feed, and mileage is a log rather than a payment (<a href="${href("/mileage-deduction")}">the mileage deduction</a>). Checking each month's deposits against what the books expect is <a href="${href("/reconcile-payouts")}">reconciling payouts</a>.</p>
  <h2>In ${esc(SITE_NAME)}</h2>
  <p>Import each platform's own report and the P&amp;L page has a &ldquo;QuickBooks Online journal entries&rdquo; panel: type the account names you use in QuickBooks (or keep the defaults above), choose whether to post cost of goods sold, and download the CSV for whole months. In QuickBooks Online it goes in through Settings, Import data, Journal entries, with the accounts created first. If you do not keep QuickBooks at all, the same numbers end in a <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a> without it. Other tools that post payouts into QuickBooks are on <a href="${href("/compare")}">bookkeeping software for resellers, compared</a> and <a href="${href("/a2x-alternative")}">A2X and ${esc(SITE_NAME)}</a>.</p>
  <h2>Questions</h2>
${faqs.map((q) => `  <h3>${esc(q.q)}</h3>\n  <p>${esc(q.a)}</p>`).join("\n")}
  <p class="muted">The entries above are the app's own arithmetic: <code>test/quickbooks-for-resellers.test.mjs</code> runs this month through its journal export. QuickBooks is Intuit's trademark; Intuit does not endorse ${esc(SITE_NAME)}, and this page quotes none of its plans or prices.</p>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "quickbooks" })}</div>`;
  const text = `# ${title}

A bank feed sees marketplace payouts, net of fees, labels and refunds. Booked as sales, they understate income against a 1099-K (which reports gross payments), hide deductible fees, and drift across months. A thrift run shows as one card charge, with no cost per item.

## The fix

One summary journal entry per platform per month: item sales and buyer-paid shipping as income; refunds, fees, ads, labels and subscriptions on their own accounts; the net to a clearing account per platform. Each payout is then a transfer from the clearing account to the bank. What stays in it is money the platform still holds.

## One invented March (eBay and Poshmark; every amount invented)

${mdList(ex.rows.map((r) => `${r.date}, ${qbLabel(r.platform)}, ${r.what}: sale and shipping ${dollars(r.itemSalesCents + r.shippingChargedCents)}, refund ${dollars(r.refundCents)}, fees ${dollars(r.feesCents)}, labels and subscription ${dollars(r.postageCents + r.subscriptionCents)}, cost ${dollars(r.cogsCents)}.`))}

Deposits: ${f.payouts.map((p) => `${p.date} ${qbLabel(p.platform)} ${dollars(p.cents)}`).join("; ")}; ${dollars(f.deposits)} in all, against ${dollars(f.gross)} of sales and buyer-paid shipping.

The CSV ${SITE_NAME} writes for QuickBooks Online's journal-entry import:

${csv.map((r) => r.join(" | ")).join("\n")}

Still held on March 31: ${f.platforms.map((p) => `${p.label} ${dollars(p.held)}`).join(", ")}. Cost of goods sold (${dollars(f.cogs)}) is posted only on request, so stock expensed from the bank feed is not counted twice.

## Questions

${faqs.map((q) => `### ${q.q}\n\n${q.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "QuickBooks for resellers", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((q) => ({
          "@type": "Question",
          name: q.q,
          acceptedAnswer: { "@type": "Answer", text: q.a },
        })),
      },
    ],
    text,
  };
}

// /shipping-costs: the searches resellers make about shipping ("are shipping costs tax deductible for resellers",
// "where do shipping labels go on Schedule C", "is shipping the buyer paid income", "ebay shipping labels
// taxes"). Shipping runs two ways and lands on different lines: what the buyer paid for shipping is a sale (line
// 1), the label to send it is postage (line 27a, where the app puts it; a choice to make with a preparer), the
// mailers are supplies (line 22), and freight on stock coming to you is part of what the stock cost (Part III).
// No new outside source: the freight-in quote is Publication 334's, as already quoted on the furniture page
// (PUB_334_FREIGHT_IN_QUOTE); every other rule is what the app's worksheet does, read from its code. No platform
// is quoted and no fee or postage rate is stated: every amount is invented. test/shipping-costs.test.mjs runs
// the year through the app's own buildScheduleC.
export const SHIP_YEAR = 2026;
/** One invented reseller's 2026, cut down to one wholesale box of four items and what happened to them. */
export const SHIP_EXAMPLE = {
  box: {
    title: "Wholesale box of four jackets, bought online",
    date: "2026-02-10",
    priceCents: 12000,
    /** What the seller paid to have the box delivered: freight in, shared evenly, one share per jacket. */
    freightCents: 1800,
    delivered: "2026-02-14",
    items: ["Rain shell", "Fleece jacket", "Denim jacket", "Puffer vest"],
  },
  sales: [
    {
      id: "shell",
      what: "Rain shell",
      how: "eBay, buyer paid shipping",
      date: "2026-03-09",
      itemCents: 8000,
      shippingChargedCents: 600,
      labelCents: 525,
      feeCents: 1040,
      labelFrom: "platform",
    },
    {
      id: "fleece",
      what: "Fleece jacket",
      how: "eBay, free shipping",
      date: "2026-04-22",
      itemCents: 6500,
      shippingChargedCents: 0,
      labelCents: 610,
      feeCents: 845,
      labelFrom: "platform",
    },
    {
      id: "denim",
      what: "Denim jacket",
      how: "a repeat buyer, paid by app, label bought at the post office counter",
      date: "2026-06-03",
      itemCents: 5200,
      shippingChargedCents: 500,
      labelCents: 785,
      feeCents: 180,
      labelFrom: "counter",
    },
  ],
  /** Mailers, tape and a roll of labels bought for the year. */
  suppliesCents: 2400,
};

/** The box's items, each carrying an even share of the price and of the freight. */
export function shipItems(ex = SHIP_EXAMPLE) {
  const price = splitLot(
    ex.box.priceCents,
    ex.box.items.map((t) => ({ id: t })),
    "even",
  );
  const freight = splitLot(
    ex.box.freightCents,
    ex.box.items.map((t) => ({ id: t })),
    "even",
  );
  return ex.box.items.map((t, i) => {
    const sale = ex.sales.find((s) => s.what === t) ?? null;
    return {
      title: t,
      priceCents: price[i].cents,
      freightCents: freight[i].cents,
      costCents: price[i].cents + freight[i].cents,
      sale,
    };
  });
}

/** The year's Schedule C lines and Part III, worked here; the test checks them against the app's worksheet. */
export function shipYear(ex = SHIP_EXAMPLE) {
  const items = shipItems(ex);
  const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
  const line1 = sum(ex.sales, (s) => s.itemCents + s.shippingChargedCents);
  const buyerShipping = sum(ex.sales, (s) => s.shippingChargedCents);
  const line10 = sum(ex.sales, (s) => s.feeCents);
  const postage = sum(ex.sales, (s) => s.labelCents);
  const line36 = ex.box.priceCents;
  const line39 = ex.box.freightCents;
  const line41 = sum(
    items.filter((i) => !i.sale),
    (i) => i.costCents,
  );
  const line42 = line36 + line39 - line41;
  const line5 = line1 - line42;
  const line28 = line10 + ex.suppliesCents + postage;
  const payouts = sum(
    ex.sales.filter((s) => s.labelFrom === "platform"),
    (s) => s.itemCents + s.shippingChargedCents - s.feeCents - s.labelCents,
  );
  return {
    items,
    buyerShipping,
    payouts,
    lines: {
      1: line1,
      4: line42,
      5: line5,
      10: line10,
      22: ex.suppliesCents,
      "27a": postage,
      28: line28,
      31: line5 - line28,
    },
    partIII: { 35: 0, 36: line36, 39: line39, 40: line36 + line39, 41: line41, 42: line42 },
  };
}

function shippingCosts() {
  const path = "/shipping-costs";
  const title = "Shipping costs for resellers: labels, supplies, freight";
  const description =
    "Is shipping deductible for resellers? Buyer-paid shipping, labels, free shipping, mailers and freight on stock, each on its Schedule C line, in a worked year.";
  const ex = SHIP_EXAMPLE;
  const y = shipYear(ex);
  const L = y.lines;
  const P = y.partIII;
  const each = y.items[0];
  const unsold = y.items.filter((i) => !i.sale);
  const soldFreight = y.items.filter((i) => i.sale).reduce((s, i) => s + i.freightCents, 0);
  const unsoldFreight = ex.box.freightCents - soldFreight;
  const rows = (list) =>
    list
      .map(
        ([n, label, c]) =>
          `        <tr><th scope="row">${n}</th><td>${esc(label)}</td><td>${dollars(c)}</td></tr>`,
      )
      .join("\n");
  const saleRows = ex.sales
    .map(
      (s) =>
        `        <tr><th scope="row">${esc(s.what)}</th><td>${esc(s.how)}</td><td>${dollars(s.itemCents)}</td><td>${dollars(s.shippingChargedCents)}</td><td>${dollars(s.labelCents)}</td><td>${dollars(s.feeCents)}</td></tr>`,
    )
    .join("\n");
  const lineRows = rows([
    [
      "1",
      `Gross receipts (item prices and the ${dollars(y.buyerShipping)} of shipping buyers paid)`,
      L[1],
    ],
    ["4", "Cost of goods sold (line 42)", L[4]],
    ["5", "Gross profit", L[5]],
    ["10", "Commissions and fees", L[10]],
    ["22", "Supplies (mailers, tape, labels to print on)", L[22]],
    ["27a", "Other expenses: postage, the three labels", L["27a"]],
    ["28", "Total expenses", L[28]],
    ["31", "Net profit", L[31]],
  ]);
  const partRows = rows([
    ["35", "Inventory at the start of the year", P[35]],
    ["36", "Purchases (the box)", P[36]],
    ["39", "Other costs (freight in on the box)", P[39]],
    ["40", "Lines 35 to 39 added", P[40]],
    [
      "41",
      `Inventory at the end of the year (the ${unsold.map((i) => i.title.toLowerCase()).join(", ")}, freight share included)`,
      P[41],
    ],
    ["42", "Cost of goods sold (the three jackets sold)", P[42]],
  ]);
  const faqs = [
    {
      q: "Is the shipping a buyer pays me income?",
      a: `Yes. What the buyer paid for shipping is part of the sale, so it goes on Schedule C line 1 with the item price, and the label you bought with it is an expense. The two rarely match to the cent, which is why the label is not simply netted off. In the example on this page buyers paid ${dollars(y.buyerShipping)} for shipping and the labels cost ${dollars(L["27a"])}.`,
    },
    {
      q: "Are shipping labels tax deductible for resellers?",
      a: `Yes, a label to send a sale to a buyer is a cost of the business. ${SITE_NAME} puts labels on line 27a as postage, whether a marketplace's report charged them or you bought them at the counter and typed them in as a postage expense. Some preparers put them elsewhere; where yours go is a choice to make with your preparer, as long as each label is counted once.`,
    },
    {
      q: "I offer free shipping. What do I deduct?",
      a: `The label, the same as any other. Free shipping only means the buyer's shipping is inside the item price, so line 1 has nothing marked as shipping for that sale. In the example the ${esc(ex.sales[1].what.toLowerCase())} sold with free shipping and its ${dollars(ex.sales[1].labelCents)} label is on line 27a.`,
    },
    {
      q: "Where does the shipping on stock I buy go?",
      a: `Into what the stock cost, not on an expense line. Publication 334, on line 39: “${PUB_334_FREIGHT_IN_QUOTE}” So freight in comes off as each item sells, and an item still on your shelf on December 31 carries its share into line 41. Here each jacket carries ${dollars(each.freightCents)} of the box's ${dollars(ex.box.freightCents)} freight.`,
    },
    {
      q: "Are boxes, mailers and tape deductible?",
      a: `Yes, as supplies of the business: ${SITE_NAME} puts them on line 22. A label printer or a shipping scale is equipment instead, which the worksheet handles on its own line (see home office and equipment).`,
    },
    {
      q: "Is the drive to the post office deductible?",
      a: "A trip made for the business, such as dropping off orders, is business mileage, on line 9 at the standard mileage rate or as actual costs. Log the date, the place and the miles. See the mileage deduction page.",
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Shipping touches a reseller's books in four places, and they land on four different Schedule C lines: the shipping a buyer pays you, the label you buy to send the sale, the mailers and tape, and the freight on stock coming to you. Mixing them up is the usual reason a reseller's profit looks wrong. This page takes each in turn and works one invented year through all four.</p>
  <h2>Shipping the buyer paid: a sale</h2>
  <p>When a buyer pays $6 for shipping, that $6 is part of the sale. It goes on <a href="${href("/schedule-c-worksheet")}">Schedule C</a> line 1 with the item price, and a <a href="${href("/1099-k")}">Form 1099-K</a> counts it too. The label you then buy is a separate expense. They are kept apart because they rarely match: a buyer's flat rate can be more or less than the label you end up paying.</p>
  <h2>The label: postage</h2>
  <p>A label to send a sale to a buyer is a cost of the business. ${esc(SITE_NAME)} puts labels on line 27a as postage. A label a marketplace sells you shows up in its report, and the import lands it there by itself: an eBay Shipping label row (<a href="${href("/ebay-taxes")}">eBay seller taxes</a>), the labels Mercari bought with the buyer's shipping money (<a href="${href("/mercari-taxes")}">Mercari taxes</a>), Poshmark's shipping discount and upgraded label (<a href="${href("/poshmark-taxes")}">Poshmark taxes</a>). A label bought at the post office counter or from a shipping site you pay yourself goes in as a postage expense. Some preparers report labels elsewhere; where yours go is a choice to make with your preparer, as long as each label is counted once.</p>
  <h2>Free shipping</h2>
  <p>Free shipping changes only where the buyer's money is labelled: it is all in the item price, and none of line 1 is marked as shipping for that sale. The label is still postage. Comparing what you net on a free-shipping listing with a buyer-pays one means comparing each sale's price and buyer's shipping, less its label and fees.</p>
  <h2>Boxes, mailers and tape: supplies</h2>
  <p>Mailers, boxes, tape, poly bags and the label paper you print on are supplies of the business, on line 22. A thermal label printer or a shipping scale is equipment you keep, which has its own rules: <a href="${href("/home-office-and-equipment")}">home office and equipment</a>.</p>
  <h2>Freight on stock coming to you: part of its cost</h2>
  <p>Shipping on the stock you buy is not an expense line at all. <a href="${IRS_PUB_334}">Publication 334</a>, on Part III line 39: &ldquo;${esc(PUB_334_FREIGHT_IN_QUOTE)}&rdquo; So the delivery charge on a wholesale box or a pallet is part of what its items cost. It comes off as each item sells, through <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a>, and an item still on your shelf on December 31 carries its share into line 41. Driving stock home in your own car is different: that is business mileage, on line 9 (<a href="${href("/mileage-deduction")}">the mileage deduction</a>, which also covers the trip to the post office).</p>
  <h2>One reseller's year</h2>
  <div class="worked">
    <p class="muted">An invented 2026, cut down to one wholesale box and what became of its four jackets. The prices, fees and label costs are invented amounts, not any platform's or carrier's rate.</p>
    <div class="table-scroll"><table>
      <caption>${esc(ex.box.title)}, ${esc(rateDate(ex.box.date))}: ${dollars(ex.box.priceCents)}, plus ${dollars(ex.box.freightCents)} freight</caption>
      <thead><tr><th scope="col">Jacket</th><th scope="col">Price share</th><th scope="col">Freight share</th><th scope="col">Its cost</th></tr></thead>
      <tbody>
${y.items.map((i) => `        <tr><th scope="row">${esc(i.title)}</th><td>${dollars(i.priceCents)}</td><td>${dollars(i.freightCents)}</td><td>${dollars(i.costCents)}</td></tr>`).join("\n")}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Three sales</caption>
      <thead><tr><th scope="col">Sold</th><th scope="col">How</th><th scope="col">Item price</th><th scope="col">Buyer paid shipping</th><th scope="col">Label</th><th scope="col">Fees</th></tr></thead>
      <tbody>
${saleRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C Part III</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${partRows}
      </tbody>
    </table></div>
    <div class="table-scroll"><table>
      <caption>Schedule C, the lines this year uses</caption>
      <thead><tr><th scope="col">Line</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
      <tbody>
${lineRows}
      </tbody>
    </table></div>
  </div>
  <p>Buyers paid ${dollars(y.buyerShipping)} for shipping and the three labels cost ${dollars(L["27a"])}: the gap is a real cost of selling, visible only because the two are kept on their own lines. The ${dollars(ex.box.freightCents)} freight on the box is not an expense this year: ${dollars(soldFreight)} of it came off with the three jackets sold, and the ${esc(unsold.map((i) => i.title.toLowerCase()).join(", "))} carries ${dollars(unsoldFreight)} into 2027 inside its ${dollars(P[41])} on line 41. eBay's two payouts came to ${dollars(y.payouts)}, which is neither line 1 nor the profit: it is the sales less eBay's fees and labels, before the jackets' cost and the mailers.</p>
  <h2>The year in ${esc(SITE_NAME)}</h2>
  <p>Import a marketplace's report and the buyer's shipping goes to line 1 and its labels to line 27a by themselves. A label bought at the counter, and the mailers and tape, go in on the Expenses page as postage and as supplies. On the Inventory page, &ldquo;Add a lot&rdquo; takes the box's price and one jacket per line, and &ldquo;Add to cost&rdquo; on each jacket takes its share of the freight as &ldquo;Hauling or freight in&rdquo;, so the worksheet shows it on line 39 and the jacket carries it into cost of goods sold or closing inventory. The worksheet above is that app's arithmetic: <code>test/shipping-costs.test.mjs</code> runs this year through it.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  <p class="muted">The rule quoted is from Publication 334 as linked here and quoted on this site's other pages; the year above is invented. More on each expense line: <a href="${href("/reseller-tax-deductions")}">reseller tax deductions by line</a>.</p>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "shipping" })}</div>`;
  const text = `# ${title}

Shipping lands on four Schedule C lines: the shipping a buyer pays (a sale, line 1), the label to send it (postage, line 27a in ${SITE_NAME}), mailers and tape (supplies, line 22), and freight on stock coming to you (part of the stock's cost, Part III).

## Shipping the buyer paid

Part of the sale: line 1 with the item price, and counted on a 1099-K. The label is a separate expense.

## Labels

A cost of the business. ${SITE_NAME} puts them on line 27a as postage; marketplace labels arrive with the import, counter labels go in as a postage expense. Where yours go is a choice to make with your preparer; count each once. Free shipping: the label is still postage.

## Supplies

Mailers, boxes, tape, label paper: line 22. A label printer or scale is equipment.

## Freight in

Publication 334 (${IRS_PUB_334}), line 39: "${PUB_334_FREIGHT_IN_QUOTE}" It comes off as each item sells; an unsold item carries its share into line 41. Your own car: business miles, line 9.

## One invented year (${SHIP_YEAR})

- ${ex.box.title}, ${ex.box.date}: ${dollars(ex.box.priceCents)} plus ${dollars(ex.box.freightCents)} freight, split evenly: ${y.items.map((i) => `${i.title} ${dollars(i.costCents)} (${dollars(i.freightCents)} freight)`).join("; ")}.
${mdList(ex.sales.map((s) => `${s.what}, ${s.how}: item ${dollars(s.itemCents)}, buyer shipping ${dollars(s.shippingChargedCents)}, label ${dollars(s.labelCents)}, fees ${dollars(s.feeCents)}.`))}
- Supplies ${dollars(ex.suppliesCents)}.

Part III: line 36 ${dollars(P[36])}, line 39 ${dollars(P[39])}, line 41 ${dollars(P[41])}, line 42 ${dollars(P[42])}. Schedule C: line 1 ${dollars(L[1])}, line 5 ${dollars(L[5])}, line 10 ${dollars(L[10])}, line 22 ${dollars(L[22])}, line 27a ${dollars(L["27a"])}, line 28 ${dollars(L[28])}, line 31 ${dollars(L[31])}. All amounts invented, not any platform's or carrier's rate.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Shipping costs", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /reseller-no-receipts: the search a reseller makes in tax season with a shoebox half full ("reselling no
// receipts", "lost receipts cost of goods", "thrift store no receipt taxes"). Every rule is quoted from a
// page read 2026-12-01: IRS "What kind of records should I keep" (purchases), Publication 583 (inventory,
// "What if I don't have a canceled check?", how long to keep records), Publication 463 ("What if I Have
// Incomplete Records?", which is about car, travel and gift expenses), IRC 274(d) (Cornell LII) and Treas.
// Reg. 1.6001-1(a) (Cornell LII). No court case is cited: none was reachable from the build environment.
// The worked year is invented and labelled so; test/reseller-no-receipts.test.mjs runs both of its steps
// through the app's own receipt check (apps/seller-books/src/shared/receipts.ts, `purchaseProof`).
export const NO_RECEIPTS_CHECKED_ON = "2026-12-01";
export const IRS_RECORDS_URL =
  "https://www.irs.gov/businesses/small-businesses-self-employed/what-kind-of-records-should-i-keep";
export const PUB_583_URL = "https://www.irs.gov/publications/p583";
export const PUB_463_URL = "https://www.irs.gov/publications/p463";
export const IRC_274_URL = "https://www.law.cornell.edu/uscode/text/26/274";
export const REG_6001_URL = "https://www.law.cornell.edu/cfr/text/26/1.6001-1";
export const PURCHASES_DOCS_QUOTE =
  "Your supporting documents should identify the payee, the amount paid, proof of payment, the date incurred, and include a description of the item to show that the amount was for purchases.";
export const COMBINATION_QUOTE =
  "A combination of supporting documents may be needed to substantiate all elements of the purchase.";
export const STATEMENTS_QUOTE =
  "If you do not have a canceled check, you may be able to prove payment with certain financial account statements prepared by financial institutions.";
export const PAYMENT_ALONE_QUOTE =
  "Proof of payment of an amount, by itself, does not establish you are entitled to a tax deduction.";
export const REG_6001_QUOTE =
  "as are sufficient to establish the amount of gross income, deductions, credits, or other matters required to be shown";
export const IRC_274D_QUOTE =
  "unless the taxpayer substantiates by adequate records or by sufficient evidence corroborating the taxpayer’s own statement";
export const INCOMPLETE_QUOTE =
  "Your own written or oral statement containing specific information about the element, and Other supporting evidence that is sufficient to establish the element.";
export const KEEP_PROPERTY_QUOTE =
  "Keep records relating to property until the period of limitations expires for the year in which you dispose of the property in a taxable";
/**
 * One invented 2026 of buying. `evidence` is what the seller can find for it; `receipt` is whether a file
 * is attached in the app before (step 1) and after (step 2) the rebuilding.
 */
export const NO_RECEIPTS_EXAMPLE = {
  year: 2026,
  purchases: [
    {
      key: "estate",
      what: "Estate sale, 6 pieces of stoneware",
      date: "2026-03-14",
      paid: "cash",
      lot: true,
      itemCents: [3000, 3000, 3000, 3000, 3000, 3000],
      evidence:
        "No receipt. A $200 ATM withdrawal that morning, the sale's online listing with its address and date, photos of the haul taken that afternoon, and the six items' listings.",
      before: false,
      after: true,
    },
    {
      key: "bins",
      what: "Thrift bins, 12 pieces of clothing",
      date: "2026-04-02",
      paid: "card",
      lot: true,
      itemCents: [360, 360, 360, 360, 360, 360, 360, 360, 360, 360, 360, 357],
      evidence: "The receipt, photographed at the till.",
      before: true,
      after: true,
    },
    {
      key: "record-player",
      what: "Garage sale record player",
      date: "2026-05-23",
      paid: "cash",
      lot: false,
      itemCents: [2500],
      evidence: "Nothing: no withdrawal that week, no photo, no note.",
      before: false,
      after: false,
    },
    {
      key: "pallet",
      what: "Liquidation pallet, 5 small appliances",
      date: "2026-06-10",
      paid: "card",
      lot: true,
      itemCents: [8200, 8200, 8200, 8200, 8200],
      evidence: "The seller's emailed invoice.",
      before: true,
      after: true,
    },
    {
      key: "curb",
      what: "Side table from the curb",
      date: "2026-07-04",
      paid: "free",
      lot: false,
      itemCents: [0],
      evidence: "None needed: it cost nothing.",
      before: false,
      after: false,
    },
    {
      key: "jacket",
      what: "Thrift store leather jacket",
      date: "2026-09-19",
      paid: "card",
      lot: false,
      itemCents: [1499],
      evidence:
        "The paper receipt faded blank. The card statement shows the store, the date and $14.99; the store's price tag is still on the jacket.",
      before: false,
      after: true,
    },
  ],
};

/** The example as the app's inventory: items with a lot id (or none) and a cost, and the receipts per step. */
export function noReceiptsInventory(ex = NO_RECEIPTS_EXAMPLE) {
  const items = [];
  for (const p of ex.purchases) {
    for (const [i, costCents] of p.itemCents.entries())
      items.push({ id: `${p.key}-${i + 1}`, lotId: p.lot ? p.key : null, costCents });
  }
  const attached = (step) => {
    const lots = new Set();
    const loose = new Set();
    for (const p of ex.purchases) {
      if (!p[step]) continue;
      if (p.lot) lots.add(p.key);
      else loose.add(`${p.key}-1`);
    }
    return { lots, items: loose };
  };
  // The files that are the seller's own receipts: the ones already there in step 1. What step 2 adds is
  // rebuilt, and is marked so in the app ("Rebuilt record", rebuilt-receipt-label).
  return {
    items,
    before: attached("before"),
    after: attached("after"),
    original: attached("before"),
  };
}

/** The receipt check worked here without the app, as the Inventory page shows it; the test checks it against the app. */
export function noReceiptsSteps(ex = NO_RECEIPTS_EXAMPLE) {
  const { items, before, after, original } = noReceiptsInventory(ex);
  const has = (w, i) => w.items.has(i.id) || (i.lotId != null && w.lots.has(i.lotId));
  const step = (w) => {
    let covered = 0;
    let coveredCents = 0;
    let rebuiltOnly = 0;
    let rebuiltOnlyCents = 0;
    let zeroCost = 0;
    const missing = [];
    for (const i of items) {
      if (i.costCents <= 0) zeroCost++;
      else if (has(w, i)) {
        covered++;
        coveredCents += i.costCents;
        if (!has(original, i)) {
          rebuiltOnly++;
          rebuiltOnlyCents += i.costCents;
        }
      } else missing.push(i);
    }
    return {
      items: items.length,
      covered,
      coveredCents,
      rebuiltOnly,
      rebuiltOnlyCents,
      zeroCost,
      missing: missing.length,
      missingCents: missing.reduce((s, i) => s + i.costCents, 0),
    };
  };
  return [step(before), step(after)];
}

function resellerNoReceipts() {
  const path = "/reseller-no-receipts";
  const title = "No receipts? Rebuilding a reseller's cost records";
  const description =
    "Bought stock with cash at a garage sale, or the receipt faded? What the IRS asks for and how to rebuild the record from statements and photos.";
  const ex = NO_RECEIPTS_EXAMPLE;
  const [s1, s2] = noReceiptsSteps(ex);
  const usd = (c) => `$${(c / 100).toFixed(2)}`;
  const total = (p) => p.itemCents.reduce((s, c) => s + c, 0);
  const allCost = ex.purchases.reduce((s, p) => s + total(p), 0);
  const withCost = s1.items - s1.zeroCost;
  const rows = ex.purchases
    .map(
      (p) =>
        `        <tr><th scope="row">${esc(p.what)}</th><td>${esc(shortDate(p.date))}</td><td>${usd(total(p))} (${esc(p.paid)})</td><td>${esc(p.evidence)}</td><td>${p.before ? "yes" : "no"}</td><td>${p.after ? "yes" : "no"}</td></tr>`,
    )
    .join("\n");
  const faqs = [
    {
      q: "Can I deduct inventory I bought without a receipt?",
      a: `A receipt is the easiest proof, not the only one. The IRS lists canceled checks, register tapes, card slips, statements and invoices, and says “${COMBINATION_QUOTE}” What the law asks is records “${REG_6001_QUOTE}” on the return (Treas. Reg. 1.6001-1). A cost with nothing at all behind it is the one most at risk if the return is ever examined.`,
    },
    {
      q: "Is a bank or card statement enough?",
      a: `It proves you paid: Publication 583 says “${STATEMENTS_QUOTE}” It does not say what you bought: “${PAYMENT_ALONE_QUOTE}” Pair the statement line with something that shows the payment was for stock, such as photos of the haul or the listings of what came from it.`,
    },
    {
      q: "Can I estimate my cost of goods?",
      a: `A figure you can tie to evidence (a withdrawal, a sale listing, photos, the items themselves) is a reconstruction; a round number with nothing behind it is a guess. Write down how you rebuilt each figure and from what, and date the note. Car expenses are stricter: the tax code allows them only with records or “${IRC_274D_QUOTE}”, which is why the mileage log matters.`,
    },
    {
      q: "Should I write myself a receipt?",
      a: "Not one that pretends to be the seller's. A note in your own name, dated when you wrote it, saying what you bought, where, when and for how much, and that you wrote it later from the evidence you list, is an honest record. A document made to look like it came from the seller is not.",
    },
    {
      q: "How long do I keep receipts for stock?",
      a: `Publication 583: “${KEEP_PROPERTY_QUOTE} disposition.” For stock, that is counted from the year it sells, not the year you bought it: an item bought in 2024 and sold in 2026 needs its receipt until the period for the 2026 return runs out, generally 3 years after that return is filed, 6 if the income left off is more than 25% of the gross income the return shows.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">A lot of good stock is bought where no receipt is printed: an estate sale, a garage sale, a cash bin price. Thermal receipts fade. Then tax season comes, cost of goods is the largest deduction a reseller has, and the shoebox is half empty. Leaving the cost off means paying tax on the full sale price; making a number up is worse. There is a middle path, and it starts with what the IRS actually asks for.</p>
  <h2>What the IRS asks for</h2>
  <p>The law asks every business for records &ldquo;${esc(REG_6001_QUOTE)}&rdquo; on its return (<a href="${REG_6001_URL}">Treas. Reg. 1.6001-1(a)</a>). For what you buy to resell, the IRS page on <a href="${IRS_RECORDS_URL}">what records to keep</a> spells it out: &ldquo;${esc(PURCHASES_DOCS_QUOTE)}&rdquo;</p>
  <p>That is five things: who you paid, how much, proof you paid, when, and what it was. A till receipt carries all five at once, which is why it is the easy case. Without one, you show them separately, and the same page allows that: &ldquo;${esc(COMBINATION_QUOTE)}&rdquo;</p>
  <h2>Where the five things are when the receipt is not</h2>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col">What to show</th><th scope="col">Where it may still be</th></tr></thead>
    <tbody>
      <tr><th scope="row">Proof you paid, and how much</th><td>The card or bank statement line; an ATM withdrawal the same day for a cash buy; the PayPal, Venmo or Cash App payment to the seller</td></tr>
      <tr><th scope="row">Who you paid</th><td>The statement's payee name; the estate or garage sale's listing online, with its address; the seller's messages on Marketplace</td></tr>
      <tr><th scope="row">When</th><td>The statement date; the sale listing's dates; the date on your phone's photos of the haul</td></tr>
      <tr><th scope="row">What it was for</th><td>Photos of the haul; the store's price tags still on the items; the listings you made of what came from it; the order history at an online store or marketplace you sourced from</td></tr>
    </tbody>
  </table></div>
  <p>Statements carry real weight. Publication 583 (<a href="${PUB_583_URL}">&ldquo;What if I don't have a canceled check?&rdquo;</a>): &ldquo;${esc(STATEMENTS_QUOTE)}&rdquo; For a card payment, the statement must show the amount charged, the payee's name and the transaction date. But it goes straight on: &ldquo;${esc(PAYMENT_ALONE_QUOTE)}&rdquo; A charge at a thrift store could be a shirt for you. The photos and listings are what tie it to stock.</p>
  <h2>One year, rebuilt</h2>
  <p>An invented 2026 of buying: six purchases, ${s1.items} items, ${usd(allCost)} of cost. &ldquo;Attached before&rdquo; is the receipts in the books in December; &ldquo;after&rdquo; is once the seller has gone looking.</p>
  <div class="worked">
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Purchase</th><th scope="col">Date</th><th scope="col">Paid</th><th scope="col">What can be found</th><th scope="col">Attached before</th><th scope="col">After</th></tr></thead>
      <tbody>
${rows}
      </tbody>
    </table></div>
  </div>
  <p>In December, ${s1.covered} of the ${withCost} items with a cost have a receipt behind them (${usd(s1.coveredCents)}); ${s1.missing} have none, ${usd(s1.missingCents)} of cost. The side table cost nothing and needs no record.</p>
  <p>The estate sale is rebuilt from four pieces that each show part of it: the withdrawal (paid, how much at most), the sale's listing (who, where, when), the photos (what, and when), and the listings of the six pieces (that it was stock). The seller writes one dated note that names the sale, the date, the ${usd(total(ex.purchases[0]))} paid, and that the note was written in ${ex.year + 1} from those four things, and attaches the note with a screenshot of each. The jacket's faded receipt is replaced by its statement line, with a photo of the tag. That brings ${s2.covered} of ${withCost} items to ${usd(s2.coveredCents)} with something behind it. Both new files go in ticked as rebuilt records, so the panel also says ${s2.rebuiltOnly} of those items (${usd(s2.rebuiltOnlyCents)}) have only a rebuilt record, and the year-end ZIP names the two files as reconstructions.</p>
  <p>The record player is the honest gap: ${usd(total(ex.purchases[2]))} in cash, and no trace of it. It still cost what it cost, but it is the figure least likely to stand if the return is examined. Whether to claim a cost with nothing behind it is a call to make with a tax professional; what not to do is make a record for it now that pretends to be from the time.</p>
  <h2>Do not</h2>
  <ul>
    <li>Make a receipt that looks like it came from the seller. Your own note, dated when you wrote it and saying it is a reconstruction, is a record; a document dressed up as theirs is not.</li>
    <li>Put a round number on a year's sourcing (&ldquo;about $3,000 at thrift stores&rdquo;) with nothing under it. Rebuild purchase by purchase, so each figure points at its evidence.</li>
    <li>Rebuild your mileage from memory alone. A car is listed property (<a href="https://www.law.cornell.edu/uscode/text/26/280F">IRC 280F(d)(4)</a>: &ldquo;any passenger automobile&rdquo;), and the tax code allows its costs only with records or &ldquo;${esc(IRC_274D_QUOTE)}&rdquo; (<a href="${IRC_274_URL}">IRC 274(d)</a>). For incomplete records the IRS wants &ldquo;${esc(INCOMPLETE_QUOTE)}&rdquo; (<a href="${PUB_463_URL}">Publication 463</a>). Calendar entries, the estate sale listings and the statement lines for each stop are that evidence; more in <a href="${href("/mileage-deduction")}">the mileage deduction</a>.</li>
  </ul>
  <h2>How long to keep them</h2>
  <p>Generally until the period of limitations for the return runs out: 3 years after it is filed, 6 if the income left off is more than 25% of the gross income the return shows, and with no limit if no return was filed (Publication 583, &ldquo;How Long To Keep Records&rdquo;). For stock the clock starts later than you might think: &ldquo;${esc(KEEP_PROPERTY_QUOTE)} disposition.&rdquo; An item bought in 2024 that sells in 2026 is in <a href="${href("/cost-of-goods-sold")}">cost of goods sold</a> on the 2026 return, so its receipt is needed until that return's period ends. And an item still unsold is in your <a href="${href("/year-end-inventory-count")}">year-end inventory</a> every year until it sells.</p>
  <h2>Next year, in ${esc(SITE_NAME)}</h2>
  <p>The Inventory page has a &ldquo;Receipts for what you paid&rdquo; panel: for the year you pick, how many of the items you bought that year have a receipt behind their cost, how much cost has none, and the costliest items with nothing attached, so the hunt starts with the ones that matter. A receipt (a photo or PDF, up to five per purchase) goes on the lot it paid for and covers every item in it, or on an item bought on its own. The check counts any file attached; it does not judge whether a file is enough. A file you put together yourself (the statement line, the listing, the dated note) can be ticked as a &ldquo;Rebuilt record&rdquo; when you attach it, or marked later from the list: the panel then says how many items have only a rebuilt record, and the year-end ZIP puts REBUILT in each such file's name and lists them in its README, so your preparer sees which files are reconstructions. Expenses work the same way: a receipt on an expense (supplies, postage, fees) can be ticked as a rebuilt record when the card statement line or the order confirmation stands in for the vendor&rsquo;s receipt, and the year-end ZIP&rsquo;s <code>receipts/</code> folder names it the same way.</p>
  <p>&ldquo;Fill from a receipt photo&rdquo; on the &ldquo;Add a lot&rdquo; form reads a photo of a till receipt on your own device, fills in the total, date and store, and keeps the photo as the lot's receipt: take it at the till, before the paper fades. A <a href="${href("/reseller-inventory-spreadsheet")}">sourcing sheet</a> with a &ldquo;Receipt&rdquo; column brings its files in with it. At year end, every receipt is in the year's ZIP in <code>purchase-receipts/</code>, named by date, vendor and amount.</p>
  <p class="muted">IRS and statute wording read ${esc(NO_RECEIPTS_CHECKED_ON)} from the pages linked above. The year above is invented.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "noreceipts" })}</div>`;
  const text = `# ${title}

Stock bought at estate and garage sales often has no receipt, and thermal receipts fade. Leaving the cost off means paying tax on the full sale price; making a number up is worse.

## What the IRS asks for

Treas. Reg. 1.6001-1(a) (${REG_6001_URL}): records "${REG_6001_QUOTE}". IRS, what records to keep (${IRS_RECORDS_URL}): "${PURCHASES_DOCS_QUOTE}" And: "${COMBINATION_QUOTE}"

## Where the five things are when the receipt is not

${mdList([
  "Proof you paid, and how much: the card or bank statement line; a same-day ATM withdrawal; the payment app's record.",
  "Who you paid: the statement's payee; the sale's online listing; the seller's messages.",
  "When: the statement date; the listing's dates; the photos' dates.",
  "What it was for: photos of the haul; price tags; your listings of the items; online order history.",
])}

Publication 583 (${PUB_583_URL}): "${STATEMENTS_QUOTE}" But: "${PAYMENT_ALONE_QUOTE}"

## One year, rebuilt (invented)

${mdList(ex.purchases.map((p) => `${p.what}, ${p.date}, ${usd(total(p))} (${p.paid}): ${p.evidence} Attached before: ${p.before ? "yes" : "no"}; after: ${p.after ? "yes" : "no"}.`))}

Before: ${s1.covered} of ${withCost} items with a cost covered (${usd(s1.coveredCents)}), ${s1.missing} not (${usd(s1.missingCents)}). After rebuilding the estate sale from the withdrawal, listing, photos and item listings (one dated note saying it is a reconstruction) and the jacket from its statement line: ${s2.covered} of ${withCost} (${usd(s2.coveredCents)}), ${s2.missing} not (${usd(s2.missingCents)}); ${s2.rebuiltOnly} of them (${usd(s2.rebuiltOnlyCents)}) on rebuilt records only, marked so in the app and in the year-end ZIP. The record player has no trace; whether to claim it is a call for a tax professional.

## Do not

${mdList([
  "Make a receipt that looks like it came from the seller. A dated note of your own that says it is a reconstruction is a record.",
  "Put a round number on a year's sourcing with nothing under it.",
  `Rebuild mileage from memory alone: IRC 274(d) (${IRC_274_URL}) allows car costs only with records or "${IRC_274D_QUOTE}". Publication 463 (${PUB_463_URL}): "${INCOMPLETE_QUOTE}"`,
])}

## How long to keep them

Generally 3 years after the return is filed, 6 if the income left off is more than 25% of the gross income the return shows. Publication 583: "${KEEP_PROPERTY_QUOTE} disposition." For stock, that is counted from the year it sells.

## In ${SITE_NAME}

The Inventory page's "Receipts for what you paid" panel counts the year's purchases with a receipt behind their cost and names the costliest without one. Receipts go on a lot (covering every item in it) or an item; the check counts any file and does not judge it. "Fill from a receipt photo" reads a till receipt on your device. Wording read ${NO_RECEIPTS_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "No receipts", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /reseller-returns: the searches resellers make about returns and refunds ("ebay returns taxes", "how to record
// refunds as a reseller", "returns and allowances schedule c", "returning inventory to the store taxes"). It
// covers the three kinds of return the app books, each as the app books it (apps/seller-books ROADMAP, Done):
// a buyer's refund is line 2 and the sale stays on line 1 (services/books/schedule-c.ts); an item that came back
// on a refund ("Item came back?") is a copy in stock with `returnSaleId`, not a purchase, so its cost leaves cost
// of goods sold through closing inventory or sells again; stock returned to the store lowers purchases, line 36,
// in the year of the return (Publication 334's sentence as /retail-arbitrage-taxes quotes it, read 2026-11-30:
// this session could reach no outside host). Every figure in the year is invented, and
// test/reseller-returns.test.mjs runs it through the app's own buildScheduleC. No platform's fee or return policy
// is stated.
export const RETURNS_YEAR = 2026;
/** The invented year: four items, every kind of return the app books (cents). */
export const RETURNS_EXAMPLE = {
  jacket: {
    title: "Wool jacket",
    bought: "2026-02-14",
    costCents: 1200,
    sold: "2026-03-10",
    itemCents: 6000,
    shippingChargedCents: 800,
    feeCents: 816,
    labelCents: 750,
    refunded: "2026-03-24",
    refundCents: 6800,
    resold: "2026-05-02",
    resaleItemCents: 5500,
    resaleShippingCents: 800,
    resaleFeeCents: 756,
    resaleLabelCents: 750,
  },
  lamp: {
    title: "Brass lamp",
    bought: "2026-04-01",
    costCents: 2000,
    sold: "2026-06-15",
    itemCents: 4500,
    shippingChargedCents: 600,
    feeCents: 510,
    labelCents: 900,
    refunded: "2026-06-20",
    refundCents: 1000,
  },
  mixer: {
    title: "Stand mixer",
    bought: "2025-12-05",
    costCents: 3000,
    returned: "2026-01-09",
    storeRefundCents: 3000,
  },
  game: { title: "Board game", bought: "2026-09-03", costCents: 1500 },
};

/** The example as the app's worksheet takes it: `sales` and `items` in buildScheduleC's shape. */
export function returnsInput(ex = RETURNS_EXAMPLE) {
  const { jacket: j, lamp: l, mixer: m, game: g } = ex;
  const fee = (c) => [{ kind: "marketplace_fee", amountCents: c }];
  const order = (date, item, ship, feeC, label, cogs) => ({
    kind: "order",
    date,
    itemCents: item,
    shippingChargedCents: ship,
    refundCents: 0,
    shippingLabelCents: label,
    fees: fee(feeC),
    cogsCents: cogs,
  });
  const refund = (date, cents) => ({
    kind: "refund",
    date,
    itemCents: 0,
    shippingChargedCents: 0,
    refundCents: cents,
    shippingLabelCents: 0,
    fees: [],
    cogsCents: 0,
  });
  return {
    year: RETURNS_YEAR,
    sales: [
      order(j.sold, j.itemCents, j.shippingChargedCents, j.feeCents, j.labelCents, j.costCents),
      refund(j.refunded, j.refundCents),
      order(
        j.resold,
        j.resaleItemCents,
        j.resaleShippingCents,
        j.resaleFeeCents,
        j.resaleLabelCents,
        j.costCents,
      ),
      order(l.sold, l.itemCents, l.shippingChargedCents, l.feeCents, l.labelCents, l.costCents),
      refund(l.refunded, l.refundCents),
    ],
    charges: [],
    expenses: [],
    items: [
      {
        title: j.title,
        acquiredDate: j.bought,
        costCents: j.costCents,
        status: "sold",
        disposedDate: j.sold,
      },
      // "Item came back?" on the refund: a copy on hand from the refund's date, not a purchase.
      {
        title: `${j.title} (came back)`,
        acquiredDate: j.refunded,
        costCents: j.costCents,
        status: "sold",
        disposedDate: j.resold,
        returnSaleId: "jacket-refund",
      },
      {
        title: l.title,
        acquiredDate: l.bought,
        costCents: l.costCents,
        status: "sold",
        disposedDate: l.sold,
      },
      {
        title: m.title,
        acquiredDate: m.bought,
        costCents: m.costCents,
        status: "written_off",
        disposedDate: m.returned,
        storeRefundCents: m.storeRefundCents,
      },
      {
        title: g.title,
        acquiredDate: g.bought,
        costCents: g.costCents,
        status: "in_stock",
        disposedDate: null,
      },
    ],
    unallocatedLots: [],
    businessMiles: 0,
    mileageRateCents: null,
  };
}

/** The worksheet lines the example gives, worked by hand with the worksheet's rules (the test checks the app agrees). */
export function returnsLines(ex = RETURNS_EXAMPLE) {
  const { jacket: j, lamp: l, mixer: m, game: g } = ex;
  const line1 =
    j.itemCents +
    j.shippingChargedCents +
    j.resaleItemCents +
    j.resaleShippingCents +
    l.itemCents +
    l.shippingChargedCents;
  const line2 = j.refundCents + l.refundCents;
  const line35 = m.costCents;
  const line36 = j.costCents + l.costCents + g.costCents - m.storeRefundCents;
  const line41 = g.costCents;
  const line42 = line35 + line36 - line41;
  const line10 = j.feeCents + j.resaleFeeCents + l.feeCents;
  const postage = j.labelCents + j.resaleLabelCents + l.labelCents;
  const line3 = line1 - line2;
  const line5 = line3 - line42;
  return {
    line1,
    line2,
    line3,
    line35,
    line36,
    line41,
    line42,
    line5,
    line10,
    postage,
    net: line5 - line10 - postage,
  };
}

function resellerReturns() {
  const path = "/reseller-returns";
  const title = "Returns and refunds in a reseller's books";
  const description =
    "Where a buyer's refund, a partial refund, an item that comes back and stock you return to the store go on Schedule C, with one invented year worked through.";
  const c = (n) => `${n < 0 ? "−" : ""}$${(Math.abs(n) / 100).toFixed(2)}`;
  const { jacket: j, lamp: l, mixer: m, game: g } = RETURNS_EXAMPLE;
  const L = returnsLines();
  const faqs = [
    {
      q: "Do I take a refunded sale out of my sales?",
      a: `No. The sale stays in gross receipts (line 1) and the refund goes on line 2, returns and allowances. Line 3 is the difference. That is also how a platform's 1099-K sees it: box 1a counts the payment before the refund, so a refunded sale is in the form and your line 2 is what brings it back down.`,
    },
    {
      q: "What about a partial refund when the buyer keeps the item?",
      a: `It is an allowance, and it goes on line 2 with the full refunds. The item stays sold and its cost stays in cost of goods sold.`,
    },
    {
      q: "The item came back. Do I count its cost again when I resell it?",
      a: `No. It was bought once. In ${SITE_NAME}, "Item came back?" on the refund puts it back in stock at its original cost without making it a purchase, so line 36 is not counted twice. If it is still on hand at the end of the year, its cost is in closing inventory (line 41); if it sells again, the new sale takes its cost.`,
    },
    {
      q: "I returned stock to the store. Where does the refund go?",
      a: `Off your purchases. Publication 334: “${PUB_334_RETURNS_QUOTE}” Returned in the same year you bought it, the purchase just shrinks. Returned in a later year, after the item was counted in last year's closing inventory, the refund comes off this year's line 36, and the item's cost leaves through opening inventory.`,
    },
    {
      q: "What if the store keeps a restocking fee?",
      a: `Then the refund is less than the item's cost and the difference stays in cost of goods sold: you paid it and got nothing back for it. ${SITE_NAME} keeps the item's full cost in and takes off only the refund you actually got.`,
    },
    {
      q: "A December sale was refunded in January. Which year?",
      a: `${SITE_NAME} books every refund on the date the platform's report gives it, so a January refund is on the next year's line 2. Ask your preparer if your situation needs something else.`,
    },
    {
      q: "Does the platform give back its fee on a refund?",
      a: `It depends on the platform and the reason, and the rules change. Your report shows what happened: a fee credited back comes off line 10 (see the Walmart sample report on the Walmart taxes page); a fee kept stays on it. We state no platform's policy here.`,
    },
  ];
  const rows = [
    [
      j.sold,
      `${j.title} sold`,
      `line 1 ${c(j.itemCents + j.shippingChargedCents)}, line 10 ${c(j.feeCents)}`,
    ],
    [
      j.refunded,
      `${j.title} returned, refunded in full, back in stock`,
      `line 2 ${c(j.refundCents)}; not a purchase`,
    ],
    [
      j.resold,
      `${j.title} sold again`,
      `line 1 ${c(j.resaleItemCents + j.resaleShippingCents)}, line 10 ${c(j.resaleFeeCents)}`,
    ],
    [
      l.sold,
      `${l.title} sold`,
      `line 1 ${c(l.itemCents + l.shippingChargedCents)}, line 10 ${c(l.feeCents)}`,
    ],
    [
      l.refunded,
      `${l.title} arrived scuffed; partial refund, buyer kept it`,
      `line 2 ${c(l.refundCents)}`,
    ],
    [
      m.returned,
      `${m.title} (bought ${m.bought}) returned to the store`,
      `line 36 ${c(-m.storeRefundCents)}`,
    ],
    [
      g.bought,
      `${g.title} bought, still on hand December 31`,
      `line 36 ${c(g.costCents)}, line 41 ${c(g.costCents)}`,
    ],
  ]
    .map(
      ([d, what, where]) =>
        `        <tr><td>${esc(d)}</td><th scope="row">${esc(what)}</th><td>${esc(where)}</td></tr>`,
    )
    .join("\n");
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Resellers deal with returns three ways: a buyer sends something back, a buyer keeps it with a partial refund, and you take stock back to the store you bought it from. Each lands on a different Schedule C line, and two of them touch inventory. Here is where each goes, with one invented year worked to the lines.</p>
  <h2>A buyer's refund: line 2, not a smaller sale</h2>
  <p>Schedule C keeps sales and refunds apart: gross receipts on line 1, returns and allowances on line 2, and line 3 is the difference. A refunded sale stays on line 1. That matters because the platform's 1099-K counts the same way: the <a href="${IRS_1099K_INSTRUCTIONS}">IRS instructions</a> say box 1a is figured &ldquo;${esc(BOX_1A_QUOTE)}.&rdquo; If you net refunds out of your sales yourself, your line 1 will be below the form and someone will ask why. More in <a href="${href("/1099-k")}">why your 1099-K is higher than your sales</a>.</p>
  <p>A partial refund (the item arrived scuffed, the buyer kept it for a discount) is an allowance and goes on line 2 the same way. The item is still sold, and its cost is still in cost of goods sold.</p>
  <h2>The item came back: not a second purchase</h2>
  <p>When a returned item goes back on the shelf, its cost was already counted, as a purchase when you bought it and in cost of goods sold when it sold. Counting it as a purchase again would deduct it twice. It is simply on hand again: if it is still there on December 31, its cost is in closing inventory (line 41), which takes it back out of cost of goods sold; if it sells again, that sale carries its cost. Nothing about the item's cost changes. A return that arrives broken and cannot be sold is a different case: <a href="${href("/unsold-inventory")}">unsold and damaged inventory</a>.</p>
  <h2>You returned stock to the store: off your purchases</h2>
  <p>Retail arbitrage and thrift sourcing produce returns of their own: the item that did not sell, the lot with a dud in it. <a href="${IRS_PUB_334}">Publication 334</a> says: &ldquo;${esc(PUB_334_RETURNS_QUOTE)}&rdquo; In the year you bought it, the purchase simply shrinks by the refund. In a later year, the item was in last year's closing inventory and so is in this year's opening inventory (line 35); last year's return is already filed, so ${esc(SITE_NAME)} takes the refund off this year's line 36, and the item's cost leaves cost of goods sold with it. Your preparer may handle a large one differently. A refund short of the cost (a restocking fee) leaves the difference in cost of goods sold.</p>
  <h2>One year, worked to the worksheet</h2>
  <div class="worked">
    <p class="muted">Invented: four items and every kind of return, ${RETURNS_YEAR}.</p>
    <div class="table-scroll"><table>
      <thead><tr><th scope="col">Date</th><th scope="col">What happened</th><th scope="col">On the worksheet</th></tr></thead>
      <tbody>
${rows}
      </tbody>
    </table></div>
    <p>Line 1, gross receipts: <strong>${c(L.line1)}</strong> (three sales, including the jacket's first one, which was refunded). Line 2, returns and allowances: <strong>${c(L.line2)}</strong>. Line 3: <strong>${c(L.line3)}</strong>.</p>
    <p>Part III: opening inventory (line 35) <strong>${c(L.line35)}</strong>, the mixer on hand at the end of ${RETURNS_YEAR - 1}. Purchases (line 36) <strong>${c(L.line36)}</strong>: the jacket, the lamp and the game, ${c(j.costCents + l.costCents + g.costCents)}, less the ${c(m.storeRefundCents)} the store gave back for the mixer. The jacket that came back is not counted again. Closing inventory (line 41) <strong>${c(L.line41)}</strong>, the game. Cost of goods sold (line 42) <strong>${c(L.line42)}</strong>: the jacket and the lamp, once each. The mixer went in at ${c(m.costCents)} and came out at ${c(m.storeRefundCents)}, so it costs nothing.</p>
    <p>Gross profit (line 5) <strong>${c(L.line5)}</strong>. Less ${c(L.line10)} of platform fees (line 10) and ${c(L.postage)} of labels (postage, in other expenses), the year's net is ${c(L.net)}.</p>
    <p class="muted">No platform's fee rate or return policy is stated: in this example each platform kept its fee on the refund, and yours may not. Publication 334's wording was read from irs.gov ${esc(ARBITRAGE_SOURCES_READ_ON)} (for 2025 returns); check the current edition before relying on it.</p>
  </div>
  <h2>Keeping the books in ${esc(SITE_NAME)}</h2>
  <p>Import a platform's report and its refunds land on line 2 by themselves, partial or full; where the report credits a fee back (Walmart's does), the credit comes off line 10. On a refund, &ldquo;Item came back?&rdquo; puts the item back in stock without making it a purchase. On the Inventory page, &ldquo;Returned to the store&rdquo; on an item from a lot asks the day and the refund: the same year, it lowers the lot's cost; a later year, it takes the refund off that year's line 36, and warns you if line 36 goes below zero. <code>test/reseller-returns.test.mjs</code> runs this page's year through the app's own Schedule C worksheet.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "returns" })}</div>`;
  const text = `# ${title}

Three kinds of return, three places on Schedule C.

## A buyer's refund

The sale stays on line 1; the refund goes on line 2, returns and allowances. A partial refund (an allowance) too. A platform's 1099-K box 1a is figured "${BOX_1A_QUOTE}" (${IRS_1099K_INSTRUCTIONS}).

## The item came back

Not a second purchase. It is on hand again: in closing inventory (line 41) if still there at year end, or its cost goes with the next sale.

## Stock returned to the store

Publication 334: "${PUB_334_RETURNS_QUOTE}" (${IRS_PUB_334}). Same year: the purchase shrinks. Later year: the refund comes off that year's line 36; a restocking fee stays in cost of goods sold.

## One invented year (${RETURNS_YEAR})

Jacket bought ${c(j.costCents)}, sold ${c(j.itemCents + j.shippingChargedCents)}, refunded ${c(j.refundCents)} and back in stock, sold again ${c(j.resaleItemCents + j.resaleShippingCents)}. Lamp bought ${c(l.costCents)}, sold ${c(l.itemCents + l.shippingChargedCents)}, partial refund ${c(l.refundCents)}. Mixer bought ${m.bought} for ${c(m.costCents)}, returned to the store ${m.returned} for ${c(m.storeRefundCents)}. Game bought ${c(g.costCents)}, unsold.
Line 1 ${c(L.line1)}; line 2 ${c(L.line2)}; line 3 ${c(L.line3)}; line 35 ${c(L.line35)}; line 36 ${c(L.line36)}; line 41 ${c(L.line41)}; line 42 ${c(L.line42)}; line 5 ${c(L.line5)}; line 10 ${c(L.line10)}; postage ${c(L.postage)}; net ${c(L.net)}. No platform fee or return policy is stated.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Returns and refunds", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /reseller-llc: the search a reseller makes once sales pick up ("do I need an LLC to resell", "LLC for
// eBay seller", "reseller LLC taxes"). Every rule is quoted from a page read on LLC_CHECKED_ON: the IRS
// pages "Single member limited liability companies", "Limited liability company (LLC)", "LLC filing as a
// corporation or partnership" and "S corporation compensation and medical insurance issues", and the
// California Franchise Tax Board's LLC page (the one state figure on the page, named as California's).
// The worked profit is invented; test/reseller-llc.test.mjs runs it through the app's own Schedule SE
// function (apps/seller-books src/shared/estimated-tax.ts) so the self-employment tax shown is the app's.
export const LLC_CHECKED_ON = "2026-12-01";
export const IRS_SMLLC_URL =
  "https://www.irs.gov/businesses/small-businesses-self-employed/single-member-limited-liability-companies";
export const IRS_LLC_URL =
  "https://www.irs.gov/businesses/small-businesses-self-employed/limited-liability-company-llc";
export const IRS_LLC_CORP_URL =
  "https://www.irs.gov/businesses/small-businesses-self-employed/llc-filing-as-a-corporation-or-partnership";
export const IRS_S_CORP_PAY_URL =
  "https://www.irs.gov/businesses/small-businesses-self-employed/s-corporation-compensation-and-medical-insurance-issues";
export const FTB_LLC_URL =
  "https://www.ftb.ca.gov/file/business/types/limited-liability-company/index.html";
export const LLC_STATE_QUOTE =
  "Each state may use different regulations, you should check with your state if you are interested in starting a Limited Liability Company.";
export const LLC_DISREGARDED_QUOTE =
  "For income tax purposes, an LLC with only one member is treated as an entity disregarded as separate from its owner, unless it files Form 8832 and affirmatively elects to be treated as a corporation.";
export const LLC_SE_QUOTE =
  "An individual owner of a single-member LLC that operates a trade or business is subject to the tax on net earnings from self employment in the same manner as a sole proprietorship.";
export const LLC_W9_QUOTE = "the W-9 should provide the owner’s SSN or EIN, not the LLC’s EIN.";
export const LLC_NO_EIN_QUOTE =
  "A single-member LLC that is a disregarded entity that does not have employees and does not have an excise tax liability does not need an EIN.";
export const LLC_PARTNERSHIP_QUOTE =
  "A domestic LLC with at least two members is classified as a partnership for federal income tax purposes unless it files Form 8832 and elects to be treated as a corporation.";
export const LLC_SPOUSES_QUOTE =
  "If an LLC is owned by husband and wife in a non-community property state, the LLC should file as a partnership.";
export const S_CORP_PAY_QUOTE =
  "S corporations must pay reasonable compensation to a shareholder-employee in return for services that the employee provides to the corporation before non-wage distributions may be made to the shareholder-employee.";
export const FTB_ANNUAL_QUOTE =
  "Every LLC that is doing business or organized in California must pay an annual tax of $800.";
export const FTB_UNTIL_CANCEL_QUOTE =
  "This yearly tax will be due, even if you are not conducting business, until you cancel your LLC.";
/** One invented reseller: a $20,000 Schedule C profit, no W-2 job, the app's 2026 Schedule SE on it. */
export const LLC_EXAMPLE = { profitCents: 2000000, seTaxCents: 282591, caAnnualTaxCents: 80000 };

function resellerLlc() {
  const path = "/reseller-llc";
  const title = "Do I need an LLC to resell?";
  const description =
    "What a single-member LLC changes for an eBay, Poshmark or Whatnot seller's taxes (almost nothing federal), what it costs, and what it does not do.";
  const ex = LLC_EXAMPLE;
  const usd = (c) =>
    `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const share = ((ex.caAnnualTaxCents / ex.profitCents) * 100).toFixed(0);
  const faqs = [
    {
      q: "Do I need an LLC to sell on eBay, Poshmark or Whatnot?",
      a: "No federal tax rule asks for one. Selling stock as a sole proprietor, in your own name, is a business, and its profit goes on Schedule C either way. Whether an LLC is worth it is a question about liability, cost and your state's rules, not about being allowed to resell.",
    },
    {
      q: "Does an LLC lower my taxes?",
      a: `Not by itself. The IRS: “${LLC_DISREGARDED_QUOTE}” And: “${LLC_SE_QUOTE}” Same Schedule C, same self-employment tax. An election to be taxed as an S corporation is a separate step with its own costs and payroll rules.`,
    },
    {
      q: "Which number goes on the marketplace's W-9 if I have an LLC?",
      a: `For a single-member LLC that has made no election, the IRS says “${LLC_W9_QUOTE}” So the 1099-K comes to the same taxpayer number either way.`,
    },
    {
      q: "Do I need an EIN?",
      a: `Not for a single-member LLC with no employees and no excise tax: “${LLC_NO_EIN_QUOTE}” A bank may still ask for one to open the LLC's account, and the IRS allows getting one for that.`,
    },
    {
      q: "My spouse and I resell together. Is a joint LLC still on Schedule C?",
      a: `Usually not. “${LLC_PARTNERSHIP_QUOTE}” and “${LLC_SPOUSES_QUOTE}” A partnership files Form 1065 and gives each member a Schedule K-1. Community property states have their own rule (Rev. Proc. 2002-69), on the same IRS page.`,
    },
    {
      q: "Can Seller Books keep the books for an LLC?",
      a: `For a single-member LLC taxed the default way, yes: its return is Schedule C, which is what ${SITE_NAME}'s worksheet fills. For an LLC taxed as a partnership or an S corporation, the categorised books and cost of goods still apply, but the return is Form 1065 or 1120-S, which ${SITE_NAME} does not prepare.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">Sales pick up, a 1099-K arrives, and every reseller forum says to &ldquo;get an LLC&rdquo;. For federal tax, a one-owner LLC changes almost nothing: the profit is on Schedule C and pays self-employment tax exactly as it did before. What an LLC changes is legal and state-level, and it costs money every year in some states. Here is what the IRS says it does and does not do.</p>
  <h2>What the IRS does with a one-owner LLC</h2>
  <p>An LLC is a state creation, and the IRS taxes it by its number of owners and the elections it makes (<a href="${IRS_LLC_URL}">IRS, limited liability company</a>). With one owner and no election: &ldquo;${esc(LLC_DISREGARDED_QUOTE)}&rdquo;</p>
  <p>&ldquo;Disregarded&rdquo; means the LLC's sales, fees and cost of goods go on your own Form 1040, on <a href="${href("/schedule-c-worksheet")}">Schedule C</a>, line for line as before. Self-employment tax too: &ldquo;${esc(LLC_SE_QUOTE)}&rdquo; (<a href="${IRS_SMLLC_URL}">IRS, single member LLCs</a>).</p>
  <div class="table-scroll"><table>
    <thead><tr><th scope="col"></th><th scope="col">In your own name</th><th scope="col">One-owner LLC, no election</th></tr></thead>
    <tbody>
      <tr><th scope="row">Federal return</th><td>Schedule C on Form 1040</td><td>Schedule C on Form 1040</td></tr>
      <tr><th scope="row">Self-employment tax</th><td>Schedule SE</td><td>Schedule SE, the same way</td></tr>
      <tr><th scope="row">On the marketplace's W-9</th><td>Your SSN or EIN</td><td>Your SSN or EIN, &ldquo;${esc(LLC_W9_QUOTE)}&rdquo;</td></tr>
      <tr><th scope="row">EIN needed?</th><td>No</td><td>No, with no employees and no excise tax</td></tr>
      <tr><th scope="row">State filing and fees</th><td>Usually none to exist</td><td>Formation and often a yearly report or tax: by state</td></tr>
    </tbody>
  </table></div>
  <h2>One profit, worked</h2>
  <p>An invented reseller makes ${usd(ex.profitCents)} of profit in 2026 with no W-2 job. In their own name, <a href="${href("/self-employment-tax")}">self-employment tax</a> on it is ${usd(ex.seTaxCents)}. As a one-owner LLC with no election it is ${usd(ex.seTaxCents)} again, and income tax is the same too, because the return is the same.</p>
  <p>What can change is the state bill. California, for one: &ldquo;${esc(FTB_ANNUAL_QUOTE)}&rdquo; and &ldquo;${esc(FTB_UNTIL_CANCEL_QUOTE)}&rdquo; (<a href="${FTB_LLC_URL}">Franchise Tax Board</a>). For this seller in California that is ${usd(ex.caAnnualTaxCents)} a year, ${share}% of the profit, before the formation fee, for no change on the federal return. Other states charge less, some more, and the IRS's own advice is &ldquo;${esc(LLC_STATE_QUOTE)}&rdquo;</p>
  <h2>What an LLC is for</h2>
  <p>Mostly, separating the business's debts and claims from your own: the reason people form one is liability, not tax. How far that protection goes, and whether it is worth the cost for a reseller who ships secondhand clothes from a spare room, depends on state law and on how you run it (a business bank account, not mixing money, signing as the LLC). That is a question for a lawyer in your state; this page does not answer it.</p>
  <h2>The S corporation question</h2>
  <p>&ldquo;LLC to save tax&rdquo; usually means an LLC that elects to be taxed as an S corporation (Form 2553). Then the business files its own return, Form 1120-S, runs payroll for you, and: &ldquo;${esc(S_CORP_PAY_QUOTE)}&rdquo; (<a href="${IRS_S_CORP_PAY_URL}">IRS, S corporation compensation</a>). Self-employment tax is saved only on what is paid out above that reasonable wage, and payroll, a second return and the state's fees all cost money first. Whether it pays at your profit is a calculation to make with a tax professional, with your own numbers; this page does not make it.</p>
  <h2>Two owners is a different return</h2>
  <p>&ldquo;${esc(LLC_PARTNERSHIP_QUOTE)}&rdquo; A partnership files Form 1065 and each owner gets a Schedule K-1 (<a href="${IRS_LLC_CORP_URL}">IRS, LLC filing as a corporation or partnership</a>). That includes spouses: &ldquo;${esc(LLC_SPOUSES_QUOTE)}&rdquo; Community property states are the exception, on the <a href="${IRS_SMLLC_URL}">same IRS page</a>.</p>
  <h2>What matters more than the LLC</h2>
  <p>With or without one, the tax is figured from the books: sales after refunds, every marketplace fee, <a href="${href("/cost-of-goods-sold")}">cost of goods</a> as items sell, <a href="${href("/mileage-deduction")}">the miles</a>, and a <a href="${href("/1099-k")}">1099-K</a> reconciled rather than copied. A seller who forms an LLC and keeps mixing personal and business money has the cost without the separation.</p>
  <h2>In ${esc(SITE_NAME)}</h2>
  <p>${esc(SITE_NAME)} keeps the books for a reseller filing Schedule C, in their own name or as a one-owner LLC: payout reports from each marketplace imported and split into fees, shipping and refunds, cost of goods tracked by item and lot, a mileage log, quarterly estimates and a Schedule C-ready year-end file. It needs no bank feed, so a new LLC bank account changes nothing in the app. It does not prepare Form 1065 or 1120-S.</p>
  <p class="muted">IRS and Franchise Tax Board wording read ${esc(LLC_CHECKED_ON)} from the pages linked above. The reseller and the profit are invented; the self-employment tax is the app's own 2026 Schedule SE figure.</p>
  <h2>Questions</h2>
${faqs.map((f) => `  <h3>${esc(f.q)}</h3>\n  <p>${esc(f.a)}</p>`).join("\n")}
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "llc" })}</div>`;
  const text = `# ${title}

For federal tax, a one-owner LLC changes almost nothing: the profit is on Schedule C and pays self-employment tax as before. What it changes is legal and state-level, and in some states it costs money every year.

## What the IRS does with a one-owner LLC

IRS (${IRS_SMLLC_URL}): "${LLC_DISREGARDED_QUOTE}" "${LLC_SE_QUOTE}" On a W-9: "${LLC_W9_QUOTE}" "${LLC_NO_EIN_QUOTE}"

## One profit, worked (invented)

${usd(ex.profitCents)} of 2026 profit, no W-2 job: self-employment tax ${usd(ex.seTaxCents)} in your own name and ${usd(ex.seTaxCents)} as a one-owner LLC. California (${FTB_LLC_URL}): "${FTB_ANNUAL_QUOTE}" "${FTB_UNTIL_CANCEL_QUOTE}" That is ${share}% of this profit. IRS: "${LLC_STATE_QUOTE}"

## What an LLC is for

Separating the business's debts and claims from your own, under state law. Ask a lawyer in your state.

## The S corporation question

An LLC taxed as an S corporation files Form 1120-S and runs payroll. IRS (${IRS_S_CORP_PAY_URL}): "${S_CORP_PAY_QUOTE}" Whether it pays is a calculation for a tax professional with your numbers.

## Two owners

"${LLC_PARTNERSHIP_QUOTE}" "${LLC_SPOUSES_QUOTE}" (${IRS_LLC_CORP_URL})

## In ${SITE_NAME}

Books for a reseller filing Schedule C, in their own name or as a one-owner LLC; it does not prepare Form 1065 or 1120-S. Wording read ${LLC_CHECKED_ON}.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Reseller LLC", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

// /reseller-tax-software: the searches resellers make when they sit down to file ("how to enter ebay sales in
// turbotax", "turbotax for resellers", "freetaxusa schedule c inventory", "h&r block cost of goods sold"). Every
// program fills the same Schedule C, so the page works from the form's lines, not from any program's screens
// (none of which this session could open): what to have ready, the order the form asks for it, and four entries
// that go wrong, each priced on one invented 2026. TAX_SOFTWARE_EXAMPLE goes through the app's own buildScheduleC
// in test/reseller-tax-software.test.mjs, so the "type this" column is the worksheet's, line for line.
export const TAX_SOFTWARE_YEAR = 2026;
export const TAX_SOFTWARE_EXAMPLE = {
  /** Line 41 of the 2025 return, which is 2026's line 35: the two items still on hand on 2025-12-31. */
  filedOpeningCents: 18500,
  items: [
    { title: "Denim jacket", bought: "2025-11-02", costCents: 11000, sold: "2026-02-10" },
    { title: "Record player", bought: "2025-12-15", costCents: 7500, sold: null },
    { title: "Wool coat", bought: "2026-03-05", costCents: 14000, sold: "2026-03-20" },
    { title: "Leather bag", bought: "2026-07-11", costCents: 9000, sold: "2026-08-02" },
    { title: "Camera lens", bought: "2026-08-15", costCents: 25000, sold: "2026-09-30" },
    { title: "Brass lamp", bought: "2026-10-04", costCents: 6000, sold: null },
  ],
  /** One order per sold item, from the platform's own report (invented amounts, no platform's rate). */
  orders: [
    {
      item: "Denim jacket",
      itemCents: 26000,
      shipCents: 1200,
      feeCents: 3660,
      adCents: 0,
      labelCents: 1000,
    },
    {
      item: "Wool coat",
      itemCents: 32000,
      shipCents: 1500,
      feeCents: 4500,
      adCents: 1300,
      labelCents: 1200,
    },
    {
      item: "Leather bag",
      itemCents: 21000,
      shipCents: 0,
      feeCents: 4200,
      adCents: 0,
      labelCents: 0,
    },
    {
      item: "Camera lens",
      itemCents: 56000,
      shipCents: 1500,
      feeCents: 7600,
      adCents: 0,
      labelCents: 1400,
    },
  ],
  /** A partial refund on the lens (a scratch the listing missed); the buyer kept it. */
  refund: { date: "2026-10-05", cents: 5000 },
  subscription: { date: "2026-06-01", cents: 6000 },
  supplies: { date: "2026-04-10", cents: 4500 },
  trips: [
    { date: "2026-03-04", miles: 60 },
    { date: "2026-08-14", miles: 80 },
  ],
};

const tsItem = (title, ex = TAX_SOFTWARE_EXAMPLE) => ex.items.find((i) => i.title === title);

/** The example in buildScheduleC's input shape. */
export function taxSoftwareInput(ex = TAX_SOFTWARE_EXAMPLE) {
  const sales = ex.orders.map((o) => {
    const it = tsItem(o.item, ex);
    const fees = [{ kind: "marketplace_fee", amountCents: o.feeCents }];
    if (o.adCents) fees.push({ kind: "advertising", amountCents: o.adCents });
    return {
      kind: "order",
      date: it.sold,
      itemCents: o.itemCents,
      shippingChargedCents: o.shipCents,
      refundCents: 0,
      shippingLabelCents: o.labelCents,
      fees,
      cogsCents: it.costCents,
    };
  });
  sales.push({
    kind: "refund",
    date: ex.refund.date,
    itemCents: 0,
    shippingChargedCents: 0,
    refundCents: ex.refund.cents,
    shippingLabelCents: 0,
    fees: [],
    cogsCents: 0,
  });
  return {
    year: TAX_SOFTWARE_YEAR,
    sales,
    charges: [
      { date: ex.subscription.date, kind: "subscription", amountCents: ex.subscription.cents },
    ],
    expenses: [{ date: ex.supplies.date, category: "supplies", amountCents: ex.supplies.cents }],
    items: ex.items.map((i) => ({
      title: i.title,
      acquiredDate: i.bought,
      costCents: i.costCents,
      status: i.sold ? "sold" : "in_stock",
      disposedDate: i.sold,
    })),
    unallocatedLots: [],
    businessMiles: ex.trips.reduce((s, t) => s + t.miles, 0),
    mileageRateCents: null,
    mileage: ex.trips,
    filedOpeningCents: ex.filedOpeningCents,
  };
}

/** The worksheet's lines for the example, worked by hand (the test checks the app gives the same). */
export function taxSoftwareLines(ex = TAX_SOFTWARE_EXAMPLE) {
  const y = String(TAX_SOFTWARE_YEAR);
  const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
  const line1 = sum(ex.orders, (o) => o.itemCents + o.shipCents);
  const line2 = ex.refund.cents;
  const line3 = line1 - line2;
  const line35 = ex.filedOpeningCents;
  const line36 = sum(
    ex.items.filter((i) => i.bought.startsWith(y)),
    (i) => i.costCents,
  );
  const line41 = sum(
    ex.items.filter((i) => !i.sold),
    (i) => i.costCents,
  );
  const line42 = line35 + line36 - line41;
  const line5 = line3 - line42;
  const line8 = sum(ex.orders, (o) => o.adCents);
  const [h1, h2] = MILEAGE_RATES.filter((r) => r.from.startsWith(y));
  const milesFirst = sum(
    ex.trips.filter((t) => t.date <= h1.to),
    (t) => t.miles,
  );
  const milesSecond = sum(
    ex.trips.filter((t) => t.date >= h2.from),
    (t) => t.miles,
  );
  const line9 = Math.round(milesFirst * h1.cents) + Math.round(milesSecond * h2.cents);
  const line10 = sum(ex.orders, (o) => o.feeCents);
  const line22 = ex.supplies.cents;
  const postage = sum(ex.orders, (o) => o.labelCents);
  const software = ex.subscription.cents;
  const line27a = postage + software;
  const line28 = line8 + line9 + line10 + line22 + line27a;
  const line29 = line5 - line28;
  return {
    line1,
    line2,
    line3,
    line4: line42,
    line5,
    line7: line5,
    line8,
    line9,
    line10,
    line22,
    line27a,
    postage,
    software,
    line28,
    line29,
    line31: line29,
    line35,
    line36,
    line40: line35 + line36,
    line41,
    line42,
    miles: milesFirst + milesSecond,
    milesFirst,
    milesSecond,
    rateFirst: h1.cents,
    rateSecond: h2.cents,
  };
}

/** What each of the four mistakes does to line 31 in the example (positive = profit overstated). */
export function taxSoftwareMistakes(ex = TAX_SOFTWARE_EXAMPLE) {
  const L = taxSoftwareLines(ex);
  const payouts = L.line3 - L.line10 - L.line8 - L.postage;
  // 1. Payouts typed as line 1 (no line 2), with the fees, ads and labels still deducted.
  const fromPayouts = payouts - L.line42 - L.line28;
  // 2. Line 35 left at zero: last year's closing stock never reaches cost of goods sold.
  const noOpening = L.line3 - (L.line36 - L.line41) - L.line28;
  // 3. The year's stock purchases deducted as supplies, with no Part III.
  const purchasesAsSupplies = L.line3 - (L.line28 + L.line36);
  // 4. Every mile at one rate.
  const atFirst = Math.round(L.miles * L.rateFirst);
  const atSecond = Math.round(L.miles * L.rateSecond);
  return {
    payouts,
    fromPayouts: { line31: fromPayouts, off: fromPayouts - L.line31 },
    noOpening: { line31: noOpening, off: noOpening - L.line31 },
    purchasesAsSupplies: { line31: purchasesAsSupplies, off: purchasesAsSupplies - L.line31 },
    oneRate: { atFirst, atSecond, offFirst: L.line9 - atFirst, offSecond: L.line9 - atSecond },
  };
}

function resellerTaxSoftware() {
  const path = "/reseller-tax-software";
  const title = "Filing reseller taxes in TurboTax or other tax software";
  const description =
    "Entering resale sales in TurboTax, H&R Block or FreeTaxUSA: what to have ready, Schedule C line by line, and four entries that go wrong.";
  const ex = TAX_SOFTWARE_EXAMPLE;
  const L = taxSoftwareLines(ex);
  const M = taxSoftwareMistakes(ex);
  const off = (c) => `${c > 0 ? "+" : c < 0 ? "−" : ""}${dollars(Math.abs(c))}`;
  const typeRows = [
    [
      "Part I",
      "1",
      "Gross receipts or sales",
      L.line1,
      "Item sales plus the shipping buyers paid, from each platform's own report, before fees.",
    ],
    ["Part I", "2", "Returns and allowances", L.line2, "Refunds you gave, full or partial."],
    [
      "Part III",
      "35",
      "Inventory at beginning of year",
      L.line35,
      "Line 41 of last year's return, exactly.",
    ],
    ["Part III", "36", "Purchases", L.line36, "Stock bought this year, at cost."],
    [
      "Part III",
      "41",
      "Inventory at end of year",
      L.line41,
      "The cost of what was still on hand on December 31.",
    ],
    [
      "Part III",
      "42",
      "Cost of goods sold",
      L.line42,
      "35 + 36 − 41; the program carries it to line 4.",
    ],
    ["Part II", "8", "Advertising", L.line8, "Promoted and boosted listing fees."],
    [
      "Part II",
      "9",
      "Car and truck expenses",
      L.line9,
      `${L.miles} business miles, each priced at the IRS rate on its date.`,
    ],
    ["Part II", "10", "Commissions and fees", L.line10, "Marketplace selling fees."],
    ["Part II", "22", "Supplies", L.line22, "Mailers, tape, poly bags."],
    [
      "Part V / 27a",
      "27a",
      "Other expenses",
      L.line27a,
      `Listed by name in Part V: postage and labels ${dollars(L.postage)}, platform subscription ${dollars(L.software)}.`,
    ],
    [
      "Part II",
      "31",
      "Net profit",
      L.line31,
      "What the program should show; if it differs, find the line that does.",
    ],
  ];
  const typeTable = typeRows
    .map(
      ([part, line, label, cents, note]) =>
        `        <tr><td>${esc(part)}</td><th scope="row">${esc(line)}</th><td>${esc(label)}</td><td>${dollars(cents)}</td><td>${esc(note)}</td></tr>`,
    )
    .join("\n");
  const itemRows = ex.items
    .map(
      (i) =>
        `        <tr><th scope="row">${esc(i.title)}</th><td>${esc(rateDate(i.bought))}, ${esc(i.bought.slice(0, 4))}</td><td>${dollars(i.costCents)}</td><td>${i.sold ? `${esc(rateDate(i.sold))}, ${esc(i.sold.slice(0, 4))}` : "on hand Dec 31"}</td></tr>`,
    )
    .join("\n");
  const mistakeRows = [
    [
      "Payouts typed as gross receipts, fees still deducted",
      M.fromPayouts.line31,
      M.fromPayouts.off,
    ],
    ["Line 35 left at zero", M.noOpening.line31, M.noOpening.off],
    [
      "Stock purchases deducted as supplies, no Part III",
      M.purchasesAsSupplies.line31,
      M.purchasesAsSupplies.off,
    ],
  ]
    .map(
      ([what, c, d]) =>
        `        <tr><th scope="row">${esc(what)}</th><td>${dollars(c)}</td><td>${off(d)}</td></tr>`,
    )
    .join("\n");
  const ready = [
    `Your Schedule C worksheet for the year (or your own totals by line).`,
    "Last year's return, for line 41: it becomes this year's line 35.",
    "The cost of what was on hand on December 31, from a count or your item records.",
    "Each Form 1099-K you received, to check against your sales, not to add to them.",
    "Your mileage log, split at July 1 for 2026, and the car's details for Part IV: the date it went into business use, and its business, commuting and other miles.",
    "Equipment bought during the year, with prices, and the square feet of any space at home used for stock.",
    "The quarterly estimated payments you made, which go on Form 1040, not Schedule C.",
  ];
  const faqs = [
    {
      q: "How do I enter eBay or Poshmark sales in TurboTax?",
      a: `As a business on Schedule C, not as a hobby or as personal sales. Gross receipts (line 1) are the year's item sales plus the shipping buyers paid, from each platform's own report, before fees; refunds go on line 2; fees, ads and labels go on their own expense lines; and what the items cost goes through Part III, cost of goods sold. Any program that prepares Schedule C asks for the same lines, because it is filling in the same form.`,
    },
    {
      q: "Do I enter my 1099-K and my sales?",
      a: `The sales a Form 1099-K reports are already inside your line 1: the form is a record of payments you received, not income on top of your sales. Enter gross receipts once, from your own books, and if your program asks about the form, attach it to this business rather than adding it as separate income. Your line 1 can differ from the form; why, and how to reconcile them, is on the 1099-K page.`,
    },
    {
      q: "Where does cost of goods sold go in tax software?",
      a: `Part III of Schedule C: inventory at the start of the year (line 35), purchases (36), inventory at the end of the year (41), and cost of goods sold (42), which the form carries to line 4. Line 35 must be last year's line 41. A program that starts a new year with no figure carried in leaves line 35 blank unless you type it, and in the example on this page that overstates profit by ${dollars(M.noOpening.off)}.`,
    },
    {
      q: "Which inventory method do I pick?",
      a: `The form asks how closing inventory is valued (line 33). The Schedule C instructions say: "${VALUATION_QUOTE}" A reseller who records each item at what it cost, as ${SITE_NAME} does, is valuing at cost. If you change methods from one year to the next, ask a preparer first.`,
    },
    {
      q: "Does the 2026 mileage rate change matter?",
      a: `Yes, if you drove for the business on both sides of July 1. The IRS rate was ${L.rateFirst} cents a mile to June 30, 2026 and ${L.rateSecond} cents from July 1. If your program asks for one figure of business miles, check how it prices a year with two rates; in the example, one rate for all ${L.miles} miles is off by ${dollars(Math.abs(M.oneRate.offFirst))} or ${dollars(Math.abs(M.oneRate.offSecond))}. The worksheet gives line 9 in dollars, priced by date, with the miles under each rate.`,
    },
  ];
  const body = `<section class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lead">TurboTax, H&amp;R Block, FreeTaxUSA and the others all fill in the same Schedule C (Form 1040). So the work is not learning a program: it is having each line's figure ready and knowing the four places a reseller's numbers go wrong. This page shows both on one invented year, with the figures the ${esc(SITE_NAME)} worksheet gives for it.</p>
  <h2>Have these ready before you open the program</h2>
  ${list(ready)}
  <h2>One invented 2026</h2>
  <div class="worked">
    <p class="muted">An invented reseller with six items: two left over from 2025 and four bought in 2026. Every price, fee and mile here is invented, not any platform's rate.</p>
    <div class="table-scroll"><table>
      <caption>The items</caption>
      <thead><tr><th scope="col">Item</th><th scope="col">Bought</th><th scope="col">Cost</th><th scope="col">Sold</th></tr></thead>
      <tbody>
${itemRows}
      </tbody>
    </table></div>
    <p>The four sales came to ${dollars(L.line1)} with the shipping buyers paid, one partial refund of ${dollars(L.line2)}, ${dollars(L.line10)} of selling fees, ${dollars(L.line8)} of promoted listings and ${dollars(L.postage)} of labels. Add a ${dollars(L.software)} store subscription, ${dollars(L.line22)} of mailers and ${L.miles} business miles (${L.milesFirst} in March, ${L.milesSecond} in August). The 2025 return showed ${dollars(L.line35)} of closing inventory.</p>
  </div>
  <h2>What to type, line by line</h2>
  <p>The form's order: income first (Part I), then cost of goods sold (Part III, which feeds line 4), then expenses (Part II), with other expenses itemised in Part V. Your program may ask in a different order or in plain-language questions, but each answer lands on one of these lines.</p>
  <div class="table-scroll"><table>
    <caption>Schedule C ${TAX_SOFTWARE_YEAR}, the example's figures</caption>
    <thead><tr><th scope="col">Part</th><th scope="col">Line</th><th scope="col">What the form calls it</th><th scope="col">Type</th><th scope="col">Where it comes from</th></tr></thead>
    <tbody>
${typeTable}
    </tbody>
  </table></div>
  <p>Gross profit (line 5) is ${dollars(L.line5)}, total expenses (line 28) ${dollars(L.line28)}. With no home office (line 30) the net profit is ${dollars(L.line31)}, which also goes to Schedule SE for <a href="${href("/self-employment-tax")}">self-employment tax</a>. These are the worksheet's own figures: the page's test runs this year through the app.</p>
  <h2>Four entries that go wrong</h2>
  <h3>1. Payouts typed as sales</h3>
  <p>The deposits in your bank are sales less fees, ads, labels and refunds: ${dollars(M.payouts)} here, against ${dollars(L.line1)} of gross receipts. Type the deposits on line 1 and the fees on their own lines as well, and the fees come off twice. Line 1 is the gross figure from each platform's report; the fees are deducted once, on lines 8, 10 and 27a. (A <a href="${href("/1099-k")}">Form 1099-K</a> reports the gross too, which is one more reason the deposits are the wrong number.)</p>
  <h3>2. Line 35 left at zero</h3>
  <p>Opening inventory is what was on hand when the year began, and it has to equal the closing inventory on last year's return. Left blank, the ${dollars(L.line35)} of stock carried in from 2025 never becomes cost of goods sold: the jacket's cost disappears when it sells, and so would the record player's if it sold next year.</p>
  <h3>3. Stock purchases deducted as supplies</h3>
  <p>Typing the year's ${dollars(L.line36)} of stock purchases as an expense skips Part III: it deducts what you bought, not what you sold. Here that drops the ${dollars(L.line35)} carried in and keeps the ${dollars(L.line41)} still on the shelf, so profit is off by the difference. In a year you buy heavily for the next one, it goes the other way. Inventory rules for small sellers, with the IRS wording: <a href="${href("/cost-of-goods-sold")}">cost of goods sold for resellers</a>.</p>
  <div class="table-scroll"><table>
    <caption>Line 31 in the example, done right and done wrong</caption>
    <thead><tr><th scope="col">Entry</th><th scope="col">Net profit</th><th scope="col">Against ${dollars(L.line31)}</th></tr></thead>
    <tbody>
        <tr><th scope="row">The worksheet's lines</th><td>${dollars(L.line31)}</td><td>${dollars(0)}</td></tr>
${mistakeRows}
    </tbody>
  </table></div>
  <h3>4. Every mile at one rate</h3>
  <p>The IRS changed the standard mileage rate on July 1, 2026, from ${L.rateFirst} to ${L.rateSecond} cents a mile. The example's ${L.milesFirst} March miles and ${L.milesSecond} August miles come to ${dollars(L.line9)} at their own rates; all ${L.miles} at the January rate would be ${dollars(M.oneRate.atFirst)}, and at the July rate ${dollars(M.oneRate.atSecond)}. A small sum here, more on a year of sourcing runs. Claiming line 9 also brings Part IV's questions about the car: <a href="${href("/mileage-deduction")}">the mileage deduction for resellers</a>.</p>
  <h2>In ${esc(SITE_NAME)}</h2>
  <p>Import each platform's own report, link the sales to your items, and log the miles; the Tax page then gives the Schedule C worksheet, as a PDF and a CSV, with the same lines as the table above, line 35 checked against the figure you type from last year's return, and line 9 priced by date. Keep it open beside your tax program and type each line across, or download the year-end ZIP for a preparer. Which line each kind of cost goes on: <a href="${href("/reseller-tax-deductions")}">reseller tax deductions by Schedule C line</a> and <a href="${href("/schedule-c-worksheet")}">the Schedule C worksheet</a>.</p>
  <h2>Questions</h2>
${faqs.map((q) => `  <h3>${esc(q.q)}</h3>\n  <p>${esc(q.a)}</p>`).join("\n")}
  <p class="muted">TurboTax, H&amp;R Block and FreeTaxUSA are their owners' trademarks; none of them endorses ${esc(SITE_NAME)}, and this page describes no program's screens, plans or prices. ${esc(SITE_NAME)} does not prepare or file returns.</p>
  ${notTaxAdvice}
</section>
<div class="wrap">${callToAction(path, { idPrefix: "taxsoftware" })}</div>`;
  const text = `# ${title}

Every tax program fills the same Schedule C (Form 1040). Have each line's figure ready, and watch four entries that go wrong. This page describes no program's screens.

## Have ready

${ready.map((r) => `- ${r}`).join("\n")}

## One invented ${TAX_SOFTWARE_YEAR}, line by line

| Part | Line | Form's name | Type | From |
| --- | --- | --- | --- | --- |
${typeRows.map(([p, l, n, c, w]) => `| ${p} | ${l} | ${n} | ${dollars(c)} | ${w} |`).join("\n")}

Gross profit ${dollars(L.line5)}, total expenses ${dollars(L.line28)}, net profit ${dollars(L.line31)}. Six items: ${ex.items.map((i) => `${i.title} bought ${i.bought} for ${dollars(i.costCents)}${i.sold ? `, sold ${i.sold}` : ", on hand Dec 31"}`).join("; ")}.

## Four entries that go wrong

1. Payouts (${dollars(M.payouts)}) typed as line 1 with fees still deducted: net profit ${dollars(M.fromPayouts.line31)} (${off(M.fromPayouts.off)}).
2. Line 35 left at zero: net profit ${dollars(M.noOpening.line31)} (${off(M.noOpening.off)}).
3. Stock purchases deducted as supplies, no Part III: net profit ${dollars(M.purchasesAsSupplies.line31)} (${off(M.purchasesAsSupplies.off)}).
4. Every mile at one rate: ${dollars(M.oneRate.atFirst)} or ${dollars(M.oneRate.atSecond)} against ${dollars(L.line9)} by date (${L.rateFirst} cents to June 30, 2026, ${L.rateSecond} cents from July 1).

## In ${SITE_NAME}

The Tax page gives the Schedule C worksheet (PDF and CSV) with these lines, line 35 checked against last year's return, line 9 priced by date, and a year-end ZIP for a preparer. ${SITE_NAME} does not prepare or file returns.

## Questions

${faqs.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n")}

TurboTax, H&R Block and FreeTaxUSA are their owners' trademarks; none endorses ${SITE_NAME}.

${NOT_TAX_ADVICE}`;
  return {
    path,
    title,
    description,
    body,
    jsonLd: [
      webPage(path, title, description),
      breadcrumbs([{ name: "Tax software", path }]),
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
    text,
  };
}

export function allPages() {
  return [
    home(),
    platformsIndex(),
    ...PLATFORMS.map(platformPage),
    scheduleC(),
    form1099k(),
    personalItems(),
    facebookMarketplace(),
    poshmarkTaxes(),
    ebayTaxes(),
    whatnotTaxes(),
    mercariTaxes(),
    stockxTaxes(),
    reverbTaxes(),
    discogsTaxes(),
    grailedTaxes(),
    offerupTaxes(),
    vintedTaxes(),
    amazonTaxes(),
    walmartTaxes(),
    tiktokShopTaxes(),
    paypalTaxes(),
    venmoTaxes(),
    cashAppTaxes(),
    zelleTaxes(),
    squareTaxes(),
    antiqueMallBoothTaxes(),
    shopifyTaxes(),
    etsyTaxes(),
    depopTaxes(),
    costOfGoodsSold(),
    storageUnitTaxes(),
    tradingCardTaxes(),
    unsoldInventory(),
    resellerNoReceipts(),
    ticketResaleTaxes(),
    thriftFlippingTaxes(),
    estateSaleFlippingTaxes(),
    bookFlippingTaxes(),
    furnitureFlippingTaxes(),
    retailArbitrageTaxes(),
    sneakerResellingTaxes(),
    crosslistingTaxes(),
    resellerReturns(),
    shippingCosts(),
    resellerFeesCompared(),
    yearEndInventoryCount(),
    inventorySpreadsheet(),
    sellThrough(),
    depositCheck(),
    mileageDeduction(),
    homeOfficeAndEquipment(),
    taxDeductions(),
    salesTax(),
    estimatedTax(),
    resellerTaxCalendar(),
    selfEmploymentTaxPage(),
    qbiDeductionPage(),
    resellerLlc(),
    compare(),
    sellerLedgerAlternative(),
    quickbooksForResellers(),
    resellerTaxSoftware(),
    a2xAlternative(),
    linkMyBooksAlternative(),
    myResellerGenieAlternative(),
    pricing(),
    faq(),
    earlyAccess(),
    privacy(),
    legalPage("terms"),
    legalPage("refunds"),
    legalPage("acceptable-use"),
    thanks(),
    notFound(),
  ];
}
