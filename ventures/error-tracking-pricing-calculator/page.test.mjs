import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readdirSync } from "node:fs";
import { compare, project } from "./engine.mjs";

const DOCS = "how-to-choose-an-error-tracking-tool.html";
const read = (f) => readFile(new URL(`./${f}`, import.meta.url), "utf8");

test("index and docs link to each other", async () => {
  assert.ok((await read("index.html")).includes(`href="${DOCS}"`));
  assert.match(await read(DOCS), /href="\.\/"/);
});

test("both pages carry no-warranty, FAQ data; index carries sponsor, privacy and opt-out", async () => {
  for (const f of ["index.html", DOCS]) {
    const p = await read(f);
    assert.match(p, /no warranty/i, f);
    assert.match(p, /FAQPage/, f);
  }
  const idx = await read("index.html");
  assert.match(idx, /github\.com\/sponsors\/Duncan-Haywood/);
  assert.match(idx, /never uploaded|never leaves your device/i);
  assert.match(idx, /id="optout"/);
});

test("every .html file is in the sitemap", async () => {
  const sitemap = await read("sitemap.xml");
  for (const name of readdirSync(new URL("./", import.meta.url)).filter((n) => n.endsWith(".html") && n !== "index.html")) {
    assert.ok(sitemap.includes(name), `${name} missing from sitemap.xml`);
  }
});

test("the page's worked example runs through the engine (dogfooding)", async () => {
  const page = await read("index.html");
  const m = /const EXAMPLE = \{ volume: (\d+), growth: (\d+) \};/.exec(page);
  assert.ok(m, "expected EXAMPLE in index.html");
  const rows = compare(Number(m[1]));
  assert.ok(rows.length >= 5);
  assert.ok(rows.at(-1).monthly > rows[0].monthly);
  assert.ok(project(Number(m[1]), Number(m[2])).endVolume > Number(m[1]));
});

test("index links one hop to the sibling estimators", async () => {
  const idx = await read("index.html");
  for (const slug of ["supabase-bill-estimator", "vercel-bill-estimator", "neon-bill-estimator", "auth-mau-pricing-calculator", "sms-segment-cost-calculator", "product-analytics-pricing-calculator", "uptime-monitoring-pricing-calculator"]) assert.match(idx, new RegExp(`href="\\.\\./${slug}/"`));
});

// Quality audit 2026-12-05 (round 149): claims and input handling the page got wrong.
test("the page does not claim an as-of line or a flat fee it lacks, and hides a stale report on bad input", async () => {
  const index = await read("index.html");
  const docs = await read(DOCS);
  assert.doesNotMatch(index, /shown with an as-of line/);
  assert.doesNotMatch(docs, /flat fee/);
  assert.doesNotMatch(docs, /Many vendors accept Sentry/);
  assert.match(index, /#report-card"\)\.hidden = true; return; \}/);
  assert.match(index, /Math\.max\(-50, Number\(\$\("#growth"\)/);
});
