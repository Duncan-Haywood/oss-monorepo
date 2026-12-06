import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOUSES, WAYS, housePlan, ruleBoards, sixteensOnly, table } from "./plates-bench.mjs";
import { takeoff, validatePlan } from "./engine.mjs";

const html = readFileSync(new URL("./how-much-lumber-for-wall-plates.html", import.meta.url), "utf8");
const free = readFileSync(new URL("../../../wall-framing-takeoff/how-much-lumber-for-wall-plates.html", import.meta.url), "utf8");
const rows = table();
const range = (/** @type {number[]} */ xs, d = 0) => `${Math.min(...xs).toFixed(d)} to ${Math.max(...xs).toFixed(d)}`;
const pct = (/** @type {number[]} */ xs, d = 1) => `${Math.min(...xs).toFixed(d)}% to ${Math.max(...xs).toFixed(d)}%`;
const double = rows.filter((r) => r.way !== "single top"), single = rows.filter((r) => r.way === "single top");
const of = (/** @type {string} */ way, /** @type {number} */ w) => /** @type {any} */ (rows.find((r) => r.way === way && r.w === w));

test("20 houses, every plan valid and laid out with no splice falling back to one piece", () => {
  assert.equal(rows.length, HOUSES.length * WAYS.length);
  for (const way of WAYS) for (const [w, len] of HOUSES) {
    for (const plan of [housePlan(w, len, way), sixteensOnly(housePlan(w, len, way))]) {
      assert.deepEqual(validatePlan(plan), [], `${w} x ${len} ${way}`);
      const r = /** @type {any} */ (takeoff(plan));
      assert.ok(r.ok);
      assert.ok(!r.notes.some((n) => /no way to splice|shown as one piece/.test(n)), `${w} x ${len} ${way}: ${r.notes.join("; ")}`);
    }
  }
});

test("hand check: the rule and the 24 x 36 ft house's wall length", () => {
  // 2 x 36 + 2 x 24 outside, a partition of 36 ft less two 3-1/2 in walls: 155.42 ft.
  const r = of("16 oc", 24);
  assert.ok(Math.abs(r.wallFeet - (120 + 36 - 7 / 12)) < 1e-9);
  // 3 x 155.42 / 16 x 1.1 = 32.05 -> 33.
  assert.equal(ruleBoards(r.wallFeet, 3), 33);
  // Plates cut: three runs less the bottom plate at 2 outside doors (36 in) and 3 inside (32 in, at 6, 18 and 30 ft
  // along the 425 in partition): exactly 452.25 ft.
  assert.equal(r.doors, 5);
  assert.ok(Math.abs(r.neededFeet - (3 * r.wallFeet - (2 * 36 + 3 * 32) / 12)) < 1e-6, String(r.neededFeet));
  // 16 ft only can never beat the plate feet / 16.
  for (const x of rows) assert.ok(x.only16Boards >= Math.ceil(x.neededFeet / 16 - 1e-9));
});

test("every row of the page's table equals the benchmark's", () => {
  for (const r of rows) {
    const c = [r.way, r.wallFeet.toFixed(0), `${r.bottom} / ${r.top} / ${r.cap}`, r.joints, r.neededFeet.toFixed(0), r.ruleBoards, `${r.only16Boards} (${r.only16Pt})`, `${r.totalBoards} (${r.ptBoards})`, r.boughtFeet.toFixed(0)];
    const row = `<tr><td>${r.w} x ${r.len} ft</td><td class="n">${c.join('</td><td class="n">')}</td></tr>`;
    assert.ok(html.includes(row), row);
  }
});

