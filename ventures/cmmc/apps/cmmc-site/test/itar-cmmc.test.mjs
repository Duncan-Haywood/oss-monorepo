// The ITAR vs CMMC page: every quotation is word for word in a saved text (22 CFR 120 and 122.1,
// 15 CFR 734 and the CUI Registry's Export Controlled page in fixtures/itar/, hashes pinned so a
// silent edit fails; DFARS 7012 from fixtures/dfars/), every comparison row rests on quotations the
// page shows, every checklist link is a real requirement page, and the related pages link to it.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CHECKLIST, ITAR_PATH, itarCounts, QUOTES, ROWS } from "../src/itar-cmmc.mjs";
import { buildPages } from "../src/pages.mjs";
import { source } from "../src/site.mjs";

const fixture = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ");

// sha256 of each text read 29 Nov 2026 (eCFR versioner API, 2026-11-01 point in time; NARA page).
const HASHES = {
  "itar/cfr-15-734.13.txt": "e7083e4a0805f5068ae2b5f2d851730beacaa3e8e806585402c3d861499da45d",
  "itar/cfr-15-734.18.txt": "05557624145d1d2426d58e098f85182c58e126cce5195f94557b25f1db9eea53",
  "itar/cfr-22-120.33.txt": "7b7282a89a231cb6a7158095746a90c4c3458471dfb322bfca212b23f515586c",
  "itar/cfr-22-120.50.txt": "ecc8f1e3bf04e167b610608dadc0926ec68dd5379345880f9005703452f6e5a8",
  "itar/cfr-22-120.54.txt": "c94d0c0446f056dbd1c5e0aa1294dce4f9ae0b486ab2ab4997ee7eaa6aa36b72",
  "itar/cfr-22-120.56.txt": "7c1d51e5fc3eb2fe07d773d1b3b453e0419f5cdcbdc69122ad38873390bc8cb3",
  "itar/cfr-22-120.62.txt": "7cc63155c2fe0946c2d26004499a33a34e866e37fe1790375a0ec488d0430509",
  "itar/cfr-22-120.63.txt": "8ab706d137fe9ee47b409d7ed4352007929c5159baa5dfdff4f3df26aa00d048",
  "itar/cfr-22-122.1.txt": "783b2c8fa8711c54771e7fdb482e09de2834a9f24131b309fc39f160a3d9f0fc",
  "itar/cui-registry-export-controlled.txt":
    "87b344ce911064d1cd9478f0b15910f70b15ab5fd83bd28acb613b01af54978d",
};

test("the saved texts are the ones read on 29 Nov 2026", () => {
  for (const [f, h] of Object.entries(HASHES))
    assert.equal(createHash("sha256").update(fixture(f)).digest("hex"), h, f);
  assert.ok(
    fixture("itar/cfr-22-120.54.txt").startsWith("§ 120.54 Activities that are not exports"),
  );
  assert.ok(fixture("itar/cfr-22-122.1.txt").startsWith("§ 122.1 Registration"));
  assert.ok(
    fixture("itar/cui-registry-export-controlled.txt").startsWith(
      "CUI Category: Export Controlled",
    ),
  );
});

test("every quotation is word for word in its text", () => {
  for (const [id, { file, text }] of Object.entries(QUOTES))
    assert.ok(flat(fixture(file)).includes(flat(text)), `${id} not found in ${file}`);
});

test("the page shows every quotation, row and checklist item, and its sources", () => {
  const page = buildPages().find((p) => p.path === ITAR_PATH);
  assert.ok(page);
  assert.ok(page.description.length <= 160, `description ${page.description.length}`);
  assert.deepEqual(itarCounts(), { quotes: 27, rows: 7, checklist: 7 });
  for (const id of Object.keys(QUOTES))
    assert.ok(page.body.includes(`data-quote="${id}"`), `${id} unused on the page`);
  for (const r of ROWS)
    for (const id of r.quotes) assert.ok(Object.hasOwn(QUOTES, id), `${r.topic}: no quote ${id}`);
  assert.equal((page.body.match(/<tr><th scope="row">/g) ?? []).length, ROWS.length);
  for (const id of ["itar-120", "itar-122-1", "ear-734", "cui-registry-expt", "dfars-7012"]) {
    assert.ok(source(id).url.startsWith("https://"), id);
    assert.ok(page.body.includes(source(id).url), `${id} not linked`);
  }
  // It says the readings are ours and is not export-control advice.
  assert.match(page.body, /our reading/);
  assert.match(page.body, /not export-control advice/);
});

test("every checklist link is a requirement page the site builds", () => {
  const paths = new Set(buildPages().map((p) => p.path));
  for (const c of CHECKLIST) assert.ok(paths.has(c.path), `${c.req}: ${c.path} not built`);
});

test("FCI vs CUI and the cloud providers page link to it", () => {
  const pages = buildPages();
  for (const path of ["/fci-vs-cui", "/cmmc-cloud-service-providers"])
    assert.ok(pages.find((p) => p.path === path).body.includes(`href="${ITAR_PATH}"`), path);
});
