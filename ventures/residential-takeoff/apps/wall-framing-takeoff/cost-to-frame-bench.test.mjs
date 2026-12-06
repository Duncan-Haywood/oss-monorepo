// Pins every figure how-much-does-it-cost-to-frame-a-house.html quotes to cost-to-frame-bench.mjs,
// which frames the example ranch with whole-house-bench.mjs: the board order line by line, the
// sheet and labour bases, the "per $100 per thousand board feet" arithmetic and the variants table.
// A change to engine.mjs, floor.mjs, roof.mjs or sheathing.mjs that moves a count fails here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { orderLines, bases, price, sensitivities, variantRows, fmt, signed } from "./cost-to-frame-bench.mjs";

const html = readFileSync(new URL("./how-much-does-it-cost-to-frame-a-house.html", import.meta.url), "utf8");
const page = (/** @type {string} */ f) => readFileSync(new URL(`./${f}`, import.meta.url), "utf8");

test("the order lines add up to the whole-house order", () => {
  const lines = orderLines();
  const b = bases();
  assert.equal(lines.length, 16);
  assert.equal(lines.reduce((s, l) => s + l.qty, 0), b.boards);
  assert.ok(Math.abs(lines.reduce((s, l) => s + l.bdft, 0) - b.bdft) < 1e-9);
  assert.equal(b.boards, 465);
  assert.equal(Math.round(b.bdft), 5898);
  assert.deepEqual(b.sheets, { wall: 35, floor: 35, roof: 44 });
  assert.equal(b.wallFeet, 211.5);
  assert.equal(b.roofSquares.toFixed(2), "13.28");
});

test("price is quantity x typed price; an unpriced line is listed, not guessed", () => {
  const boards = Object.fromEntries(orderLines().map((l) => [l.label, 2]));
  const r = price({ boards, sheet: { wall: 1, floor: 1, roof: 1 }, labour: { wallFoot: 1, floorSqFt: 1, roofSquare: 1 } });
  assert.equal(r.lumber, 2 * 465);
  assert.equal(r.sheets, 114);
  assert.ok(Math.abs(r.labour - (211.5 + 1120 + bases().roofSquares)) < 1e-9);
  assert.deepEqual(r.unpriced, []);
  const partial = price({ boards: { "2x6 x 16 ft": 10 } });
  assert.equal(partial.lumber, 620);
  assert.equal(partial.unpriced.length, 15);
  assert.equal(price({ boards: {} }, { floor: false }).unpriced.includes("2x6 x 16 ft"), true);
});

test("every order line is a worksheet row with its count, board feet and a price input", () => {
  for (const l of orderLines()) {
    assert.ok(html.includes(`<tr><td>${l.label}</td><td class="n">${l.qty}</td><td class="n">${fmt(l.bdft)}</td><td class="n"><input type="number" min="0" step="any" inputmode="decimal" data-qty="${l.qty}" aria-label="Price each, ${l.label}"></td></tr>`), l.label);
  }
  const b = bases();
  for (const [qty, what] of [[b.sheets.wall, "wall sheathing sheet"], [b.sheets.floor, "subfloor sheet"], [b.sheets.roof, "roof sheathing sheet"], [b.wallFeet, "Labour per foot of wall"], [b.floorArea, "Labour per square foot of floor"], [b.roofSquares.toFixed(2), "Labour per square of roof"]]) {
    assert.ok(html.includes(`data-qty="${qty}"`) && html.includes(what), what);
  }
  assert.ok(html.includes("money(total / 1120)"));
});

test("the sensitivity table and prose are the bench's arithmetic", () => {
  const s = sensitivities();
  assert.equal(Math.round(s.per100Mbf), 590);
  for (const t of [`<td class="n">$${Math.round(s.per100Mbf)}</td><td>${fmt(bases().bdft)} board feet</td>`, `<td class="n">$${s.perSheetDollar}</td>`, `<td class="n">$${s.perWallFootDollar.toFixed(2)}</td>`, `<td class="n">$${fmt(s.perFloorSqFtDollar)}</td>`, `<td class="n">$${s.perRoofSquareDollar.toFixed(2)}</td>`]) assert.ok(html.includes(t), t);
  assert.ok(html.includes("moves the framing bill by $590") && html.includes("moves it by $114"));
  // roof deck vs floor: 1,328 sq ft on 1,120, so floor-area pricing misses 16% of the deck
  const deck = bases().roofSquares * 100;
  assert.equal(fmt(deck), "1,328");
  assert.equal(Math.round((1 - 1120 / deck) * 100), 16);
  assert.ok(html.includes("1,328 sq ft of roof deck") && html.includes("16% too little area"));
});

test("the variants table is the bench's rows", () => {
  for (const r of variantRows()) {
    const d = (/** @type {number} */ n, /** @type {string} */ s) => (n === 0 ? "&ndash;" : s);
    const row = `<tr><td>${r.name}</td><td class="n">${fmt(r.bdft)}</td><td class="n">${d(r.dBdft, signed(r.dBdft))}</td><td class="n">${r.sheets}</td><td class="n">${d(r.dSheets, signed(r.dSheets))}</td><td class="n">${d(r.per100Mbf, signed(r.per100Mbf).replace(/^(\+|&minus;)/, "$1$"))}</td></tr>`;
    assert.ok(html.includes(row), r.name);
  }
  const [, , oc24, steep, slab] = variantRows();
  assert.equal(oc24.dBdft, -1492);
  assert.equal(slab.dBdft, -1590);
  assert.equal(slab.dSheets, -35);
  assert.equal(slab.floorArea, 0);
  assert.equal((steep.roofSquares - bases().roofSquares).toFixed(2), "1.86");
  assert.ok(html.includes("1.86 squares of roof (15.14 instead of 13.28)"));
});

test("figures shared with the lumber page agree", () => {
  const lumber = page("how-much-lumber-to-frame-a-house.html");
  for (const t of ["465 boards", "5,898 board feet", "114 sheets", "3.85", "5.78", "4,406", "4,308", "6,472", "6,006"]) {
    assert.ok(lumber.includes(t), `lumber page: ${t}`);
    assert.ok(html.includes(t), `cost page: ${t}`);
  }
});

test("FAQ matches its JSON-LD; no shipped price; disclaimer, not-on-sale, sitemap and llms.txt", () => {
  const faq = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1])).find((b) => b["@type"] === "FAQPage");
  assert.ok(faq && faq.mainEntity.length >= 4);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
  // no input carries a default price
  assert.equal([...html.matchAll(/<input [^>]*value=/g)].length, 0);
  assert.match(html, /ships no prices/);
  assert.match(html, /not on sale yet/);
  assert.match(html, /No warranty/);
  assert.match(page("sitemap.xml"), /<loc>\.\/how-much-does-it-cost-to-frame-a-house\.html<\/loc>/);
  assert.match(page("llms.txt"), /how-much-does-it-cost-to-frame-a-house\.html/);
});
