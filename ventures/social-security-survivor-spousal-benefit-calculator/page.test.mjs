import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = (name) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");

test("index page carries the disclaimer, privacy line and sponsor link", () => {
  const html = page("index.html");
  assert.match(html, /No warranty/);
  assert.match(html, /not legal, tax, accounting, compliance, or financial advice/);
  assert.match(html, /Everything runs in your browser/);
  assert.match(html, /github\.com\/sponsors\/Duncan-Haywood/);
  assert.match(html, /FAQPage/);
});

test("inputs have labels and nothing can send the figures anywhere", () => {
  const html = page("index.html");
  for (const id of ["birthYear", "ownPia", "deceasedPia", "deceasedBirthYear", "deceasedClaimed", "deceasedClaimAge", "survivorFraYears", "planAge", "spousePia", "spousalClaimAge"]) assert.match(html, new RegExp(`<label for="${id}"`));
  assert.doesNotMatch(html, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/);
  assert.doesNotMatch(page("calc.mjs"), /fetch\(|XMLHttpRequest|sendBeacon|WebSocket/);
});

test("the module script imports only local files", () => {
  const html = page("index.html");
  const imports = [...html.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(imports.sort(), ["./calc.mjs", "./usage.mjs"]);
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:/);
});

test("page says what it does not decide and tells the reader to verify", () => {
  const html = page("index.html");
  assert.match(html, /Not decided/);
  assert.match(html, /Social Security Administration or a planner/);
});

test("robots and sitemap let crawlers find the page", () => {
  assert.match(page("robots.txt"), /Allow: \//);
  assert.match(page("sitemap.xml"), /index\.html/);
});

test("usage events named on the page are the ones the code records", () => {
  const html = page("index.html");
  for (const e of ["analysis_run", "example_loaded", "summary_downloaded"]) {
    assert.match(html, new RegExp(`record\\("${e}"\\)`));
    assert.match(html, new RegExp(`<code>${e}</code>`));
  }
});

test("every map id exists (static or rendered from the question lists) and is read by the calculator", async () => {
  const html = page("index.html");
  const { SAMPLE } = await import("./calc.mjs");
  const rendered = new Set();
  const map = html.match(/const map = \{([^}]*)\}/)[1];
  for (const [, id, key] of map.matchAll(/(\w+): "(\w+)"/g)) {
    assert.ok(rendered.has(id) || html.includes(`id="${id}"`), id);
    assert.ok(key in SAMPLE, key);
  }
});

test("every question is rendered and a sibling tool is linked", () => {
  const html = page("index.html");
  assert.match(html, /href="\.\.\/social-security-claiming-age-calculator\/"/);
  assert.match(html, /id="strategies"/);
});

// Round 63 audit defect 6: the inputs said min="0" while parse() rejects anything outside its own range, and a survivor
// full retirement age of 60 was accepted (it is 65 to 67 in SSA's table). Each input's min/max must match parse().
test("input min/max match the ranges parse() accepts", async () => {
  const { parse, SAMPLE } = await import("./calc.mjs");
  const html = page("index.html");
  for (const [id, lo, hi] of [["birthYear", 1925, 1990], ["deceasedPia", 1, 20000], ["deceasedBirthYear", 1900, 1990], ["survivorFraYears", 65, 67], ["planAge", 70, 105], ["spousalClaimAge", 62, 70]]) {
    const tag = html.match(new RegExp(`<input id="${id}"[^>]*>`))[0];
    assert.match(tag, new RegExp(`min="${lo}" max="${hi}"`), id);
    assert.deepEqual(parse({ ...SAMPLE, [id]: lo }).errors, [], `${id}=${lo}`);
    assert.deepEqual(parse({ ...SAMPLE, [id]: hi }).errors, [], `${id}=${hi}`);
    assert.equal(parse({ ...SAMPLE, [id]: lo - 1 }).errors.length, 1, `${id}=${lo - 1}`);
    assert.equal(parse({ ...SAMPLE, [id]: hi + 1 }).errors.length, 1, `${id}=${hi + 1}`);
  }
  assert.doesNotMatch(html, /<input id="(birthYear|deceasedBirthYear|survivorFraYears|planAge|spousalClaimAge)" type="number" min="0"/);
});
