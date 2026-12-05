// The Terms of Service, Refund Policy and Acceptable Use Policy pages. Each renders the app's own
// document (ventures/seller-books/apps/seller-books/docs/legal/*.md), read from disk when build.mjs
// runs, so the marketing site and the app cannot say different things and there is no copy to drift.
// A payment provider's website review (Paddle: pricing, terms, privacy and a refund policy on the
// merchant's domain) reads these next to the pricing page. The app serves the same text at
// /legal/<key>, but as a single-page app a reviewer without JavaScript sees an empty shell; these are
// plain HTML. Same approach as jobshop-site's and payapps-site's src/site/legal.ts.
//
// Node only (node:fs): pages.mjs imports it for the build; src/worker.mjs never does.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { markdownToHtml } from "./markdown.mjs";

/** The app's legal folder: the one source of the documents a customer accepts. */
export const APP_LEGAL_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "seller-books",
  "docs",
  "legal",
);

/**
 * The documents the site publishes, and their site paths. Privacy is left out: the site's /privacy
 * covers the site and links the app's own notice.
 */
export const LEGAL_PATHS = {
  terms: "/terms",
  refunds: "/refunds",
  "acceptable-use": "/acceptable-use",
};

/** @typedef {keyof typeof LEGAL_PATHS} LegalKey */

/**
 * Title, version date, operator and Markdown, read from the document's first lines.
 * @param {LegalKey} key
 */
export function legalDoc(key) {
  if (!Object.hasOwn(LEGAL_PATHS, key)) throw new Error(`not a published legal document: ${key}`);
  const markdown = readFileSync(join(APP_LEGAL_DIR, `${key}.md`), "utf8");
  const title = /^# (.+)$/m.exec(markdown)?.[1]?.trim();
  const versionLine = /^\*\*Version (\d{4}-\d{2}-\d{2})\*\* · (.+)$/m.exec(markdown);
  if (!title || !versionLine) {
    throw new Error(`${key}.md needs a "# Title" and a "**Version YYYY-MM-DD** · Operator" line`);
  }
  return { key, title, version: versionLine[1], operator: versionLine[2].trim(), markdown };
}

/** The document body without its title and version line (the page head shows them). */
export function legalBodyMarkdown(doc) {
  return doc.markdown
    .replace(/^# .+$/m, "")
    .replace(/^\*\*Version \d{4}-\d{2}-\d{2}\*\* · .+$/m, "")
    .trim();
}

/** The document body as HTML; h2 stays h2 under the page's own h1. */
export const legalBodyHtml = (doc) => markdownToHtml(legalBodyMarkdown(doc));
