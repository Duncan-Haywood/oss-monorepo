// The customer responsibility matrix page: its 32 CFR 170.19 quotations are the app's verified
// ESP_QUOTES word for word, the DFARS line is in the saved clause, the shipped reader is the app's own
// code (types stripped) and reads the example matrix the way the page says, and every import the
// browser makes is a file the build writes.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { build } from "../src/build.mjs";
import {
  browserCrmModules,
  CRM_FAQ,
  CRM_PATH,
  CRM_SCRIPT,
  ESP_ROWS,
  EXAMPLE_CSV,
  QUOTES,
} from "../src/crm-reader.mjs";
import { summarise } from "../src/crm-summary.mjs";
import { launchState } from "../src/launch.mjs";
import { buildPages } from "../src/pages.mjs";
import { source } from "../src/site.mjs";
import { MAX_SCORE, MIN_SCORE, REQUIREMENTS } from "../src/sprs.mjs";

const APP_SHARED = new URL("../../cmmc/src/shared/", import.meta.url);
const flat = (s) => s.replace(/\s+/g, " ");

test("each 32 CFR 170.19 quotation is the app's verified ESP_QUOTES text", () => {
  const src = readFileSync(new URL("service-providers.ts", APP_SHARED), "utf8");
  const block = src.slice(src.indexOf("export const ESP_QUOTES"), src.indexOf("} as const;"));
  for (const [id, x] of Object.entries(QUOTES)) {
    if (!x.app) continue;
    const m = new RegExp(`\\b${x.app}:\\s*"([^"]+)"`).exec(block);
    assert.ok(m, `ESP_QUOTES has no ${x.app}`);
    assert.equal(x.text, m[1], id);
  }
  assert.match(src, /readOn: "2026-11-26"/);
});

test("the DFARS quotation is word for word in the saved clause", () => {
  for (const [id, x] of Object.entries(QUOTES)) {
    if (!x.file) continue;
    const text = readFileSync(new URL(`../fixtures/${x.file}`, import.meta.url), "utf8");
    assert.ok(flat(text).includes(flat(x.text)), id);
  }
});

test("the page shows every quotation, cites registered sources and the reader in open builds", () => {
  const open = buildPages(launchState()).find((p) => p.path === CRM_PATH);
  assert.ok(open, "page is built");
  for (const id of Object.keys(QUOTES))
    assert.match(open.body, new RegExp(`data-quote="${id}"`), id);
  for (const r of ESP_ROWS) assert.ok(Object.hasOwn(QUOTES, r.quote), r.quote);
  for (const m of open.body.matchAll(/data-source="([^"]+)"/g)) assert.ok(source(m[1]), m[1]);
  assert.equal(open.faq, CRM_FAQ);
  assert.match(open.body, /id="crm-file"/);
  assert.match(open.description, /customer responsibility matrix/);
  assert.ok(open.description.length <= 160, `description is ${open.description.length} chars`);
  const early = buildPages({ ...launchState(), open: false, appUrl: null }).find(
    (p) => p.path === CRM_PATH,
  );
  assert.doesNotMatch(early.body, /id="crm-file"/);
});

test("the shipped reader is the app's own code, with imports renamed to flat files", () => {
  const mods = browserCrmModules();
  assert.deepEqual(Object.keys(mods).sort(), [
    "crm-lib-crm-import.js",
    "crm-lib-csv-import.js",
    "crm-lib-csv-parse.js",
    "crm-lib-level1.js",
    "crm-lib-level2.js",
    "crm-lib-sheet-csv.js",
    "crm-lib-sheet-import.js",
    "crm-lib-xlsx.js",
  ]);
  for (const [name, js] of Object.entries(mods)) {
    for (const m of js.matchAll(/\bfrom\s*["']([^"']+)["']/g))
      assert.ok(Object.hasOwn(mods, m[1].replace(/^\.\//, "")), `${name} imports ${m[1]}`);
    assert.doesNotMatch(js, /\binterface\s+\w+\s*\{/, `${name} still has a type`);
  }
  assert.match(mods["crm-lib-crm-import.js"], /export function planCrmImport/);
});

test("the shipped reader reads the example matrix as the page says, every point accounted for", async () => {
  const dir = mkdtempSync(join(tmpdir(), "crm-reader-"));
  try {
    for (const [name, js] of Object.entries(browserCrmModules()))
      writeFileSync(join(dir, name), js);
    const { planCrmImport } = await import(pathToFileURL(join(dir, "crm-lib-crm-import.js")).href);
    const plan = planCrmImport(EXAMPLE_CSV, "");
    assert.equal(plan.layout, "column");
    assert.deepEqual(plan.issues, []);
    const party = Object.fromEntries(plan.marks.map((m) => [m.controlId, m.party]));
    assert.equal(party["SC.L2-3.13.11"], "provider", "Inherited is the provider");
    assert.equal(party["SI.L2-3.14.3"], "shared", "a bare 3.14.3 with Hybrid is shared");
    assert.equal(party["CA.L2-3.12.4"], "customer");
    const s = summarise(plan, REQUIREMENTS);
    assert.equal(s.provider.length + s.shared.length + s.yours.length, plan.marks.length);
    assert.equal(s.provider.length + s.shared.length + s.yours.length + s.missing.length, 110);
    const points = s.points.provider + s.points.shared + s.points.yours + s.points.missing;
    assert.equal(points, MAX_SCORE - MIN_SCORE, "the four groups hold every SPRS point");
    assert.deepEqual([s.provider.length, s.shared.length, s.yours.length], [8, 6, 4]);
    const lines = s.csv.trimEnd().split("\r\n");
    assert.equal(lines.length, 111);
    assert.match(
      lines.find((l) => l.startsWith("SC.L2-3.13.11")),
      /,Provider,\d+$/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the open build writes the reader's files and every browser import resolves", () => {
  const dir = mkdtempSync(join(tmpdir(), "crm-build-"));
  try {
    const files = build({ outDir: dir, launch: launchState() });
    const html = files["cmmc-customer-responsibility-matrix.html"];
    assert.ok(
      html.includes(CRM_SCRIPT.replace("./", "/cmmc/")) || html.includes(CRM_SCRIPT),
      "script tag",
    );
    for (const name of ["crm-page.js", "crm-summary.js", "crm-example.js"])
      assert.ok(files[name], name);
    for (const [name, js] of Object.entries(files)) {
      if (!name.endsWith(".js")) continue;
      for (const m of String(js).matchAll(/\bfrom\s*["']\.\/([^"']+)["']/g))
        assert.ok(
          Object.hasOwn(files, m[1]),
          `${name} imports ./${m[1]}, which the build does not write`,
        );
    }
    assert.match(files["sitemap.xml"], /cmmc-customer-responsibility-matrix/);
    assert.match(files["llms.txt"], /customer responsibility matrix/i);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
