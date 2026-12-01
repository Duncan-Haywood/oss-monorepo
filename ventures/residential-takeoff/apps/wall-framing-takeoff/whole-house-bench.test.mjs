// Pins every figure how-much-lumber-to-frame-a-house.html quotes to whole-house-bench.mjs. A change
// to the engine, floor, roof or sheathing modules that moves a number fails here, and so does a page
// that drifts from the bench.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boardFeet, frame, nominal, part, table } from "./whole-house-bench.mjs";

const html = readFileSync(new URL("./how-much-lumber-to-frame-a-house.html", import.meta.url), "utf8");
const base = frame();
const rows = table();
const n0 = (x) => Math.round(x).toLocaleString("en-US");
const pct = (x) => `${(100 * x).toFixed(1)}%`;

test("board feet are nominal, and pieces fall in the right part of the house", () => {
  assert.deepEqual(nominal("2x4 PT"), { t: 2, w: 4 });
  assert.equal(Math.round(boardFeet("2x4", 96) * 100) / 100, 5.33);
  assert.equal(boardFeet("2x10", 192, 2), 2 * 2 * 10 * 16 / 12);
  assert.equal(part("ceiling joist"), "roof");
  assert.equal(part("rafter"), "roof");
  assert.equal(part("ridge board"), "roof");
  assert.equal(part("floor joist"), "floor");
  assert.equal(part("rim board"), "floor");
  assert.equal(part("header"), "walls");
  assert.equal(part("cripple"), "walls");
  assert.throws(() => nominal("OSB sheet"));
});

test("the ranch as drawn: boards, board feet, per square foot, shares and sheets on the page", () => {
  assert.equal(base.area, 1120);
  assert.equal(base.boards, 465);
  assert.equal(Math.round(base.bdft), 5898);
  assert.equal(base.perSqFt.toFixed(2), "5.27");
  assert.equal(pct(base.share.roof), "43.7%");
  assert.equal(pct(base.share.walls), "28.9%");
  assert.equal(pct(base.share.floor), "27.4%");
  assert.equal(pct(base.offcut), "2.9%");
  assert.deepEqual(base.sheets, { wall: 35, floor: 35, roof: 44 });
  assert.equal(base.precutStuds, 180);
  for (const s of ["465 boards", "5,898 board feet", "5.27 board feet per square foot", "114 sheets", "43.7%", "28.9%", "27.4%", "2.9%", "35 sheets of 4x9", "35 sheets of 4x8 subfloor", "44 sheets of 4x8", "180 precut studs"]) assert.ok(html.includes(s), s);
});

test("the size table matches the order", () => {
  const want = { "2x4": [258, 1677], "2x6": [62, 992], "2x8": [68, 1448], "2x10": [76, 1753], "2x12": [1, 28] };
  for (const [size, [boards, bf]] of Object.entries(want)) {
    assert.equal(base.bySize[size].boards, boards, size);
    assert.equal(Math.round(base.bySize[size].bdft), bf, size);
    assert.ok(html.includes(`<td>${size}</td><td class="n">${boards}</td><td class="n">${n0(bf)}</td>`), size);
  }
  assert.equal(Object.keys(base.bySize).length, 5);
  assert.equal(Object.values(base.bySize).reduce((s, x) => s + x.boards, 0), base.boards);
});

test("every row of the what-changes table is the bench's", () => {
  const want = [[465, 5898, "5.27", null], [466, 6472, "5.78", "+9.7%"], [357, 4406, "3.93", "&minus;25.3%"], [442, 6006, "5.36", "+1.8%"], [397, 4308, "3.85", "&minus;27.0%"]];
  rows.forEach((r, i) => {
    const [boards, bf, per, diff] = want[i];
    assert.equal(r.boards, boards, r.name);
    assert.equal(Math.round(r.bdft), bf, r.name);
    assert.equal(r.perSqFt.toFixed(2), per, r.name);
    const d = (r.bdft - base.bdft) / base.bdft;
    if (diff) assert.equal(`${d > 0 ? "+" : "&minus;"}${Math.abs(100 * d).toFixed(1)}%`, diff, r.name);
    assert.ok(html.includes(`<td class="n">${boards}</td><td class="n">${n0(bf)}</td><td class="n">${per}</td>`), r.name);
  });
  // the prose under the table
  assert.equal(rows[3].sheets.roof, 55);
  assert.equal(rows[1].precutStuds, 169);
  assert.ok(html.includes("55 instead of 44") && html.includes("169 precut studs instead of 180"));
  assert.ok(html.includes("from 3.8 to 5.8"));
  assert.equal(rows[4].perSqFt.toFixed(1), "3.8");
  assert.equal(rows[1].perSqFt.toFixed(1), "5.8");
  // FAQ: 24 in on center
  assert.ok(html.includes("from 5,898 to 4,406 board feet (25.3% less) and from 465 to 357 boards"));
});
