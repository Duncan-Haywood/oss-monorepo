// HTML shell shared by the prerendered pages (build.mjs) and the few pages the Worker renders
// (early-access confirm / unsubscribe / form errors). No JavaScript anywhere: the CSP is script-src 'none'.
import {
  BASE_PATH,
  CONTACT_EMAIL,
  EARLY_ACCESS_CONSENT_TEXT,
  EARLY_ACCESS_CONSENT_VERSION,
  FREE_PLAN,
  NO_WARRANTY,
  NOT_TAX_ADVICE,
  PLATFORMS,
  SITE_NAME,
  SITE_URL,
  statusSentence,
  VOLUME_BANDS,
} from "./content.mjs";
import { appTermsUrl, launch, signinUrl, signupUrl } from "./launch.mjs";

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escapes text for HTML element content and attribute values. */
export const esc = (value) => String(value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);

/** Site path ("/pricing") → served path ("/seller-books/pricing"). "/" → "/seller-books/". */
export const href = (path) => `${BASE_PATH}${path === "/" ? "/" : path}`;

/** Site path → absolute canonical URL. */
export const canonicalUrl = (path) => `${SITE_URL}${path === "/" ? "/" : path}`;

/** "Pricing" → "Pricing · Seller Books"; titles that already name the site are left alone. */
export const pageTitle = (title) => (title.includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`);

export const API = {
  subscribe: `${BASE_PATH}/api/early-access/subscribe`,
  confirm: `${BASE_PATH}/api/early-access/confirm`,
  unsubscribe: `${BASE_PATH}/api/early-access/unsubscribe`,
};

export const HEADER_NAV = [
  { path: "/platforms", label: "Platforms" },
  { path: "/schedule-c-worksheet", label: "Schedule C" },
  { path: "/pricing", label: "Pricing" },
  { path: "/faq", label: "FAQ" },
];

/** Header cells that turn a table into a stacked one on a phone. Three-column tables stay tables: the
 * sales-tax table's question headers, repeated on every one of its 31 rows, made it 6,400 px tall. */
export const STACK_MIN_COLUMNS = 4;

/**
 * Every <table> with a <thead> of STACK_MIN_COLUMNS or more columns gets class="table-stack" and a
 * data-label (its column's header text, already escaped) on each body cell, so site.css can lay each
 * row out as a card on a phone: the first cell as its title, then "label ... figure" lines. Done once
 * here for every page rather than by hand in each guide (the app's .table-stack, made automatic).
 * Tables without a header row (the label/figure "worked" tables) are left alone: they fit already.
 * Header text is used as-is (already escaped); a header holding markup leaves its table unstacked.
 */
export function stackTables(html) {
  return html.replace(/<table>([\s\S]*?)<\/table>/g, (whole, inner) => {
    const head = inner.match(/<thead>([\s\S]*?)<\/thead>/);
    if (!head) return whole;
    const labels = [...head[1].matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((m) =>
      m[1].replace(/\s+/g, " ").trim(),
    );
    // A header with markup in it leaves the table as it is rather than being stripped into a label.
    if (labels.length < STACK_MIN_COLUMNS || labels.some((l) => l.includes("<"))) return whole;
    const body = inner.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/g, (row, offset) => {
      if (offset >= head.index && offset < head.index + head[0].length) return row;
      let i = 0;
      return row.replace(/<(td|th)\b([^>]*)>/g, (cell, tag, attrs) => {
        const label = labels[i++];
        return i === 1 || !label || /data-label=/.test(attrs)
          ? cell
          : `<${tag}${attrs} data-label="${label}">`;
      });
    });
    return `<table class="table-stack">${body}</table>`;
  });
}

/** JSON-LD inside <script type="application/ld+json">: escape "<" so the data can't close the tag. */
const jsonLdTag = (data) =>
  `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;

/**
 * Full HTML document.
 * page: { path, title, description, body, jsonLd?: object[], noindex?: boolean }
 */
export function layout(page) {
  const open = launch().open;
  const title = pageTitle(page.title);
  const url = canonicalUrl(page.path);
  const nav = HEADER_NAV.map(
    (n) =>
      `<a href="${href(n.path)}"${page.path.startsWith(n.path) ? ' aria-current="page"' : ""}>${esc(n.label)}</a>`,
  ).join("");
  const ld = (page.jsonLd ?? []).map(jsonLdTag).join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(page.description)}">
${page.noindex ? '<meta name="robots" content="noindex, nofollow">' : `<link rel="canonical" href="${esc(url)}">`}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE_NAME)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(`${SITE_URL}/assets/og.png`)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(page.description)}">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${BASE_PATH}/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${BASE_PATH}/assets/site.css">
<link rel="alternate" type="text/plain" href="${BASE_PATH}/llms.txt" title="llms.txt">
${ld}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap header-row">
    <a class="brand" href="${href("/")}">${esc(SITE_NAME)}<span class="badge">${open ? "Free plan" : "Early access"}</span></a>
    <nav aria-label="Main">${nav}${
      open
        ? `<a href="${esc(signinUrl())}">Sign in</a><a class="button small" href="${esc(signupUrl("/header"))}">Start free</a>`
        : `<a class="button small" href="${href("/early-access")}">Join early access</a>`
    }</nav>
  </div>
