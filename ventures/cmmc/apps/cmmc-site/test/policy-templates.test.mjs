// The CMMC policy templates page: every count it states is computed from the 320 official
// objectives and pinned here, the word rule's exclusions really match the rule, every template link
// is a real page whose own module claims the requirement, and the CSV has one row per decision with
// formula-looking cells defused.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPages } from "../src/pages.mjs";
import {
  decisions,
  EXCLUDED,
  excludedObjectives,
  POLICY_FILE,
  POLICY_PATH,
  policyCounts,
  policyCsv,
  rev3Policy,
  templates,
  writeVerb,
} from "../src/policy-templates.mjs";

test("the counts the page states", () => {
  const n = policyCounts();
  assert.equal(n.requirements, 110);
  assert.equal(n.objectives, 320);
  assert.equal(n.decisions, 113);
  assert.equal(n.withDecisions, 67);
  assert.equal(n.excluded, 6);
  assert.equal(n.sayPolicy, 2);
  assert.equal(n.objectivesSayPolicy, 7);
  assert.deepEqual(n.byVerb, {
    defined: 46,
    identified: 47,
    specified: 8,
    established: 6,
    documented: 2,
    developed: 2,
    assigned: 2,
  });
  assert.equal(
    Object.values(n.byVerb).reduce((s, v) => s + v, 0),
    n.decisions,
  );
  assert.equal(
    n.families.reduce((s, f) => s + f.decisions, 0),
    n.decisions,
  );
  // The FAQ names AC as the most and CM as the next.
  const order = [...n.families].sort((a, b) => b.decisions - a.decisions).map((f) => f.code);
  assert.deepEqual(order.slice(0, 2), ["AC", "CM"]);
  assert.equal(n.covered, 101); // 3.14.3[a] joined the patch log on 2026-12-03
});

test("the rule: a write-down verb, and each exclusion is a real match with a reason", () => {
  assert.equal(
    writeVerb({ id: "3.1.10[a]", text: "the period of inactivity ... is defined." }),
    "defined",
  );
  assert.equal(writeVerb({ id: "x", text: "system access is limited to authorized users." }), null);
  const ex = excludedObjectives();
  assert.equal(ex.length, Object.keys(EXCLUDED).length);
  for (const e of ex) assert.ok(e.why.length > 10, e.id);
  const ids = new Set(decisions().map((d) => d.id));
  for (const id of Object.keys(EXCLUDED)) assert.ok(!ids.has(id), id);
});

test("every template link is a page on the site and claims the requirement", () => {
  const paths = new Set(buildPages().map((p) => p.path));
  for (const t of templates()) {
    assert.ok(paths.has(t.path), t.path);
    assert.ok(t.ids.length > 0, t.path);
  }
  for (const d of decisions()) {
    assert.ok(paths.has(d.path), d.path);
    for (const t of d.templates)
      assert.ok(
        templates()
          .find((x) => x.path === t.path)
          ?.ids.includes(d.nistId),
        `${t.path} ${d.nistId}`,
      );
  }
});

test("Rev. 3's policy requirement is read from NIST's catalog", () => {
  const r = rev3Policy();
  assert.equal(r.id, "03.15.01");
  assert.equal(r.title, "Policy and Procedures");
  assert.equal(r.statement.length, 2);
  assert.ok(r.statement[0].startsWith("Develop, document, and disseminate"));
});

test("the CSV: a header and one row per decision", () => {
  const csv = policyCsv();
  assert.ok(csv.endsWith("\r\n"));
  const lines = csv.trimEnd().split("\r\n");
  assert.equal(lines.length, 1 + decisions().length);
  assert.ok(lines[0].startsWith("Family,Requirement,CMMC practice,Objective"));
  assert.ok(lines.slice(1).every((l) => !/^[=+\-@]/.test(l)));
});

test("the page states the computed numbers and links the CSV", () => {
  const page = buildPages().find((p) => p.path === POLICY_PATH);
  assert.ok(page, "page is built");
  const n = policyCounts();
  assert.ok(page.title.includes(`${n.decisions} decisions`));
  assert.ok(page.description.length <= 160, `${page.description.length}`);
  assert.ok(page.body.includes(`<strong>${n.decisions} of the ${n.objectives}</strong>`));
  assert.ok(page.body.includes(`href="/${POLICY_FILE}"`));
  for (const d of decisions()) assert.ok(page.body.includes(`${d.id}</span>`), d.id);
  const home = buildPages().find((p) => p.path === "/");
  assert.ok(home.body.includes(`href="${POLICY_PATH}"`), "home links the page");
});
