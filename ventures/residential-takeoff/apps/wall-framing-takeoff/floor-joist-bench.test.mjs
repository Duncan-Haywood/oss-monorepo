// Pins every figure how-many-floor-joists.html quotes to floor-joist-bench.mjs: a change to floor.mjs
// that moves a count fails here, and so does a page that drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cases, sweep, SPACINGS, FLOORS, ruleJoists, engineJoists, countFloor } from "./floor-joist-bench.mjs";

const html = readFileSync(new URL("./how-many-floor-joists.html", import.meta.url), "utf8");
const d = (a, b) => { const x = a - b; return `${a} (${x > 0 ? "+" : ""}${x})`; };
const range = (xs) => [Math.min(...xs), Math.max(...xs)];
const C = cases();
const pick = (w, f) => C.find((c) => c.wFt === w && f(c));
const plain = FLOORS.map(([w]) => pick(w, (c) => c.variant === "plain" && c.spacing === 16));
const stair = FLOORS.map(([w]) => pick(w, (c) => c.variant === "stair"));
const wall = FLOORS.map(([w]) => pick(w, (c) => c.variant === "wall"));
const at24 = FLOORS.map(([w]) => pick(w, (c) => c.spacing === 24));

test("the rule is width / spacing rounded up plus one, and the layout drops a mark within inches of the end joist", () => {
  assert.equal(ruleJoists(480, 16), 31);
  assert.equal(engineJoists(480, 16), 31);
  // 32 ft 4 in: 388 = 24 x 16 + 4, so the 25th layout mark is 4 in from the edge, inside the end joist's reach
  assert.equal(ruleJoists(388, 16), 26);
  assert.equal(engineJoists(388, 16), 25);
  // 32 ft 6 in: 6 in past, the mark is kept
  assert.equal(ruleJoists(390, 16), engineJoists(390, 16));
});

test("the sweep table equals the benchmark, and the rule is never under or more than one over", () => {
  for (const s of SPACINGS) {
    const r = sweep(s);
    assert.equal(r.match + r.over + r.under, 481);
    assert.equal(r.under, 0, `${s}`);
    assert.equal(r.maxOver, 1, `${s}`);
    assert.ok(r.past[1] < 5.25 + 1e-9 && r.past[0] > 0, `${s} ${r.past}`);
    assert.ok(html.includes(`<tr><td>${s} in on centre</td><td class="n">${r.match}</td><td class="n">${r.over}</td><td class="n">${r.under}</td></tr>`), `${s}`);
    if (s !== 19.2) assert.deepEqual(r.past, [1, 5]);
  }
  assert.deepEqual(sweep(19.2).past, [0.2, 5.2]);
  const s16 = sweep(16);
  assert.ok(html.includes(`on ${s16.match} of 481 widths from 20 to 60 ft at 16 in, and one joist more on the other ${s16.over}, never fewer`));
  assert.ok(html.includes(`At 16 in it matched on ${s16.match} of 481 widths and was one over on the other ${s16.over}`));
  assert.ok(html.includes("(1 to 5 in at 12, 16 and 24 in; 0.2 to 5.2 in at 19.2 in)"));
});

test("every row of the floor table equals the benchmark", () => {
  assert.equal(C.length, 32);
  FLOORS.forEach(([w, dd], i) => {
    const p = plain[i], s = stair[i], wa = wall[i], t = at24[i];
    const row = `<tr><td>${w} x ${dd} ft</td><td class="n">${p.lines}</td><td class="n">${p.rule}</td><td class="n">${p.rims}</td><td class="n">${p.boards}</td><td class="n">${d(p.shortcut, p.boards)}</td><td class="n">${d(s.boards, p.boards)}</td><td class="n">${d(wa.boards, p.boards)}</td><td class="n">${t.lines}</td><td class="n">${t.boards}</td></tr>`;
    assert.ok(html.includes(row), row);
    // with a beam every joist line is two pieces
    assert.equal(p.joistPieces, 2 * p.lines);
    assert.equal(p.lines, p.rule);
  });
});

test("the summary sentences and the FAQ follow from the benchmark", () => {
  const [r1, r2] = range(plain.map((c) => c.rims));
  assert.ok(html.includes(`the rim adds ${r1} to ${r2} more`));
  assert.ok(plain.every((c) => c.shortcut - c.boards >= 0 && c.shortcut - c.boards <= 1));
  assert.ok(html.includes("was the solver&#39;s count or 1 board over") && html.includes("was the solver's board count or 1 board over"));
  const [b1, b2] = range(plain.map((c) => c.boards));
  assert.ok(html.includes(`(${b1} to ${b2} boards of 2x10 at 16 in)`));
  const [s1, s2] = range(stair.map((c, i) => c.boards - plain[i].boards));
  assert.ok(html.includes(`A stairwell adds ${s1} to ${s2} boards and 8 hangers`) && html.includes(`stairwell added ${s1} to ${s2} boards and 8 joist hangers`));
  assert.ok(stair.every((c) => c.hangers === 8 && c.tails === 4 && c.trimmers === 4 && c.headers === 4));
  assert.ok(stair.every((c, i) => c.joistPieces === plain[i].joistPieces - 2));
  const [k1, k2] = range(stair.map((c) => c.boards - c.shortcut));
  assert.ok(html.includes(`was ${k1} to ${k2} boards short on every floor`) && html.includes(`was ${k1} to ${k2} boards short.`));
  assert.ok(wall.every((c, i) => c.boards - plain[i].boards === 2 && c.doubled === 2));
  const [t1, t2] = range(at24.map((c, i) => plain[i].boards - c.boards));
  assert.ok(html.includes(`24 in on centre saved ${t1} to ${t2} boards`) && html.includes(`It saved ${t1} to ${t2} boards of 2x10`));
  assert.ok(html.includes("480 / 16 + 1 = 31 joist lines"));
  assert.equal(countFloor(40, 24).lines, 31);
});

test("the page is wired: sitemap, llms.txt, calculator link, FAQ matches JSON-LD, disclaimer, licence", () => {
  assert.match(readFileSync(new URL("./sitemap.xml", import.meta.url), "utf8"), /<loc>\.\/how-many-floor-joists\.html<\/loc>/);
  assert.match(readFileSync(new URL("./llms.txt", import.meta.url), "utf8"), /how-many-floor-joists\.html/);
  assert.match(readFileSync(new URL("./floor-calculator.html", import.meta.url), "utf8"), /href="how-many-floor-joists\.html"/);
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
