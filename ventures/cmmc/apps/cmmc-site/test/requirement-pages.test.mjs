// One page per Level 2 requirement: 110 pages, each built from the same data as the Level 2 page,
// the calculator, the POA&M page, the Level 1 page and the Rev. 3 crosswalk, linked both ways.
import assert from "node:assert/strict";
import { test } from "node:test";
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { level1Requirements } from "../src/level1-requirements.mjs";
import { LEVEL2_PATH } from "../src/level2-requirements.mjs";
import { buildPages } from "../src/pages.mjs";
import { poamVerdict } from "../src/poam-rules.mjs";
import { requirementEntries, requirementPath } from "../src/requirement-pages.mjs";
import { crosswalk } from "../src/rev2-vs-rev3.mjs";
import { REQUIREMENTS } from "../src/sprs.mjs";

const pages = buildPages();
const byPath = new Map(pages.map((p) => [p.path, p]));
const esc = (s) =>
  String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

test("110 pages at flat paths named after the requirement code", () => {
  const e = requirementEntries();
  assert.equal(e.length, 110);
  assert.equal(requirementPath("AC.L2-3.1.1"), "/ac-l2-3-1-1");
  assert.equal(requirementPath("SC.L2-3.13.11"), "/sc-l2-3-13-11");
  for (const r of e) {
    assert.match(r.path, /^\/[a-z]{2}-l2-3-\d+-\d+$/);
    assert.ok(byPath.has(r.path), r.path);
  }
});

test("each page quotes the official text and every objective, with the calculator's points and verdict", () => {
  for (const [i, o] of official.level2.entries()) {
    const req = REQUIREMENTS[i];
    const p = byPath.get(requirementPath(req.code));
    assert.ok(p.body.includes(esc(o.text)), `${req.code} text`);
    for (const obj of o.objectives) assert.ok(p.body.includes(esc(obj)), `${req.code} objective`);
    assert.ok(p.body.includes(esc(poamVerdict(req).why)), `${req.code} POA&M reason`);
    if (req.weight > 0)
      assert.ok(p.body.includes(`${req.weight} point${req.weight === 1 ? "" : "s"} off`), req.code);
  }
});

test("partial credit, Level 1 and Rev. 3 lines come from their own modules", () => {
  const e = new Map(requirementEntries().map((r) => [r.nistId, r]));
  assert.match(byPath.get("/ia-l2-3-5-3").body, /Partial credit: 3 points instead of 5/);
  assert.match(byPath.get("/sc-l2-3-13-11").body, /5 when CUI is encrypted/);
  assert.match(byPath.get("/ia-l2-3-5-3").body, /5 when MFA is in place/);
  assert.match(byPath.get("/ca-l2-3-12-4").body, /No points/);
  // Every Level 1 mapping shows on its Level 2 page, and only those.
  const l1 = new Set(level1Requirements().flatMap((q) => q.nistIds));
  for (const [id, r] of e) assert.equal(r.level1.length > 0, l1.has(id), id);
  assert.match(byPath.get("/ac-l2-3-1-1").body, /AC\.L1-b\.1\.i/);
  for (const x of crosswalk()) assert.equal(e.get(x.rev2).rev3.fate, x.fate, x.rev2);
  assert.match(byPath.get("/ac-l2-3-1-1").body, /Kept as 03\.01\.01, Account Management/);
});

test("linked both ways: Level 2 page to each, each to its family, neighbours and the hub", () => {
  const hub = byPath.get(LEVEL2_PATH).body;
  const all = requirementEntries();
  for (const [i, r] of all.entries()) {
    assert.ok(hub.includes(`href="${r.path}"`), `hub links ${r.path}`);
    const b = byPath.get(r.path).body;
    assert.ok(b.includes(`href="${LEVEL2_PATH}"`));
    if (all[i + 1]) assert.ok(b.includes(`href="${all[i + 1].path}"`), `${r.path} next`);
    assert.ok(b.includes("<!--cta-->") === false, "CTA filled");
  }
});

test("titles and descriptions fit a search result (the catalogue check allows 160)", () => {
  for (const r of requirementEntries()) {
    const d = byPath.get(r.path).description;
    assert.ok(d.length >= 70 && d.length <= 160, `${r.path} description is ${d.length}`);
  }
  for (const r of requirementEntries()) {
    const t = byPath.get(r.path).title;
    assert.ok(t.length <= 75, `${t} is ${t.length}`);
  }
});

// 2026-12-03: the user access list, visitor log and POA&M templates covered 3.1.1, 3.1.2, 3.5.1,
// 3.5.2, 3.10.3-3.10.5 and 3.12.2, and the policy-templates registry said so, but those eight
// requirement pages linked none of them; runs looking for uncovered requirements grepped by hand.
test("each requirement page links every template the registry names for it", async () => {
  const { templatesFor } = await import("../src/policy-templates.mjs");
  for (const r of requirementEntries()) {
    const body = byPath.get(r.path).body;
    for (const t of templatesFor(r.nistId))
      assert.ok(
        body.includes(`href="${t.path}"`),
        `${r.code} should link the ${t.name} template (${t.path})`,
      );
  }
});

test("the requirements with no template are pinned, so the list only shrinks", async () => {
  const { templateCoverage } = await import("../scripts/template-coverage.mjs");
  const { uncovered } = templateCoverage(pages);
  // A new template that covers one of these: drop it here (scripts/template-coverage.mjs lists them).
  assert.deepEqual(
    uncovered.map((r) => r.code),
    [
      "AC.L2-3.1.3",
      "AC.L2-3.1.8",
      "AC.L2-3.1.10",
      "AC.L2-3.1.11",
      "AC.L2-3.1.21",
      "PE.L2-3.10.6",
      "SI.L2-3.14.3",
      "SI.L2-3.14.6",
      "SI.L2-3.14.7",
    ],
  );
});
