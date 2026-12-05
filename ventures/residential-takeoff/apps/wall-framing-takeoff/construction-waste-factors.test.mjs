// construction-waste-factors.html quotes figures from eleven measured pages; it measures nothing
// itself. Each of those pages is pinned to its own bench (waste-bench.test.mjs,
// shingle-bench.test.mjs, siding-bench.test.mjs and the rest), so this test pins the hub to the
// pages: every figure in a table row must appear, as written, on the page that row links to.
// A bench re-run that changes a source page's figure then fails here until the hub is updated.
//
//   node --test construction-waste-factors.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const DIR = new URL("./", import.meta.url);
const read = (f) => readFileSync(new URL(f, DIR), "utf8");
const text = (html) => html.replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const HUB = read("construction-waste-factors.html");

/** Table rows: [linked page, cells]. */
function rows() {
  const body = HUB.slice(HUB.indexOf("<tbody>"), HUB.indexOf("</tbody>"));
  return [...body.matchAll(/<tr><td><a href="([^"]+)">[^<]*<\/a><\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><td>([^<]*)<\/td><\/tr>/g)]
    .map((m) => ({ page: m[1], found: m[3], tested: m[4] }));
}

// Numbers as written: "0.2 to 0.4%", "12 of 16", "2 to 17 sheets"... Every number in the cell
// is checked inside the smallest phrase that keeps its meaning (a range, an "N of M", a value with
// its unit), so a lone "16" cannot match some unrelated 16 on the source page.
const FIGURE = /\d+(?:\.\d+)?(?:\s?%|\s(?:to|or)\s\d+(?:\.\d+)?%?|\sof\s(?:the\s)?\d+|\sin|\sft)?/g;

test("the hub links eleven measured pages, each served next to it", () => {
  const r = rows();
  assert.equal(r.length, 11);
  for (const { page } of r) assert.ok(existsSync(new URL(page, DIR)), page);
});

test("every figure in a row appears on the page the row links to", () => {
  const missing = [];
  for (const { page, found, tested } of rows()) {
    const src = text(read(page));
    for (const cell of [found, tested]) {
      for (const fig of cell.match(FIGURE) ?? []) {
        // "12 of 16" may be written "12 of the 16" on the source page, and the reverse
        const alt = fig.includes(" of the ") ? fig.replace(" of the ", " of ") : fig.replace(" of ", " of the ");
        if (!src.includes(fig) && !src.includes(alt)) missing.push(`${page}: "${fig}"`);
      }
    }
  }
  assert.deepEqual(missing, []);
});

test("the takeaways quote only figures from the rows", () => {
  const all = rows().map((r) => r.found).join(" ");
  const list = text(HUB.slice(HUB.indexOf("Three things the counts have in common"), HUB.indexOf("What this does not show")));
  for (const fig of list.match(/\d+(?:\.\d+)? to \d+(?:\.\d+)?%/g) ?? []) assert.ok(all.includes(fig), fig);
});

test("the FAQ block in the head matches the questions on the page", () => {
  const ld = JSON.parse(HUB.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  const shown = [...HUB.matchAll(/<h3>([^<]*)<\/h3>\s*<p>([^<]*)<\/p>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(ld.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), shown.filter(([q]) => ld.mainEntity.some((e) => e.name === q)));
  assert.equal(ld.mainEntity.length, 4);
});