test("the ranges in the text follow from the benchmark", () => {
  const has = (/** @type {string} */ s) => assert.ok(html.includes(s), s);
  assert.ok(rows.every((r) => r.ruleBoards >= r.only16Boards));
  assert.equal(range(rows.map((r) => r.ruleBoards - r.only16Boards)), "0 to 3"); has("0 to 3 boards over the count on all 20 houses, never under");
  assert.equal(range(rows.map((r) => r.ruleBoards)), "22 to 61"); assert.equal(range(rows.map((r) => r.only16Boards)), "20 to 61");
  has("22 to 61 boards against 20 to 61 needed");
  assert.equal(range(double.map((r) => r.neededFeet / r.wallFeet), 2), "2.91 to 2.93"); has("2.91 to 2.93 ft per foot of wall");
  assert.equal(range(single.map((r) => r.neededFeet / r.wallFeet), 2), "1.91 to 1.93"); has("1.91 to 1.93 ft with a single top plate");
  assert.equal(pct(rows.map((r) => (r.only16Boards * 16 / r.neededFeet - 1) * 100)), "4.5% to 15.6%"); has("offcuts of 4.5% to 15.6%");
  assert.equal(range(rows.map((r) => r.only16Pt)), "8 to 14"); has("8 to 14 of the 16s here"); has("8 to 14 of the 16 ft boards");
  assert.equal(pct(rows.map((r) => (r.boughtFeet / r.neededFeet - 1) * 100)), "0.9% to 4.3%"); has("0.9% to 4.3% as offcuts");
  assert.equal(pct(rows.map((r) => (1 - r.boughtFeet / (r.only16Boards * 16)) * 100)), "2.4% to 12.5%"); has("2.4% to 12.5% fewer feet");
  assert.equal(pct(rows.map((r) => (r.ruleFeet / r.boughtFeet - 1) * 100), 0), "11% to 17%"); has("11% to 17% more feet");
  assert.equal(range(rows.map((r) => r.totalBoards - r.only16Boards)), "2 to 11"); has("2 to 11 more boards");
  for (const [w] of HOUSES) {
    const a = of("16 oc", w), b = of("24 oc", w);
    assert.deepEqual([a.only16Boards, a.joints, a.neededFeet, a.bottom, a.top, a.cap], [b.only16Boards, b.joints, b.neededFeet, b.bottom, b.top, b.cap]);
  }
  has("no difference to the plates on any footprint here");
  const lapDiff = HOUSES.flatMap(([w]) => [of("lapped", w).totalBoards - of("16 oc", w).totalBoards, of("lapped", w).only16Boards - of("16 oc", w).only16Boards]);
  assert.equal(range(lapDiff), "-2 to 0"); has("the same boards or up to 2 fewer");
  assert.equal(range(single.map((r) => of("16 oc", r.w).only16Boards - r.only16Boards)), "11 to 21"); has("11 to 21 of the 16 ft boards"); has("11 to 21 fewer 16 ft boards");
  assert.equal(range(double.map((r) => r.joints)), "19 to 46"); assert.equal(range(single.map((r) => r.joints)), "12 to 29");
  has("19 to 46 plate joints each with a double top plate, 12 to 29 with a single one"); has("its 12 to 29 joints");
});

test("the page is wired in both editions: sitemap, llms.txt, more-tools, links in, FAQ matches JSON-LD, disclaimer", () => {
  assert.equal(free, html, "the free edition carries the same page");
  for (const dir of ["./", "../../../wall-framing-takeoff/"]) {
    const read = (/** @type {string} */ f) => readFileSync(new URL(dir + f, import.meta.url), "utf8");
    assert.match(read("sitemap.xml"), /<loc>\.\/how-much-lumber-for-wall-plates\.html<\/loc>/);
    assert.match(read("llms.txt"), /how-much-lumber-for-wall-plates\.html\): .*0 to 3 over/);
    assert.match(read("more-tools.mjs"), /how-much-lumber-for-wall-plates\.html/);
    assert.match(read("how-many-studs-for-a-wall.html"), /<p>Plates are ordered by length[^<]*<a href="how-much-lumber-for-wall-plates\.html">/);
    assert.match(read("how-much-lumber-to-frame-a-house.html"), /<a href="how-much-lumber-for-wall-plates\.html">how much lumber the wall plates take<\/a>/);
  }
  const faq = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1])).find((b) => b["@type"] === "FAQPage");
  assert.ok(faq);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
    for (const m of q.acceptedAnswer.text.matchAll(/\d[\d.]*%? to \d[\d.]*%?/g)) assert.ok(html.split(m[0]).length > 2, `FAQ figure ${m[0]} also stated in the body or table text`);
  }
  assert.match(html, /No warranty\./);
  assert.match(html, /all-rights-reserved notice/);
  assert.doesNotMatch(html, /MIT licence/);
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
  assert.ok(desc.length <= 160, `description ${desc.length} chars`);
  assert.match(html, /href="\.\.\/residential-takeoff\/"/);
});
