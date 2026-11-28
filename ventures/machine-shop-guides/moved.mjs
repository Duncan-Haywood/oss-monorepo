// Guide pages that moved to CMMC Workspace's own site (/cmmc/), each now a redirect page.
//
// Two front doors serve bet #4 on one domain: these guides and ventures/cmmc/apps/cmmc-site. On
// 2026-11-28 three topics existed on both (two built the same day by parallel runs, PRs #20053 and
// #20062), so the two copies competed for the same search. A topic lives on one site only; where
// both had it, the better-sourced copy stays and the other becomes a redirect here. What the
// guides' copy had that the survivor lacked was folded into the survivor first.
// docs/reports/2026-11-28-cmmc-front-door-duplicates.md has the reasoning.
//
// A redirect page is what platform/pages/check.mjs (`isRedirectPage`) and writing.mjs
// (`foldedStub`) call one: noindex, a canonical, a zero-second refresh to that same URL and a
// location.replace that keeps the query and hash. faq.mjs, cta.mjs and page.test.mjs skip these
// files; page.test.mjs checks each is exactly what `stub()` writes, absent from sitemap.xml and
// llms.txt, and linked from no other guide page.
//
// `node moved.mjs` rewrites the files.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** file here -> [the page's title, the URL that replaced it] */
export const MOVED = {
  "how-to-submit-sprs-score.html": ["How to submit your SPRS score", "https://marisstella.app/cmmc/how-to-submit-sprs-score"],
  "cmmc-level-1-vs-level-2.html": ["CMMC Level 1 vs Level 2", "https://marisstella.app/cmmc/cmmc-level-1-vs-level-2"],
};

/** True for a file in MOVED: not a page, so the page tooling leaves it alone. */
export const isMoved = (name) => Object.hasOwn(MOVED, name);

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

export function stub(title, target) {
  const t = esc(target);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} (moved)</title>
<link rel="stylesheet" href="style.css">
<link rel="icon" href="data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2032%2032'%3E%3Crect%20width='32'%20height='32'%20rx='7'%20fill='%232c4a3e'/%3E%3Ctext%20x='16'%20y='23'%20font-size='20'%20font-family='system-ui,sans-serif'%20font-weight='700'%20text-anchor='middle'%20fill='%23fff'%3EM%3C/text%3E%3C/svg%3E">
<meta name="robots" content="noindex">
<link rel="canonical" href="${t}">
<meta http-equiv="refresh" content="0; url=${t}">
<script>location.replace(${JSON.stringify(target).replace(/</g, "\\u003c")} + location.search + location.hash);</script>
</head>
<body>
<h1>${esc(title)}</h1>
<p>This guide moved to <a href="${t}">${t}</a>.</p>
<p><a href="index.html">Machine shop guides</a> · Provided as is, with no warranty.</p>
</body>
</html>
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, [title, target]] of Object.entries(MOVED)) {
    writeFileSync(new URL(`./${name}`, import.meta.url), stub(title, target));
    console.log(`${name} -> ${target}`);
  }
}
