// The Level 2 self vs C3PAO page: every quotation is word for word in a saved regulation text (the
// files' hashes are pinned here as well as in their own pages' tests), every quotation the table
// uses is shown, the rows the page calls "the same" really match apart from who acts, the page's
// claims about what one rule lacks hold, and the page is built, linked and cited.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { buildPages } from "../src/pages.mjs";
import { QUOTES, quotesShown, ROWS, SELF_VS_C3PAO_PATH } from "../src/self-vs-c3pao.mjs";
import { source } from "../src/site.mjs";

const fixture = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ");
const sha = (s) => createHash("sha256").update(s).digest("hex");

// The same hashes as artifact-hashes, fips, cmmc-timeline and dfars-clauses tests pin.
const PINNED = {
  "cfr170/cfr-32-170.16.txt": "97371689c97da8da3579e84c09cd39463ed1bb8bf3f578c823fb1ab0bbbd49b8",
  "cfr170/cfr-32-170.17.txt": "02a1b028db3da657c62887cb11719dbc9e47bc77b2cfe0c8bbf940c74f8f0763",
  "fips/cfr-32-170.21.txt": "735ab9b65a818b6ea928f1065561ed211b5b16dc6fc26a00c6ce3de321434bbd",
  "cmmc/cfr-32-170.3.txt": "afa6d5cd09e072554bfbb7fa17524adbc049ae400f543e375f9cbde42d3189c9",
  "dfars/dfars-252.204-7021.txt":
    "7c80a3426dc97e2336c72bb19c5b3a89b5173b605526f983da43089837812531",
};

const page = () => buildPages().find((p) => p.path === SELF_VS_C3PAO_PATH);

test("the saved regulation texts are the ones read", () => {
  for (const [f, h] of Object.entries(PINNED)) assert.equal(sha(fixture(f)), h, f);
});

test("every quotation is word for word in its saved text", () => {
  for (const [id, x] of Object.entries(QUOTES)) {
    assert.ok(Object.hasOwn(PINNED, x.file), `${id}: ${x.file} not pinned`);
    assert.ok(flat(fixture(x.file)).includes(flat(x.text)), `${id} not in ${x.file}`);
  }
});

test("every quotation is used, and every table row quotes known ids", () => {
  const body = page().body;
  for (const id of Object.keys(QUOTES))
    assert.ok(body.includes(`data-quote="${id}"`), `${id} defined but not shown`);
  for (const r of ROWS)
    for (const id of [...r.self.quotes, ...r.c3pao.quotes])
      assert.ok(Object.hasOwn(QUOTES, id), `${r.topic}: ${id}`);
  assert.equal(new Set(quotesShown()).size, quotesShown().length);
});

test("rows called the same differ only in who acts", () => {
  // Swap the Self vocabulary for the C3PAO one, then the two quotations must be equal (or the
  // row quotes one rule that covers both).
  const norm = (t) =>
    flat(t)
      .replaceAll("§§ 170.19(a)", "§ 170.19(a)")
      .replace(/Level 2 \(Self\)|Level 2 \(C3PAO\)/g, "Level 2 (X)")
      .replace(/self-assessments?|certification assessments?/g, "ASSESSMENT")
      .replace(/\bOSA\b|\bOSC\b/g, "ORG")
      .replace(
        /The ORG must conduct a Level 2 ASSESSMENT|An authorized or accredited C3PAO must perform a Level 2 ASSESSMENT/,
        "WHO performs a Level 2 ASSESSMENT",
      )
      .replace(
        /the ORG must conduct a Level 2 ASSESSMENT every three years and submit the results in SPRS,|the Level 2 ASSESSMENT must be completed/,
        "REASSESS",
      );
  for (const r of ROWS.filter((x) => x.same)) {
    const a = r.self.quotes.map((id) => norm(QUOTES[id].text)).join(" ");
    const b = r.c3pao.quotes.map((id) => norm(QUOTES[id].text)).join(" ");
    assert.equal(a, b, r.topic);
  }
});

test("the page's claims about what one rule lacks hold", () => {
  const s16 = fixture("cfr170/cfr-32-170.16.txt");
  const s17 = fixture("cfr170/cfr-32-170.17.txt");
  assert.ok(!/re-evaluat/i.test(s16), "170.16 has a re-evaluation window after all");
  assert.match(s17, /10 business days/);
  assert.ok(!/hash/i.test(s16), "170.16 mentions hashing after all");
  assert.ok(!/Findings Report/.test(s16));
  // Both closeouts are 180 days; both statuses last three years.
  for (const t of [s16, s17]) {
    assert.match(t, /within 180 days of the CMMC Status Date/);
    assert.match(t, /within three years of the CMMC Status Date/);
  }
  // A Level 2 (Self) status is never said to satisfy Level 2 (C3PAO).
  assert.ok(
    !/Level 2 \(Self\) also satisfies the requirements for a CMMC Statuses? of Level 2 \(C3PAO\)/.test(
      s16,
    ),
  );
});

test("the page is built, linked from Level 1 vs 2, and cites registered sources", () => {
  const p = page();
  assert.ok(p, "page missing");
  assert.equal(p.kind, "faq");
  assert.ok(p.description.length <= 170, `description is ${p.description.length} chars`);
  assert.ok(p.faq.length >= 5);
  for (const id of [...p.body.matchAll(/data-source="([^"]+)"/g)].map((m) => m[1]))
    assert.ok(source(id), id);
  assert.ok(!/\$\d/.test(p.body), "no prices on this page");
  const l12 = buildPages().find((x) => x.path === "/cmmc-level-1-vs-level-2");
  assert.ok(l12.body.includes(`href="${SELF_VS_C3PAO_PATH}"`));
  // Every site-relative link on the page goes to a built page.
  const paths = new Set(buildPages().map((x) => x.path));
  for (const [, href] of p.body.matchAll(/href="(\/[^"#?]*)"/g))
    assert.ok(paths.has(href), `dead link ${href}`);
});

test("the build writes the page, the sitemap entry and llms.txt line", () => {
  const out = `${mkdtempSync(join(tmpdir(), "cmmc-site-"))}/`;
  build({ outDir: out });
  test.after?.(() => rmSync(out, { recursive: true, force: true }));
  const html = readFileSync(`${out}${SELF_VS_C3PAO_PATH.slice(1)}.html`, "utf8");
  assert.match(html, /<h1>CMMC Level 2: self-assessment vs C3PAO certification<\/h1>/);
  assert.match(readFileSync(`${out}sitemap.xml`, "utf8"), /cmmc-self-assessment-vs-c3pao/);
  assert.match(readFileSync(`${out}llms.txt`, "utf8"), /cmmc-self-assessment-vs-c3pao/);
});
