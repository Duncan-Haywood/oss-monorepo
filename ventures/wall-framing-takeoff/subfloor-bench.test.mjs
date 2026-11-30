// Pins every figure subfloor-sheets.html quotes to subfloor-bench.mjs: a change to floor.mjs that
// moves a count fails here, and so does a page that drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cases, ruleSheets, countFloor } from "./subfloor-bench.mjs";

const html = readFileSync(new URL("./subfloor-sheets.html", import.meta.url), "utf8");
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const d = (a, b) => { const x = a - b; return `${a} (${x > 0 ? "+" : ""}${x})`; };
const range = (xs) => [Math.min(...xs), Math.max(...xs)];
const C = cases();
const plain = C.filter((c) => !c.stair), stair = C.filter((c) => c.stair);

test("the rules are area / 32 and area / 32 plus 10%, rounded up", () => {
  assert.equal(ruleSheets(960), 30);
  assert.equal(ruleSheets(960, 1.1), 33);
  assert.equal(ruleSheets(961), 31);
});

test("a whole-course floor with no opening has no offcut: the staggered halves share a sheet", () => {
  const c = countFloor(40, 24);
  assert.equal(c.counted, 30);
  assert.equal(c.waste, 0);
  // the count before 2026-11-30, with the lumber's 1/8 in kerf charged to the subfloor
  assert.equal(countFloor(40, 24, { kerf: 0.125 }).counted, 33);
});

test("every row of the table equals the benchmark", () => {
  assert.equal(C.length, 16);
  for (const c of C) {
    const row = `<tr><td>${c.wFt} x ${c.dFt} ft</td><td>${c.stair ? "stairwell" : "plain"}</td><td class="n">${c.last || 48}</td><td class="n">${Math.round(c.area).toLocaleString("en-US")}</td><td class="n">${c.counted}</td><td class="n">${d(c.bare, c.counted)}</td><td class="n">${d(c.padded, c.counted)}</td><td class="n">${c.kerfCount}</td><td class="n">${pct(c.waste)}</td></tr>`;
    assert.ok(html.includes(row), row);
    // the sheets bought cover the floor
    assert.ok(c.counted * 32 >= c.area - 1e-6);
    assert.equal(c.at24, c.counted, `${c.wFt}x${c.dFt} at 24 in`);
  }
  assert.ok(html.includes("24 in on centre gave the same count on every row"));
});

test("the summary sentences and the FAQ follow from the benchmark", () => {
  const [lo, hi] = range(C.map((c) => c.counted));
  assert.ok(html.includes(`eight generated floors took ${lo} to ${hi} sheets`));
  const exact = plain.filter((c) => c.bare === c.counted).length;
  assert.equal(exact, 5);
  assert.ok(html.includes("exact on 5 of the 8 plain floors") && html.includes("exactly the area over 32 on five of them"));
  const [s1, s2] = range(plain.filter((c) => c.bare < c.counted).map((c) => c.counted - c.bare));
  assert.ok(plain.every((c) => c.bare <= c.counted));
  assert.ok(html.includes(`${s1} to ${s2} sheets short on the other three`) && html.includes(`${s1} to ${s2} sheets more on the three`));
  // the short ones are exactly the floors with a ripped last course that does not pack evenly
  assert.deepEqual(plain.filter((c) => c.bare < c.counted).map((c) => c.last), [12, 24, 36]);
  // the stairwell saves no sheets
  stair.forEach((c, i) => assert.equal(c.counted, plain[i].counted));
  assert.ok(html.includes("saved no sheets on any"));
  const [t1, t2] = range(stair.map((c) => c.counted - c.bare));
  assert.ok(stair.every((c) => c.bare < c.counted));
  assert.ok(html.includes(`over 32, was ${t1} to ${t2} short on all eight`) && html.includes(`divided by 32, was ${t1} to ${t2} sheets short of the count on all eight`));
  const [p1, p2] = range(plain.map((c) => c.padded - c.counted));
  const [q1, q2] = range(stair.map((c) => c.padded - c.counted));
  assert.ok(C.every((c) => c.padded >= c.counted));
  assert.ok(html.includes(`was ${p1} to ${p2} sheets over on the plain floors and ${q1} to ${q2} over with the stairwell, never short`));
  assert.ok(html.includes(`bought ${p1} to ${p2} sheets too many on the plain floors and ${q1} to ${q2} too many with the stairwell`));
  assert.ok(html.includes(`and 10% bought ${p1} to ${p2} sheets too many on eight floors`));
  const w = (xs) => range(xs.map((c) => c.waste)).map(pct);
  const [wp, ws] = [w(plain), w(stair)];
  const lo0 = (x) => (x === "0.0%" ? "0" : x.replace("%", ""));
  assert.ok(html.includes(`${lo0(wp[0])} to ${wp[1]} on the plain floors and ${lo0(ws[0])} to ${ws[1]} with the stairwell`), `${wp} ${ws}`);
  const [k1, k2] = range(C.map((c) => c.kerfCount - c.counted));
  assert.ok(C.every((c) => c.kerfCount > c.counted));
  assert.ok(html.includes(`${k1} to ${k2} more on these floors`) && html.includes(`that was ${k1} to ${k2} sheets more (33 instead of 30 on a 40 x 24 ft floor)`));
});

test("the page is wired: sitemap, llms.txt, calculator link, FAQ matches JSON-LD, disclaimer, licence", () => {
  assert.match(readFileSync(new URL("./sitemap.xml", import.meta.url), "utf8"), /<loc>\.\/subfloor-sheets\.html<\/loc>/);
  assert.match(readFileSync(new URL("./llms.txt", import.meta.url), "utf8"), /subfloor-sheets\.html/);
  assert.match(readFileSync(new URL("./floor-calculator.html", import.meta.url), "utf8"), /href="subfloor-sheets\.html"/);
  const faq = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1])).find((b) => b["@type"] === "FAQPage");
  assert.ok(faq && faq.mainEntity.length >= 4);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
  assert.match(html, /No warranty/);
  assert.doesNotMatch(html, /MIT licence/);
  const desc = html.match(/<meta name="description" content="([^"]*)"/)[1];
  assert.ok(desc.length <= 160, `${desc.length}`);
});
