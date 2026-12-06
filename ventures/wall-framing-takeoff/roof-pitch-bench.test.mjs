import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CHART_PITCHES, WORKED, WORKED_PITCHES, chart, hipFactor, worked } from "./roof-pitch-bench.mjs";
import { layoutRoof, sampleRoof, slopeFactor } from "./roof.mjs";
import { samplePlan } from "./engine.mjs";

const html = readFileSync(new URL("./roof-pitch-multiplier.html", import.meta.url), "utf8");
const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

/** The sample plan's boards plus 20 to 32 ft lengths, so long hip rafters lay out. */
function benchPlan() {
  const plan = samplePlan();
  const sizes = [...new Set(plan.stock.map((s) => s.size))];
  return { ...plan, stock: [...plan.stock, ...sizes.flatMap((size) => [240, 288, 384].map((length) => ({ size, length, price: 30 })))] };
}

/** @param {number} rise @param {"gable"|"hip"} shape */
function layout(rise, shape) {
  const l = /** @type {any} */ (layoutRoof({ ...sampleRoof(), width: WORKED.width * 12, length: WORKED.length * 12, pitch: rise, overhang: WORKED.overhang * 12, gableOverhang: WORKED.overhang * 12, shape }, benchPlan()));
  assert.ok(l.ok, `${rise}:12 ${shape}: ${l.errors?.[0]}`);
  return l;
}

test("worked house: squares, bundles, rafter and hip lengths match roof.mjs's layout", () => {
  for (const r of worked()) {
    const gable = layout(r.rise, "gable"), hip = layout(r.rise, "hip");
    assert.ok(Math.abs(gable.roofing.squares - r.squares) < 1e-9, `${r.rise}:12 gable squares`);
    assert.ok(Math.abs(hip.roofing.squares - r.squares) < 1e-9, `${r.rise}:12 hip squares equal the gable's`);
    assert.equal(gable.roofing.shingleBundles, r.bundles, `${r.rise}:12 gable bundles`);
    assert.ok(Math.abs(gable.slope / 12 - r.rafterFt) < 1e-9, `${r.rise}:12 rafter`);
    // roof.mjs rounds each hip to 1/16 in; four hips.
    assert.ok(Math.abs(hip.roofing.hipFeet / 4 - r.hipFt) < 1 / 12 / 16, `${r.rise}:12 hip`);
  }
});

test("hand checks: 6:12 multiplier 1.118, hip 1.5; framing-square hip line 18 and 20.78", () => {
  assert.equal(slopeFactor(6).toFixed(3), "1.118");
  assert.equal(hipFactor(6), 1.5);
  assert.equal((hipFactor(12) * 12).toFixed(2), "20.78");
  assert.equal(slopeFactor(12).toFixed(3), "1.414");
});

test("every chart row and worked row is on the page as computed", () => {
  for (const r of chart()) {
    const row = `${r.rise}:12 ${r.angle.toFixed(1)}° ${r.multiplier.toFixed(3)} ${r.hip.toFixed(3)}`;
    assert.ok(text.includes(row), `chart row missing: ${row}`);
  }
  for (const r of worked()) {
    const row = `${r.rise}:12 ${r.squares.toFixed(2)} ${r.bundles} ${r.rafterFt.toFixed(2)} ${r.hipFt.toFixed(2)} ${r.wallsOnly.toFixed(2)} ${r.wallsOnlyBundles} (${r.bundles - r.wallsOnlyBundles} short)`;
    assert.ok(text.includes(row), `worked row missing: ${row}`);
  }
  assert.equal((html.match(/<tr><td>/g) ?? []).length, CHART_PITCHES.length + WORKED_PITCHES.length);
});

test("the prose figures follow from the tables", () => {
  const w = worked();
  const short = w.map((r) => r.bundles - r.wallsOnlyBundles);
  assert.ok(text.includes(`${Math.min(...short)} to ${Math.max(...short)} bundles short`));
  const lost = 1 - (WORKED.width * WORKED.length) / ((WORKED.width + 2) * (WORKED.length + 2));
  assert.ok(text.includes(`${(lost * 100).toFixed(1)}% of the roof`));
  const at = (/** @type {number} */ rise) => /** @type {(typeof w)[number]} */ (w.find((r) => r.rise === rise));
  assert.ok(text.includes(`adds ${(at(12).squares - at(4).squares).toFixed(2)} squares and ${at(12).bundles - at(4).bundles} bundles`));
  for (const [rise, pct] of [[4, "5.4%"], [8, "20.2%"], [12, "41.4%"]]) assert.equal(((slopeFactor(+rise) - 1) * 100).toFixed(1) + "%", pct);
  assert.ok(text.includes("1,260 x 1.118 / 100 = 14.09 squares"));
  assert.equal(at(6).squares.toFixed(2), "14.09");
  assert.ok(text.includes("15 ft of run is a 16.77 ft rafter"));
  assert.ok(text.includes("22.5 ft long"));
});

test("page plumbing: FAQ JSON-LD parses and matches the visible questions; listed in sitemap and llms.txt", () => {
  const ld = JSON.parse(/** @type {string} */ (html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1]));
  assert.equal(ld["@type"], "FAQPage");
  for (const q of ld.mainEntity) {
    assert.ok(html.includes(`<h3>${q.name}</h3>`), q.name);
    assert.ok(text.includes(q.acceptedAnswer.text.replace(/'/g, '"')) || text.includes(q.acceptedAnswer.text), q.name);
  }
  const dir = new URL("./", import.meta.url);
  assert.ok(readFileSync(new URL("sitemap.xml", dir), "utf8").includes("roof-pitch-multiplier.html"));
  assert.ok(readFileSync(new URL("llms.txt", dir), "utf8").includes("roof-pitch-multiplier.html"));
  assert.ok(/No warranty/.test(html));
});
