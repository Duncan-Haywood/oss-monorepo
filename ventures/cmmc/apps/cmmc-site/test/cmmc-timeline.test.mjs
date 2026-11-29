// The CMMC timeline page: every quotation is word for word in a saved regulation text (32 CFR 170.3
// from fixtures/cmmc/, pinned here; DFARS from fixtures/dfars/, pinned in dfars-clauses.test.mjs),
// Phase 1 starts on the Federal Register's effective date, the later dates are the rule's arithmetic
// and are marked as ours, and the pages that talk about the rollout link to it.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  addYears,
  PHASE1_START,
  phases,
  QUOTES,
  TIMELINE_PATH,
  timelineCounts,
} from "../src/cmmc-timeline.mjs";
import { buildPages } from "../src/pages.mjs";
import { source } from "../src/site.mjs";

const fixture = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ");

// sha256 of 32 CFR 170.3 (eCFR versioner API, 2026-11-01 point in time, read 29 Nov 2026, tags
// stripped, one paragraph per line) and of the Federal Register API record for 2025-17359.
const HASHES = {
  "cmmc/cfr-32-170.3.txt": "afa6d5cd09e072554bfbb7fa17524adbc049ae400f543e375f9cbde42d3189c9",
};

test("the saved 170.3 text is the one read from the eCFR", () => {
  for (const [f, h] of Object.entries(HASHES))
    assert.equal(createHash("sha256").update(fixture(f)).digest("hex"), h, f);
  assert.ok(fixture("cmmc/cfr-32-170.3.txt").startsWith("§ 170.3 Applicability."));
});

test("every quotation is word for word in its regulation", () => {
  for (const [id, { file, text }] of Object.entries(QUOTES))
    assert.ok(flat(fixture(file)).includes(flat(text)), `${id} not found in ${file}`);
});

test("Phase 1 starts on the rule's effective date and each later phase a calendar year after", () => {
  const fr = JSON.parse(fixture("cmmc/fr-2025-17359.json"));
  assert.equal(fr.document_number, "2025-17359");
  assert.equal(PHASE1_START, "2025-11-10");
  assert.equal(PHASE1_START, fr.effective_on);
  assert.deepEqual(
    phases().map((p) => p.start),
    ["2025-11-10", "2026-11-10", "2027-11-10", "2028-11-10"],
  );
  // Phase 4 by the rule's arithmetic lands on the day DFARS 204.7504(a)(2) names.
  assert.match(fixture("dfars/dfars-204.7504.txt"), /On or after November 10, 2028/);
  assert.equal(addYears("2024-02-29", 1), "2025-03-01");
  assert.deepEqual(
    phases().map((p) => p.byRule),
    [true, false, false, false],
  );
  for (const p of phases()) for (const id of p.quotes) assert.ok(Object.hasOwn(QUOTES, id), id);
});

test("the page shows every quotation, marks the computed dates and cites its sources", () => {
  const page = buildPages().find((p) => p.path === TIMELINE_PATH);
  assert.ok(page);
  assert.ok(page.description.length <= 160, `description ${page.description.length}`);
  assert.deepEqual(timelineCounts(), { quotes: 21, phases: 4 });
  for (const id of Object.keys(QUOTES))
    assert.ok(page.body.includes(`data-quote="${id}"`), `${id} unused on the page`);
  assert.equal((page.body.match(/<tr><th scope="row">Phase /g) ?? []).length, 4);
  assert.match(page.body, /10 Nov 2026\*/);
  assert.match(page.body, /Our arithmetic/);
  assert.match(page.body, /not as announced dates/);
  assert.match(page.body, /Suspended 13 Jul 2026/);
  for (const id of ["cfr-170-3", "fr-2025-17359", "dfars-204-7504", "war-gov-phase2"]) {
    assert.ok(source(id).url.startsWith("https://"), id);
    assert.ok(page.body.includes(source(id).url), `${id} not linked`);
  }
  assert.ok(page.faq.length >= 5);
});

test("the home page and the level comparison link to it", () => {
  const pages = buildPages();
  for (const path of ["/", "/cmmc-level-1-vs-level-2"])
    assert.ok(pages.find((p) => p.path === path).body.includes(`href="${TIMELINE_PATH}"`), path);
});

test("the page's phase numbers, dates and level names agree with the rule and the pages it links", () => {
  // Mutation gaps (redteam 2026-11-29): a heading off by one, a level named against the page it
  // links to, or the wrong DFARS clause pair, all went out with every earlier test green.
  assert.deepEqual(
    phases().map((p) => p.n),
    [1, 2, 3, 4],
  );
  const body = flat(buildPages().find((p) => p.path === TIMELINE_PATH).body);
  const headings = [...body.matchAll(/<h3>Phase (\d):/g)].map((m) => Number(m[1]));
  assert.deepEqual(headings, [1, 2, 3, 4]);
  assert.match(body, /<h3>Phase 2: third-party Level 2 \(planned 10 Nov 2026, suspended\)<\/h3>/);
  assert.match(body, /no new date \(.*?\)\. Phase 1 continues/);
  for (const level of [1, 2])
    assert.match(
      body,
      new RegExp(
        `<strong>Level ${level}:</strong>[^<]*<a href="/cmmc-level-${level}-requirements">`,
      ),
    );
  assert.match(body, /required for award under DFARS 7019\/7020 today/);
  assert.match(body, /contracts that name Level 2 \(C3PAO\) will need an assessment/);
});
