import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOUSES, SHAPES, areaRows, house, rows } from "./roof-vents-bench.mjs";

const html = readFileSync(new URL("./how-many-roof-vents.html", import.meta.url), "utf8");
const free = readFileSync(new URL("../../../wall-framing-takeoff/how-many-roof-vents.html", import.meta.url), "utf8");
const all = rows();
const gable = all.filter((r) => r.shape === "gable"), hip = all.filter((r) => r.shape === "hip");
const range = (/** @type {number[]} */ xs) => `${Math.min(...xs)} to ${Math.max(...xs)}`;
const pct = (/** @type {number} */ x) => Math.round(x * 100);

test("8 roofs; hand check on the 40 x 28 ft gable", () => {
  assert.equal(all.length, HOUSES.length * SHAPES.length);
  const r = house("gable", 40, 28);
  // 1,120 sq ft / 150 x 144 = 1,075.2 sq in; half high: 537.6 / 18 = 29.9 ft -> 8 pieces of 4 ft; 537.6 / 56 = 9.6 -> 10 soffit vents.
  assert.equal(r.atticSqFt, 1120);
  assert.ok(Math.abs(r.req150 - 1075.2) < 1e-9);
  assert.equal(r.ridge150, 8); assert.equal(r.soffit150, 10);
  // ventilation.mjs reads roofing.ridgeFeet: 42 ft with the 12 in rake overhangs, less 1 ft at each end = 40 ft.
  assert.equal(r.ridgeAvail, 40);
  // Full ridge: 40 x 18 = 720 sq in high -> 720 / 56 = 12.9 -> 13 soffit vents to match it.
  assert.equal(r.fullSqIn, 720); assert.equal(r.fullSoffit150, 13);
  // Box vents: 537.6 / 50 = 10.75 -> 11.
  assert.equal(r.box150, 11);
});

test("hand check on the 40 x 28 ft hip: ridge 40 - 28 = 12 ft, less 1 ft each end", () => {
  const r = house("hip", 40, 28);
  assert.equal(r.ridgeAvail, 10);
  // 10 ft x 18 = 180 sq in high; 1,075.2 - 180 = 895.2 / 56 = 15.99 -> 16 soffit vents.
  assert.equal(r.soffit150, 16);
  assert.ok(Math.abs(r.high300 - 180 / 537.6) < 1e-9);
  assert.equal(r.ok300, false);
});

test("every row of the page's tables equals the benchmark's", () => {
  for (const r of all) {
    const c = [r.atticSqFt, r.req150.toFixed(0), r.req300.toFixed(0), r.ridgeAvail.toFixed(0), `${r.ridge150} + ${r.soffit150}`, `${r.ridge300} + ${r.soffit300}`, `${pct(r.high300)}%`, `${r.box150} / ${r.box300}`, r.shape === "gable" ? `${r.fullSoffit150}` : "n/a"];
    const row = `<tr><td>${r.shape === "gable" ? "Gable" : "Hip"} ${r.L} x ${r.W} ft</td><td class="n">${c.join('</td><td class="n">')}</td></tr>`;
    assert.ok(html.includes(row), row);
  }
  for (const r of areaRows()) {
    const row = `<tr><td>${r.pitch}:12</td><td class="n">${r.floor}</td><td class="n">${r.roofSqFt.toFixed(0)}</td><td class="n">${pct(r.over)}%</td><td class="n">${r.soffitFloor}</td><td class="n">${r.soffitRoof}</td></tr>`;
    assert.ok(html.includes(row), row);
  }
});