</header>
<main id="main">
${stackTables(page.body)}
</main>
<footer class="site-footer">
  <div class="wrap footer-grid">
    <div>
      <p><strong>${esc(SITE_NAME)}</strong> ${esc(statusSentence().replace(/^It is /, "is "))} “${esc(SITE_NAME)}” is a working name.</p>
      <p class="muted">${esc(NOT_TAX_ADVICE)}</p>
      <p class="muted">${esc(NO_WARRANTY)}${appTermsUrl() ? ` Use of the app is governed by its <a href="${esc(appTermsUrl())}">Terms of Service</a>.` : ""}</p>
    </div>
    <nav aria-label="Platforms">
      <p class="footer-head">Platforms</p>
      ${PLATFORMS.map((p) => `<a href="${href(`/platforms/${p.slug}`)}">${esc(p.name)}</a>`).join("\n      ")}
    </nav>
    <nav aria-label="Site">
      <p class="footer-head">Site</p>
      <a href="${href("/schedule-c-worksheet")}">Schedule C worksheet</a>
      <a href="${href("/1099-k")}">Form 1099-K</a>
      <a href="${href("/personal-items-or-business")}">Personal items or a business</a>
      <a href="${href("/facebook-marketplace-taxes")}">Facebook Marketplace taxes</a>
      <a href="${href("/poshmark-taxes")}">Poshmark taxes</a>
      <a href="${href("/ebay-taxes")}">eBay taxes</a>
      <a href="${href("/whatnot-taxes")}">Whatnot taxes</a>
      <a href="${href("/mercari-taxes")}">Mercari taxes</a>
      <a href="${href("/stockx-taxes")}">StockX taxes</a>
      <a href="${href("/reverb-taxes")}">Reverb taxes</a>
      <a href="${href("/discogs-taxes")}">Discogs taxes</a>
      <a href="${href("/tcgplayer-taxes")}">TCGplayer taxes</a>
      <a href="${href("/grailed-taxes")}">Grailed taxes</a>
      <a href="${href("/offerup-taxes")}">OfferUp taxes</a>
      <a href="${href("/vinted-taxes")}">Vinted taxes</a>
      <a href="${href("/amazon-taxes")}">Amazon taxes</a>
      <a href="${href("/walmart-taxes")}">Walmart taxes</a>
      <a href="${href("/tiktok-shop-taxes")}">TikTok Shop taxes</a>
      <a href="${href("/paypal-taxes")}">PayPal taxes</a>
      <a href="${href("/venmo-taxes")}">Venmo taxes</a>
      <a href="${href("/cash-app-taxes")}">Cash App taxes</a>
      <a href="${href("/zelle-taxes")}">Zelle taxes</a>
      <a href="${href("/square-taxes")}">Square taxes</a>
      <a href="${href("/antique-mall-booth-taxes")}">Antique mall booth taxes</a>
      <a href="${href("/shopify-taxes")}">Shopify taxes</a>
      <a href="${href("/etsy-taxes")}">Etsy taxes</a>
      <a href="${href("/depop-taxes")}">Depop taxes</a>
      <a href="${href("/cost-of-goods-sold")}">Cost of goods sold</a>
      <a href="${href("/storage-unit-taxes")}">Storage unit taxes</a>
      <a href="${href("/trading-card-taxes")}">Trading card taxes</a>
      <a href="${href("/unsold-inventory")}">Unsold inventory</a>
      <a href="${href("/reseller-no-receipts")}">No receipts</a>
      <a href="${href("/irs-cp2000-letter")}">IRS CP2000 letter</a>
      <a href="${href("/ticket-resale-taxes")}">Ticket resale taxes</a>
      <a href="${href("/thrift-flipping-taxes")}">Thrift flipping taxes</a>
      <a href="${href("/estate-sale-flipping-taxes")}">Estate sale flipping taxes</a>
      <a href="${href("/book-flipping-taxes")}">Book flipping taxes</a>
      <a href="${href("/consignment-taxes")}">Consignment taxes</a>
      <a href="${href("/furniture-flipping-taxes")}">Furniture flipping taxes</a>
      <a href="${href("/vintage-clothing-reseller-taxes")}">Vintage clothing taxes</a>
      <a href="${href("/retail-arbitrage-taxes")}">Retail arbitrage taxes</a>
      <a href="${href("/sneaker-reselling-taxes")}">Sneaker reselling taxes</a>
      <a href="${href("/lego-reselling-taxes")}">LEGO reselling taxes</a>
      <a href="${href("/crosslisting-taxes")}">Crosslisting taxes</a>
      <a href="${href("/reseller-returns")}">Returns and refunds</a>
      <a href="${href("/reseller-tax-software")}">Filing in tax software</a>
      <a href="${href("/shipping-costs")}">Shipping costs</a>
      <a href="${href("/reseller-fees-compared")}">Reseller fees compared</a>
      <a href="${href("/year-end-inventory-count")}">Year-end inventory count</a>
      <a href="${href("/reseller-inventory-spreadsheet")}">Inventory spreadsheet</a>
      <a href="${href("/mileage-deduction")}">Mileage deduction</a>
      <a href="${href("/home-office-and-equipment")}">Home office and equipment</a>
      <a href="${href("/reseller-tax-deductions")}">Reseller tax deductions</a>
      <a href="${href("/reseller-sales-tax")}">Sales tax for resellers</a>
      <a href="${href("/quarterly-estimated-tax")}">Quarterly estimated tax</a>
      <a href="${href("/reseller-tax-calendar")}">Reseller tax calendar</a>
      <a href="${href("/self-employment-tax")}">Self-employment tax</a>
      <a href="${href("/qbi-deduction")}">QBI deduction</a>
      <a href="${href("/reseller-llc")}">Do I need an LLC?</a>
      <a href="${href("/reseller-startup-costs")}">Startup costs</a>
      <a href="${href("/reseller-spouse-business")}">Reselling with your spouse</a>
      <a href="${href("/reseller-business-loss")}">A loss year</a>
      <a href="${href("/quickbooks-for-resellers")}">QuickBooks for resellers</a>
      <a href="${href("/compare")}">Compare</a>
      <a href="${href("/pricing")}">Pricing</a>
      <a href="${href("/faq")}">Questions</a>
      <a href="${href("/privacy")}">Privacy</a>
      <a href="${href("/terms")}">Terms</a>
      <a href="${href("/refunds")}">Refunds</a>
      <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>
    </nav>
  </div>
