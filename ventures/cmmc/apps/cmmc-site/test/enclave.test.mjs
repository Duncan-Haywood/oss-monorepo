// The CMMC enclave page: every quotation is word for word in a saved 32 CFR 170 text (hashes pinned so
// a silent edit fails), the category descriptions match the asset inventory's copy of table 3, the
// invented shop's totals are computed from its rows and pinned here, and the related pages link to it.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CATEGORIES } from "../src/asset-inventory.mjs";
import {
  ASSETS,
  CATEGORY,
  ENCLAVE_PATH,
  LEAKS,
  QUOTES,
  SCOPES,
  scopeTotals,
} from "../src/enclave.mjs";
import { buildPages } from "../src/pages.mjs";
import { source } from "../src/site.mjs";

const fixture = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ");

const HASHES = {
  "cfr170/cfr-32-170.19.txt": "3778bb8e4f77fc17cca509ba3c9f16606e2dc0aed95512884cca74bdda709313",
  "cfr170/cfr-32-170.4.txt": "04b0b4d2932687431f915f245c009c2734c818115517ac1fbedad7e5376b75cc",
};

test("the saved texts are the ones read on 30 Nov 2026", () => {
  for (const [f, h] of Object.entries(HASHES))
    assert.equal(createHash("sha256").update(fixture(f)).digest("hex"), h, f);
});

test("every quotation is word for word in its text", () => {
  for (const [id, { file, text }] of Object.entries(QUOTES))
    assert.ok(flat(fixture(file)).includes(flat(text)), `${id} not found in ${file}`);
});

test("the rule never defines an enclave, as the page says", () => {
  assert.doesNotMatch(fixture("cfr170/cfr-32-170.4.txt"), /enclave/i);
  assert.equal((fixture("cfr170/cfr-32-170.19.txt").match(/enclave/gi) ?? []).length, 2);
});

test("the category descriptions are table 3's text, as the asset inventory has it", () => {
  const rules = CATEGORIES.map((c) => c.rule);
  for (const c of Object.values(CATEGORY))
    assert.ok(
      rules.some((r) => r.startsWith(QUOTES[c.desc].text)),
      `${c.label} differs from asset-inventory.mjs`,
    );
});

test("the totals come from the rows and are the ones the page states", () => {
  const t = scopeTotals();
  assert.deepEqual(t.whole, {
    cui: 22,
    spa: 4,
    crma: 0,
    specialized: 9,
    oos: 2,
    inScope: 35,
    mailboxes: 14,
  });
  assert.deepEqual(t.crma, {
    cui: 9,
    spa: 4,
    crma: 13,
    specialized: 9,
    oos: 2,
    inScope: 35,
    mailboxes: 14,
  });
  assert.deepEqual(t.enclave, {
    cui: 7,
    spa: 4,
    crma: 0,
    specialized: 9,
    oos: 20,
    inScope: 20,
    mailboxes: 4,
  });
  // Every scope accounts for every device it has.
  for (const s of SCOPES) {
    const has = ASSETS.filter((a) => a[s.id] !== null).reduce((n, a) => n + a.qty, 0);
    assert.equal(t[s.id].inScope + t[s.id].oos, has, s.id);
  }
  // The enclave never takes a device out of scope that the rule keeps in: the shop floor and the
  // security tools read the same in all three.
  for (const id of ["cnc", "cmm", "dnc", "cam", "share", "security"]) {
    const a = ASSETS.find((x) => x.id === id);
    assert.equal(a.whole, a.enclave, id);
    assert.notEqual(a.enclave, "oos", id);
  }
});

test("the page shows every quotation, row and leak, says whose reading it is, and cites its sources", () => {
  const page = buildPages().find((p) => p.path === ENCLAVE_PATH);
  assert.ok(page);
  assert.ok(page.description.length <= 160, `description ${page.description.length}`);
  assert.ok(page.title.length <= 70, `title ${page.title.length}`);
  for (const id of Object.keys(QUOTES))
    assert.ok(page.body.includes(`data-quote="${id}"`), `${id} unused on the page`);
  const t = scopeTotals();
  assert.ok(
    page.body.includes(`from <strong>${t.whole.cui}</strong> to <strong>${t.enclave.cui}</strong>`),
  );
  assert.equal(
    (page.body.match(/<tr><th scope="row">/g) ?? []).length,
    ASSETS.length + LEAKS.length,
  );
  for (const id of ["cfr-170-19", "cfr-170-4"]) assert.ok(page.body.includes(source(id).url), id);
  assert.match(page.body, /our reading/);
  assert.match(page.body, /not a determination/);
  assert.match(page.body, /never defines an enclave/);
  for (const f of page.faq) assert.ok(f.a.length > 80, f.q);
});

test("the scoping pages link to it", () => {
  const pages = buildPages();
  for (const path of ["/fci-vs-cui", "/cmmc-cnc-machines", "/cmmc-level-1-vs-level-2"])
    assert.ok(pages.find((p) => p.path === path).body.includes(`href="${ENCLAVE_PATH}"`), path);
});
