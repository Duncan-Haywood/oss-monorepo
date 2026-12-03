// Which of the 110 Level 2 requirement pages link no free template, by family.
//
// Why: runs looking for bet #4 front-door work grepped NIST ids across 20+ template modules to
// find a requirement with no template (run records 2026-12-01: "a list of the 110 requirements
// with no free template linked ... would point straight at it"). The same scan found three
// templates that existed but were not linked from the pages they cover (user access list,
// visitor log, POA&M). A requirement page links a template as "the free <a ...>... template</a>"
// ("Start from", "Build the notice with", "use"); this lists the pages with no such link.
// test/requirement-pages.test.mjs pins the list, so it can only shrink.
//
//   node ventures/cmmc/apps/cmmc-site/scripts/template-coverage.mjs [--json]
import { pathToFileURL } from "node:url";
import { buildPages } from "../src/pages.mjs";
import { requirementEntries } from "../src/requirement-pages.mjs";

// The link text names what it is, which keeps out "the free SPRS score calculator" line every page has.
export const TEMPLATE_LINK =
  /\bthe free <a href="([^"]+)">[^<]*\b(?:template|log|checklist|builder|register)\b/gi;

/** { covered: Map<path, code[]>, uncovered: entry[] } over the 110 requirement pages. */
export function templateCoverage(pages = buildPages()) {
  const byPath = new Map(pages.map((p) => [p.path, p]));
  const covered = new Map();
  const uncovered = [];
  for (const r of requirementEntries()) {
    const links = [...(byPath.get(r.path)?.body ?? "").matchAll(TEMPLATE_LINK)].map((m) => m[1]);
    if (!links.length) uncovered.push(r);
    for (const l of links) covered.set(l, [...(covered.get(l) ?? []), r.code]);
  }
  return { covered, uncovered };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { covered, uncovered } = templateCoverage();
  if (process.argv.includes("--json")) {
    console.log(
      JSON.stringify(
        { uncovered: uncovered.map((r) => r.code), covered: Object.fromEntries(covered) },
        null,
        2,
      ),
    );
  } else {
    console.log(`${uncovered.length} of 110 requirement pages link no free template:`);
    const fams = Map.groupBy(uncovered, (r) => r.familyName);
    for (const [fam, rs] of fams)
      console.log(`  ${fam}: ${rs.map((r) => `${r.code} (${r.path})`).join(", ")}`);
    console.log(
      `${covered.size} templates linked from requirement pages; claim a slug before building one.`,
    );
  }
}