</footer>
</body>
</html>
`;
}

/**
 * The page's closing call to action: before launch the early-access form, after it a "Start free"
 * section linking the app's sign-up, tagged with the page (launch.mjs). `heading` is the pre-launch
 * form's; `openHeading` the open one's.
 */
export function callToAction(sourcePath, { heading, openHeading, idPrefix = "ea" } = {}) {
  if (!launch().open) return earlyAccessForm(sourcePath, { heading, idPrefix });
  return `<section class="signup" aria-labelledby="${idPrefix}-h">
  <h2 id="${idPrefix}-h">${esc(openHeading ?? `Try ${SITE_NAME} on your own numbers`)}</h2>
  <p>Free for one platform and up to ${FREE_PLAN.ordersPerMonth} orders a month, with no card${launch().paidOn ? "" : "; paid plans are not on sale yet"}. Import one platform's report and see your profit after fees and cost of goods.</p>
  <p><a class="button" href="${esc(signupUrl(sourcePath))}">Start free</a> <a class="button ghost" href="${href("/pricing")}">See the plans</a></p>
</section>`;
}

/**
 * The early-access form. Works without JavaScript: a plain POST that the Worker answers with a 303 to
 * the thanks page. `source` records the page it was on (consent record).
 */
export function earlyAccessForm(
  sourcePath,
  { heading = "Get early access", idPrefix = "ea" } = {},
) {
  const platformBoxes = PLATFORMS.map(
    (p) =>
      `<label class="check"><input type="checkbox" name="platforms" value="${p.slug}"> ${esc(p.name)}</label>`,
  ).join("\n        ");
  const bands = VOLUME_BANDS.map((b) => `<option value="${b.value}">${esc(b.label)}</option>`).join(
    "",
  );
  return `<section class="signup" aria-labelledby="${idPrefix}-h">
  <h2 id="${idPrefix}-h">${esc(heading)}</h2>
  <form method="post" action="${API.subscribe}">
    <input type="hidden" name="source" value="${esc(sourcePath)}">
    <input type="hidden" name="consentVersion" value="${EARLY_ACCESS_CONSENT_VERSION}">
    <div class="hp" aria-hidden="true"><label for="${idPrefix}-website">Leave this empty</label><input id="${idPrefix}-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
    <label for="${idPrefix}-email">Email</label>
    <input id="${idPrefix}-email" name="email" type="email" required maxlength="254" autocomplete="email">
    <fieldset>
      <legend>Where do you sell? <span class="muted">(optional)</span></legend>
      <div class="checks">
        ${platformBoxes}
      </div>
    </fieldset>
    <label for="${idPrefix}-volume">Orders a month, all platforms <span class="muted">(optional)</span></label>
    <select id="${idPrefix}-volume" name="volume"><option value="">Prefer not to say</option>${bands}</select>
    <p class="consent">${esc(EARLY_ACCESS_CONSENT_TEXT)} <a href="${href("/privacy")}">Privacy</a>.</p>
    <button class="button" type="submit">Join early access</button>
  </form>
</section>`;
}

/** Breadcrumb JSON-LD for a page below home. */
export function breadcrumbs(trail) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "Home", path: "/" }, ...trail].map((t, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: t.name,
      item: canonicalUrl(t.path),
    })),
  };
}

export function webPage(path, title, description) {
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: pageTitle(title),
    description,
    url: canonicalUrl(path),
    isPartOf: { "@type": "WebSite", name: SITE_NAME, url: `${SITE_URL}/` },
  };
}
