// The document shell around every page: head tags (title, description, canonical, OG/Twitter,
// JSON-LD), header, status strip and footer. Same tag set as apps/grants' prerender.

import { appLink, CMMC_SITE_URL, CONTACT_EMAIL, PUBLISHER, SITE_NAME, TAGLINE } from "./config";
import { type Html, html, raw } from "./html";
import { href, primaryCta, type RenderContext, signUpLink } from "./pages";
import type { PublicRoute } from "./routes";

export interface DocumentContext extends RenderContext {
  /** Origin + base path, no trailing slash. */
  siteUrl: string;
}

export const canonical = (ctx: DocumentContext, path: string): string =>
  `${ctx.siteUrl}${path === "/" ? "/" : path}`;

const NAV: readonly { path: string; label: string }[] = [
  { path: "/how-it-works", label: "How it works" },
  { path: "/pricing", label: "Pricing" },
  { path: "/for-cmmc-shops", label: "Defense shops" },
  { path: "/compare", label: "Compare" },
  { path: "/faq", label: "FAQ" },
];

const LOGO = raw(
  `<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="currentColor"/><path d="M9 10h14M9 16h9M9 22h6" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><circle cx="22.5" cy="21.5" r="3.5" fill="none" stroke="#fff" stroke-width="2.2"/></svg>`,
);

function headTags(ctx: DocumentContext, route: PublicRoute, jsonLd: unknown): Html {
  const url = canonical(ctx, route.path);
  const image = `${ctx.siteUrl}/og.png`;
  const json = JSON.stringify(jsonLd).replace(/</g, "\\u003c");
  return html`<title>${route.title}</title>
    <meta name="description" content="${route.description}">
    <link rel="canonical" href="${url}">
    ${route.noindex ? html`<meta name="robots" content="noindex">` : ""}
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="${SITE_NAME}">
    <meta property="og:locale" content="en_US">
    <meta property="og:url" content="${url}">
    <meta property="og:title" content="${route.title}">
    <meta property="og:description" content="${route.description}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:type" content="image/png">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="${SITE_NAME}: ${TAGLINE}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${route.title}">
    <meta name="twitter:description" content="${route.description}">
    <meta name="twitter:image" content="${image}">
    <link rel="icon" href="${href(ctx, "/favicon.svg")}" type="image/svg+xml">
    <link rel="stylesheet" href="${href(ctx, "/styles.css")}">
    <script type="application/ld+json">${raw(json)}</script>`;
}

/** The strip under the header: what a visitor can do today, in one line. */
export function statusLine(ctx: RenderContext): string {
  const { open, paidPlans } = ctx.launch;
  if (!open) return "In development · early access is free · nothing is for sale yet";
  return `Open · free Early access plan, no card${paidPlans ? "" : " · paid plans not on sale yet"}`;
}

