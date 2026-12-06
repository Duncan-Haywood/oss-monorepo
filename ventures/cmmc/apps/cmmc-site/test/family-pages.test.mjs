// One page per NIST SP 800-171 family: 14 pages between the Level 2 hub and the 110 requirement
// pages, every figure recomputed here from the modules the rest of the site already tests.
import assert from "node:assert/strict";
import { test } from "node:test";
import { familyEntries, familyTemplates } from "../src/family-pages.mjs";
import { level1Requirements } from "../src/level1-requirements.mjs";
import { familyPath, LEVEL2_PATH, level2Counts } from "../src/level2-requirements.mjs";
import { buildPages } from "../src/pages.mjs";
import { requirementEntries } from "../src/requirement-pages.mjs";
import { FAMILIES, MAX_SCORE, REQUIREMENTS } from "../src/sprs.mjs";

const pages = buildPages();
const byPath = new Map(pages.map((p) => [p.path, p]));
const esc = (s) =>
  String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

test("14 family pages at /cmmc-<family>-requirements, none clashing with another page", () => {
  const f = familyEntries();
  assert.equal(f.length, 14);
  assert.equal(familyPath("Access Control"), "/cmmc-access-control-requirements");
  assert.equal(
    familyPath("System and Communications Protection"),
    "/cmmc-system-and-communications-protection-requirements",
  );
  for (const e of f) assert.ok(byPath.has(e.path), e.path);
  assert.equal(new Set(pages.map((p) => p.path)).size, pages.length);
});

test("figures match the Level 2 page's family table and add up to the whole", () => {
  const c = level2Counts();
  const f = familyEntries();
  for (const [i, e] of f.entries()) {
    const want = c.families[i];
    assert.equal(e.code, want.code);
    assert.equal(e.reqs.length, want.requirements, e.code);
    assert.equal(e.objectives, want.objectives, e.code);
    assert.equal(e.points, want.points, e.code);
    assert.equal(e.basic + e.derived, e.reqs.length, e.code);
    assert.equal(
      e.byWeight[5] + e.byWeight[3] + e.byWeight[1] + e.byWeight[0],
      e.reqs.length,
      e.code,
    );
    assert.equal(e.poam.yes + e.poam.partial + e.poam.no + e.poam.never, e.reqs.length, e.code);
  }
  assert.equal(
    f.reduce((s, e) => s + e.reqs.length, 0),
    110,
  );
  assert.equal(
    f.reduce((s, e) => s + e.objectives, 0),
    320,
  );
  // 3.12.4 (the SSP) is worth no points, so the families add up to the deductions, not 110.
  assert.equal(
    f.reduce((s, e) => s + e.points, 0),
    REQUIREMENTS.reduce((s, r) => s + r.weight, 0),
  );
  assert.ok(MAX_SCORE === 110);
  // Pinned so a data change is noticed: Access Control is the largest family.
  const ac = f.find((e) => e.code === "AC");
  assert.deepEqual([ac.reqs.length, ac.objectives], [22, c.families[0].objectives]);
});

test("each page lists every requirement of its family word for word, with its points and its own link", () => {
  for (const e of familyEntries()) {
    const body = byPath.get(e.path).body;
    const want = requirementEntries().filter((r) => r.family === e.code);
    assert.equal(e.reqs.length, want.length);
    for (const r of want) {
      assert.ok(body.includes(`href="${r.path}"`), `${e.code} links ${r.path}`);
      assert.ok(body.includes(esc(r.text)), `${e.code} quotes ${r.nistId}`);
    }
    assert.ok(
      body.includes(
        `${e.reqs.length} requirements, ${e.objectives} objectives, ${e.points} points`,
      ),
    );
    const other = requirementEntries().find((r) => r.family !== e.code);
    assert.ok(
      !body.includes(`<a href="${other.path}">${other.code}</a></th>`),
      `${e.code} only its own`,
    );
  }
});

test("POA&M, partial credit and Rev. 3 lines follow the requirement data", () => {
  const ia = byPath.get("/cmmc-identification-and-authentication-requirements");
  assert.match(
    ia.body,
    /IA\.L2-3\.5\.3<\/a><\/th><td>[^<]+<\/td><td>5 \(3 partial\)<\/td><td>No, met before the assessment/,
  );
  const sc = byPath.get("/cmmc-system-and-communications-protection-requirements");
  assert.match(
    sc.body,
    /SC\.L2-3\.13\.11<\/a><\/th><td>[^<]+<\/td><td>5 \(3 partial\)<\/td><td>Only on partial credit/,
  );
  const ca = byPath.get("/cmmc-security-assessment-requirements");
  assert.match(ca.body, /CA\.L2-3\.12\.4<\/a><\/th><td>[^<]+<\/td><td>0<\/td><td>Never/);
  for (const e of familyEntries()) {
    const withdrawn = e.reqs.length - e.rev3Kept;
    if (withdrawn)
      assert.ok(
        byPath.get(e.path).body.includes(`${withdrawn} withdrawn, ${e.rev3Folded} of them`),
        e.code,
      );
  }
});

test("Level 1 overlap and templates come from their own modules", () => {
  const l1 = level1Requirements();
  for (const e of familyEntries()) {
    const ids = new Set(e.reqs.map((r) => r.nistId));
    const want = l1.filter((q) => q.nistIds.some((n) => ids.has(n))).map((q) => q.id);
    assert.deepEqual(
      e.level1.map((q) => q.id),
      want,
      e.code,
    );
    for (const t of e.templates) {
      assert.ok(
        t.here.every((n) => ids.has(n)),
        `${t.path} in ${e.code}`,
      );
      assert.ok(byPath.has(t.path), `template page ${t.path} exists`);
      assert.ok(byPath.get(e.path).body.includes(`href="${t.path}"`), `${e.code} links ${t.path}`);
    }
  }
  // Every template id is a real requirement number, and every family has at least one template.
  const all = new Set(REQUIREMENTS.map((r) => r.nistId));
  for (const t of familyTemplates()) for (const n of t.ids) assert.ok(all.has(n), `${t.path} ${n}`);
  for (const e of familyEntries()) assert.ok(e.templates.length > 0, e.code);
});

test("linked both ways: hub and requirement pages to the family, family to the hub and siblings", () => {
  const hub = byPath.get(LEVEL2_PATH).body;
  for (const [, , name] of FAMILIES) assert.ok(hub.includes(`href="${familyPath(name)}"`), name);
  for (const r of requirementEntries())
    assert.ok(byPath.get(r.path).body.includes(`href="${familyPath(r.familyName)}"`), r.path);
  for (const e of familyEntries()) {
    const p = byPath.get(e.path);
    assert.ok(p.body.includes(`href="${LEVEL2_PATH}"`));
    for (const o of familyEntries())
      if (o.code !== e.code) assert.ok(p.body.includes(`href="${o.path}"`));
    assert.ok(p.description.length <= 160, `${e.path} description`);
    assert.equal(p.faq.length, 4);
  }
});
