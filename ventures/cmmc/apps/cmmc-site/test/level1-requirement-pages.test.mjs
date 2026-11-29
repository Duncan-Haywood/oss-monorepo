// One page per Level 1 requirement: 15 pages, each built from the Level 1 page's own data (FAR text,
// objectives read as FCI, evidence example) and linked to the Level 2 pages of the NIST requirements
// it matches, and back from the Level 1 hub and those Level 2 pages.
import assert from "node:assert/strict";
import { test } from "node:test";
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { level1Entries, level1Path } from "../src/level1-requirement-pages.mjs";
import { LEVEL1_PATH } from "../src/level1-requirements.mjs";
import { buildPages } from "../src/pages.mjs";

const pages = buildPages();
const byPath = new Map(pages.map((p) => [p.path, p]));
const esc = (s) =>
  String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

test("15 pages at the Level 1 page's own anchor slugs", () => {
  const e = level1Entries();
  assert.equal(e.length, 15);
  assert.equal(level1Path("AC.L1-b.1.i"), "/ac-l1-b-1-i");
  assert.equal(level1Path("SI.L1-b.1.xv"), "/si-l1-b-1-xv");
  for (const r of e) {
    assert.match(r.path, /^\/[a-z]{2}-l1-b-1-[ivx]+$/);
    assert.ok(byPath.has(r.path), r.path);
  }
  assert.equal(new Set(pages.map((p) => p.path)).size, pages.length, "no path built twice");
});

test("each page quotes the FAR text word for word and every objective read as FCI", () => {
  for (const [i, r] of level1Entries().entries()) {
    const b = byPath.get(r.path).body;
    assert.equal(r.text, official.level1[i]);
    assert.ok(b.includes(esc(official.level1[i])), `${r.id} FAR text`);
    assert.ok(r.objectives.length > 0);
    for (const o of r.objectives) {
      assert.ok(b.includes(esc(o.text)), `${r.id} objective ${o.id}`);
      assert.doesNotMatch(o.text, /\bCUI\b/, `${r.id} ${o.id} reads FCI`);
    }
    assert.ok(b.includes(esc(r.shows)), `${r.id} example`);
    assert.match(b, /Our own example, not part of the rule/);
    assert.match(b, /Not allowed: Level 1 has no POA&amp;M/);
  }
  // Item (ix) carries three NIST requirements (the CMMC 1.0 "17 practices" split).
  const ix = level1Entries().find((r) => r.farRef === "(b)(1)(ix)");
  assert.deepEqual(ix.nistIds, ["3.10.3", "3.10.4", "3.10.5"]);
});

test("linked both ways: hub, Level 2 pages, neighbours", () => {
  const hub = byPath.get(LEVEL1_PATH).body;
  const all = level1Entries();
  for (const [i, r] of all.entries()) {
    assert.ok(hub.includes(`href="${r.path}"`), `hub links ${r.path}`);
    const b = byPath.get(r.path).body;
    assert.ok(b.includes(`href="${LEVEL1_PATH}"`), `${r.path} links the hub`);
    if (all[i + 1]) assert.ok(b.includes(`href="${all[i + 1].path}"`), `${r.path} next`);
    for (const x of r.level2) {
      assert.ok(byPath.has(x.path), x.path);
      assert.ok(b.includes(`href="${x.path}"`), `${r.path} links ${x.path}`);
      assert.ok(byPath.get(x.path).body.includes(`href="${r.path}"`), `${x.path} links back`);
    }
    assert.ok(!b.includes("<!--cta-->"), "CTA filled");
  }
});

test("titles and descriptions fit a search result (the catalogue check allows 160)", () => {
  for (const r of level1Entries()) {
    const p = byPath.get(r.path);
    assert.ok(
      p.description.length >= 70 && p.description.length <= 160,
      `${r.path} ${p.description.length}`,
    );
    assert.ok(p.title.length <= 75, `${p.title} is ${p.title.length}`);
  }
});