export function renderDocument(
  ctx: DocumentContext,
  route: PublicRoute,
  body: Html,
  jsonLd: unknown,
): string {
  const open = ctx.launch.open;
  const doc = html`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#226955" media="(prefers-color-scheme: light)">
    <meta name="theme-color" content="#161412" media="(prefers-color-scheme: dark)">
    ${headTags(ctx, route, jsonLd)}
  </head>
  <body>
    <a class="skip" href="#main">Skip to content</a>
    <header class="site-header">
      <div class="container header-row">
        <a class="brand" href="${href(ctx, "/")}">${LOGO}<span>${SITE_NAME}</span></a>
        <nav aria-label="Main">
          <ul>
            ${NAV.map(
              (n) =>
                html`<li><a href="${href(ctx, n.path)}"${n.path === route.path ? html` aria-current="page"` : ""}>${n.label}</a></li>`,
            )}
            ${
              open
                ? html`<li><a href="${appLink(ctx.launch, "/sign-in")}">Sign in</a></li>
            <li>${primaryCta(ctx, "btn btn-primary btn-sm")}</li>`
                : html`<li><a class="btn btn-primary btn-sm" href="${href(ctx, "/early-access")}">Early access</a></li>`
            }
          </ul>
        </nav>
      </div>
    </header>
    <p class="status-strip">${statusLine(ctx)}</p>
    <main id="main">
${body}
    </main>
    <footer class="site-footer">
      <div class="container footer-grid">
        <div>
          <p class="brand">${LOGO}<span>${SITE_NAME}</span></p>
          <p class="fineprint">${TAGLINE}.${open ? "" : " In development."}</p>
        </div>
        <nav aria-label="Footer">
          <ul>
            ${NAV.map((n) => html`<li><a href="${href(ctx, n.path)}">${n.label}</a></li>`)}
            ${
              open
                ? html`<li><a href="${signUpLink(ctx)}">Start free</a></li>
            <li><a href="${appLink(ctx.launch, "/legal/terms")}">Terms</a></li>`
                : html`<li><a href="${href(ctx, "/early-access")}">Early access</a></li>`
            }
            <li><a href="${href(ctx, "/paperless-parts-alternative")}">Paperless Parts alternative</a></li>
            <li><a href="${href(ctx, "/jobboss-alternative")}">JobBOSS\u00b2 alternative</a></li>
            <li><a href="${href(ctx, "/proshop-alternative")}">ProShop alternative</a></li>
            <li><a href="${href(ctx, "/fulcrum-alternative")}">Fulcrum alternative</a></li>
            <li><a href="${href(ctx, "/quotedpart-alternative")}">QuotedPart alternative</a></li>
            <li><a href="${href(ctx, "/e2-shop-system-alternative")}">E2 Shop System alternative</a></li>
            <li><a href="${href(ctx, "/global-shop-solutions-alternative")}">Global Shop Solutions alternative</a></li>
            <li><a href="${href(ctx, "/mrpeasy-alternative")}">MRPeasy alternative</a></li>
            <li><a href="${href(ctx, "/global-shop-solutions-alternative")}">Global Shop Solutions alternative</a></li>
            <li><a href="${href(ctx, "/machine-shop-hourly-rate")}">Machine shop hourly rate</a></li>
            <li><a href="${href(ctx, "/machine-shop-markup")}">Markup and margin</a></li>
            <li><a href="${href(ctx, "/how-to-quote-cnc-machining")}">How to quote a machining job</a></li>
            <li><a href="${href(ctx, "/how-to-quote-sheet-metal")}">How to quote sheet metal</a></li>
            <li><a href="${href(ctx, "/how-to-quote-welding")}">How to quote welding</a></li>
            <li><a href="${href(ctx, "/how-to-quote-powder-coating")}">How to quote powder coating</a></li>
            <li><a href="${href(ctx, "/how-to-quote-heat-treating")}">How to quote heat treating</a></li>
            <li><a href="${href(ctx, "/how-to-quote-anodizing")}">How to quote anodizing</a></li>
            <li><a href="${href(ctx, "/how-to-quote-plating")}">How to quote plating</a></li>
            <li><a href="${href(ctx, "/how-to-quote-passivation")}">How to quote passivation</a></li>
            <li><a href="${href(ctx, "/how-to-quote-black-oxide")}">How to quote black oxide</a></li>
            <li><a href="${href(ctx, "/how-to-quote-bead-blasting")}">How to quote bead blasting</a></li>
            <li><a href="${href(ctx, "/how-to-quote-chem-film")}">How to quote chem film</a></li>
            <li><a href="${href(ctx, "/how-to-quote-tube-bending")}">How to quote tube bending</a></li>
            <li><a href="${href(ctx, "/how-to-quote-plate-rolling")}">How to quote plate rolling</a></li>
            <li><a href="${href(ctx, "/how-to-quote-metal-stamping")}">How to quote metal stamping</a></li>
            <li><a href="${href(ctx, "/how-to-quote-hardware-insertion")}">How to quote hardware insertion</a></li>
            <li><a href="${href(ctx, "/how-to-quote-assembly")}">How to quote an assembly</a></li>
            <li><a href="${href(ctx, "/how-to-quote-wire-edm")}">How to quote wire EDM</a></li>
            <li><a href="${href(ctx, "/how-to-quote-sinker-edm")}">How to quote sinker EDM</a></li>
            <li><a href="${href(ctx, "/how-to-quote-waterjet-cutting")}">How to quote waterjet cutting</a></li>
            <li><a href="${href(ctx, "/how-to-quote-surface-grinding")}">How to quote surface grinding</a></li>
            <li><a href="${href(ctx, "/how-to-quote-cylindrical-grinding")}">How to quote cylindrical grinding</a></li>
            <li><a href="${href(ctx, "/how-to-quote-deburring")}">How to quote deburring</a></li>
            <li><a href="${href(ctx, "/how-to-quote-saw-cutting")}">How to quote saw cutting</a></li>
            <li><a href="${href(ctx, "/how-to-quote-gear-hobbing")}">How to quote gear hobbing</a></li>
            <li><a href="${href(ctx, "/how-to-quote-thread-rolling")}">How to quote thread rolling</a></li>
            <li><a href="${href(ctx, "/how-to-quote-broaching")}">How to quote broaching</a></li>
            <li><a href="${href(ctx, "/how-to-quote-honing")}">How to quote honing</a></li>
            <li><a href="${href(ctx, "/how-to-quote-gun-drilling")}">How to quote gun drilling</a></li>
            <li><a href="${href(ctx, "/how-to-quote-titanium-machining")}">How to quote titanium machining</a></li>
            <li><a href="${href(ctx, "/how-to-quote-small-hole-edm")}">How to quote small-hole EDM</a></li>
            <li><a href="${href(ctx, "/how-to-quote-stainless-steel-machining")}">How to quote stainless machining</a></li>
            <li><a href="${href(ctx, "/how-to-quote-brass-machining")}">How to quote brass machining</a></li>
            <li><a href="${href(ctx, "/how-to-quote-plasma-cutting")}">How to quote plasma cutting</a></li>
            <li><a href="${href(ctx, "/how-to-quote-laser-cutting")}">How to quote laser cutting</a></li>
            <li><a href="${href(ctx, "/how-to-quote-laser-marking")}">How to quote laser marking</a></li>
            <li><a href="${href(ctx, "/how-to-quote-cnc-routing")}">How to quote CNC routing</a></li>
            <li><a href="${href(ctx, "/how-to-quote-5-axis-machining")}">How to quote 5-axis machining</a></li>
            <li><a href="${href(ctx, "/how-to-quote-tooling-and-nre")}">How to quote tooling and NRE</a></li>
            <li><a href="${href(ctx, "/how-to-quote-castings")}">How to quote machining castings</a></li>
            <li><a href="${href(ctx, "/quantity-price-breaks")}">Quantity price breaks</a></li>
            <li><a href="${href(ctx, "/how-to-quote-cnc-turning")}">How to quote turned parts</a></li>
            <li><a href="${href(ctx, "/how-to-quote-swiss-machining")}">How to quote Swiss machining</a></li>
            <li><a href="${href(ctx, "/how-to-quote-outside-processing")}">How to quote outside processing</a></li>
            <li><a href="${href(ctx, "/how-to-estimate-cnc-machining-time")}">Estimating machining time</a></li>
            <li><a href="${href(ctx, "/machining-material-cost")}">Material cost</a></li>
            <li><a href="${href(ctx, "/how-to-quote-first-article-inspection")}">First article inspection</a></li>
            <li><a href="${href(ctx, "/machining-tolerances")}">Tolerances and cost</a></li>
            <li><a href="${href(ctx, "/machine-shop-quote-template")}">Quote template</a></li>
            <li><a href="${href(ctx, "/rfq-review-checklist")}">RFQ review checklist</a></li>
            <li><a href="${href(ctx, "/how-to-price-a-rush-job")}">Pricing a rush job</a></li>
            <li><a href="${href(ctx, "/how-to-quote-a-blanket-order")}">Quoting a blanket order</a></li>
            <li><a href="${href(ctx, "/machine-shop-minimum-charge")}">Minimum charges</a></li>
            <li><a href="${href(ctx, "/privacy")}">Privacy</a></li>
            <li><a href="${href(ctx, "/terms")}">Terms</a></li>
            <li><a href="${href(ctx, "/refunds")}">Refunds</a></li>
            <li><a href="${CMMC_SITE_URL}">CMMC Workspace</a></li>
          </ul>
        </nav>
        <div>
          <p><a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></p>
          <p class="fineprint">© 2026 ${PUBLISHER}</p>
        </div>
      </div>
      <div class="container">
        <p class="fineprint">${SITE_NAME} is provided as is, with no warranty: check every price,
        time and quantity before you send a quote. Nothing on this site is engineering, legal or tax
        advice.${open ? " Use of the app is governed by its Terms of Service." : ""}</p>
      </div>
    </footer>
  </body>
</html>
`;
  return doc.value;
}
