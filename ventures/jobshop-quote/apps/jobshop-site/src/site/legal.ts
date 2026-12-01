// The Terms of Service, Refund Policy and Acceptable Use Policy pages. Each renders the app's own
// document (apps/jobshop-quote/docs/legal/*.md, bundled in legal-docs.ts by `pnpm sync:legal`), so the
// marketing site and the app cannot say different things. A payment provider's website review
// (Paddle: pricing, terms, privacy and a refund policy on the merchant's domain) reads these pages next
// to the pricing page; they are plain HTML, so they read without the app's JavaScript. Same approach
// as apps/payapps-site/src/site/legal.ts.
import { appLink } from "./config";
import { type Html, html, raw } from "./html";
import { SITE_LEGAL_MARKDOWN } from "./legal-docs";
import { markdownToHtml } from "./markdown";
import type { RenderContext } from "./pages";

// pages.ts imports this module for PAGE_BODIES, so only its type is imported here (no cycle at load).
const href = (ctx: RenderContext, path: string): string => `${ctx.basePath}${path}`;

export type LegalKey = keyof typeof SITE_LEGAL_MARKDOWN;

/** Site path of each published document (the app serves the same text at /legal/<key>). */
export const LEGAL_PATHS: Record<LegalKey, `/${string}`> = {
  terms: "/terms",
  refunds: "/refunds",
  "acceptable-use": "/acceptable-use",
};

export interface LegalDoc {
  title: string;
  /** The document's own "**Version YYYY-MM-DD**" date. */
  version: string;
  operator: string;
  markdown: string;
}

/** Title, version date and operator read from the document's first lines. */
export function legalDoc(key: LegalKey): LegalDoc {
  const markdown = SITE_LEGAL_MARKDOWN[key];
  const title = /^# (.+)$/m.exec(markdown)?.[1]?.trim();
  const versionLine = /^\*\*Version (\d{4}-\d{2}-\d{2})\*\* · (.+)$/m.exec(markdown);
  if (!title || !versionLine) {
    throw new Error(`${key}.md needs a "# Title" and a "**Version YYYY-MM-DD** · Operator" line`);
  }
  return {
    title,
    version: versionLine[1] as string,
    operator: (versionLine[2] as string).trim(),
    markdown,
  };
}

/** The document body as HTML, without its title and version line (the page head shows them). */
export function legalBodyHtml(doc: LegalDoc): string {
  const body = doc.markdown.replace(/^\*\*Version \d{4}-\d{2}-\d{2}\*\* · .+$/m, "");
  return markdownToHtml(body, { dropTitle: true });
}

function legalPage(ctx: RenderContext, key: LegalKey): Html {
  const doc = legalDoc(key);
  const appUrl = ctx.launch.appUrl ? appLink(ctx.launch, `/legal/${key}`) : null;
  const others = (Object.keys(LEGAL_PATHS) as LegalKey[]).filter((k) => k !== key);
  const privacy = ctx.launch.appUrl ? appLink(ctx.launch, "/legal/privacy") : null;
  return html`<section class="page-head">
  <div class="container narrow">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Legal</p>
    <h1>${doc.title}</h1>
    <p class="lead">Version ${doc.version} · ${doc.operator}. This is the same text the
    ${appUrl ? html`<a class="link" href="${appUrl}">app</a>` : "app"} asks every account to accept.</p>
  </div>
</section>
<section class="band">
  <div class="container narrow prose">
${raw(legalBodyHtml(doc))}
    <h2>Related</h2>
    <ul>
      ${others.map((k) => html`<li><a class="link" href="${href(ctx, LEGAL_PATHS[k])}">${legalDoc(k).title}</a></li>`)}
      <li>${privacy ? html`<a class="link" href="${privacy}">Privacy Policy</a> (your account, rates and RFQs) and this website's ` : "This website's "}<a class="link" href="${href(ctx, "/privacy")}">privacy notice</a></li>
      <li><a class="link" href="${href(ctx, "/pricing")}">Pricing</a></li>
    </ul>
  </div>
</section>`;
}

export const termsPage = (ctx: RenderContext): Html => legalPage(ctx, "terms");
export const refundsPage = (ctx: RenderContext): Html => legalPage(ctx, "refunds");
export const acceptableUsePage = (ctx: RenderContext): Html => legalPage(ctx, "acceptable-use");
