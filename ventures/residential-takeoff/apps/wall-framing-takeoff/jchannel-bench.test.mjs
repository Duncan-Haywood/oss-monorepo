import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOUSES, PITCHES, STOCK, count, openingCuts, rakeEdges, ruleCount, table } from "./jchannel-bench.mjs";
import { housePlan } from "./siding-bench.mjs";

const html = readFileSync(new URL("./how-much-j-channel.html", import.meta.url), "utf8");
const free = readFileSync(new URL("../../../wall-framing-takeoff/how-much-j-channel.html", import.meta.url), "utf8");
const rows = table();
const range = (/** @type {number[]} */ xs) => `${Math.min(...xs)} to ${Math.max(...xs)}`;
const gabled = rows.filter((r) => r.pitch > 0), level = rows.filter((r) => r.pitch === 0);

test("20 houses; the bench's feet are siding.mjs's J-channel feet", () => {
  assert.equal(rows.length, HOUSES.length * PITCHES.length);
  for (const r of rows) assert.ok(Math.abs(r.openingFeet + r.rakeFeet - r.feet) < 1e-6, `${r.w} x ${r.len} at ${r.pitch}`);
  for (const r of level) assert.equal(r.rakeFeet, 0);
});

test("hand check: the 24 x 36 ft hip house", () => {
  // Windows 38 + 38 + 48 + 48 = 172 in, doors 38 + 80 + 80 = 198 in; 4 windows and 2 doors = 1,084 in.
  assert.deepEqual(openingCuts({ kind: "window", width: 36, height: 48 }), [38, 48, 48, 38]);
  assert.deepEqual(openingCuts({ kind: "door", width: 36, height: 80 }), [38, 80, 80]);
  const c = count(24, 36, 0);
  assert.equal(c.doors, 2); assert.equal(c.windows, 4);
  assert.ok(Math.abs(c.openingFeet * 12 - 1084) < 1e-9);
  // 1,084 / 150 x 1.1 = 7.95 -> 8.
  assert.equal(ruleCount(1084 / 12), 8);
  // 22 cuts: 8 pieces cannot hold them. A piece with an 80 in jamb holds 2 cuts (80 + 38 + 38 > 150), any
  // other at most 3 (4 x 38 > 150), so the 4 door-jamb pieces take 8 cuts and 4 more pieces only 12 of the other 14.
  assert.equal(4 * 38 > STOCK && 80 + 2 * 38 > STOCK, true);
  assert.equal(4 * 2 + 4 * 3 < 22, true);
  assert.equal(c.packed, 9);
  assert.equal(c.perOpening, 12); // a piece per window (172 in > 150: 2 each, 8), doors 2 each (4)
  // A 6:12 gable on a 24 ft end wall: two edges of hypot(144, 72) in each, two gable walls.
  assert.ok(Math.abs(count(24, 36, 6).rakeFeet - (4 * Math.hypot(144, 72)) / 12) < 1e-9);
  assert.deepEqual(rakeEdges(288, 6).map((e) => Math.round(e * 100) / 100), [161, 161]);
});

test("every row of the page's table equals the benchmark's", () => {
  for (const r of rows) {
    const c = [r.pitch ? `${r.pitch}:12` : "none", `${r.doors} + ${r.windows}`, r.openingFeet.toFixed(0), r.rakeFeet.toFixed(0), r.ruleOpenings, r.ruleAll, r.packed, r.perOpening, r.packed10];
    const row = `<tr><td>${r.w} x ${r.len} ft</td><td class="n">${c.join('</td><td class="n">')}</td></tr>`;
    assert.ok(html.includes(row), row);
  }
  // housePlan is siding-bench.mjs's: the same houses as how-much-siding.html.
  assert.equal(housePlan(24, 36, 0).walls.length, 4);
});

