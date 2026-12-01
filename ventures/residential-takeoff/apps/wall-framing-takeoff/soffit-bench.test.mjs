import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rows, summary } from "./soffit-bench.mjs";

const html = readFileSync(new URL("./how-much-soffit-and-fascia.html", import.meta.url), "utf8");
const cells = (/** @type {string} */ attr, /** @type {string} */ key) => {
  const m = html.match(new RegExp(`<tr data-${attr}="${key}">(.*?)</tr>`));
  assert.ok(m, `${attr} ${key} row on the page`);
  return [...m[1].matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((c) => c[1]);
};

test("every table row on the page is the bench's", () => {
  for (const r of rows()) {
    const key = `${r.shape}-${r.L}-${r.oh}`;
    assert.deepEqual(cells("soffit", key).slice(2), [Math.round(r.sqFt), r.pieces, r.perPanel, r.area, r.courses, r.across].map(String));
    assert.deepEqual(cells("fascia", key).slice(2), [`${2 * (r.L + r.W)} ft`, `${Math.round(r.fasciaFt)} ft`, String(r.perimeter), String(r.fascia)]);
  }
  assert.equal((html.match(/<tr data-(?:soffit|fascia)=/g) || []).length, 72);
});

test("the page's claims hold", () => {
  const s = summary();
  const sum = (/** @type {string} */ k) => rows().reduce((t, r) => t + /** @type {any} */ (r)[k], 0);
  // the square-foot rule never over-orders and runs short on 23 of 36, by up to 9
  assert.deepEqual([s.area.short, s.area.over, s.area.min], [23, 0, -9]);
  assert.match(html, /square-foot rule ran short on 23 of 36 houses, by up to 9 panels/);
  // panels in courses: up to 50% over off the whole panel widths, within a panel on 12 and 24 in
  assert.equal(s.courses.short, 0);
  assert.equal(s.coursesOddPct.max, 50);
  assert.equal(s.coursesEven.max, 1);
  // plan perimeter: short on 35 of 36 fascia counts, every gable by 2 or 3
  assert.deepEqual([s.perimeter.short, s.perimeter.min], [35, -3]);
  assert.deepEqual([s.perimeterGable.short, s.perimeterGable.min, s.perimeterGable.max], [18, -3, -2]);
  assert.match(html, new RegExp(`${sum("across")} panels counted across the overhang; the square-foot rule ordered ${sum("area")}, panels in courses ${sum("courses")}`));
  assert.match(html, new RegExp(`${sum("fascia")} boards counted; the plan perimeter ordered ${sum("perimeter")}`));
  // 30 in overhangs: the rule runs 4 to 9 short
  const d30 = rows().filter((r) => r.oh === 30).map((r) => r.across - r.area);
  assert.deepEqual([Math.min(...d30), Math.max(...d30)], [4, 9]);
});

test("the FAQ's worked figures", () => {
  const g16 = rows().find((r) => r.shape === "gable" && r.L === 40 && r.oh === 16);
  assert.deepEqual([g16?.pieces, g16?.perPanel, g16?.across], [84, 9, 11]);
  const g12 = rows().find((r) => r.shape === "gable" && r.L === 40 && r.oh === 12);
  assert.equal(Math.round(g12?.fasciaFt ?? 0), 142);
  assert.match(html, /142 ft of fascia, not 128/);
  assert.deepEqual([16, 18, 20, 30].map((oh) => rows().find((r) => r.oh === oh)?.perPanel), [9, 8, 7, 4]);
});
