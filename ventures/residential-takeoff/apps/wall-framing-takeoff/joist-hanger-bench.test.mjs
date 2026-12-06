// Pins every figure how-many-joist-hangers.html quotes to joist-hanger-bench.mjs: a change to floor.mjs or deck.mjs
// that moves a hanger count fails here, and so does a page that drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sweep, stair, decks, deckHangers, openingHangers, ruleDown, ruleUp, SPACINGS, STAIRS, WIDTHS, X0 } from "./joist-hanger-bench.mjs";
import { formatInches } from "./engine.mjs";

const html = readFileSync(new URL("./how-many-joist-hangers.html", import.meta.url), "utf8");
const has = (s) => assert.ok(html.includes(s), s);

test("by hand: a 42 in opening on 16 in centres cuts 2 or 3 joist lines, 4 doubles plus 2 singles per line", () => {
  // left edge at 96 (a layout mark): trimmers on 96 and 144, lines 112 and 128 cut -> 4 tails + 4 doubles
  const a = openingHangers(42, 96, 16);
  assert.deepEqual([a.singles, a.doubles, a.count, a.tails, a.clear], [4, 4, 8, 4, 46.5]);
  // left edge at 103: trimmers on 96 and 160 (145 is past 144), lines 112, 128, 144 cut -> 6 tails
  const b = openingHangers(42, 103, 16);
  assert.deepEqual([b.singles, b.doubles, b.count, b.tails, b.clear], [6, 4, 10, 6, 62.5]);
  assert.equal(ruleDown(42, 16), 8);
  assert.equal(ruleUp(42, 16), 10);
});

test("every count is 4 doubles plus one single per tail joist, and one of the two rules always matches and the clear width covers the typed one", () => {
  for (const s of SPACINGS) for (const w of WIDTHS) for (let k = 0; k < s; k++) {
    const o = openingHangers(w, X0 + k, s);
    assert.equal(o.doubles, 4);
    assert.equal(o.singles, o.tails);
    assert.equal(o.tails % 2, 0);
    // until 2026-12-06 both edges on layout marks framed 1-1/2 in under the typed width, 2 under both rules
    assert.ok(o.count === ruleDown(w, s) || o.count === ruleUp(w, s), `${s} ${w} ${k}`);
    assert.ok(o.clear >= w, `${s} ${w} ${k}`);
  }
});

test("the sweep table equals the benchmark", () => {
  for (const s of SPACINGS) {
    const r = sweep(s);
    assert.equal(r.cases, WIDTHS.length * s);
    assert.equal(r.either + r.neither, r.cases);
    assert.equal(r.maxSpread, 2);
    has(`<tr><td>${s} in on centre</td><td class="n">${r.cases}</td><td class="n">${r.down}</td><td class="n">${r.up}</td><td class="n">${r.neither}</td><td class="n">${r.varies} of ${r.widths}</td></tr>`);
  }
  const r = sweep(16);
  assert.equal(r.neither, 0);
  has(`rounding down matched ${r.down} of ${r.cases} openings and rounding up ${r.up}; together they covered all ${r.cases}, but neither did alone`);
  has(`On ${r.varies} of ${r.widths} widths the count moved with position`);
  const faq = `On ${r.cases} openings from 24 to 72 in wide, each slid across 16 in of layout an inch at a time, rounded down gave this tool's count ${r.down} times and rounded up ${r.up} times; one of the two was right on ${r.either}. The count changed with position on ${r.varies} of the ${r.widths} widths`;
  has(faq);
});

test("the stairwell table and the 42 in sentences equal the benchmark", () => {
  for (const s of [16, 24]) for (const w of STAIRS) {
    const r = stair(w, s);
    const ks = Object.keys(r.tally).map(Number).sort((a, b) => a - b);
    for (const k of ks) assert.equal(r.clear[k][0], r.clear[k][1], "one clear width per count");
    has(`<tr><td>${w} in</td><td>${s} in</td><td class="n">${r.positions}</td><td>${ks.map((k) => `${k} (${r.tally[k]})`).join(", ")}</td><td>${ks.map((k) => formatInches(r.clear[k][0])).join(" or ")}</td><td class="n">${r.down} / ${r.up}</td></tr>`);
  }
  const f = stair(42, 16);
  assert.deepEqual(f.tally, { 8: 7, 10: 9 });
  has("8 on 7 of 16 positions an inch apart, 10 on the other 9");
  has("A 42 in opening took 8 on 7 of 16 positions and 10 on the other 9");
  assert.deepEqual(f.clear, { 8: [46.5, 46.5], 10: [62.5, 62.5] });
  assert.deepEqual(stair(36, 16).clear, f.clear);
  has("a 36 or 42 in stair ends up with a 46-1/2 or 62-1/2 in clear opening");
  // a 48 in opening on the marks used to frame 1-1/2 in under the typed width; one side now moves out a joist
  assert.equal(openingHangers(48, 96, 16).clear, 62.5);
  has("the clear width is never under the typed width");
});

test("the deck rows and sentences equal the benchmark", () => {
  const ds = decks();
  assert.ok(ds.every((d) => d.freestanding === 2 * d.attached));
  const d16 = ds.filter((d) => d.spacing === 16);
  for (const w of [8, 10, 11, 12, 14, 16, 19, 20, 24]) {
    const d = deckHangers(w, 16);
    has(`<tr><td>${w} ft</td><td class="n">${d.attached}</td><td class="n">${d.rule}</td><td class="n">${d.attached}</td><td class="n">${d.freestanding}</td></tr>`);
  }
  const miss = d16.filter((d) => d.attached !== d.rule);
  assert.deepEqual(miss.map((d) => d.wFt), [11, 15, 19, 23]);
  assert.ok(miss.every((d) => d.rule - d.attached === 1 && (d.wFt * 12) % 16 === 4));
  has("The rule matched 13 of 17 widths; it was one over on 11, 15, 19 and 23 ft");
  for (const s of [12, 24]) assert.ok(ds.filter((d) => d.spacing === s).every((d) => d.attached === d.rule));
  has("At 12 and 24 in it matched 17 of 17 and 17 of 17");
  has("matched every time at 12 and 24 in and on 13 of 17 widths at 16 in, one over on 11, 15, 19 and 23 ft");
});

test("the page is wired: sitemap, llms.txt, calculator links, FAQ matches JSON-LD, disclaimer, description length", () => {
  assert.match(readFileSync(new URL("./sitemap.xml", import.meta.url), "utf8"), /<loc>\.\/how-many-joist-hangers\.html<\/loc>/);
  assert.match(readFileSync(new URL("./llms.txt", import.meta.url), "utf8"), /how-many-joist-hangers\.html/);
  for (const p of ["floor-calculator.html", "how-many-floor-joists.html"]) assert.match(readFileSync(new URL(`./${p}`, import.meta.url), "utf8"), /href="how-many-joist-hangers\.html"/, p);
  const faq = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1])).find((b) => b["@type"] === "FAQPage");
  assert.ok(faq && faq.mainEntity.length >= 4);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
  assert.match(html, /No warranty/);
  const desc = html.match(/<meta name="description" content="([^"]*)"/)[1];
  assert.ok(desc.length <= 160, `${desc.length}`);
});
