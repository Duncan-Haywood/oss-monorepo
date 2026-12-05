// Pins the figures quoted in docs/posts/2026-11-30-landscape-material-takeoff-fence-pavers-retaining-wall-mulch.md
// to each calculator page's own opening example, so a change to an engine or a page default
// that moves a quoted number fails here.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { layoutFence } from "./fence.mjs";
import { layoutPaver } from "./paver.mjs";
import { layoutRetaining } from "./retaining.mjs";
import { layoutBulk } from "./bulk.mjs";

const example = (/** @type {string} */ html) => {
  const s = fs.readFileSync(new URL(html, import.meta.url), "utf8");
  const m = s.match(/<textarea id="json"[^>]*>([\s\S]*?)<\/textarea>/);
  assert.ok(m, `${html} has an example`);
  return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
};

test("fence example: 16 posts of 10 ft, 14 bays, 42 rails, 222 pickets, 31 bags", () => {
  const p = layoutFence(example("fence-calculator.html"));
  assert.equal(p.ok, true);
  assert.deepEqual([p.posts, p.cornerPosts, p.linePosts, p.gatePosts, p.postLength, p.bays, p.railPieces, p.pickets, p.concreteBags, p.fasteners, p.fastenerBoxes],
    [16, 4, 10, 2, 120, 14, 42, 222, 31, 1332, 2]);
  assert.equal(p.concreteBagsPerPost.toFixed(2), "1.92");
});

test("paver example: 832 pavers, 7-3/8 in dig, 3.16 cu yd loose base at 4.43 tons", () => {
  const p = layoutPaver(example("paver-calculator.html"));
  assert.equal(p.ok, true);
  assert.deepEqual([p.netSqFt, p.pavers, p.paversExact.toFixed(2), p.depthIn, p.excavationCuYd.toFixed(2), p.baseCuYd.toFixed(2), p.baseTons.toFixed(2), p.sandCuYd.toFixed(2), p.fabricSqFt, p.edgePieces, p.spikes, p.jointSandBags],
    [176, 832, "756.18", 7.375, "4.67", "3.16", "4.43", "0.54", 252, 6, 56, 4]);
});

test("retaining wall example: 221 + 48 blocks, 42 caps, 6.30 cu yd of drainage stone", () => {
  const p = layoutRetaining(example("retaining-wall-calculator.html"));
  assert.equal(p.ok, true);
  assert.deepEqual(p.walls.map((/** @type {any} */ w) => [w.courses, w.blocksPerCourse, w.blocks, w.caps]), [[7, 30, 221, 32], [5, 9, 48, 10]]);
  assert.deepEqual([p.blocks, p.caps, p.blocksPerSqFt.toFixed(2), p.baseCuYd.toFixed(2), p.baseTons.toFixed(2), p.drainCuYd.toFixed(2), p.drainTons.toFixed(2), p.fabricSqFt, p.pipeFeet, p.adhesiveTubes],
    [269, 42, "1.87", "2.41", "3.37", "6.30", "8.50", 326, 52, 3]);
});

test("mulch example: 1.8 cu yd in place, 1.89 to order, 2 at the quarter yard", () => {
  const p = layoutBulk(example("mulch-topsoil-gravel-calculator.html"));
  assert.equal(p.ok, true);
  assert.deepEqual([p.sqFt, p.cuFt, p.netYards, p.orderYards, p.roundedYards, p.tons, p.bags, p.cost], [194.27, 48.57, 1.8, 1.89, 2, 0.76, 102, 76]);
});

test("gravel path: 40 x 3 ft of crushed stone 4 in deep orders 1.87 cu yd, 2.61 tons", () => {
  const p = layoutBulk({ areas: [{ name: "Path", length: 40, width: 3, depth: 4 }], material: { name: "crushed stone", compaction: 1.2 } });
  assert.equal(p.ok, true);
  assert.deepEqual([p.cuFt, p.netYards, p.orderYards, p.tons], [40, 1.48, 1.87, 2.61]);
});
