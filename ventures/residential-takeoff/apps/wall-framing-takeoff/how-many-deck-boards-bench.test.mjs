// Pins every figure how-many-deck-boards.html quotes to how-many-deck-boards-bench.mjs: a change to deck.mjs or
// the cutting optimizer that moves a row, board, waste or screw count fails here, and so does a page that
// drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sweep, zeroWasteWidths, deck, pageRows, ruleRows, ruleRowsNoGap, areaRuleLf, DECKS } from "./how-many-deck-boards-bench.mjs";

const html = readFileSync(new URL("./how-many-deck-boards.html", import.meta.url), "utf8");
const s = sweep();

test("the rows rule counts the gap: 144 in deep is 26 rows, 27 without the gap", () => {
  assert.equal(ruleRows(144), 26);
  assert.equal(ruleRowsNoGap(144), 27);
  assert.equal(areaRuleLf(16, 12), 461);
  assert.ok(html.includes("144 / 5.6875 = 25.3, so 26 rows"));
  assert.ok(html.includes("144 / 5.5 = 26.2, so 27"));
});

test("the sweep figures equal the benchmark", () => {
  assert.equal(s.decks, 207);
  assert.equal(s.rowsMatch, 207);
  assert.ok(html.includes("gave the calculator's row count on all 207 decks"));
  assert.equal(s.noGapExtraDepths.length, 7);
  assert.ok(html.includes("one row too many at 7 of the 9 depths"));
  assert.equal(s.areaShort, 41);
  assert.equal(s.maxShort, 44);
  assert.ok(html.includes(`covered the calculator's order on ${207 - s.areaShort} and came up short on ${s.areaShort}, by up to ${s.maxShort} linear feet`));
  assert.deepEqual(s.shortWidths, [9, 10, 13, 14, 17, 18]);
  assert.ok(html.includes("Every short deck was 9, 10, 13, 14, 17 or 18 ft wide."));
  assert.equal(s.zeroWaste, 36);
  assert.deepEqual(zeroWasteWidths(), [8, 12, 16, 20]);
  assert.ok(html.includes("No offcut at all on 36 decks</strong>: those 8, 12, 16 and 20 ft wide"));
  assert.equal(s.over15, 27);
  assert.equal(s.maxWaste, 23.1);
  assert.equal(s.maxWasteAt, "13 x 8 ft");
  assert.ok(html.includes("More than 15% waste on 27</strong>, up to 23.1% on a 13 x 8 ft deck"));
  assert.equal(s.overallWaste, 6.9);
  assert.ok(html.includes("6.9% across all 207"));
});

test("the five-deck table equals the benchmark, and the prose quoting it holds", () => {
  for (const row of pageRows()) assert.ok(html.includes(row), row);
  const d = Object.fromEntries(DECKS.map(([w, dd]) => [`${w}x${dd}`, deck(w, dd)]));
  assert.equal(d["16x12"].boards, 26);
  assert.equal(d["16x12"].boughtLf, 416);
  assert.equal(d["16x12"].screws, 676);
  const over = ["12x10", "16x12", "20x14"].map((k) => d[k].areaLf - d[k].boughtLf);
  assert.deepEqual([Math.min(...over), Math.max(...over)], [24, 72]);
  assert.ok(html.includes("it buys 24 to 72 linear feet nobody cuts"));
  const per100 = DECKS.map(([w, dd]) => d[`${w}x${dd}`].screwsPer100);
  assert.deepEqual([Math.min(...per100), Math.max(...per100)], [336, 367]);
  assert.ok(html.includes("336 to 367"));
  const nine = deck(9, 12);
  assert.deepEqual(nine.byLength, [{ ft: 20, qty: 13 }]);
  assert.equal(nine.rows, 26);
});

test("the FAQ schema carries the same answers as the page", () => {
  const ld = JSON.parse(/<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)?.[1] ?? "{}");
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
});
