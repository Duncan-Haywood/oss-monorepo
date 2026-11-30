// The CNC machines and CMMC page: every quotation is word for word in a saved text (32 CFR 170.19
// and 170.4 in fixtures/cfr170/, hashes pinned so a silent edit fails), every station's requirement
// is a real requirement page with the text and points the site's own data give it, the category
// descriptions match the asset inventory's copy of table 3, and the related pages link to it.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CATEGORIES } from "../src/asset-inventory.mjs";
import {
  CATEGORY,
  CNC_PATH,
  cncCounts,
  QUOTES,
  STATIONS,
  stationRequirements,
} from "../src/cnc-machines.mjs";
import { buildPages } from "../src/pages.mjs";
import { requirementEntries } from "../src/requirement-pages.mjs";
import { source } from "../src/site.mjs";

const fixture = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ");

// sha256 of each text read 30 Nov 2026 (eCFR versioner API, 2026-11-01 point in time).
const HASHES = {
  "cfr170/cfr-32-170.19.txt": "3778bb8e4f77fc17cca509ba3c9f16606e2dc0aed95512884cca74bdda709313",
  "cfr170/cfr-32-170.4.txt": "04b0b4d2932687431f915f245c009c2734c818115517ac1fbedad7e5376b75cc",
};

test("the saved texts are the ones read on 30 Nov 2026", () => {
  for (const [f, h] of Object.entries(HASHES))
    assert.equal(createHash("sha256").update(fixture(f)).digest("hex"), h, f);
  assert.ok(fixture("cfr170/cfr-32-170.19.txt").startsWith("§ 170.19 CMMC scoping."));
  assert.ok(fixture("cfr170/cfr-32-170.4.txt").startsWith("§ 170.4 Acronyms and definitions."));
});

test("every quotation is word for word in its text", () => {
  for (const [id, { file, text }] of Object.entries(QUOTES))
    assert.ok(flat(fixture(file)).includes(flat(text)), `${id} not found in ${file}`);
});

test("the category descriptions are the asset inventory's table 3 text", () => {
  const rules = new Set(CATEGORIES.map((c) => c.rule));
  for (const c of Object.values(CATEGORY))
    assert.ok(rules.has(QUOTES[c.desc].text), `${c.label} differs from asset-inventory.mjs`);
});

test("the page shows every quotation, station and requirement, and its sources", () => {
  const page = buildPages().find((p) => p.path === CNC_PATH);
  assert.ok(page);
  assert.ok(page.description.length <= 160, `description ${page.description.length}`);
  assert.deepEqual(cncCounts(), { stations: 11, requirements: 24, points: 94, specialized: 2 });
  for (const id of Object.keys(QUOTES))
    assert.ok(page.body.includes(`data-quote="${id}"`), `${id} unused on the page`);
  for (const s of STATIONS) {
    assert.ok(page.body.includes(`id="${s.id}"`), s.id);
    assert.ok(s.usually === null || Object.hasOwn(CATEGORY, s.usually), s.id);
  }
  const all = new Map(requirementEntries().map((r) => [r.nistId, r]));
  for (const r of stationRequirements()) {
    assert.deepEqual(r, all.get(r.nistId));
    assert.ok(page.body.includes(`href="${r.path}"`), `${r.code} not linked`);
  }
  for (const id of ["cfr-170-19", "cfr-170-4"]) {
    assert.ok(source(id).url.startsWith("https://"), id);
    assert.ok(page.body.includes(source(id).url), `${id} not linked`);
  }
  assert.match(page.body, /our reading/);
  assert.match(page.body, /invented shop/);
  assert.equal(page.faq.length, 6);
});

test("every station link is a page the site builds", () => {
  const paths = new Set(buildPages().map((p) => p.path));
  for (const s of STATIONS)
    if (s.link) assert.ok(paths.has(s.link.path), `${s.id}: ${s.link.path}`);
});

test("the asset inventory page links to it", () => {
  const page = buildPages().find((p) => p.path === "/cmmc-asset-inventory-template");
  assert.ok(page.body.includes(`href="${CNC_PATH}"`));
});