test("the ranges and counts in the text follow from the benchmark", () => {
  const share = gabled.map((r) => Math.round((r.rakeFeet / (r.openingFeet + r.rakeFeet)) * 100));
  assert.equal(`${Math.min(...share)}% to ${Math.max(...share)}%`, "34% to 45%");
  assert.ok(html.includes("34% to 45% of all the J-channel"));
  assert.equal(range(gabled.map((r) => r.packed - r.ruleOpenings)), "5 to 9");
  assert.ok(html.includes("5 to 9 pieces short on all 16 gabled houses"));
  assert.equal(range(level.map((r) => r.packed - r.ruleOpenings)), "1 to 1");
  assert.ok(html.includes("1 piece short on every hip-roof house"));
  assert.equal(range(gabled.map((r) => Math.round(r.rakeFeet))), "51 to 94"); assert.ok(html.includes("51 to 94 ft"));
  assert.equal(range(rows.map((r) => Math.round(r.openingFeet))), "90 to 148"); assert.ok(html.includes("90 to 148 ft round the openings"));
  // all edges / 12.5 + 10%: within one piece of the laid count; under it on the 4 hip houses and 36 x 60 at 4:12.
  assert.ok(rows.every((r) => Math.abs(r.ruleAll - r.packed) <= 1));
  assert.deepEqual(rows.filter((r) => r.ruleAll < r.packed).map((r) => `${r.w}x${r.len}@${r.pitch}`), ["24x36@0", "28x40@0", "32x48@0", "36x60@0", "36x60@4"]);
  assert.ok(html.includes("one piece under it on the four hip-roof houses and the 36 x 60 ft house at 4:12"));
  assert.equal(range(rows.map((r) => r.packed10 - r.ruleAll)), "1 to 4"); assert.ok(html.includes("1 to 4 pieces under the takeoff's order"));
  assert.equal(range(rows.map((r) => r.perOpening - r.packed)), "3 to 7"); assert.ok(html.includes("3 to 7 more pieces"));
  assert.equal(range(rows.map((r) => r.packed)), "9 to 22"); assert.equal(range(rows.map((r) => r.packed10)), "10 to 25");
  assert.ok(html.includes("9 to 22 pieces before any spare") && html.includes("orders 10 to 25"));
  assert.equal(range(rows.map((r) => Math.round(r.undersillFeet))), "13 to 25");
  assert.equal(range(rows.map((r) => r.undersill)), "2 to 3"); assert.equal(range(rows.map((r) => r.undersill10)), "3 to 4");
  assert.ok(html.includes("13 to 25 ft, 2 to 3 pieces of 12 ft 6 in (3 to 4 with 10%)"));
});

test("the page is wired in both editions: sitemap, llms.txt, more-tools, FAQ matches JSON-LD, disclaimer, no MIT claim", () => {
  assert.equal(free, html, "the free edition carries the same page");
  for (const dir of ["./", "../../../wall-framing-takeoff/"]) {
    const read = (/** @type {string} */ f) => readFileSync(new URL(dir + f, import.meta.url), "utf8");
    assert.match(read("sitemap.xml"), /<loc>\.\/how-much-j-channel\.html<\/loc>/);
    assert.match(read("llms.txt"), /how-much-j-channel\.html/);
    assert.match(read("more-tools.mjs"), /how-much-j-channel\.html/);
    assert.match(read("siding-calculator.html"), /href="how-much-j-channel\.html"/);
    assert.match(read("how-much-siding.html"), /href="how-much-j-channel\.html"/);
  }
  const faq = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1])).find((b) => b["@type"] === "FAQPage");
  assert.ok(faq);
  for (const q of faq.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(html.includes(`<p>${q.acceptedAnswer.text}</p>`), q.name);
  }
  assert.match(html, /No warranty\./);
  assert.match(html, /all-rights-reserved notice/);
  assert.doesNotMatch(html, /MIT licence/);
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
  assert.ok(desc.length <= 160, `description ${desc.length} chars`);
});