test("the ranges and counts in the text follow from the benchmark", () => {
  assert.equal(range(gable.map((r) => r.ridge150)), "6 to 15"); assert.equal(range(gable.map((r) => r.soffit150)), "8 to 19");
  assert.ok(html.includes("6 to 15 pieces of ridge vent and 8 to 19 soffit vents at 1/150"));
  assert.ok(gable.every((r) => Math.abs(r.high150 - 0.5) < 1e-9 && Math.abs(r.high300 - 0.5) < 1e-9));
  assert.equal(range(hip.map((r) => r.soffit150)), "12 to 30"); assert.ok(html.includes("12 to 30 soffit vents"));
  assert.equal(hip.map((r) => r.soffit150).join(", "), "12, 16, 22, 30"); assert.equal(gable.map((r) => r.soffit150).join(", "), "8, 10, 14, 19");
  const more = hip.map((r, i) => r.soffit150 / gable[i].soffit150 - 1);
  assert.ok(more.every((x) => x >= 0.5 - 1e-9 && x <= 0.6 + 1e-9)); assert.ok(html.includes("50% to 60% more"));
  assert.equal(range(hip.map((r) => r.ridgeAvail)), "10 to 22"); assert.ok(html.includes("10 to 22 ft"));
  assert.equal(`${range(hip.map((r) => pct(r.high150)))}`, "17 to 22"); assert.ok(html.includes("17% to 22%"));
  assert.equal(range(hip.map((r) => pct(r.high300))), "33 to 43"); assert.ok(html.includes("33% to 43%"));
  assert.deepEqual(hip.filter((r) => !r.ok300).map((r) => `${r.L}x${r.W}`), ["40x28", "48x32", "60x36"]);
  assert.ok(all.filter((r) => !r.ok300).length === 3);
  assert.equal(range(all.map((r) => r.box150)), "9 to 21"); assert.equal(range(all.map((r) => r.box300)), "5 to 11");
  assert.ok(html.includes("9 to 21 at 1/150 and 5 to 11 at 1/300") || html.includes("9 to 21 box vents at 1/150 and 5 to 11 at 1/300"));
  assert.equal(range(gable.map((r) => r.fullPieces)), "9 to 15");
  assert.equal(range(gable.map((r) => r.fullSqIn)), "648 to 1080"); assert.ok(html.includes("648 to 1,080 sq in"));
  const x = (/** @type {number[]} */ xs) => `${Math.min(...xs).toFixed(2)} to ${Math.max(...xs).toFixed(2)}`;
  assert.equal(x(gable.map((r) => r.fullOver150)), "1.04 to 1.56"); assert.equal(x(gable.map((r) => r.fullOver300)), "2.08 to 3.13");
  assert.ok(html.includes("1.04 to 1.56 times") && html.includes("2.08 to 3.13 times"));
  assert.equal(range(gable.map((r) => r.fullSoffit150)), "12 to 20"); assert.equal(range(gable.map((r) => r.soffit300)), "4 to 10");
  assert.ok(html.includes("12 to 20 soffit vents"));
  assert.ok(all.every((r) => r.fits150), "every soffit count fits half the eave");
  const a = areaRows();
  assert.equal(range(a.map((r) => pct(r.over))), "21 to 63"); assert.ok(html.includes("21% to 63%"));
  assert.equal(range(a.map((r) => r.soffitRoof)), "12 to 16"); assert.ok(a.every((r) => r.soffitFloor === 10));
});

test("the page is wired in both editions: sitemap, llms.txt, more-tools, FAQ matches JSON-LD, disclaimer, no MIT claim", () => {
  assert.equal(free, html, "the free edition carries the same page");
  for (const dir of ["./", "../../../wall-framing-takeoff/"]) {
    const read = (/** @type {string} */ f) => readFileSync(new URL(dir + f, import.meta.url), "utf8");
    assert.match(read("sitemap.xml"), /<loc>\.\/how-many-roof-vents\.html<\/loc>/);
    assert.match(read("llms.txt"), /how-many-roof-vents\.html/);
    assert.match(read("more-tools.mjs"), /how-many-roof-vents\.html/);
    assert.match(read("ventilation-calculator.html"), /href="how-many-roof-vents\.html"/);
    assert.match(read("how-much-soffit-and-fascia.html"), /href="how-many-roof-vents\.html"/);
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
