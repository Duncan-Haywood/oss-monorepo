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

// Quality audit 2026-11-13 defect 6: the inputs said min="0" while parse() enforces 62-70, 60-67 and so on, and the
// survivor FRA input accepted 60, which is never a survivor FRA (SSA table: 65 to 67). The browser bounds must be the
// calculator's own: parse() accepts each input's min and max and rejects just outside them.
test("each number input's min and max are the bounds parse() enforces", async () => {
  const html = page("index.html");
  const { parse, SAMPLE } = await import("./calc.mjs");
  const inputs = [...html.matchAll(/<input id="(\w+)" type="number" min="([\d.]+)" max="([\d.]+)"/g)];
  const numeric = Object.keys(SAMPLE).filter((k) => k !== "deceasedClaimed");
  assert.deepEqual(inputs.map((m) => m[1]).sort(), numeric.sort());
  const errs = (k, v, extra = {}) => parse({ ...SAMPLE, ...extra, [k]: v }).errors.length;
  for (const [, id, lo, hi] of inputs) {
    // deceasedClaimAge's 18 is the never-claimed bound; a claimer's own floor is 62
    const extra = id === "deceasedClaimAge" ? { deceasedClaimed: "no" } : {};
    assert.equal(errs(id, Number(lo), extra), 0, `${id} min ${lo}`);
    assert.equal(errs(id, Number(hi), extra), 0, `${id} max ${hi}`);
    assert.equal(errs(id, Number(lo) - 0.5, extra), 1, `${id} below ${lo}`);
    assert.equal(errs(id, Number(hi) + 0.5, extra), 1, `${id} above ${hi}`);
  }
  assert.equal(errs("survivorFraYears", 60), 1);
});
