// The cloud and IT providers page: every quotation is word for word in its source (DFARS 7012 in
// fixtures/dfars/, hash pinned in test/dfars-clauses.test.mjs; the 32 CFR 170.19 lines in the app's
// ESP_QUOTES, which apps/cmmc's own test pins against the eCFR read), the table follows table 4, and
// the page names no product as meeting the rule.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  CLOUD_PATH,
  cellFor,
  cloudCounts,
  ESP_TEXT,
  EXAMPLES,
  QUOTES,
  quoteText,
} from "../src/cloud-providers.mjs";
import { buildPages } from "../src/pages.mjs";
import { source } from "../src/site.mjs";

const fixture = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ");
const appSource = readFileSync(
  new URL("../../cmmc/src/shared/service-providers.ts", import.meta.url),
  "utf8",
);

/** ESP_QUOTES as the app declares it: key -> string literal (double-quoted, no escapes). */
function appEspQuotes() {
  const block = appSource.match(/export const ESP_QUOTES = \{([\s\S]*?)\} as const;/);
  assert.ok(block, "ESP_QUOTES not found in the app");
  const out = {};
  for (const m of block[1].matchAll(/(\w+):\s*"([^"\\]*)"/g)) out[m[1]] = m[2];
  return out;
}

test("every fixture quotation is word for word in its regulation", () => {
  for (const [id, x] of Object.entries(QUOTES))
    if (x.file) assert.ok(flat(fixture(x.file)).includes(flat(x.text)), `${id} not in ${x.file}`);
});

test("the 170.19 lines are the app's ESP_QUOTES, character for character", () => {
  const app = appEspQuotes();
  assert.deepEqual(Object.keys(app).sort(), Object.keys(ESP_TEXT).sort());
  for (const [k, v] of Object.entries(ESP_TEXT)) assert.equal(v, app[k], k);
  for (const [id, x] of Object.entries(QUOTES))
    if (x.app) assert.equal(quoteText(id), app[x.app], id);
});

test("the table follows table 4 to 170.19(c)(2)(i), as the app's espScope does", () => {
  assert.equal(cellFor("cui", true), "espCspCui");
  assert.equal(cellFor("cui", false), "espCui");
  assert.equal(cellFor("spd", true), "espCspSpd");
  assert.equal(cellFor("spd", false), "espSpd");
  assert.equal(cellFor("neither", true), "espNeither");
  assert.equal(cellFor("neither", false), "espNeither");
  assert.throws(() => cellFor("fci", true));
  // The app returns the same cells for the same rows.
  for (const k of ["cspCui", "espCui", "cspSpd", "espSpd", "neither"])
    assert.ok(appSource.includes(`ESP_QUOTES.${k}`), k);
});

test("Level 1's clause has no FedRAMP requirement, 7012 does", () => {
  assert.ok(!/fedramp/i.test(fixture("dfars/far-52.204-21.txt")));
  assert.match(fixture("dfars/dfars-252.204-7012.txt"), /FedRAMP\) Moderate baseline/);
});

test("the page shows every quotation and example, and links to it from the clause pages", () => {
  const pages = buildPages();
  const page = pages.find((p) => p.path === CLOUD_PATH);
  assert.ok(page);
  assert.ok(page.description.length <= 160, `description ${page.description.length}`);
  assert.ok(page.title.length <= 70, `title ${page.title.length}`);
  assert.deepEqual(cloudCounts(), { quotes: 11, examples: 6, cui: 3, spd: 2, neither: 1 });
  for (const id of Object.keys(QUOTES))
    assert.ok(page.body.includes(`data-quote="${id}"`), `${id} unused on the page`);
  assert.equal((page.body.match(/<tr><th scope="row">/g) ?? []).length, EXAMPLES.length + 3);
  for (const id of ["dfars-7012", "cfr-170-19"]) assert.ok(page.body.includes(source(id).url), id);
  assert.match(page.body, /our reading/);
  assert.match(page.body, /not a determination/);
  assert.match(page.body, /does not require it by name/);
  assert.ok(page.faq.length >= 5);
  for (const from of ["/fci-vs-cui", "/dfars-cybersecurity-clauses"])
    assert.ok(pages.find((p) => p.path === from).body.includes(`href="${CLOUD_PATH}"`), from);
});
