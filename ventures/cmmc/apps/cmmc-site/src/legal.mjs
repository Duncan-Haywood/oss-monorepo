// The workspace's Terms, Refund Policy and Acceptable Use Policy as plain pages on this site.
//
// Why: Paddle's account verification reads pricing, terms, privacy and a refund policy on the
// merchant's own domain, and the app's /legal/* pages are a single-page app that a reviewer without
// JavaScript sees as an empty shell. So the build renders the app's own markdown
// (apps/cmmc/docs/legal/*.md, the text the app shows and asks users to accept) into static HTML
// here: one source, no copy to drift. test/legal.test.mjs checks every heading, list item and
// paragraph of each document reaches its page.
//
// Read at build time with readFileSync (Node only); the Worker never imports this module.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SITE_NAME } from "./site.mjs";

const LEGAL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../../cmmc/docs/legal");

/** The documents this site serves, in footer order. /privacy (pages.mjs) is this site's own notice. */
export const LEGAL_DOCS = [
  {
    key: "terms",
    path: "/terms",
    description:
      "CMMC Workspace's Terms of Service: what the service is and is not (no certification, no CUI), plans and billing through Paddle, your content, liability and Colorado law.",
  },
  {
    key: "refunds",
    path: "/refunds",
    description:
      "CMMC Workspace's refund policy: a free Level 1 plan to try first, a full refund within 30 days of the first paid payment, and cancel any time.",
  },
  {
    key: "privacy",
    path: "/privacy-policy",
    description:
      "CMMC Workspace's privacy policy: what the workspace stores about your organization and its people, the services that process it, how long it is kept and how to close your account.",
  },
  {
    key: "acceptable-use",
    path: "/acceptable-use",
    description:
      "CMMC Workspace's Acceptable Use Policy: honest self-assessments only, no CUI or export-controlled data, and no probing or reselling the service.",
  },
];

/** @param {string} key */
export function legalMarkdown(key) {
  return readFileSync(resolve(LEGAL_DIR, `${key}.md`), "utf8");
}

const escapeHtml = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** Inline markdown: **bold**, `code`, [text](https://...) and bare email addresses. */
export function inline(text) {
  return escapeHtml(text)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(
      /\[([^\]]+)\]\((https:\/\/[^\s)"]+)\)/g,
      (_, t, href) => `<a href="${href.replaceAll('"', "&quot;")}">${t}</a>`,
    )
    .replace(
      /(^|[\s(])([a-z0-9.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+)(?=$|[\s).,;])/gi,
      '$1<a href="mailto:$2">$2</a>',
    );
}

/**
 * The markdown these documents use: "#"/"##"/"###" headings, "- " lists (a line indented under an
 * item continues it), pipe tables with a header row, paragraphs separated by blank lines. Anything else is a paragraph, so an
 * unexpected construct shows as text rather than vanishing.
 * @param {string} md
 */
export function renderMarkdown(md) {
  const out = [];
  let para = [];
  let list = null;
  let table = null;
  const cells = (row) =>
    row
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split("|")
      .map((c) => c.trim());
  const flushTable = () => {
    if (table) {
      const [head, ...rows] = table.filter((r) => !/^\|?\s*:?-{3,}/.test(r));
      out.push(`<div class="table-wrap"><table>
  <thead><tr>${cells(head)
    .map((c) => `<th scope="col">${inline(c)}</th>`)
    .join("")}</tr></thead>
  <tbody>
${rows
  .map(
    (r) =>
      `    <tr>${cells(r)
        .map((c) => `<td>${inline(c)}</td>`)
        .join("")}</tr>`,
  )
  .join("\n")}
  </tbody>
</table></div>`);
    }
    table = null;
  };
  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) out.push(`<ul>\n${list.map((i) => `  <li>${inline(i)}</li>`).join("\n")}\n</ul>`);
    list = null;
  };
  for (const raw of md.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    const heading = line.match(/^(#{1,3}) (.+)$/);
    const item = line.match(/^[-*] (.+)$/);
    if (line.startsWith("|")) {
      flushPara();
      flushList();
      table ??= [];
      table.push(line);
      continue;
    }
    flushTable();
    if (!line.trim()) {
      flushPara();
      flushList();
    } else if (heading) {
      flushPara();
      flushList();
      const level = heading[1].length;
      out.push(`<h${level}>${inline(heading[2].trim())}</h${level}>`);
    } else if (item) {
      flushPara();
      list ??= [];
      list.push(item[1].trim());
    } else if (list && /^\s+\S/.test(line)) {
      list[list.length - 1] += ` ${line.trim()}`;
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();
  flushTable();
  return out.join("\n");
}

/** "**Version 2026-11-26**" -> "2026-11-26". */
export function versionOf(md) {
  const v = md.match(/\*\*Version (\d{4}-\d{2}-\d{2})\*\*/)?.[1];
  if (!v) throw new Error('legal document needs a "**Version YYYY-MM-DD**" line');
  return v;
}

/**
 * One page per document, for the open site (the documents describe the live workspace).
 * @returns {import("./pages.mjs").Page[]}
 */
export function legalPages() {
  const nav = LEGAL_DOCS.map((d) => {
    const title = legalMarkdown(d.key)
      .match(/^# (.+)$/m)?.[1]
      ?.trim();
    return `<a href="${d.path}">${title}</a>`;
  }).join(" · ");
  return LEGAL_DOCS.map((d) => {
    const md = legalMarkdown(d.key);
    const title = md.match(/^# (.+)$/m)?.[1]?.trim();
    if (!title) throw new Error(`${d.key}.md needs a "# Title" line`);
    versionOf(md);
    return {
      path: d.path,
      kind: "page",
      title: `${title} · ${SITE_NAME}`,
      description: d.description,
      changefreq: "yearly",
      priority: 0.3,
      body: `<article class="legal">
${renderMarkdown(md)}
</article>
<p class="muted">The same text the workspace shows at sign-up. Also: ${nav} · <a href="/pricing">Pricing</a></p>`,
    };
  });
}
